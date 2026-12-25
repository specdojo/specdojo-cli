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
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerCoordinatorCommands } from "../../../src/commands/coordinator.js";
import {
  computePlanDigest,
  extractPlanSection,
  parsePlanTable,
  verifyPlanDigest,
} from "../../../src/coordinator/plan.js";
import {
  readRegisterEventsFromContent,
  registerEventFilePath,
} from "../../../src/register/events.js";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { gitEnvironment } from "../../../src/shared/git.js";
import { middayTimeZone } from "../../helpers/midday-time-zone.js";

// PJR-QP49: 統括 prj-0000 が同じリポジトリの prj-0001 を管理する。計画の起票（plan draft）と
// 承認（plan approve）を、実際の登録簿の個票と event で確かめる。

// 計画は題の日付の終わりまで有効。暦日の境目をまたいで落ちないタイムゾーンで「今日」を決める（PJR-CQJM）。
const MIDDAY = middayTimeZone();

function git(cwd: string, ...args: string[]): void {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(`${result.stdout}\n${result.stderr}`);
}

function projectFields(id: string): Record<string, unknown> {
  return {
    base_path: `docs/${id}`,
    integration_branch: "main",
    project_register_path: "project-register",
    execution_path: "execution",
    members_path: "pm-members.yaml",
    run: { register_date_timezone: MIDDAY.timeZone },
  };
}

type Fixture = { repo: string };

function createFixture(): Fixture {
  const repo = mkdtempSync(join(tmpdir(), "specdojo-coordinator-plan-"));
  mkdirSync(join(repo, ".specdojo"), { recursive: true });
  writeFileSync(
    join(repo, ".specdojo/specdojo.config.json"),
    JSON.stringify({
      version: 1,
      current_project: "prj-0001",
      projects: {
        "prj-0000": {
          ...projectFields("prj-0000"),
          coordinator: { manages: ["prj-0001"] },
        },
        "prj-0001": {
          ...projectFields("prj-0001"),
          coordinated_by: { project: "prj-0000" },
        },
      },
    }),
  );
  for (const id of ["prj-0000", "prj-0001"]) {
    mkdirSync(join(repo, "docs", id), { recursive: true });
    writeFileSync(
      join(repo, "docs", id, "pm-members.yaml"),
      [
        `id: ${id}:pm-members`,
        "type: project",
        "status: ready",
        "title: Test members",
        "rulebook: specdojo:pm-members-rulebook",
        "version: 1",
        `project_id: ${id}`,
        "members:",
        "  - nickname: po",
        "    display_name: Project Owner",
        "    roles: [PO]",
        "    type: human",
        "  - nickname: dev",
        "    display_name: Developer",
        "    roles: [DEV]",
        "    type: human",
        "",
      ].join("\n"),
    );
  }
  cpSync(
    join(process.cwd(), "docs/ja/specdojo/templates"),
    join(repo, "docs/ja/specdojo/templates"),
    { recursive: true },
  );
  writeFileSync(join(repo, ".gitignore"), "**/generated/\n**/execution/exec/.locks/\n");
  git(repo, "init", "-b", "main");
  git(repo, "config", "user.name", "SpecDojo Test");
  git(repo, "config", "user.email", "test@specdojo.invalid");
  git(repo, "add", ".");
  git(repo, "commit", "-m", "test: initial repository");
  return { repo };
}

async function register(args: string[]): Promise<void> {
  const program = new Command();
  program.exitOverride();
  registerRegisterCommands(program);
  await program.parseAsync(["register", ...args], { from: "user" });
}

async function coordinator(args: string[]): Promise<number | undefined> {
  const program = new Command();
  program.exitOverride();
  registerCoordinatorCommands(program);
  process.exitCode = undefined;
  await program.parseAsync(["coordinator", ...args], { from: "user" });
  return typeof process.exitCode === "number" ? process.exitCode : undefined;
}

function today(): string {
  return MIDDAY.today();
}

function planInput(repo: string, items: { ref: string; reason: string }[]): string {
  const path = join(repo, "plan-input.yaml");
  writeFileSync(
    path,
    `items:\n${items.map((item) => `  - ref: ${item.ref}\n    reason: ${item.reason}\n`).join("")}`,
  );
  return path;
}

