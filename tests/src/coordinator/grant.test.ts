import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type * as PlatformSpawnModule from "../../../src/shared/platform-spawn.js";
import { parseApprovalRef } from "../../../src/coordinator/approval.js";
import {
  isCoordinatorGrantEvent,
  type CoordinatorItemRow,
} from "../../../src/coordinator/collect.js";
import { formatGrantResult, precheckGrantRow } from "../../../src/coordinator/grant.js";
import {
  isAutopilotOnlyUpdate,
  isCoordinatorAutopilotUpdate,
} from "../../../src/register/autopilot-update.js";
import { assertCrossProjectMutationAllowed } from "../../../src/register/cross-project.js";
import {
  buildRegisterEvent,
  validateRegisterEventShape,
  type RegisterEventV1,
} from "../../../src/register/events.js";
import {
  buildExternalRegisterUpdateArgs,
  delegateExternalRegisterUpdate,
  rewriteApprovalRefForTarget,
} from "../../../src/register/external-project.js";
import {
  DEFAULT_DAILY_AUTOPILOT_LIMIT,
  resolveCoordinatorLimits,
  validateCoordinatorDeclarations,
} from "../../../src/shared/coordinator-config.js";

// Windows では製品が相手の起動を `cmd.exe /d /s /c "…"` へ包み直し、偽の実行役が引数を読めない。
// 包み直しは別のテストで確かめるため、ここでは platform に依らず包み直さない形に固定する。
vi.mock("../../../src/shared/platform-spawn.js", async (importOriginal) => {
  const actual = await importOriginal<typeof PlatformSpawnModule>();
  return {
    ...actual,
    platformSpawn: (command: string, args: readonly string[]) => ({ command, args: [...args] }),
  };
});

// PJR-4H83: 承認つきの autopilot の付与。純粋な判定と、別のリポジトリへの委譲の引数を確かめる。
// 付与の全体（承認・要約値・期限・計画の表・上限）は grant.integration.test.ts で確かめる。

const COORDINATOR = "coordinator-orchestrator";

function item(overrides: Partial<CoordinatorItemRow> = {}): CoordinatorItemRow {
  return {
    ref: "prj-0001:PJR-AAA1",
    project_id: "prj-0001",
    repository: "hub",
    id: "PJR-AAA1",
    title: "項目",
    type: "todo",
    status: "open",
    priority: "high",
    difficulty: null,
    due_on: null,
    start_on: null,
    depends_on: { refs: [], blocked: false, reason: null },
    epic: [],
    autopilot: { value: null, by: null, approval_ref: null },
    inbox: { listed: false, origins: [] },
    last_event: null,
    ...overrides,
  };
}

const row = { order: 1, ref: "prj-0001:PJR-AAA1", repository: "hub", reason: "x", difficulty: "-" };

describe("parseApprovalRef (PJR-4H83)", () => {
  it("splits <project>:PJR-XXXX and rejects other shapes", () => {
    expect(parseApprovalRef("prj-0000:PJR-AB12")).toEqual({ project: "prj-0000", id: "PJR-AB12" });
    expect(parseApprovalRef("coordinator:PJR-AB12").project).toBe("coordinator");
    for (const value of ["PJR-AB12", "prj-0000:PJR-ab12", "prj-0000:PJR-ABIL", ":PJR-AB12"]) {
      expect(() => parseApprovalRef(value)).toThrow(/Invalid --approval-ref/);
    }
  });
});

