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
import { basename, dirname, join } from "node:path";
import { Command } from "commander";
import { dump } from "js-yaml";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatRegisterPushReport } from "../../../src/register/push-check.js";
import { registerRegisterCommands } from "../../../src/register/register.js";
import type { OutputLocale } from "../../../src/shared/output-locale.js";
import { maskRoot } from "../../helpers/mask-root.js";

// 登録簿の文書と画面の言語（PJR-67T3）。データはすべて ASCII にし、英語の設定で残る日本語が
// CLI の固定の文だけになるようにする。
const GOLDEN = "../../fixtures/register-locale";
const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/u;
const REGISTER = "controls/project-register";

let root: string;
let previousDirectory: string;
let previousExitCode: typeof process.exitCode;

beforeEach(() => {
  previousDirectory = process.cwd();
  previousExitCode = process.exitCode;
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-register-locale-")));
  vi.useFakeTimers({ now: new Date("2026-09-20T03:00:00Z"), toFake: ["Date"] });
  vi.stubEnv("SPECDOJO_PROJECT", "");
  vi.stubEnv("SPECDOJO_ACTOR", "");
});

afterEach(() => {
  process.chdir(previousDirectory);
  process.exitCode = previousExitCode;
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

function write(path: string, text: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text, "utf8");
}

function setLocale(locale: OutputLocale | undefined, extra: Record<string, unknown> = {}): void {
  const project = {
    execution_path: "execution",
    project_register_path: REGISTER,
    run: { register_date_timezone: "UTC" },
  };
  write(
    ".specdojo/specdojo.config.json",
    JSON.stringify({
      version: 1,
      ...extra,
      ...(locale ? { output_locale: locale } : {}),
      projects: { "prj-0001": project, "prj-0002": { ...project, project_register_path: "other" } },
    }),
  );
  mkdirSync(join(root, REGISTER), { recursive: true });
}

function ticket(
  id: string,
  title: string,
  fields: Record<string, unknown>,
  body = "",
  origin?: string,
): void {
  const specdojo = {
    id: `prj-0001:pjr-${id}-topic`,
    type: "project",
    status: "draft",
    item_type: "todo",
    item_status: "open",
    priority: "medium",
    owner: "DEV",
    registered_at: "2026-09-01T00:00:00Z",
    ...fields,
  };
  write(
    `${REGISTER}/pjr-${id}-topic.md`,
    `---\n${dump({ specdojo })}---\n\n# PJR-${id.toUpperCase()} ${title}\n\n## 1. Overview\n\nAbout ${id}.\n${body}`,
  );
  write(
    `${REGISTER}/events/pjr-${id}.yaml`,
    dump([
      {
        v: 1,
        id: `reg_${Buffer.from(id).toString("hex").padStart(32, "0")}`,
        ts: "2026-09-01T00:00:00Z",
        action: "add",
        actor: "SpecDojo",
        from_status: null,
        to_status: specdojo.item_status,
        reason: "item added",
        changes: [{ field: "status", from: "", to: specdojo.item_status }],
        ...(origin ? { origin_project: origin } : {}),
      },
    ]),
  );
}

const WORK_TABLE = `
## 2. Inputs

- First premise

## 3. Work items

| No  | Work  | Owner | State | Notes |
| --- | ----- | ----- | ----- | ----- |
| 1   | Build | DEV   | open  | -     |
`;

function writeItems(): void {
  ticket("wrk1", "Work with a table", { priority: "high" }, WORK_TABLE);
  ticket("wrk2", "Work without a table", { depends_on: ["PJR-WRK1"], due_on: "2026-09-30" });
  ticket("qst1", "Question", { item_type: "question", item_status: "waiting", owner: "PO" });
  ticket("rsk1", "Risk", { item_type: "risk" });
  ticket("def1", "Issue", { item_type: "issue" });
  ticket("chg1", "Change", { item_type: "change-request" });
  ticket("dec1", "Decision", { item_type: "decision", item_status: "decided" });
  ticket("hnd1", "Pending handoff", { item_type: "handoff" });
  ticket("ep01", "Epic", { item_type: "epic", track: "demo" });
  ticket("ep02", "Epic without children", { item_type: "epic", track: "later" });
  ticket("ch01", "Child", { derived_from: ["PJR-EP01"] });
  ticket("frn1", "From another project", {}, WORK_TABLE, "prj-0002");
}

// 画面の表示と終了コード。
async function runRegister(args: string[]): Promise<string> {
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
    registerRegisterCommands(program);
    for (const command of program.commands[0]!.commands) command.exitOverride();
    await program.parseAsync(["register", ...args], { from: "user" }).catch((error: unknown) => {
      if (!args.includes("--help")) throw error;
    });
  } finally {
    stdout.mockRestore();
    stderr.mockRestore();
  }
  return `$ register ${args.join(" ")}\n${maskRoot(shown.join(""), root)}exit ${process.exitCode}\n`;
}

