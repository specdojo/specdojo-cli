import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runBuildCommand } from "../../../src/build/build.js";
import { resolveCatalogPath, resolveCatalogRepoContext } from "../../../src/catalog/catalog.js";
import { resolveDashboardPaths } from "../../../src/dashboard/dashboard.js";
import { printTimelinePaths } from "../../../src/dashboard/timeline.js";
import { resolveProject } from "../../../src/grade/targets.js";
import { resolveJobPaths } from "../../../src/job/definition.js";
import { resolveRegisterPaths } from "../../../src/register/core.js";
import { printSchedulePaths } from "../../../src/schedule/schedule.js";
import { resolveGradeResultsDirectory } from "../../../src/shared/grade-result.js";
import { selectProjectId } from "../../../src/trace/stale.js";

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

  it("prefers current_project over the first project", () => {
    writeConfig("prj-0002");

    expect(select()).toContain("prj-0002");
  });

  it("falls back to the first project", () => {
    writeConfig();

    expect(select()).toContain("prj-0001");
  });
});
