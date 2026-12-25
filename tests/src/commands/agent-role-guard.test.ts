import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createProgram } from "../../../src/commands/cli-program.js";
import {
  AGENT_ROLE_ENV,
  agentAllowedCommands,
  agentRoleRefusal,
  installAgentRoleGuard,
} from "../../../src/shared/agent-role.js";
import { commandPath } from "../../../src/shared/command-stability.js";

const agent = { [AGENT_ROLE_ENV]: "executor" };

/** action を持つコマンドの経路をすべて返す。 */
function actionCommandPaths(program: Command): string[] {
  const paths: string[] = [];
  const visit = (command: Command): void => {
    for (const child of command.commands) {
      if (child.commands.length === 0) paths.push(commandPath(child));
      visit(child);
    }
  };
  visit(program);
  return paths;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("agent role guard (PJR-0ETK)", () => {
  it.each([
    "register add",
    "register close",
    "register reject",
    "register start",
    "register review",
    "register update",
    "register branch-push",
    "register branch-merge",
    "exec run",
    "exec resume",
    "exec claim",
    "exec complete",
    "exec block",
    "exec release",
    "exec plan",
    "exec worktree commit",
    "exec worktree merge",
    "exec queue run",
    "config scaffold",
    "config init",
    "config set-user",
    "init",
    "update",
    "guarded-push",
    "grade run",
    "grade apply",
    "kata eject",
    "trace confirm",
    "notice apply",
    "orchestrator handoff",
    "coordinator grant",
  ])("refuses %s for an agent and says who performs it", (path) => {
    const refusal = agentRoleRefusal(path, {}, agent);

    expect(refusal).toContain(`specdojo ${path} is refused during executor/reporter execution`);
    expect(refusal).toContain("SPECDOJO_AGENT_ROLE is set");
    expect(refusal).toContain("The runner commits, records lifecycle transitions and pushes");
  });

  it.each([
    "exec validate",
    "exec status",
    "index build",
    "index lookup",
    "kata show",
    "trace stale",
    "trace touched",
    "catalog validate",
    "register build",
    "register history",
    "grade list",
    "where",
    "git",
    // runner が agent の環境を付けて provider を起動する経路（command_template）。
    "agent launch",
  ])("lets an agent run %s", (path) => {
    expect(agentRoleRefusal(path, {}, agent)).toBeUndefined();
  });

  it("refuses the committing variant of a validation command", () => {
    expect(agentRoleRefusal("exec validate", { commit: true }, agent)).toContain(
      "specdojo exec validate --commit is refused",
    );
    expect(agentRoleRefusal("exec validate", { commit: false, recordsOnly: true }, agent)).toBe(
      undefined,
    );
    expect(agentRoleRefusal("test-docs generate", { commit: true }, agent)).toBeDefined();
  });

  it("refuses a command that the table does not list", () => {
    expect(agentRoleRefusal("register brand-new", {}, agent)).toBeDefined();
    // Object のプロトタイプにある名前を、通すコマンドと取り違えない。
    expect(agentRoleRefusal("constructor", {}, agent)).toBeDefined();
  });

  it("changes nothing for a person or an orchestrator", () => {
    for (const path of actionCommandPaths(createProgram())) {
      expect(agentRoleRefusal(path, { commit: true }, {})).toBeUndefined();
    }
  });

  it("lists only commands that exist in the CLI, and refuses every other command", () => {
    const paths = actionCommandPaths(createProgram());
    const allowed = Object.keys(agentAllowedCommands);

    expect(allowed.filter((path) => !paths.includes(path))).toEqual([]);
    const refused = paths.filter((path) => agentRoleRefusal(path, {}, agent) !== undefined);
    expect(refused.sort()).toEqual(paths.filter((path) => !allowed.includes(path)).sort());
    expect(refused).toContain("register close");
  });

  it("stops the CLI before the action runs, and runs it without the role", async () => {
    const run = async (...argv: string[]): Promise<{ ran: string[]; stderr: string }> => {
      const ran: string[] = [];
      let stderr = "";
      const program = new Command();
      program.exitOverride().configureOutput({
        writeErr: (text) => {
          stderr += text;
        },
      });
      const register = program.command("register");
      register.command("close").action(() => {
        ran.push("register close");
      });
      const kata = program.command("kata");
      kata.command("show").action(() => {
        ran.push("kata show");
      });
      installAgentRoleGuard(program);
      await program.parseAsync(argv, { from: "user" }).catch((error: unknown) => {
        expect(error).toMatchObject({ code: "specdojo.agentRole", exitCode: 1 });
      });
      return { ran, stderr };
    };

    vi.stubEnv(AGENT_ROLE_ENV, "reporter");
    const refused = await run("register", "close");
    expect(refused.ran).toEqual([]);
    expect(refused.stderr).toContain("specdojo register close is refused");
    expect((await run("kata", "show")).ran).toEqual(["kata show"]);

    vi.stubEnv(AGENT_ROLE_ENV, undefined);
    expect(await run("register", "close")).toEqual({ ran: ["register close"], stderr: "" });
  });

  it("guards the real program", async () => {
    vi.stubEnv(AGENT_ROLE_ENV, "executor");
    const exit = vi.spyOn(process, "exit").mockImplementation(() => {
      throw new Error("exit");
    });
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    await expect(
      createProgram().parseAsync(["register", "close", "--id", "PJR-0001"], { from: "user" }),
    ).rejects.toThrow("exit");

    expect(exit).toHaveBeenCalledWith(1);
    expect(stderr.mock.calls.flat().join("")).toContain("specdojo register close is refused");
  });
});
