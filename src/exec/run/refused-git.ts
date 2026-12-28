import { refusedGitReason } from "../../shared/git-pointer.js";
import { registerSyncBranchName } from "../../shared/register-branch.js";
import { quoteShellWord } from "../../shared/spawn-self.js";
import { loadConfig, specdojoRootDir } from "../../shared/specdojo-config.js";
import { execOutputLocale, execTranslator } from "../messages/index.js";

// After an agent changed the Git config, neither this process nor the ones it starts run Git
// (`shared/git-pointer.ts`). A record that needs Git, such as a block event on a sync branch, is
// then not made. The functions here say so and name the commands that make it afterwards.

function shellCommand(args: readonly string[]): string {
  return ["specdojo", ...args]
    .map((word) => (/^[\w@%+=:,./-]+$/u.test(word) ? word : quoteShellWord(word)))
    .join(" ");
}

function optionValue(args: readonly string[], option: string): string | undefined {
  const index = args.indexOf(option);
  return index < 0 ? undefined : args[index + 1];
}

/** How to continue after the record of `args` was made up for; none for other records. */
function resumeCommand(args: readonly string[], id: string): string[] | undefined {
  const project = optionValue(args, "--project");
  const projectArgs = project === undefined ? [] : ["--project", project];
  const [group, name] = args;
  if (group === "exec" && name === "block") {
    return ["exec", "resume", "--task", id, ...projectArgs];
  }
  if (group === "register" && name === "wait") {
    return ["exec", "run", "--register", id, "--worktree", "--resume", ...projectArgs];
  }
  return undefined;
}

/**
 * Say that the event `args` (`exec block ...`, `register wait ...`) would have recorded is missing
 * because Git is refused, and which commands to run once the config is restored. Does nothing when
 * Git is not refused: the command then failed for the reason it printed itself.
 */
export function reportUnrecordedEvent(args: readonly string[]): void {
  const reason = refusedGitReason(specdojoRootDir());
  const id = optionValue(args, "--task") ?? optionValue(args, "--id");
  // Commands without an item (`register build`) only regenerate views.
  if (reason === undefined || id === undefined) return;
  const resume = resumeCommand(args, id);
  const commands = [args, ...(resume ? [resume] : [])];
  const notice = execTranslator(execOutputLocale())("refusedGit.notRecorded", {
    id,
    record: args.slice(0, 2).join(" "),
    reason,
  });
  process.stderr.write(`${notice}\n${commands.map((c) => `  ${shellCommand(c)}`).join("\n")}\n`);
}

/**
 * True, with a notice, when the records of `id` were written to files in `repoRoot` but cannot be
 * committed because Git is refused.
 */
export function refusesRecordCommit(repoRoot: string, id: string): boolean {
  const reason = refusedGitReason(repoRoot);
  if (reason === undefined) return false;
  const notice = execTranslator(execOutputLocale())("refusedGit.notCommitted", {
    id,
    root: repoRoot,
    reason,
  });
  process.stderr.write(`${notice}\n`);
  return true;
}

/** Whether the register of `projectId` is written to a sync branch; read without starting Git. */
export function registerUsesSyncBranch(projectId: string): boolean {
  const project = loadConfig(specdojoRootDir()).config?.projects[projectId];
  return project !== undefined && registerSyncBranchName(projectId, project) !== undefined;
}

/**
 * True, with a notice, when no further task may be started because Git is refused in `repoRoot`. A
 * new task needs Git before its agent starts (worktree, checkpoint), so each would only fail.
 */
export function refusesNewWork(repoRoot: string): boolean {
  const reason = refusedGitReason(repoRoot);
  if (reason === undefined) return false;
  const notice = execTranslator(execOutputLocale())("refusedGit.noNewWork", { reason });
  process.stderr.write(`${notice}\n`);
  return true;
}
