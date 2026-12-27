import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RegisterLogResult } from "../../../src/register/log.js";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { gitEnvironment } from "../../../src/shared/git.js";

// PJR-TWKF: project に prj-0001（sync あり）と prj-0002、隣に cli を置き、今までの commit の形と、
// まとめた形を両方つくる。

const REGISTER = "docs/prj-0001/register";
const RUNS = "docs/prj-0001/execution/runs/register";
const SYNC_BRANCH = "project/prj-0001/sync/register";

let parent: string;
let project: string;
let cli: string;
const originalCwd = process.cwd();

function git(cwd: string, args: string[], date?: string): string {
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    env: {
      ...gitEnvironment(),
      ...(date ? { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : {}),
    },
  });
  if (result.status !== 0) throw new Error(`git ${args.join(" ")}: ${result.stderr}`);
  return result.stdout.trimEnd();
}

function write(repo: string, path: string, content: string): void {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), content);
}

function commit(
  repo: string,
  date: string,
  message: string,
  files: Record<string, string>,
): string {
  for (const [path, content] of Object.entries(files)) write(repo, path, content);
  git(repo, ["add", "."]);
  git(repo, ["commit", "-m", message], date);
  return git(repo, ["rev-parse", "HEAD"]);
}

type EventSpec = [action: string, from: string | null, to: string, ts: string];

let eventNumber = 0;

function ticketFiles(
  id: string,
  title: string,
  events: EventSpec[],
  extra: { conclusion?: string; renumberedFrom?: string } = {},
): Record<string, string> {
  const lower = id.toLowerCase();
  const status = events.at(-1)![2];
  const terminal = status === "done";
  const ticket = [
    "---",
    "specdojo:",
    `  id: prj-0001:${lower}-topic`,
    "  type: project",
    "  status: draft",
    "  item_type: todo",
    `  item_status: ${status}`,
    "  priority: medium",
    `  registered_at: "${events[0][3]}"`,
    ...(terminal ? [`  completed_at: "${events.at(-1)![3]}"`] : []),
    ...(extra.conclusion ? [`  conclusion: ${extra.conclusion}`] : []),
    "---",
    "",
    `# ${id} ${title}`,
    "",
    "## 1. 概要",
    "",
    "説明。",
    "",
  ].join("\n");
  let previous: string | undefined;
  const log = events.map(([action, from, to, ts]) => {
    eventNumber += 1;
    const eventId = `reg_${eventNumber.toString(16).padStart(32, "0")}`;
    const change =
      action === "renumber"
        ? { field: "id", from: extra.renumberedFrom ?? "", to: id }
        : from === to
          ? { field: "priority", from: "low", to: "medium" }
          : { field: "status", from: from ?? "", to };
    const event = {
      v: 1,
      id: eventId,
      ts,
      action,
      actor: "tester",
      from_status: from,
      to_status: to,
      reason: "test",
      changes: [change],
      ...(previous ? { previous_event_id: previous } : {}),
    };
    previous = eventId;
    return event;
  });
  return {
    [`${REGISTER}/${lower}-topic.md`]: ticket,
    // JSON は YAML としても読める。
    [`${REGISTER}/events/${lower}.yaml`]: `${JSON.stringify(log, null, 2)}\n`,
  };
}

async function runLog(
  args: string[],
): Promise<{ stdout: string; stderr: string; code: number | undefined }> {
  process.chdir(project);
  const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  process.exitCode = undefined;
  try {
    const program = new Command();
    program.exitOverride();
    registerRegisterCommands(program);
    await program.parseAsync(["register", "log", "--project", "prj-0001", ...args], {
      from: "user",
    });
    const text = (spy: typeof stdout): string =>
      spy.mock.calls.map(([chunk]) => String(chunk)).join("");
    return {
      stdout: text(stdout),
      stderr: text(stderr),
      code: process.exitCode as number | undefined,
    };
  } finally {
    process.exitCode = undefined;
    stdout.mockRestore();
    stderr.mockRestore();
  }
}

async function logJson(...args: string[]): Promise<RegisterLogResult> {
  const { stdout, stderr, code } = await runLog(["--since", "2026-01-01", "--json", ...args]);
  expect(code, stderr).toBeUndefined();
  return JSON.parse(stdout) as RegisterLogResult;
}

