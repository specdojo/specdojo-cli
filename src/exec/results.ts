import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { buildSpecdojoFrontmatter, parseSpecdojoDocument } from "../docs/frontmatter-namespace.js";
import { resolveSpecdojoPath, resolveSpecdojoPathIfExists } from "../docs/template-resolution.js";
import { dump } from "../shared/yaml.js";
import type { ExecEvidence } from "./evidence.js";
import { formatMarkdownFile } from "./format.js";
import type { ReporterOutput } from "./reporter.js";
import {
  isRunRecordPath,
  listRunRecords,
  recordPathForRead,
  recordStem,
  resolveRunPlanRef,
  resultForPlan,
  taskRecordPaths,
} from "./run-records.js";
import {
  expandTemplate,
  inlineCodeFrontmatterAnglePlaceholders,
  stripTerminalControlSequences,
} from "./shared.js";
import type { Approach, ExecResultMeta, TaskMode, TaskOrigin } from "./types.js";

import { isCondenseRecords, type CondenseRecord } from "../shared/condense-records.js";
import { execOutputLocale, execTranslator } from "./messages/index.js";
import {
  APPROACH_SECTION_HEADING,
  findGitRoot,
  renderCondenseRecords,
  renderEditReporterBody,
  renderReviewReporterBody,
  type RenderEditReporterOptions,
} from "./result-reporter-body.js";

// reporter の本文の描画は result-reporter-body.ts に分けた。既存の import の入口を保つため再 export する。
export {
  APPROACH_SECTION_HEADING,
  MAX_INDIVIDUAL_CHANGED_FILES,
  renderEditReporterBody,
  renderFindingsTable,
  reporterTableCell,
  stripLeadingListMarker,
  type RenderEditReporterOptions,
} from "./result-reporter-body.js";

// ---------------------------------------------------------------------------
// Frontmatter helpers
// ---------------------------------------------------------------------------

// frontmatter から読んだ origin を検証して返す。未知の値は採用せず undefined（= schedule）
// として扱う。status 更新のたびに meta を組み直すため、既存値の持ち回しに使う。
function parseOrigin(value: string | undefined): TaskOrigin | undefined {
  return value === "register" || value === "schedule" || value === "job" ? value : undefined;
}

// js-yaml に単一スカラーとして直列化させ、通常の識別子は従来どおり plain style のまま
// 保つ。改行を含む値だけは block scalar を frontmatter の行配列へ安全に埋め込めないため、
// YAML 1.2 でも有効な JSON の二重引用符形式へフォールバックする。
function serializeYamlString(value: string): string {
  const serialized = dump(value, { lineWidth: -1, noRefs: true }).replace(/\n$/, "");
  return serialized.includes("\n") ? JSON.stringify(value) : serialized;
}

// executor 由来の condense の記録を frontmatter へ書き写す前に、コードスパン外の山括弧を
// code span 化する。むき出しの `<provider>` などは lint-fm で失敗する（PJR-V141）。
// 既に code span の語は変えないため、再シリアライズでも値は変わらない。
function frontmatterCondenseRecords(records: CondenseRecord[]): CondenseRecord[] {
  return records.map((record) => ({
    ...record,
    location: inlineCodeFrontmatterAnglePlaceholders(record.location),
    reason: inlineCodeFrontmatterAnglePlaceholders(record.reason),
    cause:
      record.cause.type === "kata"
        ? {
            ...record.cause,
            location: inlineCodeFrontmatterAnglePlaceholders(record.cause.location),
          }
        : record.cause,
  }));
}

