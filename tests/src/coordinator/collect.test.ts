import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  formatCoordinatorTable,
  parseCollectStatuses,
  resolveManagedProjects,
  type CoordinatorCollectResult,
} from "../../../src/coordinator/collect.js";
import { dependencyBlockReason } from "../../../src/register/dependency.js";
import type { RegisterEventV1 } from "../../../src/register/events.js";
import { registerInboxOrigins } from "../../../src/register/inbox.js";
import type { PjrItem } from "../../../src/register/item.js";
import type { SpecDojoConfig } from "../../../src/shared/specdojo-config.js";

function item(id: string, fields: Partial<PjrItem> = {}): PjrItem {
  return {
    id,
    status: "open",
    title: id,
    description: "-",
    type: "todo",
    priority: "medium",
    owner: "DEV",
    registeredAt: "2026-12-13T00:00:00Z",
    due: "-",
    completedAt: "-",
    conclusion: "-",
    ticket: "-",
    ...fields,
  };
}

function addEvent(fields: Partial<RegisterEventV1> = {}): RegisterEventV1 {
  return {
    v: 1,
    id: "reg_00000000000000000000000000000000",
    ts: "2026-12-13T00:00:00Z",
    action: "add",
    actor: "SpecDojo",
    from_status: null,
    to_status: "open",
    reason: "",
    changes: [],
    ...fields,
  };
}

describe("resolveManagedProjects (PJR-QYGZ)", () => {
  let parent: string | undefined;

  afterEach(() => {
    if (parent) rmSync(parent, { recursive: true, force: true });
    parent = undefined;
  });

  function fixture(): { hub: string } {
    parent = mkdtempSync(join(tmpdir(), "specdojo-coordinator-resolve-"));
    const hub = join(parent, "hub");
    mkdirSync(hub);
    mkdirSync(join(parent, "other"));
    return { hub };
  }

  function config(
    manages: string[],
    external: SpecDojoConfig["external_projects"],
  ): SpecDojoConfig {
    return {
      version: 1,
      projects: { "prj-0000": { coordinator: { manages } }, "prj-0001": {} },
      external_projects: external,
    };
  }

  it("keys same-repository and other-repository projects by (project_id, repository)", () => {
    const { hub } = fixture();
    const managed = resolveManagedProjects(
      hub,
      config(["prj-0001", "other"], { other: { path: "../other", project_id: "prj-0001" } }),
      "prj-0000",
    );
    expect(
      managed.map(({ label, kind, projectId, repository }) => [label, kind, projectId, repository]),
    ).toEqual([
      ["prj-0001", "local", "prj-0001", "hub"],
      ["other", "external", "prj-0001", "other"],
    ]);
  });

  it("rejects two values that resolve to the same key and values that do not resolve", () => {
    const { hub } = fixture();
    expect(() =>
      resolveManagedProjects(
        hub,
        config(["prj-0001", "self", "nowhere"], { self: { path: ".", project_id: "prj-0001" } }),
        "prj-0000",
      ),
    ).toThrow(
      /"nowhere" is neither a project id[\s\S]*"prj-0001" and "self" both resolve to project prj-0001 in repository hub/,
    );
    expect(() => resolveManagedProjects(hub, config([], {}), "prj-0000")).toThrow(
      /coordinator\.manages is not set/,
    );
    expect(() => resolveManagedProjects(hub, config(["prj-0001"], {}), "prj-0009")).toThrow(
      /Unknown coordinator project: prj-0009/,
    );
  });
});

