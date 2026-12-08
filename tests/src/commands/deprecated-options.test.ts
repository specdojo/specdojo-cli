import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MockInstance } from "vitest";
import { spawnSync } from "node:child_process";
import type * as ChildProcessModule from "node:child_process";
import type { SpecDojoConfig } from "../../../src/shared/specdojo-config.js";
import type * as SpecDojoConfigModule from "../../../src/shared/specdojo-config.js";

vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof ChildProcessModule>()),
  spawnSync: vi.fn(),
}));
vi.mock("../../../src/shared/specdojo-config.js", async (importOriginal) => ({
  ...(await importOriginal<typeof SpecDojoConfigModule>()),
  loadConfig: vi.fn(),
  loadEnv: vi.fn(),
}));

const config: SpecDojoConfig = {
  version: 1,
  projects: {
    "prj-test": {
      base_path: "docs/ja/projects/prj-test",
      schedule_path: "schedule",
      execution_path: "execution",
      catalog_path: "catalog",
      project_register_path: "register",
    },
  },
};

let stderr: MockInstance<typeof process.stderr.write>;

function stderrText(): string {
  return stderr.mock.calls.map((call) => String(call[0])).join("");
}

// 警告はプロセスごとに 1 回なので、テストごとにモジュールを読み直して数え直す。
beforeEach(() => {
  vi.resetModules();
  vi.mocked(spawnSync).mockReturnValue({ status: 0 } as ReturnType<typeof spawnSync>);
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
  vi.spyOn(process, "exit").mockImplementation(((code?: number) => {
    throw new Error(`process.exit called with ${String(code)}`);
  }) as never);
  process.exitCode = undefined;
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  process.exitCode = undefined;
});

async function runBuild(...args: string[]): Promise<void> {
  const specdojoConfig = await import("../../../src/shared/specdojo-config.js");
  vi.mocked(specdojoConfig.loadConfig).mockReturnValue({
    config,
    configPath: "specdojo.config.json",
  });
  const { registerBuildCommand } = await import("../../../src/commands/build.js");
  const program = new Command().exitOverride().configureOutput({ writeErr: () => {} });
  registerBuildCommand(program);
  program.parse(["build", "--project", "prj-test", "--dry-run", ...args], { from: "user" });
}

async function runGradeRun(...args: string[]): Promise<{
  executePlan: ReturnType<typeof vi.fn>;
  resolveActor: ReturnType<typeof vi.fn>;
}> {
  const { registerGradeCommand } = await import("../../../src/grade/grade.js");
  const executePlan = vi.fn();
  const resolveActor = vi.fn().mockReturnValue("grader");
  const program = new Command().exitOverride().configureOutput({ writeErr: () => {} });
  registerGradeCommand(program, { executePlan, resolveActor });
  await program.parseAsync(["grade", "run", "--target", "kata", "--run-id", "x", ...args], {
    from: "user",
  });
  return { executePlan, resolveActor };
}

async function runExecRun(...args: string[]): Promise<void> {
  const { registerRunCommand } = await import("../../../src/exec/run/register-command.js");
  const program = new Command().exitOverride().configureOutput({ writeErr: () => {} });
  registerRunCommand(program.command("exec"));
  await program.parseAsync(["exec", "run", ...args], { from: "user" });
}

describe("exec run --agent-config", () => {
  it("warns with the --exec-defaults replacement", async () => {
    await runExecRun("--agent-config", "custom.yaml");

    expect(stderrText()).toContain(
      "WARN: exec run --agent-config is deprecated. Use --exec-defaults instead (e.g. `specdojo exec run --exec-defaults .specdojo/exec-defaults.yaml ...`). --exec-defaults takes precedence when both are given.",
    );
  });

  it("does not warn for --exec-defaults", async () => {
    await runExecRun("--exec-defaults", "custom.yaml");

    expect(stderrText()).not.toContain("deprecated");
  });

  it("keeps --exec-defaults ahead of --agent-config and still accepts the alias", async () => {
    const { resolveExecDefaultsPath } = await import("../../../src/exec/run/shared.js");

    expect(
      resolveExecDefaultsPath({ execDefaults: "new.yaml", agentConfig: "old.yaml" }, "s.yaml"),
    ).toBe("new.yaml");
    expect(resolveExecDefaultsPath({ agentConfig: "old.yaml" }, "s.yaml")).toBe("old.yaml");
  });
});

describe("build --scope", () => {
  it("warns with the --only replacement for a category", async () => {
    await runBuild("--scope", "catalog");

    expect(stderrText()).toContain(
      "WARN: build --scope is deprecated. Use --only instead (e.g. `specdojo build --only catalog`).",
    );
  });

  it("warns to omit the option for --scope all", async () => {
    await runBuild("--scope", "all");

    expect(stderrText()).toContain(
      "WARN: build --scope is deprecated. Omit --scope to run every default step (e.g. `specdojo build`).",
    );
  });

  it("does not warn for --only or the default build", async () => {
    await runBuild("--only", "catalog");
    await runBuild();

    expect(stderrText()).not.toContain("deprecated");
  });
});

describe("grade run --stage-1-executor", () => {
  it("warns with the --by replacement", async () => {
    await runGradeRun("--stage-1-executor", "grader", "--stages", "2");

    expect(stderrText()).toContain(
      "WARN: grade run --stage-1-executor is deprecated. Use --by instead (e.g. `specdojo grade run --by <nickname> ...`).",
    );
  });

  it("does not warn for --by", async () => {
    await runGradeRun("--by", "grader", "--stages", "2");

    expect(stderrText()).not.toContain("deprecated");
  });

  it("still rejects both executor options without exiting the process", async () => {
    const { executePlan, resolveActor } = await runGradeRun(
      "--by",
      "grader",
      "--stage-1-executor",
      "grader",
    );

    expect(stderrText()).toContain("Use either --by or --stage-1-executor");
    expect(process.exitCode).toBe(1);
    expect(process.exit).not.toHaveBeenCalled();
    expect(resolveActor).not.toHaveBeenCalled();
    expect(executePlan).not.toHaveBeenCalled();
  });
});

describe("init --devcontainer-preset", () => {
  it.each(["none", "-"])("warns that %s is replaced by minimal", async (preset) => {
    const { collectInitAnswers } = await import("../../../src/init/init.js");

    await expect(
      collectInitAnswers({ yes: true, devcontainer: true, devcontainerPreset: preset }),
    ).resolves.toMatchObject({ devcontainerPreset: "minimal" });
    expect(stderrText()).toContain(
      `WARN: init --devcontainer-preset ${preset} is deprecated. Use --devcontainer-preset minimal instead (e.g. \`specdojo init --devcontainer --devcontainer-preset minimal\`).`,
    );
  });

  it("does not warn for minimal", async () => {
    const { collectInitAnswers } = await import("../../../src/init/init.js");

    await collectInitAnswers({ yes: true, devcontainer: true, devcontainerPreset: "minimal" });

    expect(stderrText()).not.toContain("deprecated");
  });
});
