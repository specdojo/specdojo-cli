import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { commitProductWorktree } from "../../../src/exec/repo-integration.js";
import { commitRegisterItemChanges } from "../../../src/exec/run/register-core.js";
import { stabilizeCommitTargets } from "../../../src/exec/worktree-ops-commit.js";
import type { PjrItem } from "../../../src/register/item.js";
import { gitOutput, stageCommitTargets, unstageCommitTargets } from "../../../src/shared/git.js";

// PJR-JQYA: glob の文字や先頭の `:` を持つファイル名を commit しても、ほかのファイルを巻き込まない。
// `*` と `:` は Windows のファイル名に使えない。
describe.skipIf(process.platform === "win32")("commit targets with pathspec characters", () => {
  let repo: string;
  const git = (...args: string[]): string => gitOutput(repo, args).trimEnd();
  const write = (path: string, content: string): void => writeFileSync(join(repo, path), content);
  const committed = (): string[] =>
    git("-c", "core.quotePath=false", "show", "--format=", "--name-only", "HEAD")
      .split("\n")
      .sort();
  const changed = (): string[] => git("diff", "--name-only", "HEAD").split("\n").filter(Boolean);

  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), "specdojo-literal-"));
    git("init", "-q", "-b", "main");
    for (const path of ["[ab].md", "a.md", "*.txt", "note.txt", ":top.md"]) write(path, "base\n");
    git("add", "-A");
    git("commit", "-q", "-m", "base");
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(repo, { recursive: true, force: true });
  });

  it("stages and unstages only the named files", () => {
    write("[ab].md", "target\n");
    write("a.md", "user\n");
    write(":top.md", "target\n");

    stageCommitTargets(repo, ["[ab].md", ":top.md"]);
    expect(git("diff", "--cached", "--name-only").split("\n").sort()).toEqual([
      ":top.md",
      "[ab].md",
    ]);

    git("add", "a.md");
    unstageCommitTargets(repo, ["[ab].md", ":top.md"]);
    expect(git("diff", "--cached", "--name-only")).toBe("a.md");
  });

  it("keeps the user's own change out of the commit of an in-place register run", () => {
    write("a.md", "user\n");
    write("[ab].md", "target\n");

    commitRegisterItemChanges(repo, { id: "PJR-0001", title: "literal" } as PjrItem, ["a.md"]);

    expect(committed()).toEqual(["[ab].md"]);
    expect(changed()).toEqual(["a.md"]);
  });

  it("amends only the named files after a hook changed them", () => {
    write("*.txt", "target\n");
    write("note.txt", "user\n");
    const remaining = (): string[] => changed().filter((path) => path === "*.txt");

    stabilizeCommitTargets(repo, remaining);

    expect(changed()).toEqual(["note.txt"]);
  });

  it("commits a product file whose name starts with a colon", () => {
    write(":top.md", "target\n");

    const outcome = commitProductWorktree(
      { name: "cli", path: repo, repoRoot: repo, branch: "main", created: false },
      { message: "product" },
    );

    expect(outcome.committed).toBe(true);
    expect(committed()).toEqual([":top.md"]);
  });
});
