import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { gitEnvironment } from "../shared/git-environment.js";
import type { ExecEvidence } from "./evidence.js";
import {
  deriveReporterFacts,
  mechanicallyNotApplicableReason,
  runnerOwnedValidationReason,
  type ReporterOutput,
  type ReviewReporterOutput,
} from "./reporter.js";
import { REPORTER_FINDING_KEYS, type ReporterFinding } from "./reporter-output.js";
import {
  encloseBareHttpUrls,
  escapeMarkdownInline,
  trimCodeSpanPadding,
  unescapeBackticksWhenUniform,
} from "./shared.js";
import type { Approach } from "./types.js";
import type { CondenseRecord } from "../shared/condense-records.js";
import { inlineCode } from "./plans-grade-findings.js";

// reporter の出力と runner の事実から result の本文（edit / review の章と修正・保持の記録）を描く。
// frontmatter の扱いとファイルへの書き出しは results.ts が持つ。

export const MAX_INDIVIDUAL_CHANGED_FILES = 50;

export type RenderEditReporterOptions = {
  lineStats?: Map<string, { additions: number; deletions: number }>;
  worktreeDir?: string;
  maxIndividualChangedFiles?: number;
  approach?: Approach;
};

// approach のある実行で result の第4章に書き出す見出し。
export const APPROACH_SECTION_HEADING = "## 4. 進め方と型の適用";

// 山括弧は HTML と解釈されないよう文字参照にする。HTTP(S) の autolink（`<https://...>`）は
// MD034 に合う URL の書き方なので、山括弧を残す。
function reporterInlineText(value: string): string {
  return value
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/<(?!https?:\/\/[^<>\s]+>)|(?<!<https?:\/\/[^<>\s]+)>/g, (bracket) =>
      bracket === "<" ? "&lt;" : "&gt;",
    )
    .trim();
}

// reporter / executor 由来の自由記述は result の Markdown 本文へ直接入る。改行や山括弧を
// 正規化したうえで、強調と解釈される `_` / `*` 入りの ASCII トークンを code span にする。
// escapeMarkdownInline は既存の code span を保持するため、agent が意図して付けた書式は二重化しない。
// executor の申し送りなど reporter の修復を通らない文も描くため、素の URL の autolink 化（MD034）と
// コードスパンの前後の空白の除去（MD038）もここで行う（PJR-5C3M）。
function reporterFreeText(value: string): string {
  return escapeMarkdownInline(
    trimCodeSpanPadding(
      encloseBareHttpUrls(unescapeBackticksWhenUniform(reporterInlineText(value))),
    ),
  );
}

// reporter や runner の文を `- ` の箇条書きに描くとき、文が自前のリスト記号（`1.`・`1)`・
// `-`・`*`・`+`）で始まると `- 1. ...` が入れ子のリストとして解釈され、markdownlint の
// MD029 などに当たって pre-commit hook で記帳の commit が失敗する。箇条書きの記号は runner が
// 付けるため、先頭の記号は外す（番号の意味は箇条書きの順序で保たれる）。
export function stripLeadingListMarker(text: string): string {
  let current = text.trim();
  for (;;) {
    const next = current.replace(/^(?:\d{1,9}[.)]|[-*+])(?:\s+|$)/u, "").trim();
    if (next === current) return current;
    current = next;
  }
}

function reporterBulletList(values: string[], empty: string): string {
  if (values.length === 0) return `- ${empty}`;
  return values
    .map((value) => reporterFreeText(stripLeadingListMarker(reporterInlineText(value))))
    .map((text) => `- ${text || empty}`)
    .join("\n");
}

const FINDING_TABLE_HEADER = ["No", "段", "箇所", "指摘", "直した案", "根拠", "印"] as const;

// 表のセルは 1 行で、区切りの `|` を含められない。reporter の文の改行は空白にし、
// `|` は既にエスケープ済みのものも含めて `\|` 1 つにそろえる（二重のエスケープで列がずれないように）。
export function reporterTableCell(value: string): string {
  return reporterFreeText(value).replace(/\\?\|/g, "\\|") || "-";
}

