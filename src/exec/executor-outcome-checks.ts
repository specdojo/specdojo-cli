import { parsePlanTaskIdentity } from "./plans-storage.js";
import { redactSensitiveText } from "./shared.js";

// executor が complete と報告しても、runner が観測した事実と食い違う場合は成功として扱わない
// （PJR-QQRH）。ツールの権限による拒否が出力にある場合と、プロダクトを対象にする計画なのに
// プロダクトの worktree に変更が無い場合を検出する。

/** Marker that `exec status` looks for in block reasons. */
export const NO_PRODUCT_CHANGES_MARKER = "no product changes";

const MAX_REASON_LENGTH = 1_000;
const MAX_DENIAL_SAMPLE_LENGTH = 120;

export const REPORT_BLOCK_PATTERN =
  /<specdojo_executor_evidence>[\s\S]*?<\/specdojo_executor_evidence>/giu;

// provider のツール権限による拒否の文言。シェルの EACCES など一般的な "Permission denied" は
// テストの出力などにも現れるため対象にしない。
const PERMISSION_DENIAL_PATTERNS: readonly RegExp[] = [
  // opencode: permission rule の deny（PJR-08EK の実観測）。
  /The user has specified a rule which prevents you from using this specific tool call/iu,
  /"permission"\s*:\s*"[^"]+"\s*,\s*"action"\s*:\s*"deny"/iu,
  // Claude Code: deny rule と未許可の書き込み。ツール名は識別子に絞り、`...` などの説明文の省略記号を拾わない。
  /Permission to use [A-Za-z_][A-Za-z0-9_.:-]*(?: with [^\n]*)? has been denied/iu,
  /requested permissions? to (?:use|write|edit|read)[^\n]*but you haven't granted it/iu,
];

// grep / rg / git grep の出力行（`<path>:<line>:`・`<path>:<line>:<col>:`・`<path>:<line>-`）。
const GREP_RESULT_LINE_PATTERN =
  /^(?:[A-Za-z]:)?[^\s:]+(?:\/[^\s:]*|\.[A-Za-z0-9_-]+):\d+(?::\d+)?[:-]/u;

// ファイルの中身に行番号を付けて貼った行（Read ツールの `704→`、`nl`/`cat -n` の `704 |` / `704\t`、`grep -n` の `704:`）。
// `12:34:56` のような時刻の接頭辞は除かない。
const NUMBERED_CONTENT_LINE_PATTERN = /^\d+(?:\s*[|→]|\t|:(?!\d{2}(?::\d{2})?(?:\.\d+)?(?:\s|$)))/u;

const BLOCKQUOTE_LINE_PATTERN = /^>\s?/u;
const FENCE_OPEN_PATTERN = /^\s{0,3}(`{3,}|~{3,})(.*)$/u;
const FENCE_CLOSE_PATTERN = /^\s{0,3}(`{3,}|~{3,})\s*$/u;
const DIFF_HUNK_HEADER_PATTERN = /^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/u;
const CODEX_HEADER_PATTERN = /^OpenAI Codex v/u;
const CODEX_SECTION_MARKER_PATTERN = /^(?:codex|thinking|exec|tokens used|error)$/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseStructuredProviderEvent(text: string): Record<string, unknown> | undefined {
  if (!text.startsWith("{") || !text.endsWith("}")) return undefined;
  try {
    const parsed: unknown = JSON.parse(text);
    if (!isRecord(parsed)) return undefined;
    // claude (`--output-format json|stream-json`), codex (`--json`), opencode (`--format json`),
    // copilot (`--output-format json`), antigravity (`--output-format json|stream-json`) のイベント。
    // opencode の平文出力に出る `{"permission":...,"action":"deny"}` は `type` も `permission_denials` も
    // 持たないため平文の判定に流す。
    if (typeof parsed.type === "string" || Array.isArray(parsed.permission_denials)) return parsed;
    return undefined;
  } catch {
    return undefined;
  }
}

function collectPatternMatches(text: string, into: Set<string>): void {
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (PERMISSION_DENIAL_PATTERNS.some((pattern) => pattern.test(trimmed))) into.add(trimmed);
  }
}

function extractTextFromContent(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => (isRecord(part) && typeof part.text === "string" ? part.text : ""))
    .filter(Boolean)
    .join("\n");
}