describe("coordinator plan draft and approve (PJR-QP49)", () => {
  const originalCwd = process.cwd();
  let fixture: Fixture | undefined;
  let stderr: ReturnType<typeof vi.spyOn>;

  afterEach(() => {
    process.chdir(originalCwd);
    if (fixture) rmSync(fixture.repo, { recursive: true, force: true });
    fixture = undefined;
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  async function setup(): Promise<string> {
    fixture = createFixture();
    const { repo } = fixture;
    process.chdir(repo);
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    await register([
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
    for (const [id, difficulty] of [
      ["PJR-AAA1", "hard"],
      ["PJR-AAA2", "medium"],
    ]) {
      await register([
        "add",
        "--project",
        "prj-0001",
        "--type",
        "todo",
        "--title",
        `項目 ${id}`,
        "--topic",
        `item-${id.toLowerCase()}`,
        "--id",
        id,
        "--difficulty",
        difficulty,
        "--commit",
      ]);
    }
    await register([
      "add",
      "--project",
      "prj-0001",
      "--type",
      "todo",
      "--title",
      "後続",
      "--topic",
      "next",
      "--id",
      "PJR-DEP1",
      "--depends-on",
      "PJR-AAA1",
      "--commit",
    ]);
    expect(process.exitCode, stderr.mock.calls.flat().join("")).toBeUndefined();
    return repo;
  }

  function registerDir(repo: string): string {
    return join(repo, "docs/prj-0000/project-register");
  }

  /** prj-0000 の個票のうち、計画の decision（題が「の実行計画」）を返す。無ければ `undefined`。 */
  function findPlan(repo: string): { id: string; path: string; ticket: string } | undefined {
    const dir = registerDir(repo);
    if (!existsSync(dir)) return undefined;
    for (const name of readdirSync(dir)) {
      const match = /^pjr-([0-9a-z]{4})-.*\.md$/.exec(name);
      if (!match) continue;
      const ticket = readFileSync(join(dir, name), "utf8");
      if (ticket.includes(" の実行計画")) {
        return { id: `PJR-${match[1].toUpperCase()}`, path: join(dir, name), ticket };
      }
    }
    return undefined;
  }

  function planIdOf(repo: string): string {
    const plan = findPlan(repo);
    if (!plan) {
      throw new Error(
        `no plan decision was filed: ${readdirSync(registerDir(repo)).join(", ")} / ${stderr.mock.calls.flat().join("")}`,
      );
    }
    return plan.id;
  }

  it("files the decision with the table, input and epic, then approves with the digest", async () => {
    const repo = await setup();
    const date = today();
    const input = planInput(repo, [
      { ref: "prj-0001:PJR-AAA2", reason: "期限が近い" },
      { ref: "prj-0001:PJR-AAA1", reason: "他の前提" },
    ]);

    expect(
      await coordinator([
        "plan",
        "draft",
        "--project",
        "prj-0000",
        "--date",
        date,
        "--input",
        input,
        "--commit",
      ]),
      stderr.mock.calls.flat().join(""),
    ).toBeUndefined();

    const dir = registerDir(repo);
    const plan = findPlan(repo);
    expect(plan).toBeDefined();
    const { id, ticket, path: ticketPath } = plan!;
    expect(ticket).toContain(`${date} の実行計画`);
    expect(ticket).toContain("PJR-E000");
    expect(ticket).toContain(`due_on: "${date}"`);
    expect(ticket).toContain("`coordinator collect` の実行時刻");
    expect(ticket).toContain("refs/heads/main");
    const rows = parsePlanTable(extractPlanSection(ticket));
    expect(rows.map((row) => [row.order, row.ref, row.repository, row.difficulty])).toEqual([
      [1, "prj-0001:PJR-AAA2", expect.any(String), "medium"],
      [2, "prj-0001:PJR-AAA1", expect.any(String), "hard"],
    ]);
    const addEvents = readRegisterEventsFromContent(
      readFileSync(registerEventFilePath(dir, id), "utf8"),
      registerEventFilePath(dir, id),
    );
    expect(addEvents[0].actor).toBe("coordinator-orchestrator");

    expect(
      await coordinator([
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
      ]),
      stderr.mock.calls.flat().join(""),
    ).toBeUndefined();
    const events = readRegisterEventsFromContent(
      readFileSync(registerEventFilePath(dir, id), "utf8"),
      registerEventFilePath(dir, id),
    );
    const close = events.at(-1);
    expect(close).toMatchObject({ actor: "po", to_status: "decided" });
    expect(close?.reason.startsWith(`plan-digest=sha256:${computePlanDigest(rows)} `)).toBe(true);
    expect(close?.reason).toContain("確認した");
    expect(verifyPlanDigest(readFileSync(ticketPath, "utf8"), close?.reason ?? "")).toMatchObject({
      ok: true,
    });
  });

  it("warns when the approver lacks the owner's role, and accepts --allow-owner-mismatch (PJR-S3ZM)", async () => {
    const repo = await setup();
    const input = planInput(repo, [{ ref: "prj-0001:PJR-AAA1", reason: "先に要る" }]);
    await coordinator([
      ...["plan", "draft", "--project", "prj-0000", "--date", today()],
      ...["--input", input, "--commit"],
    ]);
    const { id, path: ticketPath } = findPlan(repo)!;
    const approve = [
      ...["plan", "approve", "--project", "prj-0000", "--id", id],
      ...["--by", "dev", "--reason", "委任"],
    ];

    stderr.mockClear();
    expect(await coordinator([...approve, "--dry-run"])).toBeUndefined();
    expect(stderr.mock.calls.flat().join("")).toContain(`WARN: ${id} の担当のロールは PO`);

    stderr.mockClear();
    const code = await coordinator([...approve, "--allow-owner-mismatch", "--commit"]);
    expect(code, stderr.mock.calls.flat().join("")).toBeUndefined();
    expect(stderr.mock.calls.flat().join("")).not.toContain("WARN:");
    const eventPath = registerEventFilePath(registerDir(repo), id);
    const close = readRegisterEventsFromContent(readFileSync(eventPath, "utf8"), eventPath).at(-1);
    expect(close?.reason).toContain("委任 (--allow-owner-mismatch: owner PO)");
    expect(verifyPlanDigest(readFileSync(ticketPath, "utf8"), close?.reason ?? "")).toMatchObject({
      ok: true,
    });
  });

  it("files, finds and approves a plan across output_locale settings (PJR-G8NX)", async () => {
    const repo = await setup();
    const date = today();
    const configPath = join(repo, ".specdojo/specdojo.config.json");
    const original = readFileSync(configPath, "utf8");
    const setLocale = (locale: "ja" | "en"): void =>
      writeFileSync(
        configPath,
        JSON.stringify({ ...(JSON.parse(original) as object), output_locale: locale }),
      );
    const input = planInput(repo, [{ ref: "prj-0001:PJR-AAA1", reason: "needed first" }]);
    const draft = ["plan", "draft", "--project", "prj-0000", "--date", date, "--input", input];

    setLocale("en");
    expect(
      await coordinator([...draft, "--commit"]),
      stderr.mock.calls.flat().join(""),
    ).toBeUndefined();

    const dir = registerDir(repo);
    const name = readdirSync(dir).find(
      (entry) =>
        /^pjr-[0-9a-z]{4}-.*\.md$/.test(entry) &&
        readFileSync(join(dir, entry), "utf8").includes(`Execution plan for ${date}`),
    );
    expect(name).toBeDefined();
    const ticketPath = join(dir, name!);
    const ticket = readFileSync(ticketPath, "utf8");
    const id = `PJR-${name!.slice(4, 8).toUpperCase()}`;
    expect(ticket).toContain("`coordinator collect` ran at: ");
    expect(ticket).toMatch(/\| Order \| ref +\| repository +\| Reason +\| Difficulty \|/);
    expect(parsePlanTable(extractPlanSection(ticket))).toMatchObject([
      { order: 1, ref: "prj-0001:PJR-AAA1", reason: "needed first", difficulty: "hard" },
    ]);

    // 日本語の設定へ戻しても、同じ日の計画として見つけ、承認できる。
    setLocale("ja");
    stderr.mockClear();
    expect(await coordinator(draft)).toBe(1);
    expect(stderr.mock.calls.flat().join("")).toContain(`A plan for ${date} already exists: ${id}`);
    const approve = ["--project", "prj-0000", "--id", id, "--by", "po", "--reason", "ok"];
    expect(
      await coordinator(["plan", "approve", ...approve, "--commit"]),
      stderr.mock.calls.flat().join(""),
    ).toBeUndefined();
    const close = readRegisterEventsFromContent(
      readFileSync(registerEventFilePath(dir, id), "utf8"),
      registerEventFilePath(dir, id),
    ).at(-1);
    expect(verifyPlanDigest(readFileSync(ticketPath, "utf8"), close?.reason ?? "")).toMatchObject({
      ok: true,
    });

    // 画面の表も、設定の言語で書く。
    setLocale("en");
    const out = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    out.mockClear();
    expect(await coordinator(["dashboard", "--project", "prj-0000"])).toBe(0);
    const shown = out.mock.calls.flat().join("");
    expect(shown).toContain("| overdue | blocked by dependency | autopilot | inbox |");
    expect(shown).not.toMatch(/[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/u);
  });

  it("refuses drafts that collect cannot support, and writes nothing", async () => {
    const repo = await setup();
    const date = today();
    for (const [ref, message] of [
      ["prj-0001:PJR-NONE", /not in the coordinator collect result/],
      ["prj-0001:PJR-DEP1", /blocked by dependency/],
    ] as const) {
      stderr.mockClear();
      const input = planInput(repo, [{ ref, reason: "x" }]);
      expect(
        await coordinator([
          "plan",
          "draft",
          "--project",
          "prj-0000",
          "--date",
          date,
          "--input",
          input,
        ]),
      ).toBe(1);
      expect(stderr.mock.calls.flat().join("")).toMatch(message);
    }
    stderr.mockClear();
    const input = planInput(repo, [{ ref: "prj-0001:PJR-AAA1", reason: "x" }]);
    expect(
      await coordinator([
        "plan",
        "draft",
        "--project",
        "prj-0000",
        "--date",
        "2026-02-30",
        "--input",
        input,
      ]),
    ).toBe(1);
    expect(findPlan(repo)).toBeUndefined();
  });

  it("prints the plan for --dry-run without filing it", async () => {
    const repo = await setup();
    const out = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    out.mockClear();
    const input = planInput(repo, [{ ref: "prj-0001:PJR-AAA1", reason: "先に" }]);
    expect(
      await coordinator([
        "plan",
        "draft",
        "--project",
        "prj-0000",
        "--date",
        today(),
        "--input",
        input,
        "--dry-run",
      ]),
    ).toBeUndefined();
    expect(out.mock.calls.flat().join("")).toContain("| 順 | ref | repository | 理由 | 難しさ |");
    expect(findPlan(repo)).toBeUndefined();
  });

  it("refuses an approval by the coordinator, an agent-like name, or someone off the roster", async () => {
    const repo = await setup();
    const input = planInput(repo, [{ ref: "prj-0001:PJR-AAA1", reason: "先に" }]);
    await coordinator([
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
    const id = planIdOf(repo);
    for (const by of ["coordinator-orchestrator", "SpecDojo", "stranger"]) {
      stderr.mockClear();
      expect(
        await coordinator([
          "plan",
          "approve",
          "--project",
          "prj-0000",
          "--id",
          id,
          "--by",
          by,
          "--reason",
          "x",
        ]),
      ).toBe(1);
      expect(stderr.mock.calls.flat().join("")).toMatch(/human|person/);
    }
    const events = readRegisterEventsFromContent(
      readFileSync(registerEventFilePath(registerDir(repo), id), "utf8"),
      "events",
    );
    expect(events.at(-1)?.to_status).toBe("open");
  });

  it("refuses to approve an expired plan", async () => {
    const repo = await setup();
    const input = planInput(repo, [{ ref: "prj-0001:PJR-AAA1", reason: "先に" }]);
    await coordinator([
      "plan",
      "draft",
      "--project",
      "prj-0000",
      "--date",
      "2020-01-01",
      "--input",
      input,
      "--commit",
    ]);
    const id = planIdOf(repo);
    stderr.mockClear();
    expect(
      await coordinator([
        "plan",
        "approve",
        "--project",
        "prj-0000",
        "--id",
        id,
        "--by",
        "po",
        "--reason",
        "x",
      ]),
    ).toBe(1);
    expect(stderr.mock.calls.flat().join("")).toMatch(/expired/);
  });
});