function serializeFrontmatter(meta: ExecResultMeta): string {
  const inner = [
    `id: ${serializeYamlString(meta.id)}`,
    `type: ${meta.type}`,
    `task_id: ${serializeYamlString(meta.task_id)}`,
    `mode: ${meta.mode}`,
    `status: ${meta.status}`,
    `project_id: ${serializeYamlString(meta.project_id)}`,
  ];
  if (meta.origin) inner.push(`origin: ${meta.origin}`);
  if (meta.job_id) inner.push(`job_id: ${serializeYamlString(meta.job_id)}`);
  if (meta.run_id) inner.push(`run_id: ${serializeYamlString(meta.run_id)}`);
  if (meta.plan_ref) inner.push(`plan_ref: ${serializeYamlString(meta.plan_ref)}`);
  inner.push(`started_at: ${JSON.stringify(meta.started_at)}`);
  if (meta.completed_at) inner.push(`completed_at: ${JSON.stringify(meta.completed_at)}`);
  if (meta.agent) inner.push(`agent: ${serializeYamlString(meta.agent)}`);
  if (meta.execution) inner.push(`execution: ${meta.execution}`);
  if (meta.approach) inner.push(`approach: ${meta.approach}`);
  if (meta.targets && meta.targets.length > 0) {
    inner.push("targets:");
    for (const target of meta.targets) inner.push(`  - ${serializeYamlString(target)}`);
  }
  if (meta.condense_records) {
    inner.push(
      ...dump(
        { condense_records: frontmatterCondenseRecords(meta.condense_records) },
        { lineWidth: -1, noRefs: true },
      )
        .trimEnd()
        .split("\n"),
    );
  }
  // reason は agent stderr や subprocess の生出力由来で任意文字を含みうる。まず ANSI エスケープ
  // シーケンスや制御文字を除去し（色付き hook 出力が result 表示を壊すのを防ぐ）、JSON の
  // 文字列形式で YAML へ埋め込む。改行・引用符・バックスラッシュも値を変えずに保持できる。
  if (meta.block_reason) {
    // executor の stderr（`blocked: <reason>` など）の山括弧も lint-fm で失敗するため code span 化する。
    const safeReason = inlineCodeFrontmatterAnglePlaceholders(
      stripTerminalControlSequences(meta.block_reason),
    );
    inner.push(`block_reason: ${JSON.stringify(safeReason)}`);
  }
  return buildSpecdojoFrontmatter(inner);
}

// exec-result frontmatter は `specdojo:` 名前空間配下にある。YAML パース後、スカラー値を
// 文字列へ寄せて Record<string, string> として返す（引用符の正規化は js-yaml が行う）。
// targets はリスト値のため meta とは別に返し、再シリアライズで欠落しないようにする。
function parseFrontmatter(content: string): {
  meta: Record<string, string>;
  targets?: string[];
  condenseRecords?: CondenseRecord[];
  body: string;
} {
  const { data, body } = parseSpecdojoDocument(content);
  const meta: Record<string, string> = {};
  let targets: string[] | undefined;
  for (const [key, value] of Object.entries(data)) {
    if (key === "targets" && Array.isArray(value)) {
      const list = value.filter((entry): entry is string => typeof entry === "string");
      if (list.length > 0) targets = list;
      continue;
    }
    if (typeof value === "string") meta[key] = value;
    else if (typeof value === "number" || typeof value === "boolean") meta[key] = String(value);
  }
  return {
    meta,
    ...(targets ? { targets } : {}),
    body,
    ...(isCondenseRecords(data.condense_records) ? { condenseRecords: data.condense_records } : {}),
  };
}

function frontmatterWithBody(frontmatter: string, body: string): string {
  return `${frontmatter}\n\n${body.replace(/^\n+/, "")}`;
}

// ---------------------------------------------------------------------------
// Template-based generation (edit-result / review-result テンプレートの展開)
// ---------------------------------------------------------------------------

function templateFileName(mode: TaskMode): string {
  return mode === "review" ? "xrr-template.md" : "xer-template.md";
}

// finalize / bootstrap-finalize は human 確定タスクの approach。result は確認記録
// （done_criteria チェックリスト・確定対象・確定判断）を持つ専用テンプレートを使う。
function isFinalizeApproach(approach: Approach | undefined): boolean {
  return approach === "finalize" || approach === "bootstrap-finalize";
}

function execResultDocId(projectId: string, mode: TaskMode, localBase: string): string {
  const prefix = mode === "review" ? "xrr" : "xer";
  const localId = `${prefix}-${localBase.toLowerCase()}`;
  return projectId ? `${projectId}:${localId}` : localId;
}

