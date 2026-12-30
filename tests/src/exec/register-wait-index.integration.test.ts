import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { commitRegisterWaitState } from "../../../src/exec/run/register-state.js";
import type { PjrItem, RegisterPaths } from "../../../src/register/register.js";
import { gitEnvironment } from "../../../src/shared/git.js";
import { mergeRegisterBranch } from "../../../src/shared/register-merge.js";

// PJR-QKZT: 親の検証で止まった run の wait の commit は、実行記録を pathspec commit で入れる。
// pre-commit の整形（lefthook の stage_fixed と同じく、整形して `git add` する hook）は一時 index に
// だけ入るため、本来の index に整形前の evidence.json が残り、次の register branch-merge を止めた。

const PROJECT = "sample";
const BRANCH = "project/sample/sync/register";
const EVENTS_BRANCH = "project/sample/sync/exec-events";
const EVIDENCE =
  "docs/sample/execution/runs/register/PJR-AB12/20261205T000000Z-abcdef01/evidence.json";
const UNFORMATTED = `{\n  "selected_tests": [\n    "a",\n    "b"\n  ]\n}\n`;
const FORMATTED = `{"selected_tests":["a","b"]}\n`;

// stage された JSON を 1 行に整形し、`git add` で stage し直す（lefthook の format と stage_fixed）。
const PRE_COMMIT_HOOK = `#!/bin/sh
for f in $(git diff --cached --name-only --diff-filter=AM -- '*.json'); do
  node -e 'const fs=require("fs");const p=process.argv[1];fs.writeFileSync(p,JSON.stringify(JSON.parse(fs.readFileSync(p,"utf8")))+"\\n")' "$f" || exit 1
  git add -- "$f" || exit 1
done
`;

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(`${args.join(" ")}: ${result.stdout}\n${result.stderr}`);
  return result.stdout.trimEnd();
}

function write(path: string, value: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, value, "utf8");
}

function stagedBlob(repo: string, path: string): string {
  return git(repo, "show", `:${path}`);
}

