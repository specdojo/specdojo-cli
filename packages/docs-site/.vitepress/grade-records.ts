import { isDeepStrictEqual } from "node:util";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";
import type { ExternalProject } from "./external-links.js";
import { isContentlessLine, locateFinding } from "./finding-location.js";
import {
  PRODUCT_DOCS_RELATIVE_DIR,
  SHARED_CONFIG_RELATIVE_PATH,
  resolveMainWorkingTreeRoot,
  type StagedProductRepo,
  type Warn,
} from "./product-repos.js";
import {
  GRADE_SEVERITIES,
  type GradeSeverity,
  type GradeSummary,
  type GradeSummaryFinding,
  type GradeSummaryLocale,
} from "./theme/grade-summary-view.js";

// 本文の前に出す grade の要約の記録を探して読む（PJR-GDS0）。記録は自分のリポジトリの project
// （docs/ja/projects/ の下と、設定の base_path の場所）の execution/grade/results/ か、
// external_projects に宣言した project の同じ場所と、その下のリポジトリ名のフォルダー
// （results/cli/ など）にある。同じ id の別の文書の記録を出さないよう、記録の
// document と path の両方が表示中の文書の元のファイルと一致するものだけを使う。

const GRADE_RESULTS_RELATIVE_DIR = path.join("grade", "results");

const defaultWarn: Warn = (message) => console.warn(`[grade] ${message}`);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// CLI の gradeContentHash（src/shared/grade-result.ts）と同じ求め方。改行を LF にそろえてから求める。
export function siteGradeContentHash(content: string): string {
  return createHash("sha256").update(content.replace(/\r\n?/g, "\n")).digest("hex");
}

type YamlParser = (source: string) => unknown;

// CLI の gradeContentMatches と同じ比較。単独で配布する docs-site は CLI の実装へ依存しない。
export function siteGradeContentMatches(
  content: string,
  storedHash: string | undefined,
  parse: YamlParser,
): boolean {
  const normalized = content.replace(/\r\n?/g, "\n");
  if (siteGradeContentHash(normalized) === storedHash) return true;
  if (storedHash === undefined) return false;
  const frontmatter = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(normalized);
  const yaml = frontmatter?.[1] ?? normalized;
  const offset = frontmatter ? 4 : 0;
  try {
    const parsed = parse(yaml);
    if (!isRecord(parsed)) return false;
    const namespace = frontmatter
      ? "specdojo"
      : isRecord(parsed["x-spec-meta"])
        ? "x-spec-meta"
        : undefined;
    const metadata = namespace ? parsed[namespace] : parsed;
    if (!isRecord(metadata)) return false;
    const statuses = ["draft", "ready", "deprecated"];
    if (!statuses.includes(String(metadata.status))) return false;
    // Check the candidate hash first, then parse it to prove that the token belongs to the
    // document's status, rather than a comment, a template, an item or a YAML alias target.
    for (const match of yaml.matchAll(/\b(?:draft|ready|deprecated)\b/g)) {
      if (match[0] !== metadata.status) continue;
      for (const status of statuses) {
        if (status === metadata.status) continue;
        const position = offset + match.index;
        const candidate =
          normalized.slice(0, position) + status + normalized.slice(position + match[0].length);
        if (siteGradeContentHash(candidate) !== storedHash) continue;
        const expectedMetadata = { ...metadata, status };
        const expected = namespace
          ? { ...parsed, [namespace]: expectedMetadata }
          : expectedMetadata;
        const candidateYaml =
          yaml.slice(0, match.index) + status + yaml.slice(match.index + match[0].length);
        if (isDeepStrictEqual(parse(candidateYaml), expected)) return true;
      }
    }
  } catch {
    // Malformed or ambiguous metadata cannot establish that only the status changed.
  }
  return false;
}

// docs-site は YAML の package を直接の依存に持たない。直接の依存の vitepress-sidebar が使う
// gray-matter の YAML の読み取りを借りる。vitepress-sidebar から引けないときは自分の位置から引く。
function loadYamlParser(): YamlParser | undefined {
  const ownRequire = createRequire(import.meta.url);
  const candidates = [
    () => createRequire(ownRequire.resolve("vitepress-sidebar")),
    () => ownRequire,
  ];
  for (const candidate of candidates) {
    try {
      const matter = candidate()("gray-matter") as {
        engines?: { yaml?: { parse?: YamlParser } };
      };
      const parse = matter.engines?.yaml?.parse;
      if (typeof parse === "function") return (source) => parse(source);
    } catch {
      // 次の候補で引く
    }
  }
  return undefined;
}

