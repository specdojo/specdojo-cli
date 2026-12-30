import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { load } from "js-yaml";
import { Command } from "commander";
import { registerInitCommand } from "../../../src/commands/init.js";
import { registerConfigCommands } from "../../../src/commands/config.js";
import { collectInitAnswers, runInit, type InitPrompter } from "../../../src/init/init.js";
import { loadExecDefaultsConfig, resolveMemberCommand } from "../../../src/exec/agent-config.js";
import {
  loadMemberRoster,
  loadConfig,
  resolveAgentMember,
  type SpecDojoConfig,
} from "../../../src/shared/specdojo-config.js";

const originalCwd = process.cwd();

// 最初の質問の既定は端末の言語で決まるため、流す環境によらず英語にする。
beforeEach(() => {
  vi.stubEnv("LC_ALL", "en_US.UTF-8");
});

afterEach(() => {
  process.chdir(originalCwd);
  process.exitCode = undefined;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

function createRepo(prefix: string): string {
  const repo = mkdtempSync(join(tmpdir(), prefix));
  mkdirSync(join(repo, ".git"));
  writeFileSync(
    join(repo, "package.json"),
    `${JSON.stringify({ name: "fixture", private: true, scripts: {} }, null, 2)}\n`,
    "utf8",
  );
  return repo;
}

it("config init creates the first human member from the saved local nickname", async () => {
  const repo = createRepo("specdojo-init-saved-user-");
  try {
    process.chdir(repo);
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    mkdirSync(join(repo, ".specdojo"));
    writeFileSync(
      join(repo, ".specdojo/specdojo.config.json"),
      JSON.stringify({ version: 1, projects: {} }),
    );
    writeFileSync(
      join(repo, ".specdojo/specdojo.local.config.json"),
      JSON.stringify({ version: 1, user: { nickname: "alice" } }),
    );
    const program = new Command();
    registerConfigCommands(program);
    await program.parseAsync(["config", "init", "--project", "prj-1234", "--name", "Example"], {
      from: "user",
    });

    const loaded = loadConfig(repo);
    const roster = loadMemberRoster(repo, loaded.config!.projects["prj-1234"]);
    expect(roster?.members).toEqual([
      expect.objectContaining({ nickname: "alice", type: "human" }),
    ]);
    expect(loaded.userNickname).toBe("alice");
  } finally {
    process.chdir(originalCwd);
    rmSync(repo, { recursive: true, force: true });
  }
});

describe("specdojo init environment patterns", () => {
  it.each([
    { flags: {}, local: false, host: false, steps: "npx specdojo doctor\n" },
    { flags: { tmux: true }, local: true, host: false, steps: "npx specdojo doctor --tmux" },
    {
      flags: { devcontainer: true, devcontainerPreset: "minimal", tmux: false },
      local: false,
      host: false,
      steps: "npx specdojo doctor --devcontainer\n",
    },
    {
      flags: { devcontainer: true },
      local: false,
      host: true,
      steps: "npx specdojo doctor --devcontainer\n",
    },
  ])("writes the tmux script and next steps for $flags", async ({ flags, local, host, steps }) => {
    const repo = createRepo("specdojo-init-environment-");
    const output: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });
    try {
      process.chdir(repo);
      await runInit({ yes: true, provider: "none", ...flags });

      expect(existsSync(join(repo, ".specdojo/host/local-tmux.sh"))).toBe(local);
      expect(existsSync(join(repo, ".specdojo/host/devcontainer-tmux.sh"))).toBe(host);
      expect(output.join("")).toContain(steps);
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });
});

describe("specdojo init", () => {
  it("asks only language, provider and nickname in that order", async () => {
    const question = vi
      .fn()
      .mockResolvedValueOnce("en")
      .mockResolvedValueOnce("claude,codex")
      .mockResolvedValueOnce("alice");
    const close = vi.fn();
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    await expect(collectInitAnswers({}, { question, close })).resolves.toMatchObject({
      orchestratorOnly: true,
      providers: ["claude", "codex"],
      nickname: "alice",
    });
    expect(question).toHaveBeenCalledTimes(3);
    expect(question.mock.calls[0][0]).toMatch(/^Language/);
    expect(question.mock.calls[1][0]).toMatch(/^Orchestrator providers/);
    expect(question.mock.calls[2][0]).toMatch(/^Your nickname/);
    expect(close).toHaveBeenCalledOnce();
  });

  it("retries invalid providers and nicknames without asking other questions", async () => {
    const question = vi
      .fn()
      .mockResolvedValueOnce("en")
      .mockResolvedValueOnce("unknown")
      .mockResolvedValueOnce("none")
      .mockResolvedValueOnce("codex")
      .mockResolvedValueOnce("Alice!")
      .mockResolvedValueOnce("alice");
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    await expect(collectInitAnswers({}, { question, close() {} })).resolves.toMatchObject({
      nickname: "alice",
    });
    expect(question.mock.calls.map(([prompt]) => String(prompt).split(" ")[0])).toEqual([
      "Language",
      "Orchestrator",
      "Orchestrator",
      "Orchestrator",
      "Your",
      "Your",
    ]);
  });

  it("creates minimal markdownlint settings without lefthook and preserves them on rerun", async () => {
    const repo = createRepo("specdojo-init-markdownlint-");
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    try {
      process.chdir(repo);
      await runInit({ yes: true, provider: "none", dryRun: true });
      expect(existsSync(join(repo, ".markdownlint.yaml"))).toBe(false);
      await runInit({ yes: true, provider: "none" });
      expect(load(readFileSync(join(repo, ".markdownlint.yaml"), "utf8"))).toEqual({
        MD013: false,
        MD024: false,
        MD033: false,
        MD036: false,
        MD041: false,
        MD060: false,
      });
      writeFileSync(join(repo, ".markdownlint.yaml"), "MD013: true\n");
      await runInit({ yes: true, provider: "none" });
      expect(readFileSync(join(repo, ".markdownlint.yaml"), "utf8")).toBe("MD013: true\n");
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it.each([
    { preset: "minimal", answer: "", expected: false },
    { preset: "recommended", answer: "", expected: false },
    { preset: "full", answer: "", expected: false },
    { preset: "full", answer: "yes", expected: true },
  ])(
    "does not set up Slidev by default for $preset and accepts '$answer'",
    async ({ preset, answer, expected }) => {
      const prompts: string[] = [];
      const answers = ["", "", "", "", "", "", "", "", "yes", preset, "", "", answer];
      const prompter: InitPrompter = {
        async question(prompt) {
          prompts.push(prompt);
          return answers.shift() ?? "";
        },
        close() {},
      };
      await expect(collectInitAnswers({ project: "prj-0001" }, prompter)).resolves.toMatchObject({
        slidev: expected,
      });
      expect(prompts.at(-1)).toBe("Set up Slidev for kata (deprecated)? [y/N]: ");
    },
  );

  it.each([
    { flags: [], expected: false },
    { flags: ["--slidev"], expected: true },
    { flags: ["--devcontainer", "--devcontainer-preset", "minimal"], expected: false },
    { flags: ["--devcontainer", "--devcontainer-preset", "recommended"], expected: false },
    { flags: ["--devcontainer", "--devcontainer-preset", "full"], expected: false },
    { flags: ["--devcontainer", "--devcontainer-preset", "full", "--no-slidev"], expected: false },
    { flags: ["--devcontainer", "--devcontainer-preset", "full", "--slidev"], expected: true },
    { flags: ["--slidev", "--lefthook"], expected: true },
  ])("scaffolds Slidev only when selected by CLI flags $flags", async ({ flags, expected }) => {
    const repo = createRepo("specdojo-init-slidev-");
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const errors: string[] = [];
    vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
      errors.push(String(chunk));
      return true;
    });
    try {
      process.chdir(repo);
      const program = new Command();
      registerInitCommand(program);
      await program.parseAsync(["init", "--yes", "--provider", "none", ...flags], { from: "user" });
      expect(process.exitCode).toBeUndefined();
      expect(existsSync(join(repo, ".prettierrc"))).toBe(expected);
      const pkg = JSON.parse(readFileSync(join(repo, "package.json"), "utf8")) as {
        devDependencies?: Record<string, string>;
      };
      expect(!!pkg.devDependencies?.["@slidev/cli"]).toBe(expected);
      expect(errors.join("").includes("（--slidev）は非推奨")).toBe(expected);
      if (expected) {
        expect(load(readFileSync(join(repo, ".markdownlint-cli2.yaml"), "utf8"))).toMatchObject({
          config: { extends: ".markdownlintrc" },
          overrides: [{ combine: "merge", config: { MD025: false } }],
        });
        expect(readFileSync(join(repo, ".markdownlintignore"), "utf8")).toContain(
          "*-slidev-sample.md",
        );
      } else {
        expect(existsSync(join(repo, ".markdownlintignore"))).toBe(false);
      }
      expect(existsSync(join(repo, ".markdownlint.yaml"))).toBe(
        !expected && !flags.includes("--lefthook"),
      );
      if (flags.includes("--lefthook")) {
        expect(readFileSync(join(repo, ".markdownlintignore"), "utf8")).toContain(
          ".claude/agents/",
        );
      }
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("collects the interactive choices in the documented order without prompting for catalog", async () => {
    const answers = [
      "en",
      "prj-1234",
      "Example Project",
      "yes",
      "alice",
      "Alice",
      "claude,codex",
      "yes",
      "no",
      "no",
      "no",
    ];
    const prompts: string[] = [];
    let closed = false;
    const prompter: InitPrompter = {
      async question(prompt) {
        prompts.push(prompt);
        return answers.shift() ?? "";
      },
      close() {
        closed = true;
      },
    };

    await expect(collectInitAnswers({ project: "prj-0001" }, prompter)).resolves.toEqual({
      projectId: "prj-1234",
      projectName: "Example Project",
      kataLocale: "en",
      outputLocale: "en",
      register: true,
      nickname: "alice",
      displayName: "Alice",
      providers: ["claude", "codex"],
      exec: true,
      catalog: undefined,
      devcontainer: false,
      lefthook: false,
      slidev: false,
      tmux: false,
    });
    expect(prompts).toHaveLength(12);
    expect(prompts.some((prompt) => prompt.includes("Deliverables catalog"))).toBe(false);
    expect(closed).toBe(true);
  });

  it("preserves --catalog option in interactive mode without prompting", async () => {
    const answers = [
      "en",
      "prj-1234",
      "Example Project",
      "yes",
      "alice",
      "Alice",
      "codex",
      "no",
      "no",
      "no",
      "no",
    ];
    const prompts: string[] = [];
    let closed = false;
    const prompter: InitPrompter = {
      async question(prompt) {
        prompts.push(prompt);
        return answers.shift() ?? "";
      },
      close() {
        closed = true;
      },
    };

    await expect(
      collectInitAnswers({ project: "prj-0001", catalog: "small" }, prompter),
    ).resolves.toEqual({
      projectId: "prj-1234",
      projectName: "Example Project",
      kataLocale: "en",
      outputLocale: "en",
      register: true,
      nickname: "alice",
      displayName: "Alice",
      providers: ["codex"],
      exec: false,
      catalog: "small",
      devcontainer: false,
      lefthook: false,
      slidev: false,
      tmux: false,
    });
    expect(prompts).toHaveLength(12);
    expect(prompts.some((prompt) => prompt.includes("Deliverables catalog"))).toBe(false);
    expect(closed).toBe(true);
  });

  it("asks for a preset only after selecting a Dev Container and defaults to recommended", async () => {
    const answers = ["", "", "", "", "", "", "", "", "yes", "", "", "", ""];
    const prompts: string[] = [];
    const prompter: InitPrompter = {
      async question(prompt) {
        prompts.push(prompt);
        return answers.shift() ?? "";
      },
      close() {},
    };

    await expect(collectInitAnswers({ project: "prj-0001" }, prompter)).resolves.toMatchObject({
      devcontainer: true,
      devcontainerPreset: "recommended",
      tmux: true,
    });
    expect(prompts.at(-4)).toBe(
      "Dev Container preset (minimal, recommended, full) [recommended]: ",
    );
    expect(prompts.at(-3)).toBe("Keep agent sessions running with tmux (Dev Container)? [Y/n]: ");
    expect(prompts.at(-2)).toBe("Create Git hooks with lefthook? [y/N]: ");
    expect(prompts.at(-1)).toBe("Set up Slidev for kata (deprecated)? [y/N]: ");
    expect(prompts).toHaveLength(13);
  });

  it("interprets all Dev Container preset values and keeps none as a minimal alias", async () => {
    await expect(collectInitAnswers({ yes: true, devcontainer: true })).resolves.toMatchObject({
      devcontainer: true,
      devcontainerPreset: "recommended",
    });
    await expect(
      collectInitAnswers({ yes: true, devcontainer: true, devcontainerPreset: "none" }),
    ).resolves.toMatchObject({ devcontainerPreset: "minimal" });
    await expect(
      collectInitAnswers({ yes: true, devcontainer: true, devcontainerPreset: "minimal" }),
    ).resolves.toMatchObject({ devcontainerPreset: "minimal" });
    await expect(
      collectInitAnswers({ yes: true, devcontainer: true, devcontainerPreset: "full" }),
    ).resolves.toMatchObject({ devcontainerPreset: "full" });
    await expect(
      collectInitAnswers({ yes: true, devcontainerPreset: "recommended" }),
    ).rejects.toThrow("--devcontainer-preset requires --devcontainer");
    await expect(
      collectInitAnswers({ yes: true, devcontainer: true, devcontainerPreset: "large" }),
    ).rejects.toThrow("Must be minimal, recommended, full, or none");
  });

  it("accepts full and retries an invalid interactive preset", async () => {
    const answers = ["", "", "", "", "", "", "", "", "yes", "large", "full", ""];
    const prompts: string[] = [];
    const errors: string[] = [];
    vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
      errors.push(String(chunk));
      return true;
    });
    const prompter: InitPrompter = {
      async question(prompt) {
        prompts.push(prompt);
        return answers.shift() ?? "";
      },
      close() {},
    };

    await expect(collectInitAnswers({ project: "prj-0001" }, prompter)).resolves.toMatchObject({
      devcontainer: true,
      devcontainerPreset: "full",
    });
    expect(prompts.filter((prompt) => prompt.startsWith("Dev Container preset"))).toHaveLength(2);
    expect(errors.join("")).toContain("Must be minimal, recommended, full, or none");
  });

  it("retries only an invalid interactive question and keeps earlier answers", async () => {
    const answers = [
      "fr",
      "en",
      "project-1234",
      "prj-1234",
      "Example Project",
      "maybe",
      "yes",
      "Alice!",
      "alice",
      "Alice",
      "claud",
      "none",
      "yes",
      "codex",
      "later",
      "no",
      "no",
      "no",
    ];
    const prompts: string[] = [];
    const errors: string[] = [];
    let closed = false;
    vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
      errors.push(String(chunk));
      return true;
    });
    const prompter: InitPrompter = {
      async question(prompt) {
        prompts.push(prompt);
        return answers.shift() ?? "";
      },
      close() {
        closed = true;
      },
    };

    await expect(collectInitAnswers({ project: "prj-0001" }, prompter)).resolves.toEqual({
      projectId: "prj-1234",
      projectName: "Example Project",
      kataLocale: "en",
      outputLocale: "en",
      register: true,
      nickname: "alice",
      displayName: "Alice",
      providers: ["codex"],
      exec: true,
      catalog: undefined,
      devcontainer: false,
      lefthook: false,
      slidev: false,
      tmux: false,
    });
    expect(prompts.filter((prompt) => prompt.startsWith("Project ID"))).toHaveLength(2);
    expect(prompts.filter((prompt) => prompt.startsWith("Project name"))).toHaveLength(1);
    expect(prompts.slice(0, 2)).toEqual(["Language (ja / en) [en]: ", "Language (ja / en) [en]: "]);
    expect(prompts.filter((prompt) => /language/i.test(prompt))).toHaveLength(2);
    expect(errors.join("")).toContain("Answer ja or en: fr");
    expect(prompts.filter((prompt) => prompt.startsWith("Orchestrator providers"))).toHaveLength(3);
    expect(prompts.filter((prompt) => prompt.startsWith("Delegate work"))).toHaveLength(1);
    expect(prompts.filter((prompt) => prompt.startsWith("Create a Dev Container"))).toHaveLength(2);
    expect(prompts.some((prompt) => prompt.includes("Deliverables catalog"))).toBe(false);
    expect(errors.join("")).toContain("Available: claude, codex, opencode, copilot");
    expect(errors.join("")).toContain("--exec requires at least one --provider");
    expect(errors.join("")).toContain("Answer yes or no: later");
    expect(closed).toBe(true);
  });

  it.each([
    { options: {}, kata: "ja", output: undefined },
    { options: { kataLocale: "ja" }, kata: "ja", output: undefined },
    { options: { kataLocale: "en" }, kata: "en", output: "en" },
    { options: { kataLocale: "en", outputLocale: "ja" }, kata: "en", output: "ja" },
    { options: { outputLocale: "en" }, kata: "ja", output: "en" },
  ])("takes the languages from $options without prompting", async ({ options, kata, output }) => {
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);

    const answers = await collectInitAnswers({ yes: true, ...options });

    expect(answers.kataLocale).toBe(kata);
    expect(answers.outputLocale).toBe(output);
  });

  it("still rejects invalid non-interactive options", async () => {
    await expect(collectInitAnswers({ provider: "claud" })).rejects.toThrow(
      "Unknown provider: claud",
    );
    await expect(collectInitAnswers({ kataLocale: "fr" })).rejects.toThrow(
      'Invalid --kata-locale: kata_locale must be one of ja | en (got "fr")',
    );
    await expect(collectInitAnswers({ outputLocale: "fr" })).rejects.toThrow(
      'Invalid --output-locale: output_locale must be one of ja | en (got "fr")',
    );
    await expect(collectInitAnswers({ provider: "none", exec: true })).rejects.toThrow(
      "--exec requires at least one --provider",
    );
  });

  it("creates lefthook files only when explicitly selected", async () => {
    const repo = createRepo("specdojo-init-lefthook-");
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    try {
      process.chdir(repo);
      await runInit({ yes: true, provider: "codex", lefthook: true });

      expect(existsSync(join(repo, "lefthook.yml"))).toBe(true);
      expect(existsSync(join(repo, ".markdownlint.jsonc"))).toBe(false);
      expect(existsSync(join(repo, ".markdownlintrc"))).toBe(true);
      expect(load(readFileSync(join(repo, ".markdownlint-cli2.yaml"), "utf8"))).toEqual({
        config: { extends: ".markdownlintrc" },
      });
      expect(existsSync(join(repo, ".markdownlintignore"))).toBe(true);
      expect(existsSync(join(repo, "tools/install-lefthook.mjs"))).toBe(true);
      expect(existsSync(join(repo, "tools/specdojo-pre-commit.mjs"))).toBe(true);
      const packageJson = JSON.parse(readFileSync(join(repo, "package.json"), "utf8")) as {
        scripts: Record<string, string>;
      };
      expect(packageJson.scripts.prepare).toBe("node tools/install-lefthook.mjs");
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("creates a non-interactive exec-ready configuration and resolves its agents", async () => {
    const repo = createRepo("specdojo-init-");
    const output: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });
    try {
      process.chdir(repo);
      await runInit({
        yes: true,
        project: "prj-1234",
        name: "Example Project",
        nickname: "alice",
        displayName: "Alice",
        provider: "codex",
        exec: true,
      });

      const config = JSON.parse(
        readFileSync(join(repo, ".specdojo/specdojo.config.json"), "utf8"),
      ) as SpecDojoConfig;
      expect(config.projects["prj-1234"].members_path).toBe(
        "030-project-management/pm-members.yaml",
      );
      expect(config.agent_members_path).toBe(".specdojo/agent-members.yaml");
      expect(config.kata_locale).toBe("ja");
      expect(config.projects["prj-1234"].run?.worktree_base).toBe(`../${basename(repo)}-worktrees`);
      expect(
        existsSync(
          join(repo, "docs/ja/projects/prj-1234/controls/project-register/generated/pjr-index.md"),
        ),
      ).toBe(true);

      const roster = loadMemberRoster(repo, config.projects["prj-1234"]);
      const executor = resolveAgentMember(roster, "codex-executor");
      const reporter = resolveAgentMember(roster, "codex-reporter");
      const expertExecutor = resolveAgentMember(roster, "codex-expert-executor");
      const expertReviewer = resolveAgentMember(roster, "codex-expert-review-executor");
      expect(executor).toMatchObject({
        nickname: "luna-executor",
        model: "gpt-6-luna",
        stage_role: "executor",
        proficiency: "normal",
      });
      expect(reporter).toMatchObject({
        nickname: "luna-reporter",
        model: "gpt-6-luna",
        stage_role: "reporter",
      });
      expect(resolveAgentMember(roster, "codex-review-executor")).toMatchObject({
        nickname: "luna-review-executor",
        model: "gpt-6-luna",
        mode: "review",
      });
      expect(expertExecutor).toMatchObject({
        nickname: "sol-executor",
        model: "gpt-6.1-sol",
        mode: "edit",
        proficiency: "expert",
      });
      expect(expertReviewer).toMatchObject({
        nickname: "sol-review-executor",
        model: "gpt-6.1-sol",
        mode: "review",
        proficiency: "expert",
      });
      for (const name of ["agent-members", "exec-defaults"]) {
        expect(readFileSync(join(repo, `.specdojo/${name}.yaml`), "utf8").split("\n")[0]).toBe(
          `# yaml-language-server: $schema=https://docs.specdojo.org/schemas/v1/${name}.schema.yaml`,
        );
      }
      const rosterFile = load(readFileSync(join(repo, ".specdojo/agent-members.yaml"), "utf8")) as {
        members: Array<{ nickname: string; model?: string }>;
      };
      expect(rosterFile.members.some((member) => member.model?.includes("terra"))).toBe(false);

      const defaults = loadExecDefaultsConfig(join(repo, ".specdojo/exec-defaults.yaml"));
      expect(defaults.providers?.codex?.command_params?.by_proficiency?.frontier).toEqual({
        effort: "xhigh",
      });
      expect(defaults.pipeline?.parent_validations).toBeUndefined();
      expect(defaults.routing).toEqual({
        hard: {
          executor_by: "codex-expert-executor",
          reporter_by: "codex-reporter",
          on_rate_limit: "wait",
        },
        medium: {
          executor_by: "codex-executor",
          reporter_by: "codex-reporter",
          on_rate_limit: "stop",
        },
        easy: {
          executor_by: "codex-executor",
          reporter_by: "codex-reporter",
          on_rate_limit: "stop",
        },
      });
      expect(output.join("")).toContain(
        "pipeline.parent_validations を省きました: package.json に使える npm script がありません。",
      );
      expect(resolveMemberCommand(defaults, executor!)).toContain(
        '--model gpt-6-luna -c model_reasoning_effort="medium"',
      );
      expect(resolveMemberCommand(defaults, expertExecutor!)).toContain(
        '--model gpt-6.1-sol -c model_reasoning_effort="high"',
      );
      expect(resolveMemberCommand(defaults, expertReviewer!)).toContain("--model gpt-6.1-sol");
      expect(resolveMemberCommand(defaults, reporter!)).toContain(
        '--model gpt-6-luna -c model_reasoning_effort="medium"',
      );

      const packageJson = JSON.parse(readFileSync(join(repo, "package.json"), "utf8")) as {
        scripts: Record<string, string>;
      };
      expect(packageJson.scripts["orch:sol"]).toContain("-m gpt-6.1-sol");
      expect(packageJson.scripts["orch:luna"]).toContain("-m gpt-6-luna");
      expect(packageJson.scripts["orch:terra"]).toBeUndefined();
      expect(packageJson.scripts["orch:codex"]).toBeUndefined();
      expect(output.join("")).toContain(
        "npx specdojo exec run --register <id> --executor-by codex-executor --reporter-by codex-reporter",
      );
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("includes only parent validations backed by package.json scripts", async () => {
    const repo = createRepo("specdojo-init-validations-");
    writeFileSync(
      join(repo, "package.json"),
      `${JSON.stringify(
        {
          name: "fixture",
          private: true,
          scripts: { "lint:ts": "eslint .", "test:unit": "vitest run" },
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    const output: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });
    try {
      process.chdir(repo);
      await runInit({ yes: true, outputLocale: "en", provider: "codex", exec: true });

      const defaults = loadExecDefaultsConfig(join(repo, ".specdojo/exec-defaults.yaml"));
      expect(defaults.pipeline?.parent_validations).toEqual(["lint-ts", "test-unit"]);
      expect(output.join("")).toContain("Included parent validation: lint-ts (npm run lint:ts)");
      expect(output.join("")).toContain(
        'Skipped parent validation: lint-fm (package.json script "lint:fm" was not found)',
      );
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("does not write in dry-run mode and reports existing files as skipped", async () => {
    const repo = createRepo("specdojo-init-dry-");
    mkdirSync(join(repo, ".specdojo"));
    const config = '{"version":1,"output_locale":"en","projects":{"app":{}}}\n';
    writeFileSync(join(repo, ".specdojo/specdojo.config.json"), config, "utf8");
    const output: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });
    try {
      process.chdir(repo);
      const packageBefore = readFileSync(join(repo, "package.json"), "utf8");
      await runInit({ yes: true, provider: "codex", exec: true, slidev: true, dryRun: true });

      expect(readFileSync(join(repo, ".specdojo/specdojo.config.json"), "utf8")).toBe(config);
      expect(existsSync(join(repo, ".specdojo/agent-members.yaml"))).toBe(false);
      expect(existsSync(join(repo, ".gitignore"))).toBe(false);
      expect(existsSync(join(repo, ".prettierrc"))).toBe(false);
      expect(existsSync(join(repo, ".markdownlintignore"))).toBe(false);
      expect(readFileSync(join(repo, "package.json"), "utf8")).toBe(packageBefore);
      expect(output.join("")).toContain("Skipped (already exists): .specdojo/specdojo.config.json");
      expect(output.join("")).toContain("[dry-run] would write: .specdojo/agent-members.yaml");
      expect(existsSync(join(repo, ".markdownlint.yaml"))).toBe(false);
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("uses only the selected providers in the protected rosters", async () => {
    const repo = createRepo("specdojo-init-providers-");
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    try {
      process.chdir(repo);
      await runInit({ yes: true, provider: "claude,opencode,copilot", exec: true });

      const roster = load(readFileSync(join(repo, ".specdojo/agent-members.yaml"), "utf8")) as {
        members: Array<{ provider: string }>;
        aliases: Array<{ nickname: string; alias_of: string }>;
      };
      expect(new Set(roster.members.map((member) => member.provider))).toEqual(
        new Set(["claude", "opencode", "copilot"]),
      );
      // 選ばなかった provider（codex）の実体を指す別名は書かない。
      expect(roster.aliases).toEqual([
        { nickname: "claude-executor", alias_of: "sonnet-executor" },
        { nickname: "claude-review-executor", alias_of: "sonnet-review-executor" },
        { nickname: "claude-reporter", alias_of: "sonnet-reporter" },
        { nickname: "claude-expert-executor", alias_of: "opus-executor" },
        { nickname: "claude-expert-review-executor", alias_of: "opus-review-executor" },
        { nickname: "opencode-executor", alias_of: "gemma-executor" },
        { nickname: "opencode-review-executor", alias_of: "gemma-review-executor" },
        { nickname: "opencode-reporter", alias_of: "gemma-reporter" },
      ]);
      const loaded = loadMemberRoster(repo, {});
      const execDefaults = loadExecDefaultsConfig(join(repo, ".specdojo/exec-defaults.yaml"));
      expect(
        resolveMemberCommand(execDefaults, resolveAgentMember(loaded, "claude-reporter")!),
      ).toBe(
        "claude -p --verbose --agent claude-reporter --model sonnet --settings .specdojo/claude/settings.report.json",
      );
      expect(
        resolveMemberCommand(execDefaults, resolveAgentMember(loaded, "opencode-review-executor")!),
      ).toBe(
        "opencode run --agent opencode-review-executor --model ollama-local/gemma4:31b-mlx-work-64k",
      );
      const opencodeReporter = resolveAgentMember(loaded, "opencode-reporter");
      expect(opencodeReporter?.nickname).toBe("gemma-reporter");
      expect(opencodeReporter?.model).toBe("ollama-local/gemma4:26b-mlx-work-64k");
      expect(resolveMemberCommand(execDefaults, opencodeReporter!)).toBe(
        "opencode run --agent opencode-reporter --model ollama-local/gemma4:26b-mlx-work-64k",
      );
      const defaults = load(readFileSync(join(repo, ".specdojo/exec-defaults.yaml"), "utf8")) as {
        providers: Record<string, unknown>;
        routing: Record<string, Record<string, string>>;
      };
      expect(Object.keys(defaults.providers).sort()).toEqual(["claude", "copilot", "opencode"]);
      expect(defaults.routing).toMatchObject({
        hard: {
          executor_by: "claude-expert-executor",
          reporter_by: "claude-reporter",
          on_rate_limit: "wait",
          // opencode には expert の段がないため、hard の代替も normal の別名を使う。
          fallback_executor_by: "opencode-executor",
          fallback_reporter_by: "opencode-reporter",
        },
        medium: {
          executor_by: "opencode-executor",
          reporter_by: "opencode-reporter",
          on_rate_limit: "fallback",
          fallback_executor_by: "copilot-executor",
          fallback_reporter_by: "copilot-reporter",
        },
      });
      // 振り分けの表（medium）の reporter が 26b-mlx-work-64k の実体を指すことを確かめる。
      const mediumReporter = resolveAgentMember(loaded, defaults.routing.medium.reporter_by);
      expect(mediumReporter?.nickname).toBe("gemma-reporter");
      expect(mediumReporter?.model).toBe("ollama-local/gemma4:26b-mlx-work-64k");
      expect(existsSync(join(repo, ".github/agents/specdojo-orchestrator.md"))).toBe(true);
      expect(existsSync(join(repo, ".specdojo/claude/settings.orchestrator.json"))).toBe(true);
      expect(existsSync(join(repo, "opencode.json"))).toBe(true);
      const initializedPackage = JSON.parse(readFileSync(join(repo, "package.json"), "utf8")) as {
        scripts: Record<string, string>;
      };
      expect(initializedPackage.scripts["orch:opus"]).toContain(
        "--settings .specdojo/claude/settings.orchestrator.json",
      );
      expect(initializedPackage.scripts["orch:opus"]).not.toContain(
        "--settings .specdojo/claude/settings.edit.json",
      );
      for (const model of ["opus", "sonnet"]) {
        expect(initializedPackage.scripts[`orch:${model}:attach`]).toContain(
          "specdojo orchestrator attach --provider claude",
        );
      }
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("initializes Antigravity repository settings, members, and role commands", async () => {
    const repo = createRepo("specdojo-init-antigravity-");
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    try {
      process.chdir(repo);
      await runInit({ yes: true, provider: "antigravity", exec: true });
      const roster = loadMemberRoster(repo, {});
      const defaults = loadExecDefaultsConfig(join(repo, ".specdojo/exec-defaults.yaml"));
      for (const [name, nickname, role, model] of [
        ["agy-executor", "neon-executor", "edit", "gemini-4-neon-medium"],
        ["agy-review-executor", "neon-review-executor", "review", "gemini-4-neon-medium"],
        ["agy-expert-executor", "carbon-executor", "edit", "gemini-4-carbon-high"],
        [
          "agy-expert-review-executor",
          "carbon-review-executor",
          "review",
          "gemini-4-carbon-medium",
        ],
        ["agy-reporter", "hydrogen-reporter", "report", "gemini-4-hydrogen-medium"],
      ] as const) {
        const member = resolveAgentMember(roster, name);
        expect(member).toMatchObject({
          nickname,
          provider: "antigravity",
          model,
        });
        const command = resolveMemberCommand(defaults, member!);
        expect(command).toContain(`agent launch --provider antigravity --role ${role}`);
        expect(command).toContain(`--model ${model}`);
        expect(existsSync(join(repo, `.specdojo/antigravity/settings.${role}.json`))).toBe(true);
      }
      expect(defaults.routing).toEqual({
        hard: {
          executor_by: "agy-expert-executor",
          reporter_by: "agy-reporter",
          on_rate_limit: "wait",
        },
        medium: {
          executor_by: "agy-executor",
          reporter_by: "agy-reporter",
          on_rate_limit: "stop",
        },
        easy: {
          executor_by: "agy-executor",
          reporter_by: "agy-reporter",
          on_rate_limit: "stop",
        },
      });
      const packageJson = JSON.parse(readFileSync(join(repo, "package.json"), "utf8")) as {
        scripts: Record<string, string>;
      };
      expect(packageJson.scripts["orch:agy"]).toContain("--model gemini-pro-orchestrator");
      expect(packageJson.scripts["orch:agy-neon"]).toContain(
        "--model gemini-pro-orchestrator-neon",
      );
      expect(packageJson.scripts["orch:flash"]).toBeUndefined();
      expect(packageJson.scripts["orch:argon"]).toBeUndefined();
      expect(existsSync(join(repo, ".specdojo/antigravity/settings.global.json"))).toBe(false);
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("recommends the Opus orchestrator for Claude", async () => {
    const repo = createRepo("specdojo-init-claude-next-step-");
    const output: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });
    try {
      process.chdir(repo);
      await runInit({ yes: true, outputLocale: "en", provider: "claude", dryRun: true });

      expect(output.join("")).toContain("Run npm run orch:opus");
      expect(output.join("")).not.toContain("Run npm run orch:sonnet");
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it.each(["en", "ja"])(
    "shows a command that works without a package.json (%s)",
    async (outputLocale) => {
      const repo = createRepo("specdojo-init-no-package-");
      rmSync(join(repo, "package.json"), { force: true });
      const output: string[] = [];
      vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
        output.push(String(chunk));
        return true;
      });
      try {
        process.chdir(repo);
        await runInit({ yes: true, outputLocale, provider: "claude", dryRun: true });

        const guidance = output.join("");
        expect(guidance).toContain("npx specdojo orchestrator launch --provider claude -- ");
        expect(guidance).not.toContain("npm run orch:");
      } finally {
        process.chdir(originalCwd);
        rmSync(repo, { recursive: true, force: true });
      }
    },
  );

  it.each([
    ["codex", "orch:sol", "orch:codex"],
    ["antigravity", "orch:agy", "orch:flash"],
  ])("recommends the model-family orchestrator for %s", async (provider, expected, legacy) => {
    const repo = createRepo(`specdojo-init-${provider}-next-step-`);
    const output: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });
    try {
      process.chdir(repo);
      await runInit({ yes: true, outputLocale: "en", provider, dryRun: true });

      expect(output.join("")).toContain(`Run npm run ${expected}`);
      expect(output.join("")).not.toContain(`Run npm run ${legacy}`);
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("passes --workspace-name to Dev Container scaffolding", async () => {
    const repo = createRepo("specdojo-init-devcontainer-");
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    try {
      process.chdir(repo);
      await runInit({
        yes: true,
        provider: "codex",
        devcontainer: true,
        workspaceName: "stable-workspace",
      });

      const devcontainer = JSON.parse(
        readFileSync(join(repo, ".devcontainer/devcontainer.json"), "utf8"),
      ) as {
        workspaceMount: string;
        workspaceFolder: string;
        features?: Record<string, { packages?: string }>;
        mounts?: string[];
      };
      expect(devcontainer.workspaceMount).toContain("target=/workspaces/stable-workspace,");
      expect(devcontainer.workspaceFolder).toBe(
        "/workspaces/stable-workspace/${localWorkspaceFolderBasename}",
      );
      expect(
        devcontainer.features?.["ghcr.io/rocker-org/devcontainer-features/apt-packages:1"]
          ?.packages,
      ).toContain("tmux");
      expect(
        devcontainer.features?.["ghcr.io/rocker-org/devcontainer-features/apt-packages:1"]
          ?.packages,
      ).toContain("vim-nox");
      expect(
        devcontainer.features?.["ghcr.io/rocker-org/devcontainer-features/apt-packages:1"]
          ?.packages,
      ).toContain("gh");
      const worktreeDir = `/workspaces/stable-workspace/${basename(repo)}-worktrees`;
      expect(devcontainer.mounts).toEqual(
        expect.arrayContaining([
          expect.stringMatching(
            /^source=.+-specdojo-gh,target=\/home\/node\/\.config\/gh,type=volume$/,
          ),
          // init writes run.worktree_base as ../<repository>-worktrees.
          expect.stringMatching(
            new RegExp(`^source=.+-specdojo-worktrees,target=${worktreeDir},type=volume$`, "u"),
          ),
          expect.stringMatching(
            /^source=.+-specdojo-node-modules,target=\/workspaces\/stable-workspace\/\$\{localWorkspaceFolderBasename\}\/node_modules,type=volume$/,
          ),
        ]),
      );
      const postCreate = readFileSync(join(repo, ".devcontainer/post-create.sh"), "utf8");
      expect(postCreate).toContain(`WORKTREE_DIR="${worktreeDir}"`);
      expect(postCreate).toContain("npm ci --no-audit --no-fund");
      expect(existsSync(join(repo, ".devcontainer/vim/vimrc"))).toBe(true);
      expect(existsSync(join(repo, ".devcontainer/emacs/init.el"))).toBe(true);
      const extensions = JSON.parse(
        readFileSync(join(repo, ".vscode/extensions.json"), "utf8"),
      ) as { recommendations: string[] };
      expect(extensions.recommendations).toContain("openai.chatgpt");
      expect(extensions.recommendations).toContain("davidanson.vscode-markdownlint");
      expect(existsSync(join(repo, ".devcontainer/remote-host/specdojo-tmux.sh.sample"))).toBe(
        true,
      );
      expect(existsSync(join(repo, ".devcontainer/remote-host/ssh-config.sample"))).toBe(true);
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("creates a deliverables catalog when --catalog is passed, and guides later addition when omitted", async () => {
    const repoWithCatalog = createRepo("specdojo-init-catalog-");
    const outputWithCatalog: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      outputWithCatalog.push(String(chunk));
      return true;
    });
    try {
      process.chdir(repoWithCatalog);
      await runInit({
        yes: true,
        project: "prj-1234",
        name: "Example Project",
        outputLocale: "en",
        provider: "codex",
        catalog: "small",
      });

      const config = JSON.parse(
        readFileSync(join(repoWithCatalog, ".specdojo/specdojo.config.json"), "utf8"),
      ) as SpecDojoConfig;
      expect(config.projects["prj-1234"].catalog_path).toBe("010-deliverables-catalog");
      expect(
        existsSync(
          join(
            repoWithCatalog,
            "docs/ja/projects/prj-1234/010-deliverables-catalog/dct-index.yaml",
          ),
        ),
      ).toBe(true);
      expect(outputWithCatalog.join("")).not.toContain("When you start creating deliverables");
      expect(outputWithCatalog.join("")).toContain(
        "npx specdojo catalog scaffold --project prj-1234 --size small --domain business-model --var TERM=",
      );
    } finally {
      process.chdir(originalCwd);
      rmSync(repoWithCatalog, { recursive: true, force: true });
    }

    const repoWithoutCatalog = createRepo("specdojo-init-nocatalog-");
    const outputWithoutCatalog: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      outputWithoutCatalog.push(String(chunk));
      return true;
    });
    try {
      process.chdir(repoWithoutCatalog);
      await runInit({
        yes: true,
        project: "prj-1234",
        name: "Example Project",
        outputLocale: "en",
        provider: "codex",
      });

      const config = JSON.parse(
        readFileSync(join(repoWithoutCatalog, ".specdojo/specdojo.config.json"), "utf8"),
      ) as SpecDojoConfig;
      expect(config.projects["prj-1234"].catalog_path).toBeUndefined();
      expect(
        existsSync(join(repoWithoutCatalog, "docs/ja/projects/prj-1234/010-deliverables-catalog")),
      ).toBe(false);
      expect(outputWithoutCatalog.join("")).toContain(
        "When you start creating deliverables, configure catalog_path in .specdojo/specdojo.config.json and run npx specdojo catalog scaffold",
      );
    } finally {
      process.chdir(originalCwd);
      rmSync(repoWithoutCatalog, { recursive: true, force: true });
    }
  });

  it("does not pick up existing settings or leak when parent directory contains .specdojo or lefthook.yml", async () => {
    const parentDir = mkdtempSync(join(tmpdir(), "specdojo-fake-tmp-"));
    const repo = join(parentDir, "child-repo");
    mkdirSync(repo);
    mkdirSync(join(repo, ".git"));
    writeFileSync(
      join(repo, "package.json"),
      `${JSON.stringify({ name: "fixture", private: true, scripts: {} }, null, 2)}\n`,
      "utf8",
    );

    mkdirSync(join(parentDir, ".specdojo"));
    writeFileSync(
      join(parentDir, ".specdojo", "specdojo.config.json"),
      JSON.stringify({ version: 1, projects: { parent: {} } }),
      "utf8",
    );
    writeFileSync(join(parentDir, "lefthook.yml"), "pre-commit:\n  commands: {}\n", "utf8");
    writeFileSync(join(parentDir, ".markdownlint.yaml"), "MD013: true\n", "utf8");

    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    try {
      process.chdir(repo);
      await runInit({ yes: true, provider: "none" });

      expect(existsSync(join(repo, ".specdojo", "specdojo.config.json"))).toBe(true);
      expect(existsSync(join(repo, ".markdownlint.yaml"))).toBe(true);

      const parentConfig = JSON.parse(
        readFileSync(join(parentDir, ".specdojo", "specdojo.config.json"), "utf8"),
      ) as SpecDojoConfig;
      expect(parentConfig.projects["parent"]).toBeDefined();
      expect(parentConfig.projects["prj-0001"]).toBeUndefined();
    } finally {
      process.chdir(originalCwd);
      rmSync(parentDir, { recursive: true, force: true });
    }
  });
});
