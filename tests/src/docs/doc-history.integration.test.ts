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
  isRegisterBookkeepingCommit,
  isRegisterBookkeepingSubject,
} from "../../../src/docs/doc-history.js";

// PJR-797D 以降の記帳の題名。題名では見分けられず、本文の Register-Event の行で見分ける。
const NEW_BOOKKEEPING = "exec(register PJR-AAAA): 実行が停止: 文書を直す";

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

  it("reads refs with a repository value (PJR-PAA8)", () => {
    const body = "Refs: a1b2c3/prj-0001:PJR-TTVM\nRefs: a1b2c3/prj-0001:PJR-4RG8, PJR-TTVM\n";

    expect(extractRefs(body)).toEqual(["PJR-TTVM", "PJR-4RG8"]);
  });
});

describe("isRegisterBookkeepingSubject", () => {
  it("treats state transitions and register merges as bookkeeping but not task work", () => {
    expect(isRegisterBookkeepingSubject("exec(register PJR-AB12): start")).toBe(true);
    expect(isRegisterBookkeepingSubject("chore(register): merge project/x into y")).toBe(true);
    expect(isRegisterBookkeepingSubject("exec(register PJR-AB12): 文書を直す")).toBe(false);
  });

  // PJR-797D: 以降の題名は起きたことを先頭に置く形で、本文の Register-Event の行で見分ける。
  it("recognizes newer bookkeeping commits by the body marker and still reads old subjects", () => {
    const subject = "docs(register PJR-AB12): 確認待ち: 文書を直す";
    const marker = "Register-Event: review\nRefs: p:PJR-AB12";
    const oldSubject = "docs(register PJR-AB12): review 文書を直す";
    const work = "exec(register PJR-AB12): 文書を直す";
    expect(isRegisterBookkeepingSubject(subject)).toBe(false);
    expect(isRegisterBookkeepingCommit(subject, marker)).toBe(true);
    expect(isRegisterBookkeepingCommit(oldSubject, "")).toBe(true);
    expect(isRegisterBookkeepingCommit(work, "Refs: p:PJR-AB12")).toBe(false);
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
    write(repo, "docs/old.md", "# one\n\nline a\nline b\nline c\nline d\nline e\n\n");
    commitAll(repo, `${NEW_BOOKKEEPING}\n\nRegister-Event: wait\nRefs: prj-0001:PJR-AAAA`);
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
    expect(entries.map((entry) => entry.subject)).toContain(NEW_BOOKKEEPING);
    expect(formatDocHistory("x", "docs/new.md", entries)).toContain(
      "renamed: docs/old.md -> docs/new.md",
    );
  });
});
