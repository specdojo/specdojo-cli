import { Command } from "commander";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  appendRegisterEvent,
  readRegisterEventsFromContent,
  serializeRegisterEvents,
  type StoredRegisterEventV1,
} from "../../../src/register/events.js";
import { registerUnknownFieldBlockReason } from "../../../src/register/execution.js";
import { loadRegisterItems } from "../../../src/register/register.js";
import {
  assertRegisterPlanExecutable,
  generateRegisterPlan,
  resolveRegisterRunTarget,
} from "../../../src/exec/register.js";
import * as core from "../../../src/exec/run/register-core.js";
import { runSingleRegisterItemWorktree } from "../../../src/exec/run/register-worktree.js";
import { resumeSingleRegisterItemWorktree } from "../../../src/exec/run/register-resume.js";
import { runRegisterMode } from "../../../src/exec/run/register-mode.js";
import { runResumeMode } from "../../../src/exec/run/lifecycle-commands.js";
import { runInPlaceMode } from "../../../src/exec/run/in-place.js";
import type { RunOpts } from "../../../src/exec/run/shared.js";
import { runNightOrchestrator } from "../../../src/orchestrator/night.js";
import { registerExecTrialCommands } from "../../../src/exec/trial-commands.js";
import { runExecSmoke } from "../../../src/exec/smoke.js";

const ticket = (id: string) => `---
specdojo:
  id: test:${id.toLowerCase()}-test
  type: project
  status: draft
  item_type: todo
  item_status: open
  autopilot: approved
---

# ${id} Test
`;

function event(index: number, field: string, to: string): StoredRegisterEventV1 {
  return {
    v: 1,
    id: `reg_${index.toString(16).padStart(32, "0")}`,
    ts: `2026-12-29T00:00:0${index}Z`,
    action: "update",
    actor: "tester",
    from_status: "open",
    to_status: "open",
    reason: "test",
    changes: [{ field, from: "-", to }],
  };
}

async function fixture(fn: (root: string) => void | Promise<void>) {
  const cwd = process.cwd();
  const env = { ...process.env };
  const entry = process.argv[1];
  const root = mkdtempSync(join(tmpdir(), "register-execution-unknown-"));
  mkdirSync(join(root, ".specdojo"));
  mkdirSync(join(root, "register/events"), { recursive: true });
  writeFileSync(
    join(root, ".specdojo/specdojo.config.json"),
    JSON.stringify({
      version: 1,
      current_project: "test",
      projects: { test: { project_register_path: "register", execution_path: "execution" } },
    }),
  );
  writeFileSync(join(root, "register/pjr-ab12-test.md"), ticket("PJR-AB12"));
  writeFileSync(join(root, "register/pjr-cd34-test.md"), ticket("PJR-CD34"));
  writeFileSync(
    join(root, "register/events/pjr-ab12.yaml"),
    serializeRegisterEvents([event(1, "future_rule", "true")]),
  );
  process.chdir(root);
  try {
    await fn(root);
  } finally {
    process.chdir(cwd);
    process.argv[1] = entry;
    process.env = env;
    rmSync(root, { recursive: true, force: true });
  }
}

const plan = `---
specdojo:
  task_id: PJR-AB12
  project_id: test
  origin: register
  mode: edit
---

# Test
`;

afterEach(() => {
  vi.restoreAllMocks();
  process.exitCode = undefined;
});

