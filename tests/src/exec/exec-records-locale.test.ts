import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerExecCommands } from "../../../src/exec/exec.js";
import {
  buildGanttChartMarkdown,
  buildGanttChartSvg,
} from "../../../src/exec/schedule/gantt-chart.js";
import {
  buildProgressSummaryLines,
  type ProgressSummaryInput,
} from "../../../src/exec/schedule/progress.js";
import type { ScheduleIndex } from "../../../src/exec/types.js";
import type { OutputLocale } from "../../../src/shared/output-locale.js";
import { dump } from "../../../src/shared/yaml.js";
import { maskRoot } from "../../helpers/mask-root.js";

const GOLDEN = "../../fixtures/exec-records-locale";
const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/u;
const LOCALES: OutputLocale[] = ["ja", "en"];
const GENERATED = "execution/generated";
const DRAFT = "T-LAUNCH-doc-010";
const REVIEW = "T-LAUNCH-doc-020";

let root: string;
let previousDirectory: string;
let previousExitCode: typeof process.exitCode;

function write(path: string, text: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text, "utf8");
}

function setLocale(locale: OutputLocale | undefined, extra: Record<string, unknown> = {}): void {
  write(
    ".specdojo/specdojo.config.json",
    JSON.stringify({
      version: 1,
      ...extra,
      ...(locale ? { output_locale: locale } : {}),
      projects: {
        test: {
          schedule_path: "schedule",
          execution_path: "execution",
          members_path: "members.yaml",
        },
      },
    }),
  );
}

// 文は CLI が作ったものだけを確かめるため、データは ASCII にする。
function track(name: string, start: string, tasks: Record<string, unknown>[]): string {
  return dump({
    kind: "track",
    id: `test:sch-track-${name}`,
    type: "project",
    status: "draft",
    track: name,
    settings: { start_date: start },
    tasks,
  });
}

beforeEach(() => {
  previousDirectory = process.cwd();
  previousExitCode = process.exitCode;
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-exec-locale-")));
  vi.useFakeTimers({ now: new Date("2026-06-03T00:00:00Z"), toFake: ["Date"] });
  for (const key of ["PROJECT", "SCHEDULE_PATH", "EXECUTION_PATH", "OWNER"])
    vi.stubEnv(`SPECDOJO_${key}`, "");
  setLocale(undefined);
  write(
    "members.yaml",
    dump({
      id: "test:pm-members",
      type: "project",
      status: "draft",
      title: "Members",
      rulebook: "specdojo:pm-members-rulebook",
      version: 1,
      project_id: "test",
      members: [
        { nickname: "owner", display_name: "Owner", email: null, type: "human", roles: ["PO"] },
      ],
    }),
  );
  write(
    ".specdojo/agent-members.yaml",
    dump({
      version: 1,
      members: [
        {
          nickname: "worker",
          display_name: "Worker",
          email: null,
          type: "agent",
          roles: [],
          provider: "custom",
          capabilities: [],
          proficiency: "normal",
          priority: 1,
        },
      ],
    }),
  );
  write(
    "schedule/sch-track-launch.yaml",
    track("launch", "2026-06-01", [
      { id: DRAFT, name: "Draft", owner: "DEV", duration_days: 1, depends_on: [] },
      { id: REVIEW, name: "Review", owner: "DEV", duration_days: 1, depends_on: [DRAFT] },
    ]),
  );
  write(
    "schedule/sch-track-later.yaml",
    track("later", "2026-06-01", [
      {
        id: "T-LATER-wait-010",
        name: "Wait",
        owner: "PO",
        duration_days: 12,
        depends_on: [REVIEW],
      },
    ]),
  );
  write(
    "schedule/sch-milestones.yaml",
    dump({
      kind: "milestones",
      id: "test:sch-milestones",
      milestones: [{ id: "M-LAUNCH-done", name: "Launch", depends_on: ["T-LATER-wait-010"] }],
    }),
  );
});

