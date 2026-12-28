import type { Command } from "commander";
import {
  runGuardedPush,
  runPushRange,
  runWaitChecks,
  type GuardedPushOptions,
  type PushRangeOptions,
  type WaitChecksOptions,
} from "../git/guarded-push.js";

function addCheckWaitOptions(command: Command): Command {
  return command
    .option(
      "--checks-timeout <duration>",
      "Overall check wait timeout, e.g. 30m; a bare number is seconds (default: 30m)",
    )
    .option("--checks-start-timeout <duration>", "Wait for checks to appear (default: 60s)")
    .option("--checks-interval <duration>", "Check polling interval (default: 5s)");
}

/** The options that select what is pushed; both commands take the same ones. */
function addPushTargetOptions(command: Command): Command {
  return command
    .requiredOption("--project <id>", "Project whose branch scope and lifecycle lock are used")
    .option(
      "--repo <name>",
      "Product repository declared in the project's repos (also allows feature/<topic>, release/<topic> and hotfix/<topic>)",
    )
    .option(
      "--branch <branch>",
      "Local and remote branch (defaults to current branch); with --repo, the declared repos[].preview_branch receives the integration branch tip (fast-forward only)",
    )
    .option(
      "--from <branch>",
      "Source of a preview push; must be the repository's integration branch (default)",
    )
    .option("--remote <name>", "Configured remote with exactly one push URL", "origin");
}

async function reportExitCode(run: () => Promise<number>): Promise<void> {
  try {
    process.exitCode = await run();
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}

export function registerGuardedPushCommand(program: Command): void {
  addCheckWaitOptions(
    addPushTargetOptions(
      program
        .command("guarded-push")
        .allowExcessArguments(false)
        .description(
          "Push one develop/feature/release/hotfix branch, or a product integration branch to its declared preview branch, without rewriting remote history",
        ),
    ),
  )
    .option("--expect <sha>", "Refuse to push unless the local tip equals this full commit SHA")
    .option("--dry-run", "Check and display the range without pushing (same as push-range)")
    .option(
      "--wait-checks",
      "After a successful push, release the lock and wait for all GitHub checks; report failures immediately (exit 7: a check failed, 8: checks could not be read)",
    )
    .action((options: GuardedPushOptions) => reportExitCode(() => runGuardedPush(options)));
}

export function registerWaitChecksCommand(program: Command): void {
  addCheckWaitOptions(
    program
      .command("wait-checks")
      .allowExcessArguments(false)
      .description(
        "Wait for GitHub checks on a full commit SHA without pushing or locking (exit 7: a check failed, 8: checks could not be read)",
      ),
  )
    .requiredOption("--project <id>", "Project whose repository settings are used")
    .option("--repo <name>", "Product repository declared in the project's repos")
    .option("--remote <name>", "Remote whose push URL selects the GitHub repository", "origin")
    .requiredOption("--commit <sha>", "Full commit SHA to monitor (never resolves a moving branch)")
    .action((options: WaitChecksOptions) => reportExitCode(() => runWaitChecks(options)));
}

/**
 * Read-only counterpart of `guarded-push --dry-run` (PJR-VDET). It has its own top-level name so
 * that a permission rule asking for every `guarded-push` does not match it.
 */
export function registerPushRangeCommand(program: Command): void {
  addPushTargetOptions(
    program
      .command("push-range")
      .allowExcessArguments(false)
      .description(
        "Show the branch, remote, range and tip that guarded-push would send; never pushes",
      ),
  )
    .option("--expect <sha>", "Fail unless the local tip equals this full commit SHA")
    .action((options: PushRangeOptions) => reportExitCode(() => runPushRange(options)));
}