// 指摘は reporter が構造（findings）で渡し、runner が表を描く。reporter の文は改行を
// 空白へ変えて描くため、文の中に表を書かせても 1 行に詰まる（PJR-ANF0）。
export function renderFindingsTable(findings: readonly ReporterFinding[]): string {
  return [
    `| ${FINDING_TABLE_HEADER.join(" | ")} |`,
    `| ${FINDING_TABLE_HEADER.map(() => "---").join(" | ")} |`,
    ...findings.map(
      (finding) =>
        `| ${REPORTER_FINDING_KEYS.map((key) => reporterTableCell(finding[key])).join(" | ")} |`,
    ),
  ].join("\n");
}

// kata-guide の指摘書式（No: 段 / 箇所 / 指摘 / 直した案 / 根拠 / 印）で
// findings へ移した項目だけを除く。No への言及だけで要判断の理由などを消さない。
// 本文の言い換えには依存せず No と段で照合し、元の evidence は変更しない。
function handoffWithoutFindings(
  handoff: readonly string[],
  findings: readonly ReporterFinding[] = [],
): string[] {
  const identityText = (value: string): string =>
    reporterInlineText(value).replace(/[`*]/g, "").trim();
  const identities = new Set(
    findings.map((finding) =>
      JSON.stringify([identityText(finding.no), identityText(finding.stage)]),
    ),
  );
  return handoff.filter((note) => {
    const columns = stripLeadingListMarker(reporterInlineText(note)).split(/\s+\/\s+/u);
    // 欄内のパスなどにも / が入りうるため、列数の上限は設けない。
    if (columns.length < 6 || columns.some((column) => column.trim() === "")) return true;
    const identity = identityText(columns[0]!).match(/^(.+?)\s*[:：]\s*(.+)$/u);
    if (!identity) return true;
    return !identities.has(JSON.stringify([identity[1]!.trim(), identity[2]!.trim()]));
  });
}

export function findGitRoot(startDir: string): string | null {
  try {
    let current = resolve(startDir);
    while (true) {
      if (existsSync(join(current, ".git"))) {
        return current;
      }
      const parent = dirname(current);
      if (parent === current) return null;
      current = parent;
    }
  } catch {
    return null;
  }
}

function collectGitLineStats(
  worktreeDir: string,
  files: readonly { path: string; status: string }[],
): Map<string, { additions: number; deletions: number }> {
  const stats = new Map<string, { additions: number; deletions: number }>();
  try {
    const raw = execFileSync("git", ["diff", "--numstat", "-z", "HEAD", "--"], {
      cwd: worktreeDir,
      env: gitEnvironment(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const parts = raw.split("\0");
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!part) continue;
      const match = part.match(/^(\d+|-)\t(\d+|-)\t(.*)$/);
      if (match) {
        const adds = match[1] === "-" ? 0 : parseInt(match[1]!, 10);
        const dels = match[2] === "-" ? 0 : parseInt(match[2]!, 10);
        let p = match[3]!;
        if (!p && i + 2 < parts.length) {
          const oldPath = parts[++i]!;
          const newPath = parts[++i]!;
          p = newPath;
          stats.set(newPath, { additions: adds, deletions: dels });
          stats.set(`${oldPath} -> ${newPath}`, { additions: adds, deletions: dels });
          continue;
        }
        stats.set(p, { additions: adds, deletions: dels });
      }
    }
  } catch {
    // git diff failed or worktree is not a git repository
  }

  for (const file of files) {
    const targetPath = file.path.includes(" -> ") ? file.path.split(" -> ")[1]! : file.path;
    if (!stats.has(targetPath) && !stats.has(file.path)) {
      if (file.status === "??" || file.status.includes("A")) {
        try {
          const fullPath = join(worktreeDir, targetPath);
          if (existsSync(fullPath)) {
            const stat = statSync(fullPath);
            if (stat.isFile()) {
              const fileContent = readFileSync(fullPath, "utf8");
              const lines = fileContent.length === 0 ? 0 : fileContent.split("\n").length;
              const entry = { additions: lines, deletions: 0 };
              stats.set(targetPath, entry);
              if (file.path !== targetPath) {
                stats.set(file.path, entry);
              }
            }
          }
        } catch {
          // ignore unreadable files
        }
      }
    }
  }

  return stats;
}

function formatMissingSummary(
  file: { path: string; status: string },
  stats?: { additions: number; deletions: number },
): string {
  const isRename = file.status.includes("R") || file.path.includes(" -> ");
  const isAdd = file.status === "??" || file.status.includes("A");
  const isDelete = file.status.includes("D");

  let action: string;
  if (isRename) {
    const oldPath = file.path.includes(" -> ") ? file.path.split(" -> ")[0]! : undefined;
    action = oldPath ? `名前の変更（${reporterInlineText(oldPath)} から）` : "名前の変更";
  } else if (isAdd) {
    action = "追加";
  } else if (isDelete) {
    action = "削除";
  } else {
    action = "変更";
  }

  if (stats !== undefined) {
    return `${action}、+${stats.additions} / -${stats.deletions} 行`;
  }
  return action;
}

function getFileDirectory(filePath: string): string {
  let cleanPath = filePath;
  let repoPrefix = "";
  if (filePath.includes(":")) {
    const colonIdx = filePath.indexOf(":");
    repoPrefix = filePath.slice(0, colonIdx + 1);
    cleanPath = filePath.slice(colonIdx + 1);
  }
  const dir = dirname(cleanPath).split(sep).join("/");
  if (dir === "." || dir === "") {
    return repoPrefix ? `${repoPrefix}./` : "./";
  }
  return repoPrefix ? `${repoPrefix}${dir}/` : `${dir}/`;
}

export function renderEditReporterBody(
  output: Extract<ReporterOutput, { mode: "edit" }>,
  evidence: ExecEvidence,
  options?: RenderEditReporterOptions,
): string {
  const facts = deriveReporterFacts(evidence);
  const lineStats =
    options?.lineStats ??
    (options?.worktreeDir
      ? collectGitLineStats(options.worktreeDir, facts.changed_files)
      : undefined);
  const summariesByPath = new Map<string, string>();
  for (const file of output.changed_files) {
    // The evidence path list remains authoritative. Ignore invented paths and keep the first
    // description when a reporter repeats a path so rendering stays deterministic.
    if (!summariesByPath.has(file.path)) summariesByPath.set(file.path, file.summary);
  }

  const maxIndividual = options?.maxIndividualChangedFiles ?? MAX_INDIVIDUAL_CHANGED_FILES;
  let changedFiles: string;

  if (facts.changed_files.length === 0) {
    changedFiles = "- なし";
  } else if (facts.changed_files.length <= maxIndividual) {
    changedFiles = facts.changed_files
      .map((file) => {
        const displayPath = file.path.includes(" -> ") ? file.path.split(" -> ")[1]! : file.path;
        const reporterSummary = summariesByPath.get(displayPath) ?? summariesByPath.get(file.path);
        const summary =
          reporterSummary !== undefined && reporterSummary.trim().length > 0
            ? reporterSummary
            : formatMissingSummary(file, lineStats?.get(displayPath) ?? lineStats?.get(file.path));
        return `- \`${reporterInlineText(displayPath).replace(/`/g, "'")}\`: ${reporterFreeText(summary)}`;
      })
      .join("\n");
  } else {
    // Over threshold: list described files individually, and group undescribed files by directory.
    const describedFiles: Array<{
      displayPath: string;
      summary: string;
    }> = [];
    const undescribedFiles: Array<{
      displayPath: string;
      file: (typeof facts.changed_files)[number];
    }> = [];
    const describedCountByDir = new Map<string, number>();

    for (const file of facts.changed_files) {
      const displayPath = file.path.includes(" -> ") ? file.path.split(" -> ")[1]! : file.path;
      const reporterSummary = summariesByPath.get(displayPath) ?? summariesByPath.get(file.path);
      if (reporterSummary !== undefined && reporterSummary.trim().length > 0) {
        describedFiles.push({ displayPath, summary: reporterSummary });
        const dir = getFileDirectory(displayPath);
        describedCountByDir.set(dir, (describedCountByDir.get(dir) ?? 0) + 1);
      } else {
        undescribedFiles.push({ displayPath, file });
      }
    }

    const lines: string[] = [];
    for (const entry of describedFiles) {
      lines.push(
        `- \`${reporterInlineText(entry.displayPath).replace(/`/g, "'")}\`: ${reporterFreeText(entry.summary)}`,
      );
    }

    type DirGroup = {
      count: number;
      operations: Map<string, number>;
      additions: number;
      deletions: number;
      hasLineStats: boolean;
    };
    const dirGroups = new Map<string, DirGroup>();

    for (const entry of undescribedFiles) {
      const dir = getFileDirectory(entry.displayPath);
      let group = dirGroups.get(dir);
      if (!group) {
        group = {
          count: 0,
          operations: new Map<string, number>(),
          additions: 0,
          deletions: 0,
          hasLineStats: false,
        };
        dirGroups.set(dir, group);
      }
      group.count++;

      const isRename = entry.file.status.includes("R") || entry.file.path.includes(" -> ");
      const isAdd = entry.file.status === "??" || entry.file.status.includes("A");
      const isDelete = entry.file.status.includes("D");
      const op = isRename ? "名前の変更" : isAdd ? "追加" : isDelete ? "削除" : "変更";
      group.operations.set(op, (group.operations.get(op) ?? 0) + 1);

      const stats = lineStats?.get(entry.displayPath) ?? lineStats?.get(entry.file.path);
      if (stats !== undefined) {
        group.additions += stats.additions;
        group.deletions += stats.deletions;
        group.hasLineStats = true;
      }
    }

    const sortedDirs = [...dirGroups.keys()].sort((a, b) => a.localeCompare(b));
    const operationOrder = ["変更", "追加", "削除", "名前の変更"];

    for (const dir of sortedDirs) {
      const group = dirGroups.get(dir)!;
      const describedInDir = describedCountByDir.get(dir) ?? 0;
      const countText = describedInDir > 0 ? `ほか ${group.count} 件` : `${group.count} 件`;

      const sortedOps = [...group.operations.keys()].sort((a, b) => {
        const idxA = operationOrder.indexOf(a);
        const idxB = operationOrder.indexOf(b);
        return (idxA === -1 ? 999 : idxA) - (idxB === -1 ? 999 : idxB);
      });
      const opParts = sortedOps.map((op) => `${op} ${group.operations.get(op)} 件`);
      const lineStatsPart = group.hasLineStats
        ? `、+${group.additions} / -${group.deletions} 行`
        : "";
      lines.push(
        `- \`${reporterInlineText(dir)}\`: ${countText}（${opParts.join("、")}${lineStatsPart}）`,
      );
    }

    changedFiles = lines.length === 0 ? "- なし" : lines.join("\n");
  }
  const unchangedTargetNotes = (evidence?.target_coverage ?? [])
    .filter((entry) => entry.status === "unchanged")
    .map((entry) => {
      const target = reporterInlineText(entry.target).replace(/`/g, "'");
      return `対象 \`${target}\` は未変更: ${reporterFreeText(entry.reason)}`;
    });
  const humanValidationNotes = evidence.validations
    .filter(
      (validation) => validation.source !== "runner" && validation.status === "requires_human",
    )
    .map((validation) => {
      const command = reporterInlineText(validation.command).replace(/`/g, "'");
      const summary = reporterFreeText(validation.summary) || "要約なし";
      return `人の確認が必要: \`${command}\`（${summary}）`;
    });
  const notApplicableValidationNotes = evidence.validations
    .filter(
      (validation) => validation.source !== "runner" && validation.status === "not_applicable",
    )
    .map((validation) => {
      const command = reporterInlineText(validation.command).replace(/`/g, "'");
      const reason = reporterFreeText(validation.reason ?? "") || "理由なし";
      return `適用外の検証: \`${command}\`（${reason}）`;
    });
  const changedPaths = evidence.changes.map((change) => change.path);
  const runnerOwnedValidationNotes = evidence.validations
    .filter((validation) => validation.source !== "runner" && validation.status === "not_run")
    .flatMap((validation) => {
      const reason = runnerOwnedValidationReason(validation.command);
      if (reason === undefined) return [];
      const command = reporterInlineText(validation.command).replace(/`/g, "'");
      return [`runner が担う検証: \`${command}\`（${reporterFreeText(reason)}）`];
    });
  const runnerJudgedNotApplicableNotes = evidence.validations
    .filter((validation) => validation.source !== "runner" && validation.status === "not_run")
    .flatMap((validation) => {
      const reason = mechanicallyNotApplicableReason(validation.command, { changedPaths });
      if (reason === undefined) return [];
      const command = reporterInlineText(validation.command).replace(/`/g, "'");
      return [`適用外の検証（runner の判定）: \`${command}\`（${reporterFreeText(reason)}）`];
    });
  const rateLimitRecoveryNotes = (evidence.rate_limit_events ?? []).map((event) =>
    event.action === "wait"
      ? `rate limit 後に ${event.resume_at ?? "再開可能時刻"} まで待ち、${event.to_actor} で ${event.resumed_at} に再開`
      : `${event.trigger === "connection_error" ? "接続エラー" : "rate limit"}後に ${event.from_actor} から ${event.to_actor} へ切り替え、${event.resumed_at} に再開`,
  );
  return [
    options?.approach === "condense" ? "# Condense Result" : "# Edit Result",
    "",
    "## 1. 実施内容",
    "",
    reporterBulletList(output.summary, "実施内容なし"),
    ...(output.findings !== undefined && output.findings.length > 0
      ? ["", renderFindingsTable(output.findings)]
      : []),
    "",
    "## 2. 変更ファイル",
    "",
    changedFiles,
    "",
    "## 3. 申し送り",
    "",
    reporterBulletList(
      [
        ...new Set(
          handoffWithoutFindings([...output.handoff, ...(evidence.handoff ?? [])], output.findings),
        ),
        ...unchangedTargetNotes,
        ...notApplicableValidationNotes,
        ...runnerOwnedValidationNotes,
        ...runnerJudgedNotApplicableNotes,
        ...humanValidationNotes,
        ...rateLimitRecoveryNotes,
      ],
      "なし",
    ),
    "",
    options?.approach ? APPROACH_SECTION_HEADING : "## 4. 進め方",
    "",
    reporterFreeText(output.approach),
  ].join("\n");
}

// review result の章立ては xrr-template.md と一致させる。review は成果物を再評価しないため、
// 観点別の結果ではなく評価結果の確認・判断根拠・改善指示・verdict を記録する。
export function renderReviewReporterBody(
  output: ReviewReporterOutput,
  evidence: ExecEvidence,
): string {
  const rateLimitRecoveryNotes = (evidence.rate_limit_events ?? []).map((event) =>
    event.action === "wait"
      ? `rate limit 後に ${event.resume_at ?? "再開可能時刻"} まで待ち、${event.to_actor} で ${event.resumed_at} に再開`
      : `${event.trigger === "connection_error" ? "接続エラー" : "rate limit"}後に ${event.from_actor} から ${event.to_actor} へ切り替え、${event.resumed_at} に再開`,
  );
  return [
    "# Review Result",
    "",
    "## 1. 評価結果の確認",
    "",
    reporterFreeText(output.grade_check),
    "",
    "## 2. 判断根拠",
    "",
    reporterBulletList([...output.rationale, ...rateLimitRecoveryNotes], "なし"),
    "",
    "## 3. 未充足事項・改善指示",
    "",
    reporterBulletList(output.improvements, "なし"),
    "",
    "## 4. approach に応じた確認",
    "",
    reporterFreeText(output.approach),
    "",
    "## 5. decision",
    "",
    `- verdict: ${output.verdict}`,
  ].join("\n");
}

export function renderCondenseRecords(records: CondenseRecord[]): string {
  if (!records.length) return "なし";
  const cell = (text: string): string => inlineCode(text).replaceAll("|", "\\|");
  return [
    "| 場所（修正前） | 種類 | 直し方 | 残した理由／意味の維持 | 原因 |",
    "| --- | --- | --- | --- | --- |",
    ...records.map((record) => {
      const cause =
        record.cause.type === "kata"
          ? `kata:${record.cause.kind}; location=${record.cause.location}`
          : "document";
      return `| ${[record.location, record.category, record.action, record.reason, cause].map(cell).join(" | ")} |`;
    }),
  ].join("\n");
}
