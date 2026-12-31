import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runBuildCommand } from "../../../src/build/build.js";
import { resolveCatalogPath, resolveCatalogRepoContext } from "../../../src/catalog/catalog.js";
import { resolveDashboardPaths } from "../../../src/dashboard/dashboard.js";
import { printTimelinePaths } from "../../../src/dashboard/timeline.js";
import { resolveProjectId } from "../../../src/exec/core.js";
import { resolveProjectPaths } from "../../../src/exec/project.js";
import { gitExecutionPath } from "../../../src/git/git.js";
import { resolveProject } from "../../../src/grade/targets.js";
import { resolveJobPaths } from "../../../src/job/definition.js";
import { resolveOrchestratorProjectId } from "../../../src/orchestrator/launch.js";
import { resolvePlaybookPaths } from "../../../src/project/playbook.js";
import { resolveRegisterPaths } from "../../../src/register/core.js";
import { resolveRoutinePaths } from "../../../src/routine/definition.js";
import { printSchedulePaths } from "../../../src/schedule/schedule.js";
import { resolveGradeResultsDirectory } from "../../../src/shared/grade-result.js";
import {
  checkedOutBranch,
  projectIdForBranch,
  selectProject,
  selectWorkingTreeProject,
} from "../../../src/shared/project-selection.js";
import { loadConfig } from "../../../src/shared/specdojo-config.js";
import { selectProjectId } from "../../../src/trace/stale.js";

const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const originalCwd = process.cwd();
let root: string;
let output: string;

function writeConfig(currentProject?: string): void {
  const project = (id: string) => ({
    base_path: `docs/ja/projects/${id}`,
    catalog_path: "catalog",
    schedule_path: "schedule",
    execution_path: "execution",
    project_register_path: "register",
    jobs_path: "jobs",
    routines_path: "routines",
    repos: [{ name: `repo-${id}`, path: `../${id}` }],
  });
  writeFileSync(
    join(root, ".specdojo/specdojo.config.json"),
    JSON.stringify({
      version: 1,
      ...(currentProject ? { current_project: currentProject } : {}),
      projects: { "prj-0001": project("prj-0001"), "prj-0002": project("prj-0002") },
    }),
  );
}

/** Write the files Git keeps for a checked-out branch with a commit, without starting Git. */
function checkOut(directory: string, branch: string): void {
  const ref = `refs/heads/${branch}`;
  mkdirSync(join(directory, ".git/objects"), { recursive: true });
  mkdirSync(dirname(join(directory, ".git", ref)), { recursive: true });
  writeFileSync(join(directory, ".git/HEAD"), `ref: ${ref}\n`);
  writeFileSync(join(directory, ".git", ref), `${COMMIT}\n`);
}

function capture(run: () => void): string {
  output = "";
  run();
  return output;
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-project-selection-")));
  mkdirSync(join(root, ".specdojo"));
  for (const id of ["prj-0001", "prj-0002"]) {
    for (const directory of ["schedule", "catalog"]) {
      mkdirSync(join(root, "docs/ja/projects", id, directory), { recursive: true });
    }
  }
  process.chdir(root);
  const append = (chunk: unknown): boolean => {
    output += `${String(chunk)}\n`;
    return true;
  };
  vi.spyOn(process.stdout, "write").mockImplementation(append);
  vi.spyOn(process.stderr, "write").mockImplementation(append);
  vi.spyOn(console, "log").mockImplementation(append);
  vi.spyOn(console, "error").mockImplementation(append);
});

afterEach(() => {
  process.exitCode = undefined;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  process.chdir(originalCwd);
  rmSync(root, { recursive: true, force: true });
});