// Human draft results guide scaffold/context entry; finalize results guide confirmation.
// Other approaches use their specialized result or the standard mode template.
function loadResultTemplate(
  mode: TaskMode,
  approach: Approach | undefined,
  execution?: "agent" | "human",
): string {
  if (mode === "edit" && execution === "human" && approach === "draft") {
    return readFileSync(
      resolveSpecdojoPath("docs/ja/specdojo/exec-templates/xer-human-draft-template.md"),
      "utf8",
    );
  }
  if (mode === "edit" && approach === "condense") {
    return readFileSync(
      resolveSpecdojoPath("docs/ja/specdojo/exec-templates/xer-condense-template.md"),
      "utf8",
    );
  }
  if (mode === "edit" && approach === "cross-deliverable-dedup") {
    const crossDeliverablePath = resolveSpecdojoPathIfExists(
      "docs/ja/specdojo/exec-templates/xer-cross-deliverable-dedup-template.md",
    );
    if (crossDeliverablePath) return readFileSync(crossDeliverablePath, "utf8");
  }
  if (mode === "edit" && isFinalizeApproach(approach)) {
    const finalizePath = resolveSpecdojoPathIfExists(
      `docs/ja/specdojo/exec-templates/xer-human-${approach}-template.md`,
    );
    if (finalizePath) return readFileSync(finalizePath, "utf8");
  }
  const templatePath = resolveSpecdojoPath(
    `docs/ja/specdojo/exec-templates/${templateFileName(mode)}`,
  );
  return readFileSync(templatePath, "utf8");
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function resultPathForTask(executionPath: string, nameBase: string): string {
  return recordPathForRead(executionPath, "result", nameBase);
}

// A unique-name run retains every attempt as a separate result. When a new result is scaffolded,
// close older unfinished attempts for the same task so they no longer look active or actionable.
// Fixed-name runs return before this helper is reached and continue to reuse their single result.
async function supersedePriorResults(
  resultsDir: string,
  taskId: string,
  nextResultPath: string,
  supersededAt: string,
): Promise<string[]> {
  const supersededPaths: string[] = [];
  for (const candidatePath of listRunRecords(resultsDir, "result")) {
    if (candidatePath === nextResultPath) continue;

    let meta: Record<string, string>;
    try {
      meta = parseFrontmatter(readFileSync(candidatePath, "utf8")).meta;
    } catch {
      // A malformed unrelated historical result must not prevent a new run from starting. It will
      // remain visible to the normal frontmatter/schema validation and can be repaired separately.
      continue;
    }
    if (
      meta.type !== "exec-result" ||
      meta.task_id !== taskId ||
      (meta.status !== "in_progress" && meta.status !== "blocked")
    ) {
      continue;
    }
    await updateResultStatus(candidatePath, "superseded", supersededAt);
    supersededPaths.push(candidatePath);
  }
  return supersededPaths;
}

// 非推奨: PJR-1SN2 より前の見出し。書き出さず、既存の result や手元に写した雛形を読むためだけに残す。
// PJR-T2X5 により少なくとも 1 つの minor の版のあいだ残す。外す版は _UNDECIDED_。
// i18n-exempt: 雛形と既存の result の見出しを読み取る形。書き出さない。
export const LEGACY_APPROACH_SECTION_HEADING = "## 4. 進め方と実践の型の適用";

// result の本文から第4章の見出し（新旧どちらか）を探す。見つからなければ null。
export function findApproachSectionHeading(content: string): string | null {
  const lines = content.split(/\r?\n/);
  return (
    [APPROACH_SECTION_HEADING, LEGACY_APPROACH_SECTION_HEADING].find((heading) =>
      lines.includes(heading),
    ) ?? null
  );
}

// i18n-exempt: result の雛形の一部で、記入する agent への指示の文（PJR-BRCG）。
const APPROACH_SECTION_WITH_APPROACH = [
  APPROACH_SECTION_HEADING,
  "",
  "_TODO_: `approach` に従ってどう進めたか、その進め方の中で型（rulebook / recipe / sample / template）をどう適用したかを記入する（`draft` で任された範囲・提案値ごとの出典と選定理由・反映した元の指示、`fully-guided` で rulebook / recipe / sample に沿って既存成果物をどう磨き込んだか、`recipe-guided` で recipe のみを基準にした内容、`freeform` で型より優先した実例やプロジェクト文脈、`retrofit` で実際に参照した実装パス・抽出した現在動作・反映/新設判断・未反映の乖離・未確認範囲、`rulebook-authoring` などの authoring 系で手本から一般化した内容・変更しなかった手本・参照の付け替えまたは見送り、`rulebook-maintenance` などの maintenance 系で見直した型とその根拠、など）。型を基準にしなかった場合は、その判断と代わりに根拠にした内容も記入する。複数文書間に矛盾があり rulebook を正として判断した箇所、参照範囲から外れていた文書とその代わりに根拠にした内容があれば、あわせて記録する。",
].join("\n");

// i18n-exempt: result の雛形の一部で、記入する agent への指示の文（PJR-BRCG）。
const APPROACH_SECTION_WITHOUT_APPROACH = [
  "## 4. 進め方",
  "",
  "_TODO_: どう進めたか、根拠にした文書や規約を記入する。",
].join("\n");

// approach の無い実行では、雛形に書かれた第4章を「進め方」の節に直す。
// 古い見出しの節（非推奨）は本文が今の記入指示と一致しないため、次の章の手前まで置き換える。
// i18n-exempt: 日本語版だけの雛形の見出しを読み取る形。
export function withoutApproachGuidance(content: string): string {
  const heading = findApproachSectionHeading(content);
  if (heading === APPROACH_SECTION_HEADING) {
    return content.replace(APPROACH_SECTION_WITH_APPROACH, APPROACH_SECTION_WITHOUT_APPROACH);
  }
  if (heading === LEGACY_APPROACH_SECTION_HEADING) {
    return content.replace(
      /^## 4\. 進め方と実践の型の適用\r?\n[\s\S]*?(?=\r?\n## |$(?![\s\S]))/m,
      `${APPROACH_SECTION_WITHOUT_APPROACH}\n`,
    );
  }
  return content;
}

type ResultLocationInput = {
  executionPath: string;
  taskId: string;
  planRef?: string;
  origin?: TaskOrigin;
  runId?: string;
  stem?: string;
};

function scaffoldResultStem(opts: ResultLocationInput): string {
  const { planRef } = opts;
  return opts.stem ?? (planRef && isRunRecordPath(planRef) ? recordStem(planRef) : opts.taskId);
}

/** Path `scaffoldResult` writes for these inputs, without writing anything. */
export function scaffoldResultPath(opts: ResultLocationInput): string {
  const { executionPath, taskId, planRef } = opts;
  return planRef && isRunRecordPath(planRef)
    ? resultForPlan(resolveRunPlanRef(executionPath, planRef))
    : taskRecordPaths(executionPath, taskId, opts.runId ?? scaffoldResultStem(opts), opts.origin)
        .result;
}

export async function scaffoldResult(opts: {
  executionPath: string;
  taskId: string;
  mode: TaskMode;
  projectId: string;
  planRef?: string;
  agent: string;
  startedAt: string;
  execution?: "agent" | "human";
  approach?: Approach;
  // 登録簿項目は "register"、job runは "job"。省略時はschedule由来として扱う。
  origin?: TaskOrigin;
  jobId?: string;
  runId?: string;
  // タスクが対象とする文書の doc id リスト（plan frontmatter の targets と同じ規則）。
  targets?: string[];
  // finalize / bootstrap-finalize の result に焼き込む確認記録セクション（catalog から解決）。
  finalizeSections?: { doneCriteriaChecklist: string; targetsChecklist: string };
  // Shared plan/result stem. Defaults to taskId (fixed-name worktree/claim flow); in-place
  // callers pass a unique stem so file name and doc id stay unique and the result is tied to its plan.
  stem?: string;
}): Promise<{ resultPath: string; created: boolean; supersededPaths: string[] }> {
  const { executionPath, taskId, mode, projectId, planRef, agent, startedAt, approach } = opts;
  if (approach === "condense" && (mode !== "edit" || opts.targets?.length !== 1)) {
    throw new Error("condense requires edit mode and exactly one target");
  }
  const stem = scaffoldResultStem(opts);
  const resultPath = scaffoldResultPath(opts);

  // Idempotent: claim and exec run can both reach this; never clobber an in-progress result.
  if (existsSync(resultPath)) {
    return { resultPath, created: false, supersededPaths: [] };
  }

  const resultsDir = dirname(resultPath);
  if (!existsSync(resultsDir)) mkdirSync(resultsDir, { recursive: true });

  const template = loadResultTemplate(mode, approach, opts.execution);

  const meta: ExecResultMeta = {
    id: execResultDocId(projectId, mode, stem),
    type: "exec-result",
    task_id: taskId,
    mode,
    status: "in_progress",
    project_id: projectId,
    started_at: startedAt,
    agent,
    ...(opts.origin ? { origin: opts.origin } : {}),
    ...(opts.jobId ? { job_id: opts.jobId } : {}),
    ...(opts.runId ? { run_id: opts.runId } : {}),
    ...(planRef ? { plan_ref: planRef } : {}),
    ...(opts.execution ? { execution: opts.execution } : {}),
    ...(approach ? { approach } : {}),
    ...(approach === "condense" ? { condense_records: [] } : {}),
    ...(opts.targets && opts.targets.length > 0 ? { targets: opts.targets } : {}),
  };

  const values: Record<string, string> = {
    _FRONTMATTER_: serializeFrontmatter(meta),
    _APPROACH_SECTION_: approach
      ? APPROACH_SECTION_WITH_APPROACH
      : APPROACH_SECTION_WITHOUT_APPROACH,
  };
  // Finalize results pre-expand the confirmation record (done_criteria checklist and
  // ready-promotion targets) so every finalize is verified against the same items.
  // When the caller cannot resolve them, leave _TODO_ markers for manual fill-in.
  if (isFinalizeApproach(approach)) {
    values._DONE_CRITERIA_CHECKLIST_ = opts.finalizeSections?.doneCriteriaChecklist ?? "_TODO_";
    values._FINALIZE_TARGETS_CHECKLIST_ = opts.finalizeSections?.targetsChecklist ?? "_TODO_";
  }
  let content = expandTemplate(template, values);
  if (!approach) content = withoutApproachGuidance(content);

  writeFileSync(resultPath, content, "utf8");
  await formatMarkdownFile(resultPath);
  const supersededPaths = await supersedePriorResults(executionPath, taskId, resultPath, startedAt);
  return { resultPath, created: true, supersededPaths };
}

// 必須節が未記入（テンプレートのプレースホルダのまま）かを検知するためのマーカー。
// result テンプレート（xer-template.md / xrr-template.md）の必須節プレースホルダに対応する。
// テンプレート文言を変えた場合はここも合わせて更新する。
// i18n-exempt: 日本語版だけの雛形に残る記入の案内を見分ける文。出力しない。
const MANDATORY_PLACEHOLDERS: Record<TaskMode, readonly string[]> = {
  edit: ["_TODO_: 実施した内容", "_TODO_: 変更したファイル"],
  // recommendation は review が観点ごとに評価していた時期の xrr-template.md で scaffold された
  // result 用。改訂前の scaffold が未記入のまま完了扱いにならないよう検知を残す。
  review: ["verdict: _TODO_", "recommendation: _TODO_"],
};

// runner が scaffold 時に必ず設定する識別・ライフサイクル項目。agent が frontmatter を
// 独自形式へ置換しても本文の _TODO_ だけでは検知できないため、終了時に非空を確認する。
const REQUIRED_SCAFFOLD_FIELDS = [
  "id",
  "type",
  "task_id",
  "mode",
  "status",
  "project_id",
  "started_at",
  "agent",
] as const;

// runner が試行間で更新する lifecycle 項目。rate-limit 後の resume では worktree 側だけが
// blocked へ更新されるため、元 scaffold との不変項目比較からは除外する。一方、同じ試行の
// 開始時スナップショットとの比較ではこれらも含め、agent による変更を許可しない。
const RUNNER_MANAGED_LIFECYCLE_FIELDS = new Set(["status", "completed_at", "block_reason"]);

function immutableScaffoldFields(data: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(data).filter(([field]) => !RUNNER_MANAGED_LIFECYCLE_FIELDS.has(field)),
  );
}

