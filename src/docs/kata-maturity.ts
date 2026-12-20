import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { isYamlDocument } from "../shared/document-metadata.js";
import { load } from "../shared/yaml.js";
import { readSpecdojoNamespace } from "./frontmatter-namespace.js";

const require = createRequire(import.meta.url);
const yamlMetadata = require("../../lib/yaml-metadata.cjs") as (
  value: unknown,
) => Record<string, unknown> | undefined;

/** rulebook の frontmatter で型を指す欄。 */
const KATA_FIELDS = ["recipe", "sample", "template"] as const;
export type KataField = (typeof KATA_FIELDS)[number];

/** 型の文書を指さない宣言。検査の対象から外す。 */
const NON_KATA_VALUES = new Set(["not-needed", "undecided"]);

/** ready の rulebook が ready でない型を引く組。 */
export interface KataMaturityWarning {
  rulebookId: string;
  field: KataField;
  kataId: string;
  /** 型の文書の status。読めなければ `unknown`。 */
  kataStatus: string;
}

export interface KataMaturityLookup {
  /** rulebook の doc id と、リポジトリルート相対のパスの一覧。 */
  rulebooks: () => { id: string; path: string }[];
  /** リポジトリルート相対のパスの文書から、メタ情報（`status` と型の欄）を返す。読めなければ undefined。 */
  readMetadata: (path: string) => Record<string, unknown> | undefined;
  /** doc id からリポジトリルート相対のパスを返す。無ければ undefined。 */
  resolveId: (id: string) => string | undefined;
}

function declaredIds(value: unknown): string[] {
  const values = Array.isArray(value) ? value : [value];
  return values
    .filter((id): id is string => typeof id === "string")
    .map((id) => id.trim())
    .filter((id) => id !== "" && !NON_KATA_VALUES.has(id));
}

/**
 * ready の rulebook の recipe・sample・template の欄が指す型のうち、ready でないものを返す。
 * deprecated・draft の rulebook、`not-needed`・`undecided` の欄、索引で引けない ID は対象外とする
 * （引けない ID は型の列の `sa:—` などで示される）。
 */
export function findImmatureKata(lookup: KataMaturityLookup): KataMaturityWarning[] {
  const warnings: KataMaturityWarning[] = [];
  const rulebooks = [...lookup.rulebooks()].sort((a, b) => a.id.localeCompare(b.id));
  for (const rulebook of rulebooks) {
    const metadata = lookup.readMetadata(rulebook.path);
    if (metadata?.status !== "ready") continue;
    for (const field of KATA_FIELDS) {
      for (const kataId of declaredIds(metadata[field])) {
        const path = lookup.resolveId(kataId);
        if (!path) continue;
        const status = lookup.readMetadata(path)?.status;
        if (status === "ready") continue;
        warnings.push({
          rulebookId: rulebook.id,
          field,
          kataId,
          kataStatus: typeof status === "string" && status.trim() !== "" ? status : "unknown",
        });
      }
    }
  }
  return warnings;
}

export function formatKataMaturityWarning(warning: KataMaturityWarning): string {
  return `Warning: ready rulebook ${warning.rulebookId} references ${warning.field} ${warning.kataId} (status: ${warning.kataStatus})`;
}

/** 索引の項目と実ファイルから lookup を作る。Markdown は frontmatter、YAML はルートか `x-spec-meta` を読む。 */
export function createFileKataMaturityLookup(
  repoRoot: string,
  entries: Record<string, string>,
): KataMaturityLookup {
  const relative = (path: string): string => path.replace(/^\//, "");
  return {
    rulebooks: () =>
      Object.entries(entries)
        .filter(([, path]) => path.endsWith("-rulebook.md"))
        .map(([id, path]) => ({ id, path: relative(path) })),
    readMetadata: (path) => {
      const absolute = join(repoRoot, path);
      if (!existsSync(absolute)) return undefined;
      const content = readFileSync(absolute, "utf8");
      if (!isYamlDocument(path)) return readSpecdojoNamespace(content);
      try {
        return yamlMetadata(load(content));
      } catch {
        return undefined;
      }
    },
    resolveId: (id) => {
      const path = entries[id];
      return path === undefined ? undefined : relative(path);
    },
  };
}
