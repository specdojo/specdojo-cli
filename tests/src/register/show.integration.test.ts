import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerRegisterCommands } from "../../../src/register/register.js";
import type { RegisterShowResult } from "../../../src/register/show.js";
import { installAgentRoleGuard } from "../../../src/shared/agent-role.js";
import { gitEnvironment } from "../../../src/shared/git.js";

// PJR-453M: project に prj-0001、隣に cli を置き、個票の読む場所・章・commit の分け方を確かめる。

const REGISTER = "docs/prj-0001/register";
const SYNC_BRANCH = "project/prj-0001/sync/register";
const REFS = "Refs: prj-0001:PJR-AAAA";

let parent: string;
let project: string;
let cli: string;
const originalCwd = process.cwd();

let clock = Date.parse("2026-01-05T00:00:00Z");

/** commit の順が決まるよう、呼ぶたびに日時を 1 分進める。 */
function git(cwd: string, ...args: string[]): string {
  clock += 60_000;
  const date = new Date(clock).toISOString();
  const env = { ...gitEnvironment(), GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date };
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env });
  if (result.status !== 0) throw new Error(`git ${args.join(" ")}: ${result.stderr}`);
  return result.stdout.trimEnd();
}

function write(repo: string, files: Record<string, string>): void {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), content);
  }
}

function commit(repo: string, message: string, files: Record<string, string> = {}): string {
  write(repo, files);
  git(repo, "add", "-A");
  git(repo, "commit", "--allow-empty", "-m", message);
  return git(repo, "rev-parse", "HEAD");
}

type TicketOptions = {
  status?: string;
  overview?: string;
  renumberedFrom?: string;
  sections?: string[];
};

function ticket(id: string, title: string, options: TicketOptions = {}): Record<string, string> {
  const lower = id.toLowerCase();
  const status = options.status ?? "open";
  const sections = options.sections ?? [
    `## 1. 概要\n\n${options.overview ?? "説明。"}`,
    "## 2. 入力\n\n- 前提",
    "## 3. 完了条件\n\n- 直っている",
    "## 4. 作業内容\n\n```md\n## 章ではない\n```",
    "## 5. 対応結果\n\n### 5.1. 小節\n\n直した。",
  ];
  const events: Record<string, unknown>[] = [];
  const event = (action: string, from: string | null, to: string, change: object): void => {
    const number = events.length + 1;
    events.push({
      v: 1,
      id: `reg_${number.toString(16).padStart(32, "0")}`,
      ts: `2026-01-05T00:00:0${number}Z`,
      action,
      actor: "tester",
      from_status: from,
      to_status: to,
      reason: "test",
      changes: [change],
      ...(number > 1 ? { previous_event_id: events[number - 2].id } : {}),
    });
  };
  event("add", null, "open", { field: "status", from: "", to: "open" });
  if (options.renumberedFrom) {
    event("renumber", "open", "open", { field: "id", from: options.renumberedFrom, to: id });
  }
  if (status !== "open")
    event("start", "open", status, { field: "status", from: "open", to: status });
  return {
    [`${REGISTER}/${lower}-topic.md`]: [
      "---",
      "specdojo:",
      `  id: prj-0001:${lower}-topic`,
      "  type: project",
      "  status: draft",
      "  item_type: todo",
      `  item_status: ${status}`,
      "  priority: medium",
      "  owner: DEV",
      '  registered_at: "2026-01-05T00:00:00Z"',
      "  due_on: null",
      "---",
      "",
      `# ${id} ${title}`,
      "",
      sections.join("\n\n"),
      "",
    ].join("\n"),
    // JSON は YAML としても読める。
    [`${REGISTER}/events/${lower}.yaml`]: `${JSON.stringify(events, null, 2)}\n`,
  };
}