function extractStructuredEventDenials(event: Record<string, unknown>, into: Set<string>): void {
  if (Array.isArray(event.permission_denials)) {
    for (const denial of event.permission_denials) {
      if (typeof denial === "string" && denial.trim()) {
        into.add(denial.trim());
      } else if (isRecord(denial) && typeof denial.tool_name === "string" && denial.tool_name) {
        const detail =
          typeof denial.reason === "string" && denial.reason.trim()
            ? `: ${denial.reason.trim()}`
            : "";
        into.add(`Permission to use ${denial.tool_name} has been denied${detail}`);
      } else if (denial !== undefined && denial !== null) {
        into.add(JSON.stringify(denial));
      }
    }
  }

  // Claude Code / Antigravity stream-json: `is_error: true` の tool_result だけを見る。
  if (event.type === "user" && isRecord(event.message) && Array.isArray(event.message.content)) {
    for (const block of event.message.content) {
      if (isRecord(block) && block.type === "tool_result" && block.is_error === true) {
        collectPatternMatches(extractTextFromContent(block.content), into);
      }
    }
    return;
  }

  // OpenCode `--format json`: status === "error" のツール結果だけを見る。
  if (event.type === "tool_use" && isRecord(event.part) && isRecord(event.part.state)) {
    if (event.part.state.status === "error" && typeof event.part.state.error === "string") {
      collectPatternMatches(event.part.state.error, into);
    }
    return;
  }

  // Codex `--json`: エラー項目だけを見る（command_execution の通常出力や agent_message は見ない）。
  if (event.type === "item.completed" && isRecord(event.item)) {
    if (event.item.type === "error" || event.item.status === "failed") {
      if (typeof event.item.message === "string") collectPatternMatches(event.item.message, into);
      if (typeof event.item.error === "string") collectPatternMatches(event.item.error, into);
    }
    return;
  }

  // 共通の error イベント。
  if (event.type === "error") {
    if (typeof event.message === "string") collectPatternMatches(event.message, into);
    if (typeof event.error === "string") {
      collectPatternMatches(event.error, into);
    } else if (isRecord(event.error)) {
      if (typeof event.error.message === "string") {
        collectPatternMatches(event.error.message, into);
      } else {
        collectPatternMatches(JSON.stringify(event.error), into);
      }
    }
  }
}

function fencedCodeLineIndices(lines: readonly string[]): Set<number> {
  const excluded = new Set<number>();
  let openIndex = -1;
  let fenceChar = "";
  let fenceLen = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (openIndex === -1) {
      const match = line.match(FENCE_OPEN_PATTERN);
      if (match) {
        const marker = match[1]!;
        const info = match[2] ?? "";
        if (marker[0] === "`" && info.includes("`")) continue;
        openIndex = i;
        fenceChar = marker[0]!;
        fenceLen = marker.length;
      }
    } else {
      // 閉じの行は、開きと同じ記号で、開き以上の長さ。
      const close = line.match(FENCE_CLOSE_PATTERN)?.[1];
      if (close !== undefined && close[0] === fenceChar && close.length >= fenceLen) {
        for (let j = openIndex; j <= i; j++) excluded.add(j);
        openIndex = -1;
      }
    }
  }
  // 閉じられていないフェンスは除外しない（後続の実際の拒否を見逃さないため）。
  return excluded;
}

function unifiedDiffLineIndices(lines: readonly string[]): Set<number> {
  const excluded = new Set<number>();
  let inHunk = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (DIFF_HUNK_HEADER_PATTERN.test(line)) {
      inHunk = true;
      excluded.add(i);
      continue;
    }
    if (inHunk) {
      if (
        line.startsWith("+") ||
        line.startsWith("-") ||
        line.startsWith(" ") ||
        line.startsWith("\\ No newline")
      ) {
        excluded.add(i);
      } else {
        inHunk = false;
      }
    }
  }
  return excluded;
}

function codexEchoedPromptLineIndices(lines: readonly string[]): Set<number> {
  const excluded = new Set<number>();
  let sawCodexHeader = false;
  let inEchoedUserPrompt = false;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i]!.trim();
    if (!inEchoedUserPrompt) {
      if (CODEX_HEADER_PATTERN.test(trimmed)) {
        sawCodexHeader = true;
      } else if (sawCodexHeader && trimmed === "user") {
        inEchoedUserPrompt = true;
        excluded.add(i);
      }
    } else if (CODEX_SECTION_MARKER_PATTERN.test(trimmed)) {
      inEchoedUserPrompt = false;
      sawCodexHeader = false;
    } else {
      excluded.add(i);
    }
  }
  return excluded;
}

function inlineCodeSpans(line: string): Array<{ start: number; end: number }> {
  const spans: Array<{ start: number; end: number }> = [];
  let i = 0;
  while (i < line.length) {
    if (line[i] !== "`") {
      i++;
      continue;
    }
    let ticks = 0;
    while (i + ticks < line.length && line[i + ticks] === "`") ticks++;
    const delimiter = "`".repeat(ticks);
    const close = line.indexOf(delimiter, i + ticks);
    if (close === -1) {
      i += ticks;
      continue;
    }
    spans.push({ start: i, end: close + ticks });
    i = close + ticks;
  }
  return spans;
}

