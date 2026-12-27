import { spawnSync } from "node:child_process";
import {
  chmodSync,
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
import { join, resolve } from "node:path";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi, type MockInstance } from "vitest";
import {
  registerCoordinatorCommands,
  runCoordinatorCollect,
} from "../../../src/commands/coordinator.js";
import type {
  CoordinatorCollectResult,
  CoordinatorItemRow,
} from "../../../src/coordinator/collect.js";
import {
  computePlanDigest,
  extractPlanSection,
  parsePlanTable,
} from "../../../src/coordinator/plan.js";
import {
  readRegisterEventsFromContent,
  registerEventFilePath,
  type RegisterEventV1,
} from "../../../src/register/events.js";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { gitEnvironment } from "../../../src/shared/git.js";
import { middayTimeZone } from "../../helpers/midday-time-zone.js";

// PJR-4H83: 一時の 2 つの Git リポジトリで、承認つきの autopilot の付与を確かめる。
// - hub: 統括 prj-0000（統合ブランチ project/prj-0000/develop を linked worktree hub-coord に置く）と
//   prj-0001（main）。prj-0000 から prj-0001 への付与は、同じリポジトリの別の project への委譲になる。
// - other: 同じ ID の prj-0001。hub からは external_projects の別名 other、other からは hub を統括として
//   指す（coordinated_by: hub）。付与は other の CLI（src/specdojo.ts を tsx で起動）に委ねる。

const CLI_ROOT = process.cwd();
const COORDINATOR = "coordinator-orchestrator";
// 計画は題の日付の終わりまで有効で、1 日の上限も同じ日で数える。暦日の境目をまたいで落ちない
// タイムゾーンで「今日」を決める（PJR-CQJM）。
const MIDDAY = middayTimeZone();

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(`${result.stdout}\n${result.stderr}`);
  return result.stdout.trimEnd();
}

function project(projectId: string): Record<string, unknown> {
  return {
    base_path: `docs/${projectId}`,
    integration_branch: "main",
    project_register_path: "project-register",
    execution_path: "execution",
    run: { register_date_timezone: MIDDAY.timeZone },
  };
}

