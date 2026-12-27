import { existsSync, readFileSync } from "node:fs";
import { basename, isAbsolute, relative, resolve } from "node:path";
import type { Approach, TaskMode } from "./agent-types.js";
import { isRepoQualifiedPath } from "./catalog-paths.js";
import { documentHeading } from "./document-headings.js";
import { sharedTranslator } from "./messages/index.js";
import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "./output-locale.js";
import { storePlanConventions } from "./plan-conventions.js";
import {
  renderSpecdojoPackageRefs,
  specdojoPackageRef,
  specdojoPackageRootDir,
} from "./package-paths.js";
import { specdojoRootDir } from "./specdojo-config.js";
import {
  resolveOutputResourceIfExists,
  resolveSpecdojoPath,
  specdojoReferencePath,
} from "./template-resolution.js";

export const MISSING = "_MISSING_";

const COMMON_CONVENTIONS_TEMPLATE = "xp-common-conventions-template.md";
// 単独の行に置かれたものだけを差し込み位置とみなす。登録簿の自由記述に同じ文字列があっても、
// そこへ章を差し込まない（PJR-1085）。
const COMMON_CONVENTIONS_LINE = /^_COMMON_CONVENTIONS_[ \t]*$/m;
const PLAN_ESSENTIALS_START = "<!-- plan-essentials:start -->";
const PLAN_ESSENTIALS_END = "<!-- plan-essentials:end -->";
const SCHEMA_REF_PLACEHOLDER = "_SCHEMA_REF_";

export function execTemplatesDir(): string {
  return resolveSpecdojoPath("docs/ja/specdojo/exec-templates");
}

export function execTemplatePath(fileName: string): string {
  return resolveSpecdojoPath(`docs/ja/specdojo/exec-templates/${fileName}`);
}

/**
 * The template a plan, result, or review document is made from. The text the CLI inserts into the
 * document follows `locale`, the language of the file that was found rather than the configured
 * one, so a fallback never mixes two languages in one document.
 */
export type ExecTemplate = { path: string; locale: OutputLocale };

const reportedFallbacks = new Set<string>();

/** Tell the user, once per file, that `output_locale` has no file and another language is used. */
export function reportLocaleFallback(
  path: string,
  requested: OutputLocale,
  used: OutputLocale,
): void {
  const key = `${requested}:${path}`;
  if (reportedFallbacks.has(key)) return;
  reportedFallbacks.add(key);
  console.error(
    `[output_locale] ${basename(path)}: no '${requested}' version; using the '${used}' version`,
  );
}

function execTemplateIfExists(fileName: string, locale: OutputLocale): ExecTemplate | undefined {
  const resource = resolveOutputResourceIfExists(
    `docs/ja/specdojo/exec-templates/${fileName}`,
    locale,
  );
  if (!resource) return undefined;
  if (resource.fallback) reportLocaleFallback(resource.path, locale, resource.locale);
  return { path: resource.path, locale: resource.locale };
}

export function resolveExecTemplate(fileName: string, locale: OutputLocale): ExecTemplate {
  const template = execTemplateIfExists(fileName, locale);
  if (template) return template;
  // どこにも無いときは、探した場所を並べる共通のエラーにする。
  return { path: execTemplatePath(fileName), locale: DEFAULT_OUTPUT_LOCALE };
}

function templatePrefix(mode: TaskMode): string {
  return mode === "review" ? "xrp" : "xep";
}

function standardTemplateFileName(mode: TaskMode): string {
  return `${templatePrefix(mode)}-template.md`;
}

function approachTemplateFileName(mode: TaskMode, approach: Approach): string {
  return `${templatePrefix(mode)}-${approach}-template.md`;
}

// approach の雛形が指定の言語に無くても標準の雛形へは移らず、既定の言語の同じ approach の雛形を使う。
export function resolvePlanTemplate(
  mode: TaskMode,
  approach: Approach | undefined,
  locale: OutputLocale,
): ExecTemplate {
  const forApproach = approach
    ? execTemplateIfExists(approachTemplateFileName(mode, approach), locale)
    : undefined;
  return forApproach ?? resolveExecTemplate(standardTemplateFileName(mode), locale);
}

