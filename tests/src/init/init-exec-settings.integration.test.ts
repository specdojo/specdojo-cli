// `init` が全 provider の実行の設定を置き、仕事の割り当てだけを選んだ provider に限ることと、
// 後から provider・親の検証を足す手順を、小さな一時リポジトリで確かめる。
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { load } from "js-yaml";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerConfigCommands } from "../../../src/commands/config.js";
import { orchestratorScriptProviders, runDoctorChecks } from "../../../src/doctor/doctor.js";
import { loadExecDefaultsConfig } from "../../../src/exec/agent-config.js";
import { resolveGradingPlanActor } from "../../../src/exec/agent-plan.js";
import { writeExecSettings } from "../../../src/init/exec-settings.js";
import { runInit, type InitOptions } from "../../../src/init/init.js";
import { runOrchestratorBrief, type BriefReport } from "../../../src/orchestrator/brief.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";
import { loadMemberRoster } from "../../../src/shared/specdojo-config.js";
import { detectProvidersInUse } from "../../../src/update/scaffold-drift.js";
import { buildValidator, formatErrors } from "../../helpers/schema.js";

const originalCwd = process.cwd();
const ROSTER = ".specdojo/agent-members.yaml";
const DEFAULTS = ".specdojo/exec-defaults.yaml";
const ALL = ["antigravity", "claude", "codex", "copilot", "opencode"];
const PROVIDER_FILES = [
  ".claude/agents/specdojo-orchestrator.md",
  ".specdojo/claude/settings.edit.json",
  ".codex/agents/codex-executor.toml",
  ".opencode/agents/specdojo-orchestrator.md",
  "opencode.json",
  ".github/agents/specdojo-orchestrator.md",
];

type Defaults = {
  auto_select_providers?: string[];
  routing?: Record<string, Record<string, string>>;
  providers: Record<string, unknown>;
  pipeline?: { parent_validations?: unknown[] };
};

let repo: string;
let shown: string[];
const validateDefaults = buildValidator("docs/specdojo/schemas/v1/exec-defaults.schema.yaml");

beforeEach(() => {
  repo = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-exec-settings-")));
  execFileSync("git", ["init", "--quiet"], { cwd: repo, env: gitEnvironment() });
  write("package.json", '{ "name": "fixture", "private": true }\n');
  process.chdir(repo);
  shown = [];
  const capture = (chunk: string | Uint8Array): boolean => {
    shown.push(String(chunk));
    return true;
  };
  vi.spyOn(process.stdout, "write").mockImplementation(capture);
  vi.spyOn(process.stderr, "write").mockImplementation(capture);
  vi.stubEnv("SPECDOJO_PROJECT", undefined);
  vi.stubEnv("LC_ALL", "en_US.UTF-8");
});

afterEach(() => {
  process.chdir(originalCwd);
  process.exitCode = undefined;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(repo, { recursive: true, force: true });
});

const read = (path: string): string => readFileSync(join(repo, path), "utf8");
function write(path: string, text: string): void {
  mkdirSync(join(repo, path, ".."), { recursive: true });
  writeFileSync(join(repo, path), text);
}
const defaults = (): Defaults => load(read(DEFAULTS)) as Defaults;
const rosterProviders = (): string[] =>
  [...new Set(loadMemberRoster(repo, {})!.members.map(({ provider }) => String(provider)))].sort();
const scripts = (): string[] =>
  Object.keys(
    (JSON.parse(read("package.json")) as { scripts?: Record<string, string> }).scripts ?? {},
  ).filter((name) => name.startsWith("orch:"));

async function scaffold(...args: string[]): Promise<void> {
  const program = new Command().exitOverride();
  registerConfigCommands(program);
  await program.parseAsync(["config", "scaffold", ...args], { from: "user" });
}

async function interactiveInit(provider: string, options: InitOptions = {}): Promise<void> {
  const answers = ["en", provider, "alice"];
  await runInit(options, {
    prompter: { question: () => Promise.resolve(answers.shift() ?? ""), close() {} },
  });
}

