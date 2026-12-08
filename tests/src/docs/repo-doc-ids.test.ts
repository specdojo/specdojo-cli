import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { collectRepoDocIndexes, resolveDocIdPath } from "../../../src/docs/repo-doc-ids.js";
import type { RepoResolverContext } from "../../../src/shared/repo-resolver.js";

let parent: string;
let root: string;

function write(filePath: string, content: string): void {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, "utf8");
}

function doc(id: string): string {
  return `---\nspecdojo:\n  id: ${id}\n  type: spec\n  status: draft\n---\n\n# ${id}\n`;
}

beforeEach(() => {
  // <parent>/main is the project repository; app1 and app2 are declared repositories beside it.
  parent = mkdtempSync(join(tmpdir(), "specdojo-repo-doc-ids-"));
  root = join(parent, "main");
  mkdirSync(join(root, ".git"), { recursive: true });
  write(join(parent, "app1/docs/ja/product/cart.md"), doc("bds-cart"));
  write(join(parent, "app1/docs/ja/product/user.md"), doc("bds-user"));
  write(join(parent, "app2/docs/ja/product/cart.md"), doc("bds-cart"));
});

afterEach(() => {
  rmSync(parent, { recursive: true, force: true });
});

function context(repos: RepoResolverContext["repos"]): RepoResolverContext {
  return { rootDir: root, repos };
}

const twoRepos = [
  { name: "app1", path: "../app1" },
  { name: "app2", path: "../app2" },
];

describe("collectRepoDocIndexes", () => {
  it("collects the doc ids under docs/ of each available declared repository", () => {
    const indexes = collectRepoDocIndexes(
      context([...twoRepos, { name: "missing", path: "../missing" }]),
    );

    expect([...indexes.keys()]).toEqual(["app1", "app2"]);
    expect(indexes.get("app1")).toEqual({
      "bds-cart": "docs/ja/product/cart.md",
      "bds-user": "docs/ja/product/user.md",
    });
  });
});

describe("resolveDocIdPath", () => {
  it("keeps project ids on the project path so single-repository setups are unchanged", () => {
    const actual = resolveDocIdPath(
      "bds-cart",
      { "bds-cart": "docs/ja/product/cart.md" },
      context(twoRepos),
    );

    expect(actual).toBe("docs/ja/product/cart.md");
  });

  it("resolves an id found in one declared repository to <repo>:<path>", () => {
    expect(resolveDocIdPath("bds-user", {}, context(twoRepos))).toBe(
      "app1:docs/ja/product/user.md",
    );
  });

  it("resolves a repository-qualified id in that repository only", () => {
    expect(resolveDocIdPath("app2:bds-cart", {}, context(twoRepos))).toBe(
      "app2:docs/ja/product/cart.md",
    );
    expect(resolveDocIdPath("app2:bds-user", {}, context(twoRepos))).toBeUndefined();
  });

  it("rejects an unqualified id found in two declared repositories", () => {
    expect(() => resolveDocIdPath("bds-cart", {}, context(twoRepos))).toThrow(
      /Ambiguous doc id "bds-cart": found in repositories app1, app2/,
    );
  });

  it("rejects a repository-qualified id of a repository that is not available locally", () => {
    const repos = [...twoRepos, { name: "app3", path: "../app3" }];

    expect(() => resolveDocIdPath("app3:bds-cart", {}, context(repos))).toThrow(
      /repository "app3" for "app3:bds-cart" is not available locally/,
    );
  });

  it("returns undefined for an id no repository has", () => {
    expect(resolveDocIdPath("bds-none", {}, context(twoRepos))).toBeUndefined();
  });
});