describe("autopilot-only update and cross-project delegation (PJR-4H83)", () => {
  it("treats only autopilot, approval-ref and commit options as an autopilot-only update", () => {
    expect(
      isAutopilotOnlyUpdate({ autopilot: "approved", approvalRef: "p:PJR-AB12", id: "PJR-AAA1" }),
    ).toBe(true);
    expect(isAutopilotOnlyUpdate({ autopilot: "-", dryRun: false, commit: true })).toBe(true);
    expect(isAutopilotOnlyUpdate({ autopilot: "approved", title: "x" })).toBe(false);
    expect(isAutopilotOnlyUpdate({ approvalRef: "p:PJR-AB12" })).toBe(false);
  });

  it("lets only the coordinator's autopilot update cross projects, and only with --commit", () => {
    const grant = { autopilot: "approved", approvalRef: "p:PJR-AB12", by: COORDINATOR };
    expect(isCoordinatorAutopilotUpdate("update", grant)).toBe(true);
    expect(isCoordinatorAutopilotUpdate("close", grant)).toBe(false);
    expect(isCoordinatorAutopilotUpdate("update", { ...grant, by: "po" })).toBe(false);
    expect(isCoordinatorAutopilotUpdate("update", { ...grant, priority: "low" })).toBe(false);

    expect(() =>
      assertCrossProjectMutationAllowed("update", "prj-0001", true, grant),
    ).not.toThrow();
    expect(() => assertCrossProjectMutationAllowed("update", "prj-0001", false, grant)).toThrow(
      /requires --commit/,
    );
    expect(() =>
      assertCrossProjectMutationAllowed("update", "prj-0001", true, { ...grant, by: "po" }),
    ).toThrow(/Cross-project register update is not supported/);
    expect(() =>
      assertCrossProjectMutationAllowed("update", "prj-0001", true, { ...grant, title: "x" }),
    ).toThrow(/Cross-project register update is not supported/);
    expect(() => assertCrossProjectMutationAllowed("close", "prj-0001", true, grant)).toThrow(
      /Cross-project register close is not supported/,
    );
  });
});

describe("approval_ref on register events (PJR-4H83)", () => {
  const ticket = (autopilot?: string): string =>
    [
      "---",
      "specdojo:",
      "  id: prj-0001:pjr-aaa1-item",
      "  type: project",
      "  status: draft",
      "  item_type: todo",
      "  item_status: open",
      "  priority: high",
      "  owner: DEV",
      '  registered_at: "2026-12-13T00:00:00Z"',
      '  due_on: "-"',
      ...(autopilot ? [`  autopilot: ${autopilot}`] : []),
      "---",
      "",
      "# PJR-AAA1 項目",
      "",
      "## 1. 概要",
      "",
      "説明",
      "",
    ].join("\n");

  it("records approval_ref only on update events and validates its shape", () => {
    const event = buildRegisterEvent({
      beforeContent: ticket(),
      afterContent: ticket("approved"),
      filename: "pjr-aaa1-item.md",
      timeZone: "UTC",
      action: "update",
      actor: COORDINATOR,
      reason: "plan",
      approvalRef: "prj-0000:PJR-AB12",
    });
    expect(event?.approval_ref).toBe("prj-0000:PJR-AB12");
    expect(validateRegisterEventShape(event, "event")).toEqual([]);
    expect(isCoordinatorGrantEvent(event!)).toBe(true);
    expect(isCoordinatorGrantEvent({ ...event!, actor: "po" })).toBe(false);

    expect(() =>
      buildRegisterEvent({
        afterContent: ticket(),
        filename: "pjr-aaa1-item.md",
        timeZone: "UTC",
        action: "add",
        actor: COORDINATOR,
        reason: "add",
        approvalRef: "prj-0000:PJR-AB12",
      }),
    ).toThrow(/only on update events/);
    expect(
      validateRegisterEventShape({ ...event, approval_ref: "PJR-AB12" } as RegisterEventV1, "e"),
    ).toEqual(["e: approval_ref must be <project>:PJR-XXXX"]);
    expect(
      validateRegisterEventShape({ ...event, action: "close" } as RegisterEventV1, "e"),
    ).toContain("e: approval_ref is allowed only on update events");
  });
});

describe("coordinator.limits (PJR-4H83)", () => {
  const scope = { projectIds: ["prj-0000", "prj-0001"], externalAliases: [] };

  it("defaults daily_autopilot to 10 and reads the configured value", () => {
    expect(DEFAULT_DAILY_AUTOPILOT_LIMIT).toBe(10);
    expect(resolveCoordinatorLimits({ manages: ["prj-0001"] }).daily_autopilot).toBe(10);
    expect(
      resolveCoordinatorLimits({ manages: ["prj-0001"], limits: { daily_autopilot: 3 } })
        .daily_autopilot,
    ).toBe(3);
  });

  it("rejects an unknown key and a non-positive daily_autopilot", () => {
    expect(
      validateCoordinatorDeclarations(
        "prj-0000",
        { coordinator: { manages: ["prj-0001"], limits: { daily_autopilot: 5 } } },
        scope,
      ),
    ).toEqual([]);
    expect(
      validateCoordinatorDeclarations(
        "prj-0000",
        { coordinator: { manages: ["prj-0001"], limits: { daily_autopilot: 0, weekly: 1 } } },
        scope,
      ),
    ).toEqual([
      'projects.prj-0000.coordinator.limits: unknown key "weekly"',
      "projects.prj-0000.coordinator.limits.daily_autopilot must be a positive integer",
    ]);
  });
});