describe("collect judgments shared with the register (PJR-QYGZ)", () => {
  it("uses the depends_on judgment of registerDependencyBlockReason", () => {
    const local = new Map([
      ["PJR-0001", item("PJR-0001", { status: "done" })],
      ["PJR-0002", item("PJR-0002")],
    ]);
    const noOther = (projectId: string): Map<string, PjrItem> => {
      throw new Error(`depends_on: unknown project ${projectId}`);
    };
    expect(
      dependencyBlockReason(
        "prj-0001",
        item("PJR-0003", { dependsOn: ["PJR-0001"] }),
        local,
        noOther,
      ),
    ).toBeUndefined();
    expect(
      dependencyBlockReason(
        "prj-0001",
        item("PJR-0003", { dependsOn: ["PJR-0001", "PJR-0002"] }),
        local,
        noOther,
      ),
    ).toBe("Unfinished depends_on: PJR-0002 (open)");
    expect(
      dependencyBlockReason(
        "prj-0001",
        item("PJR-0003", { dependsOn: ["prj-0002:PJR-0001"] }),
        local,
        noOther,
      ),
    ).toBe("depends_on: unknown project prj-0002");
  });

  it("uses the inbox judgment of collectRegisterInboxEntries", () => {
    const foreign = addEvent({ origin_project: "prj-0002" });
    expect(registerInboxOrigins(item("PJR-0001"), [foreign], "prj-0001")).toEqual(["prj-0002"]);
    expect(registerInboxOrigins(item("PJR-0001"), [addEvent()], "prj-0001")).toBeUndefined();
    expect(
      registerInboxOrigins(item("PJR-0001", { status: "in-progress" }), [foreign], "prj-0001"),
    ).toBeUndefined();
    expect(
      registerInboxOrigins(item("PJR-0001"), [foreign, addEvent({ action: "triage" })], "prj-0001"),
    ).toBeUndefined();
    expect(
      registerInboxOrigins(
        item("PJR-0001"),
        [addEvent({ origin_project: "prj-0001", origin_repository: "dojo" })],
        "prj-0001",
        (projectId, repository) => `${repository}-alias`,
      ),
    ).toEqual(["dojo-alias"]);
  });
});

describe("collect options and table (PJR-QYGZ)", () => {
  it("parses --status and rejects unknown statuses", () => {
    expect(parseCollectStatuses(undefined)).toEqual(["open", "in-progress", "waiting", "review"]);
    expect(parseCollectStatuses("open, done,open")).toEqual(["open", "done"]);
    expect(() => parseCollectStatuses("open,closed")).toThrow(/Invalid --status: closed/);
    expect(() => parseCollectStatuses(" , ")).toThrow(/at least one status/);
  });

  it("renders item rows and unreadable rows", () => {
    const result: CoordinatorCollectResult = {
      coordinator: "prj-0000",
      collected_at: "2026-12-13T00:00:00Z",
      statuses: ["open"],
      projects: [],
      rows: [
        {
          ref: "prj-0001:PJR-0001",
          project_id: "prj-0001",
          repository: "hub",
          id: "PJR-0001",
          title: "項目",
          type: "todo",
          status: "open",
          priority: "high",
          difficulty: null,
          due_on: "2026-12-24",
          start_on: null,
          depends_on: {
            refs: ["PJR-0002"],
            blocked: true,
            reason: "Unfinished depends_on: PJR-0002 (open)",
          },
          epic: ["PJR-0003"],
          autopilot: { value: "approved", by: "Kaz", approval_ref: null },
          inbox: { listed: true, origins: ["prj-0002"] },
          last_event: { ts: "2026-12-13T00:00:00Z", action: "update", actor: "Kaz" },
        },
        {
          ref: "gone:",
          project_id: "prj-0001",
          repository: "gone",
          status: "unreadable",
          reason: "path does not exist",
        },
      ],
    };
    const lines = formatCoordinatorTable(result).trimEnd().split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toMatch(/^ref\s+repository\s+type\s+status\s+priority\s+due_on\s+depends_on/);
    expect(lines[1]).toContain("PJR-0002 (blocked)");
    expect(lines[1]).toContain("approved (Kaz)");
    expect(lines[1]).toMatch(/\s項目$/);
    expect(lines[2]).toMatch(/^gone:\s+gone\s+-\s+unreadable\s.*path does not exist$/);
  });
});
