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
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi, type MockInstance } from "vitest";
import {
  registerCoordinatorCommands,
  runCoordinatorCollect,
} from "../../../src/commands/coordinator.js";
import { checkAutopilotApproval } from "../../../src/coordinator/approval.js";
import type {
  CoordinatorCollectResult,
  CoordinatorItemRow,
} from "../../../src/coordinator/collect.js";
import { resolveRegisterPaths } from "../../../src/register/core.js";
import {
  readRegisterEventsFromContent,
  registerEventFilePath,
  type RegisterEventV1,
} from "../../../src/register/events.js";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { loadRegisterItems } from "../../../src/register/views.js";
import { gitEnvironment } from "../../../src/shared/git.js";
import { loadConfig, type SpecDojoConfig } from "../../../src/shared/specdojo-config.js";
import { middayTimeZone } from "../../helpers/midday-time-zone.js";

// PJR-555V: 統括の project を新しいリポジトリへ移せることを、一時の 3 つの Git リポジトリで確かめる
// （specdojo:coordinator-orchestrator-guide の「移せることを確かめる結合テストの観点」）。
// - repo-a: 統括 prj-0000（統合ブランチ project/prj-0000/develop を linked worktree repo-a-coord に置く）と
//   prj-0001（main）。
// - repo-b: prj-0002（統括を別名 coordinator で指す）と、同じ ID の別の prj-0001（coordinated_by なし）。
// - repo-c: 移す先。移す手順はガイドの「新しいリポジトリへ移す」のとおり、ファイルの移動と設定の
//   書き換えで行う（`project move` は点検だけのため）。
// 別のリポジトリへの付与は、相手のリポジトリの `dist/specdojo.js`（この cli の src を tsx で起動する入口）
// に委ねる。
// 2 つのリポジトリで済む確かめは既存のテストに任せ、ここでは重ねない:
// - 同じリポジトリの宣言の重複・読めない project・作業ツリーの途中の変更: collect.integration.test.ts（QYGZ）
// - 計画の起票と承認の拒否（統括・名簿外による承認、期限切れの承認）: plan.integration.test.ts（QP49）
// - 要約値の不一致・人でない close・open でない項目・古い相手の CLI・11 件目: grant.integration.test.ts（4H83）

const CLI_ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const COORDINATOR = "coordinator-orchestrator";
const DAILY_LIMIT = 4;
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

function coordinatorProject(manages: string[], integrationBranch: string): Record<string, unknown> {
  return {
    ...project("prj-0000"),
    integration_branch: integrationBranch,
    members_path: "pm-members.yaml",
    coordinator: { manages, limits: { daily_autopilot: DAILY_LIMIT } },
  };
}

