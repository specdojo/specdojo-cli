import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { gitEnvironment } from "../../../src/shared/git-environment.js";
import {
  collectDocHistory,
  extractRefs,
  formatDocHistory,
  isRegisterBookkeepingSubject,
} from "../../../src/docs/doc-history.js";

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, env: gitEnvironment(), encoding: "utf8" });
  if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
  return result.stdout.trim();
}

function write(repo: string, rel: string, content: string): void {
  const path = join(repo, rel);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function commitAll(repo: string, message: string): void {
  git(repo, "add", ".");
  git(repo, "commit", "-m", message);
}

describe("extractRefs", () => {
  it("picks item ids from Refs lines without duplicates", () => {
    const body = "details\n\nRefs: prj-0001:PJR-TTVM, PJR-4RG8\nRefs: prj-0001:PJR-TTVM\n";

    expect(extractRefs(body)).toEqual(["PJR-TTVM", "PJR-4RG8"]);
  });
});

describe("isRegisterBookkeepingSubject", () => {
  it("treats state transitions and register merges as bookkeeping but not task work", () => {
    expect(isRegisterBookkeepingSubject("exec(register PJR-AB12): start")).toBe(true);
    expect(isRegisterBookkeepingSubject("chore(register): merge project/x into y")).toBe(true);
    expect(isRegisterBookkeepingSubject("exec(register PJR-AB12): 文書を直す")).toBe(false);
  });
});

describe("collectDocHistory", () => {
  let repo: string;

  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), "specdojo-doc-history-"));
    git(repo, "init");
  });

  afterEach(() => {
    rmSync(repo, { recursive: true, force: true });
  });

  function buildHistory(): void {
    write(repo, "docs/old.md", "# one\n\nline a\nline b\nline c\nline d\n");
    commitAll(repo, "docs: add\n\nRefs: prj-0001:PJR-AAAA");
    write(repo, "docs/old.md", "# one\n\nline a\nline b\nline c\nline d\nline e\n");
    commitAll(repo, "exec(register PJR-AAAA): start");
    renameSync(join(repo, "docs/old.md"), join(repo, "docs/new.md"));
    commitAll(repo, "docs: rename");
    write(repo, "docs/new.md", "# one\n\nline a\nline b\nline c\nline d\nline e\nline f\n");
    commitAll(repo, "docs: edit\n\nRefs: prj-0001:PJR-BBBB");
  }

  it("follows renames, picks Refs and excludes register bookkeeping by default", () => {
    buildHistory();

    const entries = collectDocHistory(repo, "docs/new.md");

    expect(entries.map((entry) => entry.subject)).toEqual([
      "docs: edit",
      "docs: rename",
      "docs: add",
    ]);
    expect(entries[0]?.refs).toEqual(["PJR-BBBB"]);
    expect(entries[1]).toMatchObject({ path: "docs/new.md", renamedFrom: "docs/old.md" });
    expect(entries[2]).toMatchObject({ path: "docs/old.md", refs: ["PJR-AAAA"] });
  });

  it("includes register bookkeeping commits when requested", () => {
    buildHistory();

    const entries = collectDocHistory(repo, "docs/new.md", { includeRegister: true });

    expect(entries.map((entry) => entry.subject)).toContain("exec(register PJR-AAAA): start");
    expect(formatDocHistory("x", "docs/new.md", entries)).toContain(
      "renamed: docs/old.md -> docs/new.md",
    );
  });
});