beforeEach(() => {
  parent = mkdtempSync(join(tmpdir(), "specdojo-register-log-"));
  project = join(parent, "project-repo");
  cli = join(parent, "cli-repo");
  for (const repo of [project, cli]) {
    mkdirSync(repo);
    git(repo, ["init", "-b", "develop"]);
    git(repo, ["config", "user.name", "SpecDojo Test"]);
    git(repo, ["config", "user.email", "test@specdojo.invalid"]);
  }
  const base = (id: string): Record<string, unknown> => ({
    base_path: `docs/${id}`,
    project_register_path: "register",
    execution_path: "execution",
    integration_branch: "develop",
    run: { register_date_timezone: "Asia/Tokyo" },
  });
  const config = {
    version: 1,
    current_project: "prj-0001",
    projects: {
      "prj-0001": {
        ...base("prj-0001"),
        sync: { enabled: true },
        repos: [{ name: "cli", path: "../cli-repo", integration_branch: "develop" }],
      },
      "prj-0002": base("prj-0002"),
    },
  };
  commit(project, "2025-12-01T00:00:00Z", "chore: init", {
    ".specdojo/specdojo.config.json": JSON.stringify(config),
  });
  commit(cli, "2025-12-01T00:00:00Z", "chore: init", { "README.md": "cli\n" });
});

afterEach(() => {
  process.chdir(originalCwd);
  rmSync(parent, { recursive: true, force: true });
});

