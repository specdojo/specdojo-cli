import { appendFileSync, existsSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { expandShortPathNames } from "./comparable-path.js";
import { specdojoCliPackageRootDir } from "./package-paths.js";
import { maskPrivateRepoText, maskPrivateRepoValue } from "./private-repos.js";
import { specdojoRootDir } from "./specdojo-config.js";
import { redactSensitiveText } from "./text.js";

// PJR-J6YD: runner が `execution/` の下へ書く実行記録（evidence・各ログ・job-run.json・
// exec/events・exec/trials・watch/diagnoses）に、その PC の絶対パスを残さない。書く前に
// 次の印へ置き換え、読み戻す値は読むときに今の PC のパスへ解決する。
//
// - `<worktree>`: task worktree のルート
// - `<repo>`: 本体の作業ツリー（runner が動くリポジトリ）のルート
// - `<repo:<name>>`: `repos` の各リポジトリ（本体の checkout と task worktree の両方）
// - `<specdojo>`: 実行中の SpecDojo のパッケージのルート
// - `~`: 利用者のホーム
//
// 印は山括弧で囲み、パスの文字としては現れない綴りにする（`~` はシェルの慣用に合わせる）。
// worktree とリポジトリの区別は印の名前で残し、`<repo:<name>>` は `repos[].name` を
// そのまま使うので、読み戻しで設定から場所を引ける。

export const RECORD_PATH_MARKERS = {
  worktree: "<worktree>",
  repo: "<repo>",
  specdojo: "<specdojo>",
  home: "~",
} as const;

export function productRecordPathMarker(name: string): string {
  return `<repo:${name}>`;
}

/** Roots used to resolve markers back to paths of the current PC. */
export type RecordPathRoots = {
  worktree?: string;
  repo?: string;
  /** `repos[].name` → root of the repository (or its task worktree). */
  repos?: Readonly<Record<string, string>>;
  specdojo?: string;
  home?: string;
};

export type RecordPathRule = { path: string; marker: string };

// 実行中に分かった root（task worktree・本体・repos）。既定（ホーム・パッケージ）より優先する。
const registered = new Map<string, string>();
// 本体の作業ツリーの既定は runner の cwd から引く（cwd ごとに 1 回）。
let defaultRepoFor: string | undefined;

function ensureDefaultRepoRoot(): void {
  const cwd = process.cwd();
  if (defaultRepoFor === cwd) return;
  defaultRepoFor = cwd;
  let root: string | undefined;
  try {
    root = specdojoRootDir(cwd);
  } catch {
    root = undefined;
  }
  // リポジトリの外（ホームなど）から動かしたときは既定を置かない。
  if (!root || !(existsSync(join(root, ".git")) || existsSync(join(root, ".specdojo")))) return;
  for (const variant of rootVariants(root)) {
    if (!registered.has(variant)) registered.set(variant, RECORD_PATH_MARKERS.repo);
  }
}

function normalizeRoot(path: string): string {
  const trimmed = path.trim();
  if (!trimmed) return "";
  // Windows のパスは POSIX の resolve に通すと cwd が前に付くため、区切りだけ揃える。
  if (/^[A-Za-z]:[\\/]/.test(trimmed) || trimmed.startsWith("\\\\")) {
    return trimmed.replace(/[\\/]+$/u, "");
  }
  return resolve(trimmed);
}

function isUsableRoot(path: string): boolean {
  // ファイルシステムのルート（`/`・`C:\`）や空は置き換えると記録を壊すため使わない。
  return path !== "" && !/^(?:[\\/]+|[A-Za-z]:[\\/]*)$/u.test(path);
}

function rootVariants(path: string): string[] {
  const normalized = normalizeRoot(path);
  if (!isUsableRoot(normalized)) return [];
  const variants = [normalized];
  try {
    const real = realpathSync(normalized);
    if (real !== normalized && isUsableRoot(real)) variants.push(real);
    // Git の出力は Windows の短い名前を長い名前で示すため、その綴りも置き換える。
    const long = expandShortPathNames(real);
    if (!variants.includes(long) && isUsableRoot(long)) variants.push(long);
  } catch {
    // 存在しない root（片付け後など）は書かれたとおりの綴りだけを使う。
  }
  return variants;
}

/** Register a root found during the run (`<worktree>`, `<repo>`, `<repo:<name>>`). */
export function registerRecordPathRoot(path: string | undefined, marker: string): void {
  if (!path) return;
  for (const variant of rootVariants(path)) registered.set(variant, marker);
}

/**
 * Register the roots of one task. A worktree that is the main working tree itself (in-place run)
 * keeps `<repo>`; product repositories and their worktrees get `<repo:<name>>`.
 */
export function registerTaskRecordPaths(input: {
  repoRoot?: string;
  worktree?: string;
  repos?: readonly { name: string; path?: string; repoRoot?: string }[];
}): void {
  ensureDefaultRepoRoot();
  registerRecordPathRoot(input.repoRoot, RECORD_PATH_MARKERS.repo);
  if (input.worktree) {
    const sameAsRepo =
      input.repoRoot !== undefined &&
      normalizeRoot(input.worktree) === normalizeRoot(input.repoRoot);
    const known = registered.get(normalizeRoot(input.worktree));
    if (!sameAsRepo && known !== RECORD_PATH_MARKERS.repo) {
      registerRecordPathRoot(input.worktree, RECORD_PATH_MARKERS.worktree);
    }
  }
  for (const repo of input.repos ?? []) {
    const marker = productRecordPathMarker(repo.name);
    registerRecordPathRoot(repo.repoRoot, marker);
    registerRecordPathRoot(repo.path, marker);
  }
}

/** Forget the registered roots (tests). */
export function resetRecordPathRoots(): void {
  registered.clear();
  defaultRepoFor = undefined;
}

function defaultRules(): RecordPathRule[] {
  const rules: RecordPathRule[] = [];
  for (const path of rootVariants(homedir()))
    rules.push({ path, marker: RECORD_PATH_MARKERS.home });
  for (const path of rootVariants(specdojoCliPackageRootDir())) {
    rules.push({ path, marker: RECORD_PATH_MARKERS.specdojo });
  }
  return rules;
}

/** Active replacement rules: defaults overridden by the roots registered in this process. */
export function recordPathRules(): RecordPathRule[] {
  ensureDefaultRepoRoot();
  const byPath = new Map<string, string>();
  for (const rule of defaultRules()) byPath.set(rule.path, rule.marker);
  for (const [path, marker] of registered) byPath.set(path, marker);
  return [...byPath].map(([path, marker]) => ({ path, marker }));
}

/** Roots for reading markers back, taken from the registered and default roots. */
export function registeredRecordPathRoots(): RecordPathRoots {
  ensureDefaultRepoRoot();
  const roots: { worktree?: string; repo?: string; repos: Record<string, string> } = { repos: {} };
  for (const [path, marker] of registered) {
    if (marker === RECORD_PATH_MARKERS.worktree) roots.worktree ??= path;
    else if (marker === RECORD_PATH_MARKERS.repo) roots.repo ??= path;
    else {
      const name = /^<repo:(.+)>$/u.exec(marker)?.[1];
      if (name) roots.repos[name] ??= path;
    }
  }
  return roots;
}

function escapeSegment(segment: string): string {
  return segment.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

const SEPARATOR = "[\\\\/]{1,2}";

function rulePattern(path: string): RegExp {
  const windows = /^[A-Za-z]:/u.test(path) || path.includes("\\");
  const body = path
    .split(/[\\/]+/u)
    .map(escapeSegment)
    .join(SEPARATOR);
  // 前後がパスの文字に続く場合（`/x/workspaces`・`<root>-review`）は別のパスなので置き換えない。
  // 文末の `.` はパスに含めない。
  return new RegExp(
    `(?<![A-Za-z0-9._-])${body}(?![A-Za-z0-9_-]|\\.[A-Za-z0-9_-])`,
    windows ? "giu" : "gu",
  );
}

/**
 * Replace the absolute roots in `text` with their markers. Longer roots are replaced first, so a
 * worktree under the home directory becomes `<worktree>`, not `~/...`.
 */
export function maskRecordPaths(
  text: string,
  rules: readonly RecordPathRule[] = recordPathRules(),
): string {
  if (!text) return text;
  const ordered = [...rules].sort((a, b) => b.path.length - a.path.length);
  let masked = text;
  for (const rule of ordered) {
    if (!isUsableRoot(rule.path)) continue;
    masked = masked.replace(rulePattern(rule.path), () => rule.marker);
  }
  return masked;
}

/**
 * Credential redaction, omission of quoted private repository content, and path replacement for
 * text persisted in a record. The result has no terminal control sequences. Apply it before
 * truncating, so a cut never leaves a partial absolute path or credential behind.
 */
export function redactRecordText(value: string): string {
  return maskRecordPaths(maskPrivateRepoText(redactSensitiveText(value)));
}

/**
 * {@link redactRecordText} for a path or a command. The runner compares these values when it reads
 * a record back, so they are not matched against the content of private repositories.
 */
export function redactRecordIdentifier(value: string): string {
  return maskRecordPaths(redactSensitiveText(value));
}

/** Append text to a log of the run records after {@link redactRecordText}. */
export function appendRecordLog(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  appendFileSync(path, redactRecordText(text), "utf8");
}

function mapStrings(value: unknown, map: (text: string) => string): unknown {
  const visit = (item: unknown): unknown => {
    if (typeof item === "string") return map(item);
    if (Array.isArray(item)) return item.map(visit);
    if (item && typeof item === "object" && Object.getPrototypeOf(item) === Object.prototype) {
      return Object.fromEntries(Object.entries(item).map(([key, entry]) => [key, visit(entry)]));
    }
    return item;
  };
  return visit(value);
}

/** Apply {@link maskRecordPaths} to every string value of a JSON-compatible value. */
export function maskRecordValue<T>(
  value: T,
  rules: readonly RecordPathRule[] = recordPathRules(),
): T {
  return mapStrings(value, (text) => maskRecordPaths(text, rules)) as T;
}

/**
 * Apply {@link redactRecordText} to every string value. Redacting only the serialized JSON could
 * drop its end together with an incomplete private key and break the record.
 */
export function redactRecordValue<T>(value: T): T {
  return mapStrings(value, redactRecordText) as T;
}

/**
 * `JSON.stringify` of a record after replacing its paths and omitting quoted private repository
 * content, with a trailing newline. Pretty-printed by default; `indent: null` writes one line
 * (JSON Lines style records).
 */
export function recordJson(value: unknown, indent: number | null = 2): string {
  const safe = maskRecordValue(maskPrivateRepoValue(value));
  return `${JSON.stringify(safe, null, indent ?? undefined)}\n`;
}

/** Same format as `writeJson` in `shared/fs.ts`, with the paths replaced by markers. */
export function writeRecordJson(path: string, value: unknown): void {
  writeFileSync(path, recordJson(value), "utf8");
}

function markerRoot(marker: string, repoName: string | undefined, roots: RecordPathRoots) {
  if (marker === RECORD_PATH_MARKERS.worktree) return roots.worktree;
  if (marker === RECORD_PATH_MARKERS.repo) return roots.repo;
  if (marker === RECORD_PATH_MARKERS.specdojo) return roots.specdojo ?? specdojoCliPackageRootDir();
  if (marker === RECORD_PATH_MARKERS.home) return roots.home ?? homedir();
  return repoName ? roots.repos?.[repoName] : undefined;
}

// 文中の印。山括弧の印は後ろがパスの区切り・空白・引用符・文末のとき、`~` は前が文頭・空白・
// 引用符・`=` で後ろが区切り・空白・引用符・文末のときだけ印とみなす（`HEAD~1` や「~5 分」は印ではない）。
const MARKER_IN_TEXT =
  /(?<![A-Za-z0-9._-])(<worktree>|<repo>|<repo:([^<>\s]+)>|<specdojo>)(?=$|[\\/\s"'`:;,)\]}])|(?<=^|[\s"'`=(])(~)(?=$|[\\/\s"'`])/gu;

/**
 * Resolve every marker inside `text` (a command or a message read back from a record). Markers
 * whose root is unknown stay as they are.
 */
export function resolveRecordText(text: string, roots: RecordPathRoots = {}): string {
  return text.replace(MARKER_IN_TEXT, (whole, bracket?: string, repoName?: string) => {
    const root = markerRoot(bracket ?? "~", repoName, roots);
    return root ? root.replace(/[\\/]+$/u, "") : whole;
  });
}

/** Apply {@link resolveRecordText} to every string value of a JSON-compatible value. */
export function resolveRecordValue<T>(value: T, roots: RecordPathRoots = {}): T {
  return mapStrings(value, (text) => resolveRecordText(text, roots)) as T;
}

const MARKER_PREFIX = /^(<worktree>|<repo>|<repo:([^<>]+)>|<specdojo>|~)(?=$|[\\/])/u;

/**
 * Resolve a value read back from a record to a path of the current PC. A marker whose root is
 * unknown is returned unchanged; an absolute path written before PJR-J6YD is returned as is.
 */
export function resolveRecordPath(value: string, roots: RecordPathRoots = {}): string {
  const match = MARKER_PREFIX.exec(value);
  if (!match) return value;
  const marker = match[1]!;
  const root = markerRoot(marker, match[2], roots);
  if (!root) return value;
  return `${root.replace(/[\\/]+$/u, "")}${value.slice(marker.length)}`;
}
