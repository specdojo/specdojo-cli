import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  assertRepoWritable,
  repoResolverContextForProject,
  requireAvailable,
  resolveCatalogFilePath,
  resolveRepoCheckout,
  resolveRepoLocation,
  resolveRepoPathValue,
  type RepoResolverContext,
} from "../../../src/shared/repo-resolver.js";

let parent: string;
let root: string;

beforeEach(() => {
  // <parent>/main is the SpecDojo root; <parent>/app1 is a declared repository beside it.
  parent = mkdtempSync(join(tmpdir(), "specdojo-repo-resolver-"));
  root = join(parent, "main");
  mkdirSync(join(root, ".git"), { recursive: true });
  mkdirSync(join(parent, "app1", "src"), { recursive: true });
  mkdirSync(join(parent, "shared"), { recursive: true });
});

afterEach(() => {
  rmSync(parent, { recursive: true, force: true });
});

function context(overrides: Partial<RepoResolverContext> = {}): RepoResolverContext {
  return {
    rootDir: root,
    repos: [
      { name: "app1", path: "../app1" },
      { name: "app2", path: "../app2" },
    ],
    externalProjects: { shared: { path: "../shared", project_id: "prj-0009" } },
    ...overrides,
  };
}

/** Make `dir` look like a linked worktree of `root` checked out on `branch`. */
function linkWorktree(dir: string, name: string, branch: string): void {
  const gitdir = join(root, ".git", "worktrees", name);
  mkdirSync(gitdir, { recursive: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, ".git"), `gitdir: ${gitdir}\n`, "utf8");
  writeFileSync(join(gitdir, "HEAD"), `ref: refs/heads/${branch}\n`, "utf8");
}

describe("resolveRepoPathValue", () => {
  it("resolves a plain path to the project repository working tree in a single-repository setup", () => {
    const actual = resolveRepoPathValue(context({ repos: [] }), "docs/ja/index.md");

    expect(actual).toEqual({
      identity: { kind: "project" },
      revision: "working-tree",
      access: "read",
      root,
      path: "docs/ja/index.md",
      absolutePath: join(root, "docs/ja/index.md"),
      available: true,
    });
  });

  it("resolves a declared repository path to its checkout", () => {
    const actual = resolveRepoPathValue(context(), "app1:src/main.ts");

    expect(actual.identity).toEqual({ kind: "repo", name: "app1" });
    expect(actual.root).toBe(resolve(parent, "app1"));
    expect(actual.absolutePath).toBe(resolve(parent, "app1/src/main.ts"));
    expect(actual.available).toBe(true);
  });

  it("rejects an undeclared repository", () => {
    expect(() => resolveRepoPathValue(context(), "app9:src/main.ts")).toThrow(
      'Undeclared repository "app9"',
    );
  });

  it("rejects a path that escapes the repository", () => {
    expect(() => resolveRepoPathValue(context(), "app1:../main/secret")).toThrow(
      /escapes repository "app1"/,
    );
    expect(() => resolveRepoPathValue(context(), "../outside.md")).toThrow(
      /escapes the project repository/,
    );
  });

  it("rejects a path that leaves the repository through a symlink", () => {
    symlinkSync(join(parent, "shared"), join(parent, "app1", "link"));

    expect(() => resolveRepoPathValue(context(), "app1:link")).toThrow(/via a symlink/);
  });

  it("marks a missing repository unavailable and requireAvailable reports how to fix it", () => {
    const location = resolveRepoPathValue(context(), "app2:src/main.ts");

    expect(location.available).toBe(false);
    expect(() => requireAvailable(location, "app2:src/main.ts")).toThrow(
      `repository "app2" for "app2:src/main.ts" is not available locally (resolved to ${resolve(parent, "app2")})`,
    );
  });
});

