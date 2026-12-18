import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { commitProductWorktree } from "../../../src/exec/repo-integration.js";
import {
  CommitTargetsMissingError,
  commitTargetsMissingFromCommit,
} from "../../../src/exec/worktree-ops.js";
import type { ProductWorktree } from "../../../src/exec/worktree.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";

// PJR-6HDC: commit の hook が executor の変更を戻し、commit に入らなかった（空になった）ときに
// 統合を success にしないことを確かめる。hook は正本から写しを作り直して stage し直す
// lefthook の orchestrator-sync（stage_fixed）を模す。

const roots: string[] = [];

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, env: gitEnvironment(), encoding: "utf8" });
}

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function setupProduct(): ProductWorktree {
  const root = mkdtempSync(join(tmpdir(), "specdojo-commit-missing-"));
  roots.push(root);
  git(root, "init", "-q", "-b", "main");
  write(join(root, "source", "skill.md"), "source\n");
  write(join(root, "templates", "skill.md"), "source\n");
  write(join(root, "src", "code.ts"), "export const a = 1;\n");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "init");
  return { name: "cli", repoRoot: root, path: root, branch: "main", created: false };
}

// 写しを正本から作り直して stage し直す pre-commit hook。利用者の設定の core.hooksPath に
// 左右されないよう、この fixture の hook の置き場を環境変数の設定で固定する。
function installRegenerateHook(root: string): void {
  const hooksDir = join(root, ".git", "hooks");
  const hook = join(hooksDir, "pre-commit");
  write(hook, "#!/bin/sh\ncp source/skill.md templates/skill.md\ngit add templates/skill.md\n");
  chmodSync(hook, 0o755);
  const index = Number(process.env.GIT_CONFIG_COUNT ?? "0");
  vi.stubEnv("GIT_CONFIG_COUNT", String(index + 1));
  vi.stubEnv(`GIT_CONFIG_KEY_${index}`, "core.hooksPath");
  vi.stubEnv(`GIT_CONFIG_VALUE_${index}`, hooksDir);
}

function silenceStdout(): void {
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
}

describe("commit-targets missing from the integration commit (PJR-6HDC)", () => {
  it("stops when the hook reverted every change and the commit is empty", () => {
    const product = setupProduct();
    installRegenerateHook(product.path);
    write(join(product.path, "templates", "skill.md"), "edited copy\n");
    silenceStdout();

    let thrown: unknown;
    try {
      commitProductWorktree(product, { message: "exec: edit copy" });
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(CommitTargetsMissingError);
    const error = thrown as CommitTargetsMissingError;
    expect(error.empty).toBe(true);
    expect(error.files).toEqual(["templates/skill.md"]);
    expect(error.message).toMatch(/^cli: /);
    expect(error.message).toContain("(the commit is empty)");
    expect(error.message).toContain("files=templates/skill.md");
    expect(error.message).toContain("likely reverted by a commit hook");
  });

  it("lists only the targets that are absent from the commit since the base", () => {
    const product = setupProduct();
    installRegenerateHook(product.path);
    const base = git(product.path, "rev-parse", "HEAD").trim();
    write(join(product.path, "templates", "skill.md"), "edited copy\n");
    write(join(product.path, "src", "code.ts"), "export const a = 2;\n");
    silenceStdout();

    expect(() => commitProductWorktree(product, { message: "exec: edit" })).toThrow(
      CommitTargetsMissingError,
    );
    expect(
      commitTargetsMissingFromCommit(product.path, base, ["templates/skill.md", "src/code.ts"]),
    ).toEqual(["templates/skill.md"]);
    expect(commitTargetsMissingFromCommit(product.path, base, [])).toEqual([]);
  });

  it("stops with the partial case and names only the reverted file", () => {
    const product = setupProduct();
    installRegenerateHook(product.path);
    write(join(product.path, "templates", "skill.md"), "edited copy\n");
    write(join(product.path, "src", "code.ts"), "export const a = 2;\n");
    silenceStdout();

    let thrown: unknown;
    try {
      commitProductWorktree(product, { message: "exec: edit" });
    } catch (error) {
      thrown = error;
    }
    const error = thrown as CommitTargetsMissingError;
    expect(error).toBeInstanceOf(CommitTargetsMissingError);
    expect(error.empty).toBe(false);
    expect(error.files).toEqual(["templates/skill.md"]);
    expect(error.message).not.toContain("(the commit is empty)");
  });

  it("succeeds when every commit target enters the commit", () => {
    const product = setupProduct();
    installRegenerateHook(product.path);
    write(join(product.path, "source", "skill.md"), "edited source\n");
    write(join(product.path, "templates", "skill.md"), "edited source\n");
    silenceStdout();

    const outcome = commitProductWorktree(product, { message: "exec: edit source" });
    expect(outcome.committed).toBe(true);
    expect(
      git(product.path, "show", "--name-only", "--format=", "HEAD").trim().split("\n"),
    ).toEqual(["source/skill.md", "templates/skill.md"]);
  });

  it("succeeds without a commit when the run correctly changed nothing", () => {
    const product = setupProduct();
    installRegenerateHook(product.path);
    const head = git(product.path, "rev-parse", "HEAD").trim();
    silenceStdout();

    const outcome = commitProductWorktree(product, { message: "exec: inspect only" });
    expect(outcome).toMatchObject({ committed: false, targets: [] });
    expect(git(product.path, "rev-parse", "HEAD").trim()).toBe(head);
  });
});
