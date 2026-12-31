import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadExecDefaultsConfig, type ExecDefaultsConfig } from "../../../src/exec/agent-config.js";
import {
  autoSelectRegisterPipelineAgents,
  resolveRegisterPipelineCommand,
} from "../../../src/exec/run/register-core.js";
import { selectCandidates } from "../../../src/exec/run/shared.js";
import type { MemberRoster, ProjectMember } from "../../../src/shared/specdojo-config.js";
import { isProviderUnselected } from "../../../src/shared/exec-settings-files.js";

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function member(
  nickname: string,
  provider: ProjectMember["provider"],
  role: "executor" | "reporter" = "executor",
): ProjectMember {
  return {
    nickname,
    display_name: nickname,
    type: "agent",
    email: null,
    roles: [],
    provider,
    model: "model",
    capabilities: ["exec"],
    proficiency: "normal",
    stage_role: role,
    mode: role === "reporter" ? "report" : "edit",
    // 選んでいない provider のほうが優先順では先に来る。
    priority: provider === "codex" ? 1 : 2,
    ...(provider ? {} : { command: "own-agent" }),
  };
}

const roster: MemberRoster = {
  version: 1,
  members: [
    member("codex-executor", "codex"),
    member("claude-executor", "claude"),
    member("own-executor", undefined),
    member("codex-reporter", "codex", "reporter"),
    member("claude-reporter", "claude", "reporter"),
  ],
};

function defaults(selected?: ExecDefaultsConfig["auto_select_providers"]): ExecDefaultsConfig {
  return {
    ...(selected ? { auto_select_providers: selected } : {}),
    providers: {
      claude: { command_template: "claude --model {model}" },
      codex: { command_template: "codex --model {model}" },
    },
  };
}

function names(config: ExecDefaultsConfig): string[] {
  return selectCandidates(
    { capabilities: ["exec"], stage_role: "executor" },
    roster,
    "edit",
    undefined,
    config,
  ).map(({ nickname }) => nickname);
}

describe("auto_select_providers", () => {
  it("limits automatic selection to the listed providers", () => {
    expect(names(defaults(["claude"]))).toEqual(["claude-executor", "own-executor"]);
    expect(names(defaults([]))).toEqual(["own-executor"]);
  });

  it("keeps every provider selectable when omitted", () => {
    expect(names(defaults())[0]).toBe("codex-executor");
    expect(names(defaults())).toHaveLength(3);
  });

  it("applies to register runs without a route and still runs an agent named explicitly", () => {
    const config = defaults(["claude"]);

    const automatic = autoSelectRegisterPipelineAgents(roster, config);
    expect(automatic.executor.actor).toBe("claude-executor");
    expect(automatic.reporterCandidates.map(({ actor }) => actor)).toEqual(["claude-reporter"]);
    const named = resolveRegisterPipelineCommand(
      roster,
      { executorBy: "codex-executor", reporterBy: "codex-reporter" },
      config,
    );
    expect(named.executor.command).toBe("codex --model model");
  });

  it("names the setting when it leaves no agent", () => {
    expect(() => autoSelectRegisterPipelineAgents(roster, defaults(["opencode"]))).toThrow(
      "(auto_select_providers: [opencode])",
    );
  });

  it("rejects an unknown provider when the settings are loaded", () => {
    const dir = mkdtempSync(join(tmpdir(), "specdojo-auto-select-"));
    dirs.push(dir);
    const path = join(dir, "exec-defaults.yaml");
    writeFileSync(path, "auto_select_providers: [claud]\n");

    expect(() => loadExecDefaultsConfig(path)).toThrow("auto_select_providers");
  });
});

describe("isProviderUnselected", () => {
  function repo(defaultsText: string | undefined): string {
    const dir = mkdtempSync(join(tmpdir(), "specdojo-unselected-"));
    dirs.push(dir);
    mkdirSync(join(dir, ".specdojo"));
    writeFileSync(join(dir, ".specdojo/specdojo.config.json"), '{"version":1,"projects":{}}\n');
    writeFileSync(
      join(dir, ".specdojo/agent-members.yaml"),
      "version: 1\nmembers:\n  - nickname: a\n    provider: claude\n",
    );
    if (defaultsText !== undefined) {
      writeFileSync(join(dir, ".specdojo/exec-defaults.yaml"), defaultsText);
    }
    return dir;
  }

  it("follows the setting, then the roster, and stays quiet without settings", () => {
    const listed = repo("auto_select_providers: [codex]\n");
    expect(isProviderUnselected(listed, "codex")).toBe(false);
    expect(isProviderUnselected(listed, "claude")).toBe(true);
    const older = repo("providers: {}\n");
    expect(isProviderUnselected(older, "claude")).toBe(false);
    expect(isProviderUnselected(older, "codex")).toBe(true);
    expect(isProviderUnselected(repo(undefined), "codex")).toBe(false);
  });
});