// line・anchor・quote は採点の時点の値。表示する位置は今の本文から探し直す。
type GradeRecordFinding = {
  severity: GradeSeverity;
  rule?: string;
  line?: number;
  anchor?: string;
  quote?: string;
  message: string;
  messageJa?: string;
};

type GradeRecord = {
  document: string;
  path: string;
  verdict: string;
  score: number;
  gradedAt: string;
  gradedBy: string;
  contentHash?: string;
  findingCount: number;
  findings: GradeRecordFinding[];
  target?: string;
  // 指摘がすべて根拠を失って外れ、採点し直すまで level を保っている観点。
  recheckViewpoints: string[];
};

function requireText(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  // 引用符の無い日時は YAML の timestamp として Date になる。
  if (value instanceof Date) return value.toISOString();
  if (typeof value !== "string" || value === "") throw new Error(`${key} must be a string`);
  return value;
}

function optionalText(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

function parseFinding(value: unknown): GradeRecordFinding {
  if (!isRecord(value)) throw new Error("findings must be a list of mappings");
  const severity = value.severity as GradeSeverity;
  if (!GRADE_SEVERITIES.includes(severity)) throw new Error("invalid finding severity");
  const line = value.line;
  return {
    severity,
    rule: optionalText(value.rule),
    line: typeof line === "number" && Number.isSafeInteger(line) && line > 0 ? line : undefined,
    anchor: optionalText(value.anchor),
    quote: optionalText(value.quote),
    message: requireText(value, "message"),
    messageJa: optionalText(value.message_ja),
  };
}

function parseGradeRecord(parsed: unknown): GradeRecord {
  if (!isRecord(parsed)) throw new Error("grade result must be a mapping");
  const { score, finding_counts: counts, findings = [] } = parsed;
  if (typeof score !== "number" || !Number.isFinite(score)) {
    throw new Error("score must be a number");
  }
  if (!isRecord(counts)) throw new Error("finding_counts must be a mapping");
  const findingCount = GRADE_SEVERITIES.reduce((sum, severity) => {
    const count = counts[severity];
    if (typeof count !== "number") throw new Error(`finding_counts.${severity} must be a number`);
    return sum + count;
  }, 0);
  if (!Array.isArray(findings)) throw new Error("findings must be a list");
  return {
    document: requireText(parsed, "document"),
    path: requireText(parsed, "path"),
    verdict: requireText(parsed, "verdict"),
    score,
    gradedAt: requireText(parsed, "graded_at"),
    gradedBy: requireText(parsed, "graded_by"),
    contentHash: optionalText(parsed.content_hash),
    findingCount,
    findings: findings.map(parseFinding),
    target: optionalText(parsed.target),
    recheckViewpoints: (Array.isArray(parsed.recheck) ? parsed.recheck : []).flatMap((entry) =>
      isRecord(entry) && typeof entry.viewpoint === "string" ? [entry.viewpoint] : [],
    ),
  };
}

// 実体のパス。まだ無いファイルは、ある階層までを実体にして残りを足す。
function canonicalPath(target: string): string {
  try {
    return realpathSync(target);
  } catch {
    const parent = path.dirname(target);
    return parent === target ? target : path.join(canonicalPath(parent), path.basename(target));
  }
}

export type SiteDocumentSource = {
  // 元のファイル（サイト用に書き換える前）の絶対パス。
  file: string;
  // 記録の path と突き合わせる絶対パス。linked worktree では主の作業ツリーの中の位置にする。
  identities: string[];
};

export type SiteDocumentSourceResolver = (pageFilePath: string) => SiteDocumentSource | undefined;

// yaml-pages が作る表示用ページ（<dir>/generated/<name>.md）の元は <dir>/<name>.yaml。
function resolveOriginalRelativePath(root: string, relativePath: string): string | undefined {
  const directory = path.posix.dirname(relativePath);
  if (path.posix.basename(directory) === "generated") {
    const name = path.posix.basename(relativePath, ".md");
    for (const extension of [".yaml", ".yml"]) {
      const yamlPath = path.posix.join(path.posix.dirname(directory), `${name}${extension}`);
      if (existsSync(path.join(root, yamlPath))) return yamlPath;
    }
  }
  return existsSync(path.join(root, relativePath)) ? relativePath : undefined;
}

// 閲覧用ツリーのページ（pageData.filePath、例: "docs/ja/product/shop/a.md"）を、複製元の
// ファイルへ引く。複製元の優先順は kata-staging.ts と同じく workspace、package の順。
export function createSiteDocumentSourceResolver(options: {
  workspaceRoot: string;
  packageRoot?: string;
  productRepos?: readonly StagedProductRepo[];
}): SiteDocumentSourceResolver {
  const workspaceRoot = path.resolve(options.workspaceRoot);
  const workspaceMainRoot = resolveMainWorkingTreeRoot(workspaceRoot);
  const locate = (
    root: string,
    relativePath: string,
    identityRoots: readonly string[],
  ): SiteDocumentSource | undefined => {
    const original = resolveOriginalRelativePath(root, relativePath);
    if (!original) return undefined;
    return {
      file: path.join(root, original),
      identities: identityRoots.map((identity) => canonicalPath(path.join(identity, original))),
    };
  };

  return (pageFilePath) => {
    const relativePath = pageFilePath.replace(/\\/g, "/");
    for (const repo of options.productRepos ?? []) {
      const prefix = `docs/${repo.docsRelativeDir}/`;
      if (!relativePath.startsWith(prefix)) continue;
      return locate(
        repo.root,
        path.posix.join(
          repo.sourceRelativeDir ?? PRODUCT_DOCS_RELATIVE_DIR,
          relativePath.slice(prefix.length),
        ),
        [
          resolveMainWorkingTreeRoot(repo.root),
          // 組み立てる worktree の隣に取り出したリポジトリは、主の作業ツリーの隣にあるものとも比べる。
          path.resolve(workspaceMainRoot, path.relative(workspaceRoot, repo.root)),
        ],
      );
    }
    const own = locate(workspaceRoot, relativePath, [workspaceMainRoot]);
    if (own || !options.packageRoot) return own;
    return locate(options.packageRoot, relativePath, [
      resolveMainWorkingTreeRoot(options.packageRoot),
    ]);
  };
}

function subdirectories(directory: string): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(directory, entry.name))
    .sort();
}