describe("a new repository", () => {
  it.each([
    ["interactive", "claude", () => interactiveInit("claude")],
    ["options", "codex", () => runInit({ yes: true, provider: "codex" })],
    ["options with --exec", "codex", () => runInit({ yes: true, provider: "codex", exec: true })],
  ])("gets every provider and assigns only the selected one: %s", async (_mode, provider, run) => {
    await run();

    for (const path of PROVIDER_FILES) expect(existsSync(join(repo, path)), path).toBe(true);
    expect(rosterProviders()).toEqual(ALL);
    const settings = defaults();
    expect(validateDefaults(settings), formatErrors(validateDefaults.errors)).toBe(true);
    expect(Object.keys(settings.providers).sort()).toEqual(ALL);
    expect(settings.auto_select_providers).toEqual([provider]);
    expect(settings.routing!.medium).toEqual({
      executor_by: `${provider}-executor`,
      reporter_by: `${provider}-reporter`,
      on_rate_limit: "stop",
    });
    expect(
      orchestratorScriptProviders(JSON.parse(read("package.json")) as Record<string, unknown>),
    ).toEqual([provider]);
  });

  it("shows no caution about missing settings and grades with the selected provider", async () => {
    await runInit({ yes: true, provider: "codex" });

    const brief = JSON.parse(await runOrchestratorBrief({ format: "json" })) as BriefReport;
    expect(brief.cautions.map(({ kind }) => kind)).not.toContain("missing-exec-settings");
    expect(resolveGradingPlanActor({})).toMatch(/^(?:luna|sol)-/u);
    expect(resolveGradingPlanActor({ by: "claude-review-executor" })).toMatch(/^sonnet-/u);
  });

  it("asks doctor only for the CLI of the selected provider", async () => {
    await runInit({ yes: true, provider: "codex" });
    const installed: Record<string, string> = { git: "git version 2.50.0", codex: "1.0.0" };

    const checks = runDoctorChecks(
      {},
      {
        run: (command, args) => (args[0] === "config" ? "value" : installed[command]),
        os: "linux",
        cwd: repo,
        insideContainer: false,
        nodeVersion: "24.0.0",
        orchestratorProviders: orchestratorScriptProviders(JSON.parse(read("package.json"))),
      },
    );

    expect(checks.find(({ name }) => name === "agent CLI")).toMatchObject({ status: "ok" });
  });

  it("assigns nothing for --provider none until the first provider is added", async () => {
    await runInit({ yes: true, provider: "none" });
    expect(rosterProviders()).toEqual(ALL);
    expect(defaults()).toMatchObject({ auto_select_providers: [] });
    expect(defaults().routing).toBeUndefined();
    expect(scripts()).toEqual([]);

    await scaffold("--provider", "claude");

    expect(process.exitCode).toBeUndefined();
    expect(defaults().auto_select_providers).toEqual(["claude"]);
    expect(defaults().routing!.hard).toMatchObject({ executor_by: "claude-expert-executor" });
    expect(scripts()).toContain("orch:opus");
  });
});

describe("a provider without a regular executor or reporter", () => {
  const member = (provider: string, stageRole: string, extra = {}) => ({
    nickname: `${provider}-${stageRole}`,
    type: "agent",
    provider,
    proficiency: "normal",
    stage_role: stageRole,
    mode: "edit",
    ...extra,
  });
  // codex に通常の reporter がいない原本を持つ package を作る。
  function writePackage(): void {
    write(
      "package/templates/init-exec-defaults.yaml",
      readFileSync(join(originalCwd, "templates/init-exec-defaults.yaml"), "utf8"),
    );
    const members = [
      member("claude", "executor"),
      member("claude", "reporter"),
      member("codex", "executor"),
      member("codex", "reporter", { proficiency: "expert" }),
    ];
    write("package/templates/init-agent-members.yaml", JSON.stringify({ version: 1, members }));
  }
  const settle = (providers: string[], locale: "ja" | "en") => {
    const options = { repoRoot: repo, packageRoot: join(repo, "package"), config: null };
    return writeExecSettings(providers, { ...options, locale, dryRun: false });
  };

  it("is left out of the assignments and shown with how to fix it", () => {
    writePackage();

    expect(settle(["claude", "codex"], "en")).toMatchObject({ executor: "claude-executor" });

    const output = shown.join("");
    expect(output).toContain("codex was left out of the assignments by difficulty");
    expect(output).toContain("no regular agent for: reporter.");
    expect(output).toContain("To give work to codex, add the missing agents");
    expect(output).not.toContain("claude was left out");
    expect(defaults().auto_select_providers).toEqual(["claude", "codex"]);
    expect(defaults().routing!.medium).toEqual({
      executor_by: "claude-executor",
      reporter_by: "claude-reporter",
      on_rate_limit: "stop",
    });
  });

  it("is shown in Japanese, and existing assignments are kept when it is added later", () => {
    writePackage();
    settle(["claude"], "ja");
    expect(shown.join("")).not.toContain("通常の agent の定義");
    const { routing } = defaults();

    settle(["codex"], "ja");

    const output = shown.join("");
    expect(output).toContain("codex は、名簿 .specdojo/agent-members.yaml に通常の agent の定義");
    expect(output).toContain("（reporter）");
    expect(output).toContain("すでにある割り当ては変えていません");
    expect(defaults().routing).toEqual(routing);
  });

  it("explains why init does not show the step to run an item", async () => {
    write(ROSTER, JSON.stringify({ version: 1, members: [member("claude", "executor")] }));

    await runInit({ yes: true, provider: "claude", outputLocale: "en" });

    expect(process.exitCode).toBeUndefined();
    const output = shown.join("");
    expect(output).toContain("claude was left out of the assignments by difficulty");
    expect(output).toContain("The next steps do not show how to run an item with an agent");
    expect(output).not.toContain("exec run --register");
    expect(defaults().routing).toBeUndefined();
  });

  it("is not mentioned when every definition is there", async () => {
    await runInit({ yes: true, provider: "claude", outputLocale: "en" });

    const output = shown.join("");
    expect(output).not.toContain("left out of the assignments");
    expect(output).not.toContain("do not show how to run an item");
    expect(output).toContain("exec run --register");
  });
});

