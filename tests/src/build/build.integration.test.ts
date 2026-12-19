import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { generateWorktreeArtifacts, gitEnvironment } from "../../../src/exec/worktree.js";

// 生成物（git 管理外の generated/）が無い状態から `specdojo build`（--project なし）が
// 通ることを、実 CLI の子プロセスで確認する。

// Vitest はリポジトリ直下を cwd にして実行される。
const REPO_ROOT = resolve(process.cwd());
const PROJECT_IDS = ["prj-0001", "prj-0002"] as const;
const REGISTER_REL = "controls/project-register";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function registerDir(root: string, projectId: string): string {
  return join(root, "docs", "ja", "projects", projectId, REGISTER_REL);
}

function generatedRegisterIndex(root: string, projectId: string): string {
  return join(registerDir(root, projectId), "generated", "pjr-index.md");
}

function createTwoProjectFixture(): string {
  const root = mkdtempSync(join(tmpdir(), "specdojo-build-multi-project-"));
  tempDirs.push(root);
  mkdirSync(join(root, ".specdojo"), { recursive: true });
  // current_project は先頭ではない project を指し、対象外 project の登録簿も必要になる構成にする。
  const config = {
    version: 1,
    current_project: "prj-0002",
    projects: Object.fromEntries(
      PROJECT_IDS.map((id) => [
        id,
        { base_path: `docs/ja/projects/${id}`, project_register_path: REGISTER_REL },
      ]),
    ),
  };
  writeFileSync(
    join(root, ".specdojo", "specdojo.config.json"),
    `${JSON.stringify(config, null, 2)}\n`,
    "utf8",
  );
  for (const id of PROJECT_IDS) {
    mkdirSync(registerDir(root, id), { recursive: true });
  }
  // build は各段を fixture 側の node_modules/.bin/tsx で起動し直すため、依存を参照させる。
  // index build は node_modules を走査対象から除外する。
  symlinkSync(join(REPO_ROOT, "node_modules"), join(root, "node_modules"), "dir");
  return root;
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
      env: { ...gitEnvironment(), CI: "true", LEFTHOOK: "0" },
    },
  );
}

function runBuild(cwd: string): SpawnSyncReturns<string> {
  return runCli(cwd, ["build"]);
}

describe("specdojo build without --project", () => {
  it(
    "continues past a project whose documents live on another branch",
    { timeout: 120_000 },
    () => {
      const root = createTwoProjectFixture();
      const configPath = join(root, ".specdojo", "specdojo.config.json");
      const config = JSON.parse(readFileSync(configPath, "utf8"));
      // 先頭の project を文書なしにし、exec・catalog・dashboard も欠落を許容することを確認する。
      config.projects = {
        "prj-0000": {
          base_path: "docs/ja/projects/prj-0000",
          project_register_path: REGISTER_REL,
          schedule_path: "schedule",
          execution_path: "execution",
          catalog_path: "catalog",
        },
        ...config.projects,
      };
      writeFileSync(configPath, JSON.stringify(config), "utf8");

      const result = runBuild(root);

      expect(result.status, result.stderr).toBe(0);
      expect(result.stdout).toContain("skip: register build (prj-0000)");
      expect(result.stdout).toContain("all steps completed");
      for (const id of PROJECT_IDS) {
        expect(existsSync(generatedRegisterIndex(root, id))).toBe(true);
      }
      expect(existsSync(registerDir(root, "prj-0000"))).toBe(false);
    },
  );

  it(
    "fails with scaffold guidance for an explicitly selected absent register",
    { timeout: 120_000 },
    () => {
      const root = createTwoProjectFixture();
      rmSync(registerDir(root, "prj-0001"), { recursive: true });

      const result = runCli(root, ["build", "--project", "prj-0001"]);

      expect(result.status).toBe(1);
      expect(result.stderr).toContain("specdojo register scaffold --project prj-0001");
      expect(result.stdout).not.toContain("all steps completed");
    },
  );

  it(
    "builds immediately after init creates a small catalog with empty domains",
    { timeout: 120_000 },
    () => {
      const root = mkdtempSync(join(tmpdir(), "specdojo-build-small-catalog-"));
      tempDirs.push(root);
      const initializedGit = spawnSync("git", ["init", "--quiet"], {
        cwd: root,
        encoding: "utf8",
        env: gitEnvironment(),
      });
      expect(initializedGit.status, initializedGit.stderr).toBe(0);
      writeFileSync(
        join(root, "package.json"),
        `${JSON.stringify({ name: "fixture", private: true, scripts: {} }, null, 2)}\n`,
        "utf8",
      );
      symlinkSync(join(REPO_ROOT, "node_modules"), join(root, "node_modules"), "dir");

      const initialized = runCli(root, [
        "init",
        "--yes",
        "--provider",
        "claude",
        "--exec",
        "--catalog",
        "small",
      ]);
      expect(initialized.status, initialized.stderr || initialized.stdout).toBe(0);

      const catalogPath = join(root, "docs/ja/projects/prj-0001/010-deliverables-catalog");
      const emptyCatalogs = readdirSync(catalogPath).filter(
        (file) =>
          /^dct-.+\.yaml$/.test(file) &&
          file !== "dct-index.yaml" &&
          readFileSync(join(catalogPath, file), "utf8").includes("groups: []"),
      );
      expect(emptyCatalogs.length).toBeGreaterThan(0);

      const result = runBuild(root);

      expect(result.status, result.stderr || result.stdout).toBe(0);
      expect(result.stderr).not.toContain("groups must be a non-empty array");
    },
  );

  it(
    "builds every project's register so index build succeeds from a clean checkout",
    { timeout: 120_000 },
    () => {
      const root = createTwoProjectFixture();
      for (const id of PROJECT_IDS) {
        expect(existsSync(generatedRegisterIndex(root, id))).toBe(false);
      }

      const result = runBuild(root);

      expect(result.stderr).not.toContain("Generated project register index is missing");
      expect(result.status).toBe(0);
      for (const id of PROJECT_IDS) {
        expect(readFileSync(generatedRegisterIndex(root, id), "utf8")).toContain(
          `id: ${id}:pjr-index`,
        );
      }
      expect(existsSync(join(root, ".specdojo", "doc-index.json"))).toBe(true);
    },
  );

  it(
    "lets exec worktree preparation generate artifacts for the same two-project fixture",
    { timeout: 120_000 },
    async () => {
      const root = createTwoProjectFixture();
      // worktree の checkout にある CLI として、このリポジトリの src を参照させる。
      symlinkSync(join(REPO_ROOT, "src"), join(root, "src"), "dir");

      await expect(generateWorktreeArtifacts(root)).resolves.toBeUndefined();

      for (const id of PROJECT_IDS) {
        expect(existsSync(generatedRegisterIndex(root, id))).toBe(true);
      }
    },
  );
});