const DEFAULT_PROJECTS_RELATIVE_DIR = path.join("docs", "ja", "projects");

// リポジトリの共有設定の projects。設定が無い・読めないときは空にする。
function readDeclaredProjects(root: string, warn: Warn): Record<string, unknown> {
  const configPath = path.join(root, SHARED_CONFIG_RELATIVE_PATH);
  if (!existsSync(configPath)) return {};
  try {
    const config: unknown = JSON.parse(readFileSync(configPath, "utf8"));
    return isRecord(config) && isRecord(config.projects) ? config.projects : {};
  } catch (error) {
    warn(`skip ${configPath}: ${errorMessage(error)}`);
    return {};
  }
}

// CLI の getProjectExecutionPath と同じ規則。
function declaredExecutionDirectory(root: string, declared: Record<string, unknown>): string {
  return path.join(
    root,
    optionalText(declared.base_path)?.trim() ?? "",
    optionalText(declared.execution_path)?.trim() ?? "execution",
  );
}

// 宣言した project の execution の場所。相手の設定に無ければ既定の配置
// （docs/ja/projects/<project-id>/execution）とみなす。
function externalExecutionDirectory(project: ExternalProject, warn: Warn): string {
  const declared = readDeclaredProjects(project.root, warn)[project.projectId];
  return isRecord(declared)
    ? declaredExecutionDirectory(project.root, declared)
    : path.join(project.root, DEFAULT_PROJECTS_RELATIVE_DIR, project.projectId, "execution");
}

// 自分のリポジトリの project の execution の場所。docs/ja/projects/ の下は設定に無い project も
// 含めて既定の配置で探し、ほかの置き場は設定の base_path から引く。
function ownExecutionDirectories(workspaceRoot: string): string[] {
  const defaultProjectsDirectory = path.join(workspaceRoot, DEFAULT_PROJECTS_RELATIVE_DIR);
  // 読めない設定は default-index-pages.ts が警告する。
  const declared = Object.values(readDeclaredProjects(workspaceRoot, () => {}))
    .filter(isRecord)
    .filter((project) => optionalText(project.base_path) !== undefined)
    .map((project) => declaredExecutionDirectory(workspaceRoot, project))
    .filter((directory) => !directory.startsWith(`${defaultProjectsDirectory}${path.sep}`));
  return [
    ...subdirectories(defaultProjectsDirectory).map((project) => path.join(project, "execution")),
    ...new Set(declared),
  ];
}

