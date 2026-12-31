// `specdojo kata confirm`: 人が確定すると決めた型の `status` を `ready` へ上げ、誰が・いつ・何を根拠に・
// どのファイルを確定したかを残す。判断はしない。上げてよいかを機械で確かめられる条件だけを見る。
//
// 複数の型を渡したときは、1 つでも止まる理由があれば何も書かない。承認は渡した組に対して与えられるため、
// 一部だけ上げると、記録に残る確定の範囲が人の承認した範囲と食い違う。
import { readFileSync, rmSync } from "node:fs";
import { join, relative } from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { Nodes } from "mdast";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { checkTranslationStaleness, TRANSLATED_FROM_FILE } from "../docs/translation-staleness.js";
import {
  DEFAULT_GRADE_KATA_BASES,
  kataBasesOf,
  resolveGradeKataPath,
} from "../grade/kata-paths.js";
import { atomicWriteFile, resolveRegisterPaths } from "../register/core.js";
import { PJR_ID_RE } from "../register/item.js";
import { existingRegisterRefs, readRegisterSnapshotFromRefs } from "../register/ref-snapshot.js";
import { findRegisterItem, loadRegisterItems } from "../register/views.js";
import { AGENT_ROLE_ENV, isAgentRoleEnvironment } from "../shared/agent-role.js";
import { isYamlDocument, parseYamlMetadata } from "../shared/document-metadata.js";
import { parseSpecdojoNamespace } from "../shared/frontmatter-namespace.js";
import {
  gradeContentHash,
  gradeContentMatches,
  readGradeResultForDocument,
} from "../shared/grade-result.js";
import { DEFAULT_KATA_LOCALE, readKataLocale } from "../shared/kata-locale.js";
import { parsePracticeId } from "../shared/practice-id.js";
import { writeRecordJson } from "../shared/record-names.js";
import {
  getProjectExecutionPath,
  getProjectRegisterPath,
  isSpecdojoSourceRepository,
  loadConfig,
  selectConfigProjectId,
  specdojoRootDir,
  type SpecDojoProjectConfig,
} from "../shared/specdojo-config.js";
import { loadMemberRoster } from "../shared/specdojo-members.js";
import {
  resolveSpecdojoPathIfExists,
  resolveWorkingKataRepository,
  specdojoReferencePath,
} from "../shared/template-resolution.js";
import { nowUtcIsoSeconds } from "../shared/time.js";
import {
  AUTHORING_KINDS,
  configuredKataAuthority,
  kataKindDirectory,
  type AuthoringKind,
} from "./authoring.js";

/** Directory of the records, relative to the `execution_path` of the project. */
export const KATA_CONFIRMATIONS_DIRECTORY = "kata/confirmations";

export type KataConfirmOptions = {
  names: readonly string[];
  by: string;
  ref: string;
  project?: string;
  dryRun?: boolean;
};

export type KataConfirmFile = {
  kata: string;
  kind: AuthoringKind;
  id: string;
  /** Path from the repository root, or `<repo>:<path>` for a declared repository. */
  path: string;
  /** Hash before the change. A grade of the same content has it as `content_hash`. */
  previous_content_hash: string;
  content_hash: string;
};

export type KataConfirmNote = { kata: string; path: string; message: string };

export type KataConfirmRecord = {
  version: 1;
  id: string;
  project: string;
  confirmed_at: string;
  confirmed_by: string;
  ref: string;
  kata: string[];
  files: KataConfirmFile[];
  warnings: KataConfirmNote[];
};

export type KataConfirmResult = {
  confirmedBy: string;
  ref: string;
  /** Files whose `status` becomes `ready`. Not written when `stops` is not empty. */
  files: KataConfirmFile[];
  /** Documents that need no change: already `ready`, or bundled with the npm package. */
  skipped: KataConfirmNote[];
  /** Reasons that keep every requested kata unconfirmed. */
  stops: KataConfirmNote[];
  warnings: KataConfirmNote[];
  /** Translations whose recorded source hash follows the status change. */
  translations: string[];
  /** Absolute path of the record. Omitted when nothing was written. */
  recordPath?: string;
};

