import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  areCoordinatorMessagesEnabled,
  validateCoordinatorDeclarations,
} from "../../../src/shared/coordinator-config.js";
import { loadConfig } from "../../../src/shared/specdojo-config.js";

const scope = { projectIds: ["prj-0000", "prj-0001"], externalAliases: ["other"] };

describe("validateCoordinatorDeclarations (PJR-QYGZ)", () => {
  it("accepts project ids and external_projects aliases", () => {
    expect(
      validateCoordinatorDeclarations(
        "prj-0000",
        { coordinator: { manages: ["prj-0001", "other"] } },
        scope,
      ),
    ).toEqual([]);
    expect(
      validateCoordinatorDeclarations(
        "prj-0001",
        { coordinated_by: { project: "prj-0000" } },
        scope,
      ),
    ).toEqual([]);
  });

  it("rejects unknown values, the project itself, repeats, bad shapes and unknown keys", () => {
    expect(
      validateCoordinatorDeclarations(
        "prj-0000",
        { coordinator: { manages: ["prj-0000", "prj-0001", "prj-0001", "nowhere"], extra: {} } },
        scope,
      ),
    ).toEqual([
      'projects.prj-0000.coordinator: unknown key "extra"',
      'projects.prj-0000.coordinator.manages must not list the coordinator project itself ("prj-0000")',
      'projects.prj-0000.coordinator.manages lists "prj-0001" more than once',
      'projects.prj-0000.coordinator.manages "nowhere" is neither a project id in projects nor an ' +
        "alias in external_projects (projects: prj-0000, prj-0001; external_projects: other)",
    ]);
    expect(
      validateCoordinatorDeclarations("prj-0000", { coordinator: { manages: [] } }, scope),
    ).toEqual([
      "projects.prj-0000.coordinator.manages must be a non-empty array of project ids or external_projects aliases",
    ]);
    expect(
      validateCoordinatorDeclarations(
        "prj-0001",
        { coordinated_by: { project: "prj-0001" } },
        scope,
      ),
    ).toEqual([
      'projects.prj-0001.coordinated_by.project must not be the project itself ("prj-0001")',
    ]);
    expect(
      validateCoordinatorDeclarations("prj-0001", { coordinated_by: "prj-0000" }, scope),
    ).toEqual(["projects.prj-0001.coordinated_by must be an object with project"]);
  });

  it("reads coordinator.messages.enabled, off by default (PJR-8WQ9)", () => {
    const validate = (messages: unknown): string[] =>
      validateCoordinatorDeclarations(
        "prj-0000",
        { coordinator: { manages: ["prj-0001"], messages } },
        scope,
      );
    expect(validate({})).toEqual([]);
    expect(validate({ enabled: true })).toEqual([]);
    expect(validate(true)).toEqual(["projects.prj-0000.coordinator.messages must be an object"]);
    expect(validate({ enabled: "yes", poll: 5 })).toEqual([
      'projects.prj-0000.coordinator.messages: unknown key "poll"',
      "projects.prj-0000.coordinator.messages.enabled must be true or false",
    ]);

    const manages = ["prj-0001"];
    expect(areCoordinatorMessagesEnabled(undefined)).toBe(false);
    expect(areCoordinatorMessagesEnabled({ manages })).toBe(false);
    expect(areCoordinatorMessagesEnabled({ manages, messages: {} })).toBe(false);
    expect(areCoordinatorMessagesEnabled({ manages, messages: { enabled: true } })).toBe(true);
  });
});

describe("loadConfig with coordinator declarations (PJR-QYGZ)", () => {
  let root: string | undefined;

  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true });
    root = undefined;
    vi.restoreAllMocks();
  });

  function writeConfig(config: Record<string, unknown>): string {
    root = mkdtempSync(join(tmpdir(), "specdojo-coordinator-config-"));
    mkdirSync(join(root, ".specdojo"));
    writeFileSync(join(root, ".specdojo/specdojo.config.json"), JSON.stringify(config));
    return root;
  }

  it("loads a valid declaration and rejects an unresolvable one with the reason", () => {
    vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const valid = writeConfig({
      version: 1,
      projects: {
        "prj-0000": { coordinator: { manages: ["prj-0001", "other"] } },
        "prj-0001": { coordinated_by: { project: "prj-0000" } },
      },
      external_projects: { other: { path: "../other", project_id: "prj-0001" } },
    });
    expect(loadConfig(valid).config?.projects["prj-0000"].coordinator).toEqual({
      manages: ["prj-0001", "other"],
    });
    rmSync(valid, { recursive: true, force: true });

    const invalid = writeConfig({
      version: 1,
      projects: {
        "prj-0000": { coordinator: { manages: ["prj-0002"] } },
        "prj-0001": { coordinated_by: { project: "nowhere" } },
      },
    });
    expect(() => loadConfig(invalid)).toThrow(
      /coordinator\.manages "prj-0002" is neither[\s\S]*coordinated_by\.project "nowhere" is neither/,
    );
  });
});