export function matchesOutsideInlineCode(line: string, pattern: RegExp): boolean {
  const spans = inlineCodeSpans(line);
  if (spans.length === 0) return pattern.test(line);
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  const globalPattern = new RegExp(pattern.source, flags);
  for (const match of line.matchAll(globalPattern)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    const insideCode = spans.some((span) => start >= span.start && end <= span.end);
    if (!insideCode) return true;
  }
  return false;
}

/**
 * Lines that the output only quotes: closed fenced code, diff hunks, grep results, numbered file
 * content, and blockquotes.
 */
export function quotedLineIndices(lines: readonly string[]): Set<number> {
  const quoted = new Set([...fencedCodeLineIndices(lines), ...unifiedDiffLineIndices(lines)]);
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (
      GREP_RESULT_LINE_PATTERN.test(trimmed) ||
      NUMBERED_CONTENT_LINE_PATTERN.test(trimmed) ||
      BLOCKQUOTE_LINE_PATTERN.test(trimmed)
    ) {
      quoted.add(index);
    }
  });
  return quoted;
}

/**
 * Output lines that show a provider's tool-permission denial, excluding the report envelope,
 * non-error structured stream events, and quoted documentation/grep/code-block lines.
 */
export function toolPermissionDenials(output: string): string[] {
  const text = output.replace(REPORT_BLOCK_PATTERN, "");
  const seen = new Set<string>();

  const wholeEvent = parseStructuredProviderEvent(text.trim());
  if (wholeEvent) {
    extractStructuredEventDenials(wholeEvent, seen);
    return [...seen];
  }

  const lines = text.split("\n");
  const quoted = quotedLineIndices(lines);
  const codexPrompt = codexEchoedPromptLineIndices(lines);

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i]!.trim();
    if (!trimmed) continue;

    const structured = parseStructuredProviderEvent(trimmed);
    if (structured) {
      extractStructuredEventDenials(structured, seen);
      continue;
    }

    if (quoted.has(i) || codexPrompt.has(i)) continue;

    if (PERMISSION_DENIAL_PATTERNS.some((pattern) => matchesOutsideInlineCode(trimmed, pattern))) {
      seen.add(trimmed);
    }
  }
  return [...seen];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

/**
 * Product repositories the task targets: a `<repo>:<path>` value in the plan frontmatter
 * `targets` or in `hints` (register `target_path` / `targets`), or a `<repo>:<path>` reference
 * in the plan body. Returned in the order of `productNames`.
 */
export function targetedProductRepos(params: {
  productNames: readonly string[];
  plan: string;
  hints?: readonly string[];
}): string[] {
  const identity = parsePlanTaskIdentity(params.plan);
  const declared = [...(identity?.targets ?? []), ...(params.hints ?? [])]
    .map((value) => value.trim())
    .filter((value) => !isSpecdojoPackageReference(value));
  // `specdojo:docs/...` は SpecDojo のパッケージの中のパス（規約の写しの参照など）で、
  // 宣言したリポジトリを指さない。同名のリポジトリがあっても対象と数えない。
  const body = params.plan.replace(SPECDOJO_PACKAGE_REFERENCE, "$1");
  return params.productNames.filter((name) => {
    if (declared.some((value) => value.startsWith(`${name}:`) && value.length > name.length + 1)) {
      return true;
    }
    // approach の plan は対象を frontmatter の targets で宣言し、本文の `<repo>:<path>` は
    // 読み取り専用の手本（sources）でもありうるため、本文からは判定しない。
    if (identity?.approach) return false;
    // 直前が語の一部でなく、`:` の直後にパスが続く参照だけを数える（`app1: 説明` は数えない）。
    const reference = new RegExp(
      `(?:^|[^A-Za-z0-9._/:-])${escapeRegExp(name)}:[A-Za-z0-9._/-]`,
      "mu",
    );
    return reference.test(body);
  });
}

