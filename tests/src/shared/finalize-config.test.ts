import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  finalizeRequiresApproval,
  validateFinalizeConfig,
} from "../../../src/shared/finalize-config.js";
import { loadConfig } from "../../../src/shared/specdojo-config.js";

describe("validateFinalizeConfig", () => {
  it.each([undefined, {}, { require_approval: true }, { require_approval: false }])(
    "accepts %j",
    (finalize) => {
      expect(validateFinalizeConfig("prj-0001", finalize)).toEqual([]);
    },
  );

  it.each([
    [true, "projects.prj-0001.finalize must be an object with require_approval"],
    [
      { require_approval: "true" },
      "projects.prj-0001.finalize.require_approval must be true or false",
    ],
    [{ strict: true }, 'projects.prj-0001.finalize: unknown key "strict"'],
  ])("rejects %j", (finalize, message) => {
    expect(validateFinalizeConfig("prj-0001", finalize)).toEqual([message]);
  });
});

describe("finalizeRequiresApproval", () => {
  it("is on only for require_approval: true", () => {
    expect(finalizeRequiresApproval({ finalize: { require_approval: true } })).toBe(true);
    for (const project of [undefined, null, {}, { finalize: {} }]) {
      expect(finalizeRequiresApproval(project)).toBe(false);
    }
    expect(finalizeRequiresApproval({ finalize: { require_approval: false } })).toBe(false);
  });
});

describe("loadConfig with finalize", () => {
  let root: string | undefined;

  function writeConfig(finalize: unknown): string {
    root = mkdtempSync(join(tmpdir(), "specdojo-finalize-config-"));
    mkdirSync(join(root, ".specdojo"), { recursive: true });
    writeFileSync(
      join(root, ".specdojo", "specdojo.config.json"),
      JSON.stringify({ version: 1, projects: { "prj-0001": { finalize } } }),
      "utf8",
    );
    return root;
  }

  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true });
    root = undefined;
  });

  it("reads require_approval of the project", () => {
    const { config } = loadConfig(writeConfig({ require_approval: true }));

    expect(finalizeRequiresApproval(config?.projects["prj-0001"])).toBe(true);
  });

  it("stops on a value that is not a boolean", () => {
    expect(() => loadConfig(writeConfig({ require_approval: "yes" }))).toThrow(
      "projects.prj-0001.finalize.require_approval must be true or false",
    );
  });
});
