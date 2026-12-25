// Hashes of the implementation evidence a document was checked against (PJR-QTTK / BEQ7).
// TypeScript and JavaScript are hashed by their syntax tree, so formatting, comments, quote style,
// trailing commas, semicolons, and redundant parentheses do not change the hash. Other files are
// hashed by their whole content with line endings normalized.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { parsers as typescriptParsers } from "prettier/plugins/typescript";
import { gradeContentHash } from "./grade-result.js";

/** Extensions whose evidence may name a `symbol` and is hashed by its syntax tree. */
const SYNTAX_SOURCE_RE = /\.(?:[cm]?[jt]s|[jt]sx)$/;

/** Hash recorded for evidence that does not exist (missing file, directory, or symbol). */
export const ABSENT_EVIDENCE_HASH = gradeContentHash("specdojo:evidence-absent");

// Location data, comments, and the source spelling of literals are formatting, not syntax.
const IGNORED_KEYS = new Set(["range", "loc", "start", "end", "comments", "tokens", "raw"]);

type SyntaxNode = { type: string } & Record<string, unknown>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNode(value: unknown): value is SyntaxNode {
  return isRecord(value) && typeof value.type === "string";
}

export function isSyntaxSourcePath(path: string): boolean {
  return SYNTAX_SOURCE_RE.test(path);
}

// prettier is a runtime dependency; its TypeScript parser (typescript-estree) also reads JS.
export function parseSyntaxSource(source: string, filePath: string): SyntaxNode {
  const parser = typescriptParsers.typescript;
  // ParserOptions carries prettier's full option set; the parser reads only `filepath` (JSX).
  const parsed: unknown = parser.parse(source, {
    filepath: filePath,
  } as Parameters<typeof parser.parse>[1]);
  if (!isNode(parsed) || !Array.isArray(parsed.body)) {
    throw new Error(`${filePath}: could not parse the syntax tree`);
  }
  return parsed;
}

function canonicalSyntax(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalSyntax);
  if (typeof value === "bigint") return `${value.toString()}n`;
  if (value instanceof RegExp) return value.toString();
  if (!isRecord(value)) return value;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(value).sort()) {
    // Keys starting with `__` are parser bookkeeping (e.g. prettier's `__contentEnd`).
    if (IGNORED_KEYS.has(key) || key.startsWith("__") || value[key] === undefined) continue;
    out[key] = canonicalSyntax(value[key]);
  }
  return out;
}

/** SHA-256 of syntax nodes without location, comments, or literal spelling. */
export function syntaxHash(nodes: readonly unknown[]): string {
  return createHash("sha256")
    .update(JSON.stringify(canonicalSyntax(nodes)))
    .digest("hex");
}

function declarationNames(node: SyntaxNode): string[] {
  if (node.type === "VariableDeclaration" && Array.isArray(node.declarations)) {
    return node.declarations.flatMap((declarator) =>
      isNode(declarator) && isNode(declarator.id) && typeof declarator.id.name === "string"
        ? [declarator.id.name]
        : [],
    );
  }
  return isNode(node.id) && typeof node.id.name === "string" ? [node.id.name] : [];
}

type TopLevelMatch = { nodes: SyntaxNode[]; reExport: boolean };

// Top-level declarations named `name`: functions (with overloads), classes, interfaces, type
// aliases, enums, namespaces, variables, `export default`, and `export { local as name }`.
function findTopLevel(program: SyntaxNode, name: string, depth = 0): TopLevelMatch {
  const nodes: SyntaxNode[] = [];
  let reExport = false;
  const body = Array.isArray(program.body) ? program.body.filter(isNode) : [];
  for (const statement of body) {
    if (statement.type === "ExportDefaultDeclaration") {
      const declaration = isNode(statement.declaration) ? statement.declaration : undefined;
      if (name === "default" || (declaration && declarationNames(declaration).includes(name))) {
        nodes.push(declaration ?? statement);
      }
      continue;
    }
    if (statement.type === "ExportNamedDeclaration" && !isNode(statement.declaration)) {
      for (const specifier of Array.isArray(statement.specifiers) ? statement.specifiers : []) {
        if (!isNode(specifier) || !isNode(specifier.exported) || !isNode(specifier.local)) continue;
        const exported = specifier.exported.name ?? specifier.exported.value;
        if (exported !== name) continue;
        if (statement.source) {
          reExport = true;
        } else if (depth === 0 && typeof specifier.local.name === "string") {
          nodes.push(...findTopLevel(program, specifier.local.name, depth + 1).nodes);
        }
      }
      continue;
    }
    if (statement.type === "ExportAllDeclaration") continue;
    const declaration =
      statement.type === "ExportNamedDeclaration" && isNode(statement.declaration)
        ? statement.declaration
        : statement;
    if (declarationNames(declaration).includes(name)) nodes.push(declaration);
  }
  return { nodes: [...new Set(nodes)], reExport };
}

function memberName(member: SyntaxNode): string | undefined {
  const key = isNode(member.key) ? member.key : undefined;
  if (!key) return undefined;
  if (typeof key.name === "string")
    return key.type === "PrivateIdentifier" ? `#${key.name}` : key.name;
  return typeof key.value === "string" ? key.value : undefined;
}

function findMembers(owner: SyntaxNode, name: string): SyntaxNode[] {
  const container = isNode(owner.body) ? owner.body : undefined;
  const members = Array.isArray(container?.body) ? container.body.filter(isNode) : [];
  return members.filter((member) => memberName(member) === name);
}

export type SymbolLookup =
  { found: true; nodes: SyntaxNode[] } | { found: false; reason: "missing" | "re-export" };

/**
 * Find `symbol` in a TypeScript / JavaScript source. `Name` is a top-level declaration or
 * export; `Name.member` is a member of a top-level class or interface.
 */