// finalize / bootstrap-finalize は human 確定タスクの approach。result は確認記録
// （done_criteria チェックリスト・確定対象・確定判断）を持つ専用テンプレートを使う。
export function isFinalizeApproach(approach: Approach | undefined): boolean {
  return approach === "finalize" || approach === "bootstrap-finalize";
}

// Human draft results guide scaffold/context entry; finalize results guide confirmation.
// Other approaches use their specialized result or the standard mode template.
export function resolveResultTemplate(
  mode: TaskMode,
  approach: Approach | undefined,
  execution: "agent" | "human" | undefined,
  locale: OutputLocale,
): ExecTemplate {
  if (mode === "edit") {
    if (execution === "human" && approach === "draft") {
      return resolveExecTemplate("xer-human-draft-template.md", locale);
    }
    if (approach === "condense") return resolveExecTemplate("xer-condense-template.md", locale);
    const specialized =
      approach === "cross-deliverable-dedup" || approach === "cross-deliverable-check"
        ? `xer-${approach}-template.md`
        : isFinalizeApproach(approach)
          ? `xer-human-${approach}-template.md`
          : undefined;
    const template = specialized ? execTemplateIfExists(specialized, locale) : undefined;
    if (template) return template;
  }
  return resolveExecTemplate(mode === "review" ? "xrr-template.md" : "xer-template.md", locale);
}

function readTemplate(templatePath: string, cache: Map<string, string>): string {
  const cached = cache.get(templatePath);
  if (cached !== undefined) return cached;
  if (!existsSync(templatePath)) {
    throw new Error(`Template not found: ${templatePath}`);
  }
  const content = readFileSync(templatePath, "utf8");
  cache.set(templatePath, content);
  return content;
}

export function loadPlanTemplate(
  mode: TaskMode,
  approach: Approach | undefined,
  cache: Map<string, string>,
  locale: OutputLocale,
): { text: string; locale: OutputLocale } {
  const template = resolvePlanTemplate(mode, approach, locale);
  return { text: readTemplate(template.path, cache), locale: template.locale };
}

function extractMarkedBlock(text: string, start: string, end: string): string | null {
  const lines = text.split("\n");
  const startIndex = lines.findIndex((line) => line.trim() === start);
  if (startIndex < 0) return null;
  const endOffset = lines.slice(startIndex + 1).findIndex((line) => line.trim() === end);
  if (endOffset < 0) return null;
  return lines
    .slice(startIndex + 1, startIndex + 1 + endOffset)
    .join("\n")
    .trim();
}

function conventionsReferenceSentence(referencePaths: string[], locale: OutputLocale): string {
  const t = sharedTranslator(locale);
  return t("plan.conventionsReference", {
    references: referencePaths.map((path) => `\`${path}\``).join(t("plan.listSeparator")),
  });
}

// Snapshots must not depend on how the SpecDojo package is installed. Files inside the
// package are written as `specdojo:<path>` (rendered to an openable path, or embedded, when the
// snapshot is handed to an agent), ejected local paths stay repository-relative, and working kata paths
// stay `<repo>:<path>`.
function conventionsResourceReference(path: string): string {
  if (isRepoQualifiedPath(path)) return path.replaceAll("\\", "/");
  const repositoryRoot = specdojoRootDir();
  const packageRef = specdojoPackageRef(repositoryRoot, resolve(repositoryRoot, path));
  if (packageRef) return packageRef;
  if (!isAbsolute(path)) return path.replaceAll("\\", "/");
  const ref = specdojoReferencePath(path);
  if (isRepoQualifiedPath(ref) || !isAbsolute(ref)) return ref;
  return relative(specdojoPackageRootDir(), path).replaceAll("\\", "/");
}

