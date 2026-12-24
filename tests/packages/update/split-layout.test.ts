import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EXIT_OK, runUpdate, type UpdateDeps } from "../../../packages/update/src/run.js";

// `.specdojo/` と `package.json` を別のディレクトリに置いた構成（PJR-56WX の F19）。

let base: string;
let repo: string;

function writeJson(filePath: string, value: unknown): void {
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

beforeEach(() => {
  base = mkdtempSync(path.join(tmpdir(), "specdojo-update-split-"));
  repo = path.join(base, "repo");
  mkdirSync(path.join(repo, ".git"), { recursive: true });
  writeJson(path.join(repo, "package.json"), { devDependencies: { specdojo: "^0.19.0" } });
  writeJson(path.join(repo, "node_modules/specdojo/package.json"), {
    name: "specdojo",
    version: "0.19.0",
    bin: { specdojo: "dist/specdojo.js" },
  });
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

async function dryRunFrom(cwd: string): Promise<{ exitCode: number; output: string }> {
  const output: string[] = [];
  const unused = () => Promise.reject(new Error("not used"));
  const deps: UpdateDeps = {
    write: (text) => {
      output.push(text);
    },
    ask: () => Promise.resolve(""),
    interactive: false,
    resolveRegistryVersion: () => Promise.resolve("0.19.0"),
    readTarballVersion: unused,
    materializePackage: unused,
    makeTempDir: unused,
    removeDir: () => Promise.resolve(),
    runCommand: unused,
  };
  const { exitCode } = await runUpdate({ repoRoot: repo, cwd, dryRun: true, yes: false }, deps);
  return { exitCode, output: output.join("") };
}

describe("runUpdate when .specdojo and package.json are in different directories", () => {
  it("warns with both places that the notices and the distributed files are not checked", async () => {
    const docs = path.join(repo, "docs-repo");
    writeJson(path.join(docs, ".specdojo/specdojo.config.json"), { version: 1, projects: {} });
    mkdirSync(path.join(docs, "nested"));

    const actual = await dryRunFrom(path.join(docs, "nested"));

    expect(actual.exitCode).toBe(EXIT_OK);
    expect(actual.output).toContain("WARN:");
    expect(actual.output).toContain(path.join(docs, ".specdojo/specdojo.config.json"));
    expect(actual.output).toContain(repo);
    expect(actual.output).toContain("migration notices");
    expect(actual.output).toContain("distributed files");
  });

  it("warns when no config is found from the current directory", async () => {
    const actual = await dryRunFrom(repo);

    expect(actual.output).toContain("WARN: .specdojo/specdojo.config.json was not found in");
  });

  it("does not warn when both are in the same directory", async () => {
    writeJson(path.join(repo, ".specdojo/specdojo.config.json"), { version: 1, projects: {} });
    mkdirSync(path.join(repo, "docs"));

    const actual = await dryRunFrom(path.join(repo, "docs"));

    expect(actual.output).not.toContain("WARN:");
  });
});