describe("precheckGrantRow (PJR-4H83)", () => {
  it("passes an open, unblocked todo of the planned repository", () => {
    expect(precheckGrantRow(row, item())).toBeUndefined();
  });

  it("skips an already approved item and refuses the others with a reason", () => {
    expect(
      precheckGrantRow(
        row,
        item({
          autopilot: { value: "approved", by: COORDINATOR, approval_ref: "prj-0000:PJR-P001" },
        }),
      ),
    ).toEqual({
      status: "skipped",
      reason: `already approved by ${COORDINATOR} (prj-0000:PJR-P001)`,
    });
    expect(precheckGrantRow(row, undefined)?.status).toBe("refused");
    expect(precheckGrantRow(row, item({ repository: "other" }))?.reason).toBe(
      "repository is other, not hub",
    );
    expect(precheckGrantRow(row, item({ status: "in-progress" }))?.reason).toBe(
      "status is in-progress",
    );
    expect(precheckGrantRow(row, item({ type: "question" }))?.status).toBe("refused");
    expect(
      precheckGrantRow(
        row,
        item({ depends_on: { refs: ["PJR-X"], blocked: true, reason: "Unfinished" } }),
      )?.reason,
    ).toBe("blocked by dependency (Unfinished)");
  });

  it("prints one line per item and the totals", () => {
    const text = formatGrantResult({
      plan: "prj-0000:PJR-P001",
      date: "2026-12-13",
      limit: 10,
      granted_before: 1,
      outcomes: [
        { ...row, status: "granted", reason: "approval_ref prj-0000:PJR-P001" },
        { ...row, order: 2, status: "refused", reason: "status is done" },
      ],
    });
    expect(text.split("\n")[0]).toMatch(/^order\s+ref\s+repository\s+status\s+reason$/);
    expect(text).toContain("prj-0000:PJR-P001 (2026-12-13): granted 1, skipped 0, refused 1");
  });
});

