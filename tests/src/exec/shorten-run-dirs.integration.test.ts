import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createPipelineState,
  loadPipelineResumeCheckpoint,
  writePipelineState,
} from "../../../src/exec/pipeline-state.js";
import { registerShortenRunDirsCommand } from "../../../src/exec/shorten-run-dirs.js";
import { validateRunRecordLayout } from "../../../src/exec/validate-records.js";
import { gitEnvironment } from "../../../src/shared/git.js";
import { checkRegisterGuard } from "../../../src/shared/register-merge.js";

const PROJECT = "sample";
const DEVELOP = "project/sample/develop";
const EXECUTION = "docs/sample/execution";
const LEGACY = "pjr-ab12-20261130T134900Z-6fa94ebb";
const SHORT = "20261130T134900Z-6fa94ebb";
const LEGACY_RUN = `${EXECUTION}/runs/register/PJR-AB12/${LEGACY}`;
const SHORT_RUN = `${EXECUTION}/runs/register/PJR-AB12/${SHORT}`;
const EVENTS = `${EXECUTION}/exec/events/PJR-AB12.jsonl`;

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(`${args.join(" ")}: ${result.stdout}\n${result.stderr}`);
  return result.stdout.trimEnd();
}

function write(path: string, value: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, value, "utf8");
}

describe("exec shorten-run-dirs on a project with sync branches (PJR-ZXC8)", () => {
  const originalCwd = process.cwd();
  let parent: string | undefined;

  afterEach(() => {
    process.chdir(originalCwd);
    if (parent) rmSync(parent, { recursive: true, force: true });
    parent = undefined;
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  function fixture(): string {
    parent = mkdtempSync(join(tmpdir(), "specdojo-shorten-sync-"));
    const repo = join(parent, "repo");
    const remote = join(parent, "remote.git");
    mkdirSync(repo);
    git(parent, "init", "--bare", remote);
    git(repo, "init", "-b", DEVELOP);
    write(
      join(repo, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: PROJECT,
        projects: {
          [PROJECT]: {
            base_path: "docs/sample",
            project_register_path: "controls/project-register",
            schedule_path: "schedule",
            execution_path: "execution",
            sync: { enabled: true },
          },
        },
      }),
    );
    write(join(repo, ".gitignore"), "**/exec/.locks/\n**/post-integration.log\n");
    const stateRef = `${LEGACY_RUN}/pipeline-state.json`;
    write(
      join(repo, LEGACY_RUN, "plan.md"),
      `---\nspecdojo:\n  task_id: PJR-AB12\n---\n\n- result: \`${LEGACY_RUN}/result.md\`\n`,
    );
    write(join(repo, LEGACY_RUN, "result.md"), "---\nspecdojo:\n  task_id: PJR-AB12\n---\n");
    writePipelineState(
      join(repo, stateRef),
      createPipelineState({ taskId: "PJR-AB12", runId: LEGACY, updatedAt: "2026-11-30T13:49:00Z" }),
    );
    write(join(repo, LEGACY_RUN, "evidence.json"), "{}\n");
    write(join(repo, LEGACY_RUN, "post-integration.log"), "ignored log\n");
    write(join(repo, EVENTS), `{"type":"block","meta":{"pipeline_state_ref":"${stateRef}"}}\n`);
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: initial repository");
    git(repo, "remote", "add", "origin", remote);
    git(repo, "push", "origin", DEVELOP);
    process.chdir(repo);
    return repo;
  }

  async function shorten(...args: string[]): Promise<string> {
    const output: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });
    const program = new Command().exitOverride();
    registerShortenRunDirsCommand(program.command("exec"));
    await program.parseAsync(["exec", "shorten-run-dirs", "--project", PROJECT, ...args], {
      from: "user",
    });
    vi.restoreAllMocks();
    return output.join("");
  }

  it("moves the runs, keeps the events and commits through the register branch guard", async () => {
    const repo = fixture();

    const dryRun = await shorten("--dry-run");
    expect(dryRun).toContain(
      "sync branch files left unchanged (legacy references are read through): 1\n",
    );
    expect(existsSync(join(repo, LEGACY_RUN))).toBe(true);

    await shorten();
    expect(process.exitCode).toBeUndefined();

    // The ignored log moves with its run directory.
    expect(readFileSync(join(repo, SHORT_RUN, "post-integration.log"), "utf8")).toBe(
      "ignored log\n",
    );
    expect(readFileSync(join(repo, SHORT_RUN, "plan.md"), "utf8")).toContain(
      `${SHORT_RUN}/result.md`,
    );
    expect(readFileSync(join(repo, EVENTS), "utf8")).toContain(LEGACY_RUN);

    git(repo, "add", "-A", EXECUTION);
    expect(git(repo, "diff", "--cached", "--name-only", "--", EVENTS)).toBe("");
    expect(checkRegisterGuard(PROJECT, { kind: "staged" })).toEqual({
      status: "checked",
      violations: [],
    });
    git(repo, "commit", "-m", "chore: shorten run directories");

    expect(
      validateRunRecordLayout({ repoRoot: resolve(repo), executionPath: join(repo, EXECUTION) }),
    ).toEqual([]);
    const checkpoint = loadPipelineResumeCheckpoint({
      worktreePath: repo,
      stateRef: `${LEGACY_RUN}/pipeline-state.json`,
      taskId: "PJR-AB12",
    });
    expect(checkpoint?.statePath).toBe(join(repo, SHORT_RUN, "pipeline-state.json"));
  });
});
