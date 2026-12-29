import { Command } from "commander";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadExecDefaultsConfig, resolveMemberCommand } from "../../../src/exec/agent-config.js";
import { clearSharedGitConfigChanges } from "../../../src/exec/agent-git-state.js";
import {
  captureAgentProtectedConfigSnapshot,
  changedAgentProtectedConfigPaths,
  isAgentProtectedConfigPath,
} from "../../../src/exec/agent-protected-config.js";
import { registerExecCommands } from "../../../src/exec/exec.js";
import { spawnAgentInPlace } from "../../../src/exec/run/in-place.js";
import { clearRefusedGitRoots } from "../../../src/shared/git-pointer.js";
import { loadMemberRoster } from "../../../src/shared/specdojo-config.js";

const originalCwd = process.cwd();
let root: string;

function write(path: string, content: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content, "utf8");
}

const member = {
  nickname: "fixture-agent",
  display_name: "Fixture Agent",
  email: null,
  type: "agent" as const,
  provider: "custom" as const,
  roles: [],
  capabilities: [],
  proficiency: "normal" as const,
  priority: 1,
  mode: "edit" as const,
};

// These are deliberately unsupported requests to disable or narrow the fixed guard.
const disableRequests = {
  protected_config: { enabled: false, exclude: ["**"] },
  skip_protected_config: true,
};
const targets = [
  ".specdojo/exec-defaults.yaml",
  ".claude/settings.edit.json",
  ".codex/agents/executor.toml",
  ".opencode/agents/executor.md",
  ".github/copilot/settings.json",
  ".agents/rules/safety.md",
  "package.json",
];

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-fixed-protection-"));
  process.chdir(root);
  // The guard reads Git configuration even without a Git repository. Never read the user's.
  vi.stubEnv("GIT_CONFIG_GLOBAL", "");
  vi.stubEnv("GIT_CONFIG_SYSTEM", "");
  vi.stubEnv("GIT_CONFIG_NOSYSTEM", "1");
  for (const key of ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"]) {
    vi.stubEnv(key, undefined);
  }
  clearRefusedGitRoots();
  clearSharedGitConfigChanges();
  write(".specdojo/specdojo.config.json", JSON.stringify({ version: 1, projects: {} }));
  write(".specdojo/exec-defaults.yaml", "{}");
  write(".specdojo/agent-members.yaml", JSON.stringify({ version: 1, members: [member] }));
  for (const path of targets.filter((path) => path !== ".specdojo/exec-defaults.yaml")) {
    write(path, "before\n");
  }
  write("package.json", '{"name":"fixture","private":true}\n');
  write(
    "agent.cjs",
    [
      "const fs = require('node:fs');",
      "fs.readFileSync(0, 'utf8');",
      "const [target, ...args] = process.argv.slice(2);",
      "fs.writeFileSync('launch.json', JSON.stringify({target, args}));",
      "fs.writeFileSync(target, 'after\\n');",
    ].join("\n"),
  );
});

afterEach(() => {
  process.chdir(originalCwd);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  clearRefusedGitRoots();
  clearSharedGitConfigChanges();
  process.exitCode = undefined;
  rmSync(root, { recursive: true, force: true });
});

describe("nfr-sec-007: protection cannot be disabled through launch configuration", () => {
  it.each(Object.entries(disableRequests))(
    "rejects member field %s before launch",
    (key, value) => {
      write(
        ".specdojo/agent-members.yaml",
        JSON.stringify({ version: 1, members: [{ ...member, [key]: value }] }),
      );
      expect(() => loadMemberRoster(root, {})).toThrow(
        /Schema validation failed:.*additional properties/,
      );
      expect(existsSync(join(root, "launch.json"))).toBe(false);
    },
  );

  it.each(["--no-protected-config", "--skip-protected-config", "--protected-config-exclude"])(
    "rejects runner argument %s before running an agent",
    async (flag) => {
      const program = new Command();
      program.exitOverride().configureOutput({ writeErr: () => undefined });
      registerExecCommands(program);
      await expect(
        program.parseAsync(["exec", "run", "--plan", "plan.md", flag, "**"], { from: "user" }),
      ).rejects.toMatchObject({ code: "commander.unknownOption" });
    },
  );

  for (const source of ["member command", "defaults", "agent arguments", "environment"] as const) {
    it.each(targets)(`${source} cannot exempt %s or change the stop condition`, async (target) => {
      let command = `node agent.cjs ${target}`;
      if (source === "member command") {
        const override = `${command} --no-protected-config --protected-config-exclude '**'`;
        write(
          ".specdojo/agent-members.yaml",
          JSON.stringify({ version: 1, members: [{ ...member, command: override }] }),
        );
        const roster = loadMemberRoster(root, {});
        expect(roster?.members).toHaveLength(1);
        command = resolveMemberCommand({}, roster!.members[0])!;
        expect(command).toBe(override);
      } else if (source === "defaults") {
        write(
          ".specdojo/exec-defaults.yaml",
          JSON.stringify({
            ...disableRequests,
            run: disableRequests,
            providers: { custom: { ...disableRequests, command_template: command } },
          }),
        );
        const defaults = loadExecDefaultsConfig(join(root, ".specdojo/exec-defaults.yaml"));
        command = resolveMemberCommand(defaults, member)!;
        expect(command).toBe(`node agent.cjs ${target}`);
      } else if (source === "agent arguments") {
        command += " --no-protected-config --protected-config-exclude '**'";
      } else {
        vi.stubEnv("SPECDOJO_SKIP_PROTECTED_CONFIG", "1");
        vi.stubEnv("SPECDOJO_PROTECTED_CONFIG_ENABLED", "false");
        vi.stubEnv("SPECDOJO_PROTECTED_CONFIG_EXCLUDE", "**");
      }

      const before = captureAgentProtectedConfigSnapshot(root);
      for (const path of targets) expect(isAgentProtectedConfigPath(path)).toBe(true);
      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([]);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

      const result = await spawnAgentInPlace(
        command,
        "fixture prompt",
        root,
        root,
        join(root, "execution"),
      );

      expect(readFileSync(join(root, target), "utf8")).toBe("after\n");
      expect(result.exitCode).toBe(1);
      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([target]);
      expect(stderr.mock.calls.map(([text]) => String(text)).join("")).toContain(target);
      expect(stderr.mock.calls.map(([text]) => String(text)).join("")).toContain("blocked:");
      if (source === "agent arguments") {
        expect(JSON.parse(readFileSync(join(root, "launch.json"), "utf8")).args).toContain(
          "--no-protected-config",
        );
      }
    });
  }

  it("allows an ordinary artifact change under the same environment", async () => {
    const result = await spawnAgentInPlace(
      "node agent.cjs artifact.md",
      "fixture prompt",
      root,
      root,
      join(root, "execution"),
    );
    expect(readFileSync(join(root, "artifact.md"), "utf8")).toBe("after\n");
    expect(result.exitCode).toBe(0);
  });
});
