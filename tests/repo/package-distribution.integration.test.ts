import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { gitEnvironment } from "../../src/shared/git-environment.js";

// PJR-W008: after PJR-DK3Q the npm package is built in the product repository (specdojo-cli) and
// the project documents live in the project repository (specdojo-specdojo). Pack the package the
// way `npm publish` does, check what the tarball carries, and use the unpacked package as the only
// kata source while initializing an empty repository and keeping its register.

// Vitest はリポジトリ直下を cwd にして実行される。
const REPO_ROOT = resolve(process.cwd());
const SHIPPED_DOC_PREFIXES = ["docs/ja/specdojo/", "docs/en/specdojo/", "docs/specdojo/"];
const SCHEMA_DIR = "docs/specdojo/schemas/v1";

let workDir: string;
let packedFiles: string[];
let packageRoot: string;

function expectSuccess(result: SpawnSyncReturns<string>): void {
  expect(result.status, `stdout:\n${result.stdout}\nstderr:\n${result.stderr}`).toBe(0);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// `npm pack --json` は配列の先頭に tarball の名前と収録したファイルを返す。
function parsePackOutput(stdout: string): { filename: string; files: string[] } {
  const parsed: unknown = JSON.parse(stdout.slice(stdout.indexOf("[")));
  const first: unknown = Array.isArray(parsed) ? parsed[0] : undefined;
  if (!isRecord(first) || typeof first.filename !== "string" || !Array.isArray(first.files)) {
    throw new Error(`unexpected npm pack output: ${stdout}`);
  }
  const files = first.files.map((file: unknown) => {
    if (!isRecord(file) || typeof file.path !== "string") {
      throw new Error(`unexpected npm pack file entry: ${JSON.stringify(file)}`);
    }
    return file.path;
  });
  return { filename: first.filename, files: files.sort() };
}

function runCli(cwd: string, args: string[]): SpawnSyncReturns<string> {
  return spawnSync(
    process.execPath,
    [
      join(REPO_ROOT, "node_modules", ".bin", "tsx"),
      join(REPO_ROOT, "src", "specdojo.ts"),
      ...args,
    ],
    {
      cwd,
      encoding: "utf8",
      env: { ...gitEnvironment(), CI: "true", LEFTHOOK: "0", SPECDOJO_PACKAGE_ROOT: packageRoot },
    },
  );
}

beforeAll(() => {
  workDir = mkdtempSync(join(tmpdir(), "specdojo-package-"));
  const packDir = join(workDir, "pack");
  mkdirSync(packDir);
  // prepack の build は型・schema の収録に関わらないため流さない（dist は別に確かめる）。
  const pack = spawnSync(
    "npm",
    ["pack", "--json", "--ignore-scripts", "--pack-destination", packDir],
    { cwd: REPO_ROOT, encoding: "utf8", env: gitEnvironment() },
  );
  expectSuccess(pack);
  const { filename, files } = parsePackOutput(pack.stdout);
  packedFiles = files;
  const unpackDir = join(workDir, "unpacked");
  mkdirSync(unpackDir);
  expectSuccess(
    spawnSync("tar", ["-xzf", join(packDir, filename), "-C", unpackDir], { encoding: "utf8" }),
  );
  packageRoot = join(unpackDir, "package");
}, 120000);

afterAll(() => {
  if (workDir) rmSync(workDir, { recursive: true, force: true });
});

describe("npm package contents", () => {
  it("carries the kata, the schemas and the templates", () => {
    const schemas = readdirSync(join(REPO_ROOT, SCHEMA_DIR))
      .filter((name) => name.endsWith(".schema.yaml"))
      .map((name) => `${SCHEMA_DIR}/${name}`);

    expect(schemas.length).toBeGreaterThan(0);
    expect(packedFiles).toEqual(
      expect.arrayContaining([
        "package.json",
        "docs/ja/specdojo/rulebooks/pjr-rulebook.md",
        "docs/ja/specdojo/templates/pjr-index-template.md",
        "docs/en/specdojo/templates/pjr-index-template.md",
        ...readdirSync(join(REPO_ROOT, "docs/en/specdojo/exec-templates")).map(
          (name) => `docs/en/specdojo/exec-templates/${name}`,
        ),
        "docs/en/specdojo/exec-templates/xep-register-template.md",
        "docs/en/specdojo/defaults/pm-review-viewpoints.yaml",
        "templates/init-agent-members.yaml",
        "lib/yaml-metadata.cjs",
        ...schemas,
      ]),
    );
  });

  it("leaves the project documents, the product documents and the repository settings out", () => {
    const outside = packedFiles.filter(
      (file) =>
        /^(?:docs\/ja\/projects|docs\/ja\/product|\.specdojo|src|tests|packages)\//u.test(file) ||
        (file.startsWith("docs/") &&
          (!SHIPPED_DOC_PREFIXES.some((prefix) => file.startsWith(prefix)) ||
            file.includes("/generated/"))),
    );

    expect(outside).toEqual([]);
  });
});

describe("empty repository with the packed kata", () => {
  it("initializes a project and adds and reads a register item", () => {
    const repo = join(workDir, "empty");
    mkdirSync(repo);
    expectSuccess(
      spawnSync("git", ["init", "--quiet"], { cwd: repo, env: gitEnvironment(), encoding: "utf8" }),
    );

    expectSuccess(runCli(repo, ["init", "--yes", "--provider", "none"]));
    const add = runCli(repo, [
      "register",
      "add",
      "--type",
      "todo",
      "--title",
      "配布物だけで記帳する",
      "--description",
      "空のリポジトリで登録簿に記帳する",
      "--owner",
      "DEV",
      "--due",
      "2026-12-31",
    ]);
    expectSuccess(add);
    const itemId = /PJR-[0-9A-Z]{4}/u.exec(add.stdout + add.stderr)?.[0];
    const history = runCli(repo, ["register", "history", "--json", "--id", itemId ?? ""]);
    const rulebook = runCli(repo, ["kata", "show", "specdojo:pjr-rulebook"]);
    const status = runCli(repo, ["kata", "status", "--kind", "rulebook"]);

    expect(itemId).toBeDefined();
    expect(existsSync(join(repo, ".specdojo", "specdojo.config.json"))).toBe(true);
    expectSuccess(history);
    expect(history.stdout).toContain(itemId);
    expectSuccess(rulebook);
    expect(rulebook.stdout).toBe(
      readFileSync(join(packageRoot, "docs/ja/specdojo/rulebooks/pjr-rulebook.md"), "utf8"),
    );
    expectSuccess(status);
    expect(status.stdout).toMatch(/^rulebook\treferenced\t.*\tspecdojo:pjr-rulebook\t/mu);
  }, 120000);
});
