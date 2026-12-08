// リポジトリを分けるとき、カタログ（`dct-*.yaml`）のプロダクト文書のパスを `<repo>:<path>` へ
// 書き換え、grade の結果を `grade/results/<repo>/` へ移す道具（PJR-8FC9）。対応表は
// `<prefix>=<repo>[:<replacement>]` で渡す。`<replacement>` を省くと接頭辞を含むパスをそのまま
// 残し、空にすると接頭辞を取り除く。何度流しても同じ結果になり、2 回目は 0 件になる。
// grade の読み手は結果の本文の `path` を project root からの相対パスで照合するため、結果を移す
// ときは本文の `path` も宣言済み repo の `path` を起点にした形へ書き換える（PJR-GH64）。
// カタログの計画（`plans/dct-plan-*.yaml`）は判定時の入力の記録で、読み手もそのパスを開かない
// ため対象にしない。
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { isAbsolute, join, posix, relative } from "node:path";
import { isDctCatalogFileName } from "./types.js";
import { REPO_NAME_PATTERN } from "../shared/repo-ref.js";
import { load } from "../shared/yaml.js";

export type RepoPathMapping = { prefix: string; repo: string; replacement: string };

export type CatalogRewrite = { file: string; line: number; key: string; from: string; to: string };

/** `from === to` は移し終えた結果の本文の `path` だけを直す。 */
export type GradeResultMove = {
  from: string;
  to: string;
  schemaFixed: boolean;
  pathFrom: string;
  pathTo: string;
};

/** grade の結果の本文の `path` を作るための、プロジェクトの文脈。 */
export type GradeResultPathContext = {
  /** project root（`.specdojo/specdojo.config.json` のあるディレクトリ）。 */
  rootDir: string;
  /** `repos` で宣言した repo の名前から、宣言どおりの `path` への対応。 */
  repoPaths: ReadonlyMap<string, string>;
};

export type RepoPathRewritePlan = {
  catalog: CatalogRewrite[];
  catalogFiles: string[];
  gradeResults: GradeResultMove[];
  skipped: { path: string; reason: string }[];
};

export type PathRewriteOutcome =
  | { kind: "rewritten"; value: string }
  | { kind: "unchanged" }
  | { kind: "unknown-prefix"; repo: string };

const PATH_KEYS = ["base_path", "path", "trash", "trash_path"];
const KEY_LINE = new RegExp(
  `^(\\s*(?:-\\s+)?(${PATH_KEYS.join("|")}):\\s*)(["']?)([^"'#]*?)\\3(\\s+#.*)?$`,
);
const REPO_PREFIX = /^([a-z0-9-]+):/;

/** `<prefix>=<repo>[:<replacement>]` を読む。 */
export function parseRepoPathMapping(spec: string): RepoPathMapping {
  const separator = spec.indexOf("=");
  if (separator <= 0)
    throw new Error(`Invalid --map "${spec}": expected <prefix>=<repo>[:<replacement>]`);
  const prefix = spec.slice(0, separator).trim().replace(/^\/+/, "").replace(/\/+$/, "");
  const target = spec.slice(separator + 1).trim();
  const colon = target.indexOf(":");
  const repo = colon < 0 ? target : target.slice(0, colon);
  if (!prefix) throw new Error(`Invalid --map "${spec}": the prefix is empty`);
  if (!REPO_NAME_PATTERN.test(repo))
    throw new Error(`Invalid --map "${spec}": "${repo}" is not a repository name ([a-z0-9-]+)`);
  const replacement =
    colon < 0
      ? prefix
      : target
          .slice(colon + 1)
          .replace(/^\/+/, "")
          .replace(/\/+$/, "");
  return { prefix, repo, replacement };
}