function hasNonEmptyScaffoldFields(data: Record<string, unknown>, mode: TaskMode): boolean {
  if (
    data.type !== "exec-result" ||
    data.mode !== mode ||
    !["in_progress", "complete", "blocked", "superseded"].includes(String(data.status))
  ) {
    return false;
  }
  if (
    !REQUIRED_SCAFFOLD_FIELDS.every((field) => {
      const value = data[field];
      return typeof value === "string" && value.trim().length > 0;
    })
  ) {
    return false;
  }

  const optionalScalars = ["origin", "job_id", "run_id", "plan_ref", "execution", "approach"];
  if (
    optionalScalars.some((field) => {
      if (!(field in data)) return false;
      const value = data[field];
      return typeof value !== "string" || value.trim().length === 0;
    })
  ) {
    return false;
  }

  if ("targets" in data) {
    const targets = data.targets;
    if (
      !Array.isArray(targets) ||
      targets.length === 0 ||
      targets.some((target) => typeof target !== "string" || target.trim().length === 0)
    ) {
      return false;
    }
  }

  return true;
}

// in-place 実行後の result が「scaffold のまま（必須節が未記入）」かを判定する。
// agent プロセスの終了コードだけでは block を検知できない（例えば claude -p は
// モデルが「blocked」と結論してもターン正常終了で 0 を返す）ため、agent 本来の責務で
// ある result 必須節の記入が行われたかを内容から確認する補助に使う。
// 必須節のプレースホルダが 1 つでも残っている、必須 frontmatter が非空でない、または
// agent 起動前に保持した scaffold の specdojo 名前空間からキー・値が変わっていれば未完了と
// みなす。YAML の引用符やキー順など表記だけの変更は、パース後の値が同じなら許容する。
export function isResultUnfilled(
  resultPath: string,
  mode: TaskMode,
  scaffoldFrontmatter?: Record<string, unknown>,
  originalScaffoldFrontmatter?: Record<string, unknown>,
): boolean {
  if (!existsSync(resultPath)) return scaffoldFrontmatter !== undefined;
  const current = parseSpecdojoDocument(readFileSync(resultPath, "utf8"));
  if (MANDATORY_PLACEHOLDERS[mode].some((marker) => current.body.includes(marker))) return true;
  if (!hasNonEmptyScaffoldFields(current.data, mode)) return true;
  if (
    current.data.approach === "condense" &&
    (mode !== "edit" ||
      !isCondenseRecords(current.data.condense_records) ||
      !Array.isArray(current.data.targets) ||
      current.data.targets.length !== 1)
  )
    return true;
  // Condense records are executor facts, filled after scaffolding. Identity and lifecycle
  // fields retain the same comparisons as every other approach.
  const comparable = (data: Record<string, unknown>): Record<string, unknown> => {
    const copy = { ...data };
    if (data.approach === "condense" && isCondenseRecords(data.condense_records))
      delete copy.condense_records;
    return copy;
  };

  if (scaffoldFrontmatter !== undefined) {
    if (!hasNonEmptyScaffoldFields(scaffoldFrontmatter, mode)) return true;
    if (!isDeepStrictEqual(comparable(current.data), comparable(scaffoldFrontmatter))) return true;
  }

  // resume 時は、実行直前の worktree result を上の厳密比較に使う。さらに root に保持した
  // 元 scaffold と不変項目を比較し、前回試行で生じた frontmatter 破壊を新しい基準として
  // 取り込まない。status / completed_at / block_reason のみ runner 管理差分として許容する。
  if (originalScaffoldFrontmatter !== undefined) {
    if (!hasNonEmptyScaffoldFields(originalScaffoldFrontmatter, mode)) return true;
    if (
      !isDeepStrictEqual(
        immutableScaffoldFields(comparable(current.data)),
        immutableScaffoldFields(comparable(originalScaffoldFrontmatter)),
      )
    ) {
      return true;
    }
  }

  return false;
}

