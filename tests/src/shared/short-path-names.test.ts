// 場所を比べる所が、Windows の短い名前（8.3 形式）と長い名前を同じ場所とみなすこと（PJR-3XEB）。
// `ALIAS~7` を `repository-long` の短い名前として扱う。短い名前を直さない実装では、どのテストも落ちる。
import { Command } from "commander";
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assertIntegrationCheckout } from "../../../src/exec/handoff.js";
import { prepareRegisterForceRestart } from "../../../src/exec/run/register-restart.js";
import { keepInterruptedRunRecords } from "../../../src/exec/run/superseded-records.js";
import { removeWorktree } from "../../../src/exec/worktree-ops-lifecycle.js";
import { requireInsideWorktree } from "../../../src/exec/worktree-command.js";
import { ensureExecWorktree } from "../../../src/exec/worktree.js";
import { gradeResultPathForDocument } from "../../../src/grade/result.js";
import { isRecordOfOtherDocument } from "../../../src/grade/superseded-records.js";
import { runInit } from "../../../src/init/init.js";
import { isSamePath } from "../../../src/register/branch-push.js";
import { sameRepository } from "../../../src/register/external-project.js";
import type * as ComparablePath from "../../../src/shared/comparable-path.js";
import { localStateDirectory } from "../../../src/shared/local-state.js";
import {
  openableSpecdojoPackagePath,
  specdojoPackageRef,
} from "../../../src/shared/package-paths.js";
import {
  recordPathRules,
  registerRecordPathRoot,
  resetRecordPathRoots,
} from "../../../src/shared/record-paths.js";
import { validateReferences } from "../../../src/shared/reference-directories.js";
import { runItemDirectory } from "../../../src/shared/run-records.js";
import {
  registerConfigCommands,
  specdojoRootDir,
  type SpecDojoConfig,
} from "../../../src/shared/specdojo-config.js";
import { collectedFilePath } from "../../../src/test-docs/cbt/collected.js";
import { writeGradeRunFixture } from "../../helpers/grade-run-fixture.js";

vi.mock("../../../src/shared/comparable-path.js", async (importOriginal) => {
  const { withWindowsShortNames } = await import("../../helpers/short-path-names.js");
  const actual = await importOriginal<typeof ComparablePath>();
  return withWindowsShortNames(actual, [["ALIAS~7", "repository-long"]]);
});

const originalCwd = process.cwd();
let root: string;
// Git が返す形（長い名前）と、利用者の作業場所の形（短い名前）。
let long: string;
let short: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-short-names-")));
  long = join(root, "repository-long");
  short = join(root, "ALIAS~7");
  mkdirSync(long);
  mkdirSync(short);
});

afterEach(() => {
  process.chdir(originalCwd);
  vi.unstubAllEnvs();
  resetRecordPathRoots();
  rmSync(root, { recursive: true, force: true });
});

describe("guards that compare the working tree with the worktree Git reports", () => {
  const context = () => ({
    repoRoot: short,
    schedulePath: join(short, "schedule"),
    executionPath: join(short, "execution"),
  });

  it("refuses to remove the task worktree the command runs in", () => {
    const worktree = { path: long, branch: "exec/t1", name: "t1", created: false };
    expect(() => removeWorktree({ context: context(), worktree, taskId: "t1" })).toThrow(
      "Run remove from the merge-target worktree, not the task worktree.",
    );
  });

  it("refuses to discard the merge-target worktree on a forced restart", async () => {
    await expect(
      prepareRegisterForceRestart({
        repoRoot: short,
        executionPath: join(short, "execution"),
        taskId: "PJR-0001",
        worktreePath: long,
      }),
    ).rejects.toThrow("Refusing to discard the merge-target worktree as stale residue.");
  });

  it("leaves the records of an in-place run alone", () => {
    const executionPath = join(short, "execution");
    mkdirSync(runItemDirectory(executionPath, "register", "PJR-0001"), { recursive: true });
    // 別の場所とみなすと、Git の管理下にない場所で記録を調べて失敗する。
    expect(() =>
      keepInterruptedRunRecords({
        repoRoot: short,
        executionPath,
        taskId: "PJR-0001",
        worktreePath: long,
      }),
    ).not.toThrow();
  });

  it("refuses to apply a handoff from the task worktree", () => {
    expect(() => assertIntegrationCheckout(short, long)).toThrow(
      "Run handoff apply from the integration checkout, not the task worktree.",
    );
    expect(() => assertIntegrationCheckout(short, join(root, "other"))).not.toThrow();
  });

  it("accepts a command run inside the task worktree", () => {
    expect(() => requireInsideWorktree(short, { path: long })).not.toThrow();
    expect(() => requireInsideWorktree(short, { path: join(root, "other") })).toThrow(
      "Run this command inside the task worktree",
    );
  });

  it("rejects a worktree base inside the repository", async () => {
    await expect(
      ensureExecWorktree({ repoRoot: short, worktreeBase: join(long, "worktrees"), taskId: "t1" }),
    ).rejects.toThrow("Worktree base must be outside the repository");
  });

  it("finds the sync worktree at the place the sync would create it", () => {
    expect(isSamePath(short, long)).toBe(true);
    expect(isSamePath(short, root)).toBe(false);
  });
});