function planConventionsText(
  fragmentPaths: string[],
  cache: Map<string, string>,
  locale: OutputLocale,
): string {
  const fragments = fragmentPaths.map((path) => readTemplate(path, cache));
  const essentials = fragments.map((fragment) =>
    extractMarkedBlock(fragment, PLAN_ESSENTIALS_START, PLAN_ESSENTIALS_END),
  );
  // マーカーのないローカル断片は全文を載せる従来の契約を維持する。
  if (essentials.every((block) => block === null)) {
    return fragments
      .map((fragment) => fragment.trim())
      .filter(Boolean)
      .join("\n\n");
  }
  const heading =
    fragments[0].split("\n").find((line) => line.startsWith("## ")) ??
    `## ${documentHeading("commonConventions", locale)}`;
  const content = fragments
    .map((fragment, index) => {
      const essential = essentials[index];
      if (essential !== null && essential !== undefined) return essential;
      // 共通断片の見出しは上で案内とともに配置するため、全文との重複を避ける。
      return (index === 0 ? fragment.replace(/^## .+$/m, "") : fragment).trim();
    })
    .filter(Boolean)
    .reduce((previous, next) => {
      const continuesList = previous.split("\n").at(-1)?.startsWith("- ") && next.startsWith("- ");
      return previous ? `${previous}${continuesList ? "\n" : "\n\n"}${next}` : next;
    }, "");
  return [
    heading,
    conventionsReferenceSentence(fragmentPaths.map(conventionsResourceReference), locale),
    content,
  ]
    .filter(Boolean)
    .join("\n\n");
}

// 共通の断片とモード別の断片は 1 つの節になるため、片方でも指定の言語に無ければ両方を既定の
// 言語にそろえる。
function conventionFragments(
  mode: TaskMode,
  locale: OutputLocale,
): { paths: string[]; locale: OutputLocale } {
  const resolveAll = (requested: OutputLocale): ExecTemplate[] =>
    [COMMON_CONVENTIONS_TEMPLATE, `${templatePrefix(mode)}-common-conventions-template.md`].map(
      (fileName) => resolveExecTemplate(fileName, requested),
    );
  const requested = resolveAll(locale);
  const complete = requested.every((template) => template.locale === locale);
  const fragments = complete ? requested : resolveAll(DEFAULT_OUTPUT_LOCALE);
  return {
    paths: fragments.map((template) => template.path),
    locale: complete ? locale : DEFAULT_OUTPUT_LOCALE,
  };
}

export function injectCommonConventions(
  body: string,
  schemaRef: string,
  cache: Map<string, string>,
  mode: TaskMode = "edit",
  storage?: { executionPath: string; planPath: string },
  locale: OutputLocale = DEFAULT_OUTPUT_LOCALE,
): string {
  const fragments = conventionFragments(mode, locale);
  let conventions = planConventionsText(fragments.paths, cache, fragments.locale);
  conventions =
    schemaRef === MISSING
      ? conventions
          .split("\n")
          .filter((line) => !line.includes(SCHEMA_REF_PLACEHOLDER))
          .join("\n")
      : conventions.split(SCHEMA_REF_PLACEHOLDER).join(conventionsResourceReference(schemaRef));
  conventions = storage
    ? storePlanConventions(conventions, storage.executionPath, storage.planPath, locale)
    : renderSpecdojoPackageRefs(conventions, specdojoRootDir());
  if (COMMON_CONVENTIONS_LINE.test(body)) {
    return body.replace(COMMON_CONVENTIONS_LINE, () => conventions);
  }
  return `${body.trimEnd()}\n\n${conventions}\n`;
}

/** Insert a section before the common conventions, or at the end when the template has none. */
export function insertBeforeCommonConventions(body: string, section: string): string {
  return COMMON_CONVENTIONS_LINE.test(body)
    ? body.replace(COMMON_CONVENTIONS_LINE, (line) => `${section}\n${line}`)
    : `${body.trimEnd()}\n\n${section}`;
}
