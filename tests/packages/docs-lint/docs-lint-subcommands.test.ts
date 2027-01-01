import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const bin = path.resolve("packages/docs-lint/bin/specdojo-docs-lint.js");
const temporaryRoots: string[] = [];

afterEach(() => {
  while (temporaryRoots.length) rmSync(temporaryRoots.pop()!, { recursive: true, force: true });
});

function temporaryDirectory() {
  const directory = mkdtempSync(path.join(tmpdir(), "specdojo-docs-lint-sub-"));
  temporaryRoots.push(directory);
  return directory;
}

function run(cwd: string, ...args: string[]) {
  return spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8" });
}

describe("specdojo-docs-lint changed", () => {
  it("returns exit code 2 with a usage message for an unknown kind", () => {
    const actual = run(temporaryDirectory(), "changed", "other");

    expect(actual.status).toBe(2);
    expect(actual.stderr).toContain("usage: specdojo-docs-lint changed <md|fm>");
  });

  it("selects only Markdown files for md and only docs Markdown for fm", async () => {
    const { selectFiles } = (await import(
      pathToFileURL(path.resolve("packages/docs-lint/src/lint-changed.mjs")).href
    )) as { selectFiles: (kind: string, files: string[]) => string[] };
    const files = ["b.md", "a.md", "a.md", "docs/x.md", "docs/y.mdx", "c.ts"];

    expect(selectFiles("md", files)).toEqual(["a.md", "b.md", "docs/x.md"]);
    expect(selectFiles("fm", files)).toEqual(["docs/x.md", "docs/y.mdx"]);
  });
});

describe("specdojo-docs-lint mermaid and d2", () => {
  it("fails with exit code 1 when no Markdown file matches", () => {
    const cwd = temporaryDirectory();

    const mermaid = run(cwd, "mermaid", "missing*.md");
    const d2 = run(cwd, "d2", "missing*.md");

    expect(mermaid.status).toBe(1);
    expect(mermaid.stderr).toContain("No Markdown files matched: missing*.md");
    expect(d2.status).toBe(1);
    expect(d2.stderr).toContain("No Markdown files matched: missing*.md");
  });

  it("passes a document without diagrams", () => {
    const cwd = temporaryDirectory();
    writeFileSync(path.join(cwd, "plain.md"), "# plain\n", "utf8");

    const mermaid = run(cwd, "mermaid", "plain.md");
    const d2 = run(cwd, "d2", "plain.md");

    expect(mermaid.status, mermaid.stderr).toBe(0);
    expect(d2.status, d2.stderr).toBe(0);
  });

  it("prints usage for --help and exits 0", () => {
    const actual = run(temporaryDirectory(), "d2", "--help");

    expect(actual.status).toBe(0);
    expect(actual.stdout).toContain("Usage: specdojo-docs-lint d2");
  });
});

describe("pinned tool versions", () => {
  function readJson(file: string) {
    return JSON.parse(readFileSync(path.resolve(file), "utf8")) as {
      dependencies?: Record<string, string>;
    };
  }

  it("keeps D2_VERSION identical in docs-lint and docs-site", () => {
    const pattern = /D2_VERSION = "([^"]+)"/u;
    const lint = pattern.exec(readFileSync("packages/docs-lint/src/d2-version.mjs", "utf8"));
    const site = pattern.exec(readFileSync("packages/docs-site/src/d2.mjs", "utf8"));

    expect(lint?.[1]).toBeDefined();
    expect(lint?.[1]).toBe(site?.[1]);
  });

  it("installs the D2_VERSION of docs-site in the Dev Container files", () => {
    const site = /D2_VERSION = "([^"]+)"/u.exec(
      readFileSync("packages/docs-site/src/d2.mjs", "utf8"),
    );
    const template = readFileSync("templates/devcontainer/install-d2.sh", "utf8");

    expect(site?.[1]).toBeDefined();
    expect(/^D2_VERSION="([^"]+)"$/mu.exec(template)?.[1]).toBe(site?.[1]);
    // SHA-256 は版ごとに変わる。CI と配布する雛形が、同じ版の同じ値を使うことを確かめる。
    const own = readFileSync(".devcontainer/install-d2.sh", "utf8");
    expect(/^d2_version=(.+)$/mu.exec(own)?.[1]).toBe(site?.[1]);
    const digests = (script: string) => script.match(/\b[0-9a-f]{64}\b/gu);
    expect(digests(template)).toHaveLength(2);
    expect(digests(template)).toEqual(digests(own));
  });

  it("pins docs-lint mermaid to the version mermaid-cli of docs-site resolves", () => {
    const pinned = readJson("packages/docs-lint/package.json").dependencies?.mermaid;
    // node_modules ではなく lock から読む（docs-site の依存を入れない CI の job でも確かめられるように）
    const lock = JSON.parse(
      readFileSync(path.resolve("packages/docs-site/package-lock.json"), "utf8"),
    ) as { packages: Record<string, { version?: string }> };
    const resolved = lock.packages["node_modules/mermaid"]?.version;

    expect(pinned).toBe(resolved);
  });
});