function matchMapping(
  path: string,
  mappings: readonly RepoPathMapping[],
): { mapping: RepoPathMapping; rest: string } | undefined {
  const bare = path.replace(/^\/+/, "");
  const hits = mappings
    .filter(({ prefix }) => bare === prefix || bare.startsWith(`${prefix}/`))
    .sort((a, b) => b.prefix.length - a.prefix.length);
  const mapping = hits[0];
  return mapping
    ? { mapping, rest: bare.slice(mapping.prefix.length).replace(/^\//, "") }
    : undefined;
}

/** 1 つのパスを書き換える。対応表に当たらない値は変えない。 */
export function rewriteRepoPath(
  value: string,
  mappings: readonly RepoPathMapping[],
): PathRewriteOutcome {
  const qualified = REPO_PREFIX.exec(value);
  if (qualified) {
    const repo = qualified[1] ?? "";
    return mappings.some((mapping) => mapping.repo === repo)
      ? { kind: "unchanged" }
      : { kind: "unknown-prefix", repo };
  }
  const hit = matchMapping(value, mappings);
  if (!hit) return { kind: "unchanged" };
  const { mapping, rest } = hit;
  const joined = [mapping.replacement, rest].filter(Boolean).join("/");
  return { kind: "rewritten", value: `${mapping.repo}:${joined || "."}` };
}

/** カタログ 1 ファイルの本文を書き換える。コメントと書式は保つ。 */
export function rewriteCatalogText(
  file: string,
  text: string,
  mappings: readonly RepoPathMapping[],
  skipped: RepoPathRewritePlan["skipped"] = [],
): { text: string; rewrites: CatalogRewrite[] } {
  const rewrites: CatalogRewrite[] = [];
  const lines = text.split("\n").map((line, index) => {
    const match = KEY_LINE.exec(line);
    if (!match) return line;
    const [, head = "", key = "", quote = "", value = "", comment = ""] = match;
    const outcome = rewriteRepoPath(value.trim(), mappings);
    if (outcome.kind === "unknown-prefix") {
      skipped.push({
        path: `${file}:${index + 1}`,
        reason: `unknown repository prefix "${outcome.repo}:" in ${key}`,
      });
      return line;
    }
    if (outcome.kind === "unchanged") return line;
    rewrites.push({ file, line: index + 1, key, from: value.trim(), to: outcome.value });
    return `${head}${quote}${outcome.value}${quote}${comment}`;
  });
  return { text: lines.join("\n"), rewrites };
}

function addSchemaDepth(text: string): { text: string; fixed: boolean } {
  const [first = "", ...rest] = text.split("\n");
  const match = /^(#\s*yaml-language-server:\s*\$schema=)(.*)$/.exec(first);
  if (!match) return { text, fixed: false };
  return { text: [`${match[1]}../${match[2]}`, ...rest].join("\n"), fixed: true };
}

function regularFiles(directory: string, accept: (name: string) => boolean): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && accept(entry.name))
    .map((entry) => entry.name)
    .sort();
}

const toPosix = (path: string): string => path.split("\\").join("/");

/** 移した後の文書を、grade の読み手と同じ project root からの相対パスで表す。 */
export function gradeResultDocumentPathAfterSplit(
  documentPath: string,
  mappings: readonly RepoPathMapping[],
  context: GradeResultPathContext,
): { repo: string; path: string } | { repo: string; missing: true } | undefined {
  const hit = matchMapping(documentPath, mappings);
  if (!hit) return undefined;
  const { mapping, rest } = hit;
  const repoPath = context.repoPaths.get(mapping.repo);
  if (repoPath === undefined) return { repo: mapping.repo, missing: true };
  const inRepo = [mapping.replacement, rest].filter(Boolean).join("/");
  const path = isAbsolute(repoPath)
    ? toPosix(relative(context.rootDir, join(repoPath, inRepo)))
    : posix.normalize(posix.join(toPosix(repoPath), inRepo));
  return { repo: mapping.repo, path };
}

const RESULT_PATH_LINE = /^(path:\s*)(["']?)(.*?)\2(\s*)$/;

/** 結果の本文の最上位の `path` を書き換える。ほかの行と書式は保つ。 */
function replaceResultPath(text: string, path: string): string {
  const lines = text.split("\n");
  const index = lines.findIndex((line) => RESULT_PATH_LINE.test(line));
  const line = lines[index];
  if (line === undefined) return text;
  const match = RESULT_PATH_LINE.exec(line);
  const [, head = "", quote = "", , tail = ""] = match ?? [];
  lines[index] = `${head}${quote}${path}${quote}${tail}`;
  return lines.join("\n");
}

function gradeResultDocumentPath(content: string): string | undefined {
  const parsed: unknown = load(content);
  if (typeof parsed !== "object" || parsed === null) return undefined;
  const value = (parsed as Record<string, unknown>).path;
  return typeof value === "string" ? value : undefined;
}

/** 書き換え・移動の計画を作る。ファイルは変えない。 */
export function planRepoPathRewrite(
  catalogDirectory: string,
  gradeResultsDirectory: string,
  mappings: readonly RepoPathMapping[],
  context: GradeResultPathContext,
): RepoPathRewritePlan {
  const plan: RepoPathRewritePlan = {
    catalog: [],
    catalogFiles: [],
    gradeResults: [],
    skipped: [],
  };
  for (const name of regularFiles(catalogDirectory, isDctCatalogFileName)) {
    const file = join(catalogDirectory, name);
    const { rewrites } = rewriteCatalogText(
      file,
      readFileSync(file, "utf8"),
      mappings,
      plan.skipped,
    );
    if (rewrites.length > 0) plan.catalogFiles.push(file);
    plan.catalog.push(...rewrites);
  }
  const readDocumentPath = (file: string): string | undefined => {
    try {
      return gradeResultDocumentPath(readFileSync(file, "utf8"));
    } catch (error) {
      plan.skipped.push({
        path: file,
        reason: `invalid grade result: ${error instanceof Error ? error.message : String(error)}`,
      });
      return undefined;
    }
  };
  for (const name of regularFiles(gradeResultsDirectory, (file) => file.endsWith(".yaml"))) {
    const file = join(gradeResultsDirectory, name);
    const documentPath = readDocumentPath(file);
    const after = documentPath
      ? gradeResultDocumentPathAfterSplit(documentPath, mappings, context)
      : undefined;
    if (!documentPath || !after) continue;
    if ("missing" in after) {
      // 本文の `path` を直せないまま移すと、読み手が結果を見つけられなくなる。
      plan.skipped.push({
        path: file,
        reason: `repository "${after.repo}" is not declared in repos; the grade result is not moved`,
      });
      continue;
    }
    plan.gradeResults.push({
      from: file,
      to: join(gradeResultsDirectory, after.repo, name),
      schemaFixed: addSchemaDepth(readFileSync(file, "utf8")).fixed,
      pathFrom: documentPath,
      pathTo: after.path,
    });
  }
  // 本文の `path` を直さずに移した結果（PJR-GH64 より前の道具）を、その場で直す。
  for (const repo of [...new Set(mappings.map((mapping) => mapping.repo))].sort()) {
    const directory = join(gradeResultsDirectory, repo);
    for (const name of regularFiles(directory, (file) => file.endsWith(".yaml"))) {
      const file = join(directory, name);
      const documentPath = readDocumentPath(file);
      const after = documentPath
        ? gradeResultDocumentPathAfterSplit(documentPath, mappings, context)
        : undefined;
      if (!documentPath || !after || "missing" in after) continue;
      if (after.repo !== repo || after.path === documentPath) continue;
      plan.gradeResults.push({
        from: file,
        to: file,
        schemaFixed: false,
        pathFrom: documentPath,
        pathTo: after.path,
      });
    }
  }
  return plan;
}

/** 計画を適用する。移す先が既にあるときは、何も変えずにエラーにする。 */
export function applyRepoPathRewrite(
  plan: RepoPathRewritePlan,
  mappings: readonly RepoPathMapping[],
): void {
  for (const move of plan.gradeResults) {
    if (move.from !== move.to && existsSync(move.to))
      throw new Error(`Migration destination already exists: ${move.to}`);
  }
  for (const file of plan.catalogFiles) {
    const { text } = rewriteCatalogText(file, readFileSync(file, "utf8"), mappings);
    writeFileSync(file, text, "utf8");
  }
  for (const move of plan.gradeResults) {
    const content = readFileSync(move.from, "utf8");
    const moved = move.from === move.to ? content : addSchemaDepth(content).text;
    const text = move.pathFrom === move.pathTo ? moved : replaceResultPath(moved, move.pathTo);
    if (move.from !== move.to) {
      mkdirSync(join(move.to, ".."), { recursive: true });
      renameSync(move.from, move.to);
    }
    writeFileSync(move.to, text, "utf8");
  }
}