function writeConfig(options: { sync: boolean; repos?: object[] }): void {
  const config = {
    version: 1,
    current_project: "prj-0001",
    projects: {
      "prj-0001": {
        base_path: "docs/prj-0001",
        project_register_path: "register",
        execution_path: "execution",
        integration_branch: "develop",
        run: { register_date_timezone: "Asia/Tokyo" },
        ...(options.sync ? { sync: { enabled: true } } : {}),
        repos: options.repos ?? [
          { name: "cli", path: "../cli-repo", integration_branch: "develop" },
        ],
      },
    },
  };
  write(project, { ".specdojo/specdojo.config.json": JSON.stringify(config) });
}

type Run = { stdout: string; stderr: string; code: number | undefined };

async function runShow(...args: string[]): Promise<Run> {
  process.chdir(project);
  const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  process.exitCode = undefined;
  try {
    const program = new Command();
    program.exitOverride();
    installAgentRoleGuard(program);
    registerRegisterCommands(program);
    await program.parseAsync(["register", "show", "--project", "prj-0001", ...args], {
      from: "user",
    });
    const text = (spy: typeof stdout): string =>
      spy.mock.calls.map(([chunk]) => String(chunk)).join("");
    const code = process.exitCode as number | undefined;
    return { stdout: text(stdout), stderr: text(stderr), code };
  } finally {
    process.exitCode = undefined;
    stdout.mockRestore();
    stderr.mockRestore();
  }
}

async function showJson(...args: string[]): Promise<RegisterShowResult> {
  const { stdout, stderr, code } = await runShow("--id", "PJR-AAAA", "--json", ...args);
  expect(code, stderr).toBeUndefined();
  return JSON.parse(stdout) as RegisterShowResult;
}

function commitsOf(result: RegisterShowResult, repo: string) {
  return result.repositories.find((entry) => entry.repo === repo)!;
}

beforeEach(() => {
  parent = mkdtempSync(join(tmpdir(), "specdojo-register-show-"));
  project = join(parent, "project-repo");
  cli = join(parent, "cli-repo");
  for (const repo of [project, cli]) {
    mkdirSync(repo);
    git(repo, "init", "-b", "develop");
    git(repo, "config", "user.name", "SpecDojo Test");
    git(repo, "config", "user.email", "test@specdojo.invalid");
  }
  writeConfig({ sync: false });
  commit(project, "chore: init", ticket("PJR-AAAA", "直す"));
  commit(cli, "chore: init", { "README.md": "cli\n", "src/old.ts": "one\ntwo\nthree\nfour\n" });
});

afterEach(() => {
  process.chdir(originalCwd);
  vi.unstubAllEnvs();
  rmSync(parent, { recursive: true, force: true });
});

