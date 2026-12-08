import { Command } from "commander";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { load } from "js-yaml";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerExecCommands } from "../../../src/exec/commands.js";
import { registerConfigCommands } from "../../../src/shared/specdojo-config.js";
import { writeGradeRunFixture } from "../../helpers/grade-run-fixture.js";

// Each test returns here before removing its directory: Windows cannot remove the current directory.
const originalCwd = process.cwd();
const roots: string[] = [];
let stderr: string[] = [];

async function runCli(args: string[]): Promise<void> {
  const program = new Command();
  program.exitOverride();
  registerConfigCommands(program);
  registerExecCommands(program);
  await program.parseAsync(args, { from: "user" });
}

function makeRepo(viewpointsPath: string | undefined): string {
  const root = mkdtempSync(join(tmpdir(), "specdojo-viewpoints-scaffold-"));
  roots.push(root);
  writeGradeRunFixture(root);
  const configPath = join(root, ".specdojo", "specdojo.config.json");
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  if (viewpointsPath) config.projects.test.viewpoints_path = viewpointsPath;
  else delete config.projects.test.viewpoints_path;
  writeFileSync(configPath, JSON.stringify(config), "utf8");
  return root;
}

function snapshotFiles(root: string): Record<string, string> {
  const files: Record<string, string> = {};
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else files[relative(root, path).split("\\").join("/")] = readFileSync(path, "utf8");
    }
  };
  walk(root);
  return Object.fromEntries(Object.entries(files).sort(([a], [b]) => a.localeCompare(b)));
}

async function runIn(root: string, args: string[]): Promise<void> {
  process.chdir(root);
  try {
    await runCli(args);
  } finally {
    process.chdir(originalCwd);
  }
}

beforeEach(() => {
  stderr = [];
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
    stderr.push(String(chunk));
    return true;
  });
});

afterEach(() => {
  process.chdir(originalCwd);
  vi.restoreAllMocks();
  process.exitCode = undefined;
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("config scaffold --viewpoints", () => {
  it("writes the same files as exec scaffold without --provider", async () => {
    const viaConfig = makeRepo("project/review.yaml");
    const viaExec = makeRepo("project/review.yaml");

    await runIn(viaConfig, ["config", "scaffold", "--viewpoints", "--project", "test"]);
    await runIn(viaExec, ["exec", "scaffold", "--project", "test"]);

    expect(snapshotFiles(viaConfig)).toEqual(snapshotFiles(viaExec));
    expect(load(readFileSync(join(viaConfig, "project", "review.yaml"), "utf8"))).toMatchObject({
      id: "test:pm-review-viewpoints",
      extends: "specdojo:pm-review-viewpoints",
      status: "draft",
    });
    expect(process.exitCode).toBeUndefined();
  });

  it("writes nothing with --dry-run", async () => {
    const root = makeRepo("project/review.yaml");

    await runIn(root, ["config", "scaffold", "--viewpoints", "--project", "test", "--dry-run"]);

    expect(existsSync(join(root, "project"))).toBe(false);
    expect(process.exitCode).toBeUndefined();
  });

  it("keeps an existing file without --force and overwrites it with --force", async () => {
    const root = makeRepo("viewpoints.yaml");
    const outputPath = join(root, "viewpoints.yaml");
    writeFileSync(outputPath, "custom: true\n", "utf8");

    await runIn(root, ["config", "scaffold", "--viewpoints", "--project", "test"]);
    expect(readFileSync(outputPath, "utf8")).toBe("custom: true\n");

    await runIn(root, ["config", "scaffold", "--viewpoints", "--project", "test", "--force"]);
    expect(load(readFileSync(outputPath, "utf8"))).toMatchObject({
      extends: "specdojo:pm-review-viewpoints",
    });
  });

  it("writes nothing when the project has no viewpoints_path", async () => {
    const root = makeRepo(undefined);
    const before = snapshotFiles(root);

    await runIn(root, ["config", "scaffold", "--viewpoints"]);

    expect(snapshotFiles(root)).toEqual(before);
    expect(process.exitCode).toBeUndefined();
  });

  it("reports an unknown project", async () => {
    const root = makeRepo("project/review.yaml");

    await runIn(root, ["config", "scaffold", "--viewpoints", "--project", "missing"]);

    expect(process.exitCode).toBe(1);
    expect(stderr.join("")).toContain("Unknown project: missing");
  });
});

describe("exec scaffold deprecation", () => {
  it("warns with config scaffold --viewpoints when --provider is omitted", async () => {
    const root = makeRepo("project/review.yaml");

    await runIn(root, ["exec", "scaffold", "--project", "test"]);

    expect(stderr.join("")).toContain(
      "WARN: exec scaffold is deprecated. Use: specdojo config scaffold --viewpoints",
    );
  });

  it("still writes without --provider under --dry-run and warns about the difference", async () => {
    const root = makeRepo("project/review.yaml");

    await runIn(root, ["exec", "scaffold", "--project", "test", "--dry-run"]);

    expect(existsSync(join(root, "project", "review.yaml"))).toBe(true);
    expect(stderr.join("")).toContain("config scaffold --viewpoints --dry-run does not write");
  });

  it.each(["claude", "codex", "copilot", "opencode"])(
    "writes the same %s provider files as config scaffold --provider and warns",
    async (provider) => {
      const viaConfig = makeRepo("project/review.yaml");
      const viaExec = makeRepo("project/review.yaml");

      await runIn(viaConfig, ["config", "scaffold", "--provider", provider]);
      await runIn(viaExec, ["exec", "scaffold", "--provider", provider]);

      expect(snapshotFiles(viaExec)).toEqual(snapshotFiles(viaConfig));
      expect(stderr.join("")).toContain(
        `WARN: exec scaffold is deprecated. Use: specdojo config scaffold --provider ${provider}`,
      );
    },
  );
});
