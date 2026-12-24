import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { format, resolveConfig } from "prettier";
import type { OutputLocale } from "../shared/output-locale.js";
import { compareInFixedLocale } from "../shared/text.js";
import { readRequirementDocument } from "../test-docs/requirements.js";
import type { RequirementDocument } from "../test-docs/types.js";
import { traceTranslator } from "./messages/index.js";
import { analyzeSpecTrace, readSpecDocument } from "./specs-analyze.js";
import { parseSpecTraceConfig } from "./specs-config.js";
import { assertNoHandwrittenSections } from "./specs-handwritten.js";
import { renderSpecTraceDocument } from "./specs-render.js";
import type {
  SpecDocument,
  SpecFinding,
  SpecFindingKind,
  SpecSource,
  SpecTraceView,
} from "./specs-types.js";

export const SPEC_FINDING_KINDS: readonly SpecFindingKind[] = [
  "unknown-id",
  "unsatisfied",
  "out-of-population",
  "undeclared-relation",
  "document-only",
  "unmapped-spec",
];

// 既定で終了コード 1 にする検査（存在しない要求を指す仕様と、仕様の無い要求）。
export const DEFAULT_SPEC_FAIL_ON: readonly SpecFindingKind[] = ["unknown-id", "unsatisfied"];

export interface SpecTraceOptions {
  root: string;
  configPath: string;
  check: boolean;
  failOn: readonly SpecFindingKind[];
  /** Language of the fixed text (`output_locale`); `ja` when omitted. */
  locale?: OutputLocale;
}

export interface SpecTraceOutcome {
  path: string;
  content: string;
  changed: boolean;
  view: SpecTraceView;
  failing: SpecFinding[];
}

function toPosix(relative: string): string {
  return relative.split(path.sep).join("/");
}

async function readText(root: string, relative: string, purpose: string): Promise<string> {
  try {
    return await readFile(path.resolve(root, relative), "utf8");
  } catch (error) {
    throw new Error(`${relative}: cannot read ${purpose}`, { cause: error });
  }
}

async function readOptional(root: string, relative: string): Promise<string | undefined> {
  try {
    return await readFile(path.resolve(root, relative), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw new Error(`${relative}: cannot read the previous generated document`, { cause: error });
  }
}

async function listMarkdown(root: string, relative: string): Promise<string[]> {
  const absolute = path.resolve(root, relative);
  let info;
  try {
    info = await stat(absolute);
  } catch (error) {
    throw new Error(`${relative}: cannot read spec source`, { cause: error });
  }
  if (info.isFile()) return [toPosix(path.relative(root, absolute))];
  const entries = await readdir(absolute, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => toPosix(path.relative(root, path.join(entry.parentPath, entry.name))))
    .sort(compareInFixedLocale);
}

async function readSpecs(
  root: string,
  sources: SpecSource[],
  excluded: Set<string>,
): Promise<SpecDocument[]> {
  const specs = new Map<string, SpecDocument>();
  for (const source of sources) {
    const pattern = source.idPattern === null ? null : new RegExp(source.idPattern);
    for (const file of await listMarkdown(root, source.path)) {
      if (excluded.has(file)) continue;
      const spec = readSpecDocument(await readText(root, file, "spec document"), file);
      if (spec === null || specs.has(spec.fullId)) continue;
      if (pattern !== null && !pattern.test(spec.docId)) continue;
      specs.set(spec.fullId, spec);
    }
  }
  return [...specs.values()];
}

async function formatMarkdown(root: string, relative: string, content: string): Promise<string> {
  const filePath = path.resolve(root, relative);
  const options = (await resolveConfig(filePath)) ?? {};
  return format(content, { ...options, filepath: filePath, parser: "markdown" });
}

// 要求→仕様のトレースを、要求文書・仕様の文書・設定だけから生成する。`check` のときは書き込まず、既存の文書との差だけを返す。
export async function generateSpecTrace(options: SpecTraceOptions): Promise<SpecTraceOutcome> {
  const { root } = options;
  const t = traceTranslator(options.locale);
  const config = parseSpecTraceConfig(
    await readText(root, options.configPath, "config"),
    options.configPath,
    t,
  );
  // 前の版は、手書きの章が残っていないかの確認と、差の判定だけに使う。
  const existing = await readOptional(root, config.out);
  assertNoHandwrittenSections(existing, config, t);
  const documents: RequirementDocument[] = [];
  for (const source of config.requirements) {
    documents.push(
      readRequirementDocument(await readText(root, source.path, "requirement document"), source),
    );
  }
  const excluded = new Set(
    [config.out, ...config.requirements.map((source) => source.path)].map((entry) =>
      toPosix(path.relative(root, path.resolve(root, entry))),
    ),
  );
  const specs = await readSpecs(root, config.specs, excluded);
  const view = analyzeSpecTrace(documents, specs, t);
  const content = await formatMarkdown(
    root,
    config.out,
    renderSpecTraceDocument(view, config, documents, specs, t),
  );
  const changed = content !== existing;
  if (changed && !options.check) {
    const target = path.resolve(root, config.out);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, content, "utf8");
  }
  return {
    path: config.out,
    content,
    changed,
    view,
    failing: view.findings.filter((finding) => options.failOn.includes(finding.kind)),
  };
}
