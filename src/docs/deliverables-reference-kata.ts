import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, posix, relative } from "node:path";
import { OUTPUT_LOCALES } from "../shared/output-locale.js";
import { readSpecdojoNamespace } from "./frontmatter-namespace.js";
import { docsTranslator } from "./messages/index.js";

export const DELIVERABLES_REFERENCE_PATH = "docs/ja/specdojo/references/deliverables-reference.md";

// 成果物リファレンスは人が書いた文書で、その言語は `output_locale` で変わらない。見出しの行に
// 書かれた言語で読み、同じ言語で型の列を書く。
const REFERENCE_HEADERS = OUTPUT_LOCALES.map((locale) => {
  const t = docsTranslator(locale);
  return {
    document: t("reference.document"),
    kata: t("reference.kata"),
    legacyRecipe: t("reference.legacyRecipe"),
  };
});
const DASH = "—";
const KATA_KEYS = [
  { key: "ru", label: "ru" },
  { key: "sa", label: "sa" },
  { key: "te", label: "te" },
  { key: "re", label: "re" },
] as const;

type KataKey = (typeof KATA_KEYS)[number]["key"];

/** 型の宣言。sample は複数の ID を配列で宣言できる。 */
export type KataDeclaration = string | string[];

export interface KataDeclarations {
  sa?: KataDeclaration;
  te?: KataDeclaration;
  re?: KataDeclaration;
}

export interface KataLookup {
  /** rulebook ファイルのリポジトリルートからの相対パスから、宣言を返す。読めなければ undefined。 */
  readDeclarations: (rulebookPath: string) => KataDeclarations | undefined;
  /** doc id からリポジトリルート相対のパスを返す。無ければ undefined。 */
  resolveId: (id: string) => string | undefined;
  /** リポジトリルート相対のパスが実在するか。 */
  exists: (path: string) => boolean;
}

function splitCells(line: string): string[] {
  const body = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return body.split(/(?<!\\)\|/).map((cell) => cell.trim());
}

function joinCells(cells: string[]): string {
  return `| ${cells.join(" | ")} |`;
}

function declared(value: unknown): KataDeclaration | undefined {
  if (Array.isArray(value)) {
    const ids = value.filter((id): id is string => typeof id === "string" && id.trim() !== "");
    return ids.length > 0 ? ids.map((id) => id.trim()) : undefined;
  }
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

/** 複数の型を見分ける名前。ID から文書の接頭辞と種類の接尾辞を除く（`opr-incident-sample` → `incident`）。 */
function kataVariantName(id: string, rulebookRelPath: string): string {
  const localId = id.slice(id.lastIndexOf(":") + 1).replace(/-(?:sample|template|recipe)$/, "");
  const prefix = `${posix.basename(rulebookRelPath).replace(/-rulebook\.md$/, "")}-`;
  return localId.startsWith(prefix) ? localId.slice(prefix.length) : localId;
}

/** rulebook の frontmatter 宣言から、型の列の中身を作る。 */
export function buildKataCell(
  referenceDir: string,
  rulebookRelPath: string | undefined,
  lookup: KataLookup,
): string {
  if (!rulebookRelPath) return DASH;
  const declarations = lookup.readDeclarations(rulebookRelPath);
  const parts: string[] = [];
  const link = (label: string, target: string): string =>
    `[${label}](${posix.normalize(relative(referenceDir, target).replace(/\\/g, "/"))})`;

  // どの型が無いかを行だけで読めるよう、未整備の記号に種類を添える。
  const missing = (label: string): string => `${label}:${DASH}`;

  parts.push(lookup.exists(rulebookRelPath) ? link("ru", rulebookRelPath) : missing("ru"));
  const values: Record<Exclude<KataKey, "ru">, KataDeclaration | undefined> = {
    sa: declared(declarations?.sa),
    te: declared(declarations?.te),
    re: declared(declarations?.re),
  };
  for (const { key, label } of KATA_KEYS) {
    if (key === "ru") continue;
    const value = values[key];
    if (value === "not-needed") continue;
    const ids = Array.isArray(value) ? value : [value];
    for (const id of ids) {
      const name =
        id && ids.length > 1 ? `${label}:${kataVariantName(id, rulebookRelPath)}` : label;
      const target = id ? lookup.resolveId(id) : undefined;
      parts.push(target && lookup.exists(target) ? link(name, target) : missing(name));
    }
  }
  return parts.join(" ");
}

function rulebookPathOfRow(
  referenceDir: string,
  firstCell: string,
  lookup: KataLookup,
): string | undefined {
  const wikilink = /\[\[([^\]|\\]+-rulebook)(?:\\?\|[^\]]*)?\]\]/.exec(firstCell);
  if (wikilink?.[1]) return lookup.resolveId(wikilink[1]);
  const match = /\]\(([^)\s]*rulebooks\/[^)\s]+-rulebook\.md)\)/.exec(firstCell);
  if (!match?.[1]) return undefined;
  return posix.normalize(join(referenceDir, match[1]).replace(/\\/g, "/"));
}