describe("repository identity", () => {
  it("treats both names as the same repository", () => {
    expect(sameRepository(short, long)).toBe(true);
    expect(sameRepository(short, root)).toBe(false);
  });

  it("keeps one local state directory for both names", () => {
    vi.stubEnv("XDG_STATE_HOME", join(root, "state"));
    expect(localStateDirectory(short)).toBe(localStateDirectory(long));
    expect(localStateDirectory(root)).not.toBe(localStateDirectory(long));
  });

  it("does not take SpecDojo's own repository for an installed package", () => {
    const file = join(long, "docs", "kata.md");
    mkdirSync(join(long, "docs"));
    writeFileSync(file, "# kata\n");
    expect(specdojoPackageRef(short, file, long)).toBeUndefined();
    expect(openableSpecdojoPackagePath("docs/kata.md", short, long)).toBe("docs/kata.md");
  });

  it("replaces the long name Git prints for a registered root", () => {
    resetRecordPathRoots();
    registerRecordPathRoot(short, "<repo>");
    expect(recordPathRules()).toEqual(
      expect.arrayContaining([
        { path: short, marker: "<repo>" },
        { path: long, marker: "<repo>" },
      ]),
    );
  });
});

describe("containment checks", () => {
  it("rejects a reference directory inside a writable repository", () => {
    mkdirSync(join(long, "reference"));
    const config = {
      version: 1,
      projects: { local: {} },
      references: { library: { path: "../repository-long/reference" } },
    } as unknown as SpecDojoConfig;
    expect(validateReferences(short, config)).toEqual([
      expect.stringContaining("references.library.path overlaps writable repository"),
    ]);
  });

  it("places a collected test file from the repository root Git reports", () => {
    mkdirSync(join(short, "tests"));
    expect(collectedFilePath(long, join(short, "tests"), "a.test.ts", "vitest")).toBe(
      "tests/a.test.ts",
    );
  });
});

describe("root of the temporary directory", () => {
  // `os.tmpdir()` が短い名前を返し、作業場所は長い名前で書かれている形。
  beforeEach(() => {
    for (const name of ["TMPDIR", "TEMP", "TMP"]) vi.stubEnv(name, short);
    mkdirSync(join(long, ".specdojo"));
    writeFileSync(join(long, ".specdojo", "specdojo.config.json"), '{"version":1,"projects":{}}');
  });

  it("does not take a config at the root for a directory below it", () => {
    mkdirSync(join(long, "work"));
    expect(specdojoRootDir(join(long, "work"))).toBe(join(long, "work"));
  });

  it("refuses to initialize there", async () => {
    process.chdir(long);
    await expect(runInit({ yes: true, provider: "none" })).rejects.toThrow(
      "Refusing to initialize specdojo directly under temporary directory root.",
    );
  });

  it("refuses to initialize the configuration there", async () => {
    const program = new Command();
    program.exitOverride();
    registerConfigCommands(program);
    process.chdir(long);
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    try {
      await program.parseAsync(["config", "init"], { from: "user" });
      expect(process.exitCode).toBe(1);
      expect(stderr).toHaveBeenCalledWith(
        "Refusing to initialize specdojo configuration directly under temporary directory root.\n",
      );
    } finally {
      process.exitCode = undefined;
      stderr.mockRestore();
    }
  });
});

describe("grade records", () => {
  const markdown =
    "---\nspecdojo:\n  id: shared-document\n  type: project\n  status: draft\n  rulebook: none\n---\n\n# Shared document\n";
  let projectRoot: string;

  beforeEach(() => {
    projectRoot = join(root, "project");
    writeGradeRunFixture(projectRoot);
    const configPath = join(projectRoot, ".specdojo/specdojo.config.json");
    writeFileSync(
      configPath,
      JSON.stringify({
        version: 1,
        current_project: "test",
        projects: {
          test: {
            schedule_path: "schedule",
            execution_path: "execution",
            viewpoints_path: "viewpoints.yaml",
            catalog_path: "catalog",
            repos: [{ name: "api", path: "../repository-long" }],
          },
        },
      }),
    );
    writeFileSync(join(long, "document.md"), markdown);
    // 短い名前で開いた同じ文書。ほかの OS では別の実体になるため、内容をそろえて置く。
    cpSync(join(long, "document.md"), join(short, "document.md"));
    process.chdir(projectRoot);
  });

  it("stores the result of a declared repository's document under the repository's name", () => {
    const byLongName = gradeResultPathForDocument({
      documentPath: join(long, "document.md"),
      project: "test",
      rootDir: projectRoot,
    });
    expect(byLongName).toContain(join("api", "shared-document"));
    expect(
      gradeResultPathForDocument({
        documentPath: join(short, "document.md"),
        project: "test",
        rootDir: projectRoot,
      }),
    ).toBe(byLongName);
  });

  it("does not take the graded document for another one with the same id", () => {
    expect(
      isRecordOfOtherDocument("../repository-long/document.md", {
        id: "shared-document",
        absolutePath: join(short, "document.md"),
        project: "test",
      }),
    ).toBe(false);
  });
});
