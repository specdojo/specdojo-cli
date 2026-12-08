import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ABSENT_EVIDENCE_HASH,
  evidenceHash,
  findSymbol,
  symbolProblem,
} from "../../../src/shared/evidence-hash.js";

const compact = [
  "// helper",
  "export function total(items: number[]) { return items.reduce((sum, item) => sum + item, 0) }",
  "export class Cart { add(item: string) { this.items.push(item) } items: string[] = [] }",
  "const label = 'cart';",
  "export { label as cartLabel };",
  'export { other } from "./other.js";',
  "",
].join("\n");

// The same program after prettier-style formatting, other comments, and quote changes.
const formatted = [
  "/** Sum of the items. */",
  "export function total(items: number[]) {",
  "  return items.reduce((sum, item) => sum + item, 0);",
  "}",
  "",
  "export class Cart {",
  "  add(item: string) {",
  "    this.items.push(item);",
  "  }",
  "  items: string[] = [];",
  "}",
  'const label = "cart";',
  "export { label as cartLabel };",
  'export { other } from "./other.js";',
  "",
].join("\n");

let directory: string;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "specdojo-evidence-hash-"));
});

afterEach(() => {
  rmSync(directory, { recursive: true, force: true });
});

function write(name: string, content: string): string {
  const path = join(directory, name);
  writeFileSync(path, content, "utf8");
  return path;
}

describe("findSymbol", () => {
  it.each(["total", "Cart", "Cart.add", "Cart.items", "cartLabel"])(
    "finds %s as a declaration",
    (symbol) => {
      expect(findSymbol(compact, "cart.ts", symbol).found).toBe(true);
    },
  );

  it("reports a re-exported name as a re-export, not as the implementation", () => {
    expect(findSymbol(compact, "cart.ts", "other")).toEqual({ found: false, reason: "re-export" });
  });

  it("reports an undeclared name and an undeclared member as missing", () => {
    expect(findSymbol(compact, "cart.ts", "missing")).toEqual({ found: false, reason: "missing" });
    expect(findSymbol(compact, "cart.ts", "Cart.remove")).toEqual({
      found: false,
      reason: "missing",
    });
  });
});

describe("evidenceHash", () => {
  it("ignores formatting, comments, and quote style of a TypeScript symbol and file", () => {
    const before = write("before.ts", compact);
    const after = write("after.ts", formatted);

    expect(evidenceHash(after, "total")).toBe(evidenceHash(before, "total"));
    expect(evidenceHash(after, "Cart.add")).toBe(evidenceHash(before, "Cart.add"));
    expect(evidenceHash(after)).toBe(evidenceHash(before));
  });

  it("changes only the hash of the symbol whose body changed", () => {
    const before = write("before.ts", formatted);
    const after = write("after.ts", formatted.replace("sum + item, 0", "sum + item, 1"));

    expect(evidenceHash(after, "total")).not.toBe(evidenceHash(before, "total"));
    expect(evidenceHash(after, "Cart")).toBe(evidenceHash(before, "Cart"));
  });

  it("hashes other files by their whole content, ignoring CRLF line endings", () => {
    const lf = write("notes-lf.md", "# Notes\n\nText.\n");
    const crlf = write("notes-crlf.md", "# Notes\r\n\r\nText.\r\n");
    const edited = write("notes-edited.md", "# Notes\n\nText  .\n");

    expect(evidenceHash(crlf)).toBe(evidenceHash(lf));
    expect(evidenceHash(edited)).not.toBe(evidenceHash(lf));
  });

  it("hashes a directory by its files and paths", () => {
    mkdirSync(join(directory, "module"));
    write("module/a.ts", "export const a = 1;\n");
    const before = evidenceHash(join(directory, "module"));
    write("module/b.ts", "export const b = 2;\n");

    expect(evidenceHash(join(directory, "module"))).not.toBe(before);
  });

  it("returns the absent hash for a missing file or symbol", () => {
    const path = write("cart.ts", compact);

    expect(evidenceHash(join(directory, "missing.ts"))).toBe(ABSENT_EVIDENCE_HASH);
    expect(evidenceHash(path, "missing")).toBe(ABSENT_EVIDENCE_HASH);
  });
});

describe("symbolProblem", () => {
  it("accepts a declared symbol", () => {
    expect(symbolProblem(write("cart.ts", compact), "Cart.add")).toBeUndefined();
  });

  it("rejects a symbol on a file that is not TypeScript or JavaScript", () => {
    expect(symbolProblem(write("notes.md", "# Notes\n"), "Notes")).toContain(
      "symbol is supported only for TypeScript / JavaScript files",
    );
  });

  it("rejects a re-exported or undeclared symbol with the reason", () => {
    const path = write("cart.ts", compact);

    expect(symbolProblem(path, "other")).toContain("only re-exported");
    expect(symbolProblem(path, "missing")).toContain("symbol missing is not declared");
  });
});