describe("register show: ticket (PJR-453M)", () => {
  it("reads the working tree, uncommitted edits included, when sync is disabled", async () => {
    write(project, ticket("PJR-AAAA", "直す", { status: "in-progress", overview: "未 commit。" }));

    const result = await showJson();

    expect(result).toMatchObject({
      project: "prj-0001",
      id: "PJR-AAAA",
      title: "直す",
      type: "todo",
      status: "in-progress",
      owner: "DEV",
      due: null,
      source: { kind: "working-tree", path: `${REGISTER}/pjr-aaaa-topic.md` },
    });
    expect(result.sections.map((section) => section.title)).toEqual([
      "概要",
      "入力",
      "完了条件",
      "作業内容",
      "対応結果",
    ]);
    expect(result.sections[0].body).toBe("未 commit。");
    expect(result.sections[3].body).toContain("## 章ではない");
    expect(result.sections[4].body).toBe("### 5.1. 小節\n\n直した。");
  });

  it("reads the register branch, not the working tree, when sync is enabled", async () => {
    git(project, "checkout", "-q", "-b", SYNC_BRANCH);
    const tip = commit(
      project,
      "docs(register PJR-AAAA): start",
      ticket("PJR-AAAA", "直す", { status: "in-progress", overview: "専用ブランチ。" }),
    );
    git(project, "checkout", "-q", "develop");
    writeConfig({ sync: true });

    const result = await showJson();

    expect(result.source).toEqual({
      kind: "branch",
      ref: `refs/heads/${SYNC_BRANCH}`,
      commit: tip,
      path: `${REGISTER}/pjr-aaaa-topic.md`,
    });
    expect([result.status, result.sections[0].body]).toEqual(["in-progress", "専用ブランチ。"]);
    const { stdout } = await runShow("--id", "PJR-AAAA");
    expect(stdout).toContain(`read from: refs/heads/${SYNC_BRANCH} (${tip.slice(0, 9)})`);
  });

  it("reads the remote-tracking branch when it is ahead, even without a new event", async () => {
    git(project, "branch", SYNC_BRANCH);
    git(project, "checkout", "-q", "--detach");
    const ahead = commit(
      project,
      "docs(register PJR-AAAA): 本文だけを直す",
      ticket("PJR-AAAA", "直す", { overview: "リモートの方が新しい。" }),
    );
    git(project, "update-ref", `refs/remotes/origin/${SYNC_BRANCH}`, ahead);
    git(project, "checkout", "-q", "develop");
    writeConfig({ sync: true });

    const result = await showJson("--section", "概要");

    expect(result.source).toMatchObject({ ref: `refs/remotes/origin/${SYNC_BRANCH}` });
    expect(result.sections[0].body).toBe("リモートの方が新しい。");
  });

  it("warns and reads the working tree when the register branch does not exist", async () => {
    writeConfig({ sync: true });

    const { stdout, stderr, code } = await runShow("--id", "PJR-AAAA");

    expect(code).toBeUndefined();
    expect(stdout).toContain("read from: working tree");
    expect(stderr).toContain("WARN: sync is enabled but the register branch does not exist");
  });

  it("selects sections by either language and lists them when one is missing", async () => {
    const titles = (result: RegisterShowResult): string[] =>
      result.sections.map((section) => section.title);

    expect(titles(await showJson("--section", "対応結果", "--section", "Done criteria"))).toEqual([
      "対応結果",
      "完了条件",
    ]);
    const missing = await runShow("--id", "PJR-AAAA", "--section", "承認");
    expect(missing.code).toBe(1);
    expect(missing.stdout).toBe("");
    expect(missing.stderr).toContain(
      'Section "承認" not found in the ticket. Sections: 概要, 入力',
    );
  });

  it("stops for an unknown ID with similar IDs and how to search", async () => {
    const { stdout, stderr, code } = await runShow("--id", "PJR-AAAB");

    expect(code).toBe(1);
    expect(stdout).toBe("");
    expect(stderr).toContain("Register item not found: PJR-AAAB in the working tree");
    expect(stderr).toContain("Similar IDs:\n  PJR-AAAA  open  直す");
    expect(stderr).toContain("specdojo register log --project prj-0001");

    const far = await runShow("--id", "PJR-ZZZZ");
    expect(far.code).toBe(1);
    expect(far.stderr).not.toContain("Similar IDs");
    expect(far.stderr).toContain("specdojo register log --project prj-0001");
    expect((await runShow("--id", "PJR-AA")).stderr).toMatch(/Invalid item ID.*\nSimilar IDs:/);
  });

  it("points at a ticket that is only in the working tree", async () => {
    git(project, "branch", SYNC_BRANCH);
    writeConfig({ sync: true });
    write(project, ticket("PJR-BBBB", "未記帳"));

    const { stderr, code } = await runShow("--id", "PJR-BBBB");

    expect(code).toBe(1);
    expect(stderr).toContain(
      `The working tree has ${REGISTER}/pjr-bbbb-topic.md, which is not on the branch yet`,
    );
  });
});