const SPECDOJO_PACKAGE_REFERENCE = /(^|[^A-Za-z0-9._/:-])specdojo:docs\/[^\s`)\]]*/gmu;

function isSpecdojoPackageReference(value: string): boolean {
  return value.startsWith("specdojo:docs/");
}

function bounded(value: string, limit: number): string {
  const redacted = redactSensitiveText(value);
  return redacted.length <= limit ? redacted : `${redacted.slice(0, Math.max(0, limit - 1))}…`;
}

/**
 * Why an executor that reported complete must not be treated as successful, or undefined.
 * `unchangedTargetedRepos` lists targeted product repositories without uncommitted changes or
 * exec-branch commits.
 */
export function executorOutcomeFailure(params: {
  output: string;
  unchangedTargetedRepos: readonly string[];
  resumeHint: string;
}): string | undefined {
  // register の block_reason は 200 文字で切られるため、`exec status` が探す目印を先頭に置く。
  const reasons: string[] = [];
  if (params.unchangedTargetedRepos.length > 0) {
    reasons.push(
      `${NO_PRODUCT_CHANGES_MARKER} in ${params.unchangedTargetedRepos.join(", ")} ` +
        "although the plan targets it",
    );
  }
  const denials = toolPermissionDenials(params.output);
  if (denials.length > 0) {
    reasons.push(
      `${denials.length} tool permission denial(s) in executor output ` +
        `(first: ${bounded(denials[0]!, MAX_DENIAL_SAMPLE_LENGTH)})`,
    );
  }
  if (reasons.length === 0) return undefined;
  return bounded(
    `${reasons.join("; ")}; executor reported complete; next: ${params.resumeHint}`,
    MAX_REASON_LENGTH,
  );
}

/** Marker at the head of the block reason for an edit executor that did nothing (PJR-B0TV). */
export const EMPTY_EXECUTOR_RUN_MARKER = "executor produced no changes and no output";

// provider が「出力が無い」ことを示す既知の stderr の文言。
const NO_OUTPUT_STDERR_PATTERNS: readonly RegExp[] = [
  // agy（jetski）: headless で確認できない権限が自動で拒否され、何も出力しなかった。
  /no output produced/iu,
];

/** Stderr lines that a provider prints when it produced no output, in order of appearance. */
export function knownNoOutputLines(stderr: string): string[] {
  const seen = new Set<string>();
  for (const line of stderr.split("\n")) {
    const trimmed = line.trim();
    if (trimmed && NO_OUTPUT_STDERR_PATTERNS.some((pattern) => pattern.test(trimmed))) {
      seen.add(trimmed);
    }
  }
  return [...seen];
}

/**
 * Why an edit executor that exited 0 must not be treated as successful because it changed no
 * file and left no final message, or undefined. A run without changes whose final message
 * explains that nothing needed to change still goes to the reporter.
 */
export function emptyExecutorRunFailure(params: {
  mode: string | undefined;
  evidence: {
    changes: ReadonlyArray<unknown>;
    attempt_changes?: ReadonlyArray<unknown>;
    final_message: string;
  };
  stderr: string;
  resumeHint: string;
}): string | undefined {
  if ((params.mode ?? "edit") !== "edit") return undefined;
  const changes = params.evidence.attempt_changes ?? params.evidence.changes;
  if (changes.length > 0 || params.evidence.final_message.trim()) return undefined;
  const known = knownNoOutputLines(params.stderr);
  const detail =
    known.length > 0
      ? `; provider stderr: ${bounded(known[0]!, MAX_REASON_LENGTH / 2)}`
      : "; no known provider stderr";
  return bounded(
    `${EMPTY_EXECUTOR_RUN_MARKER} (0 changed files, empty final_message)${detail}; ` +
      `next: ${params.resumeHint}`,
    MAX_REASON_LENGTH,
  );
}

/** Whether a block reason records the missing product changes, for status warnings. */
export function isNoProductChangesReason(reason: string | undefined): boolean {
  return typeof reason === "string" && reason.includes(NO_PRODUCT_CHANGES_MARKER);
}

/**
 * `exec status` warning lines for waiting register items and blocked schedule tasks whose block
 * reason records missing product changes. Sorted by ID.
 */
export function noProductChangeWarnings(input: {
  registerItems: ReadonlyArray<{ id: string; status: string; blockReason?: string }>;
  tasks: ReadonlyArray<{ taskId: string; state: string; lastMsg?: string }>;
}): string[] {
  const lines = [
    ...input.registerItems
      .filter((item) => item.status === "waiting" && isNoProductChangesReason(item.blockReason))
      .map((item) => ({
        id: item.id,
        line: `${item.id} (register, waiting): ${item.blockReason}`,
      })),
    ...input.tasks
      .filter((task) => task.state === "blocked" && isNoProductChangesReason(task.lastMsg))
      .map((task) => ({ id: task.taskId, line: `${task.taskId} (blocked): ${task.lastMsg}` })),
  ];
  return lines.sort((a, b) => a.id.localeCompare(b.id)).map((entry) => entry.line);
}
