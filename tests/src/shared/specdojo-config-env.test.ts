import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadConfig, selectConfigProjectId } from "../../../src/shared/specdojo-config.js";

describe("loadConfig with a .env in the repository root", () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "specdojo-config-env-"));
    mkdirSync(join(root, ".specdojo"));
    writeFileSync(
      join(root, ".specdojo", "specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: "prj-current",
        projects: { "prj-first": {}, "prj-current": {}, "prj-file": {}, "prj-caller": {} },
      }),
      "utf8",
    );
    writeFileSync(
      join(root, ".env"),
      "SPECDOJO_PROJECT=prj-file\nFIXTURE_ENV_FILE_NAME=from-file\n",
      "utf8",
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  });

  it("does not change the environment and selects the project from the config", () => {
    vi.stubEnv("SPECDOJO_PROJECT", undefined);
    const before = { ...process.env };

    const { config } = loadConfig(root);

    expect({ ...process.env }).toEqual(before);
    expect(process.env.FIXTURE_ENV_FILE_NAME).toBeUndefined();
    expect(selectConfigProjectId(config, undefined, root)).toBe("prj-current");
  });

  it("keeps the order: option, environment of the caller, config", () => {
    vi.stubEnv("SPECDOJO_PROJECT", "prj-caller");

    const { config } = loadConfig(root);

    expect(selectConfigProjectId(config, undefined, root)).toBe("prj-caller");
    expect(selectConfigProjectId(config, "prj-first", root)).toBe("prj-first");
  });
});
