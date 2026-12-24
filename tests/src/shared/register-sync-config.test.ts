import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { isProjectSyncEnabled, loadConfig } from "../../../src/shared/specdojo-config.js";

describe("removed register_sync configuration (0.19.0)", () => {
  let root: string;

  function write(name: string, value: unknown): void {
    writeFileSync(join(root, ".specdojo", name), JSON.stringify(value));
  }

  function setup(project: Record<string, unknown>): void {
    root = mkdtempSync(join(tmpdir(), "specdojo-register-sync-config-"));
    mkdirSync(join(root, ".specdojo"));
    write("specdojo.config.json", { version: 1, projects: { example: project } });
  }

  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true });
  });

  it.each([{}, { enabled: false }, { enabled: true }, null, "origin", { unknown: true }])(
    "stops loading the shared config with the migration guidance for %j",
    (sync) => {
      setup({ register_sync: sync });
      expect(() => loadConfig(root)).toThrow(
        /projects\.example\.register_sync was removed in specdojo 0\.19\.0\. Replace it with "sync": .*register-operation-guide/su,
      );
    },
  );

  it("names the sync value that replaces enabled and remote", () => {
    setup({ register_sync: { enabled: true, remote: "team" } });
    expect(() => loadConfig(root)).toThrow(
      'Replace it with "sync": {"enabled":true,"remote":"team"}.',
    );
  });

  it("points a custom register_sync.branch at the per-kind sync branches", () => {
    setup({ register_sync: { enabled: true, branch: "bookkeeping/example" } });
    expect(() => loadConfig(root)).toThrow(
      'register_sync.branch ("bookkeeping/example") has no single replacement: name the branches ' +
        "in sync.branches.register.branch and sync.branches.exec-events.branch instead.",
    );
  });

  it("stops even when sync is set next to it", () => {
    setup({ sync: { enabled: true }, register_sync: { enabled: true } });
    expect(() => loadConfig(root)).toThrow("register_sync was removed");
  });

  it("stops loading the local config with the same guidance", () => {
    setup({});
    write("specdojo.local.config.json", {
      version: 1,
      projects: { example: { register_sync: { enabled: true } } },
    });
    expect(() => loadConfig(root)).toThrow(
      /specdojo\.local\.config\.json.*projects\.example\.register_sync was removed in specdojo 0\.19\.0\. Replace it with "sync": \{"enabled":true\}.*register-operation-guide/su,
    );
  });
});

describe("project sync configuration", () => {
  let root: string;

  function config(project: Record<string, unknown>): ReturnType<typeof loadConfig> {
    root = mkdtempSync(join(tmpdir(), "specdojo-sync-config-"));
    mkdirSync(join(root, ".specdojo"));
    writeFileSync(
      join(root, ".specdojo/specdojo.config.json"),
      JSON.stringify({ version: 1, projects: { example: project } }),
    );
    return loadConfig(root);
  }

  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true });
  });

  it.each([
    { enabled: true },
    { enabled: true, remote: "team" },
    { enabled: true, fetch_timeout_seconds: 1 },
    { enabled: true, fetch_timeout_seconds: 86400 },
    {
      enabled: true,
      branches: {
        register: { branch: "sync/example/register" },
        "exec-events": { branch: "sync/example/exec-events" },
      },
    },
    { enabled: false, branches: { register: {} } },
  ])("accepts sync settings %j", (sync) => {
    expect(config({ sync }).config?.projects.example.sync).toEqual(sync);
  });

  it.each([
    { enabled: "true" },
    { branch: "project/example/register" },
    { remote: "--all" },
    { fetch_timeout_seconds: 0 },
    { fetch_timeout_seconds: 1.5 },
    { fetch_timeout_seconds: 86401 },
    { fetch_timeout_seconds: "600" },
    { branches: [] },
    { branches: { exec: { branch: "project/example/sync/exec" } } },
    { branches: { register: { branch: " " } } },
    { branches: { register: { branch: "a", remote: "origin" } } },
  ])("rejects malformed sync settings %j", (sync) => {
    expect(() => config({ sync })).toThrow("sync must contain only");
  });

  it("treats only sync.enabled as enabling synchronization", () => {
    expect(isProjectSyncEnabled({ sync: { enabled: true } })).toBe(true);
    expect(isProjectSyncEnabled({ sync: { enabled: false } })).toBe(false);
    expect(isProjectSyncEnabled(undefined)).toBe(false);
  });
});