export function findSymbol(source: string, filePath: string, symbol: string): SymbolLookup {
  const program = parseSyntaxSource(source, filePath);
  const [head, member, ...rest] = symbol.split(".");
  if (!head || rest.length > 0 || member === "") return { found: false, reason: "missing" };
  const top = findTopLevel(program, head);
  if (top.nodes.length === 0)
    return { found: false, reason: top.reExport ? "re-export" : "missing" };
  if (member === undefined) return { found: true, nodes: top.nodes };
  const members = top.nodes.flatMap((node) => findMembers(node, member));
  return members.length > 0 ? { found: true, nodes: members } : { found: false, reason: "missing" };
}

/** Problem with naming a `symbol` on this kind of file, or undefined for TypeScript / JavaScript. */
export function symbolPathProblem(path: string): string | undefined {
  return SYNTAX_SOURCE_RE.test(path)
    ? undefined
    : "symbol is supported only for TypeScript / JavaScript files (.ts .tsx .mts .cts .js .jsx .mjs .cjs); remove symbol to hash the whole file";
}

/** Problem with `symbol` on an evidence path, or undefined when the symbol is found. */
export function symbolProblem(absolutePath: string, symbol: string): string | undefined {
  const pathProblem = symbolPathProblem(absolutePath);
  if (pathProblem) return pathProblem;
  if (!existsSync(absolutePath) || !statSync(absolutePath).isFile()) return undefined;
  let lookup: SymbolLookup;
  try {
    lookup = findSymbol(readFileSync(absolutePath, "utf8"), absolutePath, symbol);
  } catch (err) {
    return `could not be parsed to find symbol ${symbol}: ${err instanceof Error ? err.message : String(err)}`;
  }
  if (lookup.found) return undefined;
  return lookup.reason === "re-export"
    ? `symbol ${symbol} is only re-exported; reference the file that implements it`
    : `symbol ${symbol} is not declared (function, class, interface, type, enum, variable, export, or Class.member)`;
}

function hashSource(content: string, filePath: string): string {
  if (!SYNTAX_SOURCE_RE.test(filePath)) return gradeContentHash(content);
  try {
    return syntaxHash([parseSyntaxSource(content, filePath)]);
  } catch {
    // A file that does not parse cannot be compared by syntax; fall back to its content.
    return gradeContentHash(content);
  }
}

function hashFile(absolutePath: string): string {
  return hashSource(readFileSync(absolutePath, "utf8"), absolutePath);
}

/**
 * Hash of one file version given as text (`undefined` when the file does not exist in that
 * version), with the same rules as {@link evidenceHash}: a `symbol` hashes its declarations,
 * code hashes its syntax tree, other files their content. Used to compare two Git revisions.
 */
export function sourceEvidenceHash(
  content: string | undefined,
  filePath: string,
  symbol?: string,
): string {
  if (content === undefined) return ABSENT_EVIDENCE_HASH;
  if (symbol === undefined) return hashSource(content, filePath);
  try {
    const lookup = findSymbol(content, filePath, symbol);
    return lookup.found ? syntaxHash(lookup.nodes) : ABSENT_EVIDENCE_HASH;
  } catch {
    // The symbol cannot be located in a file that does not parse; compare the whole content.
    return gradeContentHash(content);
  }
}

const SKIPPED_DIRECTORIES = new Set(["node_modules", ".git", "generated"]);

/** True when a path is one of `excluded` or lies inside one. */
function isExcluded(relativePath: string, excluded: readonly string[]): boolean {
  return excluded.some((path) => relativePath === path || relativePath.startsWith(`${path}/`));
}

/**
 * True when a path inside a directory evidence is not part of its hash (see listFiles). `excluded`
 * are the paths of `evidence.exclude` relative to the evidence (see excludedPathsIn).
 */
export function isSkippedEvidenceFile(
  relativePath: string,
  excluded: readonly string[] = [],
): boolean {
  return (
    relativePath.split("/").some((segment) => SKIPPED_DIRECTORIES.has(segment)) ||
    isExcluded(relativePath, excluded)
  );
}

function listFiles(root: string, excluded: readonly string[], directory = root): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (excluded.length > 0 && isExcluded(relative(root, path).split(sep).join("/"), excluded)) {
      continue;
    }
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRECTORIES.has(entry.name)) files.push(...listFiles(root, excluded, path));
    } else if (entry.isFile()) {
      files.push(path);
    }
  }
  return files;
}

/**
 * Hash of one evidence reference. A `symbol` hashes the declarations it names; a file hashes
 * its syntax tree (code) or content (others); a directory hashes each file with its relative path,
 * except the `excluded` paths below it.
 */
export function evidenceHash(
  absolutePath: string,
  symbol?: string,
  excluded: readonly string[] = [],
): string {
  if (!existsSync(absolutePath)) return ABSENT_EVIDENCE_HASH;
  const stat = statSync(absolutePath);
  if (symbol !== undefined) {
    if (!stat.isFile()) return ABSENT_EVIDENCE_HASH;
    const lookup = findSymbol(readFileSync(absolutePath, "utf8"), absolutePath, symbol);
    return lookup.found ? syntaxHash(lookup.nodes) : ABSENT_EVIDENCE_HASH;
  }
  if (stat.isFile()) return hashFile(absolutePath);
  const files = listFiles(absolutePath, excluded)
    .map((file) => ({ file, rel: relative(absolutePath, file).split(sep).join("/") }))
    .sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
  if (files.length === 0) return ABSENT_EVIDENCE_HASH;
  const hash = createHash("sha256");
  for (const { file, rel } of files) hash.update(`${rel}\0${hashFile(file)}\n`);
  return hash.digest("hex");
}