describe("register log (PJR-TWKF)", () => {
  it("shows one line per item for the separate commit shape and drops bookkeeping", async () => {
    const open: EventSpec = ["add", null, "open", "2026-01-05T00:00:00Z"];
    const started: EventSpec = ["start", "open", "in-progress", "2026-01-05T01:00:00Z"];
    const reviewed: EventSpec = ["review", "in-progress", "review", "2026-01-05T02:00:00Z"];
    const closed: EventSpec = ["close", "review", "done", "2026-01-05T16:00:00Z"];
    commit(
      project,
      open[3],
      "docs(register PJR-AAAA): 起票する",
      ticketFiles("PJR-AAAA", "直す", [open]),
    );
    commit(
      project,
      started[3],
      "docs(register PJR-AAAA): start 直す",
      ticketFiles("PJR-AAAA", "直す", [open, started]),
    );

    git(project, ["checkout", "-q", "-b", "exec/a"]);
    const content = commit(project, "2026-01-05T02:00:00Z", "exec(register PJR-AAAA): 直す", {
      "docs/guide.md": "guide\n",
      [`${RUNS}/PJR-AAAA/run/result.md`]: "result\n",
    });
    git(project, ["checkout", "-q", "develop"]);
    commit(
      project,
      reviewed[3],
      "docs(register PJR-AAAA): review 直す",
      ticketFiles("PJR-AAAA", "直す", [open, started, reviewed]),
    );
    git(
      project,
      [
        "merge",
        "--no-ff",
        "exec/a",
        "-m",
        "exec(register PJR-AAAA): 直す\n\nRefs: prj-0001:PJR-AAAA",
      ],
      reviewed[3],
    );
    const product = commit(
      cli,
      "2026-01-05T02:00:00Z",
      "fix: 直す\n\nRefs: prj-0001:PJR-AAAA\n\nCo-Authored-By: x <x@example.invalid>",
      { "src/a.ts": "a\n" },
    );
    commit(
      project,
      closed[3],
      "docs(register PJR-AAAA): close する",
      ticketFiles("PJR-AAAA", "直す", [open, started, reviewed, closed], {
        conclusion: "直して確かめた",
      }),
    );

    const result = await logJson();

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      // 16:00Z は Asia/Tokyo の翌日。
      date: "2026-01-06",
      id: "PJR-AAAA",
      type: "todo",
      status: "done",
      title: "直す",
      conclusion: "直して確かめた",
    });
    expect(
      result.items[0].commits.map(({ repo, commit: hash }) => `${repo}:${hash}`).sort(),
    ).toEqual([`cli:${product}`, `project:${content}`].sort());
    expect(result.counts).toEqual({
      items: 1,
      unregistered: 0,
      excluded: { bookkeeping: 4, merges: 1, other_projects: 0 },
    });

    const text = (await runLog(["--since", "2026-01-01"])).stdout;
    expect(text).toMatch(/^2026-01-06 {2}PJR-AAAA {2}todo {2}done .*直す => 直して確かめた$/m);
  });

  it("reads the combined shapes: a merge that holds the change, and subjects without an ID", async () => {
    const open: EventSpec = ["add", null, "open", "2026-01-05T00:00:00Z"];
    const reviewed: EventSpec = ["review", "open", "review", "2026-01-06T00:00:00Z"];
    commit(project, open[3], "起票をまとめる", {
      ...ticketFiles("PJR-AAAA", "merge に入る", [open]),
      ...ticketFiles("PJR-BBBB", "1 件の commit に入る", [open]),
    });

    // 取り込む側には実行記録だけがあり、成果物は merge commit が持つ。
    git(project, ["checkout", "-q", "-b", "exec/a"]);
    commit(project, reviewed[3], "記録する", { [`${RUNS}/PJR-AAAA/run/plan.md`]: "plan\n" });
    git(project, ["checkout", "-q", "develop"]);
    git(project, ["merge", "--no-ff", "--no-commit", "exec/a"]);
    const merge = commit(
      project,
      reviewed[3],
      "docs: 実装し、確認待ちにする\n\nRefs: prj-0001:PJR-AAAA",
      {
        "docs/a.md": "a\n",
        ...ticketFiles("PJR-AAAA", "merge に入る", [open, reviewed]),
      },
    );
    // 題名にも本文にも ID が無く、個票と実行記録のパスだけで分かる。
    const single = commit(project, reviewed[3], "docs: 別の形で確認待ちにする", {
      "docs/b.md": "b\n",
      [`${RUNS}/PJR-BBBB/run/result.md`]: "result\n",
      ...ticketFiles("PJR-BBBB", "1 件の commit に入る", [open, reviewed]),
    });

    const result = await logJson();
    const commits = Object.fromEntries(
      result.items.map((item) => [item.id, item.commits.map((entry) => entry.commit)]),
    );

    expect(commits).toEqual({ "PJR-AAAA": [merge], "PJR-BBBB": [single] });
    expect(result.counts.excluded.merges).toBe(0);
    expect(result.unregistered).toEqual([]);
  });

  it("reads items from the sync branch before the integration branch takes them in", async () => {
    git(project, ["checkout", "-q", "-b", SYNC_BRANCH]);
    commit(
      project,
      "2026-01-05T00:00:00Z",
      "docs(register PJR-AAAA): 起票する",
      ticketFiles("PJR-AAAA", "sync にだけある", [["add", null, "open", "2026-01-05T00:00:00Z"]]),
    );
    git(project, ["checkout", "-q", "develop"]);

    const result = await logJson();

    expect(result.items.map((item) => [item.id, item.status, item.commits])).toEqual([
      ["PJR-AAAA", "open", []],
    ]);
  });

  it("lists commits without an item apart, and leaves out other projects", async () => {
    commit(
      project,
      "2026-01-05T00:00:00Z",
      "docs(register PJR-AAAA): 起票する",
      ticketFiles("PJR-AAAA", "項目", [["add", null, "open", "2026-01-05T00:00:00Z"]]),
    );
    const direct = commit(project, "2026-01-06T00:00:00Z", "docs: 直接直す", {
      "README.md": "r\n",
    });
    commit(project, "2026-01-06T00:00:00Z", "docs(register PJR-CCCC): start", {
      "docs/prj-0002/register/pjr-cccc-topic.md": "x\n",
    });
    const unknown = commit(cli, "2026-01-07T00:00:00Z", "fix: x\n\nRefs: prj-0001:PJR-ZZZZ", {
      "a.ts": "a\n",
    });
    commit(cli, "2026-01-07T00:00:00Z", "fix: y\n\nRefs: prj-0002:PJR-AAAA", { "b.ts": "b\n" });

    const result = await logJson();

    expect(result.unregistered.map(({ repo, commit: hash }) => [repo, hash])).toEqual([
      ["cli", unknown],
      ["project", direct],
    ]);
    expect(result.items[0].commits).toEqual([]);
    expect(result.counts.excluded).toEqual({ bookkeeping: 2, merges: 0, other_projects: 1 });

    const limited = await logJson("--limit", "1");
    expect(limited.unregistered).toHaveLength(1);
    expect(limited.counts.unregistered).toBe(2);
  });

  it("filters by period and current status, and drops items with field updates only", async () => {
    const files = {
      ...ticketFiles("PJR-AAAA", "古い", [["add", null, "open", "2025-12-10T00:00:00Z"]]),
      ...ticketFiles("PJR-BBBB", "欄だけ", [
        ["add", null, "open", "2025-12-10T00:00:00Z"],
        ["update", "open", "open", "2026-01-05T00:00:00Z"],
      ]),
      ...ticketFiles("PJR-CCCC", "完了", [
        ["add", null, "open", "2025-12-10T00:00:00Z"],
        ["close", "open", "done", "2026-01-06T00:00:00Z"],
      ]),
      ...ticketFiles("PJR-DDDD", "新しい", [["add", null, "open", "2026-01-08T00:00:00Z"]]),
    };
    // 期間より前の成果物の commit も、期間内に閉じた項目の行には出す。
    const earlier = commit(cli, "2025-12-20T00:00:00Z", "fix: 完了\n\nRefs: prj-0001:PJR-CCCC", {
      "c.ts": "c\n",
    });
    commit(project, "2026-01-08T00:00:00Z", "docs(register): まとめて記帳する", files);

    const all = await logJson();
    expect(all.items.map((item) => item.id)).toEqual(["PJR-DDDD", "PJR-CCCC"]);
    expect(all.items[1].commits.map((entry) => entry.commit)).toEqual([earlier]);
    expect((await logJson("--status", "done,review")).items.map((item) => item.id)).toEqual([
      "PJR-CCCC",
    ]);
    expect((await logJson("--until", "2026-01-06")).items.map((item) => item.id)).toEqual([
      "PJR-CCCC",
    ]);
  });

  it("follows a renumbered ID", async () => {
    const fix = commit(cli, "2026-01-05T00:00:00Z", "fix: x\n\nRefs: prj-0001:PJR-AAAA", {
      "a.ts": "a\n",
    });
    commit(
      project,
      "2026-01-06T00:00:00Z",
      "docs(register PJR-BBBB): renumber",
      ticketFiles(
        "PJR-BBBB",
        "移した",
        [
          ["add", null, "open", "2026-01-04T00:00:00Z"],
          ["renumber", "open", "open", "2026-01-06T00:00:00Z"],
        ],
        { renumberedFrom: "PJR-AAAA" },
      ),
    );

    const result = await logJson();

    expect(result.items.map((item) => [item.id, item.commits[0]?.commit])).toEqual([
      ["PJR-BBBB", fix],
    ]);
  });

  it("exits 2 with the rest of the result when a product repository is missing", async () => {
    commit(
      project,
      "2026-01-05T00:00:00Z",
      "docs(register PJR-AAAA): 起票する",
      ticketFiles("PJR-AAAA", "項目", [["add", null, "open", "2026-01-05T00:00:00Z"]]),
    );
    rmSync(cli, { recursive: true, force: true });

    const { stdout, stderr, code } = await runLog(["--since", "2026-01-01"]);

    expect(code).toBe(2);
    expect(stdout).toContain("PJR-AAAA");
    expect(stderr).toContain("repository cli is unreadable");
  });

  it.each([
    [["--since", "2026-13-01"], "Invalid --since"],
    [["--since", "2026-02-30"], "Not a calendar date"],
    [["--limit", "0"], "Invalid --limit"],
    [["--status", "closed"], "Invalid --status"],
    [["--since", "2026-02-02", "--until", "2026-02-01"], "is before --since"],
  ])("rejects %j", async (args, message) => {
    const { stderr, code } = await runLog(args);

    expect(code).toBe(1);
    expect(stderr).toContain(message);
  });

  it("changes nothing in the repositories", async () => {
    commit(
      project,
      "2026-01-05T00:00:00Z",
      "docs(register PJR-AAAA): 起票する",
      ticketFiles("PJR-AAAA", "項目", [["add", null, "open", "2026-01-05T00:00:00Z"]]),
    );
    const state = (): string[] =>
      [project, cli].map((repo) => git(repo, ["status", "--porcelain"]) + git(repo, ["show-ref"]));
    const before = state();

    await logJson();

    expect(state()).toEqual(before);
  });
});
