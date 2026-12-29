import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { resolveKataRefs, type KataRefs } from "../kata/kata.js";
import {
  isGeneratedGradeTarget,
  isTrashedGradeTarget,
  resolveSafeMarkdownPath,
} from "../grade/targets.js";
import { listFilesRecursive } from "../shared/fs.js";
import {
  gradeContentMatches,
  gradeResultPathForDocument,
  readGradeResult,
  resolveGradeResultsDirectory,
} from "../shared/grade-result.js";
import { readSpecdojoNamespace } from "../docs/frontmatter-namespace.js";
import { isRepoQualifiedPath } from "../shared/catalog-paths.js";
import { sharedTranslator } from "../shared/messages/index.js";
import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "../shared/output-locale.js";
import { repoResolverContextForProject, resolveCatalogFilePath } from "../shared/repo-resolver.js";
import { specdojoRootDir } from "../shared/specdojo-config.js";
import { MISSING } from "../shared/plan-templates.js";
import { inlineCode, planGradeFindingText } from "./plans-grade-findings.js";
import { condenseKataFindingsText } from "./plans-condense-findings.js";

function resolveKataTargetFsPath(root: string, projectId: string, kataPath: string): string {
  if (!isRepoQualifiedPath(kataPath)) return resolve(root, kataPath);
  return resolveCatalogFilePath(
    repoResolverContextForProject(root, projectId || undefined),
    kataPath,
  );
}

/** Pull current deliverable findings into maintenance of the declared Kata. */
export function kataCauseFindingsText(
  projectId: string,
  kind: keyof KataRefs,
  kataPath: string,
  locale: OutputLocale = DEFAULT_OUTPUT_LOCALE,
): string {
  const none = `- ${sharedTranslator(locale)("plan.none")}`;
  if (!kataPath || kataPath === MISSING) return none;
  const root = specdojoRootDir();
  const lines: string[] = condenseKataFindingsText(projectId, kind, kataPath);
  let sidecars: string[];
  try {
    sidecars = listFilesRecursive(resolveGradeResultsDirectory(projectId)).sort();
  } catch {
    sidecars = [];
  }
  for (const sidecar of sidecars) {
    if (!/\.ya?ml$/.test(sidecar)) continue;
    try {
      const result = readGradeResult(sidecar);
      if (!result || result.target !== "deliverable") continue;
      const path = resolveSafeMarkdownPath(result.path, root, projectId);
      if (isGeneratedGradeTarget(path, root) || isTrashedGradeTarget(path, root)) continue;
      const content = readFileSync(path, "utf8");
      if (!gradeContentMatches(content, result.content_hash)) continue;
      // Historical copies and moved documents must not resurrect superseded findings.
      if (
        resolve(gradeResultPathForDocument({ documentPath: path, project: projectId })) !==
        resolve(sidecar)
      )
        continue;
      const metadata = readSpecdojoNamespace(content);
      if (metadata.id !== result.document) continue;
      const rulebook = typeof metadata?.rulebook === "string" ? metadata.rulebook : undefined;
      const refs = resolveKataRefs(rulebook, undefined, { repositoryRoot: root, projectId });
      if (
        refs[kind] === MISSING ||
        resolveKataTargetFsPath(root, projectId, refs[kind]) !==
          resolveKataTargetFsPath(root, projectId, kataPath)
      )
        continue;
      for (const finding of result.findings) {
        if (finding.cause?.type !== "kata" || finding.cause.kind !== kind) continue;
        lines.push(
          `- source=grade; ${inlineCode(result.document)} (${inlineCode(result.path)}) ${inlineCode(finding.id)} ${planGradeFindingText(finding, true)}`,
        );
      }
    } catch {
      // Missing, unreadable, or invalid source results are not evidence for a Kata edit.
      continue;
    }
  }
  return lines.join("\n") || none;
}
