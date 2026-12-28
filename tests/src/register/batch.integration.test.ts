import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { gitEnvironment } from "../../../src/shared/git.js";

const PROJECT = "sample";
const DEVELOP = "project/sample/develop";
const REGISTER_BRANCH = "project/sample/sync/register";
const EVENTS_BRANCH = "project/sample/sync/exec-events";
const REGISTER = "docs/sample/controls/project-register";

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(`${args.join(" ")}: ${result.stdout}\n${result.stderr}`);
  return result.stdout.trimEnd();
}

function write(path: string, value: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, value);
}

async function register(...args: string[]): Promise<void> {
  const program = new Command().exitOverride();
  registerRegisterCommands(program);
  await program.parseAsync(["register", ...args], { from: "user" });
}

describe("register add / update --batch", () => {
  const originalCwd = process.cwd();
  const sourceRoot = resolve(originalCwd);
  let parent: string;
  let repo: string;
  let remote: string;

  function fixture(sync: boolean): void {
    parent = mkdtempSync(join(tmpdir(), "specdojo-register-batch-"));
    repo = join(parent, "repo");
    remote = join(parent, "remote.git");
    mkdirSync(repo);
    git(parent, "init", "--bare", remote);
    git(repo, "init", "-b", DEVELOP);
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
            ...(sync ? { sync: { enabled: true } } : {}),
          },
        },
      }),
    );
    cpSync(
      join(sourceRoot, "docs/ja/specdojo/templates"),
      join(repo, "docs/ja/specdojo/templates"),
      { recursive: true },
    );
    write(join(repo, ".gitignore"), "**/generated/\n**/exec/.locks/\nnode_modules/\n");
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: initial repository");
    git(repo, "remote", "add", "origin", remote);
    if (sync) {
      git(repo, "branch", REGISTER_BRANCH);
      git(repo, "branch", EVENTS_BRANCH);
      git(repo, "push", "origin", DEVELOP, REGISTER_BRANCH, EVENTS_BRANCH);
    }
    process.chdir(repo);
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    vi.spyOn(process.stderr, "write").mockReturnValue(true);
  }

  afterEach(() => {
    process.chdir(originalCwd);
    if (parent) rmSync(parent, { recursive: true, force: true });
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  function batchFile(name: string, yaml: string): string {
    const path = join(parent, name);
    write(path, yaml);
    return path;
  }

  function tickets(): string[] {
    const dir = join(repo, REGISTER);
    return existsSync(dir)
      ? readdirSync(dir)
          .filter((file) => /^pjr-.*\.md$/.test(file) && file !== "pjr-index.md")
          .sort()
      : [];
  }

  const ADD_BATCH = `items:
  - id: PJR-AB12
    type: todo
    title: first item
    topic: first-item
    priority: high
    owner: DEV
    due: 2026-12-10
    input:
      - first premise
    sections:
      完了条件: |
        - first is done
  - id: PJR-CD34
    type: todo
    title: second item
    topic: second-item
`;

  it("adds several items in one commit whose subject and body list every ID", async () => {
    fixture(false);
    const file = batchFile("add.yaml", ADD_BATCH);
    const before = Number(git(repo, "rev-list", "--count", "HEAD"));

    await register(
      "add",
      "--project",
      PROJECT,
      "--batch",
      file,
      "--commit",
      "-m",
      "docs(register): add {id}",
      "-m",
      "Refs: {id}",
    );

    expect(process.exitCode).toBeUndefined();
    expect(Number(git(repo, "rev-list", "--count", "HEAD"))).toBe(before + 1);
    const message = git(repo, "log", "-1", "--format=%B");
    expect(message).toContain("docs(register): add PJR-AB12, PJR-CD34");
    expect(message).toContain("Refs: PJR-AB12, PJR-CD34");
    expect(tickets()).toHaveLength(2);
    const first = readFileSync(join(repo, REGISTER, "pjr-ab12-first-item.md"), "utf8");
    expect(first).toContain("first is done");
    expect(first).toContain("first premise");
    expect(first).toContain("priority: high");
  });

  it("writes nothing when one item fails validation, with and without --commit", async () => {
    fixture(false);
    const file = batchFile(
      "bad.yaml",
      `items:
  - id: PJR-AB12
    type: todo
    title: valid item
  - id: PJR-CD34
    type: todo
    title: invalid item
    priority: urgent
`,
    );
    const before = git(repo, "rev-parse", "HEAD");

    await register("add", "--project", PROJECT, "--batch", file, "--commit");
    expect(process.exitCode).toBe(1);
    process.exitCode = undefined;
    await register("add", "--project", PROJECT, "--batch", file);
    expect(process.exitCode).toBe(1);

    expect(git(repo, "rev-parse", "HEAD")).toBe(before);
    expect(tickets()).toEqual([]);
    expect(git(repo, "status", "--porcelain")).toBe("");
  });

  it("writes none of the items when a later item fails a check that needs the register", async () => {
    fixture(false);
    const file = batchFile(
      "dep.yaml",
      `items:
  - id: PJR-AB12
    type: todo
    title: valid item
  - id: PJR-CD34
    type: todo
    title: unknown dependency
    depends_on:
      - PJR-ZZ99
`,
    );

    await register("add", "--project", PROJECT, "--batch", file);

    expect(process.exitCode).toBe(1);
    expect(tickets()).toEqual([]);
  });

  it("rejects an item that refers to another item of the same batch", async () => {
    fixture(false);
    const file = batchFile(
      "ref.yaml",
      `items:
  - id: PJR-AB12
    type: todo
    title: first item
  - id: PJR-CD34
    type: todo
    title: second item
    depends_on:
      - PJR-AB12
`,
    );

    await register("add", "--project", PROJECT, "--batch", file, "--commit");

    expect(process.exitCode).toBe(1);
    expect(tickets()).toEqual([]);
  });

  it("does not write files with --dry-run", async () => {
    fixture(false);
    const file = batchFile("add.yaml", ADD_BATCH);

    await register("add", "--project", PROJECT, "--batch", file, "--dry-run");

    expect(process.exitCode).toBeUndefined();
    expect(tickets()).toEqual([]);
  });

  it("rejects a single-item option combined with --batch", async () => {
    fixture(false);
    const file = batchFile("add.yaml", ADD_BATCH);

    await register("add", "--project", PROJECT, "--batch", file, "--title", "extra");

    expect(process.exitCode).toBe(1);
    expect(tickets()).toEqual([]);
  });

  it("updates several items in one commit with per-item section replacement", async () => {
    fixture(false);
    await register(
      "add",
      "--project",
      PROJECT,
      "--batch",
      batchFile("add.yaml", ADD_BATCH),
      "--commit",
    );
    const before = Number(git(repo, "rev-list", "--count", "HEAD"));
    const file = batchFile(
      "update.yaml",
      `items:
  - id: PJR-AB12
    priority: low
    sections:
      完了条件: |
        - replaced first
  - id: PJR-CD34
    owner: QA
    sections:
      完了条件: |
        - replaced second
`,
    );

    await register("update", "--project", PROJECT, "--batch", file, "--commit");

    expect(process.exitCode).toBeUndefined();
    expect(Number(git(repo, "rev-list", "--count", "HEAD"))).toBe(before + 1);
    expect(git(repo, "log", "-1", "--format=%s")).toBe(
      "docs(register): 完了条件・優先度・担当を更新: PJR-AB12, PJR-CD34",
    );
    const first = readFileSync(join(repo, REGISTER, "pjr-ab12-first-item.md"), "utf8");
    const second = readFileSync(join(repo, REGISTER, "pjr-cd34-second-item.md"), "utf8");
    expect(first).toContain("replaced first");
    expect(first).toContain("priority: low");
    expect(second).toContain("replaced second");
    expect(second).toContain("owner: QA");
  });

  it("rejects an update batch that lists the same item twice", async () => {
    fixture(false);
    const file = batchFile(
      "dup.yaml",
      `items:
  - id: PJR-AB12
    priority: low
  - id: PJR-AB12
    owner: QA
`,
    );

    await register("update", "--project", PROJECT, "--batch", file);

    expect(process.exitCode).toBe(1);
  });

  async function addWorkTicket(): Promise<void> {
    await register(
      "add",
      "--id",
      "PJR-AB12",
      "--type",
      "todo",
      "--title",
      "batch target",
      "--topic",
      "batch-target",
      "--section",
      "作業内容",
      "--section-file",
      batchFile(
        "work.md",
        [
          "| No | 作業 | 担当 | 状態 | メモ |",
          "| --- | --- | --- | --- | --- |",
          "| 1 | 実装 | DEV | open | keep this note |",
          "| 2 | 文書 | DEV | open | - |",
        ].join("\n"),
      ),
      "--commit",
    );
    expect(process.exitCode).toBeUndefined();
  }

  it.each([false, true])(
    "複数章と作業行の混在 update を 1 件の commit にまとめる (sync=%s)",
    async (sync) => {
      fixture(sync);
      await addWorkTicket();
      const ref = sync ? REGISTER_BRANCH : "HEAD";
      const before = Number(git(repo, "rev-list", "--count", ref));
      await register(
        "update",
        "--id",
        "PJR-AB12",
        "--section",
        "完了条件",
        "--section-file",
        batchFile("criteria.md", "checked\n"),
        "--section",
        "対応結果",
        "--append",
        "batch result",
        "--work-row",
        "1,2",
        "--work-status",
        "done",
        "--commit",
      );
      expect(process.exitCode).toBeUndefined();
      expect(Number(git(repo, "rev-list", "--count", ref))).toBe(before + 1);
      const content = git(repo, "show", `${ref}:${REGISTER}/pjr-ab12-batch-target.md`);
      expect(content).toContain("checked");
      expect(content).toContain("batch result");
      expect(content).toContain("keep this note");
      expect(content).not.toMatch(/\| open +\|/);
      if (sync) expect(git(remote, "rev-parse", ref)).toBe(git(repo, "rev-parse", ref));
    },
  );

  it("1 項目の YAML でも章と追記と異なる列値の複数行を 1 commit で更新する", async () => {
    fixture(false);
    await addWorkTicket();
    const before = Number(git(repo, "rev-list", "--count", "HEAD"));
    await register(
      "update",
      "--batch",
      batchFile(
        "edit.yaml",
        `items:
  - id: PJR-AB12
    sections:
      完了条件: checked
    appends:
      対応結果: batch result
    work_rows:
      - no: 1
        status: done
        memo: implemented
      - "no": 2
        status: done
        memo: documented
`,
      ),
      "--commit",
    );
    expect(
      process.exitCode,
      vi
        .mocked(process.stderr.write)
        .mock.calls.map((call) => String(call[0]))
        .join(""),
    ).toBeUndefined();
    expect(Number(git(repo, "rev-list", "--count", "HEAD"))).toBe(before + 1);
    const content = readFileSync(join(repo, REGISTER, "pjr-ab12-batch-target.md"), "utf8");
    expect(content).toContain("implemented");
    expect(content).toContain("documented");
    expect(content).toContain("batch result");
  });

  it("行番号のキーが引用符ありとなしの両方で書かれた行は、何も書かずに拒否する", async () => {
    fixture(false);
    await addWorkTicket();
    const before = git(repo, "rev-parse", "HEAD");
    const file = batchFile(
      "both.yaml",
      `items:
  - id: PJR-AB12
    work_rows:
      - no: 1
        "no": 2
        status: done
`,
    );
    await register("update", "--batch", file, "--commit");
    expect(process.exitCode).toBe(1);
    expect(git(repo, "rev-parse", "HEAD")).toBe(before);
    expect(git(repo, "status", "--porcelain")).toBe("");
  });

  it.each([false, true])("close --complete-work を 1 commit にまとめる (sync=%s)", async (sync) => {
    fixture(sync);
    await addWorkTicket();
    const ref = sync ? REGISTER_BRANCH : "HEAD";
    const before = Number(git(repo, "rev-list", "--count", ref));
    await register("close", "--id", "PJR-AB12", "--complete-work", "--commit");
    expect(process.exitCode).toBeUndefined();
    expect(Number(git(repo, "rev-list", "--count", ref))).toBe(before + 1);
    const content = git(repo, "show", `${ref}:${REGISTER}/pjr-ab12-batch-target.md`);
    expect(content).toContain("item_status: done");
    expect(content).toContain("keep this note");
    expect(content).not.toMatch(/\| open +\|/);
  });

  it.each(["missing-section", "missing-row"])(
    "混在 update の一部が不在なら commit と全ファイルを変えない: %s",
    async (failure) => {
      fixture(false);
      await addWorkTicket();
      const before = git(repo, "rev-parse", "HEAD");
      await register(
        "update",
        "--id",
        "PJR-AB12",
        "--section",
        "完了条件",
        "--section-file",
        batchFile("criteria.md", "changed\n"),
        "--section",
        failure === "missing-section" ? "不在" : "対応結果",
        "--append",
        "x",
        "--work-row",
        failure === "missing-row" ? "1,9" : "1,2",
        "--work-status",
        "done",
        "--commit",
      );
      expect(process.exitCode).toBe(1);
      expect(git(repo, "rev-parse", "HEAD")).toBe(before);
      expect(git(repo, "status", "--porcelain")).toBe("");
    },
  );

  it("records a batch as one commit on the register branch of a sync project", async () => {
    fixture(true);
    const file = batchFile("add.yaml", ADD_BATCH);
    const before = Number(git(remote, "rev-list", "--count", REGISTER_BRANCH));

    await register("add", "--project", PROJECT, "--batch", file, "--commit");

    expect(process.exitCode).toBeUndefined();
    expect(Number(git(remote, "rev-list", "--count", REGISTER_BRANCH))).toBe(before + 1);
    const tree = git(remote, "ls-tree", "-r", "--name-only", REGISTER_BRANCH, REGISTER);
    expect(tree).toContain("pjr-ab12-first-item.md");
    expect(tree).toContain("pjr-cd34-second-item.md");
    expect(git(remote, "log", "-1", "--format=%s", REGISTER_BRANCH)).toContain(
      "PJR-AB12, PJR-CD34",
    );
  });
});
