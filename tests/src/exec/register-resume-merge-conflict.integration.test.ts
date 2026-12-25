import { chmodSync, existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { PipelineState } from "../../../src/exec/pipeline-state.js";
import {
  runExec,
  git,
  EXECUTION_REL,
  TICKET_REL,
  ARTIFACT_NAME,
  withRepo,
  worktreePathFor,
  useRegisterResumeHooks,
} from "./register-resume-fixture.js";

// PJR-Q11G（sysd-critical-flows の AC-02 / V-02）: 統合先と本物の内容の競合で統合が止まったとき、
// worktree の成果が保たれ、人が競合を解いた後の `--resume` が統合の段から続ける。
// hook で merge commit を拒む失敗は register-resume-from-integration などが確かめている。

useRegisterResumeHooks();

const RUNS_REL = `${EXECUTION_REL}/runs/register/PJR-CD34`;
const EXECUTOR_CONTENT = "# executor artifact\n";
const TARGET_CONTENT = "# written by another task\n";
const RESOLVED_CONTENT = "# written by another task\n\n# executor artifact\n";

function readStages(root: string): PipelineState["stages"] {
  const runIds = readdirSync(join(root, RUNS_REL));
  expect(runIds).toHaveLength(1);
  const path = join(root, RUNS_REL, runIds[0]!, "pipeline-state.json");
  return (JSON.parse(readFileSync(path, "utf8")) as PipelineState).stages;
}

// run の途中で別の作業が先に統合された状態を作る。exec branch へ成果物が commit された直後に、
// 統合先へ同じファイルの違う内容を 1 度だけ commit する。時刻に頼らず、必ず merge の前に起きる。
function commitRivalChangeBeforeMerge(root: string): void {
  const marker = join(root, ".git", "rival-change");
  writeFileSync(marker, TARGET_CONTENT, "utf8");
  const hook = join(root, ".git", "hooks", "post-commit");
  writeFileSync(
    hook,
    [
      "#!/bin/sh",
      `[ -f '${marker}' ] || exit 0`,
      `git cat-file -e 'HEAD:${ARTIFACT_NAME}' 2>/dev/null || exit 0`,
      "unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_COMMON_DIR GIT_PREFIX",
      `mv '${marker}' '${join(root, ARTIFACT_NAME)}'`,
      `cd '${root}' || exit 1`,
      `git add -- '${ARTIFACT_NAME}'`,
      `git commit --quiet -m 'another task was integrated first' -- '${ARTIFACT_NAME}'`,
      "",
    ].join("\n"),
    "utf8",
  );
  chmodSync(hook, 0o755);
}

describe("exec run --register --worktree --resume after a merge conflict", () => {
  it(
    "keeps the work on a conflict and integrates the human resolution without re-running the executor",
    { timeout: 180_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        const output: string[] = [];
        for (const stream of [process.stdout, process.stderr]) {
          vi.spyOn(stream, "write").mockImplementation((chunk) => {
            output.push(String(chunk));
            return true;
          });
        }
        const args = [
          "run",
          "--project",
          "test",
          "--register",
          "PJR-CD34",
          "--executor-by",
          "exec-1",
          "--reporter-by",
          "report-1",
          "--worktree",
          "--worktree-base",
          worktreeBase,
        ];
        commitRivalChangeBeforeMerge(root);

        await runExec(args);

        // 統合は止まり、統合先は merge の途中にならず、別の作業の内容のまま残る。
        expect(process.exitCode, output.join("")).toBe(1);
        expect(output.join("")).toContain("CONFLICT");
        expect(() => git(root, "rev-parse", "--verify", "MERGE_HEAD")).toThrow();
        expect(readFileSync(join(root, ARTIFACT_NAME), "utf8")).toBe(TARGET_CONTENT);
        expect(readFileSync(join(root, TICKET_REL), "utf8")).toContain("item_status: waiting");
        // 成果は worktree と exec branch の commit の両方に残る。
        const worktree = worktreePathFor(root) ?? "";
        expect(existsSync(worktree)).toBe(true);
        expect(readFileSync(join(worktree, ARTIFACT_NAME), "utf8")).toBe(EXECUTOR_CONTENT);
        expect(git(worktree, "show", `HEAD:${ARTIFACT_NAME}`)).toBe(EXECUTOR_CONTENT.trim());
        expect(readStages(worktree)).toMatchObject({
          executor: { status: "succeeded", attempts: 1 },
          reporter: { status: "succeeded", attempts: 1 },
          integrate: { status: "failed" },
        });

        // 競合を解かない再開は、競合したファイルを示して断り、成果を変えない。
        const tip = git(worktree, "rev-parse", "HEAD");
        output.length = 0;
        await runExec([...args, "--resume"]);
        expect(process.exitCode).toBe(1);
        expect(output.join("")).toMatch(
          new RegExp(`merge conflicts with [^\\n]*: ${ARTIFACT_NAME}`, "u"),
        );
        expect(git(worktree, "rev-parse", "HEAD")).toBe(tip);
        expect(() => git(worktree, "rev-parse", "--verify", "MERGE_HEAD")).toThrow();
        expect(readFileSync(join(worktree, ARTIFACT_NAME), "utf8")).toBe(EXECUTOR_CONTENT);

        // 人が worktree で統合先を取り込み、競合を解いて commit する。
        const target = git(root, "rev-parse", "HEAD");
        // runner が worktree に残した記帳の変更は、merge の前に commit しておく。
        git(worktree, "add", "-A");
        git(worktree, "commit", "-m", "keep the records of the stopped run");
        expect(() => git(worktree, "merge", "--no-ff", target)).toThrow();
        // 個票と実行記録は両側の記帳で競合しうる。ここでは exec branch 側を残す。
        const unmerged = git(worktree, "diff", "--name-only", "--diff-filter=U").split("\n");
        expect(unmerged).toContain(ARTIFACT_NAME);
        for (const path of unmerged) {
          if (path !== ARTIFACT_NAME) git(worktree, "checkout", "--ours", "--", path);
        }
        writeFileSync(join(worktree, ARTIFACT_NAME), RESOLVED_CONTENT, "utf8");
        git(worktree, "add", "-A");
        git(worktree, "commit", "-m", "resolve the conflict with the integration target");

        output.length = 0;
        await runExec([...args, "--resume"]);

        expect(process.exitCode ?? 0, output.join("")).toBe(0);
        // executor が動き直していれば、成果物は executor の内容へ戻っている。
        expect(readFileSync(join(root, ARTIFACT_NAME), "utf8")).toBe(RESOLVED_CONTENT);
        expect(readFileSync(join(root, TICKET_REL), "utf8")).toContain("item_status: review");
        expect(readStages(root)).toMatchObject({
          executor: { status: "succeeded", attempts: 1 },
          reporter: { status: "succeeded", attempts: 1 },
          integrate: { status: "succeeded" },
        });
        expect(worktreePathFor(root)).toBeNull();
      });
    },
  );
});
