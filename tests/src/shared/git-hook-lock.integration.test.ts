import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  configureIndexLockWait,
  gitOutput,
  gitResult,
  gitResultAsync,
} from "../../../src/shared/git.js";

// PJR-93PN: hook の出力に index.lock の失敗と同じ文が出ても、hook ごとやり直さない。
let repo: string;
let lockPath: string;
let hookRuns: string;

beforeEach(() => {
  repo = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-hook-lock-")));
  lockPath = join(repo, ".git", "index.lock");
  hookRuns = join(repo, ".git", "hook-runs");
  gitOutput(repo, ["init", "--initial-branch=main"]);
  writeFileSync(join(repo, "a.md"), "a\n");
  gitOutput(repo, ["add", "a.md"]);
  gitOutput(repo, ["commit", "-m", "initial"]);
  // 誤ってやり直すと待ちが起きるため、テストが長引かない上限にする。
  configureIndexLockWait(2000);
  vi.spyOn(process.stderr, "write").mockImplementation(() => true);
});

afterEach(() => {
  configureIndexLockWait();
  vi.restoreAllMocks();
  rmSync(repo, { recursive: true, force: true });
});

function installHook(name: string, line: string, exitCode: number): void {
  const hooks = join(repo, ".git", "hooks");
  mkdirSync(hooks, { recursive: true });
  const path = join(hooks, name);
  writeFileSync(
    path,
    `#!/bin/sh\necho run >> '${hookRuns}'\ncat >&2 <<'EOF'\n${line}\nEOF\nexit ${exitCode}\n`,
  );
  chmodSync(path, 0o755);
}

function hookRunCount(): number {
  return existsSync(hookRuns) ? readFileSync(hookRuns, "utf8").trim().split("\n").length : 0;
}

function branchWithChange(): void {
  gitOutput(repo, ["checkout", "-b", "topic"]);
  writeFileSync(join(repo, "b.md"), "b\n");
  gitOutput(repo, ["add", "b.md"]);
  gitOutput(repo, ["commit", "-m", "topic"]);
  gitOutput(repo, ["checkout", "main"]);
}

describe("a hook failure that mentions index.lock", () => {
  const outputs = (): Array<[string, string]> => [
    ["a quoted path in a test failure", `AssertionError: expected '${lockPath}' to be released`],
    ["the notice of another git process", "Another git process seems to be running"],
    ["the failure of a git the hook ran", `fatal: Unable to create '${lockPath}': File exists.`],
  ];

  it.each([0, 1, 2])("runs the commit hook once and keeps its failure (output %i)", (index) => {
    const [, line] = outputs()[index]!;
    installHook("pre-commit", line, 128);

    const result = gitResult(repo, ["commit", "--allow-empty", "-m", "blocked"]);

    expect(result.status).toBe(1);
    expect(hookRunCount()).toBe(1);
    expect(String(result.stderr)).toContain(line);
    expect(String(result.stderr)).not.toContain("index.lock was not released");
  });

  it("runs the merge hook once in the asynchronous integration merge", async () => {
    branchWithChange();
    const line = `fatal: Unable to create '${lockPath}': File exists.`;
    installHook("pre-merge-commit", line, 1);

    const result = await gitResultAsync(repo, ["merge", "--no-ff", "-m", "merge", "topic"]);

    expect(result.status).not.toBe(0);
    expect(hookRunCount()).toBe(1);
    // やり直すと「merge が進行中」の失敗に置き換わり、hook の理由が失われる。
    expect(result.stderr).toContain(line);
    expect(result.stderr).not.toContain("index.lock was not released");
  });

  it("does not report a held lock for the hook failure", () => {
    installHook("pre-commit", `fatal: Unable to create '${lockPath}': File exists.`, 1);

    expect(() => gitOutput(repo, ["commit", "--allow-empty", "-m", "blocked"])).toThrow(
      /^(?!.*index\.lock is still held)/s,
    );
  });
});

describe("a real index.lock contention", () => {
  // git が index.lock を取れない実際の失敗を起こし、上限まで待ってから失敗することを確かめる。
  it.each([
    ["commit", ["commit", "--allow-empty", "-m", "blocked"]],
    ["commit with paths", ["commit", "-m", "blocked", "--", "a.md"]],
    ["merge", ["merge", "--no-ff", "-m", "merge", "topic"]],
    ["fast-forward", ["merge", "--ff-only", "topic"]],
    ["checkout", ["checkout", "topic"]],
    ["reset", ["reset", "--hard", "topic"]],
  ])("still waits for the release: %s", (_name, args) => {
    branchWithChange();
    writeFileSync(join(repo, "a.md"), args.includes("--") ? "changed\n" : "a\n");
    writeFileSync(lockPath, "");

    const result = gitResult(repo, args);

    expect(result.status).not.toBe(0);
    expect(String(result.stderr)).toContain("index.lock was not released within 2s");
  });

  it("completes once the lock is released", async () => {
    writeFileSync(lockPath, "");
    const pending = gitResultAsync(repo, ["commit", "--allow-empty", "-m", "waited"]);
    setTimeout(() => rmSync(lockPath, { force: true }), 500);

    expect((await pending).status).toBe(0);
  });
});
