// Git が長い名前で返す場所と、短い名前（8.3 形式）で書かれた手元の場所を比べる所（PJR-3XEB）。
// `ALIAS~7` を `repository-long`、`BASE~7` を `worktrees-long` の短い名前として扱う。
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { discardStaleProductWorktrees } from "../../../src/exec/task-repos.js";
import { discardStaleExecWorktree } from "../../../src/exec/worktree-ops-lifecycle.js";
import { ensureExecWorktree, gitEnvironment } from "../../../src/exec/worktree.js";
import type * as ComparablePath from "../../../src/shared/comparable-path.js";
import { committedVersionOf } from "../../../src/test-docs/cbt/repository-state.js";

vi.mock("../../../src/shared/comparable-path.js", async (importOriginal) => {
  const { withWindowsShortNames } = await import("../../helpers/short-path-names.js");
  const actual = await importOriginal<typeof ComparablePath>();
  return withWindowsShortNames(actual, [
    ["ALIAS~7", "repository-long"],
    ["BASE~7", "worktrees-long"],
  ]);
});

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() }).trim();
}

let root: string;
let long: string;
let short: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-short-names-git-")));
  long = join(root, "repository-long");
  short = join(root, "ALIAS~7");
  mkdirSync(long);
  git(long, "init");
  writeFileSync(join(long, "document.md"), "# document\n", "utf8");
  git(long, "add", "document.md");
  git(long, "commit", "-m", "initial");
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

// 短い名前でも同じリポジトリを開けるようにする（Git は実体の場所を長い名前で返す）。
function openByShortName(): void {
  symlinkSync(long, short);
}

describe("short and long names of one repository", () => {
  it("finds the commit of a document opened by its short name", () => {
    // 文書の実体のパスが短い名前のまま残る形。ほかの OS では別の実体になるため、写しを置く。
    mkdirSync(short);
    cpSync(join(long, "document.md"), join(short, "document.md"));
    expect(committedVersionOf(join(short, "document.md"))).toBe(git(long, "rev-parse", "HEAD"));
  });

  it("refuses to discard the working tree it runs in as stale residue", () => {
    openByShortName();
    git(long, "checkout", "-b", "exec/t1");
    const context = {
      repoRoot: short,
      schedulePath: join(short, "schedule"),
      executionPath: join(short, "execution"),
    };
    expect(() => discardStaleExecWorktree({ context, worktreeTaskId: "t1" })).toThrow(
      "Refusing to discard the merge-target worktree as stale residue: exec/t1",
    );
    expect(git(long, "branch", "--show-current")).toBe("exec/t1");
  });

  it("refuses to discard the main checkout of a product repository", () => {
    openByShortName();
    git(long, "checkout", "-b", "exec/t1");
    const product = { name: "cli", repoRoot: short, install: false, build: false };
    expect(() => discardStaleProductWorktrees([product], "t1")).toThrow(
      "Refusing to discard the main checkout of cli as stale residue: exec/t1",
    );
    expect(git(long, "branch", "--show-current")).toBe("exec/t1");
  });

  it("reuses the worktree Git registered under the long name of the base", async () => {
    const base = join(root, "worktrees-long");
    mkdirSync(base);
    symlinkSync(base, join(root, "BASE~7"));
    const skip = (): void => undefined;
    const prepare = { installDependencies: skip, generateArtifacts: skip };
    const created = await ensureExecWorktree({
      repoRoot: long,
      worktreeBase: base,
      taskId: "t2",
      ...prepare,
    });
    expect(created.created).toBe(true);
    const reused = await ensureExecWorktree({
      repoRoot: long,
      worktreeBase: join(root, "BASE~7"),
      taskId: "t2",
      ...prepare,
    });
    expect(reused).toMatchObject({ created: false, branch: "exec/t2" });
  });
});
