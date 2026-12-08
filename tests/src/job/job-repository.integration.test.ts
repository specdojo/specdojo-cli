import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resolveIntegrationTestRoot } from "../../../src/orchestrator/nightly-integration-tests.js";
import {
  completeJobRun,
  deriveJobState,
  executeJobPrecondition,
  jobCheckpoint,
  materializeJobRun,
  parseJobDefinition,
  renderJobTemplate,
  resolveJobPaths,
  seedJobCheckpoint,
  type JobDefinition,
} from "../../../src/job/job.js";
import { gitOutput } from "../../../src/shared/git.js";
import { load } from "../../../src/shared/yaml.js";

// PJR-4GAB: after the product moves to its own repository, a Job finds the repository it examines
// from `projects.<id>.repos`, refuses a checkpoint recorded for another repository, and carries the
// changes the old checkpoint had not processed over to the new repository without losing any.

const PROJECT_ID = "test";
const originalCwd = process.cwd();
const ENV_KEYS = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"];
const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

let parent: string;
let oldRepo: string;
let core: string;
let project: string;
let oldCheckpoint: string;

function git(cwd: string, ...args: string[]): string {
  return gitOutput(cwd, args).trim();
}

function writeFile(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function commitAll(cwd: string, message: string): string {
  git(cwd, "add", "-A");
  git(cwd, "commit", "-q", "-m", message);
  return git(cwd, "rev-parse", "HEAD");
}

function translateJob(repo: string | undefined): string {
  return [
    "id: job-translate",
    "name: Translate",
    ...(repo ? [`repo: ${repo}`] : []),
    "inputs:",
    "  from_revision:",
    "    type: string",
    "    from_checkpoint: revision",
    "    default: HEAD",
    "    git_revision: true",
    "  to_revision:",
    "    type: string",
    "    resolve: git_head",
    "    git_revision: true",
    "task:",
    "  mode: edit",
    "  description: translate {{inputs.from_revision}}..{{inputs.to_revision}} in {{repo}}",
    `  paths: [${repo ? `${repo}:` : ""}docs/ja/specdojo]`,
    "run:",
    '  idempotency_key: "{{job_id}}:{{inputs.from_revision}}:{{inputs.to_revision}}"',
    "checkpoint:",
    "  values:",
    '    revision: "{{inputs.to_revision}}"',
    "",
  ].join("\n");
}

// A succeeded Run recorded before the split: its checkpoint names a commit of the old repository.
function writeOldRun(revision: string): void {
  const at = "2026-12-01T00:00:00.000Z";
  writeFile(
    join(project, "execution/jobs/runs/JBR-translate-old.json"),
    JSON.stringify({
      version: 1,
      run_id: "JBR-translate-old",
      job_id: "job-translate",
      idempotency_key: "job-translate:old",
      project_id: PROJECT_ID,
      trigger: "routine",
      scheduled_at: at,
      created_at: at,
      updated_at: at,
      state: "succeeded",
      inputs: {},
      task: { mode: "edit", description: "translate", paths: ["docs/ja"] },
      checkpoint_before: {},
      checkpoint_after: { revision },
      plan_ref: "runs/job/JBR-translate-old/plan.md",
      result_ref: "runs/job/JBR-translate-old/result.md",
      attempts: [{ attempt: 1, started_at: at, completed_at: at, status: "succeeded" }],
    }),
  );
}

beforeEach(() => {
  parent = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-job-repo-")));
  oldRepo = join(parent, "old");
  core = join(parent, "core");
  project = join(parent, "project");

  // The old repository holds product and project together. The translation checkpoint stops at C;
  // M (the source of the split) changes the kata docs and project docs after it.
  writeFile(join(oldRepo, "docs/ja/specdojo/guides/a.md"), "# A\n\nv1\n");
  writeFile(join(oldRepo, "docs/ja/specdojo/guides/c.md"), "# C\n");
  writeFile(join(oldRepo, "docs/ja/specdojo/guides/same.md"), "# Same\n");
  writeFile(join(oldRepo, "docs/ja/projects/p.md"), "# P\n\nv1\n");
  writeFile(join(oldRepo, "src/x.ts"), "export const x = 1;\n");
  git(oldRepo, "init", "-q");
  oldCheckpoint = commitAll(oldRepo, "checkpoint");
  writeFile(join(oldRepo, "docs/ja/specdojo/guides/a.md"), "# A\n\nv2\n");
  writeFile(join(oldRepo, "docs/ja/specdojo/guides/b.md"), "# B\n");
  rmSync(join(oldRepo, "docs/ja/specdojo/guides/c.md"));
  writeFile(join(oldRepo, "docs/ja/projects/p.md"), "# P\n\nv2\n");
  commitAll(oldRepo, "split source");

  // The product repository starts without history from the product part of M.
  writeFile(join(core, "docs/ja/specdojo/guides/a.md"), "# A\n\nv2\n");
  writeFile(join(core, "docs/ja/specdojo/guides/b.md"), "# B\n");
  writeFile(join(core, "docs/ja/specdojo/guides/same.md"), "# Same\n");
  writeFile(join(core, "src/x.ts"), "export const x = 1;\n");
  git(core, "init", "-q");
  commitAll(core, "initial: moved from old");

  writeFile(
    join(project, ".specdojo/specdojo.config.json"),
    JSON.stringify({
      version: 1,
      current_project: PROJECT_ID,
      projects: {
        [PROJECT_ID]: {
          schedule_path: "schedule",
          execution_path: "execution",
          jobs_path: "jobs",
          repos: [{ name: "core", path: "../core" }],
        },
      },
    }),
  );
  writeFile(join(project, "jobs/job-translate.yaml"), translateJob("core"));
  writeFile(
    join(project, "docs/ja/specdojo/exec-templates/xep-job-template.md"),
    "_FRONTMATTER_\n\n# _JOB_NAME_\n\n_JOB_DESCRIPTION_\n\n_JOB_INPUTS_\n\n_JOB_TARGETS_\n\n_JOB_PATHS_\n",
  );
  writeFile(
    join(project, "docs/ja/specdojo/exec-templates/xep-common-conventions-template.md"),
    "",
  );
  writeFile(
    join(project, "docs/ja/specdojo/exec-templates/xp-common-conventions-template.md"),
    "## Common\n",
  );
  writeFile(join(project, ".gitignore"), "execution/jobs/generated/\n");
  writeOldRun(oldCheckpoint);
  git(project, "init", "-q");
  commitAll(project, "project");

  process.chdir(project);
  for (const key of ENV_KEYS) delete process.env[key];
});

afterEach(() => {
  process.chdir(originalCwd);
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(parent, { recursive: true, force: true });
});

describe("Job repository from the project configuration", () => {
  it("refuses to resume a checkpoint recorded for the project repository in another repository", async () => {
    await expect(
      materializeJobRun({ projectId: PROJECT_ID, jobId: "job-translate", dryRun: true }),
    ).rejects.toThrow(
      /recorded for the project repository, but the Job now examines repository "core".*job checkpoint seed job-translate --carry-from/s,
    );
  });

  it("rejects a Job repository that the project does not declare", async () => {
    writeFile(join(project, "jobs/job-translate.yaml"), translateJob("docs"));

    await expect(
      materializeJobRun({ projectId: PROJECT_ID, jobId: "job-translate", dryRun: true }),
    ).rejects.toThrow('job-translate: repo "docs" is not declared in projects.test.repos');
  });

  it("resolves git revisions and template values in the declared repository", async () => {
    seedJobCheckpoint({ projectId: PROJECT_ID, jobId: "job-translate", revision: "HEAD" });
    const coreHead = git(core, "rev-parse", "HEAD");

    const run = await materializeJobRun({
      projectId: PROJECT_ID,
      jobId: "job-translate",
      dryRun: true,
    });

    expect(run.record.repo).toBe("core");
    expect(run.record.inputs).toEqual({ from_revision: coreHead, to_revision: coreHead });
    expect(run.record.task.mode === "edit" && run.record.task.description).toBe(
      `translate ${coreHead}..${coreHead} in core`,
    );
    expect(git(project, "rev-parse", "HEAD")).not.toBe(coreHead);
  });

  it("carries over exactly the changes the old checkpoint had not processed", async () => {
    const coreHeadBefore = git(core, "rev-parse", "HEAD");

    const { seed } = seedJobCheckpoint({
      projectId: PROJECT_ID,
      jobId: "job-translate",
      carryFrom: oldRepo,
      reason: "split",
    });
    const run = await materializeJobRun({
      projectId: PROJECT_ID,
      jobId: "job-translate",
      dryRun: true,
    });
    const from = String(run.record.inputs.from_revision);
    const diff = git(core, "diff", "--name-status", from, String(run.record.inputs.to_revision));

    expect(seed.repo).toBe("core");
    expect(seed.carry_over).toEqual([
      {
        key: "revision",
        source_repository: oldRepo,
        source_revision: oldCheckpoint,
        base_revision: coreHeadBefore,
        snapshot_revision: from,
        paths: ["docs/ja/specdojo"],
      },
    ]);
    expect(diff.split("\n")).toEqual([
      "M\tdocs/ja/specdojo/guides/a.md",
      "A\tdocs/ja/specdojo/guides/b.md",
      "D\tdocs/ja/specdojo/guides/c.md",
    ]);
    // The snapshot is kept by a ref only; the branch, index and work tree of core stay as they were.
    expect(git(core, "rev-parse", "HEAD")).toBe(coreHeadBefore);
    expect(git(core, "status", "--porcelain")).toBe("");
    expect(git(core, "rev-parse", "refs/specdojo/job-checkpoints/job-translate/revision")).toBe(
      from,
    );
    expect(git(core, "rev-list", "--count", "HEAD")).toBe("1");
  });

  it("keeps the carried-over changes together with later commits of the new repository", async () => {
    seedJobCheckpoint({ projectId: PROJECT_ID, jobId: "job-translate", carryFrom: oldRepo });
    writeFile(join(core, "docs/ja/specdojo/guides/d.md"), "# D\n");
    commitAll(core, "later change");

    const run = await materializeJobRun({
      projectId: PROJECT_ID,
      jobId: "job-translate",
      dryRun: true,
    });
    const diff = git(
      core,
      "diff",
      "--name-only",
      String(run.record.inputs.from_revision),
      String(run.record.inputs.to_revision),
    );

    expect(diff.split("\n")).toEqual([
      "docs/ja/specdojo/guides/a.md",
      "docs/ja/specdojo/guides/b.md",
      "docs/ja/specdojo/guides/c.md",
      "docs/ja/specdojo/guides/d.md",
    ]);
  });

  it("advances the checkpoint in the declared repository after the carried-over Run succeeds", async () => {
    seedJobCheckpoint({ projectId: PROJECT_ID, jobId: "job-translate", carryFrom: oldRepo });
    const run = await materializeJobRun({ projectId: PROJECT_ID, jobId: "job-translate" });

    completeJobRun({ projectId: PROJECT_ID, runPath: run.runPath, status: "succeeded" });
    const paths = resolveJobPaths(PROJECT_ID);

    expect(jobCheckpoint(paths, "job-translate")).toEqual({
      revision: git(core, "rev-parse", "HEAD"),
    });
    expect(deriveJobState(paths).jobs["job-translate"]?.repo).toBe("core");
    expect(JSON.parse(readFileSync(run.runPath, "utf8")).repo).toBe("core");
  });

  it("does not write a seed or a snapshot in a dry run", () => {
    const { seed, seedPath } = seedJobCheckpoint({
      projectId: PROJECT_ID,
      jobId: "job-translate",
      carryFrom: oldRepo,
      dryRun: true,
    });

    expect(seedPath).toBeUndefined();
    expect(seed.checkpoint.revision).toBe("(dry-run)");
    expect(existsSync(join(project, "execution/jobs/seeds"))).toBe(false);
    expect(() =>
      git(core, "rev-parse", "--verify", "refs/specdojo/job-checkpoints/job-translate/revision"),
    ).toThrow();
  });
});

describe("integration tests of the product repository", () => {
  it("runs the suite of the declared repository when --repo names it", () => {
    expect(resolveIntegrationTestRoot(PROJECT_ID, "core", project)).toBe(core);
    expect(resolveIntegrationTestRoot(PROJECT_ID, undefined, project)).toBe(project);
  });

  it("rejects a --repo that the project does not declare", () => {
    expect(() => resolveIntegrationTestRoot(PROJECT_ID, "docs", project)).toThrow(
      "--repo docs is not declared in projects.test.repos",
    );
  });
});

describe("periodic grade Jobs of prj-0001", () => {
  // `grade list` prints working kata of the declared repository as ../<repo>/docs/ja/specdojo/...
  // (PJR-2H8W) and deliverables of a declared repository as ../<repo>/<path> (PJR-WAXV).
  const listed = [
    "../core/docs/ja/product/overview.md",
    "../core/docs/ja/specdojo/recipes/widget-recipe.md",
    "../core/docs/ja/specdojo/rulebooks/widget-rulebook.md",
    "docs/ja/specdojo/rulebooks/local-rulebook.md",
  ];

  function realJob(name: string): JobDefinition {
    // PJR-WW5X: fixed copies, because the project's Jobs move to the project repository.
    const file = join(originalCwd, "tests/fixtures/project-docs/prj-0001/jobs", `${name}.yaml`);
    const parsed = parseJobDefinition(load(readFileSync(file, "utf8")), `${name}.yaml`);
    if (!parsed.job) throw new Error(parsed.errors.join("\n"));
    return parsed.job;
  }

  async function selection(name: string, inputs: Record<string, unknown>): Promise<string[]> {
    const listFile = join(parent, "listed.txt");
    writeFileSync(listFile, `${listed.join("\n")}\n`, "utf8");
    const stub = join(parent, "specdojo-stub.sh");
    writeFileSync(stub, `#!/bin/sh\ncat '${listFile}'\n`, "utf8");
    chmodSync(stub, 0o755);
    const job = realJob(name);
    if (job.task.mode !== "command" || !job.task.precondition)
      throw new Error(`${name} has no precondition`);
    const defaults = Object.fromEntries(
      Object.entries(job.inputs ?? {}).map(([key, input]) => [key, input.default]),
    );
    const command = renderJobTemplate(job.task.precondition.command, {
      job_id: job.id,
      project_id: PROJECT_ID,
      specdojo: `'${stub}'`,
      scheduled_at: "2026-12-06T00:00:00.000Z",
      inputs: { ...defaults, ...inputs },
      checkpoint: {},
    });
    const { result } = await executeJobPrecondition(
      { command, skip_when: "empty-output" },
      project,
    );
    return result.stdout.split("\n").filter(Boolean);
  }

  it("selects the working kata of the declared repository by kind in job-grade-kata", async () => {
    expect(await selection("job-grade-kata", { kind: "rulebook" })).toEqual([
      "../core/docs/ja/specdojo/rulebooks/widget-rulebook.md",
      "docs/ja/specdojo/rulebooks/local-rulebook.md",
    ]);
    expect(await selection("job-grade-kata", { kind: "recipe", limit: 1 })).toEqual([
      "../core/docs/ja/specdojo/recipes/widget-recipe.md",
    ]);
  });

  it("passes deliverables of the declared repository through job-grade-deliverable", async () => {
    expect(await selection("job-grade-deliverable", { limit: 1 })).toEqual([
      "../core/docs/ja/product/overview.md",
    ]);
  });
});
