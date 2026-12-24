import { existsSync } from "node:fs";
import { posix, resolve } from "node:path";
import { resolveWorkingKataRepository } from "../docs/template-resolution.js";
import {
  KATA_AUTHORING_BASE,
  authoredKataPath,
  configuredKataAuthority,
  resolveAuthoredKataPathIfExists,
  type AuthoringKind,
} from "../kata/authoring.js";
import { parsePracticeId } from "../shared/practice-id.js";
import {
  loadConfig,
  selectConfigProjectId,
  type SpecDojoProjectConfig,
} from "../shared/specdojo-config.js";

/** Directories of the kata graded when no project says otherwise. */
export const DEFAULT_GRADE_KATA_BASES: readonly string[] = [KATA_AUTHORING_BASE];

/**
 * Directories of the kata graded for a project, in order of preference: `docs/<locale>/specdojo`
 * next to a `base_path` of `docs/<locale>/projects/...`, then the default `docs/ja/specdojo`.
 */
export function kataBasesOf(project: SpecDojoProjectConfig | undefined): readonly string[] {
  const basePath = posix.normalize(project?.base_path?.trim().replaceAll("\\", "/") ?? "");
  const locale = /^docs\/([^/]+)\/projects(?:\/|$)/.exec(basePath)?.[1];
  if (!locale) return DEFAULT_GRADE_KATA_BASES;
  return [...new Set([`docs/${locale}/specdojo`, ...DEFAULT_GRADE_KATA_BASES])];
}

/** `kataBasesOf` the selected project. Without a readable config only the default remains. */
export function gradeKataBases(rootDir: string, projectOption?: string): readonly string[] {
  try {
    const { config } = loadConfig(rootDir);
    return kataBasesOf(config?.projects[selectConfigProjectId(config, projectOption)]);
  } catch {
    return DEFAULT_GRADE_KATA_BASES;
  }
}

/**
 * Absolute path of an authored kata document. This repository comes before the declared SpecDojo
 * repository, and `bases` apply in order within each.
 */
export function resolveGradeKataPath(
  id: string,
  kind: AuthoringKind,
  extension: "md" | "yaml" | "yml" | "json",
  bases: readonly string[],
  rootDir: string,
  projectId?: string,
): string | undefined {
  const defaultPath = resolveAuthoredKataPathIfExists(
    id,
    kind,
    extension,
    rootDir,
    projectId,
  )?.absolutePath;
  const kataPath = authoredKataPath(id, kind, extension);
  const localized = bases
    .filter((base) => base !== KATA_AUTHORING_BASE)
    .map((base) => kataPath.replace(`${KATA_AUTHORING_BASE}/`, `${base}/`));
  if (localized.length === 0) return defaultPath;

  const authority = parsePracticeId(id).authority ?? "specdojo";
  if (authority !== "specdojo" && authority !== configuredKataAuthority(rootDir)) return undefined;
  const findLocalized = (repositoryRoot: string): string | undefined =>
    localized.map((path) => resolve(repositoryRoot, path)).find((path) => existsSync(path));

  const local = findLocalized(rootDir);
  if (local) return local;
  if (authority !== "specdojo") return defaultPath;
  const working = resolveWorkingKataRepository({ repositoryRoot: rootDir, projectId });
  // A default found outside the declared repository is in this one, which comes first.
  if (!working || (defaultPath && defaultPath !== resolve(working.root, kataPath))) {
    return defaultPath;
  }
  return findLocalized(working.root) ?? defaultPath;
}