// agent 起動前の result から、完了ガードで比較する specdojo frontmatter だけを保持する。
// 本文や YAML の表記差ではなく、scaffold されたキーと値を実行単位の正本にする。
export function readResultFrontmatterSnapshot(resultPath: string): Record<string, unknown> {
  if (!existsSync(resultPath)) return {};
  return parseSpecdojoDocument(readFileSync(resultPath, "utf8")).data;
}

/**
 * Renders reporter prose and runner-owned facts. Condense records come only from validated
 * executor evidence; all other approaches preserve the scaffold frontmatter byte-for-byte.
 */
export async function renderReporterResult(
  resultPath: string,
  output: ReporterOutput,
  evidence: ExecEvidence,
  options?: RenderEditReporterOptions,
): Promise<void> {
  writeFileSync(
    resultPath,
    renderReporterResultContent(resultPath, output, evidence, options),
    "utf8",
  );
  await formatMarkdownFile(resultPath);
}

/**
 * Builds the result Markdown that renderReporterResult writes, without touching the file.
 * The runner lints this content before writing so reporter prose that breaks the commit
 * check is sent back to the reporter instead of blocking integration.
 */
export function renderReporterResultContent(
  resultPath: string,
  output: ReporterOutput,
  evidence: ExecEvidence,
  options?: RenderEditReporterOptions,
): string {
  if (!existsSync(resultPath)) throw new Error(`Result not found: ${resultPath}`);
  const content = readFileSync(resultPath, "utf8");
  const parsed = parseSpecdojoDocument(content);
  if (parsed.data.mode !== output.mode) {
    throw new Error(`reporter mode does not match result scaffold: ${output.mode}`);
  }
  let frontmatter = content.match(/^---\r?\n[\s\S]*?\r?\n---/)?.[0];
  if (!frontmatter) throw new Error(`Result frontmatter not found: ${resultPath}`);

  const approach =
    options?.approach ??
    (typeof parsed.data.approach === "string" && parsed.data.approach.trim().length > 0
      ? (parsed.data.approach as Approach)
      : undefined);

  const locale = options?.locale ?? execOutputLocale();
  const resolvedOptions: RenderEditReporterOptions = {
    ...options,
    locale,
    ...(approach ? { approach } : {}),
    worktreeDir: options?.worktreeDir ?? findGitRoot(dirname(resultPath)) ?? undefined,
  };

  let recordsBody = "";
  if (approach === "condense" && output.mode === "edit") {
    if (!isCondenseRecords(evidence.condense_records)) {
      throw new Error(
        "condense requires valid executor condense_records (use [] when no candidates)",
      );
    }
    // Preserve scaffold ownership; add only validated executor facts, never reporter prose.
    const scaffold = {
      ...parsed.data,
      condense_records: frontmatterCondenseRecords(evidence.condense_records),
    };
    frontmatter = `---\n${dump({ specdojo: scaffold }, { lineWidth: -1, noRefs: true }).trimEnd()}\n---`;
    const heading = execTranslator(locale)("result.condenseRecords");
    recordsBody = `\n\n## 5. ${heading}\n\n${renderCondenseRecords(evidence.condense_records, locale)}`;
  }
  const body =
    output.mode === "edit"
      ? renderEditReporterBody(output, evidence, resolvedOptions)
      : renderReviewReporterBody(output, evidence, locale);
  return frontmatterWithBody(frontmatter, body + recordsBody);
}

