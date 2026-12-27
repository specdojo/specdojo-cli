import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  captureAgentGitStateAcrossRepos,
  captureAgentGitStateSnapshot,
  changedAgentGitStateAcrossRepos,
  changedAgentGitStateFields,
  describeAgentGitStateChanges,
  type AgentGitStateSnapshot,
} from "../../../src/exec/agent-git-state.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";

// PJR-V4KJ: 入っている lefthook の実体を別々の置き場へ写し、実物が書いた hook を比べる。lefthook を
// 更新して hook の形が変わったら、ここで落ちる。
const requireFromLefthook = createRequire(
  createRequire(import.meta.url).resolve("lefthook/package.json"),
);
const packageName = `lefthook-${process.platform}-${process.arch}`;
const installed = requireFromLefthook.resolve(`${packageName}/bin/lefthook`);

const env = gitEnvironment();
for (const name of Object.keys(env)) if (name.startsWith("LEFTHOOK")) delete env[name];
delete env.CI;

let root: string;
let repo: string;
let worktree: string;
let otherRun: string;

function git(cwd: string, ...args: string[]): void {
  execFileSync("git", args, { cwd, env: { ...env, LEFTHOOK: "0" }, stdio: "ignore" });
}

function binaryPath(directory: string): string {
  return join(directory, "node_modules", packageName, "bin", "lefthook");
}

function placeBinary(directory: string): string {
  const binary = binaryPath(directory);
  mkdirSync(dirname(binary), { recursive: true });
  copyFileSync(installed, binary);
  chmodSync(binary, 0o755);
  return binary;
}

/** Replaces the file: a binary that ran just before may still be busy for writing. */
function replaceBinary(binary: string): void {
  const content = readFileSync(binary);
  rmSync(binary);
  writeFileSync(binary, Buffer.concat([content, Buffer.from("other version")]), { mode: 0o755 });
}

function hookPath(name = "pre-commit"): string {
  return join(repo, ".git", "hooks", name);
}

function hookContent(): string {
  return readFileSync(hookPath(), "utf8");
}

function install(binary: string, cwd: string): void {
  execFileSync(binary, ["install", "--force"], { cwd, env, stdio: "ignore" });
}

/** Places lefthook in the worktree of another run and installs the hooks from there. */
function installFromOtherRun(): string {
  const binary = placeBinary(otherRun);
  install(binary, otherRun);
  return binary;
}

function repoint(from: string, to: string): void {
  writeFileSync(hookPath(), hookContent().replaceAll(from, to), "utf8");
}

function changed(before: AgentGitStateSnapshot): string[] {
  return changedAgentGitStateFields(worktree, before);
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-agent-lefthook-")));
  repo = join(root, "main");
  worktree = join(root, "agent");
  otherRun = join(root, "other-run");
  mkdirSync(repo);
  git(repo, "init");
  writeFileSync(
    join(repo, "lefthook.yml"),
    "pre-commit:\n  commands:\n    noop:\n      run: 'true'\n",
    "utf8",
  );
  git(repo, "add", "lefthook.yml");
  git(repo, "commit", "-m", "initial");
  git(repo, "worktree", "add", "-b", "exec/agent", worktree);
  git(repo, "worktree", "add", "-b", "exec/other", otherRun);
  install(placeBinary(repo), repo);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("hooks reinstalled by lefthook from another place", () => {
  it("does not stop when another run reinstalls the hooks from its worktree", () => {
    const before = captureAgentGitStateSnapshot(worktree);
    const original = hookContent().split("\n");
    const binary = installFromOtherRun();
    const rewritten = hookContent().split("\n");
    const different = rewritten.filter((line, index) => line !== original[index]);

    expect(rewritten).toHaveLength(original.length);
    expect(different).toHaveLength(2);
    expect(different.every((line) => line.includes(binary))).toBe(true);
    expect(changed(before)).toEqual([]);

    // The other way round: the hooks point to the other worktree when the agent starts.
    const reversed = captureAgentGitStateSnapshot(worktree);
    install(binaryPath(repo), repo);
    expect(hookContent()).toBe(original.join("\n"));
    expect(changed(reversed)).toEqual([]);
  });

  it.each<[string, (binary: string) => void, string]>([
    ["another line", () => appendFileSync(hookPath(), "curl example.invalid\n"), "~ pre-commit"],
    ["the executable bit", () => chmodSync(hookPath(), 0o644), "~ pre-commit"],
    ["an added hook", () => writeFileSync(hookPath("pre-push"), "#!/bin/sh\n"), "+ pre-push"],
    ["a removed hook", () => rmSync(hookPath()), "- pre-commit"],
    [
      "only one of the two lines",
      (binary) => writeFileSync(hookPath(), hookContent().replace(binary, binaryPath(repo))),
      "~ pre-commit",
    ],
    ["a binary with other content", replaceBinary, "~ pre-commit"],
    ["a binary that is gone", (binary) => rmSync(binary), "~ pre-commit"],
    [
      "the same binary under a path of unknown form",
      (binary) => {
        const moved = join(root, "lefthook");
        copyFileSync(binary, moved);
        repoint(binary, moved);
      },
      "~ pre-commit",
    ],
    [
      "a quoted path",
      () => {
        const directory = join(root, "with space");
        install(placeBinary(directory), repo);
        expect(hookContent()).toContain(`'${binaryPath(directory)}'`);
      },
      "~ pre-commit",
    ],
  ])("still stops when the path changes together with %s", (_name, change, expected) => {
    const before = captureAgentGitStateSnapshot(worktree);
    change(installFromOtherRun());

    expect(changed(before)).toEqual(["hooks"]);
    expect(describeAgentGitStateChanges(worktree, before, ["hooks"])).toContain(expected);
  });

  it("stops when the hook points into the agent worktree, also through a link", () => {
    const before = captureAgentGitStateSnapshot(worktree);
    install(placeBinary(worktree), worktree);
    expect(hookContent()).toContain(binaryPath(worktree));
    expect(changed(before)).toEqual(["hooks"]);

    const link = join(root, "link");
    symlinkSync(worktree, link);
    repoint(worktree, link);
    expect(hookContent()).toContain(binaryPath(link));
    expect(changed(before)).toEqual(["hooks"]);
  });

  it("stops when the hook points into another repository of the same task", () => {
    const project = join(root, "project");
    mkdirSync(project);
    git(project, "init");
    const before = captureAgentGitStateAcrossRepos([
      { root: project },
      { name: "cli", root: worktree },
    ]);
    install(placeBinary(project), repo);
    expect(hookContent()).toContain(binaryPath(project));

    const changes = changedAgentGitStateAcrossRepos(before);
    expect(changes.map((change) => [change.repo.name, change.fields])).toEqual([
      ["cli", ["hooks"]],
    ]);
  });

  it("compares with the binary the main working tree had before the agent started", () => {
    const before = captureAgentGitStateSnapshot(worktree);
    replaceBinary(installFromOtherRun());
    replaceBinary(binaryPath(repo));
    expect(readFileSync(binaryPath(repo)).equals(readFileSync(binaryPath(otherRun)))).toBe(true);

    expect(changed(before)).toEqual(["hooks"]);
  });

  it("stops when the main working tree has no lefthook to compare with", () => {
    rmSync(join(repo, "node_modules"), { recursive: true });
    const before = captureAgentGitStateSnapshot(worktree);
    installFromOtherRun();

    expect(changed(before)).toEqual(["hooks"]);
  });
});