function writeJson(path: string, value: unknown): void {
  mkdirSync(resolve(path, ".."), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

type Fixture = { parent: string; hub: string; coord: string; other: string };

function createFixture(): Fixture {
  const parent = mkdtempSync(join(tmpdir(), "specdojo-coordinator-grant-"));
  const hub = join(parent, "hub");
  const coord = join(parent, "hub-coord");
  const other = join(parent, "other");
  writeJson(join(hub, ".specdojo/specdojo.config.json"), {
    version: 1,
    current_project: "prj-0001",
    projects: {
      "prj-0000": {
        ...project("prj-0000"),
        integration_branch: "project/prj-0000/develop",
        members_path: "pm-members.yaml",
        coordinator: { manages: ["prj-0001", "other"] },
      },
      "prj-0001": { ...project("prj-0001"), coordinated_by: { project: "prj-0000" } },
    },
    external_projects: { other: { path: "../other", project_id: "prj-0001" } },
  });
  writeJson(join(other, ".specdojo/specdojo.config.json"), {
    version: 1,
    current_project: "prj-0001",
    projects: { "prj-0001": { ...project("prj-0001"), coordinated_by: { project: "hub" } } },
    external_projects: { hub: { path: "../hub", project_id: "prj-0000" } },
  });
  mkdirSync(join(hub, "docs/prj-0000"), { recursive: true });
  writeFileSync(
    join(hub, "docs/prj-0000/pm-members.yaml"),
    [
      "id: prj-0000:pm-members",
      "type: project",
      "status: ready",
      "title: Test members",
      "rulebook: specdojo:pm-members-rulebook",
      "version: 1",
      "project_id: prj-0000",
      "members:",
      "  - nickname: po",
      "    display_name: Project Owner",
      "    roles: [PO]",
      "    type: human",
      "",
    ].join("\n"),
  );
  for (const repo of [hub, other]) {
    cpSync(join(CLI_ROOT, "docs/ja/specdojo/templates"), join(repo, "docs/ja/specdojo/templates"), {
      recursive: true,
    });
    writeFileSync(
      join(repo, ".gitignore"),
      "**/generated/\n**/execution/exec/.locks/\nnode_modules/\n",
    );
    git(repo, "init", "-b", "main");
    git(repo, "config", "user.name", "SpecDojo Test");
    git(repo, "config", "user.email", "test@specdojo.invalid");
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: initial repository");
  }
  git(hub, "worktree", "add", coord, "-b", "project/prj-0000/develop");
  // other の CLI。相手の CLI として、この cli の src を tsx で起動する。
  const bin = join(other, "node_modules/.bin/specdojo");
  mkdirSync(resolve(bin, ".."), { recursive: true });
  writeFileSync(
    bin,
    `#!/bin/sh\nexec "${process.execPath}" --import "${join(CLI_ROOT, "node_modules/tsx/dist/loader.mjs")}" "${join(CLI_ROOT, "src/specdojo.ts")}" "$@"\n`,
  );
  chmodSync(bin, 0o755);
  return { parent, hub, coord, other };
}

type Run = { code: number; out: string; err: string };

let stdout: MockInstance<typeof process.stdout.write>;
let stderr: MockInstance<typeof process.stderr.write>;

async function run(cwd: string, group: "register" | "coordinator", args: string[]): Promise<Run> {
  process.chdir(cwd);
  stdout.mockClear();
  stderr.mockClear();
  process.exitCode = undefined;
  const program = new Command().exitOverride();
  if (group === "register") registerRegisterCommands(program);
  else registerCoordinatorCommands(program);
  await program.parseAsync([group, ...args], { from: "user" });
  const code = typeof process.exitCode === "number" ? process.exitCode : 0;
  process.exitCode = undefined;
  return {
    code,
    out: stdout.mock.calls.map(([chunk]) => String(chunk)).join(""),
    err: stderr.mock.calls.map(([chunk]) => String(chunk)).join(""),
  };
}

async function ok(cwd: string, group: "register" | "coordinator", args: string[]): Promise<Run> {
  const result = await run(cwd, group, args);
  expect(result.code, `${group} ${args.join(" ")}\n${result.err}`).toBe(0);
  return result;
}

function today(offsetDays = 0): string {
  return MIDDAY.today(offsetDays);
}

function events(repo: string, projectId: string, id: string): RegisterEventV1[] {
  const path = registerEventFilePath(join(repo, "docs", projectId, "project-register"), id);
  return readRegisterEventsFromContent(readFileSync(path, "utf8"), path);
}

function planTickets(coord: string): Set<string> {
  const dir = join(coord, "docs/prj-0000/project-register");
  return new Set(
    existsSync(dir) ? readdirSync(dir).filter((name) => /^pjr-.*\.md$/.test(name)) : [],
  );
}

describe("coordinator grant across two repositories (PJR-4H83)", () => {
  const originalCwd = process.cwd();
  let fixture: Fixture | undefined;

  afterEach(() => {
    vi.useRealTimers();
    process.chdir(originalCwd);
    if (fixture) {
      spawnSync("git", ["-C", fixture.hub, "worktree", "remove", "--force", fixture.coord], {
        env: gitEnvironment(),
      });
      rmSync(fixture.parent, { recursive: true, force: true });
    }
    fixture = undefined;
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  async function setup(
    hubItems: string[] = ["PJR-AAA1", "PJR-BBB1", "PJR-CCC1"],
  ): Promise<Fixture> {
    fixture = createFixture();
    stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const { hub, coord, other } = fixture;
    await ok(coord, "register", [
      "add",
      "--project",
      "prj-0000",
      "--type",
      "epic",
      "--track",
      "coordinator",
      "--title",
      "統括",
      "--topic",
      "coordinator-epic",
      "--id",
      "PJR-E000",
      "--commit",
    ]);
    for (const [repo, id] of [
      ...hubItems.map((id) => [hub, id] as const),
      [other, "PJR-AAA1"] as const,
    ]) {
      await ok(repo, "register", [
        "add",
        "--project",
        "prj-0001",
        "--type",
        "todo",
        "--title",
        `${repo === hub ? "hub" : "other"} の ${id}`,
        "--topic",
        `item-${id.toLowerCase()}`,
        "--id",
        id,
        "--commit",
      ]);
    }
    return fixture;
  }

  /** 計画を起票する（承認はしない）。起票した decision の ID を返す。 */
  async function draft(refs: string[], date = today()): Promise<string> {
    const { coord } = fixture!;
    const before = planTickets(coord);
    const input = join(fixture!.parent, `plan-${date}-${refs.length}.yaml`);
    writeFileSync(
      input,
      `items:\n${refs.map((ref) => `  - ref: ${ref}\n    reason: 先に進める\n`).join("")}`,
    );
    await ok(coord, "coordinator", [
      "plan",
      "draft",
      "--project",
      "prj-0000",
      "--date",
      date,
      "--input",
      input,
      "--commit",
    ]);
    const added = [...planTickets(coord)].filter((name) => !before.has(name));
    expect(added).toHaveLength(1);
    return `PJR-${added[0].slice(4, 8).toUpperCase()}`;
  }

  async function approve(id: string): Promise<void> {
    await ok(fixture!.coord, "coordinator", [
      "plan",
      "approve",
      "--project",
      "prj-0000",
      "--id",
      id,
      "--by",
      "po",
      "--reason",
      "確認した",
      "--commit",
    ]);
  }

  function grant(plan: string, extra: string[] = []): Promise<Run> {
    return run(fixture!.coord, "coordinator", [
      "grant",
      "--project",
      "prj-0000",
      "--plan",
      plan,
      ...extra,
    ]);
  }

  /** 相手の側の `register update`（統括の付与と同じ引数）を、項目のあるリポジトリで直接呼ぶ。 */
  function update(repo: string, id: string, approvalRef?: string): Promise<Run> {
    return run(repo, "register", [
      "update",
      "--project",
      "prj-0001",
      "--id",
      id,
      "--autopilot",
      "approved",
      ...(approvalRef ? ["--approval-ref", approvalRef] : []),
      "--by",
      COORDINATOR,
      "--reason",
      "test",
      "--commit",
    ]);
  }

  function collectRows(): Map<string, CoordinatorItemRow> {
    process.chdir(fixture!.coord);
    stdout.mockClear();
    runCoordinatorCollect({ project: "prj-0000", format: "json" });
    const result = JSON.parse(
      stdout.mock.calls.map(([chunk]) => String(chunk)).join(""),
    ) as CoordinatorCollectResult;
    return new Map(
      result.rows
        .filter((row): row is CoordinatorItemRow => row.status !== "unreadable")
        .map((row) => [row.ref, row]),
    );
  }

  it("grants each planned item in its own repository and records the approval ref", async () => {
    const { hub, other } = await setup();
    const plan = await draft(["prj-0001:PJR-AAA1", "other:PJR-AAA1"]);
    await approve(plan);

    const dry = await grant(plan, ["--dry-run"]);
    expect(dry.code, dry.err).toBe(0);
    expect(dry.out).toContain("granted 2, skipped 0, refused 0");
    expect(events(hub, "prj-0001", "PJR-AAA1").at(-1)?.action).toBe("add");

    const first = await grant(plan);
    expect(first.code, first.err).toBe(0);
    expect(first.out).toMatch(/prj-0001:PJR-AAA1\s+hub\s+granted/);
    expect(first.out).toMatch(/other:PJR-AAA1\s+other\s+granted/);

    // 同じリポジトリの別の project（hub の prj-0001）には統括から見た参照、別のリポジトリ（other）には
    // other から見た別名（hub）の参照が残る。
    expect(events(hub, "prj-0001", "PJR-AAA1").at(-1)).toMatchObject({
      action: "update",
      actor: COORDINATOR,
      approval_ref: `prj-0000:${plan}`,
      changes: [{ field: "autopilot", from: "-", to: "approved" }],
    });
    expect(events(other, "prj-0001", "PJR-AAA1").at(-1)).toMatchObject({
      actor: COORDINATOR,
      approval_ref: `hub:${plan}`,
    });
    expect(git(other, "status", "--porcelain")).toBe("");
    expect(events(hub, "prj-0001", "PJR-BBB1").at(-1)?.action).toBe("add");

    const rows = collectRows();
    expect(rows.get("prj-0001:PJR-AAA1")?.autopilot).toEqual({
      value: "approved",
      by: COORDINATOR,
      approval_ref: `prj-0000:${plan}`,
    });
    expect(rows.get("other:PJR-AAA1")?.autopilot.approval_ref).toBe(`hub:${plan}`);

    const again = await grant(plan);
    expect(again.code, again.err).toBe(0);
    expect(again.out).toContain("granted 0, skipped 2, refused 0");
  }, 240_000);

  it("does not mistake the same ID in another repository for a planned item", async () => {
    const { hub, other } = await setup(["PJR-AAA1"]);
    const plan = await draft(["other:PJR-AAA1"]);
    await approve(plan);

    const result = await grant(plan);
    expect(result.code, result.err).toBe(0);
    expect(events(other, "prj-0001", "PJR-AAA1").at(-1)?.approval_ref).toBe(`hub:${plan}`);
    expect(events(hub, "prj-0001", "PJR-AAA1").at(-1)?.action).toBe("add");

    // hub の prj-0001:PJR-AAA1 は計画に無い（同じ ID でも other の項目だけが載る）。
    const refused = await update(hub, "PJR-AAA1", `prj-0000:${plan}`);
    expect(refused.code).toBe(1);
    expect(refused.err).toContain(`does not list prj-0001:PJR-AAA1 in repository hub`);
    expect(events(hub, "prj-0001", "PJR-AAA1").at(-1)?.action).toBe("add");
  }, 240_000);

  it("refuses a plan without approval, a wrong coordinator, a rewritten table, an expired plan and a non-human close", async () => {
    const { hub, coord } = await setup();
    const plan = await draft(["prj-0001:PJR-AAA1"]);

    // 承認の無い計画。
    let result = await grant(plan);
    expect(result.code).toBe(1);
    expect(result.err).toContain("not decided");
    result = await update(hub, "PJR-AAA1", `prj-0000:${plan}`);
    expect(result.code).toBe(1);
    expect(result.err).toContain(`prj-0000:${plan} is open, not decided`);

    // 統括の付与には参照が要り、参照先は coordinated_by の project でなければならない。
    result = await update(hub, "PJR-AAA1");
    expect(result.code).toBe(1);
    expect(result.err).toContain("requires --approval-ref");
    result = await update(hub, "PJR-AAA1", `prj-0009:${plan}`);
    expect(result.code).toBe(1);
    expect(result.err).toContain('coordinated_by.project is "prj-0000"');

    await approve(plan);

    // 期限切れ（題の日付の翌日以降）。
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(Date.now() + 2 * 86_400_000));
    result = await grant(plan);
    expect(result.code).toBe(1);
    expect(result.err).toContain("expired");
    result = await update(hub, "PJR-AAA1", `prj-0000:${plan}`);
    expect(result.code).toBe(1);
    expect(result.err).toContain("expired");
    vi.useRealTimers();

    // 承認の後に表を書き換えると、要約値が一致しない。
    const dir = join(coord, "docs/prj-0000/project-register");
    const ticket = readdirSync(dir).find((name) => name.startsWith(plan.toLowerCase()))!;
    writeFileSync(
      join(dir, ticket),
      readFileSync(join(dir, ticket), "utf8").replace("先に進める", "書き換えた"),
    );
    git(coord, "commit", "-am", "test: rewrite the plan table");
    result = await grant(plan);
    expect(result.code).toBe(1);
    expect(result.err).toContain("plan digest mismatch");
    result = await update(hub, "PJR-AAA1", `prj-0000:${plan}`);
    expect(result.code).toBe(1);
    expect(result.err).toContain("plan digest mismatch");

    // 人でない close（要約値は正しい）。
    const tomorrow = await draft(["prj-0001:PJR-CCC1"], today(1));
    const tomorrowTicket = readdirSync(dir).find((name) =>
      name.startsWith(tomorrow.toLowerCase()),
    )!;
    const digest = computePlanDigest(
      parsePlanTable(extractPlanSection(readFileSync(join(dir, tomorrowTicket), "utf8"))),
    );
    await ok(coord, "register", [
      "close",
      "--project",
      "prj-0000",
      "--id",
      tomorrow,
      "--status",
      "decided",
      "--by",
      "SpecDojo",
      "--reason",
      `plan-digest=sha256:${digest} 自動`,
      "--commit",
    ]);
    result = await grant(tomorrow);
    expect(result.code).toBe(1);
    expect(result.err).toContain('closed by "SpecDojo", not by a human');
    result = await update(hub, "PJR-CCC1", `prj-0000:${tomorrow}`);
    expect(result.code).toBe(1);
    expect(result.err).toContain("not by a human");

    for (const id of ["PJR-AAA1", "PJR-CCC1"]) {
      expect(events(hub, "prj-0001", id).every((event) => event.approval_ref === undefined)).toBe(
        true,
      );
    }
  }, 240_000);

  it("refuses items that are no longer open or are blocked, and grants the rest", async () => {
    const { hub } = await setup();
    const plan = await draft(["prj-0001:PJR-AAA1", "prj-0001:PJR-CCC1", "prj-0001:PJR-BBB1"]);
    await approve(plan);
    await ok(hub, "register", ["start", "--project", "prj-0001", "--id", "PJR-AAA1", "--commit"]);
    await ok(hub, "register", [
      "update",
      "--project",
      "prj-0001",
      "--id",
      "PJR-CCC1",
      "--depends-on",
      "PJR-BBB1",
      "--commit",
    ]);

    // 相手の側の検査（統括の先回りを通らない直接の呼び出し）。
    let result = await update(hub, "PJR-AAA1", `prj-0000:${plan}`);
    expect(result.code).toBe(1);
    expect(result.err).toContain("PJR-AAA1 is in-progress, not open");
    result = await update(hub, "PJR-CCC1", `prj-0000:${plan}`);
    expect(result.code).toBe(1);
    expect(result.err).toContain("PJR-CCC1 is blocked: Unfinished depends_on: PJR-BBB1 (open)");

    result = await grant(plan);
    expect(result.code, result.err).toBe(2);
    expect(result.out).toMatch(/prj-0001:PJR-AAA1\s+hub\s+refused\s+status is in-progress/);
    expect(result.out).toMatch(/prj-0001:PJR-CCC1\s+hub\s+refused\s+blocked by dependency/);
    expect(result.out).toMatch(/prj-0001:PJR-BBB1\s+hub\s+granted/);
    expect(events(hub, "prj-0001", "PJR-BBB1").at(-1)?.approval_ref).toBe(`prj-0000:${plan}`);
  }, 240_000);

  it("refuses the grant instead of dropping the approval ref when the other CLI is too old", async () => {
    const { other, parent } = await setup(["PJR-AAA1"]);
    const plan = await draft(["prj-0001:PJR-AAA1", "other:PJR-AAA1"]);
    await approve(plan);
    // other の CLI を、--approval-ref を知らない版に差し替える。help と版のほかの呼び出しを記録する。
    const sent = join(parent, "old-cli-calls.log");
    writeFileSync(
      join(other, "node_modules/.bin/specdojo"),
      [
        "#!/bin/sh",
        'if [ "$1" = "--version" ]; then echo 0.40.0; exit 0; fi',
        'for arg in "$@"; do [ "$arg" = "--help" ] && { echo "--autopilot <approval>"; exit 0; }; done',
        `echo "$*" >> "${sent}"`,
        "exit 0",
        "",
      ].join("\n"),
    );

    const result = await grant(plan);
    expect(result.code, result.err).toBe(2);
    expect(result.out).toMatch(/prj-0001:PJR-AAA1\s+hub\s+granted/);
    expect(result.out).toMatch(
      /other:PJR-AAA1\s+other\s+refused\s+.*uses SpecDojo 0\.40\.0, which does not know --approval-ref/,
    );
    expect(existsSync(sent)).toBe(false);
    expect(events(other, "prj-0001", "PJR-AAA1").at(-1)?.action).toBe("add");
  }, 240_000);

  it("refuses the eleventh grant of the day across plans", async () => {
    const ids = Array.from({ length: 11 }, (_, index) => `PJR-N0${String(index).padStart(2, "0")}`);
    const { hub, coord } = await setup(ids);
    const first = await draft(ids.slice(0, 10).map((id) => `prj-0001:${id}`));
    await approve(first);
    let result = await grant(first);
    expect(result.code, result.err).toBe(0);
    expect(result.out).toContain("granted 10, skipped 0, refused 0");

    // 同じ日の 2 つ目の計画は、1 つ目を開き直して reject してから起票する。
    await ok(coord, "register", [
      "reopen",
      "--project",
      "prj-0000",
      "--id",
      first,
      "--by",
      "po",
      "--reason",
      "差し替える",
      "--commit",
    ]);
    await ok(coord, "register", [
      "reject",
      "--project",
      "prj-0000",
      "--id",
      first,
      "--by",
      "po",
      "--reason",
      "差し替える",
      "--commit",
    ]);
    const second = await draft([`prj-0001:${ids[10]}`]);
    await approve(second);
    result = await grant(second);
    expect(result.code).toBe(2);
    expect(result.out).toContain("daily autopilot limit reached (10 of 10 granted on");
    expect(events(hub, "prj-0001", ids[10]).at(-1)?.action).toBe("add");
  }, 300_000);
});