export async function updateResultStatus(
  resultPath: string,
  status: "complete" | "blocked" | "superseded",
  completedAt: string,
  reason?: string,
): Promise<void> {
  if (!existsSync(resultPath)) return;

  const content = readFileSync(resultPath, "utf8");
  const {
    meta: existingMeta,
    targets: existingTargets,
    condenseRecords,
    body,
  } = parseFrontmatter(content);

  // block 理由は blocked のときのみ保持する。新しい reason を優先し、無ければ既存値を残す。
  // complete へ遷移した場合は理由を消す。
  const blockReason =
    status === "blocked" ? (reason ?? existingMeta.block_reason ?? undefined) : undefined;

  const updatedMeta: ExecResultMeta = {
    id: existingMeta.id ?? "",
    type: "exec-result",
    task_id: existingMeta.task_id ?? "",
    mode: (existingMeta.mode as TaskMode) ?? "edit",
    status,
    project_id: existingMeta.project_id ?? "",
    started_at: existingMeta.started_at ?? "",
    completed_at: completedAt,
    agent: existingMeta.agent,
    ...(parseOrigin(existingMeta.origin) ? { origin: parseOrigin(existingMeta.origin) } : {}),
    ...(existingMeta.job_id ? { job_id: existingMeta.job_id } : {}),
    ...(existingMeta.run_id ? { run_id: existingMeta.run_id } : {}),
    ...(existingMeta.plan_ref ? { plan_ref: existingMeta.plan_ref } : {}),
    ...(existingMeta.execution === "human" || existingMeta.execution === "agent"
      ? { execution: existingMeta.execution }
      : {}),
    approach: existingMeta.approach ? (existingMeta.approach as Approach) : undefined,
    ...(existingTargets ? { targets: existingTargets } : {}),
    ...(condenseRecords ? { condense_records: condenseRecords } : {}),
    ...(blockReason ? { block_reason: blockReason } : {}),
  };

  writeFileSync(resultPath, frontmatterWithBody(serializeFrontmatter(updatedMeta), body), "utf8");
  await formatMarkdownFile(resultPath);
}