describe("resolveRepoLocation access and revision", () => {
  it("refuses to write an external project and allows the main checkout of a declared repository", () => {
    expect(() =>
      assertRepoWritable(context(), { kind: "external", alias: "shared", projectId: "prj-0009" }),
    ).toThrow('external project "shared" is read-only');
    expect(
      resolveRepoLocation(context(), { kind: "repo", repo: "app1", path: "." }, "write").access,
    ).toBe("write");
  });

  it("locates an external project as a read-only working tree", () => {
    expect(
      resolveRepoCheckout(context(), { kind: "external", alias: "shared", projectId: "prj-0009" }),
    ).toEqual({ root: resolve(parent, "shared"), revision: "working-tree" });
  });

  it("reports the project checkout of a task worktree as task-worktree", () => {
    const linked = join(parent, "wt", "PJR-0001");
    linkWorktree(linked, "PJR-0001", "exec/PJR-0001");

    const actual = resolveRepoPathValue(context({ rootDir: linked }), "docs/a.md");

    expect(actual.revision).toBe("task-worktree");
    expect(actual.root).toBe(linked);
  });

  it("does not let a single-repository task worktree write the main checkout of a declared repository", () => {
    const linked = join(parent, "wt", "PJR-0002");
    linkWorktree(linked, "PJR-0002", "exec/PJR-0002");

    const read = resolveRepoPathValue(context({ rootDir: linked }), "app1:src/a.ts");
    expect(read.revision).toBe("working-tree");
    expect(read.access).toBe("read");
    expect(() =>
      resolveRepoPathValue(context({ rootDir: linked }), "app1:src/a.ts", { access: "write" }),
    ).toThrow(/resolves to its main checkout from this task worktree/);
  });

  it("resolves a declared repository to the sibling task worktree in a multi-repository task", () => {
    const projectWorktree = join(parent, "wt", "prj-0001-PJR-0003", "project");
    linkWorktree(projectWorktree, "project", "exec/prj-0001-PJR-0003");
    mkdirSync(join(parent, "wt", "prj-0001-PJR-0003", "app1"));

    const actual = resolveRepoPathValue(context({ rootDir: projectWorktree }), "app1:src/a.ts", {
      access: "write",
    });

    expect(actual.revision).toBe("task-worktree");
    expect(actual.access).toBe("write");
    expect(actual.root).toBe(join(parent, "wt", "prj-0001-PJR-0003", "app1"));
  });
});

describe("resolveCatalogFilePath", () => {
  it("resolves a project catalog path, with or without a leading slash, from the project root", () => {
    expect(resolveCatalogFilePath(context(), "/docs/a.md")).toBe(join(root, "docs/a.md"));
    expect(resolveCatalogFilePath(context(), "docs/a.md")).toBe(join(root, "docs/a.md"));
  });

  it("resolves a <repo>:<path> catalog path inside the declared repository", () => {
    expect(resolveCatalogFilePath(context(), "app1:src/a.ts")).toBe(
      resolve(parent, "app1/src/a.ts"),
    );
  });

  it("rejects a catalog path of a repository that is not available locally", () => {
    expect(() => resolveCatalogFilePath(context(), "app2:src/a.ts")).toThrow(
      /repository "app2" for "app2:src\/a.ts" is not available locally/,
    );
  });
});

describe("repoResolverContextForProject", () => {
  function writeConfig(projects: Record<string, unknown>): void {
    mkdirSync(join(root, ".specdojo"), { recursive: true });
    writeFileSync(
      join(root, ".specdojo", "specdojo.config.json"),
      JSON.stringify({ version: 1, projects }),
      "utf8",
    );
  }

  it("returns no repositories without a config so every value stays in the project", () => {
    expect(repoResolverContextForProject(root, "prj-0001").repos).toEqual([]);
  });

  it("returns the repositories the selected project declares", () => {
    writeConfig({
      "prj-0001": { repos: [{ name: "app1", path: "../app1" }] },
      "prj-0002": { repos: [{ name: "app2", path: "../app2" }] },
    });

    const actual = repoResolverContextForProject(root, "prj-0002");

    expect(actual.repos.map((repo) => repo.name)).toEqual(["app2"]);
  });

  it("rejects a repository name declared with different paths when no project is selected", () => {
    writeConfig({
      "prj-0001": { repos: [{ name: "app1", path: "../app1" }] },
      "prj-0002": { repos: [{ name: "app1", path: "../other" }] },
    });
    vi.stubEnv("SPECDOJO_PROJECT", "");

    try {
      expect(() => repoResolverContextForProject(root, undefined)).toThrow(
        /Repository "app1" is declared with different paths/,
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
