import { removeGitLocalEnvironment } from "../../src/shared/git-environment.js";

// Git hook から Vitest を起動した場合でも、各 worker が test module を読み込む前に
// repository の位置を決める環境変数を除去し、子プロセスには cwd から再解決させる。
removeGitLocalEnvironment(process.env);

// orchestrator の対象 project を fixture に持ち込まない。テスト自身が設定する
// SPECDOJO_PROJECT はこの後で有効になり、CLI の project 選択の検証にも使える。
delete process.env.SPECDOJO_PROJECT;
// The runner supplies absolute schedule/execution paths too. Never let fixture CLI
// calls inherit them and write bookkeeping into the runner's real repository.
delete process.env.SPECDOJO_SCHEDULE_PATH;
delete process.env.SPECDOJO_EXECUTION_PATH;
// An executor that runs the tests carries SPECDOJO_AGENT_ROLE. Fixture CLI calls act as a person or
// the runner unless the test sets the role itself, so the entry guard does not refuse them (PJR-0ETK).
delete process.env.SPECDOJO_AGENT_ROLE;
// The runner hands its main tree's local config to worktree children. Fixture worktrees must
// resolve their own (or none) instead of the runner's repository settings.
delete process.env.SPECDOJO_LOCAL_CONFIG;
// A test run started from an exec queue step carries the queue id. Fixture CLI calls must not act as
// that queue step unless the test sets the id itself.
delete process.env.SPECDOJO_EXEC_QUEUE_ID;
// The exec agent environment carries SPECDOJO_REPO_* for the task's product worktrees. Fixture
// runners and provider-argument checks must see only the repositories they set up (PJR-4FZY SPL-07).
for (const key of Object.keys(process.env)) {
  if (key.startsWith("SPECDOJO_REPO_")) delete process.env[key];
}
