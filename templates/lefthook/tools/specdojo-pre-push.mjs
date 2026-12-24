// Checks the commits of a push. It reads `<local ref> <local sha> <remote ref> <remote sha>`, which
// Git passes on standard input, and then:
// - rejects pushes to refs/heads/main, only with `--protect-main`.
// - checks the layout of the execution records in each pushed commit for every project
//   (`exec validate --records-only --commit`).
// - checks pushes to the register branches of projects that use sync (`register branch-check`).
//   It does nothing for projects without sync.
// This is a hook entry point, so it uses only Node built-ins. Without the specdojo CLI, it skips the
// checks.
import { existsSync } from "node:fs";
import {
  configuredProjects,
  isEntryPoint,
  runNode,
  specdojoCli,
  syncBranchNamesOf,
} from "./specdojo-pre-commit.mjs";

const PROTECTED_REMOTE_REF = "refs/heads/main";
const ZERO_OBJECT = /^0+$/u;

// Deletions (a local sha of all zeros) are not checked, but main is still protected from them.
export function parsePushInput(input) {
  return input
    .split(/\r?\n/u)
    .map((line) => line.trim().split(/\s+/u))
    .filter((fields) => fields.length >= 4)
    .map(([, commit, remoteRef, base]) => ({
      commit,
      remoteRef,
      base,
      isDelete: ZERO_OBJECT.test(commit),
    }));
}

function rejectMainPush(updates, report) {
  if (!updates.some((update) => update.remoteRef === PROTECTED_REMOTE_REF)) return false;
  report(
    [
      `ERROR: direct push to ${PROTECTED_REMOTE_REF} is rejected by the SpecDojo pre-push hook.`,
      "Open a pull request from your integration branch instead.",
      "",
    ].join("\n"),
  );
  return true;
}

export async function runPrePush({
  argv = process.argv.slice(2),
  input = process.stdin,
  projects = undefined,
  cli = undefined,
  run = runNode,
  report = (message) => process.stderr.write(message),
} = {}) {
  const unknown = argv.filter((arg) => arg !== "--protect-main");
  if (unknown.length > 0) {
    report(`Unknown SpecDojo pre-push option: ${unknown.join(" ")}\n`);
    return 1;
  }
  input.setEncoding("utf8");
  let pushInput = "";
  for await (const chunk of input) pushInput += chunk;
  const updates = parsePushInput(pushInput);
  if (argv.includes("--protect-main") && rejectMainPush(updates, report)) return 1;

  const pushed = updates.filter((update) => !update.isDelete);
  if (pushed.length === 0) return 0;

  let targets;
  try {
    targets = projects ?? configuredProjects();
  } catch {
    process.stdout.write("[specdojo-hook] skipped pre-push checks: unreadable config.\n");
    return 0;
  }
  if (targets.length === 0) return 0;
  const entry = cli ?? specdojoCli();
  if (!existsSync(entry)) {
    process.stdout.write(`[specdojo-hook] skipped pre-push checks: ${entry} is unavailable.\n`);
    return 0;
  }

  let failed = 0;
  const commits = [...new Set(pushed.map((update) => update.commit))];
  for (const { id, project } of targets) {
    for (const commit of commits) {
      const args = ["exec", "validate", "--project", id, "--records-only", "--commit", commit];
      if (run(entry, args) !== 0) failed += 1;
    }
    const syncRefs = new Set(syncBranchNamesOf(id, project).map((name) => `refs/heads/${name}`));
    for (const update of pushed.filter(({ remoteRef }) => syncRefs.has(remoteRef))) {
      const args = ["register", "branch-check", "--project", id, "--commit", update.commit];
      args.push("--base", update.base, "--remote-ref", update.remoteRef);
      if (run(entry, args) !== 0) failed += 1;
    }
  }
  if (failed === 0) return 0;
  report(`ERROR: ${failed} SpecDojo pre-push check(s) failed.\n`);
  return 1;
}

if (isEntryPoint(import.meta.url)) {
  process.exitCode = await runPrePush();
}