function writeJson(path: string, value: unknown): void {
  mkdirSync(resolve(path, ".."), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function writeConfig(repo: string, config: Record<string, unknown>): void {
  writeJson(join(repo, ".specdojo/specdojo.config.json"), { version: 1, ...config });
}

function readConfig(repo: string): SpecDojoConfig {
  const { config } = loadConfig(repo);
  if (!config) throw new Error(`no config in ${repo}`);
  return config;
}

/** テンプレートと .gitignore を置いて Git リポジトリにする。 */
function initRepository(repo: string): void {
  cpSync(join(CLI_ROOT, "docs/ja/specdojo/templates"), join(repo, "docs/ja/specdojo/templates"), {
    recursive: true,
  });
  writeFileSync(
    join(repo, ".gitignore"),
    "**/generated/\n**/execution/exec/.locks/\nnode_modules/\ndist/\n",
  );
  git(repo, "init", "-b", "main");
  git(repo, "config", "user.name", "SpecDojo Test");
  git(repo, "config", "user.email", "test@specdojo.invalid");
  git(repo, "add", ".");
  git(repo, "commit", "-m", "test: initial repository");
}

/**
 * 相手の CLI を `dist/specdojo.js` として置く（SpecDojo 本体のリポジトリと同じ入口）。中身はこの cli の
 * src を tsx で起動する。`package.json` の name が specdojo のとき、委譲はこの入口を node で起動する。
 */
function installDistCli(repo: string): void {
  writeJson(join(repo, "package.json"), { name: "specdojo", private: true, type: "module" });
  mkdirSync(join(repo, "dist"), { recursive: true });
  writeFileSync(
    join(repo, "dist/specdojo.js"),
    'import { spawnSync } from "node:child_process";\n' +
      `const result = spawnSync(process.execPath, ${JSON.stringify([
        join(CLI_ROOT, "node_modules/tsx/dist/cli.mjs"),
        join(CLI_ROOT, "src/specdojo.ts"),
      ])}.concat(process.argv.slice(2)), { stdio: "inherit" });\n` +
      "process.exitCode = result.status ?? 1;\n",
  );
}

/** repo-b の設定。統括を別名 coordinator で指す。 */
function configB(coordinatorPath: string): Record<string, unknown> {
  return {
    current_project: "prj-0002",
    projects: {
      "prj-0002": { ...project("prj-0002"), coordinated_by: { project: "coordinator" } },
      // 同じ ID の別の prj-0001。統括を宣言しない。
      "prj-0001": project("prj-0001"),
    },
    external_projects: { coordinator: { path: coordinatorPath, project_id: "prj-0000" } },
  };
}

/** 移した後の repo-a の設定。移す先の repo-c を別名 `alias` で指し、coordinated_by もその別名にする。 */
function movedConfigA(alias: string): Record<string, unknown> {
  return {
    current_project: "prj-0001",
    projects: { "prj-0001": { ...project("prj-0001"), coordinated_by: { project: alias } } },
    external_projects: {
      "prj-0002": { path: "../repo-b", project_id: "prj-0002" },
      [alias]: { path: "../repo-c", project_id: "prj-0000" },
    },
  };
}

type Fixture = { parent: string; a: string; coord: string; b: string; c: string };

function createFixture(): Fixture {
  const parent = mkdtempSync(join(tmpdir(), "specdojo-coordinator-move-"));
  const a = join(parent, "repo-a");
  const coord = join(parent, "repo-a-coord");
  const b = join(parent, "repo-b");
  const c = join(parent, "repo-c");
  writeConfig(a, {
    current_project: "prj-0001",
    projects: {
      "prj-0000": coordinatorProject(["prj-0001", "prj-0002"], "project/prj-0000/develop"),
      "prj-0001": { ...project("prj-0001"), coordinated_by: { project: "prj-0000" } },
    },
    external_projects: { "prj-0002": { path: "../repo-b", project_id: "prj-0002" } },
  });
  writeConfig(b, configB("../repo-a"));
  mkdirSync(join(a, "docs/prj-0000"), { recursive: true });
  writeFileSync(
    join(a, "docs/prj-0000/pm-members.yaml"),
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
  for (const repo of [a, b]) {
    installDistCli(repo);
    initRepository(repo);
  }
  git(a, "worktree", "add", coord, "-b", "project/prj-0000/develop");
  return { parent, a, coord, b, c };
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

function today(): string {
  return MIDDAY.today();
}

function events(repo: string, projectId: string, id: string): RegisterEventV1[] {
  const path = registerEventFilePath(join(repo, "docs", projectId, "project-register"), id);
  return readRegisterEventsFromContent(readFileSync(path, "utf8"), path);
}

function planTickets(dir: string): Set<string> {
  return new Set(
    existsSync(dir) ? readdirSync(dir).filter((name) => /^pjr-.*\.md$/.test(name)) : [],
  );
}

describe("moving the coordinator project to another repository (PJR-555V)", () => {
  const originalCwd = process.cwd();
  let fixture: Fixture | undefined;

  afterEach(() => {
    vi.useRealTimers();
    process.chdir(originalCwd);
    if (fixture) {
      spawnSync("git", ["-C", fixture.a, "worktree", "remove", "--force", fixture.coord], {
        env: gitEnvironment(),
      });
      rmSync(fixture.parent, { recursive: true, force: true });
    }
    fixture = undefined;
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  /** 統括の作業場所（移す前は repo-a-coord、移した後は repo-c）で計画を起票し、ID を返す。 */
  async function draft(home: string, refs: string[]): Promise<string> {
    const dir = join(home, "docs/prj-0000/project-register");
    const before = planTickets(dir);
    const input = join(fixture!.parent, `plan-${before.size}.yaml`);
    writeFileSync(
      input,
      `items:\n${refs.map((ref) => `  - ref: ${ref}\n    reason: 先に進める\n`).join("")}`,
    );
    await ok(home, "coordinator", [
      "plan",
      "draft",
      "--project",
      "prj-0000",
      "--date",
      today(),
      "--input",
      input,
      "--commit",
    ]);
    const added = [...planTickets(dir)].filter((name) => !before.has(name));
    expect(added).toHaveLength(1);
    return `PJR-${added[0].slice(4, 8).toUpperCase()}`;
  }

  function approve(home: string, id: string): Promise<Run> {
    return ok(home, "coordinator", [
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

  function grant(home: string, plan: string): Promise<Run> {
    return run(home, "coordinator", ["grant", "--project", "prj-0000", "--plan", plan]);
  }

  function collect(home: string): { code: number; result: CoordinatorCollectResult } {
    process.chdir(home);
    stdout.mockClear();
    const code = runCoordinatorCollect({ project: "prj-0000", format: "json" });
    const result = JSON.parse(
      stdout.mock.calls.map(([chunk]) => String(chunk)).join(""),
    ) as CoordinatorCollectResult;
    return { code, result };
  }

  function itemRows(result: CoordinatorCollectResult): CoordinatorItemRow[] {
    return result.rows.filter((row): row is CoordinatorItemRow => row.status !== "unreadable");
  }

  /** 相手の側の検査（`register update --approval-ref` が使う関数）で、付けた承認の参照を引き直す。 */
  function recheck(
    repo: string,
    projectId: string,
    id: string,
    approvalRef: string,
    opts: { config?: SpecDojoConfig; now?: Date } = {},
  ): string[] {
    process.chdir(repo);
    const view = loadRegisterItems(resolveRegisterPaths({ project: projectId })).find(
      (entry) => entry.id === id,
    );
    if (!view) throw new Error(`${projectId}:${id} is not in ${repo}`);
    return checkAutopilotApproval({
      rootDir: repo,
      config: opts.config ?? readConfig(repo),
      projectId,
      item: view.item,
      approvalRef,
      now: opts.now,
    });
  }

  /** ガイドの「新しいリポジトリへ移す」の 2〜4 を、ファイルの移動と設定の書き換えで行う。 */
  function moveCoordinator(): void {
    const { a, coord, b, c } = fixture!;
    // 2. prj-0000 のファイル（登録簿・名簿）を移す先へ移し、元から外す。project の ID は変えない。
    cpSync(join(coord, "docs/prj-0000"), join(c, "docs/prj-0000"), { recursive: true });
    writeConfig(c, {
      current_project: "prj-0000",
      // 3. 管理する project を別名で宣言する。別名を移す前の manages の値と同じにし、ref を変えない。
      projects: { "prj-0000": coordinatorProject(["prj-0001", "prj-0002"], "main") },
      external_projects: {
        "prj-0001": { path: "../repo-a", project_id: "prj-0001" },
        "prj-0002": { path: "../repo-b", project_id: "prj-0002" },
      },
    });
    initRepository(c);
    git(coord, "rm", "-r", "-q", "docs/prj-0000");
    git(coord, "commit", "-m", "test: remove prj-0000 moved to repo-c");
    git(a, "worktree", "remove", coord);

    // 4. 元のリポジトリから prj-0000 の定義を外し、移す先を指す別名を足す。別名は移す前の
    //    coordinated_by.project の値（prj-0000）にそろえ、coordinated_by と古い approval_ref を変えない。
    writeConfig(a, movedConfigA("prj-0000"));
    git(a, "commit", "-am", "test: point prj-0001 at the moved coordinator");
    //    別のリポジトリの側は、別名の path だけを書き換える。
    writeConfig(b, configB("../repo-c"));
    git(b, "commit", "-am", "test: point prj-0002 at the moved coordinator");
  }

  it("reads, grants and checks the same way after the coordinator moves to a new repository", async () => {
    fixture = createFixture();
    stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const { a, coord, b, c } = fixture;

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
    for (const [repo, projectId, id] of [
      [a, "prj-0001", "PJR-AAA1"],
      [a, "prj-0001", "PJR-CCC1"],
      [a, "prj-0001", "PJR-EEE1"],
      [b, "prj-0002", "PJR-BBB2"],
      [b, "prj-0002", "PJR-DDD2"],
      // repo-b の同じ ID の別の prj-0001。
      [b, "prj-0001", "PJR-AAA1"],
    ] as const) {
      await ok(repo, "register", [
        "add",
        "--project",
        projectId,
        "--type",
        "todo",
        "--title",
        `${repo === a ? "repo-a" : "repo-b"} の ${projectId}:${id}`,
        "--topic",
        `item-${id.toLowerCase()}`,
        "--id",
        id,
        "--commit",
      ]);
    }

    // 同じ形で読む: 同じリポジトリの prj-0001 と別のリポジトリの prj-0002 を同じ列で出す。
    const before = collect(coord);
    expect(before.code).toBe(0);
    expect(
      before.result.projects.map((entry) => [entry.label, entry.project_id, entry.repository]),
    ).toEqual([
      ["prj-0001", "prj-0001", "repo-a"],
      ["prj-0002", "prj-0002", "repo-b"],
    ]);
    const rowsBefore = itemRows(before.result);
    const beforeRefs = rowsBefore.map((row) => `${row.ref} ${row.repository}`);
    expect(beforeRefs).toEqual([
      "prj-0001:PJR-AAA1 repo-a",
      "prj-0001:PJR-CCC1 repo-a",
      "prj-0001:PJR-EEE1 repo-a",
      "prj-0002:PJR-BBB2 repo-b",
      "prj-0002:PJR-DDD2 repo-b",
    ]);
    const columns = Object.keys(rowsBefore[0]).sort();
    for (const row of rowsBefore) expect(Object.keys(row).sort()).toEqual(columns);

    // 移す前の計画で付与する。
    const first = await draft(coord, ["prj-0001:PJR-AAA1", "prj-0002:PJR-BBB2"]);
    await approve(coord, first);
    const granted = await grant(coord, first);
    expect(granted.code, granted.err).toBe(0);
    expect(granted.out).toContain("granted 2, skipped 0, refused 0");
    expect(events(a, "prj-0001", "PJR-AAA1").at(-1)).toMatchObject({
      actor: COORDINATOR,
      approval_ref: `prj-0000:${first}`,
    });
    expect(events(b, "prj-0002", "PJR-BBB2").at(-1)).toMatchObject({
      actor: COORDINATOR,
      approval_ref: `coordinator:${first}`,
    });

    // 同じ ID の取り違え: 付与は manages で宣言した repo-a の prj-0001 にだけ届き、repo-b の
    // prj-0001:PJR-AAA1 には何も書かない。宣言の誤り: coordinated_by の無い project は直接の付与も拒否する。
    expect(events(b, "prj-0001", "PJR-AAA1").map((event) => event.action)).toEqual(["add"]);
    const undeclared = await run(b, "register", [
      "update",
      "--project",
      "prj-0001",
      "--id",
      "PJR-AAA1",
      "--autopilot",
      "approved",
      "--approval-ref",
      `coordinator:${first}`,
      "--by",
      COORDINATOR,
      "--reason",
      "test",
      "--commit",
    ]);
    expect(undeclared.code).toBe(1);
    expect(undeclared.err).toContain("project prj-0001 has no coordinated_by declaration");
    expect(events(b, "prj-0001", "PJR-AAA1").map((event) => event.action)).toEqual(["add"]);

    moveCoordinator();

    // 移した後の読み取り: repo-c からの collect の ref の集合が移す前と同じ。
    const after = collect(c);
    expect(after.code).toBe(0);
    expect(itemRows(after.result).map((row) => `${row.ref} ${row.repository}`)).toEqual(beforeRefs);
    expect(
      itemRows(after.result).find((row) => row.ref === "prj-0002:PJR-BBB2")?.autopilot,
    ).toEqual({ value: "approved", by: COORDINATOR, approval_ref: `coordinator:${first}` });

    // 移した後の付与（1）: 移す前に付けた approval_ref を、相手の側の検査が移す先から読める。
    expect(recheck(a, "prj-0001", "PJR-AAA1", `prj-0000:${first}`)).toEqual([]);
    expect(recheck(b, "prj-0002", "PJR-BBB2", `coordinator:${first}`)).toEqual([]);
    // 別名を移す前の値と違う名前にすると、古い参照は統括を指さなくなる（ガイドの手順 4 の理由）。
    const renamed = { version: 1, ...movedConfigA("coordinator") } as unknown as SpecDojoConfig;
    expect(recheck(a, "prj-0001", "PJR-AAA1", `prj-0000:${first}`, { config: renamed })).toEqual([
      expect.stringContaining('coordinated_by.project is "coordinator"'),
    ]);
    // 上限と承認: 期限切れは移す先の計画でも拒否する。
    expect(
      recheck(a, "prj-0001", "PJR-AAA1", `prj-0000:${first}`, {
        now: new Date(Date.now() + 2 * 86_400_000),
      }),
    ).toEqual([expect.stringContaining("expired")]);

    // 同じ日の 2 つ目の計画は、1 つ目を開き直して reject してから起票する。
    for (const action of ["reopen", "reject"]) {
      await ok(c, "register", [
        action,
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
    }
    const second = await draft(c, ["prj-0001:PJR-CCC1", "prj-0002:PJR-DDD2", "prj-0001:PJR-EEE1"]);

    // 上限と承認: 承認の無い計画では、移した後も付与しない。
    let result = await grant(c, second);
    expect(result.code).toBe(1);
    expect(result.err).toContain("not decided");

    // 移した後の付与（2）と上限: 上限は移す前に付けた分（2 件）も、repo-a・repo-b の event から数える。
    await approve(c, second);
    result = await grant(c, second);
    expect(result.code, result.err).toBe(2);
    expect(result.out).toMatch(/prj-0001:PJR-CCC1\s+repo-a\s+granted/);
    expect(result.out).toMatch(/prj-0002:PJR-DDD2\s+repo-b\s+granted/);
    expect(result.out).toMatch(
      new RegExp(
        `prj-0001:PJR-EEE1\\s+repo-a\\s+refused\\s+daily autopilot limit reached \\(${DAILY_LIMIT} of ${DAILY_LIMIT} granted on`,
      ),
    );
    expect(result.out).toContain(`2 granted before this run`);
    expect(events(a, "prj-0001", "PJR-CCC1").at(-1)).toMatchObject({
      actor: COORDINATOR,
      approval_ref: `prj-0000:${second}`,
    });
    expect(events(b, "prj-0002", "PJR-DDD2").at(-1)).toMatchObject({
      actor: COORDINATOR,
      approval_ref: `coordinator:${second}`,
    });
    expect(events(a, "prj-0001", "PJR-EEE1").map((event) => event.action)).toEqual(["add"]);
    for (const repo of [a, b, c]) expect(git(repo, "status", "--porcelain")).toBe("");
  }, 600_000);

  it("rejects manages values that resolve to the same project across repositories and keeps same IDs apart", async () => {
    fixture = createFixture();
    stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const { a, b, c } = fixture;
    for (const [repo, projectId] of [
      [a, "prj-0001"],
      [b, "prj-0001"],
    ] as const) {
      await ok(repo, "register", [
        "add",
        "--project",
        projectId,
        "--type",
        "todo",
        "--title",
        `${repo === a ? "repo-a" : "repo-b"} の項目`,
        "--topic",
        "same-id",
        "--id",
        "PJR-AAA1",
        "--commit",
      ]);
    }
    // 移した後の repo-c の宣言（epic などの記帳は要らない）。
    const declare = (manages: string[], extra: Record<string, unknown> = {}): void =>
      writeConfig(c, {
        current_project: "prj-0000",
        projects: { "prj-0000": coordinatorProject(manages, "main") },
        external_projects: {
          "prj-0001": { path: "../repo-a", project_id: "prj-0001" },
          "prj-0002": { path: "../repo-b", project_id: "prj-0002" },
          ...extra,
        },
      });
    declare(["prj-0001", "b-0001"], { "b-0001": { path: "../repo-b", project_id: "prj-0001" } });
    initRepository(c);

    // repo-a と repo-b の同じ ID の prj-0001 を、manages の値ごとに別の行で読む。
    const { code, result } = collect(c);
    expect(code).toBe(0);
    expect(
      itemRows(result).map((row) => [row.ref, row.project_id, row.repository, row.title]),
    ).toEqual([
      ["prj-0001:PJR-AAA1", "prj-0001", "repo-a", "repo-a の項目"],
      ["b-0001:PJR-AAA1", "prj-0001", "repo-b", "repo-b の項目"],
    ]);

    // 書き方の違う path でも、同じリポジトリの同じ project に解決される 2 つの値は読む前に止める。
    declare(["prj-0001", "a-again"], { "a-again": { path: "../repo-a/", project_id: "prj-0001" } });
    process.chdir(c);
    expect(() => runCoordinatorCollect({ project: "prj-0000", format: "json" })).toThrow(
      /"prj-0001" and "a-again" both resolve to project prj-0001 in repository repo-a/,
    );
  }, 240_000);
});
