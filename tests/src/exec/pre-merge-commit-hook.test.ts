import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runsPreMergeCommitHook } from "../../../src/exec/pre-merge-commit-hook.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";

// PJR-SQKP（PJR-N12P の F2）: 中身のある pre-merge-commit hook があるときだけ merge commit にする。
// lefthook・husky の入口だけがある場合は、何も流れないので 1 件の commit のままにする。

const LEFTHOOK_ENTRY = [
  "#!/bin/sh",
  "",
  'if [ "$LEFTHOOK" = "0" ]; then',
  "  exit 0",
  "fi",
  "",
  "call_lefthook()",
  "{",
  '  lefthook "$@"',
  "}",
  "",
  'call_lefthook run "pre-merge-commit" "$@"',
  "",
].join("\n");
const HUSKY_ENTRY = '#!/usr/bin/env sh\n. "$(dirname "$0")/h"\n';

let root: string;

function write(path: string, content: string, mode = 0o644): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
  chmodSync(path, mode);
}

function useHooksPath(value: string): void {
  const index = Number(process.env.GIT_CONFIG_COUNT ?? "0");
  vi.stubEnv("GIT_CONFIG_COUNT", String(index + 1));
  vi.stubEnv(`GIT_CONFIG_KEY_${index}`, "core.hooksPath");
  vi.stubEnv(`GIT_CONFIG_VALUE_${index}`, value);
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-pre-merge-hook-"));
  execFileSync("git", ["init", "-q"], { cwd: root, env: gitEnvironment() });
  vi.stubEnv("LEFTHOOK_CONFIG", "");
  useHooksPath(join(root, ".git", "hooks"));
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

describe("runsPreMergeCommitHook (PJR-SQKP)", () => {
  it("is false without a hook and true with an executable one", () => {
    expect(runsPreMergeCommitHook(root)).toBe(false);
    write(join(root, ".git", "hooks", "pre-merge-commit"), "#!/bin/sh\nexit 0\n", 0o755);
    expect(runsPreMergeCommitHook(root)).toBe(true);
  });

  it("follows core.hooksPath, relative to the repository", () => {
    useHooksPath(".githooks");
    write(join(root, ".git", "hooks", "pre-merge-commit"), "#!/bin/sh\n", 0o755);
    expect(runsPreMergeCommitHook(root)).toBe(false);
    write(join(root, ".githooks", "pre-merge-commit"), "#!/bin/sh\n", 0o755);
    expect(runsPreMergeCommitHook(root)).toBe(true);
  });

  it.each([
    ["no definition", "pre-commit:\n  commands:\n    a:\n      run: a\n", false],
    ["a definition", "pre-merge-commit:\n  commands:\n    a:\n      run: a\n", true],
    ["extends", "extends:\n  - shared.yml\npre-commit: {}\n", true],
    ["remotes", "remotes:\n  - git_url: x\n", true],
    ["a missing configuration", null, true],
  ])("reads the lefthook configuration behind its entry: %s", (_name, config, expected) => {
    write(join(root, ".git", "hooks", "pre-merge-commit"), LEFTHOOK_ENTRY, 0o755);
    if (config !== null) write(join(root, "lefthook.yml"), config);
    expect(runsPreMergeCommitHook(root)).toBe(expected);
  });

  it("reads the local lefthook configuration too", () => {
    write(join(root, ".git", "hooks", "pre-merge-commit"), LEFTHOOK_ENTRY, 0o755);
    write(join(root, "lefthook.yml"), "pre-commit: {}\n");
    expect(runsPreMergeCommitHook(root)).toBe(false);
    write(join(root, "lefthook-local.yml"), "pre-merge-commit: {}\n");
    expect(runsPreMergeCommitHook(root)).toBe(true);
  });

  it("looks for the user hook behind a husky entry", () => {
    useHooksPath(".husky/_");
    write(join(root, ".husky", "_", "pre-merge-commit"), HUSKY_ENTRY, 0o755);
    expect(runsPreMergeCommitHook(root)).toBe(false);
    write(join(root, ".husky", "pre-merge-commit"), "npm test\n");
    expect(runsPreMergeCommitHook(root)).toBe(true);
  });
});