describe("runner records committed after a parent validation failure", () => {
  const originalCwd = process.cwd();
  let parent = "";
  let repo = "";

  function fixture(registerSync: boolean): void {
    parent = mkdtempSync(join(tmpdir(), "specdojo-register-wait-index-"));
    repo = join(parent, "repo");
    const remote = join(parent, "remote.git");
    mkdirSync(repo);
    git(parent, "init", "--bare", remote);
    git(repo, "init", "-b", "project/sample/develop");
    write(
      join(repo, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: PROJECT,
        projects: {
          [PROJECT]: {
            base_path: "docs/sample",
            project_register_path: "controls/project-register",
            schedule_path: "schedule",
            execution_path: "execution",
            ...(registerSync ? { sync: { enabled: true } } : {}),
          },
        },
      }),
    );
    write(join(repo, ".gitignore"), "**/generated/\n**/exec/.locks/\n");
    write(join(repo, EVIDENCE), FORMATTED);
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: initial repository");
    git(repo, "remote", "add", "origin", remote);
    git(repo, "branch", BRANCH);
    git(repo, "branch", EVENTS_BRANCH);
    git(repo, "push", "origin", "project/sample/develop", BRANCH, EVENTS_BRANCH);
    const hook = join(repo, ".git/hooks/pre-commit");
    write(hook, PRE_COMMIT_HOOK);
    chmodSync(hook, 0o755);
    process.chdir(repo);
  }

  function registerPaths(): RegisterPaths {
    const register = join(repo, "docs/sample/controls/project-register");
    return {
      projectId: PROJECT,
      projectRegisterPath: register,
      executionPath: join(repo, "docs/sample/execution"),
      pjrIndexPath: join(register, "pjr-index.md"),
      generatedPath: join(register, "generated"),
      controlsGeneratedPath: join(repo, "docs/sample/controls/generated"),
      registerDateTimeZone: "UTC",
    };
  }

  afterEach(() => {
    process.chdir(originalCwd);
    if (parent) rmSync(parent, { recursive: true, force: true });
    parent = "";
    vi.restoreAllMocks();
  });

  it("reproduces the stale index: a pathspec commit keeps the pre-format content staged", () => {
    fixture(false);
    write(join(repo, EVIDENCE), UNFORMATTED);
    git(repo, "add", "--", EVIDENCE);

    git(repo, "commit", "-m", "exec(register PJR-AB12): wait", "--", EVIDENCE);

    expect(git(repo, "show", `HEAD:${EVIDENCE}`)).toBe(FORMATTED.trimEnd());
    expect(readFileSync(join(repo, EVIDENCE), "utf8")).toBe(FORMATTED);
    expect(stagedBlob(repo, EVIDENCE)).toBe(UNFORMATTED.trimEnd());
    expect(git(repo, "status", "--porcelain")).toBe(`MM ${EVIDENCE}`);
  });

  it("leaves the index equal to HEAD after the wait commit formats a run record", () => {
    fixture(false);
    write(join(repo, EVIDENCE), UNFORMATTED);
    const item = { id: "PJR-AB12", title: "sample" } as PjrItem;

    const committed = commitRegisterWaitState({
      repoRoot: repo,
      registerPaths: registerPaths(),
      item,
      ticketPath: null,
      bookkeepingPaths: [join(repo, EVIDENCE)],
      message: "exec(register PJR-AB12): wait",
    });

    expect(committed).toEqual([join(repo, EVIDENCE)]);
    expect(git(repo, "show", `HEAD:${EVIDENCE}`)).toBe(FORMATTED.trimEnd());
    expect(git(repo, "status", "--porcelain")).toBe("");
  });

  it.each([
    ["ignored", "*.log\nparent-validation-metrics.jsonl\n"],
    ["not ignored", ""],
  ])("records the stop without the untracked run logs (%s)", (_label, ignoreLines) => {
    fixture(false);
    write(join(repo, ".gitignore"), `**/generated/\n**/exec/.locks/\n${ignoreLines}`);
    if (ignoreLines) git(repo, "commit", "-am", "test: ignore run logs");
    // hook の整形後も最初の commit と違う内容にする。同じ内容に戻ると、commit に載るファイルが無い。
    write(join(repo, EVIDENCE), `{\n  "selected_tests": [\n    "c"\n  ]\n}\n`);
    const logs = ["integrate.log", "parent-validation-metrics.jsonl"].map(
      (name) => `${dirname(EVIDENCE)}/${name}`,
    );
    for (const log of logs) write(join(repo, log), "log\n");

    const committed = commitRegisterWaitState({
      repoRoot: repo,
      registerPaths: registerPaths(),
      item: { id: "PJR-AB12", title: "sample" } as PjrItem,
      ticketPath: null,
      bookkeepingPaths: [EVIDENCE, ...logs].map((path) => join(repo, path)),
      message: "exec(register PJR-AB12): wait",
    });

    expect(committed).toEqual([join(repo, EVIDENCE)]);
    expect(git(repo, "log", "-1", "--name-only", "--format=%s")).toBe(
      `exec(register PJR-AB12): wait\n\n${EVIDENCE}`,
    );
    expect(git(repo, "show", `HEAD:${EVIDENCE}`)).toBe(`{"selected_tests":["c"]}`);
    expect(git(repo, "diff", "--cached", "--name-only")).toBe("");
    for (const log of logs) expect(readFileSync(join(repo, log), "utf8")).toBe("log\n");
  });

  it("keeps committing a run log that Git already tracks", () => {
    fixture(false);
    const log = `${dirname(EVIDENCE)}/integrate.log`;
    write(join(repo, log), "before\n");
    git(repo, "add", "--", log);
    git(repo, "commit", "-m", "test: log tracked by an older version");
    write(join(repo, log), "after\n");

    commitRegisterWaitState({
      repoRoot: repo,
      registerPaths: registerPaths(),
      item: { id: "PJR-AB12", title: "sample" } as PjrItem,
      ticketPath: null,
      bookkeepingPaths: [join(repo, log)],
      message: "exec(register PJR-AB12): wait",
    });

    expect(git(repo, "show", `HEAD:${log}`)).toBe("after");
    expect(git(repo, "status", "--porcelain")).toBe("");
  });

  it("keeps a user's staged change untouched by the wait commit", () => {
    fixture(false);
    write(join(repo, "notes.txt"), "user work\n");
    git(repo, "add", "--", "notes.txt");
    write(join(repo, EVIDENCE), UNFORMATTED);
    const item = { id: "PJR-AB12", title: "sample" } as PjrItem;

    commitRegisterWaitState({
      repoRoot: repo,
      registerPaths: registerPaths(),
      item,
      ticketPath: null,
      bookkeepingPaths: [join(repo, EVIDENCE)],
      message: "exec(register PJR-AB12): wait",
    });

    expect(git(repo, "status", "--porcelain")).toBe("A  notes.txt");
  });

  it("register branch-merge unstages a stale run record that equals HEAD and proceeds", () => {
    fixture(true);
    write(join(repo, EVIDENCE), UNFORMATTED);
    git(repo, "add", "--", EVIDENCE);
    git(repo, "commit", "-m", "exec(register PJR-AB12): wait", "--", EVIDENCE);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

    const outcome = mergeRegisterBranch(PROJECT);

    const develop = "project/sample/develop";
    expect(outcome).toEqual({
      status: "checked",
      branches: [
        { status: "up-to-date", source: BRANCH, branch: develop },
        { status: "up-to-date", source: EVENTS_BRANCH, branch: develop },
        { status: "absent", source: "project/sample/sync/routine-reports", branch: develop },
      ],
    });
    expect(git(repo, "status", "--porcelain")).toBe("");
    expect(stderr).toHaveBeenCalledWith(expect.stringContaining(EVIDENCE));
  });

  it("register branch-merge stops on other staged changes, naming them and the restore command", () => {
    fixture(true);
    write(join(repo, EVIDENCE), UNFORMATTED);
    git(repo, "add", "--", EVIDENCE);
    git(repo, "commit", "-m", "exec(register PJR-AB12): wait", "--", EVIDENCE);
    write(join(repo, "notes.txt"), "user work\n");
    git(repo, "add", "--", "notes.txt");
    const before = git(repo, "status", "--porcelain");

    expect(() => mergeRegisterBranch(PROJECT)).toThrow(
      /requires no staged changes.*notes\.txt.*specdojo git -- restore --staged -- <path>.*evidence\.json/s,
    );
    expect(git(repo, "status", "--porcelain")).toBe(before);
  });
});
