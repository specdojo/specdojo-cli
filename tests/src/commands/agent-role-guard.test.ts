import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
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
import { gradeRecheckCommand } from "../../../src/shared/grade-result.js";
import { en } from "../../../src/shared/messages/en.js";
import { ja } from "../../../src/shared/messages/ja.js";

const agent = { [AGENT_ROLE_ENV]: "executor" };

/** 自分の action を持つか。Commander に公開の問い合わせが無いため、内部の欄を見る。 */
function hasAction(command: Command): boolean {
  return Boolean((command as unknown as { _actionHandler?: unknown })._actionHandler);
}

/** action を持つコマンドの経路をすべて返す。`git` のように、下位のコマンドを持つ親も含む。 */
function actionCommandPaths(program: Command): string[] {
  const paths: string[] = [];
  const visit = (command: Command): void => {
    for (const child of command.commands) {
      if (child.commands.length === 0 || hasAction(child)) paths.push(commandPath(child));
      visit(child);
    }
  };
  visit(program);
  return paths;
}

/** 計画の todo（catalog-planning・strategy-planning）の plan が executor に流させるコマンド。 */
const planningCommands = [
  "catalog plan prompt",
  "catalog plan scaffold",
  "catalog scaffold",
  "schedule strategy generate",
  "schedule build",
];

/**
 * plan の文に出るが、agent ではなく人かオーケストレーターが流すコマンド。流す人は文の側に書く。
 * ここに無いコマンドは、すべて agent の環境で通らなければならない。
 */
const commandsForPeople: Readonly<Record<string, readonly string[]>> = {
  "plan.strategy.contextOwner": ["deliverable scaffold", "exec claim", "exec complete"],
  "plan.grade.recheckCommand": ["grade run"],
};

/** agent に渡る plan の文（plan の雛形と、差し込む文）。キーはファイル名か文の ID。 */
function planTexts(locale: "ja" | "en"): [string, string][] {
  const dir = join(process.cwd(), "docs", locale, "specdojo/exec-templates");
  const templates = readdirSync(dir)
    .filter((name) => /^(xp|xep|xrp)-.*\.md$/.test(name))
    .map((name): [string, string] => [name, readFileSync(join(dir, name), "utf8")]);
  const recheck = gradeRecheckCommand({ target: "deliverable", path: "docs/a.md" });
  const messages = Object.entries({ ja, en }[locale])
    .filter(([key]) => key.startsWith("plan."))
    .map(([key, message]): [string, string] => [
      key,
      (typeof message === "string" ? message : Object.values(message).join("\n")).replaceAll(
        "{command}",
        recheck,
      ),
    ]);
  return [...templates, ...messages];
}

/** インラインコードの `specdojo <command>` から経路を取り出す。CLI に無いものはそのまま返す。 */
function commandsInText(text: string, paths: readonly string[]): string[] {
  const found = [...text.matchAll(/`(?:npx )?specdojo ([^`<]+)[^`]*`/g)].map(([, words]) => {
    const matched = paths.filter((path) => `${words} `.startsWith(`${path} `));
    return matched.sort((a, b) => b.length - a.length)[0] ?? words!;
  });
  return [...new Set(found)].sort();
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
    "push-range",
    "wait-checks",
    "git integrate",
    "grade run",
    "grade apply",
    "kata eject",
    "trace confirm",
    "notice apply",
    "orchestrator handoff",
    "orchestrator message tell",
    "orchestrator message ask",
    "orchestrator message reply",
    "orchestrator message read",
    "orchestrator message list",
    "orchestrator message close",
    "orchestrator message prune",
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
    "exec records audit",
    "index build",
    "index lookup",
    "index broken-refs",
    "kata show",
    "trace stale",
    "trace touched",
    "catalog validate",
    "register build",
    "register history",
    "register log",
    "register show",
    "grade list",
    "where",
    "git",
    // runner が agent の環境を付けて provider を起動する経路（command_template）。
    "agent launch",
    ...planningCommands,
  ])("lets an agent run %s", (path) => {
    expect(agentRoleRefusal(path, {}, agent)).toBeUndefined();
  });

  it("lets an agent list stale grade records but not remove them", () => {
    expect(agentRoleRefusal("grade prune", { yes: false, dryRun: true }, agent)).toBeUndefined();
    expect(agentRoleRefusal("grade prune", { yes: true }, agent)).toContain(
      "specdojo grade prune --yes is refused",
    );
  });

  it("lets an agent list change scope reservations but not release them", () => {
    expect(agentRoleRefusal("exec slots", {}, agent)).toBeUndefined();
    expect(agentRoleRefusal("exec slots", { releaseScope: "T-ONE" }, agent)).toContain(
      "specdojo exec slots --release-scope is refused",
    );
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

  it.each(planningCommands)("refuses %s --commit (PJR-CR0D)", (path) => {
    expect(agentRoleRefusal(path, { commit: true }, agent)).toContain(
      `specdojo ${path} --commit is refused`,
    );
    expect(agentRoleRefusal(path, { force: true }, agent)).toBeUndefined();
  });

  it.each(["ja", "en"] as const)(
    "lets an agent run every command that a plan in %s tells it to run (PJR-CR0D)",
    (locale) => {
      const paths = actionCommandPaths(createProgram());
      const mentioned = new Set<string>();
      const refused: Record<string, string[]> = {};
      for (const [source, text] of planTexts(locale)) {
        const commands = commandsInText(text, paths);
        for (const command of commands) mentioned.add(command);
        const stopped = commands.filter((path) => agentRoleRefusal(path, {}, agent) !== undefined);
        if (stopped.length > 0) refused[source] = stopped;
      }

      expect(refused).toEqual(commandsForPeople);
      // 抽出が空振りしていないことを確かめる。
      expect([...mentioned]).toEqual(expect.arrayContaining(planningCommands));
    },
  );

  it.each([
    ["ja", "・"],
    ["en", ", "],
  ])("lists the same commands in the %s reference (PJR-CR0D)", (locale, separator) => {
    const reference = `docs/${locale}/specdojo/references/command-reference-orchestrator.md`;
    const text = readFileSync(join(process.cwd(), reference), "utf8");
    const section = text.split(/^### 3\.4\. .*$/m)[1]!.split(/^## /m)[0]!;
    const listed = [...section.matchAll(/^- (?:`([^`]+)`|[^`:]+): (.+)$/gm)].flatMap(
      ([, group, items]) =>
        items!
          .replace(/（[^）]*）|\([^)]*\)/g, "")
          .split(separator)
          .map((item) => [group, item.trim().replaceAll("`", "")].filter(Boolean).join(" ")),
    );

    expect(listed.sort()).toEqual(Object.keys(agentAllowedCommands).sort());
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