/** 表の本文を再生成する。手で書いた列は変えず、型の列だけを生成する。 */
export function generateDeliverablesReference(
  content: string,
  referencePath: string,
  lookup: KataLookup,
): string {
  const referenceDir = dirname(referencePath);
  const lines = content.split("\n");
  let columnCount = 0;
  let hasRecipeColumn = false;
  let inTable = false;

  const output = lines.map((line) => {
    if (!line.startsWith("|")) {
      inTable = false;
      return line;
    }
    const cells = splitCells(line);
    if (!inTable) {
      inTable = true;
      const headers = REFERENCE_HEADERS.find((candidate) => candidate.document === cells[0]);
      if (!headers) {
        columnCount = 0;
        return line;
      }
      const last = cells[cells.length - 1];
      hasRecipeColumn = last === headers.legacyRecipe || last === headers.kata;
      const base = hasRecipeColumn ? cells.slice(0, -1) : cells;
      columnCount = base.length;
      return joinCells([...base, headers.kata]);
    }
    if (columnCount === 0) return line;
    if (/^-+$/.test(cells[0] ?? "")) {
      return joinCells([...cells.slice(0, columnCount), "---"]);
    }
    const base = cells.slice(0, columnCount);
    const cell = buildKataCell(
      referenceDir,
      rulebookPathOfRow(referenceDir, base[0] ?? "", lookup),
      lookup,
    );
    return joinCells([...base, cell]);
  });
  return output.join("\n");
}

export function createFileKataLookup(
  repoRoot: string,
  entries: Record<string, string>,
): KataLookup {
  return {
    readDeclarations: (rulebookPath) => {
      const absolute = join(repoRoot, rulebookPath);
      if (!existsSync(absolute)) return undefined;
      const namespace = readSpecdojoNamespace(readFileSync(absolute, "utf8"));
      return {
        sa: declared(namespace.sample),
        te: declared(namespace.template),
        re: declared(namespace.recipe),
      };
    },
    resolveId: (id) => entries[id]?.replace(/^\//, ""),
    exists: (path) => existsSync(join(repoRoot, path)),
  };
}

export interface SyncResult {
  changed: boolean;
  path: string;
  /** 成果物リファレンスが無いリポジトリでは真。何も生成せず変更なしとして扱う。 */
  missing: boolean;
}

/** 成果物リファレンスの型の列を生成する。`write` が偽なら書かずに差分の有無だけ返す。文書が無ければ何もしない。 */
export function syncDeliverablesReference(
  repoRoot: string,
  entries: Record<string, string>,
  options: { write: boolean },
): SyncResult {
  const absolute = join(repoRoot, DELIVERABLES_REFERENCE_PATH);
  if (!existsSync(absolute))
    return { changed: false, path: DELIVERABLES_REFERENCE_PATH, missing: true };
  const current = readFileSync(absolute, "utf8");
  const next = generateDeliverablesReference(
    current,
    DELIVERABLES_REFERENCE_PATH,
    createFileKataLookup(repoRoot, entries),
  );
  const changed = next !== current;
  if (changed && options.write) writeFileSync(absolute, next, "utf8");
  return { changed, path: DELIVERABLES_REFERENCE_PATH, missing: false };
}