type GradeRecordFile = {
  file: string;
  // 記録の path の基点（記録を持つリポジトリの主の作業ツリー）。
  root: string;
};

type GradeRecordIndex = {
  files: Map<string, GradeRecordFile[]>;
  externalResultsDirectories: string[];
};

function buildGradeRecordIndex(
  workspaceRoot: string,
  externalProjects: readonly ExternalProject[],
  warn: Warn,
): GradeRecordIndex {
  const files = new Map<string, GradeRecordFile[]>();
  const add = (directory: string, root: string): void => {
    if (!existsSync(directory)) return;
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".yaml")) continue;
      const found = files.get(entry.name) ?? [];
      found.push({ file: path.join(directory, entry.name), root });
      files.set(entry.name, found);
    }
  };

  const ownRoot = resolveMainWorkingTreeRoot(workspaceRoot);
  for (const directory of ownExecutionDirectories(workspaceRoot)) {
    add(path.join(directory, GRADE_RESULTS_RELATIVE_DIR), ownRoot);
  }

  const externalResultsDirectories: string[] = [];
  for (const project of externalProjects) {
    // 手元に無い project は飛ばす（wikilink の解決側が警告する）。
    if (!existsSync(project.root)) continue;
    const directory = path.join(
      externalExecutionDirectory(project, warn),
      GRADE_RESULTS_RELATIVE_DIR,
    );
    if (!existsSync(directory)) continue;
    externalResultsDirectories.push(directory);
    const root = resolveMainWorkingTreeRoot(project.root);
    for (const target of [directory, ...subdirectories(directory)]) add(target, root);
  }
  return { files, externalResultsDirectories };
}

type CurrentDocument = {
  // 記録の line と同じ数え方の行（Markdown は Frontmatter とその直後の空行を除く）。
  lines: string[];
  // lines の前にある行の数。
  lineOffset: number;
  isYaml: boolean;
  // 採点の時点と同じかどうか。記録に内容のハッシュが無いときは undefined。
  isUnchanged?: boolean;
};

function readCurrentDocument(
  record: GradeRecord,
  source: SiteDocumentSource,
  parse: YamlParser,
): CurrentDocument | undefined {
  let content: string;
  try {
    content = readFileSync(source.file, "utf8");
  } catch {
    return undefined;
  }
  const isYaml = /\.ya?ml$/i.test(source.file);
  // CLI の parseMarkdown（src/grade/core.ts）と同じ範囲を本文とする。
  const head = isYaml
    ? ""
    : (content.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?(?:\r?\n)*/)?.[0] ?? "");
  return {
    lines: content.slice(head.length).split(/\r?\n/),
    lineOffset: head.split("\n").length - 1,
    isYaml,
    ...(record.contentHash !== undefined
      ? { isUnchanged: siteGradeContentMatches(content, record.contentHash, parse) }
      : {}),
  };
}

// 記録した位置を今の本文から探し直す。見つからない指摘には行番号を付けず、採点の時点の文だけを渡す。
function currentLocation(
  finding: GradeRecordFinding,
  document: CurrentDocument | undefined,
): Partial<GradeSummaryFinding> {
  if (!document || (finding.line === undefined && finding.anchor === undefined)) return {};
  const place = locateFinding(document.lines, finding, {
    unchanged: document.isUnchanged,
    hasHeadings: !document.isYaml,
  });
  if (!place) {
    const anchor = finding.anchor;
    return {
      isGone: true,
      ...(anchor !== undefined && !isContentlessLine(anchor) ? { anchor: anchor.trim() } : {}),
    };
  }
  return {
    line: document.lineOffset + place.index + 1,
    ...(place.section !== undefined ? { section: place.section } : {}),
    ...(place.isHeading ? {} : { anchor: document.lines[place.index].trim() }),
  };
}

function toSummaryFinding(
  finding: GradeRecordFinding,
  document: CurrentDocument | undefined,
  locale: GradeSummaryLocale,
): GradeSummaryFinding {
  const { severity, rule, message, messageJa } = finding;
  return {
    severity,
    rule,
    ...currentLocation(finding, document),
    message: locale === "ja" ? (messageJa ?? message) : message,
  };
}

