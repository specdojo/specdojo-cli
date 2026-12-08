import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolveDocIdPath } from "../../../src/docs/repo-doc-ids.js";
import { inferChangeScope } from "../../../src/exec/run/change-scope.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";
import {
  repoResolverContextForProject,
  resolveCatalogFilePath,
  resolveRepoPathValue,
} from "../../../src/shared/repo-resolver.js";

// Real Git layout:
//   <base>/project        project repository (declares app1, app2 and a missing app3)
//   <base>/app1, app2     declared repositories with product docs
//   <base>/wt/PJR-MULTI/{project,app1}  multi-repository exec task worktrees
//   <base>/wt/PJR-SINGLE                single-repository exec task worktree of the project
let base: string;
let project: string;

function write(filePath: string, content: string): void {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, "utf8");
}

function git(cwd: string, ...args: string[]): void {
  execFileSync("git", args, { cwd, env: gitEnvironment(), stdio: "pipe" });
}

function doc(id: string): string {
  return `---\nspecdojo:\n  id: ${id}\n  type: spec\n  status: draft\n---\n\n# ${id}\n`;
}

function initRepo(root: string, files: Record<string, string>): void {
  mkdirSync(root, { recursive: true });
  git(root, "init", "--quiet", "--initial-branch=main");
  for (const [path, content] of Object.entries(files)) write(join(root, path), content);
  git(root, "add", "-A");
  git(root, "commit", "--quiet", "-m", "init");
}

beforeAll(() => {
  base = mkdtempSync(join(tmpdir(), "specdojo-repo-resolver-it-"));
  project = join(base, "project");
  initRepo(project, {
    ".specdojo/specdojo.config.json": JSON.stringify({
      version: 1,
      projects: {
        "prj-test": {
          repos: [
            { name: "app1", path: "../app1" },
            { name: "app2", path: "../app2" },
            { name: "app3", path: "../app3" },
          ],
        },
      },
    }),
    "docs/ja/projects/prj-test/overview.md": doc("prj-test:overview"),
  });
  initRepo(join(base, "app1"), {
    "docs/ja/product/cart.md": doc("bds-cart"),
    "docs/ja/product/user.md": doc("bds-user"),
    "src/main.ts": "export {};\n",
  });
  initRepo(join(base, "app2"), { "docs/ja/product/cart.md": doc("bds-cart") });

  const multi = join(base, "wt", "PJR-MULTI");
  git(project, "worktree", "add", "--quiet", "-b", "exec/PJR-MULTI", join(multi, "project"));
  git(
    join(base, "app1"),
    "worktree",
    "add",
    "--quiet",
    "-b",
    "exec/PJR-MULTI",
    join(multi, "app1"),
  );
  git(
    project,
    "worktree",
    "add",
    "--quiet",
    "-b",
    "exec/PJR-SINGLE",
    join(base, "wt", "PJR-SINGLE"),
  );
});

afterAll(() => {
  rmSync(base, { recursive: true, force: true });
});

describe("repository resolution across real Git repositories and worktrees", () => {
  it("resolves a declared repository to its main checkout from the project main checkout", () => {
    const context = repoResolverContextForProject(project, "prj-test");

    const actual = resolveRepoPathValue(context, "app1:src/main.ts", { access: "write" });

    expect(actual.root).toBe(join(base, "app1"));
    expect(actual.revision).toBe("working-tree");
    expect(actual.available).toBe(true);
  });

  it("resolves a declared repository to the sibling task worktree, not the main checkout", () => {
    const projectWorktree = join(base, "wt", "PJR-MULTI", "project");
    const taskFile = join(base, "wt", "PJR-MULTI", "app1", "src", "task-only.ts");
    write(taskFile, "export {};\n");
    const context = repoResolverContextForProject(projectWorktree, "prj-test");

    const actual = resolveRepoPathValue(context, "app1:src/task-only.ts", { access: "write" });

    expect(actual.revision).toBe("task-worktree");
    expect(actual.absolutePath).toBe(taskFile);
    expect(existsSync(join(base, "app1", "src", "task-only.ts"))).toBe(false);
  });

  it("reads the main checkout but refuses writes from a single-repository task worktree", () => {
    const context = repoResolverContextForProject(join(base, "wt", "PJR-SINGLE"), "prj-test");

    const read = resolveRepoPathValue(context, "app1:src/main.ts");

    expect(read.root).toBe(join(base, "app1"));
    expect(read.access).toBe("read");
    expect(() => resolveRepoPathValue(context, "app1:src/main.ts", { access: "write" })).toThrow(
      /resolves to its main checkout from this task worktree/,
    );
  });

  it("rejects undeclared repositories, escaping paths and repositories that are not cloned", () => {
    const context = repoResolverContextForProject(project, "prj-test");

    expect(() => resolveRepoPathValue(context, "app9:src/main.ts")).toThrow(
      /Undeclared repository "app9"/,
    );
    expect(() => resolveRepoPathValue(context, "app1:../project/docs")).toThrow(
      /escapes repository "app1"/,
    );
    expect(() => resolveCatalogFilePath(context, "app3:docs/a.md")).toThrow(
      /repository "app3" for "app3:docs\/a.md" is not available locally/,
    );
  });

  it("resolves doc ids across repositories and rejects an id found in two of them", () => {
    const context = repoResolverContextForProject(project, "prj-test");
    const projectEntries = { "prj-test:overview": "docs/ja/projects/prj-test/overview.md" };

    expect(resolveDocIdPath("prj-test:overview", projectEntries, context)).toBe(
      "docs/ja/projects/prj-test/overview.md",
    );
    expect(resolveDocIdPath("bds-user", projectEntries, context)).toBe(
      "app1:docs/ja/product/user.md",
    );
    expect(resolveDocIdPath("app2:bds-cart", projectEntries, context)).toBe(
      "app2:docs/ja/product/cart.md",
    );
    expect(() => resolveDocIdPath("bds-cart", projectEntries, context)).toThrow(
      /Ambiguous doc id "bds-cart"/,
    );
  });

  it("reserves the declared repository path for an exec doc id target", () => {
    const scope = (target: string) =>
      inferChangeScope({ projectId: "prj-test", repoRoot: project, targets: [target] });

    expect(scope("bds-user")).toEqual({ paths: ["app1:docs/ja/product/user.md"], unknown: false });
    expect(scope("bds-cart")).toEqual({ paths: [], unknown: true });
  });
});
