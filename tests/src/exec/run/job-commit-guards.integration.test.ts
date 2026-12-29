import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  captureAgentGitStateAcrossRepos,
  clearSharedGitConfigChanges,
  GitConfigChangedError,
} from "../../../../src/exec/agent-git-state.js";
import {
  assertJobGitConfigUnchanged,
  assertJobOutputInScope,
  assertNoJobReadyPromotion,
  JobCommitGuardError,
} from "../../../../src/exec/run/job-commit-guards.js";
import { worktreeStatusPaths } from "../../../../src/exec/worktree-ops.js";
import type { JobTaskDefinition } from "../../../../src/job/job.js";
import { gitEnvironment } from "../../../../src/shared/git-environment.js";
import { clearRefusedGitRoots } from "../../../../src/shared/git-pointer.js";
import { isLocalExecutionRecord } from "../../../../src/shared/local-execution-records.js";

// The parent of a worktree job run commits what the job left in the worktree. The cases build the
// worktree as the jobs of a project leave it (grading, the nightly register run, the register
// sweep, a report written by an agent) and run the guards the parent runs before that commit.

const PROJECT = "docs/ja/projects/prj-0001";
const EXECUTION = `${PROJECT}/execution`;
const REGISTER = `${PROJECT}/controls/project-register`;
const RUN_ID = "job-sample-20261229T000000Z-0123456789ab";
const RUN_REL = `${EXECUTION}/runs/job/job-sample/20261229T000000Z-0123456789ab/job-run.json`;
const NESTED_RUN = `${EXECUTION}/runs/register/PJR-AB12/20261229T000000Z-aabbccdd`;

const GRADE_KATA: JobTaskDefinition = {
  mode: "command",
  command: "specdojo grade run --target kata --in-place",
  partial_exit_code: 2,
  // The documents the job grades are in a product repository; the results are in the project.
  paths: ["cli:docs/ja/specdojo/rulebooks", "cli:docs/ja/specdojo/recipes"],
  review: {},
};
const NIGHT_REGISTER: JobTaskDefinition = {
  mode: "command",
  command: "specdojo orchestrator night",
  partial_exit_code: 2,
  review: {},
};
const REGISTER_SWEEP: JobTaskDefinition = {
  mode: "command",
  command: "specdojo exec run --register-filter",
};
const WEEKLY_REPORT: JobTaskDefinition = {
  mode: "edit",
  description: "Write the weekly report.",
  targets: ["pr-progress-report"],
  review: {},
};
const REVIEW_TASK: JobTaskDefinition = {
  mode: "review",
  description: "Review the deliverables.",
  paths: [PROJECT],
};

let root: string;
let base: string;
let savedEnvironment: NodeJS.ProcessEnv;

function markdown(status: string, body = "body"): string {
  return `---\nspecdojo:\n  id: sample\n  status: ${status}\n---\n\n# Sample\n\n${body}\n`;
}

function write(relPath: string, content: string): void {
  mkdirSync(dirname(join(root, relPath)), { recursive: true });
  writeFileSync(join(root, relPath), content, "utf8");
}

function git(...args: string[]): void {
  execFileSync(
    "git",
    ["-c", "user.name=fixture", "-c", "user.email=fixture@example.invalid", ...args],
    { cwd: root, env: gitEnvironment(), stdio: "pipe" },
  );
}