afterEach(() => {
  process.chdir(previousDirectory);
  process.exitCode = previousExitCode;
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

// 画面の表示と終了コード。実行ごとに変わる event の乱数と、環境で変わる場所は置き換える。
async function runExec(...args: string[]): Promise<string> {
  process.chdir(root);
  process.exitCode = 0;
  const shown: string[] = [];
  const capture = (chunk: string | Uint8Array): boolean => {
    shown.push(String(chunk));
    return true;
  };
  const stdout = vi.spyOn(process.stdout, "write").mockImplementation(capture);
  const stderr = vi.spyOn(process.stderr, "write").mockImplementation(capture);
  try {
    const program = new Command();
    program.exitOverride();
    registerExecCommands(program);
    await program.parseAsync(["exec", ...args], { from: "user" });
  } finally {
    stdout.mockRestore();
    stderr.mockRestore();
    process.chdir(previousDirectory);
  }
  const text = maskRoot(shown.join(""), root)
    .replace(/(\d{8}T\d{6}Z)-[0-9a-z]+(?:-\d+)?\.json/g, "$1-<random>.json")
    .replace(/(could not commit execution records): .*/g, "$1: <git error>");
  return `$ exec ${args.join(" ")}\n${text}exit ${process.exitCode}\n`;
}

async function runCommands(): Promise<string> {
  const by = ["--by", "worker"];
  const task = (id: string): string[] => ["--task", id, ...by];
  const reason = ["--msg", "reason"];
  const shown: string[] = [];
  for (const args of [
    ["status"],
    ["validate"],
    ["validate", "--records-only"],
    ["refresh"],
    ["complete", ...by],
    ["claim", ...task(REVIEW), "--owner", "DEV"],
    ["claim", ...task(DRAFT), "--owner", "PO"],
    ["claim", ...task(DRAFT), "--owner", "DEV", "--dry-run"],
    ["claim", ...task(DRAFT), "--owner", "DEV"],
    ["claim", ...task(DRAFT), "--owner", "DEV"],
    ["status"],
    ["block", ...task(DRAFT), ...reason],
    ["status", "--state", "blocked"],
    ["unblock", ...task(DRAFT), ...reason],
    ["complete", ...task(DRAFT)],
    ["complete", ...task(DRAFT)],
    ["reopen", ...task(DRAFT), ...reason],
    ["reopen", "--task", DRAFT, "--by", "owner", ...reason],
    ["claim", ...task(DRAFT), "--owner", "DEV"],
    ["release", ...task(DRAFT)],
    ["release", ...task(DRAFT)],
    ["claim", ...task(DRAFT), "--owner", "DEV"],
    ["block", ...task(DRAFT), ...reason],
    ["release", "--all-blocked", ...by],
    ["release", "--all-blocked", ...by],
    ["cancel", ...task(DRAFT), ...reason],
    ["cancel", ...task(DRAFT), ...reason],
    ["resume", "--task", REVIEW],
    ["resume"],
    ["queue", "status"],
    ["queue", "add", "q1", "--step", "exec run --register PJR-AAAA"],
    ["queue", "add", "q1", "--step", "exec run --register PJR-AAAA"],
    ["queue", "add", "q2", "--step", "unknown"],
    ["queue", "status", "q1"],
    ["status", "--state", "cancelled"],
    ["queue", "cancel", "q1", ...reason],
    ["stop"],
    ["validate", "--project", "absent"],
  ]) {
    // 同じ秒の event は乱数の順に並ぶため、コマンドごとに時刻を進める。
    vi.setSystemTime(Date.now() + 60_000);
    shown.push(await runExec(...args));
  }
  return shown.join("\n");
}

function charts(): string {
  return readdirSync(join(root, GENERATED))
    .filter((name) => name.startsWith("gantt-chart"))
    .sort()
    .map((name) => `--- ${name}\n${readFileSync(join(root, GENERATED, name), "utf8")}`)
    .join("\n");
}

const schedule: ScheduleIndex = {
  nodes: new Map(),
  files: [],
  start_date: null,
  calendar: {
    timezone: "UTC",
    workdays: new Set([1, 2, 3, 4, 5]),
    holidays: new Set(),
    work_hours_per_day: 1,
  },
  section_labels: {},
  file_start_dates: new Map(),
};

function progressInput(
  start: string | null,
  duration: number,
  counts: Partial<ProgressSummaryInput["stateCounts"]>,
  extra: Partial<ProgressSummaryInput> = {},
): ProgressSummaryInput {
  return {
    cpm: {
      schedule_path: "schedule",
      project_start_date: start,
      project_duration_days: duration,
      nodes: {
        T1: {
          id: "T1",
          kind: "task",
          duration_days: duration,
          es: 0,
          ef: duration,
          ls: 0,
          lf: duration,
          slack: 0,
          depends_on: [],
          schedule_file: "sch-track-demo.yaml",
        },
      },
      critical_path: [],
    },
    schedule,
    stateCounts: { todo: 0, doing: 0, blocked: 0, done: 0, cancelled: 0, ...counts },
    totalTaskCount: 4,
    readyCount: 2,
    nextTaskId: null,
    criticalDoingCount: 0,
    ...extra,
  };
}

// 判定の分岐をすべて通し、件数のある文は 1 件と複数の両方を出す。今日は 2026-06-03（水曜日）。
const PROGRESS: Record<string, ProgressSummaryInput> = {
  "no start date": progressInput(null, 5, { todo: 4 }),
  overdue: progressInput("2026-06-01", 1, { todo: 2, done: 2 }),
  "overdue, one left": progressInput("2026-06-01", 1, { todo: 1, done: 3 }),
  "started early": progressInput("2026-06-10", 5, { todo: 2, doing: 2 }),
  "started early, one": progressInput("2026-06-10", 5, { todo: 3, doing: 1 }),
  "not started": progressInput("2026-06-10", 5, { todo: 4 }),
  blocked: progressInput("2026-06-01", 10, { todo: 2, blocked: 2 }),
  "one blocked": progressInput("2026-06-01", 10, { todo: 3, blocked: 1 }),
  behind: progressInput("2026-06-01", 5, { todo: 4 }),
  "on track": progressInput("2026-06-01", 10, { todo: 2, done: 2 }),
  "on track, one ready": progressInput(
    "2026-06-01",
    10,
    { todo: 2, done: 2 },
    {
      readyCount: 1,
    },
  ),
  "critical path": progressInput(
    "2026-06-01",
    10,
    { doing: 2, done: 2 },
    {
      criticalDoingCount: 2,
    },
  ),
  "critical path, one": progressInput(
    "2026-06-01",
    10,
    { doing: 1, done: 2 },
    {
      criticalDoingCount: 1,
    },
  ),
};

function progressSummaries(locale: OutputLocale): string {
  return Object.entries(PROGRESS)
    .flatMap(([name, input]) =>
      [null, "T1"].map((nextTaskId) =>
        [
          `=== ${name}, next: ${nextTaskId}`,
          ...buildProgressSummaryLines({ ...input, nextTaskId }, locale),
        ].join("\n"),
      ),
    )
    .join("\n");
}

function expectNoJapanese(text: string): void {
  expect(text.split("\n").filter((line) => JAPANESE_RE.test(line))).toEqual([]);
}

// ja-*.snap は、文を表へ移す前の実装で作った。日本語の文面を意図して変えるとき以外は作り直さない。
describe("exec record and state output language", () => {
  it("keeps the Japanese charts and does not follow kata_locale", async () => {
    setLocale(undefined, { kata_locale: "en" });
    await runExec("refresh");

    await expect(charts()).toMatchFileSnapshot(`${GOLDEN}/ja-charts.snap`);
  });

  it("writes the charts in English", async () => {
    setLocale("en");
    await runExec("refresh");

    expectNoJapanese(charts());
    await expect(charts()).toMatchFileSnapshot(`${GOLDEN}/en-charts.snap`);
  });

  it.each([
    { from: "ja", to: "en" },
    { from: "en", to: "ja" },
  ] as const)("rewrites the $from charts in $to when a task is claimed", async ({ from, to }) => {
    setLocale(from);
    await runExec("refresh");
    setLocale(to);
    await runExec("claim", "--task", DRAFT, "--by", "worker", "--owner", "DEV");

    // claim は着手の前の状態で作り直すため、refresh の結果と一致する。
    await expect(charts()).toMatchFileSnapshot(`${GOLDEN}/${to}-charts.snap`);
  });

  it.each(LOCALES)("explains every progress judgement in %s", async (locale) => {
    const text = progressSummaries(locale);

    if (locale === "en") expectNoJapanese(text);
    await expect(text).toMatchFileSnapshot(`${GOLDEN}/${locale}-progress.snap`);
  });

  // 画面の表示は、表へ移す前からどの設定でも英語。日本語の文が混ざったら落とす。
  it.each(LOCALES)("shows the commands without Japanese in %s", async (locale) => {
    setLocale(locale);
    const shown = await runCommands();

    expectNoJapanese(shown);
    await expect(shown).toMatchFileSnapshot(`${GOLDEN}/screen.snap`);
  });

  it.each(LOCALES)("titles a chart without an explicit title in %s", (locale) => {
    const { cpm } = PROGRESS["on track"]!;
    const title = locale === "ja" ? "プロジェクトガントチャート" : "Project Gantt chart";
    const heading = locale === "ja" ? "# ガントチャート" : "# Gantt chart";
    const summary = {
      criticalPathTaskCount: 0,
      progressPercent: "0.0",
      doneTasks: "0/1",
      taskStateCounts: "todo=1",
      progressSummaryLines: [],
    };

    expect(buildGanttChartSvg(cpm, schedule, undefined, { locale })).toContain(
      `aria-label="${title}"`,
    );
    expect(buildGanttChartMarkdown(cpm, summary, { locale }).split("\n")[0]).toBe(heading);
  });
});