function readViews(): string {
  return [`${REGISTER}/generated`, "controls/generated"]
    .flatMap((directory) =>
      readdirSync(join(root, directory))
        .sort()
        .map((name) => join(root, directory, name)),
    )
    .map((path) => `===== ${basename(path)}\n${readFileSync(path, "utf8")}`)
    .join("\n");
}

async function buildViews(): Promise<string> {
  const shown = await runRegister(["build", "--project", "prj-0001"]);
  expect(shown).toMatch(/exit 0\n$/);
  return `${shown}\n${readViews()}`;
}

function readTicket(id: string): string {
  return readFileSync(join(root, REGISTER, `pjr-${id}-topic.md`), "utf8");
}

async function runScreens(): Promise<string> {
  const project = ["--project", "prj-0001"];
  const screens = [
    await runRegister(["update", "--help"]),
    await runRegister(["close", ...project, "--id", "PJR-WRK1"]),
    await runRegister([
      "update",
      ...project,
      "--id",
      "PJR-WRK2",
      "--work-row",
      "1",
      "--work-memo",
      "x",
    ]),
    await runRegister([
      "update",
      ...project,
      "--id",
      "PJR-WRK1",
      "--work-row",
      "1",
      "--work-memo",
      "x",
    ]),
    await runRegister(["update", ...project, "--id", "PJR-WRK1", "--work-add", "Test it"]),
    readFileSync(join(root, REGISTER, "events/pjr-wrk1.yaml"), "utf8")
      .split("\n")
      .filter((line) => line.includes("row "))
      .join("\n"),
    await runRegister([
      ...["triage", ...project, "--id", "PJR-FRN1", "--note", "Due soon"],
      ...["--priority-proposal", "high"],
      ...["--created", "PJR-QST1:question", "--created", "PJR-HND1:handoff"],
    ]),
    readTicket("frn1"),
    formatRegisterPushReport(
      {
        branch: "project/x/register",
        registerPath: "docs/register",
        scope: ["docs/register", "ev"],
      },
      { scopeViolations: ["0123: src/a.ts"], shapeViolations: ["pjr-ab12.md: broken"] },
      (
        JSON.parse(readFileSync(join(root, ".specdojo/specdojo.config.json"), "utf8")) as {
          output_locale?: OutputLocale;
        }
      ).output_locale,
    ),
  ];
  return `${screens.join("\n")}\n`;
}

function expectNoJapanese(text: string): void {
  expect(text.split("\n").filter((line) => JAPANESE_RE.test(line))).toEqual([]);
}

// ja-*.snap は、文を表へ移す前の実装で作った。日本語の文面を意図して変えるとき以外は作り直さない。
describe("register views language", () => {
  it("keeps the Japanese views", async () => {
    setLocale(undefined);
    writeItems();

    await expect(await buildViews()).toMatchFileSnapshot(`${GOLDEN}/ja-views.snap`);
  });

  it("keeps the Japanese views of an empty register and does not follow kata_locale", async () => {
    setLocale(undefined, { kata_locale: "en" });

    await expect(await buildViews()).toMatchFileSnapshot(`${GOLDEN}/ja-empty.snap`);
  });

  it.each(["views", "empty"])("leaves no Japanese in English (%s)", async (name) => {
    setLocale("en");
    if (name === "views") writeItems();

    const output = await buildViews();

    expectNoJapanese(output);
    await expect(output).toMatchFileSnapshot(`${GOLDEN}/en-${name}.snap`);
  });

  it.each([
    { from: "ja", to: "en" },
    { from: "en", to: "ja" },
  ] as const)("regenerates $from views in $to", async ({ from, to }) => {
    setLocale(from);
    writeItems();
    await buildViews();
    setLocale(to);

    await expect(await buildViews()).toMatchFileSnapshot(`${GOLDEN}/${to}-views.snap`);
  });
});

describe("register screen language", () => {
  it("keeps the Japanese screens", async () => {
    setLocale(undefined);
    writeItems();

    await expect(await runScreens()).toMatchFileSnapshot(`${GOLDEN}/ja-screens.snap`);
  });

  it("leaves no Japanese in English", async () => {
    setLocale("en");
    writeItems();

    const output = await runScreens();

    expectNoJapanese(output);
    await expect(output).toMatchFileSnapshot(`${GOLDEN}/en-screens.snap`);
  });
});