describe("register execution compatibility", () => {
  it("reports only active unknown fields, independently of display reads and warning deduplication", () =>
    fixture(() => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const { registerPaths, item } = resolveRegisterRunTarget("test", "PJR-AB12");
      const path = "register/events/pjr-ab12.yaml";
      readRegisterEventsFromContent(readFileSync(path, "utf8"), path);
      const reason = registerUnknownFieldBlockReason(registerPaths, item)!;
      expect(reason).toContain("PJR-AB12");
      expect(reason).toContain('"future_rule"');
      expect(reason).toContain("pjr-ab12.yaml");
      expect(reason).toContain("npm install --save-dev specdojo@latest");
      expect(reason).toContain("npm install -g specdojo@latest");
      expect(loadRegisterItems(registerPaths)).toHaveLength(2);
      expect(registerUnknownFieldBlockReason(registerPaths, item)).toBe(reason);
      expect(
        registerUnknownFieldBlockReason(registerPaths, { ...item, id: "PJR-CD34" }),
      ).toBeUndefined();
    }));

  it.each(["", "-", "_TODO_", "  -  "])(
    "allows a field cleared later to %j, reading the file afresh",
    (empty) =>
      fixture(() => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const { registerPaths, item } = resolveRegisterRunTarget("test", "PJR-AB12");
        expect(registerUnknownFieldBlockReason(registerPaths, item)).toBeDefined();
        const events = [event(1, "future_rule", "true"), event(2, "future_rule", empty)];
        writeFileSync("register/events/pjr-ab12.yaml", serializeRegisterEvents(events));
        expect(registerUnknownFieldBlockReason(registerPaths, item)).toBeUndefined();
        expect(() => assertRegisterPlanExecutable(plan)).not.toThrow();
        events.push(event(3, "future_rule", "false"), event(4, "another_field", "0"));
        writeFileSync("register/events/pjr-ab12.yaml", serializeRegisterEvents(events));
        expect(registerUnknownFieldBlockReason(registerPaths, item)).toContain('"future_rule"');
        expect(registerUnknownFieldBlockReason(registerPaths, item)).toContain('"another_field"');
      }),
  );

  it("keeps known fields runnable and rejects malformed stored values", () =>
    fixture(() => {
      const { registerPaths, item } = resolveRegisterRunTarget("test", "PJR-AB12");
      writeFileSync(
        "register/events/pjr-ab12.yaml",
        serializeRegisterEvents([event(1, "title", "Test")]),
      );
      expect(registerUnknownFieldBlockReason(registerPaths, item)).toBeUndefined();
      writeFileSync("register/events/pjr-ab12.yaml", "not: an array\n");
      expect(() => registerUnknownFieldBlockReason(registerPaths, item)).toThrow(
        "must be an array",
      );
    }));

  it("preserves unknown fields on an ordinary append without making them executable", () =>
    fixture(() => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const path = "register/events/pjr-ab12.yaml";
      const next = appendRegisterEvent(readFileSync(path, "utf8"), {
        ...event(2, "title", "Renamed"),
        changes: [{ field: "title", from: "Test", to: "Renamed" }],
      });
      expect(next).toContain("future_rule");
      writeFileSync(path, next);
      const { registerPaths, item } = resolveRegisterRunTarget("test", "PJR-AB12");
      expect(registerUnknownFieldBlockReason(registerPaths, item)).toContain('"future_rule"');
    }));

  it.each([
    core.runSingleRegisterItem,
    runSingleRegisterItemWorktree,
    resumeSingleRegisterItemWorktree,
  ])("skips before agent resolution, plans, worktrees, or transitions", (run) =>
    fixture(async (root) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const result = await run(
        { projectId: "test" } as core.RegisterRunContext,
        {} as RunOpts,
        "PJR-AB12",
      );
      expect(result).toMatchObject({
        id: "PJR-AB12",
        outcome: "skipped",
        transition: "none",
        reason: expect.stringContaining('"future_rule"'),
      });
      expect(existsSync(join(root, "execution"))).toBe(false);
      expect(readFileSync("register/pjr-ab12-test.md", "utf8")).toBe(ticket("PJR-AB12"));
    }),
  );

  it.each([false, true])(
    "refuses a single explicit run before agents, including dry-run=%s",
    (dryRun) =>
      fixture(async () => {
        await expect(
          runRegisterMode({ project: "test", register: ["PJR-AB12"], dryRun } as RunOpts),
        ).rejects.toThrow('"future_rule"');
        await expect(
          runRegisterMode({
            project: "test",
            register: ["PJR-AB12"],
            dryRun,
            resume: true,
            worktree: true,
          } as RunOpts),
        ).rejects.toThrow('"future_rule"');
      }),
  );

  it.each([false, true])(
    "continues other items with default failure handling (filter=%s)",
    (filter) =>
      fixture(async () => {
        const run = vi.spyOn(core, "runSingleRegisterItem").mockResolvedValue({
          id: "PJR-CD34",
          title: "Test",
          outcome: "success",
          transition: "review",
          commit: "off",
        });
        const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
        await runRegisterMode({
          project: "test",
          ...(filter
            ? { registerFilter: true, registerLimit: "1" }
            : { register: ["PJR-AB12", "PJR-CD34"] }),
        } as RunOpts);
        expect(run).toHaveBeenCalledTimes(1);
        expect(run.mock.calls[0][2]).toBe("PJR-CD34");
        const output = stdout.mock.calls.flat().join("");
        expect(output).toContain("Skipping PJR-AB12:");
        expect(output).toContain("specdojo@latest");
        expect(output).toContain("PJR-CD34  success");
        expect(process.exitCode).toBeUndefined();
      }),
  );

  it("blocks plan generation, existing register plans, and explicit exec resume", () =>
    fixture(async (root) => {
      const { registerPaths, item } = resolveRegisterRunTarget("test", "PJR-AB12");
      await expect(
        generateRegisterPlan({
          registerPaths,
          item,
          projectId: "test",
          executionPath: join(root, "execution"),
          stem: "test",
        }),
      ).rejects.toThrow('"future_rule"');
      expect(() => assertRegisterPlanExecutable(plan)).toThrow('"future_rule"');
      expect(() =>
        assertRegisterPlanExecutable(
          plan.replace("task_id: PJR-AB12", "task_id: PJR-AB12-post-review"),
        ),
      ).toThrow('"future_rule"');
      expect(() =>
        assertRegisterPlanExecutable(plan.replace("origin: register", "origin: schedule")),
      ).not.toThrow();
      await expect(
        runResumeMode({ project: "test", task: "PJR-AB12", dryRun: true } as RunOpts),
      ).rejects.toThrow('"future_rule"');
      writeFileSync("plan.md", plan);
      await expect(
        runInPlaceMode({ project: "test", plan: "plan.md", dryRun: true } as RunOpts),
      ).rejects.toThrow('"future_rule"');
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
      const program = new Command();
      registerExecTrialCommands(program.command("exec"));
      await program.parseAsync(
        [
          "exec",
          "trial",
          "run",
          "--project",
          "test",
          "--plan",
          "plan.md",
          "--agent",
          "one",
          "--agent",
          "two",
          "--dry-run",
        ],
        { from: "user" },
      );
      expect(stderr.mock.calls.flat().join("")).toContain('"future_rule"');
      expect(process.exitCode).toBe(1);
    }));

  it("refuses smoke before resolving agents or reopening and recording targets", () =>
    fixture(async () => {
      writeFileSync(
        "register/pjr-cd34-test.md",
        ticket("PJR-CD34").replace("item_status: open", "item_status: review"),
      );
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
      await runExecSmoke({
        project: "test",
        register: "PJR-AB12",
        targets: "PJR-CD34",
        executorBy: "missing",
        reporterBy: "missing",
        by: "specdojo-orchestrator",
        dryRun: true,
      });
      expect(stderr.mock.calls.flat().join("")).toContain('"future_rule"');
      expect(process.exitCode).toBe(1);
      expect(readFileSync("register/pjr-ab12-test.md", "utf8")).toBe(ticket("PJR-AB12"));
    }));

  it("skips incompatible night items before the limit, runs the others, and records the reason", () =>
    fixture(async (root) => {
      const wrapper = join(root, "cli.mjs");
      writeFileSync(
        wrapper,
        `import { writeFileSync } from "node:fs";\nwriteFileSync("args.json", JSON.stringify(process.argv.slice(2)));\nconsole.log("  PJR-CD34  success  transition=review  commit=off");\n`,
      );
      process.argv[1] = wrapper;
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      await runNightOrchestrator({
        project: "test",
        maxItems: "1",
        parallel: "1",
        maxConsecutiveFailures: "1",
        scheduledAt: "2026-12-29T00:00:00Z",
      });
      const args = JSON.parse(readFileSync("args.json", "utf8")) as string[];
      expect(args).toContain("PJR-CD34");
      expect(args).not.toContain("PJR-AB12");
      const report = readFileSync(
        "execution/reports/night-orchestrator/night-orchestrator-20261229T000000Z.md",
        "utf8",
      );
      expect(report).toContain("| PJR-AB12 | skipped | none |");
      expect(report).toContain("future_rule");
      expect(report).toContain("specdojo@latest");
      expect(report).toContain("| PJR-CD34 | success | review |");
      expect(readFileSync("register/pjr-ab12-test.md", "utf8")).toBe(ticket("PJR-AB12"));
      expect(process.exitCode).toBeUndefined();
    }));

  it("rechecks unknown fields between night waves and continues after a new blocker", () =>
    fixture(async (root) => {
      writeFileSync(
        "register/events/pjr-ab12.yaml",
        serializeRegisterEvents([event(1, "title", "Test")]),
      );
      writeFileSync("register/pjr-ef56-test.md", ticket("PJR-EF56"));
      const newlyBlocked = serializeRegisterEvents([event(1, "future_rule", "true")]);
      const wrapper = join(root, "cli.mjs");
      writeFileSync(
        wrapper,
        `import { writeFileSync, appendFileSync } from "node:fs";
const id = process.argv[process.argv.indexOf("--register") + 1];
appendFileSync("launched.txt", id + "\\n");
if (id === "PJR-AB12") writeFileSync("register/events/pjr-cd34.yaml", ${JSON.stringify(newlyBlocked)});
console.log("  " + id + "  success  transition=review  commit=off");
`,
      );
      process.argv[1] = wrapper;
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      await runNightOrchestrator({
        project: "test",
        maxItems: "3",
        parallel: "1",
        maxConsecutiveFailures: "1",
        scheduledAt: "2026-12-29T00:00:00Z",
      });
      expect(readFileSync("launched.txt", "utf8")).toBe("PJR-AB12\nPJR-EF56\n");
      const report = readFileSync(
        "execution/reports/night-orchestrator/night-orchestrator-20261229T000000Z.md",
        "utf8",
      );
      expect(report).toContain("| PJR-CD34 | skipped | none |");
      expect(report).toContain("future_rule");
      expect(report).toContain("| PJR-EF56 | success | review |");
      expect(process.exitCode).toBeUndefined();
    }));
});