describe("delegateExternalRegisterUpdate (PJR-4H83)", () => {
  const originalCwd = process.cwd();
  let fixtureRoot = "";

  afterEach(() => {
    process.chdir(originalCwd);
    if (fixtureRoot) rmSync(fixtureRoot, { recursive: true, force: true });
    fixtureRoot = "";
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  function createFixture(): { source: string; target: string } {
    fixtureRoot = mkdtempSync(join(tmpdir(), "specdojo-external-update-unit-"));
    const source = join(fixtureRoot, "source");
    const target = join(fixtureRoot, "target");
    mkdirSync(join(source, ".specdojo"), { recursive: true });
    mkdirSync(join(target, ".specdojo"), { recursive: true });
    mkdirSync(join(target, "node_modules/.bin"), { recursive: true });
    writeFileSync(
      join(target, "node_modules/.bin", process.platform === "win32" ? "specdojo.cmd" : "specdojo"),
      "test",
    );
    writeFileSync(
      join(source, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        projects: { "prj-0000": {} },
        external_projects: { customer: { path: "../target", project_id: "prj-0001" } },
      }),
    );
    writeFileSync(
      join(target, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        projects: { "prj-0001": { coordinated_by: { project: "coordinator" } } },
        external_projects: { coordinator: { path: "../source", project_id: "prj-0000" } },
      }),
    );
    process.chdir(source);
    return { source, target };
  }

  function fakeRun(help: string) {
    return vi.fn((_command: string, args: readonly string[]) => {
      const text = args.includes("--version") ? "0.40.0\n" : args.includes("--help") ? help : "";
      return {
        status: 0,
        signal: null,
        output: [null, text, ""],
        pid: 1,
        stdout: text,
        stderr: "",
      };
    });
  }

  const grant = {
    project: "customer",
    id: "PJR-AAA1",
    autopilot: "approved",
    approvalRef: "prj-0000:PJR-P001",
    by: COORDINATOR,
    reason: "plan prj-0000:PJR-P001",
    commit: true,
  };

  it("forwards the grant with the approval ref rewritten to the target's alias", () => {
    createFixture();
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    const run = fakeRun("--approval-ref <project:PJR-XXXX>");
    expect(delegateExternalRegisterUpdate(grant, run as never)).toBe(true);
    const last = run.mock.calls.at(-1)![1] as string[];
    expect(last.slice(-15, -1)).toEqual([
      "register",
      "update",
      "--project",
      "prj-0001",
      "--id",
      "PJR-AAA1",
      "--autopilot",
      "approved",
      "--approval-ref",
      "coordinator:PJR-P001",
      "--by",
      COORDINATOR,
      "--reason",
      "plan prj-0000:PJR-P001",
    ]);
    expect(last.at(-1)).toBe("--commit");
  });

  it("warns and withholds the whole grant when the target CLI does not know --approval-ref", () => {
    createFixture();
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const run = fakeRun("--autopilot <approval>");
    const before = process.exitCode;
    try {
      expect(delegateExternalRegisterUpdate(grant, run as never)).toBe(true);
      expect(process.exitCode).toBe(1);
    } finally {
      process.exitCode = before;
    }
    expect(stderr.mock.calls.flat().join("")).toMatch(
      /uses SpecDojo 0\.40\.0, which does not know --approval-ref; the grant for PJR-AAA1 is not passed/,
    );
    // 相手の CLI へは版と help の問い合わせだけで、`register update` を送り出していない。
    const sent = run.mock.calls.map((call) => call[1] as string[]);
    expect(sent.some((args) => args.includes("update") && !args.includes("--help"))).toBe(false);
  });

  it("never sends a coordinator --autopilot approved without an approval ref", () => {
    createFixture();
    const { approvalRef: _approvalRef, ...withoutRef } = grant;
    for (const help of ["--approval-ref <project:PJR-XXXX>", "--autopilot <approval>"]) {
      const run = fakeRun(help);
      expect(() => delegateExternalRegisterUpdate(withoutRef, run as never)).toThrow(
        /requires --approval-ref/,
      );
      expect(() =>
        delegateExternalRegisterUpdate({ ...withoutRef, approvalRef: "  " }, run as never),
      ).toThrow(/requires --approval-ref/);
      expect(run).not.toHaveBeenCalled();
    }
  });

  it("leaves other updates and non-coordinator actors to the usual refusal", () => {
    createFixture();
    const run = fakeRun("");
    expect(delegateExternalRegisterUpdate({ ...grant, by: "po" }, run as never)).toBe(false);
    expect(delegateExternalRegisterUpdate({ ...grant, title: "x" }, run as never)).toBe(false);
    expect(run).not.toHaveBeenCalled();
    expect(() => delegateExternalRegisterUpdate({ ...grant, commit: false }, run as never)).toThrow(
      /requires --commit/,
    );
  });

  it("refuses to forward an approval ref the target cannot resolve", () => {
    const { source, target } = createFixture();
    const callerConfig = { projects: { "prj-0000": {} } };
    expect(() =>
      rewriteApprovalRefForTarget("prj-0000:PJR-P001", source, callerConfig, target, {}),
    ).toThrow(/has no external_projects alias for project prj-0000/);
    // 呼び出し元の project でない名前と、同じリポジトリへの委譲は書き換えない。
    expect(rewriteApprovalRefForTarget("hub:PJR-P001", source, callerConfig, target, {})).toBe(
      "hub:PJR-P001",
    );
    expect(rewriteApprovalRefForTarget("prj-0000:PJR-P001", source, callerConfig, source, {})).toBe(
      "prj-0000:PJR-P001",
    );
  });

  it("builds update arguments with only the autopilot fields", () => {
    expect(
      buildExternalRegisterUpdateArgs(
        { path: "../target", project_id: "prj-0001" },
        { id: "PJR-AAA1", autopilot: "-", by: COORDINATOR, dryRun: true, message: ["", "m"] },
      ),
    ).toEqual([
      "register",
      "update",
      "--project",
      "prj-0001",
      "--id",
      "PJR-AAA1",
      "--autopilot",
      "-",
      "--by",
      COORDINATOR,
      "--dry-run",
      "--commit",
      "--message",
      "m",
    ]);
  });
});