const KATA_NAME_RE = /^(?:[a-z][a-z0-9-]*:)?[a-z0-9][a-z0-9-]*$/;
/** Declarations that name no document. */
const NOT_DECLARED = new Set(["not-needed", "none", "undecided"]);
/** A marker at the start of a comment, a value, or a line of a block scalar. */
const YAML_MARKER_RE = /^\s*(?:[#-]\s*)*(?:[\w-]+:\s+)?["']?(_[A-Z]+_):/;

type Context = {
  rootDir: string;
  projectId: string;
  project: SpecDojoProjectConfig;
  bases: readonly string[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Metadata of a kata document, or undefined when it has none. Throws when the YAML is broken. */
function readMetadata(content: string, path: string): Record<string, unknown> | undefined {
  const metadata = isYamlDocument(path)
    ? parseYamlMetadata(content)
    : parseSpecdojoNamespace(content);
  return isRecord(metadata) ? metadata : undefined;
}

/**
 * Replace the `status` of the document itself, keeping every other byte. A template also holds the
 * `status` of the document it produces (`frontmatter_template`), which must stay `draft`.
 */
export function promoteStatus(content: string, path: string): string {
  const before = readMetadata(content, path);
  const lines = content.split("\n");
  const text = (index: number): string => lines[index]!.replace(/\r$/, "");
  let start = 0;
  let end = lines.length;
  let parent: RegExp | undefined;
  if (!isYamlDocument(path)) {
    start = 1;
    end = lines.findIndex((_, index) => index > 0 && text(index) === "---");
    parent = /^specdojo:\s*(?:#.*)?$/;
  } else if (lines.some((_, index) => /^x-spec-meta:/.test(text(index)))) {
    parent = /^x-spec-meta:\s*(?:#.*)?$/;
  }
  let indent = "";
  if (parent) {
    start = lines.findIndex(
      (_, index) => index >= start && index < end && parent.test(text(index)),
    );
    if (start < 0) throw new Error(`${path}: cannot find the metadata to change`);
    start += 1;
    const first = lines.findIndex(
      (_, index) => index >= start && index < end && /^\s*[^\s#]/.test(text(index)),
    );
    indent = first < 0 ? "" : /^\s*/.exec(text(first))![0];
  }
  for (let index = start; index < end; index += 1) {
    if (parent && /^[^\s#]/.test(text(index))) break;
    if (!lines[index]!.startsWith(`${indent}status:`)) continue;
    lines[index] = lines[index]!.replace(/^(\s*status:\s*)(["']?)draft\2(?=\s|$)/, "$1$2ready$2");
    break;
  }
  const promoted = lines.join("\n");
  // 狙った欄だけが変わったことを、解析し直した値で確かめる。
  if (!isDeepStrictEqual(readMetadata(promoted, path), { ...before, status: "ready" })) {
    throw new Error(`${path}: cannot change only the status of this document`);
  }
  return promoted;
}

/**
 * Markers that keep a document from `ready`, as `line N: _X_:`. Only a marker with a colon at the
 * start of a paragraph or list item counts, as in the `_CONTEXT_:` check of docs-lint: elsewhere the
 * text explains the notation. `_UNDECIDED_:` and `_TODO_:` count only in a rulebook, where they are
 * about the kata itself; the other kinds show them as example content or as fields to fill in.
 */
export function remainingMarkers(content: string, path: string, kind: AuthoringKind): string[] {
  const markers = kind === "rulebook" ? ["_CONTEXT_", "_UNDECIDED_", "_TODO_"] : ["_CONTEXT_"];
  if (isYamlDocument(path)) {
    return content.split("\n").flatMap((line, index) => {
      const marker = YAML_MARKER_RE.exec(line)?.[1];
      return marker && markers.includes(marker) ? [`line ${index + 1}: ${marker}:`] : [];
    });
  }
  const frontmatter = /^---\r?\n[\s\S]*?\r?\n---(?=\r?\n|$)/.exec(content)?.[0] ?? "";
  const body = frontmatter.replace(/[^\n]/g, "") + content.slice(frontmatter.length);
  const found: string[] = [];
  const walk = (node: Nodes): void => {
    if (node.type === "paragraph") {
      const [first, next] = node.children;
      const start = first?.position?.start;
      if (first?.type === "emphasis" && start && next?.type === "text" && /^:/.test(next.value)) {
        const marker = body.slice(start.offset, first.position?.end.offset);
        if (markers.includes(marker)) found.push(`line ${start.line}: ${marker}:`);
      }
    }
    if ("children" in node) for (const child of node.children) walk(child);
  };
  walk(unified().use(remarkParse).parse(body));
  return found;
}

/**
 * 正本の `docs/ja/specdojo` を先に探す。翻訳は確定の対象にしないため、正本が無いときだけ言語の置き場を見る。
 * `kata eject` は `kata_locale` の置き場へ書くため、project の文書の言語と違ってもそこを探す。
 */
function findDocument(context: Context, id: string, kind: AuthoringKind): string | undefined {
  const extensions = kind === "rulebook" || kind === "recipe" ? ["md"] : ["md", "yaml", "yml"];
  const kataLocaleBases = [`docs/${readKataLocale(context.rootDir)}/specdojo`];
  for (const bases of [DEFAULT_GRADE_KATA_BASES, context.bases, kataLocaleBases]) {
    for (const extension of extensions) {
      const path = resolveGradeKataPath(
        id,
        kind,
        extension as "md" | "yaml" | "yml",
        bases,
        context.rootDir,
        context.projectId,
      );
      if (path) return path;
    }
  }
  return undefined;
}

/** 型の原本を持たない利用リポジトリで、package に同梱された型か。原本があるときは欠けを見逃さない。 */
function isBundledOnly(context: Context, id: string, kind: AuthoringKind): boolean {
  const { authority, localId } = parsePracticeId(id);
  if (authority !== undefined && authority !== "specdojo") return false;
  const roots = { repositoryRoot: context.rootDir, projectId: context.projectId };
  if (isSpecdojoSourceRepository(context.rootDir) || resolveWorkingKataRepository(roots)) {
    return false;
  }
  return ["md", "yaml", "yml"].some(
    (extension) =>
      resolveSpecdojoPathIfExists(`${kataKindDirectory(kind)}/${localId}.${extension}`, roots) !==
      undefined,
  );
}

function resolveApprover(context: Context, value: string): string {
  const by = value.trim();
  const roster = loadMemberRoster(context.rootDir, context.project);
  const member = roster?.members.find((entry) => entry.nickname === by);
  if (member?.type !== "human") {
    throw new Error(
      `--by "${by}" is not a human in the members roster (members_path of ${context.projectId}); ` +
        `only a person confirms kata`,
    );
  }
  return member.nickname;
}

/** 登録簿の項目を確かめる。sync の project では、取り込み前の項目が専用ブランチだけにある。 */
function resolveRef(context: Context, value: string): string {
  const [id, project = context.projectId] = value.trim().split(":").reverse() as [string, string?];
  if (!PJR_ID_RE.test(id) || project !== context.projectId || value.split(":").length > 2) {
    throw new Error(
      `--ref "${value}" must be a register item of ${context.projectId} (PJR-XXXX): the basis of the decision`,
    );
  }
  const registerPath = getProjectRegisterPath(context.project);
  if (!registerPath) throw new Error(`project_register_path is not set for ${context.projectId}`);
  const refs = existingRegisterRefs(context.rootDir, context.projectId, context.project);
  const item =
    ("refs" in refs
      ? readRegisterSnapshotFromRefs(context.rootDir, refs.refs, registerPath, new Set([id]))
          .items[0]?.item
      : undefined) ??
    findRegisterItem(loadRegisterItems(resolveRegisterPaths({ project: context.projectId })), id)
      ?.item;
  if (!item) throw new Error(`--ref ${id} is not in the register of ${context.projectId}`);
  if (item.status === "rejected") {
    throw new Error(`--ref ${id} is rejected; it cannot be the basis of a confirmation`);
  }
  return `${context.projectId}:${id}`;
}

type Candidate = { kata: string; kind: AuthoringKind; id: string; path: string };

/** rulebook の宣言から型の文書を集め、宣言と実在するファイルの食い違いを `stops` へ足す。 */
function collectDocuments(
  context: Context,
  rawName: string,
  display: (path: string) => string,
  result: Pick<KataConfirmResult, "stops" | "skipped" | "warnings">,
): Candidate[] {
  const name = rawName.trim().replace(/-rulebook$/, "");
  if (!KATA_NAME_RE.test(name)) throw new Error(`Invalid kata name: "${rawName}"`);
  const names = name.includes(":")
    ? [name]
    : [name, `${configuredKataAuthority(context.rootDir)}:${name}`];
  const found = names.flatMap((candidate) => {
    const path = findDocument(context, `${candidate}-rulebook`, "rulebook");
    return path ? [{ prefix: candidate, path }] : [];
  })[0];
  if (!found) {
    result.stops.push({
      kata: name,
      path: "-",
      message:
        "no rulebook with this name in this repository or a declared one (give the exact name; kata bundled with npm cannot be confirmed)",
    });
    return [];
  }
  const rulebookPath = display(found.path);
  const stop = (path: string, message: string): void => {
    result.stops.push({ kata: name, path, message });
  };
  let metadata: Record<string, unknown> | undefined;
  try {
    metadata = readMetadata(readFileSync(found.path, "utf8"), found.path);
  } catch {
    // 読めない frontmatter は、下で metadata が無いときと同じ理由で止める。
  }
  if (typeof metadata?.id !== "string") {
    stop(rulebookPath, "cannot read specdojo.id from the frontmatter");
    return [];
  }
  const rulebookId = metadata.id;
  const { authority, localId } = parsePracticeId(rulebookId);
  const expectedLocalId = `${parsePracticeId(found.prefix).localId}-rulebook`;
  if (localId !== expectedLocalId) {
    stop(rulebookPath, `declares the id ${rulebookId}, but its file name says ${expectedLocalId}`);
    return [];
  }
  const documents: Candidate[] = [
    { kata: name, kind: "rulebook", id: rulebookId, path: found.path },
  ];
  for (const kind of AUTHORING_KINDS) {
    if (kind === "rulebook") continue;
    const value = metadata[kind];
    const declared = (Array.isArray(value) ? value : [value]).filter(
      (id): id is string => typeof id === "string" && id.trim() !== "",
    );
    const ids = declared.filter((id) => !NOT_DECLARED.has(id));
    for (const id of ids) {
      const path = findDocument(context, id, kind);
      if (path) documents.push({ kata: name, kind, id, path });
      else if (isBundledOnly(context, id, kind)) {
        result.skipped.push({ kata: name, path: id, message: "bundled with the npm package" });
      } else stop(rulebookPath, `declares ${kind} ${id}, but no such file exists`);
    }
    // 命名規約どおりのファイルがあるのに宣言に無いと、確定から漏れたまま残る。
    const conventional = `${authority ? `${authority}:` : ""}${localId.replace(/-rulebook$/, "")}-${kind}`;
    const undeclared = ids.includes(conventional)
      ? undefined
      : findDocument(context, conventional, kind);
    if (undeclared) {
      stop(
        display(undeclared),
        `exists, but ${rulebookPath} declares ${kind}: ${declared.join(", ") || "(none)"}`,
      );
    } else if (declared.includes("undecided")) {
      result.warnings.push({
        kata: name,
        path: rulebookPath,
        message: `${kind} is undecided: whether it is needed has not been judged`,
      });
    }
  }
  return documents;
}

function gradeWarnings(context: Context, path: string, content: string): string[] {
  try {
    const grade = readGradeResultForDocument({
      documentPath: path,
      project: context.projectId,
      rootDir: context.rootDir,
    });
    if (!grade) return [];
    return [
      ...(grade.verdict === "pass"
        ? []
        : [`the last grade is ${grade.verdict} (score ${grade.score}, ${grade.graded_at})`]),
      ...(gradeContentMatches(content, grade.content_hash)
        ? []
        : [`changed after the last grade (${grade.graded_at})`]),
    ];
  } catch (error) {
    return [`cannot read the grade: ${error instanceof Error ? error.message : String(error)}`];
  }
}

/**
 * Follow the status change in translations that matched their source until now. The status is the
 * only difference, so they are still up to date; a stale translation keeps its old hash.
 */
function translationEdits(
  repositoryRoot: string,
  edits: ReadonlyMap<string, string>,
): Map<string, string> {
  const changed = new Map<string, string>();
  const sources = new Map(
    [...edits].map(([path, content]) => [
      relative(repositoryRoot, path).replaceAll("\\", "/"),
      gradeContentHash(content),
    ]),
  );
  for (const row of checkTranslationStaleness(repositoryRoot)) {
    const next = sources.get(row.source);
    if (row.status !== "fresh" || !next || !row.sourceHash) continue;
    const [docs, locale, ...rest] = row.translation.split("/");
    const file = join(repositoryRoot, row.translation);
    const own = readFileSync(file, "utf8");
    const inDocument = !isYamlDocument(file) && isRecord(readMetadata(own, file)?.translated_from);
    const path = inDocument ? file : join(repositoryRoot, docs!, locale!, TRANSLATED_FROM_FILE);
    const content = changed.get(path) ?? readFileSync(path, "utf8");
    // 一覧では、ほかの文書の記録に触れないよう、その文書のキーより後ろの最初のハッシュを替える。
    const from = inDocument ? 0 : content.indexOf(`${rest.join("/")}:`);
    const at = from < 0 ? -1 : content.indexOf(row.sourceHash, from);
    if (at < 0) continue;
    changed.set(path, content.slice(0, at) + next + content.slice(at + row.sourceHash.length));
  }
  return changed;
}

/**
 * Write the record and every file, or restore the files and remove the record. The record comes
 * first: if the process is killed on the way, no document is `ready` without a record.
 */
function writeAll(edits: ReadonlyMap<string, string>, writeRecord: () => string): string {
  const originals = new Map([...edits.keys()].map((path) => [path, readFileSync(path)]));
  const recordPath = writeRecord();
  const written: string[] = [];
  try {
    for (const [path, content] of edits) {
      written.push(path);
      atomicWriteFile(path, content);
    }
    return recordPath;
  } catch (error) {
    for (const path of written) atomicWriteFile(path, originals.get(path)!);
    rmSync(recordPath, { force: true });
    throw error;
  }
}

export function confirmKata(
  options: KataConfirmOptions,
  rootDir: string = specdojoRootDir(),
): KataConfirmResult {
  // 入口のガードは CLI だけを守る。関数を直接呼ぶ経路でも、agent の実行からは確定させない。
  if (isAgentRoleEnvironment()) {
    throw new Error(`kata confirm is refused during an agent run (${AGENT_ROLE_ENV} is set)`);
  }
  const { config } = loadConfig(rootDir);
  if (!config) throw new Error("kata confirm requires .specdojo/specdojo.config.json");
  const projectId = selectConfigProjectId(config, options.project, rootDir);
  const project = config.projects[projectId];
  if (!project) throw new Error(`Unknown project: ${projectId}`);
  const context: Context = { rootDir, projectId, project, bases: kataBasesOf(project) };
  const roots = { repositoryRoot: rootDir, projectId };
  const display = (path: string): string => specdojoReferencePath(path, roots);

  const result: KataConfirmResult = {
    confirmedBy: resolveApprover(context, options.by),
    ref: resolveRef(context, options.ref),
    files: [],
    skipped: [],
    stops: [],
    warnings: [],
    translations: [],
  };
  const edits = new Map<string, string>();
  const seen = new Set<string>();
  const names = [...new Set(options.names)];
  for (const candidate of names.flatMap((name) =>
    collectDocuments(context, name, display, result),
  )) {
    // 複数の型が同じ recipe や sample を宣言することがある。
    if (seen.has(candidate.path)) continue;
    seen.add(candidate.path);
    const { kata, kind, id, path } = candidate;
    const note = (message: string): KataConfirmNote => ({ kata, path: display(path), message });
    const content = readFileSync(path, "utf8");
    try {
      const metadata = readMetadata(content, path);
      if (metadata?.id !== id) {
        result.stops.push(
          note(`is declared as ${id}, but its own id is ${String(metadata?.id ?? "(none)")}`),
        );
      } else if (metadata.status === "ready") {
        result.skipped.push(note("already ready"));
      } else if (metadata.status !== "draft") {
        result.stops.push(
          note(`status is ${String(metadata.status ?? "(none)")}; only draft can be confirmed`),
        );
      } else {
        const markers = remainingMarkers(content, path, kind);
        if (markers.length > 0) {
          result.stops.push(note(`unresolved markers remain (${markers.join(", ")})`));
          continue;
        }
        const promoted = promoteStatus(content, path);
        result.warnings.push(...gradeWarnings(context, path, content).map(note));
        edits.set(path, promoted);
        result.files.push({
          kata,
          kind,
          id,
          path: display(path),
          previous_content_hash: gradeContentHash(content),
          content_hash: gradeContentHash(promoted),
        });
      }
    } catch (error) {
      result.stops.push(note(error instanceof Error ? error.message : String(error)));
    }
  }
  if (result.stops.length > 0 || edits.size === 0) return result;

  const working = resolveWorkingKataRepository(roots);
  const translations = new Map(
    [rootDir, ...(working ? [working.root] : [])]
      .filter((root) =>
        [...edits.keys()].some((path) =>
          path.startsWith(join(root, "docs", DEFAULT_KATA_LOCALE, "/")),
        ),
      )
      .flatMap((root) => [...translationEdits(root, edits)]),
  );
  result.translations = [...translations.keys()].map(display);
  if (options.dryRun) return result;

  const confirmedAt = nowUtcIsoSeconds();
  const directory = join(
    rootDir,
    getProjectExecutionPath(project),
    ...KATA_CONFIRMATIONS_DIRECTORY.split("/"),
  );
  // 訳のハッシュを先に書く。途中で止まっても、やり直して原文が `ready` になれば一致する。
  result.recordPath = writeAll(new Map([...translations, ...edits]), () =>
    writeRecordJson(directory, confirmedAt, (id: string): KataConfirmRecord => ({
      version: 1,
      id,
      project: projectId,
      confirmed_at: confirmedAt,
      confirmed_by: result.confirmedBy,
      ref: result.ref,
      kata: [...new Set(result.files.map((file) => file.kata))],
      files: result.files,
      warnings: result.warnings,
    })),
  );
  return result;
}

export function formatKataConfirm(
  result: KataConfirmResult,
  options: { dryRun?: boolean; displayRecord?: (path: string) => string } = {},
): string {
  const isStopped = result.stops.length > 0;
  const action = isStopped ? "HELD" : options.dryRun ? "DRY-RUN" : "CONFIRMED";
  const note = (label: string) => (entry: KataConfirmNote) =>
    `${label}\t${entry.kata}\t${entry.path}\t${entry.message}`;
  const count = `${result.files.length} file(s)`;
  const lines = [
    ...result.files.map((file) => `${action}\t${file.kata}\t${file.path}\tdraft -> ready`),
    ...result.skipped.map(note("SKIP")),
    ...result.translations.map(
      (path) => `${action}\t-\t${path}\ttranslated_from.source_hash follows the status change`,
    ),
    ...result.warnings.map(note("WARN")),
    ...result.stops.map(note("STOP")),
  ];
  if (isStopped) {
    lines.push(
      `Nothing was confirmed: ${result.stops.length} reason(s) to stop. Fix them, or leave those kata out.`,
    );
  } else if (result.files.length === 0) {
    lines.push("Nothing to confirm.");
  } else if (options.dryRun) {
    lines.push(`Would confirm ${count} by ${result.confirmedBy} (${result.ref}).`);
  } else {
    lines.push(`Confirmed ${count} by ${result.confirmedBy} (${result.ref}).`);
    if (result.recordPath) {
      lines.push(`Record: ${options.displayRecord?.(result.recordPath) ?? result.recordPath}`);
      lines.push("Commit the files above and the record.");
    }
  }
  return `${lines.join("\n")}\n`;
}
