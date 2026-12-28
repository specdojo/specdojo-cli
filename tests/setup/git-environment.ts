import { removeGitLocalEnvironment } from "../../src/shared/git-environment.js";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll } from "vitest";

// HOME の変更だけでは、親から渡された GIT_CONFIG_GLOBAL は置き換わらない。
const gitConfigDir = mkdtempSync(join(tmpdir(), "specdojo-test-git-config-"));
const gitConfigPath = join(gitConfigDir, "global-config");
writeFileSync(gitConfigPath, "");
process.env.GIT_CONFIG_GLOBAL = gitConfigPath;
process.env.GIT_CONFIG_NOSYSTEM = "1";
const removeGitConfig = () => rmSync(gitConfigDir, { recursive: true, force: true });
process.on("exit", removeGitConfig);
try {
  // Vitest は worker を SIGTERM で止めるため、worker では exit が起きない。
  afterAll(removeGitConfig);
} catch {
  // Vitest の外（--import）で読まれたときは、テストの集まりが無い。片付けは exit で行う。
}

// Git hook から Vitest を起動した場合でも、各 worker が test module を読み込む前に
// repository の位置を決める環境変数を除去し、子プロセスには cwd から再解決させる。
removeGitLocalEnvironment(process.env);

// orchestrator・runner・executor から起動したテストは、SPECDOJO_* で実際の project の場所や役割を
// 引き継ぐ。例: SPECDOJO_REGISTER_CHANGES_CURSOR（利用者の .git の下の既読）、SPECDOJO_SCHEDULE_PATH・
// SPECDOJO_EXECUTION_PATH（実行記録の置き場）、SPECDOJO_LOCAL_CONFIG（作業ツリーの置き場）、
// SPECDOJO_GIT_LOCK_TOKENS（保持中のロック）、SPECDOJO_AGENT_ROLE（段の役割）。
// 変数が増えても漏れないよう、残すものだけを挙げて残りはすべて除く。テスト自身が設定する値は、この後で
// 有効になる。
const KEPT_SPECDOJO_VARIABLES = new Set([
  // テストの動かし方の指定。project の場所や状態は持たない。
  "SPECDOJO_PARENT_VALIDATION_METRICS",
  "SPECDOJO_AGENT_TEST_RUNS",
  "SPECDOJO_AGENT_TEST_MODEL",
  // Windows の Git Bash の場所。project ではなく機械の設定。
  "SPECDOJO_GIT_BASH",
]);
for (const key of Object.keys(process.env)) {
  if (key.startsWith("SPECDOJO_") && !KEPT_SPECDOJO_VARIABLES.has(key)) delete process.env[key];
}