// A fixed-name result is retained across attempts. Re-claiming starts a new attempt by resetting
// harness-owned lifecycle fields while preserving the prior body as handoff context; Git and exec
// events retain the previous completion record.
export async function resetResultForClaim(
  resultPath: string,
  agent: string,
  startedAt: string,
  execution?: "agent" | "human",
): Promise<void> {
  if (!existsSync(resultPath)) return;

  const content = readFileSync(resultPath, "utf8");
  const {
    meta: existingMeta,
    targets: existingTargets,
    condenseRecords,
    body,
  } = parseFrontmatter(content);
  const existingExecution =
    existingMeta.execution === "human" || existingMeta.execution === "agent"
      ? existingMeta.execution
      : undefined;
  const nextExecution = execution ?? existingExecution;
  const updatedMeta: ExecResultMeta = {
    id: existingMeta.id ?? "",
    type: "exec-result",
    task_id: existingMeta.task_id ?? "",
    mode: (existingMeta.mode as TaskMode) ?? "edit",
    status: "in_progress",
    project_id: existingMeta.project_id ?? "",
    started_at: startedAt,
    agent,
    ...(parseOrigin(existingMeta.origin) ? { origin: parseOrigin(existingMeta.origin) } : {}),
    ...(existingMeta.job_id ? { job_id: existingMeta.job_id } : {}),
    ...(existingMeta.run_id ? { run_id: existingMeta.run_id } : {}),
    ...(execution !== "human" && existingMeta.plan_ref ? { plan_ref: existingMeta.plan_ref } : {}),
    ...(nextExecution ? { execution: nextExecution } : {}),
    approach: existingMeta.approach ? (existingMeta.approach as Approach) : undefined,
    ...(existingTargets ? { targets: existingTargets } : {}),
    ...(condenseRecords ? { condense_records: condenseRecords } : {}),
  };

  writeFileSync(resultPath, frontmatterWithBody(serializeFrontmatter(updatedMeta), body), "utf8");
  await formatMarkdownFile(resultPath);
}