function toGradeSummary(
  record: GradeRecord,
  source: SiteDocumentSource,
  locale: GradeSummaryLocale,
  parse: YamlParser,
): GradeSummary {
  const rank = (finding: GradeRecordFinding): number => GRADE_SEVERITIES.indexOf(finding.severity);
  const document = readCurrentDocument(record, source, parse);
  return {
    locale,
    verdict: record.verdict,
    score: record.score,
    findingCount: record.findingCount,
    gradedAt: record.gradedAt,
    gradedBy: record.gradedBy,
    // 元のファイルか内容のハッシュを読めないときは、変更の有無を示さない。
    changedAfterGrading: document?.isUnchanged === false,
    ...(record.recheckViewpoints.length > 0
      ? {
          recheck: {
            viewpoints: record.recheckViewpoints,
            // CLI の gradeRecheckCommand（src/shared/grade-result.ts）と同じ形。
            command: `specdojo grade run --target ${record.target ?? "deliverable"} --path ${record.path} --run-id <new-run-id> --without-previous-findings`,
          },
        }
      : {}),
    // sort は安定のため、同じ重さの中は記録の順のままになる。
    findings: [...record.findings]
      .sort((a, b) => rank(a) - rank(b))
      .map((finding) => toSummaryFinding(finding, document, locale)),
  };
}

export type GradeSummaryPage = {
  // 閲覧用ツリーのルートからのパス（pageData.filePath）。
  filePath: string;
  locale: GradeSummaryLocale;
};

export type GradeSummaryReader = {
  read: (docId: string, page: GradeSummaryPage) => GradeSummary | undefined;
  // 宣言した project に記録の置き場があるのに、どの文書の記録も見つからなかったときに警告する。
  warnIfNothingFound: () => void;
};

export function createGradeSummaryReader(options: {
  workspaceRoot: string;
  resolveSource: SiteDocumentSourceResolver;
  externalProjects?: readonly ExternalProject[];
  warn?: Warn;
}): GradeSummaryReader {
  const warn = options.warn ?? defaultWarn;
  const workspaceRoot = path.resolve(options.workspaceRoot);
  const unreadable = new Set<string>();
  let hasFound = false;

  // 置き場を探すのは最初の 1 回だけにし、ページごとには索引を引く。
  let cachedIndex: GradeRecordIndex | undefined;
  const index = (): GradeRecordIndex => {
    cachedIndex ??= buildGradeRecordIndex(workspaceRoot, options.externalProjects ?? [], warn);
    return cachedIndex;
  };

  let cachedParser: { parse: YamlParser | undefined } | undefined;
  const yamlParser = (): YamlParser | undefined => {
    if (!cachedParser) {
      cachedParser = { parse: loadYamlParser() };
      if (!cachedParser.parse) warn("YAML parser not found; grade summaries are not shown");
    }
    return cachedParser.parse;
  };

  const readRecord = (file: string): GradeRecord | undefined => {
    const parse = yamlParser();
    if (!parse) return undefined;
    try {
      return parseGradeRecord(parse(readFileSync(file, "utf8")));
    } catch (error) {
      if (!unreadable.has(file)) warn(`skip ${file}: ${errorMessage(error)}`);
      unreadable.add(file);
      return undefined;
    }
  };

  return {
    read: (docId, page) => {
      // CLI の gradeResultFileName と同じ規則（":" を "." に置き換える）。
      const candidates = index().files.get(`${docId.replace(/:/g, ".")}.yaml`);
      if (!candidates) return undefined;
      const source = options.resolveSource(page.filePath);
      if (!source) return undefined;
      for (const { file, root } of candidates) {
        const record = readRecord(file);
        if (!record || record.document !== docId) continue;
        if (!source.identities.includes(canonicalPath(path.resolve(root, record.path)))) continue;
        hasFound = true;
        return toGradeSummary(record, source, page.locale, yamlParser()!);
      }
      return undefined;
    },
    warnIfNothingFound: () => {
      const directories = index().externalResultsDirectories;
      if (hasFound || directories.length === 0) return;
      warn(
        `no grade result matched any document of this site, although ${directories.join(", ")} exists; ` +
          `check the document and path of the results against external_projects`,
      );
    },
  };
}
