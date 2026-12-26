import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { dump } from "js-yaml";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerExecCommands } from "../../../src/exec/exec.js";
import { readEventFilesFromDirectory } from "../../../src/exec/events.js";

// 担当と合わない完了の警告と、人のタスクを agent の名前で完了にするときの理由の必須（PJR-NM1Q）。

const EVENTS_REL = join("execution", "exec", "events");
const AGENT_TASK = "T-TEST-alpha-010";
const HUMAN_TASK = "T-TEST-alpha-020";
const STOPPED = `Cannot complete ${HUMAN_TASK}: this is a human task (execution: human)`;

function agent(nickname: string, roles: string[]): Record<string, unknown> {
  return {
    nickname,
    display_name: nickname,
    email: null,
    type: "agent",
    roles,
    provider: "custom",
    capabilities: [],
    proficiency: "normal",
    priority: 1,
  };
}

function human(nickname: string, roles: string[]): Record<string, unknown> {
  return { nickname, display_name: nickname, email: null, type: "human", roles };
}

describe("exec complete by an actor that does not match the task", () => {
  const originalCwd = process.cwd();
  let repo: string;
  let stdout: ReturnType<typeof vi.spyOn>;
  let stderr: ReturnType<typeof vi.spyOn>;

  function writeConfig(opts: { locale?: string; members?: boolean } = {}): void {
    const project = {
      schedule_path: "schedule",
      execution_path: "execution",
      ...(opts.members === false ? {} : { members_path: "members.yaml" }),
    };
    writeFileSync(
      join(repo, ".specdojo", "specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: "test",
        ...(opts.locale ? { output_locale: opts.locale } : {}),
        projects: { test: project },
      }),
      "utf8",
    );
  }

  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), "specdojo-completion-owner-"));
    for (const dir of [".specdojo", "schedule", EVENTS_REL]) {
      mkdirSync(join(repo, dir), { recursive: true });
    }
    writeConfig();
    const yaml = (path: string, value: unknown): void =>
      writeFileSync(join(repo, path), dump(value), "utf8");
    yaml("members.yaml", {
      id: "test:pm-members",
      type: "project",
      status: "draft",
      title: "Members",
      rulebook: "specdojo:pm-members-rulebook",
      version: 1,
      project_id: "test",
      members: [human("po", ["PO", "PM"]), human("dev", ["DEV", "BA"])],
    });
    yaml(".specdojo/agent-members.yaml", {
      version: 1,
      members: [agent("worker", []), agent("po-helper", ["PO"])],
    });
    yaml("schedule/sch-strategy-test.yaml", {
      kind: "strategy",
      track: "test",
      phase_sets: {
        pass: [
          { id: "draft", name: "Draft", task_suffix: "010", mode: "edit" },
          { id: "check", name: "Check", task_suffix: "020", mode: "edit", execution: "human" },
        ],
      },
      owner_rules: [{ local_ids: ["alpha"], owner: "PO", phase_set: "pass" }],
    });
    yaml("schedule/sch-track-test.yaml", {
      kind: "track",
      id: "test:sch-track-test",
      type: "project",
      status: "draft",
      version: 1,
      project_id: "test",
      track: "test",
      tasks: ["010", "020"].map((suffix) => ({
        local_id: "alpha",
        phase_suffix: suffix,
        name: `Task ${suffix}`,
        duration_days: 1,
        depends_on: [],
        owner: "PO",
      })),
    });
    process.chdir(repo);
    for (const key of ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"]) {
      vi.stubEnv(key, undefined);
    }
    process.exitCode = undefined;
    stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    rmSync(repo, { recursive: true, force: true });
    process.exitCode = undefined;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  async function complete(taskId: string, by: string, ...args: string[]): Promise<void> {
    const ts = "2026-07-20T00:00:01Z";
    writeFileSync(
      join(repo, EVENTS_REL, `20260720T000001Z_${by}_${taskId}_claim.json`),
      JSON.stringify({ v: 1, ts, type: "claim", task_id: taskId, by, msg: "claim task" }),
      "utf8",
    );
    const program = new Command().exitOverride();
    registerExecCommands(program);
    await program.parseAsync(["exec", "complete", "--task", taskId, "--by", by, ...args], {
      from: "user",
    });
  }

  const text = (spy: ReturnType<typeof vi.spyOn>): string =>
    spy.mock.calls.map((call: unknown[]) => String(call[0])).join("");

  function completions(): { by: string; msg: string }[] {
    return readEventFilesFromDirectory(join(repo, EVENTS_REL))
      .filter((item) => item.event.type === "complete")
      .map(({ event }) => ({ by: event.by, msg: event.msg }));
  }

  it("warns in the words of register close and still records the completion", async () => {
    await complete(HUMAN_TASK, "dev");

    expect(text(stderr)).toBe(
      `WARN: ${HUMAN_TASK} の担当のロールは PO ですが、--by の dev が持つロールは DEV、BA です。` +
        "記帳は止めません。意図した記帳なら --allow-owner-mismatch を付けると、警告を出さず、event の理由に残します。\n",
    );
    expect(process.exitCode).toBe(0);
    expect(completions()).toEqual([{ by: "dev", msg: "complete task" }]);
  });

  it("warns in English when output_locale is en", async () => {
    writeConfig({ locale: "en" });
    await complete(HUMAN_TASK, "dev");

    expect(text(stderr)).toContain(`WARN: The owner role of ${HUMAN_TASK} is PO, but dev`);
  });

  it("notes --allow-owner-mismatch in the event instead of warning", async () => {
    await complete(HUMAN_TASK, "dev", "--msg", "PO から委任", "--allow-owner-mismatch");

    expect(text(stderr)).toBe("");
    expect(completions()).toEqual([
      { by: "dev", msg: "PO から委任 (--allow-owner-mismatch: owner PO)" },
    ]);
  });

  it.each([
    ["an agent", "worker", []],
    ["a reserved actor", "specdojo-orchestrator", []],
    ["an agent with the owner's role", "po-helper", []],
    ["a blank reason", "worker", ["--msg", "  "]],
    ["the default message as the reason", "worker", ["--msg", "complete task"]],
    ["only --allow-owner-mismatch", "worker", ["--allow-owner-mismatch"]],
    ["--dry-run", "worker", ["--dry-run"]],
  ])("stops a human task completed without a reason: %s", async (_label, by, args) => {
    await complete(HUMAN_TASK, by, ...args);

    expect(text(stdout)).toContain(`${STOPPED} and ${by} is not a person`);
    expect(text(stdout)).toContain('--msg "<reason>"');
    expect(text(stderr)).toBe("");
    expect(process.exitCode).toBe(1);
    expect(completions()).toEqual([]);
  });

  it.each(["worker", "specdojo-orchestrator"])(
    "records a human task completed by %s with a reason, and warns about the role",
    async (by) => {
      await complete(HUMAN_TASK, by, "--msg", "PJR-P003 の例外");

      expect(text(stderr)).toContain(`--by の ${by} が持つロールは なし です。`);
      expect(process.exitCode).toBe(0);
      expect(completions()).toEqual([{ by, msg: "PJR-P003 の例外" }]);
    },
  );

  it.each([
    ["the person with the role completes a human task", HUMAN_TASK, "po", []],
    ["an agent without roles completes its own agent task", AGENT_TASK, "worker", []],
    ["the runner completes an agent task", AGENT_TASK, "worker", ["--recorded-by-runner"]],
    ["the runner completes a human task", HUMAN_TASK, "worker", ["--recorded-by-runner"]],
    [
      "the runner records for a person without the role",
      AGENT_TASK,
      "dev",
      ["--recorded-by-runner"],
    ],
  ])("changes nothing when %s", async (_label, taskId, by, args) => {
    await complete(taskId, by, ...args);

    expect(text(stderr)).toBe("");
    expect(process.exitCode).toBe(0);
    expect(completions()).toEqual([{ by, msg: "complete task" }]);
  });

  it("warns when a reserved actor completes an agent task", async () => {
    await complete(AGENT_TASK, "specdojo-orchestrator");

    expect(text(stderr)).toContain(`WARN: ${AGENT_TASK} の担当のロールは PO`);
    expect(completions()).toHaveLength(1);
  });

  it("does not check the role in a project without a members roster", async () => {
    writeConfig({ members: false });
    rmSync(join(repo, ".specdojo", "agent-members.yaml"));
    await complete(HUMAN_TASK, "someone");

    expect(text(stderr)).toBe("");
    expect(completions()).toHaveLength(1);
  });
});