/** Each entry returns text that contains the id of the project the command selected. */
const SELECTIONS: Array<[string, (project?: string) => string]> = [
  ["catalog", (project) => resolveCatalogPath({ project })],
  ["catalog repos", (project) => resolveCatalogRepoContext({ project }).repos[0]?.name ?? ""],
  ["dashboard", (project) => resolveDashboardPaths({ project }).projectId],
  ["timeline", (project) => capture(() => printTimelinePaths({ project }))],
  ["schedule", (project) => capture(() => printSchedulePaths({ project }))],
  [
    "build",
    (project) => capture(() => runBuildCommand({ project, only: "catalog", dryRun: true })),
  ],
  ["register", (project) => resolveRegisterPaths({ project }).projectId],
  ["trace", (project) => selectProjectId(root, project)],
  ["grade", (project) => resolveProject(project, root).id],
  ["grade results", (project) => resolveGradeResultsDirectory(project, root)],
  ["job", (project) => resolveJobPaths(project).jobsPath],
  ["exec", (project) => resolveProjectId({ project })],
  ["exec paths", (project) => resolveProjectPaths({ project }).executionPath],
  ["routine", (project) => resolveRoutinePaths({ project }).projectId],
  ["playbook", (project) => resolvePlaybookPaths({ project }).projectId],
  ["git", (project) => gitExecutionPath(root, project)],
  [
    "orchestrator",
    (project) => {
      const { config } = loadConfig(root);
      if (!config) throw new Error("The fixture has no config");
      return resolveOrchestratorProjectId(config, project, process.env, root) ?? "";
    },
  ],
];

describe.each(SELECTIONS)("project selection of %s", (_name, select) => {
  it("prefers --project over SPECDOJO_PROJECT", () => {
    writeConfig("prj-0001");
    vi.stubEnv("SPECDOJO_PROJECT", "prj-0001");

    expect(select("prj-0002")).toContain("prj-0002");
  });

  it("prefers SPECDOJO_PROJECT over current_project", () => {
    writeConfig("prj-0001");
    vi.stubEnv("SPECDOJO_PROJECT", "prj-0002");

    expect(select()).toContain("prj-0002");
  });

  it("prefers SPECDOJO_PROJECT over the branch", () => {
    writeConfig("prj-0001");
    checkOut(root, "project/prj-0001/develop");
    vi.stubEnv("SPECDOJO_PROJECT", "prj-0002");

    expect(select()).toContain("prj-0002");
  });

  it("prefers the branch over current_project", () => {
    writeConfig("prj-0001");
    checkOut(root, "feature/prj-0002/topic");

    expect(select()).toContain("prj-0002");
  });

  it("uses current_project on a branch of no project", () => {
    writeConfig("prj-0002");
    checkOut(root, "main");

    expect(select()).toContain("prj-0002");
  });

  it("prefers current_project over the first project", () => {
    writeConfig("prj-0002");

    expect(select()).toContain("prj-0002");
  });

  it("falls back to the first project", () => {
    writeConfig();

    expect(select()).toContain("prj-0001");
  });
});

describe("projectIdForBranch", () => {
  const config = {
    projects: {
      "prj-0001": {},
      "prj-00010": {},
      app: { integration_branch: "develop" },
      "app-web": { integration_branch: "feature/app/web" },
    },
  };

  it.each([
    ["project/prj-0001/develop", "prj-0001"],
    ["project/prj-00010/develop", "prj-00010"],
    ["project/prj-0001/topic", "prj-0001"],
    ["feature/prj-0001/topic", "prj-0001"],
    ["feature/prj-00010/topic", "prj-00010"],
    ["exec/prj-0001-PJR-ABCD", "prj-0001"],
    ["exec/prj-00010-PJR-ABCD", "prj-00010"],
    ["exec/app-T-0001", "app"],
    ["exec/app-web-T-0001", "app-web"],
    ["develop", "app"],
    // The branch a project integrates into comes before the prefix that names another project.
    ["feature/app/web", "app-web"],
  ])("selects the project of %s", (branch, expected) => {
    expect(projectIdForBranch(config, branch)).toBe(expected);
  });

  it.each([
    "main",
    "feature/topic",
    "feature/prj-0001",
    "feature/prj-9999/topic",
    "exec/prj-0001",
    "exec/prj-9999-PJR-ABCD",
    "hotfix/prj-0001/topic",
  ])("selects no project for %s", (branch) => {
    expect(projectIdForBranch(config, branch)).toBeUndefined();
  });

  it("selects no project for a branch that several projects integrate into", () => {
    const shared = {
      projects: {
        "prj-0001": { integration_branch: "develop" },
        "prj-0002": { integration_branch: "develop" },
      },
    };

    expect(projectIdForBranch(shared, "develop")).toBeUndefined();
    expect(projectIdForBranch(shared, "feature/prj-0002/topic")).toBe("prj-0002");
  });
});

