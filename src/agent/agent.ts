import { existsSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { antigravityRole, antigravitySessionArguments } from "../exec/antigravity-session.js";
import {
  probeAntigravitySandbox,
  resolveAntigravitySandboxArguments,
} from "../exec/antigravity-sandbox.js";
import { productRootsFromEnvironment } from "../exec/task-repos.js";
import {
  AGENT_RUN_RATE_LIMIT_EXIT_CODE,
  runAgentPlan,
  writeAgentOutput,
} from "../exec/agent-plan.js";
import { gradeAgentReadRoots } from "../grade/targets.js";
import { runOrchestratorLaunch } from "../orchestrator/launch.js";

/** `specdojo agent launch` に渡されたオプション。 */
export type AgentLaunchOptions = {
  provider: string;
  role: string;
  referenceDir?: string[];
  project?: string;
};

/** `specdojo agent run` に渡されたオプション。 */
export type AgentRunOptions = {
  plan: string;
  by: string;
  out?: string;
  project?: string;
  execDefaults?: string;
  dryRun?: boolean;
};

function realRoot(path: string): string {
  const absolute = resolve(path);
  return existsSync(absolute) ? realpathSync(absolute) : absolute;
}

/** `--reference-dir` を、対象 project の `repos` で宣言したリポジトリのルートだけに限る。 */
function declaredReferenceRoots(dirs: readonly string[], project: string | undefined): string[] {
  if (dirs.length === 0) return [];
  const declared = new Set(gradeAgentReadRoots(project).map(realRoot));
  return dirs.map((dir) => {
    const root = realRoot(dir);
    if (!declared.has(root)) throw new Error(`Undeclared --reference-dir: ${dir}`);
    return root;
  });
}

/** `specdojo agent launch` の本体。pipeline の役割に合わせた権限で agy を起動する。 */
export async function runAgentLaunch(
  providerArgs: string[],
  options: AgentLaunchOptions,
): Promise<void> {
  try {
    if (options.provider !== "antigravity" || options.role === "orchestrator") {
      throw new Error("agent launch requires antigravity and a pipeline role (edit|review|report)");
    }
    const cwd = process.cwd();
    const referenceRoots = declaredReferenceRoots(options.referenceDir ?? [], options.project);
    const sandbox = resolveAntigravitySandboxArguments(providerArgs, {
      env: process.env,
      probe: () => probeAntigravitySandbox(),
    });
    if (sandbox.notice) process.stderr.write(`${sandbox.notice}\n`);
    const args = antigravitySessionArguments({
      role: antigravityRole(options.role),
      cwd,
      repoRoots: productRootsFromEnvironment(process.env).map((repo) => repo.path),
      referenceRoots,
      providerArgs: sandbox.args,
    });
    process.exitCode = await runOrchestratorLaunch({
      command: "agy",
      args,
      cwd,
      env: { ...process.env },
    });
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}

/** `specdojo agent run` の本体。plan を 1 つの agent に渡し、標準出力を受け取る。 */
export async function runAgentRun(options: AgentRunOptions): Promise<void> {
  try {
    const { execution, command, actor } = await runAgentPlan({
      planPath: options.plan,
      nickname: options.by,
      project: options.project,
      execDefaultsPath: options.execDefaults,
      dryRun: options.dryRun,
      quiet: options.out !== undefined,
    });
    if (!execution) return;

    if (options.out) {
      const writtenPath = writeAgentOutput(options.out, execution.stdout);
      process.stdout.write(`Wrote agent stdout: ${writtenPath}\n`);
    }

    if (execution.result === "rate_limit") {
      process.stderr.write(
        `rate limit: ${actor} (${command})` +
          `${execution.limit?.resume_at ? ` resume_at=${execution.limit.resume_at}` : ""}\n`,
      );
      process.exitCode = AGENT_RUN_RATE_LIMIT_EXIT_CODE;
      return;
    }
    if (execution.result === "failure") {
      process.stderr.write(`agent failed: ${actor} exit=${execution.exitCode ?? "null"}\n`);
      process.exitCode = 1;
    }
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
