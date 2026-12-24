import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  leftoverStagedChanges,
  namesStagedBackup,
  suspendStagedChanges,
} from "../../../src/exec/merge-staged-changes.js";
import { execTranslator } from "../../../src/exec/messages/index.js";
import { gitOutput } from "../../../src/shared/git.js";
import { crashDuringIntegration } from "../../helpers/crashed-integration.js";

// PJR-SQKV: 統合の途中で落ちても、利用者が stage していた内容の控えを見つけられるようにする。
describe("backup of the staged changes during an integration", () => {
  let parent: string;
  let repo: string;
  let linked: string;
  const git = (cwd: string, ...args: string[]) => gitOutput(cwd, args).trim();
  const backups = () => {
    const root = join(repo, ".git", "specdojo", "merge-staged");
    if (!existsSync(root)) return [];
    return readdirSync(root).flatMap((checkout) =>
      readdirSync(join(root, checkout)).map((id) => join(root, checkout, id)),
    );
  };
  const stage = (cwd: string, content: string | Buffer) => {
    writeFileSync(join(cwd, "notes.txt"), content);
    git(cwd, "add", "notes.txt");
  };

  beforeEach(() => {
    parent = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-merge-staged-")));
    repo = join(parent, "it's a repo");
    linked = join(parent, "linked");
    mkdirSync(repo);
    git(repo, "init", "-q", "-b", "main");
    writeFileSync(join(repo, "notes.txt"), "base\n");
    git(repo, "add", ".");
    git(repo, "commit", "-q", "-m", "base");
    git(repo, "worktree", "add", "-q", "-b", "other", linked);
  });

  afterEach(() => {
    rmSync(parent, { recursive: true, force: true });
  });

  it("keeps the backup under the common Git directory and deletes it after restoring", () => {
    // Text that is not UTF-8 (Shift_JIS here) must survive as well.
    stage(repo, Buffer.from([0x93, 0xfa, 0x96, 0x7b, 0x0a]));
    const tree = git(repo, "write-tree");

    const restore = suspendStagedChanges(repo);

    expect(backups()).toHaveLength(1);
    expect(existsSync(join(backups()[0]!, "staged.patch"))).toBe(true);
    expect(git(repo, "diff", "--cached")).toBe("");
    restore();
    expect(git(repo, "write-tree")).toBe(tree);
    expect(backups()).toEqual([]);
  });

  it("creates nothing when nothing is staged", () => {
    writeFileSync(join(repo, "notes.txt"), "only in the working tree\n");

    suspendStagedChanges(repo)();

    expect(existsSync(join(repo, ".git", "specdojo"))).toBe(false);
    expect(leftoverStagedChanges(repo)).toBeUndefined();
  });

  it("tells where the backup of a crashed integration is and how to restore it", () => {
    stage(repo, "staged\n");
    crashDuringIntegration(repo);

    const guidance = leftoverStagedChanges(repo)!;

    const [directory] = backups();
    expect(guidance).toContain(join(directory!, "staged.patch"));
    expect(guidance).toContain("apply --cached --check");
    expect(guidance).toContain("rev-parse --verify --quiet MERGE_HEAD");
    expect(guidance).toContain("今は残っていません");
    expect(namesStagedBackup(guidance)).toBe(true);
    // It is only reported: the index stays as it is until the user restores it.
    expect(git(repo, "diff", "--cached")).toBe("");
    // A second crash is not needed to see it again, and only deleting the backup ends it.
    expect(leftoverStagedChanges(repo)).toBe(guidance);
    rmSync(directory!, { recursive: true });
    expect(leftoverStagedChanges(repo)).toBeUndefined();
  });

  it("explains how to finish a merge that the crash left open", () => {
    writeFileSync(join(linked, "other.txt"), "other\n");
    git(linked, "add", ".");
    git(linked, "commit", "-q", "-m", "other");
    stage(repo, "staged\n");
    crashDuringIntegration(repo, "other");

    const guidance = leftoverStagedChanges(repo)!;

    expect(guidance).toContain("今は残っています");
    expect(guidance).toContain("merge --continue");
  });

  it.each(["ja", "en"] as const)("shows no command that discards changes (%s)", (locale) => {
    const translate = execTranslator(locale);
    const text = [
      translate("stagedBackup.left", { patch: "p" }),
      translate("stagedBackup.restoreFailed", { patch: "p" }),
      translate("stagedBackup.steps", { git: "git", mergeState: "", patch: "p", directory: "d" }),
      translate("stagedBackup.mergeOpen", { git: "git" }),
    ].join("\n");
    expect(text).not.toMatch(/reset|--abort|checkout|restore --|clean|stash|--force|\brm\b/);
  });

  it("does not take the backup of a running integration for a crashed one", () => {
    stage(repo, "staged\n");
    const restore = suspendStagedChanges(repo);
    expect(leftoverStagedChanges(repo)).toBeUndefined();

    // The same backup seen from another machine or container: only the heartbeat can tell.
    const [directory] = backups();
    const ownerPath = join(directory!, "owner.json");
    const owner = JSON.parse(readFileSync(ownerPath, "utf8")) as Record<string, unknown>;
    const foreign = join(dirname(directory!), "foreign");
    mkdirSync(foreign);
    writeFileSync(join(foreign, "staged.patch"), "patch\n");
    writeFileSync(join(foreign, "owner.json"), JSON.stringify({ ...owner, label: "elsewhere" }));
    expect(leftoverStagedChanges(repo)).toBeUndefined();

    const longAgo = new Date(Date.now() - 10 * 60 * 1000);
    utimesSync(foreign, longAgo, longAgo);
    expect(leftoverStagedChanges(repo)).toContain(join(foreign, "staged.patch"));

    // Restoring one integration never touches the backup of another.
    restore();
    expect(backups()).toEqual([foreign]);
  });

  it("does not stop another worktree of the same repository", () => {
    stage(linked, "staged in the linked worktree\n");
    crashDuringIntegration(linked);

    expect(leftoverStagedChanges(repo)).toBeUndefined();
    stage(repo, "staged in the main worktree\n");
    suspendStagedChanges(repo)();
    expect(git(repo, "show", ":notes.txt")).toBe("staged in the main worktree");
    expect(leftoverStagedChanges(linked)).toContain(backups()[0]);
  });

  it("clears what a crash before the backup was complete left behind", () => {
    stage(repo, "staged\n");
    crashDuringIntegration(repo);
    const [directory] = backups();
    rmSync(join(directory!, "staged.patch"));

    expect(leftoverStagedChanges(repo)).toBeUndefined();
    expect(backups()).toEqual([]);
  });

  it("keeps the backup and the guidance when the staged changes cannot be put back", () => {
    stage(repo, "staged\n");
    const restore = suspendStagedChanges(repo);
    stage(repo, "changed by another Git client\n");

    expect(restore).toThrow(/staged\.patch[\s\S]*apply --cached --check/);
    expect(git(repo, "show", ":notes.txt")).toBe("changed by another Git client");
    expect(leftoverStagedChanges(repo)).toContain(backups()[0]);
  });
});