describe("checkedOutBranch", () => {
  it("reads a branch with a commit, loose or packed", () => {
    checkOut(root, "feature/prj-0002/topic");
    expect(checkedOutBranch(root)).toBe("feature/prj-0002/topic");

    rmSync(join(root, ".git/refs/heads"), { recursive: true });
    writeFileSync(
      join(root, ".git/packed-refs"),
      `# pack-refs with: peeled fully-peeled sorted\n${COMMIT} refs/heads/feature/prj-0002/topic\n`,
    );
    expect(checkedOutBranch(root)).toBe("feature/prj-0002/topic");
  });

  it("returns undefined outside a Git repository", () => {
    expect(checkedOutBranch(root)).toBeUndefined();
  });

  it("returns undefined with a detached HEAD", () => {
    checkOut(root, "feature/prj-0002/topic");
    writeFileSync(join(root, ".git/HEAD"), `${COMMIT}\n`);

    expect(checkedOutBranch(root)).toBeUndefined();
  });

  it("returns undefined on a branch without a commit", () => {
    checkOut(root, "main");
    writeFileSync(join(root, ".git/HEAD"), "ref: refs/heads/feature/prj-0002/topic\n");

    expect(checkedOutBranch(root)).toBeUndefined();
  });
});

describe("selectProject", () => {
  const config = { current_project: "prj-0001", projects: { "prj-0001": {}, "prj-0002": {} } };

  it("reports where the project came from", () => {
    checkOut(root, "feature/prj-0002/topic");

    expect(selectProject(config, "prj-0001", root, { SPECDOJO_PROJECT: "prj-0002" })).toEqual({
      projectId: "prj-0001",
      source: "--project",
    });
    expect(selectProject(config, undefined, root, { SPECDOJO_PROJECT: "prj-0001" })).toEqual({
      projectId: "prj-0001",
      source: "SPECDOJO_PROJECT",
    });
    expect(selectProject(config, undefined, root, {})).toEqual({
      projectId: "prj-0002",
      source: "branch",
    });

    checkOut(root, "main");
    expect(selectProject(config, undefined, root, {})?.source).toBe("current_project");
    expect(selectProject({ projects: config.projects }, undefined, root, {})).toEqual({
      projectId: "prj-0001",
      source: "projects",
    });
    expect(selectProject({ projects: {} }, undefined, root, {})).toBeUndefined();
    expect(selectProject(null, undefined, root, {})).toBeUndefined();
  });

  it("does not follow SPECDOJO_PROJECT for the project of the working tree", () => {
    checkOut(root, "feature/prj-0002/topic");
    vi.stubEnv("SPECDOJO_PROJECT", "prj-0001");

    expect(selectWorkingTreeProject(config, root)).toEqual({
      projectId: "prj-0002",
      source: "branch",
    });
  });

  it("selects by the branch of the given working tree, not of the current directory", () => {
    checkOut(root, "feature/prj-0001/topic");
    const other = join(root, "other");
    checkOut(other, "feature/prj-0002/topic");

    expect(selectProject(config, undefined, other, {})?.projectId).toBe("prj-0002");
  });
});
