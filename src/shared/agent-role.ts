import type { Command } from "commander";
import { commandPath } from "./command-stability.js";

// Set at the process boundary for every executor/reporter, including trials.
// This is an accidental-invocation guard, not an authentication credential.
export const AGENT_ROLE_ENV = "SPECDOJO_AGENT_ROLE";

/** executor・reporter の環境（runner が agent を起動するときに付ける目印がある）か。 */
export function isAgentRoleEnvironment(env: NodeJS.ProcessEnv = process.env): boolean {
  return Object.hasOwn(env, AGENT_ROLE_ENV);
}

/** 拒む文の共通の結び。agent が次に何をすればよいかを 1 行で伝える。 */
export const AGENT_ROLE_GUIDANCE =
  "The runner commits, records lifecycle transitions and pushes after the agent exits; " +
  "edit the files and report the result instead.";

/**
 * agent の環境で通すコマンド。値は通す条件で、`forbid` はその名前のオプション
 * （Commander の `opts()` のキー）が付いていたら拒む。
 */
export type AgentCommandRule = { forbid?: readonly string[] };

/**
 * agent の環境で通すコマンドの一覧（経路は空白区切り）。ここに無いコマンドは拒む。
 *
 * 既定で拒む形にしたのは、新しいコマンドを足した人がこの表を忘れても、agent が commit・
 * 状態遷移・push をできる穴にはならないため（PJR-0ETK）。通すのは、読み取り・検査と、plan の
 * 共通規約が executor に流させる生成物の作り直し（`catalog build`・`register build`・
 * `exec refresh`・`index build`）、計画の todo（`catalog-planning`・`strategy-planning`）の plan が
 * 流させる 5 つのコマンド（PJR-CR0D）、runner が agent を起動する経路（`agent launch`）だけにする。
 * 5 つのコマンドに `--commit` は今は無いが、後から足されても agent には通さない。
 * `git` は入口では通し、引数の検査を `src/git/git.ts` が行う。
 */
export const agentAllowedCommands: Readonly<Record<string, AgentCommandRule>> = {
  "config show": {},
  "project list": {},
  "exec validate": { forbid: ["commit"] },
  "exec status": {},
  "exec slots": { forbid: ["releaseScope"] },
  "exec refresh": {},
  "exec queue status": {},
  "exec records audit": {},
  "exec worktree status": {},
  "exec trial status": {},
  "catalog validate": {},
  "catalog build": {},
  "catalog plan validate": {},
  "catalog plan prompt": { forbid: ["commit"] },
  "catalog plan scaffold": { forbid: ["commit"] },
  "catalog scaffold": { forbid: ["commit"] },
  "schedule strategy generate": { forbid: ["commit"] },
  "schedule build": { forbid: ["commit"] },
  "index build": {},
  "index kata-column": {},
  "index broken-refs": {},
  "index lookup": {},
  "index replace": {},
  "index history": {},
  "index stale-translations": {},
  "test-docs generate": { forbid: ["commit"] },
  "test-docs collect": {},
  "test-docs stamp": {},
  "trace specs": {},
  "trace stale": {},
  "trace touched": {},
  "register build": {},
  "register history": {},
  "register log": {},
  "register show": {},
  "register branch-guard": {},
  "register branch-check": {},
  "routine validate": {},
  "routine list": {},
  "routine status": {},
  "job validate": {},
  "job list": {},
  "job checkpoint show": {},
  build: {},
  where: {},
  doctor: {},
  "yaml-pages build": {},
  "dashboard build": {},
  "grade list": {},
  "grade validate": {},
  "grade result": {},
  "grade prune": { forbid: ["yes"] },
  "agent launch": {},
  "kata list": {},
  "kata show": {},
  "kata status": {},
  "orchestrator brief": {},
  "orchestrator watch-status": {},
  "coordinator collect": {},
  "coordinator dashboard": {},
  git: {},
  "notice list": {},
};

/**
 * agent の環境でこのコマンドを拒む理由。通すときと、agent の環境でないときは undefined。
 * `options` は Commander の `opts()`（値が `undefined`・`false` のものは付いていない扱い）。
 */
export function agentRoleRefusal(
  path: string,
  options: Readonly<Record<string, unknown>> = {},
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  if (!isAgentRoleEnvironment(env)) return undefined;
  const refused = (what: string): string =>
    `specdojo ${what} is refused during executor/reporter execution (${AGENT_ROLE_ENV} is set): ` +
    `only read and validation commands are available to an agent. ${AGENT_ROLE_GUIDANCE}`;
  if (!Object.hasOwn(agentAllowedCommands, path)) return refused(path);
  const forbidden = (agentAllowedCommands[path]!.forbid ?? []).find(
    (name) => options[name] !== undefined && options[name] !== false,
  );
  if (forbidden === undefined) return undefined;
  const flag = forbidden.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
  return refused(`${path} --${flag}`);
}

/**
 * CLI の入口のガード。すべてのコマンドの action の前に、agent の環境で通してよいかを確かめる。
 * 拒むときは理由を標準エラー出力へ書き、終了コード 1 で終える。
 */
export function installAgentRoleGuard(program: Command): void {
  program.hook("preAction", (_program, actionCommand) => {
    const refusal = agentRoleRefusal(commandPath(actionCommand), actionCommand.opts());
    if (refusal) actionCommand.error(refusal, { exitCode: 1, code: "specdojo.agentRole" });
  });
}