beforeEach(() => {
  clearRefusedGitRoots();
  clearSharedGitConfigChanges();
  savedEnvironment = { ...process.env };
  base = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-job-commit-guards-")));
  // The global config of the user is neither read nor written.
  writeFileSync(join(base, "gitconfig"), "", "utf8");
  process.env.GIT_CONFIG_GLOBAL = join(base, "gitconfig");
  root = join(base, "worktree");
  mkdirSync(root, { recursive: true });
  git("init", "--quiet");
  write("README.md", "# root\n");
  write(`${PROJECT}/deliverable.md`, markdown("draft"));
  write(`${PROJECT}/approved.md`, markdown("ready"));
  write(`${REGISTER}/pjr-index.md`, markdown("ready"));
  write(`${REGISTER}/pjr-ab12-sample.md`, markdown("draft"));
  write(`${EXECUTION}/grade/results/cli/specdojo.old-rulebook.yaml`, "version: 1\nscore: 80\n");
  write("tools/check.mjs", "// tool\n");
  git("add", "-A");
  git("commit", "--quiet", "-m", "init");
  // What the child wrote for the run. It is a local record and never enters a commit.
  write(
    RUN_REL,
    `${JSON.stringify({ version: 1, run_id: RUN_ID, attempts: [{ attempt: 1, status: "succeeded" }] })}\n`,
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  for (const name of Object.keys(process.env)) {
    if (!(name in savedEnvironment)) delete process.env[name];
  }
  Object.assign(process.env, savedEnvironment);
  clearRefusedGitRoots();
  clearSharedGitConfigChanges();
  rmSync(base, { recursive: true, force: true });
});

/** The paths the parent would commit: the changes without the local execution records. */
function outputPaths(): string[] {
  return worktreeStatusPaths(root).filter((path) => !isLocalExecutionRecord(path, EXECUTION));
}

function runGuards(task: JobTaskDefinition): void {
  const runPath = join(root, RUN_REL);
  assertJobGitConfigUnchanged(root, runPath);
  const paths = outputPaths();
  assertJobOutputInScope({
    worktreePath: root,
    executionPath: join(root, EXECUTION),
    runPath,
    runId: RUN_ID,
    task,
    paths,
  });
  assertNoJobReadyPromotion({ worktreePath: root, runPath, paths });
}

function recordedReason(): string | undefined {
  const record = JSON.parse(readFileSync(join(root, RUN_REL), "utf8")) as {
    attempts: { reason?: string }[];
  };
  return record.attempts.at(-1)?.reason;
}

function stderrText(spy: { mock: { calls: unknown[][] } }): string {
  return spy.mock.calls.map(([message]) => String(message)).join("");
}

describe("guards before the commit of a worktree job run", () => {
  it("lets the output of a grading job through", () => {
    write(`${EXECUTION}/grade/results/cli/specdojo.old-rulebook.yaml`, "version: 1\nscore: 90\n");
    write(`${EXECUTION}/grade/results/cli/specdojo.new-rulebook.yaml`, "version: 1\nscore: 85\n");
    write(`${EXECUTION}/conventions/${"a".repeat(64)}.txt`, "conventions\n");
    write("tmp/grade-scratch.json", "{}\n");

    expect(outputPaths()).toHaveLength(4);
    expect(() => runGuards(GRADE_KATA)).not.toThrow();
    expect(recordedReason()).toBeUndefined();
  });

  it("lets the output of the nightly register run through", () => {
    // What the runs the command started left uncommitted: their records are generated as `ready`.
    write(`${NESTED_RUN}/plan.md`, markdown("ready"));
    write(`${NESTED_RUN}/result.md`, markdown("complete"));
    write(`${NESTED_RUN}/evidence.json`, "{}\n");
    write(`${REGISTER}/events/pjr-ab12.yaml`, "events: []\n");
    write(`${REGISTER}/pjr-ab12-sample.md`, markdown("draft", "worked on"));
    write(`${EXECUTION}/exec/events/20261229.jsonl`, "{}\n");
    write(`${PROJECT}/generated/dct-sample.md`, markdown("ready"));

    expect(() => runGuards(NIGHT_REGISTER)).not.toThrow();
  });

  it("lets the output of the register sweep through", () => {
    write(`${REGISTER}/pjr-cd34-new.md`, markdown("draft"));
    // The index is `ready` at HEAD already; rewriting it is not a promotion.
    write(`${REGISTER}/pjr-index.md`, markdown("ready", "one more row"));
    write("tools/check.mjs", "// tool, changed by a task\n");
    write("NOTE.md", "# new file at the top level\n");

    expect(() => runGuards(REGISTER_SWEEP)).not.toThrow();
  });

  it("lets the report an agent task writes through", () => {
    write(`${PROJECT}/reporting/progress-reports/pr-2026-w52.md`, markdown("draft"));
    write(`${PROJECT}/deliverable.md`, markdown("draft", "edited by the agent"));

    expect(() => runGuards(WEEKLY_REPORT)).not.toThrow();
  });

  it("lets a new file under a place the job declares through, and stops without the declaration", () => {
    write("output/run.txt", "output\n");
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    expect(() => runGuards({ ...REGISTER_SWEEP, paths: ["./output/"] })).not.toThrow();
    // A path of a product repository allows nothing in the project repository.
    expect(() => runGuards({ ...REGISTER_SWEEP, paths: ["cli:output"] })).toThrow(
      JobCommitGuardError,
    );
    expect(() => runGuards(REGISTER_SWEEP)).toThrow(
      /^commit-scope: integration blocked; paths=output\/run\.txt; 1 non-target changes/,
    );

    // The mechanism and the path are on standard error and in the record of the run.
    expect(stderrText(stderr)).toMatch(
      /^commit-scope: integration blocked; paths=output\/run\.txt;/m,
    );
    expect(recordedReason()).toMatch(/^commit-scope: integration blocked; paths=output\/run\.txt;/);
  });

  it("stops on a promotion to ready, and names the document", () => {
    write(`${PROJECT}/deliverable.md`, markdown("ready"));
    write(`${PROJECT}/new-deliverable.md`, markdown("ready"));
    // Outside docs/ the field is not a human approval.
    write("tools/sample.md", markdown("ready"));
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    expect(() => runGuards(GRADE_KATA)).toThrow(JobCommitGuardError);

    const paths = `paths=${PROJECT}/deliverable.md, ${PROJECT}/new-deliverable.md;`;
    expect(stderrText(stderr)).toContain(`blocked: ready-promotion: `);
    expect(stderrText(stderr)).toContain(paths);
    expect(recordedReason()).toContain("ready-promotion: ");
    expect(recordedReason()).toContain(paths);
    expect(recordedReason()).not.toContain("tools/sample.md");
  });

  it("stops an agent task that writes a record of another run, which a command may leave", () => {
    write(`${NESTED_RUN}/result.md`, markdown("complete"));
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    expect(() => runGuards(NIGHT_REGISTER)).not.toThrow();
    expect(() => runGuards(WEEKLY_REPORT)).toThrow(
      new RegExp(`^commit-scope: integration blocked; paths=${NESTED_RUN}/result\\.md;`),
    );
  });

  it("stops a review task that changes a deliverable, and lets its records through", () => {
    write(`${EXECUTION}/conventions/${"b".repeat(64)}.txt`, "conventions\n");
    expect(() => runGuards(REVIEW_TASK)).not.toThrow();

    write(`${PROJECT}/deliverable.md`, markdown("draft", "changed by the review"));
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    expect(() => runGuards(REVIEW_TASK)).toThrow(
      new RegExp(`^commit-scope: integration blocked; paths=${PROJECT}/deliverable\\.md;`),
    );
  });

  it("stops without running Git when the Git config changed after the job started", () => {
    captureAgentGitStateAcrossRepos([{ root }]);
    write(`${PROJECT}/deliverable.md`, markdown("draft", "edited by the job"));
    expect(() => runGuards(REGISTER_SWEEP)).not.toThrow();

    // As an agent of another run would change it while this run waits for no agent.
    writeFileSync(join(base, "gitconfig"), "[alias]\n\tplanted = status\n", "utf8");
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    expect(() => runGuards(REGISTER_SWEEP)).toThrow(GitConfigChangedError);
    expect(stderrText(stderr)).toMatch(
      /^blocked: agent-git-state-write: .*fields=global-config; found before the commit/m,
    );
    expect(recordedReason()).toMatch(/^agent-git-state-write: .*fields=global-config;/);
  });
});