describe("adding a provider later", () => {
  const edit = (path: string, from: string, to: string): void => {
    expect(read(path)).toContain(from);
    write(path, read(path).replace(from, to));
  };

  it.each([
    ["config scaffold --provider", () => scaffold("--provider", "codex")],
    ["init --exec --provider", () => runInit({ yes: true, exec: true, provider: "codex" })],
  ])("keeps edits and comments and adds only what is missing: %s", async (_name, add) => {
    await runInit({ yes: true, provider: "claude" });
    edit(ROSTER, "nickname: sonnet-executor\n", "nickname: sonnet-executor # my note\n");
    edit(DEFAULTS, "reporter_by: claude-reporter", "reporter_by: sonnet-reporter # my choice");
    const roster = read(ROSTER);

    await add();

    expect(process.exitCode).toBeUndefined();
    expect(read(ROSTER)).toBe(roster);
    expect(read(DEFAULTS)).toContain("reporter_by: sonnet-reporter # my choice");
    const settings = defaults();
    expect(settings.auto_select_providers).toEqual(["claude", "codex"]);
    expect(settings.routing!.hard).toEqual({
      executor_by: "claude-expert-executor",
      reporter_by: "sonnet-reporter",
      on_rate_limit: "wait",
      fallback_executor_by: "codex-expert-executor",
      fallback_reporter_by: "codex-reporter",
    });
    expect(validateDefaults(settings), formatErrors(validateDefaults.errors)).toBe(true);
    expect(() => loadExecDefaultsConfig(join(repo, DEFAULTS))).not.toThrow();
    expect(scripts()).toEqual(expect.arrayContaining(["orch:opus", "orch:sol"]));

    // もう一度流しても、三つ目を足しても、先に決まった代わりは変わらない。
    const text = read(DEFAULTS);
    await add();
    expect(read(DEFAULTS)).toBe(text);
    await scaffold("--provider", "copilot");
    expect(defaults().auto_select_providers).toEqual(["claude", "codex", "copilot"]);
    expect(defaults().routing).toEqual(settings.routing);
  });

  it("adds nothing with --dry-run and does not select with --files-only", async () => {
    await runInit({ yes: true, provider: "claude" });
    const before = [read(DEFAULTS), read("package.json")];

    await scaffold("--provider", "codex", "--dry-run");
    await scaffold("--provider", "codex", "--files-only");

    expect([read(DEFAULTS), read("package.json")]).toEqual(before);
    expect(shown.join("")).toContain("auto_select_providers");
  });

  it("stops without writing when the settings cannot be edited in place", async () => {
    await runInit({ yes: true, provider: "claude" });
    write(ROSTER, "version: 1\nmembers: [{ nickname: mine, provider: claude }]\n");
    edit(
      DEFAULTS,
      "auto_select_providers:\n  - claude\n",
      "auto_select_providers: &p\n  - claude\n",
    );
    const before = [read(ROSTER), read(DEFAULTS)];

    await scaffold("--provider", "codex");

    expect(process.exitCode).toBe(1);
    expect([read(ROSTER), read(DEFAULTS)]).toEqual(before);
    expect(shown.join("")).toContain("by hand");
  });

  it.each([
    ["broken YAML", ROSTER, "members: [\n"],
    ["an empty file", ROSTER, ""],
    ["a style that cannot be extended", DEFAULTS, "providers: { claude: {} }\n"],
  ])("stops init --exec before writing any file on %s", async (_name, path, text) => {
    await runInit({ yes: true, provider: "claude" });
    write(path, text);
    rmSync(join(repo, ".codex"), { recursive: true, force: true });
    const other = path === ROSTER ? DEFAULTS : ROSTER;
    const before = [read(other), read("package.json")];

    await expect(runInit({ yes: true, exec: true, provider: "codex" })).rejects.toThrow(path);

    expect(read(path)).toBe(text);
    expect([read(other), read("package.json")]).toEqual(before);
    expect(existsSync(join(repo, ".codex"))).toBe(false);
  });

  it("extends the older form, where the roster holds only the providers in use", async () => {
    const config = { version: 1, projects: {} };
    write(".specdojo/specdojo.config.json", `${JSON.stringify(config)}\n`);
    write(
      ROSTER,
      "version: 1\nmembers:\n  # mine\n  - nickname: my-executor\n    display_name: Mine\n" +
        "    type: agent\n    email: null\n    roles: []\n    provider: claude\n    model: sonnet\n" +
        "    capabilities: [exec]\n    proficiency: normal\n    priority: 1\n    stage_role: executor\n    mode: edit\n",
    );
    write(DEFAULTS, 'providers:\n  claude:\n    command_template: "claude --model {model}"\n');

    // 使っている provider を置き直しても、名簿と起動の設定は変わらない。
    const before = [read(ROSTER), read(DEFAULTS)];
    await scaffold("--provider", "claude");
    expect([read(ROSTER), read(DEFAULTS)]).toEqual(before);
    const packageRoot = originalCwd;
    expect(await detectProvidersInUse({ packageRoot, repoRoot: repo })).toEqual(["claude"]);

    await scaffold("--provider", "codex");

    expect(read(ROSTER)).toContain("  # mine\n  - nickname: my-executor");
    expect(rosterProviders()).toEqual(["claude", "codex"]);
    expect(defaults().auto_select_providers).toBeUndefined();
    expect(Object.keys(defaults().providers)).toEqual(["claude", "codex"]);
  });
});

