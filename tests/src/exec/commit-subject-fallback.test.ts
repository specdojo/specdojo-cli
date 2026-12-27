import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { commitProductWorktree } from "../../../src/exec/repo-integration.js";
import type { ProductWorktree } from "../../../src/exec/worktree.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";

// PJR-SQKP（PJR-Y2X5 の A-3）: executor の題名を commit-msg hook が拒んだときは、項目の題名で
// 1 度だけやり直す。ほかの理由の失敗と、項目の題名でも拒まれる場合は今までどおり止まる。

const REPORTED = "feat: Reported subject\n\nRefs: prj-0001:PJR-AAAA";
const TITLE = "feat: item title\n\nRefs: prj-0001:PJR-AAAA";
// 監査の再現: 題名の書き出しの大文字を拒む（commitlint の subject-case）。
const REJECT_UPPERCASE =
  "head -1 \"$1\" | grep -q ': [A-Z]' && { echo 'subject-case' >&2; exit 1; }";

let root: string;
let hooks: string;
let output: string[];

function git(...args: string[]): string {
  return execFileSync("git", args, { cwd: root, env: gitEnvironment(), encoding: "utf8" }).trim();
}

function installHook(name: string, script: string): void {
  const path = join(hooks, name);
  writeFileSync(path, `#!/bin/sh\necho ${name} >> .git/hook-calls\n${script}\nexit 0\n`, "utf8");
  chmodSync(path, 0o755);
}

function commit(fallback: string | undefined = TITLE): void {
  const product: ProductWorktree = {
    name: "app",
    repoRoot: root,
    path: root,
    branch: "main",
    created: false,
  };
  commitProductWorktree(product, {
    message: REPORTED,
    ...(fallback === undefined ? {} : { fallbackMessage: () => fallback }),
    failureLogPath: join(root, ".git", "integrate.log"),
  });
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-subject-fallback-"));
  hooks = join(root, ".git", "hooks");
  git("init", "-q", "-b", "main");
  mkdirSync(hooks, { recursive: true });
  const index = Number(process.env.GIT_CONFIG_COUNT ?? "0");
  vi.stubEnv("GIT_CONFIG_COUNT", String(index + 1));
  vi.stubEnv(`GIT_CONFIG_KEY_${index}`, "core.hooksPath");
  vi.stubEnv(`GIT_CONFIG_VALUE_${index}`, hooks);
  mkdirSync(join(root, "src"));
  writeFileSync(join(root, "src", "code.ts"), "export const a = 1;\n", "utf8");
  git("add", "-A");
  git("commit", "-q", "-m", "init");
  writeFileSync(join(root, "src", "code.ts"), "export const a = 2;\n", "utf8");
  output = [];
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    output.push(String(chunk));
    return true;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

describe("commit subject fallback (PJR-SQKP)", () => {
  it("retries once with the item title and records why", () => {
    installHook("commit-msg", REJECT_UPPERCASE);

    commit();

    expect(git("log", "-1", "--format=%B")).toBe(TITLE);
    expect(git("status", "--porcelain")).toBe("");
    const note = /commit subject fallback: the commit-msg hook rejected .*subject-case.*item title/;
    expect(output.join("")).toMatch(note);
    expect(readFileSync(join(root, ".git", "integrate.log"), "utf8")).toMatch(note);
  });

  it("uses the reported subject when the hook accepts it", () => {
    installHook("commit-msg", "");

    commit();

    expect(git("log", "-1", "--format=%s")).toBe("feat: Reported subject");
    expect(output.join("")).not.toContain("fallback");
  });

  it("stops when the hook rejects the item title as well", () => {
    installHook("commit-msg", "echo 'always rejected' >&2; exit 1");

    expect(() => commit()).toThrow(/app: commit failed: .*always rejected/s);

    expect(git("log", "-1", "--format=%s")).toBe("init");
    expect(git("diff", "--cached", "--name-only")).toBe("");
  });

  // Windows の既定（core.autocrlf=true）では、git が hook の出力の前に改行の警告を出す（PJR-1H73）。
  it("reports the hook's reason instead of the line ending warning", () => {
    git("config", "core.autocrlf", "true");
    git("config", "core.safecrlf", "warn");
    installHook("commit-msg", "echo 'always rejected' >&2; exit 1");

    expect(() => commit()).toThrow(/^app: commit failed: always rejected$/);

    expect(readFileSync(join(root, ".git", "integrate.log"), "utf8")).toContain(
      "LF will be replaced by CRLF",
    );
  });

  it("does not retry when another hook stopped the commit", () => {
    installHook("commit-msg", "");
    installHook("pre-commit", "echo 'lint failed' >&2; exit 1");

    expect(() => commit()).toThrow(/app: commit failed: .*lint failed/s);

    expect(git("log", "-1", "--format=%s")).toBe("init");
    const calls = readFileSync(join(root, ".git", "hook-calls"), "utf8")
      .trim()
      .split("\n");
    expect(calls.filter((name) => name === "pre-commit")).toHaveLength(1);
  });
});
