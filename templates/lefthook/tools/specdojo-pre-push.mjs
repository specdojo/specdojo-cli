// pre-push で、push する commit を検査する。Git が標準入力へ渡す
// `<local ref> <local sha> <remote ref> <remote sha>` を読み、次を流す。
// - `--protect-main` を付けたときだけ、refs/heads/main への push を拒む。
// - project ごとに、push する各 commit の実行記録の配置（`exec validate --records-only --commit`）。
// - sync（または register_sync）を使う project で、登録簿の専用ブランチへの push の検査
//   （`register branch-check`）。sync を使わない project では何もしない。
// hook の入口なので Node 標準だけで動かす。specdojo の CLI が見つからなければ検査を飛ばす。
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

// 削除の push（local sha がすべて 0）は検査の対象にしないが、main の保護には含める。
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