describe("an existing repository", () => {
  beforeEach(() => {
    write(
      ".specdojo/specdojo.config.json",
      `${JSON.stringify({ version: 1, current_project: "app", projects: { app: { base_path: "docs/app" } } })}\n`,
    );
  });

  it("gets no execution settings or unselected providers without --exec", async () => {
    await runInit({ yes: true, provider: "claude" });

    expect(existsSync(join(repo, ROSTER))).toBe(false);
    expect(existsSync(join(repo, DEFAULTS))).toBe(false);
    expect(existsSync(join(repo, "opencode.json"))).toBe(false);
    expect(await detectProvidersInUse({ packageRoot: originalCwd, repoRoot: repo })).toEqual([
      "claude",
    ]);
  });

  it("gets every provider with --exec when it has no settings yet", async () => {
    await runInit({ yes: true, provider: "claude", exec: true });

    expect(rosterProviders()).toEqual(ALL);
    expect(existsSync(join(repo, "opencode.json"))).toBe(true);
    expect(defaults().auto_select_providers).toEqual(["claude"]);
  });

  it("only copies files with config scaffold when it has no settings yet", async () => {
    await scaffold("--provider", "claude");

    expect(existsSync(join(repo, ROSTER))).toBe(false);
    expect(shown.join("")).toContain("command_template");
  });
});

describe("config scaffold --parent-validations", () => {
  it("adds checks whose scripts were added after init and keeps configured ones", async () => {
    await runInit({ yes: true, provider: "claude" });
    expect(defaults().pipeline?.parent_validations).toBeUndefined();
    const manifest = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
    manifest.scripts["test:unit"] = "vitest run";
    write("package.json", JSON.stringify(manifest));

    await scaffold("--parent-validations");
    expect(defaults().pipeline?.parent_validations).toEqual(["test-unit"]);

    manifest.scripts["lint:md"] = "markdownlint";
    write("package.json", JSON.stringify(manifest));
    write(
      DEFAULTS,
      read(DEFAULTS).replace(
        "    - test-unit\n",
        "    - id: test-unit # mine\n      repo: project\n",
      ),
    );
    await scaffold("--parent-validations");
    expect(defaults().pipeline?.parent_validations).toEqual([
      { id: "test-unit", repo: "project" },
      "lint-md",
    ]);
    expect(read(DEFAULTS)).toContain("# mine");
  });

  it("reports missing settings instead of creating them", async () => {
    await scaffold("--parent-validations");

    expect(process.exitCode).toBe(1);
    expect(existsSync(join(repo, DEFAULTS))).toBe(false);
  });
});