describe("register show: commits (PJR-453M)", () => {
  it("lists merged and unmerged commits with their files, and leaves out other items", async () => {
    git(cli, "checkout", "-q", "-b", "exec/a");
    const merged = commit(cli, `fix: 直す\n\n${REFS}\n\nCo-Authored-By: x <x@example.invalid>`, {
      "src/a.ts": "a\nb\n",
    });
    git(cli, "checkout", "-q", "develop");
    git(cli, "merge", "-q", "--no-ff", "exec/a", "-m", `Merge exec/a\n\n${REFS}`);
    git(cli, "checkout", "-q", "-b", "feature/b");
    renameSync(join(cli, "src/old.ts"), join(cli, "src/new.ts"));
    const unmerged = commit(cli, `feat: 移す\n\n${REFS}`, {
      "logo.bin": "\0\u0001",
      "日本語.md": "x\n",
    });
    git(cli, "update-ref", "refs/remotes/origin/feature/b", unmerged);
    commit(cli, "fix: 別の項目\n\nRefs: prj-0001:PJR-BBBB\n\nPJR-AAAA の続き", { "b.ts": "b\n" });
    commit(cli, "fix: 別の project\n\nRefs: prj-0002:PJR-AAAA", { "c.ts": "c\n" });
    git(cli, "checkout", "-q", "develop");

    const repository = commitsOf(await showJson(), "cli");

    expect(repository.excluded).toEqual({ bookkeeping: 0, merges: 1 });
    expect(repository.commits).toMatchObject([
      {
        commit: merged,
        subject: "fix: 直す",
        integrated: true,
        branches: [],
        files: [{ status: "A", path: "src/a.ts", additions: 2, deletions: 0 }],
      },
      {
        commit: unmerged,
        integrated: false,
        branches: ["feature/b", "origin/feature/b"],
        files: [
          { status: "A", path: "logo.bin", additions: null, deletions: null },
          { status: "R", path: "src/new.ts", previous_path: "src/old.ts", additions: 0 },
          { status: "A", path: "日本語.md", additions: 1, deletions: 0 },
        ],
      },
    ]);
    expect(repository.commits[0]).not.toHaveProperty("diff");

    const { stdout } = await runShow("--id", "PJR-AAAA");
    expect(stdout).toContain("cli (integration branch develop): 2 (left out: 1 merges)");
    expect(stdout).toContain("    in develop\n    A  src/a.ts  +2 -0");
    expect(stdout).toContain("    NOT in develop; on feature/b, origin/feature/b");
    expect(stdout).toContain("    R  src/old.ts => src/new.ts  +0 -0");
    expect(stdout).not.toContain("diff --git");
  });

  it("shows a merge that holds its own change", async () => {
    git(cli, "checkout", "-q", "-b", "exec/a");
    commit(cli, "fix: 片方", { "README.md": "exec\n", "src/a.ts": "a\n" });
    git(cli, "checkout", "-q", "develop");
    commit(cli, "fix: もう片方", { "README.md": "develop\n" });
    git(cli, "merge", "-q", "--no-ff", "--no-commit", "-X", "ours", "exec/a");
    const merge = commit(cli, `Merge exec/a\n\n${REFS}`, { "README.md": "both\n" });

    const repository = commitsOf(await showJson("--diff"), "cli");

    expect(repository.commits).toMatchObject([
      { commit: merge, files: [{ status: "M", path: "README.md", additions: 1, deletions: 1 }] },
    ]);
    expect(repository.commits[0].diff).toContain("++both");
  });

  it("prints the full diff only with --diff", async () => {
    commit(cli, `fix: 直す\n\n${REFS}`, { "src/a.ts": "added line\n" });

    expect(commitsOf(await showJson("--diff"), "cli").commits[0].diff).toContain("+added line");
    expect((await runShow("--id", "PJR-AAAA", "--diff")).stdout).toContain(
      "diff --git a/src/a.ts b/src/a.ts",
    );
    expect((await runShow("--id", "PJR-AAAA")).stdout).not.toContain("+added line");
  });

  it("leaves bookkeeping out of the project repository", async () => {
    commit(project, `docs(register PJR-AAAA): start\n\n${REFS}`, {
      ...ticket("PJR-AAAA", "直す", { status: "in-progress" }),
    });
    const content = commit(project, `exec(register PJR-AAAA): 直す\n\n${REFS}`, {
      "docs/guide.md": "guide\n",
      "docs/prj-0001/execution/runs/register/PJR-AAAA/run/result.md": "result body\n",
    });

    const repository = commitsOf(await showJson("--diff"), "project");

    expect(repository.excluded).toEqual({ bookkeeping: 1, merges: 0 });
    expect(repository.commits).toMatchObject([
      { commit: content, files: [{ path: "docs/guide.md" }], bookkeeping_files: 1 },
    ]);
    expect(repository.commits[0].diff).toContain("+guide");
    expect(repository.commits[0].diff).not.toContain("result body");
  });

  it("reads the three forms of Refs, but not the value of another repository", async () => {
    const own = "Refs: a1b2c3/prj-0001:PJR-AAAA";
    const commits = ["Refs: PJR-AAAA", REFS, own].map((refs, index) =>
      commit(cli, `fix: ${index}\n\n${refs}`, { [`${index}.ts`]: "x\n" }),
    );
    commit(cli, "fix: x\n\nRefs: zzzzzz/prj-0001:PJR-AAAA", { "z.ts": "z\n" });
    const shown = async (): Promise<string[]> =>
      commitsOf(await showJson(), "cli").commits.map((entry) => entry.commit);

    // 自分の値は、プロジェクトの記帳にあって初めて分かる。
    expect(await shown()).toEqual(commits.slice(0, 2));
    commit(project, `docs(register PJR-AAAA): start\n\nRegister-Event: start\n${own}`);
    expect(await shown()).toEqual(commits);
  });

  it("follows a renumbered ID unless another item uses it now", async () => {
    const old = commit(cli, "fix: x\n\nRefs: prj-0001:PJR-CCCC", { "c.ts": "c\n" });
    write(project, ticket("PJR-AAAA", "移した", { renumberedFrom: "PJR-CCCC" }));

    expect(commitsOf(await showJson(), "cli").commits.map((entry) => entry.commit)).toEqual([old]);

    write(project, ticket("PJR-CCCC", "先に使っていた項目"));
    expect(commitsOf(await showJson(), "cli").commits).toEqual([]);
  });

  it("does not guess whether a commit is merged when the integration branch is missing", async () => {
    writeConfig({
      sync: false,
      repos: [{ name: "cli", path: "../cli-repo", integration_branch: "release" }],
    });
    commit(cli, `fix: 直す\n\n${REFS}`, { "a.ts": "a\n" });

    expect(commitsOf(await showJson(), "cli")).toMatchObject({
      integration_branch: null,
      commits: [{ integrated: null, branches: ["develop"] }],
    });
    git(cli, "remote", "add", "origin", parent);
    git(cli, "update-ref", "refs/remotes/origin/release", "HEAD");
    expect(commitsOf(await showJson(), "cli")).toMatchObject({
      integration_branch: "origin/release",
      commits: [{ integrated: true }],
    });
  });

  it("exits 2 with the rest of the result when a product repository is missing", async () => {
    rmSync(cli, { recursive: true, force: true });

    const { stdout, stderr, code } = await runShow("--id", "PJR-AAAA");

    expect(code).toBe(2);
    expect(stdout).toContain("PJR-AAAA 直す");
    expect(stdout).toContain("cli: unreadable");
    expect(stderr).toContain("WARN: repository cli is unreadable");
  });

  it("runs in the agent environment and changes nothing", async () => {
    git(project, "branch", SYNC_BRANCH);
    writeConfig({ sync: true });
    commit(cli, `fix: 直す\n\n${REFS}`, { "a.ts": "a\n" });
    vi.stubEnv("SPECDOJO_AGENT_ROLE", "executor");
    const state = (): string[] =>
      [project, cli].map(
        (repo) => git(repo, "status", "--porcelain", "--ignored") + git(repo, "show-ref"),
      );
    const before = state();

    const result = await showJson("--diff");

    expect(commitsOf(result, "cli").commits).toHaveLength(1);
    expect(state()).toEqual(before);
  });
});