export type ResultTaskIdentity = {
  taskId: string;
  mode: TaskMode;
  projectId: string;
  execution?: "agent" | "human";
  approach?: Approach;
  origin?: TaskOrigin;
  targets?: string[];
};

// human タスクの commit scope を、plan ではなく checkpoint 済み result から復元する。
// 不正な値は採用せず、呼び出し側が既存の plan 由来解決へフォールバックできるようにする。
export function parseResultTaskIdentity(resultContent: string): ResultTaskIdentity | null {
  const { meta, targets } = parseFrontmatter(resultContent);
  const taskId = meta.task_id?.trim() ?? "";
  if (!taskId) return null;

  const mode: TaskMode = meta.mode === "review" ? "review" : "edit";
  const projectId = meta.project_id?.trim() ?? "";
  const execution =
    meta.execution === "human" || meta.execution === "agent" ? meta.execution : undefined;
  const approach =
    meta.approach &&
    [
      "draft",
      "fully-guided",
      "condense",
      "recipe-guided",
      "freeform",
      "bootstrap",
      "catalog-planning",
      "strategy-planning",
      "rulebook-authoring",
      "recipe-authoring",
      "sample-authoring",
      "template-authoring",
      "retrofit",
      "cross-deliverable-dedup",
      "rulebook-maintenance",
      "recipe-maintenance",
      "sample-maintenance",
      "template-maintenance",
      "finalize",
      "bootstrap-finalize",
    ].includes(meta.approach)
      ? (meta.approach as Approach)
      : undefined;

  const origin = parseOrigin(meta.origin);

  return {
    taskId,
    mode,
    projectId,
    ...(execution ? { execution } : {}),
    ...(approach ? { approach } : {}),
    ...(origin ? { origin } : {}),
    ...(targets ? { targets } : {}),
  };
}
