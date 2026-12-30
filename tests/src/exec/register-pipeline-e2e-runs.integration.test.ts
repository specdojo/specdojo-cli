import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { reserveProductBranch } from "../../../src/exec/product-branch-records.js";
import { listRunRecords } from "../../../src/exec/run-records.js";
import { readSpecdojoFields } from "../../../src/register/item.js";
import { crashDuringIntegration } from "../../helpers/crashed-integration.js";
import { MARKDOWN_HOOK_ERROR, MARKDOWN_HOOK_FAILURE } from "../../helpers/git-hook-output.js";
import {
  runExec,
  runConfig,
  git,
  REGISTER_REL,
  EXECUTION_REL,
  CONCURRENT_ARTIFACT,
  buildTicket,
  FAKE_PIPELINE_AGENT_SCRIPT,
  enableProductRepositories,
  withRepo,
  execWorktreePath,
  useRegisterPipelineE2eHooks,
  RUN_LOG_IGNORE_CASES,
  committedRunLogs,
  stopIgnoringRunLogs,
} from "./register-pipeline-e2e-fixture.js";

// PJR-TNDH: `exec run --register` の E2E 検証の続き（担当の指定・並列実行・merge の再開）。
// PJR-N4R1: 1 ファイルでは直列に約 140 秒かかるため 4 ファイルに分け、vitest の worker で並べて流す。

useRegisterPipelineE2eHooks();

describe("exec run --register executor/reporter pipeline (E2E)", () => {
  it.each(RUN_LOG_IGNORE_CASES)(
    "keeps the failed checkpoint step and first error in the summary and block reason (run logs %s)",
    { timeout: 120_000 },
    async (_label, ignored) => {
      await withRepo(async ({ root, worktreeBase }) => {
        if (!ignored) stopIgnoringRunLogs(root);
        const stdout: string[] = [];
        vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
          stdout.push(String(chunk));
          return true;
        });
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);
        const hookPath = join(root, ".git", "hooks", "pre-commit");
        writeFileSync(
          hookPath,
          [
            "#!/bin/sh",
            // checkpoint だけを拒否し、root の wait commit は通す。
            'case "$(git branch --show-current)" in',
            "exec/*)",
            "cat <<'HOOK_OUTPUT' >&2",
            MARKDOWN_HOOK_FAILURE,
            "HOOK_OUTPUT",
            "exit 1",
            ";;",
            "esac",
            "exit 0",
            "",
          ].join("\n"),
          "utf8",
        );
        chmodSync(hookPath, 0o755);

        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          "PJR-AB12",
          "--executor-by",
          "exec-1",
          "--reporter-by",
          "report-1",
          "--worktree",
          "--worktree-base",
          worktreeBase,
        ]);

        expect(process.exitCode).toBe(1);
        const expected = `lint Markdown documentation: ${MARKDOWN_HOOK_ERROR}`;
        const waitingTicket = readFileSync(
          join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md"),
          "utf8",
        );
        expect(waitingTicket).toContain("item_status: waiting");
        expect(readSpecdojoFields(waitingTicket).block_reason).toContain(
          `checkpoint failed: Checkpoint commit failed: ${expected}`,
        );
        expect(stdout.join("")).toContain(expected);
        expect(stdout.join("")).not.toContain(
          "format documentation and configuration: Checking formatting",
        );
        // The log of the failure stays at root and is not part of the wait commit.
        const itemDirectory = join(root, EXECUTION_REL, "runs", "register", "PJR-AB12");
        const [runId] = readdirSync(itemDirectory);
        expect(readFileSync(join(itemDirectory, runId!, "integrate.log"), "utf8")).toContain(
          MARKDOWN_HOOK_ERROR,
        );
        expect(git(root, "log", "-1", "--format=%s")).toContain("実行が停止");
        expect(committedRunLogs(root)).toEqual([]);
        expect(git(root, "diff", "--cached", "--name-only")).toBe("");
      });
    },
  );

  // PJR-SQKV
  it(
    "records the whole guidance when a crashed integration left staged work",
    { timeout: 120_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        const stderr: string[] = [];
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
          stderr.push(String(chunk));
          return true;
        });
        writeFileSync(join(root, "my-notes.txt"), "keep staged\n", "utf8");
        git(root, "add", "my-notes.txt");
        crashDuringIntegration(root);

        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          "PJR-AB12",
          "--executor-by",
          "exec-1",
          "--reporter-by",
          "report-1",
          "--worktree",
          "--worktree-base",
          worktreeBase,
        ]);

        expect(process.exitCode).toBe(1);
        const ticket = readFileSync(join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md"), "utf8");
        expect(ticket).toContain("item_status: waiting");
        const reason = String(readSpecdojoFields(ticket).block_reason);
        // From the location at the start to the last step, without the usual 200 character limit.
        for (const text of [reason, stderr.join("")]) {
          expect(text).toMatch(/staged\.patch[\s\S]*apply --cached --check[\s\S]*統合を再開/);
        }
      });
    },
  );

  it("resolves per-item --executor-by assignments in dry-run and rejects assignments outside the target", async () => {
    await withRepo(async ({ root, worktreeBase }) => {
      writeFileSync(
        join(root, REGISTER_REL, "pjr-cd34-pipeline-test.md"),
        buildTicket("PJR-CD34"),
        "utf8",
      );
      const ticketPath = join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md");
      writeFileSync(
        ticketPath,
        readFileSync(ticketPath, "utf8").replace("pipeline test item", "pipeline\\_test item"),
        "utf8",
      );
      const stdout: string[] = [];
      vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
        stdout.push(String(chunk));
        return true;
      });
      vi.spyOn(process.stderr, "write").mockImplementation(() => true);

      await runExec([
        "run",
        "--project",
        "test",
        "--register",
        "PJR-AB12",
        "PJR-CD34",
        "--executor-by",
        "PJR-AB12=exec-1,PJR-CD34=exec-claude-protected-write",
        "--reporter-by",
        "report-1",
        "--worktree",
        "--worktree-base",
        worktreeBase,
        "--parallel",
        "2",
        "--dry-run",
      ]);

      const dryRunOutput = stdout.join("");
      expect(dryRunOutput).toMatch(/PJR-AB12[\s\S]*executor: exec-1/);
      expect(dryRunOutput).toContain("[dry-run] register item: PJR-AB12 — pipeline_test item");
      expect(dryRunOutput).toMatch(/PJR-CD34[\s\S]*executor: exec-claude-protected-write/);
      expect(process.exitCode ?? 0).toBe(0);

      stdout.length = 0;
      await runExec([
        "run",
        "--project",
        "test",
        "--register",
        "PJR-AB12",
        "--executor-by",
        "PJR-AB12=exec-1,PJR-CD34=exec-claude-protected-write",
        "--reporter-by",
        "report-1",
        "--dry-run",
      ]);

      expect(stdout.join("")).toContain(
        "--executor-by item assignments include IDs outside the register execution target: PJR-CD34.",
      );
      expect(process.exitCode).toBe(1);
    });
  });

  it(
    "resolves --executor-by/--reporter-by, runs both stages, and transitions the item to review",
    { timeout: 60_000 },
    async () => {
      await withRepo(async ({ root }) => {
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);

        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          "PJR-AB12",
          "--executor-by",
          "exec-1",
          "--reporter-by",
          "report-1",
        ]);

        const ticket = readFileSync(join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md"), "utf8");
        expect(ticket).toContain("item_status: review");

        const resultFiles = listRunRecords(join(root, EXECUTION_REL), "result");
        expect(resultFiles).toHaveLength(1);
        const result = readFileSync(resultFiles[0], "utf8");
        expect(result).toContain("status: complete");
        expect(result).toContain("register 項目を pipeline 経由で処理した。");
        expect(result).not.toContain("_TODO_");

        // executor evidence が記録されていること（reporter へ渡す根拠）。
        const evidenceDir = join(root, EXECUTION_REL, "runs", "register", "PJR-AB12");
        expect(existsSync(evidenceDir)).toBe(true);
        const runDirs = readdirSync(evidenceDir);
        expect(runDirs).toHaveLength(1);
        expect(existsSync(join(evidenceDir, runDirs[0], "pipeline-state.json"))).toBe(true);
        const evidence = JSON.parse(
          readFileSync(join(evidenceDir, runDirs[0], "evidence.json"), "utf8"),
        ) as { attempt_changes?: unknown };
        expect(evidence.attempt_changes).toEqual([]);

        expect(process.exitCode ?? 0).toBe(0);
      });
    },
  );

  it(
    "serializes ED0K/1GCD changes to the same function before branching, through integration",
    { timeout: 120_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        const output: string[] = [];
        vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
          output.push(String(chunk));
          return true;
        });
        vi.spyOn(process.stderr, "write").mockReturnValue(true);
        const source = "docs/shared-run.ts";
        writeFileSync(join(root, source), "export function resume() { return []; }\n");
        for (const id of ["PJR-ED0K", "PJR-1GCD"]) {
          writeFileSync(
            join(root, REGISTER_REL, `${id.toLowerCase()}-pipeline-test.md`),
            buildTicket(id).replace(
              "- ダミーの完了条件。",
              `- \`${source}\` の resume 関数を変更する。`,
            ),
          );
        }
        writeFileSync(
          join(root, "fake-agent.mjs"),
          FAKE_PIPELINE_AGENT_SCRIPT.replace(
            'if (role === "executor") {',
            `if (role === "executor") {
            const source = ${JSON.stringify(source)};
            const current = readFileSync(source, "utf8");
            const before = nickname === "exec-1" ? "return [];" : 'return ["ED0K"];';
            const after = nickname === "exec-1" ? 'return ["ED0K"];' : 'return ["ED0K", "1GCD"];';
            if (!current.includes(before)) throw new Error("second executor did not inherit integrated ED0K");
            writeFileSync(source, current.replace(before, after));`,
          ),
        );
        await runConfig(["init"]);
        const trackedIgnored = git(root, "ls-files", "-ci", "--exclude-standard")
          .split("\n")
          .filter(Boolean);
        git(root, "rm", "-r", "--cached", "--quiet", ...trackedIgnored);
        git(root, "add", "-A");
        git(root, "commit", "-m", "prepare overlapping function edits");

        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          "PJR-ED0K",
          "PJR-1GCD",
          "--executor-by",
          "PJR-ED0K=exec-1,PJR-1GCD=exec-2",
          "--reporter-by",
          "report-1",
          "--worktree",
          "--worktree-base",
          worktreeBase,
          "--parallel",
          "2",
        ]);

        expect(process.exitCode ?? 0).toBe(0);
        expect(readFileSync(join(root, source), "utf8")).toContain('return ["ED0K", "1GCD"];');
        expect(git(root, "diff", "--name-only", "--diff-filter=U")).toBe("");
        expect(output.join("")).toMatch(/\[scope\] waiting: PJR-1GCD — PJR-ED0K:.*shared-run\.ts/);
        const plan = listRunRecords(join(root, EXECUTION_REL), "plan").find((path) =>
          path.includes("PJR-1GCD"),
        );
        expect(readFileSync(plan!, "utf8")).toContain("変更範囲による実行待ち");
        expect(readFileSync(plan!, "utf8")).toContain("PJR-ED0K");
        for (const id of ["PJR-ED0K", "PJR-1GCD"])
          expect(
            readFileSync(join(root, REGISTER_REL, `${id.toLowerCase()}-pipeline-test.md`), "utf8"),
          ).toContain("item_status: review");
      });
    },
  );

  it(
    "runs independent register items with existing generated plans in parallel",
    { timeout: 120_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        writeFileSync(
          join(root, REGISTER_REL, "pjr-cd34-pipeline-test.md"),
          buildTicket("PJR-CD34"),
          "utf8",
        );
        const output: string[] = [];
        vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
          output.push(String(chunk));
          return true;
        });
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);
        // 並行に走る 2 項目がどちらも登録簿の生成物を作り直すため、生成物を git で管理
        // していると統合で add/add の衝突になる。利用者と同じく config init で .gitignore
        // を用意し、案内どおり管理済みの生成物を git の管理から外す。
        await runConfig(["init"]);
        const trackedIgnored = git(root, "ls-files", "-ci", "--exclude-standard")
          .split("\n")
          .filter((line) => line.length > 0);
        expect(trackedIgnored).toContain(`${REGISTER_REL}/generated/pjr-index.md`);
        git(root, "rm", "-r", "--cached", "--quiet", ...trackedIgnored);
        // Both existing plans contain the shared prohibition mentioning pjr-index.md. It must
        // not become a shared scope and serialize otherwise independent register items.
        for (const id of ["PJR-AB12", "PJR-CD34"])
          await runExec(["plan", "--project", "test", "--register", id]);
        git(root, "add", "-A");
        git(root, "commit", "-m", "add second register item");

        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          "PJR-AB12",
          "PJR-CD34",
          "--executor-by",
          "PJR-AB12=exec-1,PJR-CD34=exec-2",
          "--reporter-by",
          "report-1",
          "--worktree",
          "--worktree-base",
          worktreeBase,
          "--parallel",
          "2",
        ]);

        for (const [id, expectedExecutor] of [
          ["PJR-AB12", "exec-1"],
          ["PJR-CD34", "exec-2"],
        ] as const) {
          const ticketName =
            id === "PJR-AB12" ? "pjr-ab12-pipeline-test.md" : "pjr-cd34-pipeline-test.md";
          expect(readFileSync(join(root, REGISTER_REL, ticketName), "utf8")).toContain(
            "item_status: review",
          );
          const evidenceDir = join(root, EXECUTION_REL, "runs", "register", id);
          const runDirs = readdirSync(evidenceDir).filter((run) =>
            existsSync(join(evidenceDir, run, "pipeline-state.json")),
          );
          expect(runDirs).toHaveLength(1);
          const state = JSON.parse(
            readFileSync(join(evidenceDir, runDirs[0], "pipeline-state.json"), "utf8"),
          ) as { stages: { executor: { actor: string }; reporter: { actor: string } } };
          expect(state.stages.executor.actor).toBe(expectedExecutor);
          expect(state.stages.reporter.actor).toBe("report-1");
        }
        expect(output.join("")).not.toContain("[scope] waiting:");
        expect(process.exitCode ?? 0).toBe(0);
      });
    },
  );

  it(
    "keeps an invalid failed item isolated while another parallel item integrates",
    { timeout: 120_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        const secondTicket = "pjr-cd34-pipeline-test.md";
        writeFileSync(join(root, REGISTER_REL, secondTicket), buildTicket("PJR-CD34"), "utf8");
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);
        await runConfig(["init"]);
        const trackedIgnored = git(root, "ls-files", "-ci", "--exclude-standard")
          .split("\n")
          .filter((line) => line.length > 0);
        expect(trackedIgnored).toContain(`${REGISTER_REL}/generated/pjr-index.md`);
        git(root, "rm", "-r", "--cached", "--quiet", ...trackedIgnored);
        git(root, "add", "-A");
        git(root, "commit", "-m", "add second register item");

        // 失敗項目の未検証な個票本文が wait commit に混ざれば hook が拒否する。commit の
        // 同時実行も共通 marker で拒否し、lifecycle 区間が項目間で直列であることを確認する。
        const hookPath = join(root, ".git", "hooks", "pre-commit");
        writeFileSync(
          hookPath,
          [
            "#!/bin/sh",
            'common_dir="$(git rev-parse --path-format=absolute --git-common-dir)"',
            'active="$common_dir/specdojo-test-pre-commit-active"',
            'if ! mkdir "$active" 2>/dev/null; then',
            "  echo 'concurrent pre-commit detected' >&2",
            "  exit 1",
            "fi",
            "trap 'rmdir \"$active\"' EXIT HUP INT TERM",
            `ticket=${REGISTER_REL}/pjr-ab12-pipeline-test.md`,
            'if git diff --cached --name-only -- "$ticket" | grep -q . &&',
            '   git show ":$ticket" | grep -q "INVALID_WAIT_TICKET  $"; then',
            "  echo 'invalid failed ticket reached the integration branch' >&2",
            "  exit 1",
            "fi",
            "sleep 1",
            "",
          ].join("\n"),
          "utf8",
        );
        chmodSync(hookPath, 0o755);

        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          "PJR-AB12",
          "PJR-CD34",
          "--executor-by",
          "PJR-AB12=exec-parent-validation-fail,PJR-CD34=exec-2",
          "--reporter-by",
          "report-1",
          "--worktree",
          "--worktree-base",
          worktreeBase,
          "--parallel",
          "2",
          "--on-failure",
          "continue",
        ]);

        const failedTicketPath = join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md");
        expect(readFileSync(failedTicketPath, "utf8")).toContain("item_status: waiting");
        expect(readFileSync(failedTicketPath, "utf8")).not.toContain("INVALID_WAIT_TICKET");
        expect(readFileSync(join(root, REGISTER_REL, secondTicket), "utf8")).toContain(
          "item_status: review",
        );
        expect(git(root, "status", "--porcelain")).toBe("");

        const subjects = git(root, "log", "--format=%s");
        expect(subjects).toContain("exec(register PJR-AB12): 実行が停止: pipeline test item");
        expect(subjects).toContain("exec(register PJR-CD34): pipeline test item");
        const failedWorktree = git(root, "worktree", "list", "--porcelain")
          .split("\n")
          .filter((line) => line.startsWith("worktree "))
          .map((line) => line.slice("worktree ".length))
          .find((path) => path !== root);
        expect(failedWorktree).toBeDefined();
        const preserved = readFileSync(
          join(failedWorktree ?? "", REGISTER_REL, "pjr-ab12-pipeline-test.md"),
          "utf8",
        );
        expect(preserved).toContain("item_status: waiting");
        expect(preserved).toContain("INVALID_WAIT_TICKET");
        expect(process.exitCode).toBe(1);
      });
    },
  );

  it(
    "merges the register pipeline while preserving unfinished root grades and staged work",
    { timeout: 60_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);
        const firstParentBefore = Number(
          git(root, "rev-list", "--first-parent", "--count", "HEAD"),
        );
        const commitsBefore = Number(git(root, "rev-list", "--count", "HEAD"));
        const gradePaths = ["results/unfinished.yaml", "criteria/unfinished.yaml"].map(
          (path) => `${EXECUTION_REL}/grade/${path}`,
        );
        for (const directory of ["results", "criteria"]) {
          mkdirSync(join(root, EXECUTION_REL, "grade", directory), { recursive: true });
        }
        // Simulate grade output arriving after the runner's checkpoint, while its executor runs.
        writeFileSync(
          join(root, "fake-agent.mjs"),
          FAKE_PIPELINE_AGENT_SCRIPT.replace(
            'if (role === "executor") {',
            `if (role === "executor") {
            for (const path of ${JSON.stringify(gradePaths.map((path) => join(root, path)))}) {
              writeFileSync(path, "unfinished: true\\n");
            }
            writeFileSync(${JSON.stringify(join(root, "unrelated.txt"))}, "staged work\\n");
            execFileSync("git", ["-C", ${JSON.stringify(root)}, "add", "--", "unrelated.txt"]);
          `,
          ),
        );
        // Keep the fixture edit out of the runner's deliverables and commit-count assertions.
        git(root, "add", "fake-agent.mjs");
        git(root, "commit", "-m", "simulate concurrent grade");

        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          "PJR-AB12",
          "--executor-by",
          "exec-1",
          "--reporter-by",
          "report-1",
          "--worktree",
          "--worktree-base",
          worktreeBase,
        ]);

        const ticket = readFileSync(join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md"), "utf8");
        expect(ticket).toContain("item_status: review");
        // PJR-797D: start・成果物・review の commit は、統合先の先端に載せた 1 件の commit になる
        // （fixture の commit と合わせて 2 件）。merge commit は作らない。
        expect(Number(git(root, "rev-list", "--count", "HEAD"))).toBe(commitsBefore + 2);
        const integrated = git(root, "log", "-1", "--format=%B", "HEAD");
        expect(integrated.split("\n")[0]).toBe("exec(register PJR-AB12): pipeline test item");
        expect(integrated).toContain("Folded-Exec-Commits: exec(register PJR-AB12): start");
        expect(integrated).toContain("Folded-Exec-Commits: exec(register PJR-AB12): review");
        // 本文に executor の報告の要約が入り、末尾は Refs の行になる。
        expect(integrated).toContain("pipeline-artifact.md を更新した。");
        expect(integrated).toMatch(/Integrated-Exec-Commit: [0-9a-f]{40}\nRefs: test:PJR-AB12$/);

        const resultFiles = listRunRecords(join(root, EXECUTION_REL), "result");
        expect(resultFiles).toHaveLength(1);
        const result = readFileSync(resultFiles[0], "utf8");
        expect(result).toContain("status: complete");
        expect(result).toContain("register 項目を pipeline 経由で処理した。");
        expect(result).not.toContain("_TODO_");

        const evidenceDir = join(root, EXECUTION_REL, "runs", "register", "PJR-AB12");
        expect(existsSync(evidenceDir)).toBe(true);
        expect(readdirSync(evidenceDir)).toHaveLength(1);

        // worktree は成功時に merge back 後、撤去される。
        const worktrees = git(root, "worktree", "list", "--porcelain");
        expect(worktrees).not.toContain("PJR-AB12");
        expect(Number(git(root, "rev-list", "--first-parent", "--count", "HEAD"))).toBe(
          firstParentBefore + 2,
        );
        for (const path of [...gradePaths, "unrelated.txt"]) {
          expect(readFileSync(join(root, path), "utf8")).toBe(
            path === "unrelated.txt" ? "staged work\n" : "unfinished: true\n",
          );
          expect(git(root, "ls-tree", "HEAD", "--", path)).toBe("");
        }
        expect(git(root, "diff", "--cached", "--name-only")).toBe("unrelated.txt");
        expect(git(root, "log", "-1", "--pretty=%s")).toBe(
          "exec(register PJR-AB12): pipeline test item",
        );
        expect(git(root, "log", "-1", "--pretty=%B")).toContain("Transition: start → review");
        expect(git(root, "rev-list", "--parents", "-1", "HEAD").split(" ")).toHaveLength(2);
        // 統合済みの exec branch は祖先にならないが、撤去とブランチの削除まで終わる。
        expect(git(root, "branch", "--list", "exec/test-PJR-AB12")).toBe("");

        expect(process.exitCode ?? 0).toBe(0);
      });
    },
  );

  it("rejects --register with only one of --executor-by/--reporter-by", async () => {
    await withRepo(async () => {
      const stdout: string[] = [];
      vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
        stdout.push(String(chunk));
        return true;
      });
      vi.spyOn(process.stderr, "write").mockImplementation(() => true);

      // run action の catch がエラーを stdout + exitCode=1 に変換するため（他の run
      // バリデーションエラーと同じ規約）、reject ではなくこの2点で検証する。
      await runExec([
        "run",
        "--project",
        "test",
        "--register",
        "PJR-AB12",
        "--executor-by",
        "exec-1",
      ]);

      expect(stdout.join("")).toContain(
        "--register pipeline execution requires both --executor-by and --reporter-by, either explicitly or from the item's difficulty route.",
      );
      expect(process.exitCode).toBe(1);
    });
  });

  it.each(RUN_LOG_IGNORE_CASES)(
    "resumes a hook-rejected merge without reverting changes added after branch creation (run logs %s)",
    { timeout: 120_000 },
    async (_label, ignored) => {
      await withRepo(async ({ root, worktreeBase }) => {
        if (!ignored) stopIgnoringRunLogs(root);
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);
        const firstParentBefore = Number(
          git(root, "rev-list", "--first-parent", "--count", "HEAD"),
        );
        const rejectMarker = join(root, ".git", "reject-merge-commit");
        const hookPath = join(root, ".git", "hooks", "pre-commit");
        writeFileSync(rejectMarker, "reject\n", "utf8");
        writeFileSync(
          hookPath,
          [
            "#!/bin/sh",
            // 自動 merge の pre-merge-commit 時点では MERGE_HEAD が未作成のため、pre-merge-commit
            // から環境変数付きで exec された場合だけ統合 commit を落とす（task commit は通す）。
            `if [ -f '${rejectMarker}' ] && [ "$SPECDOJO_TEST_MERGE_COMMIT" = "1" ]; then`,
            "  printf '\\033[31m╭── hook output ──╮\\033[0m\\n' >&2",
            "  cat <<'HOOK_OUTPUT' >&2",
            MARKDOWN_HOOK_FAILURE,
            "HOOK_OUTPUT",
            "  printf '╰─────────────────╯\\n' >&2",
            "  exit 1",
            "fi",
            "exit 0",
            "",
          ].join("\n"),
          "utf8",
        );
        chmodSync(hookPath, 0o755);
        const preMergeHookPath = join(root, ".git", "hooks", "pre-merge-commit");
        writeFileSync(
          preMergeHookPath,
          '#!/bin/sh\nSPECDOJO_TEST_MERGE_COMMIT=1 exec "$(git rev-parse --git-path hooks/pre-commit)"\n',
          "utf8",
        );
        chmodSync(preMergeHookPath, 0o755);

        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          "PJR-AB12",
          "--executor-by",
          "exec-advance-root",
          "--reporter-by",
          "report-1",
          "--worktree",
          "--worktree-base",
          worktreeBase,
        ]);

        expect(process.exitCode).toBe(1);
        expect(() => git(root, "rev-parse", "--verify", "MERGE_HEAD")).toThrow();
        expect(Number(git(root, "rev-list", "--first-parent", "--count", "HEAD"))).toBe(
          firstParentBefore + 2,
        );
        expect(readFileSync(join(root, CONCURRENT_ARTIFACT), "utf8")).toBe(
          "# concurrent artifact\n",
        );
        const worktreePath = execWorktreePath(root);
        expect(worktreePath).not.toBeNull();
        expect(git(root, "branch", "--list", "exec/test-PJR-AB12")).toContain("exec/test-PJR-AB12");
        const waitingTicket = readFileSync(
          join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md"),
          "utf8",
        );
        expect(waitingTicket).toContain("item_status: waiting");
        expect(waitingTicket).toContain(`lint Markdown documentation: ${MARKDOWN_HOOK_ERROR}`);
        expect(waitingTicket).not.toContain("\u001b[31m");
        expect(waitingTicket).not.toContain("╭── hook output");

        const evidenceRoot = join(
          worktreePath ?? "",
          EXECUTION_REL,
          "runs",
          "register",
          "PJR-AB12",
        );
        const runIds = readdirSync(evidenceRoot);
        expect(runIds).toHaveLength(1);
        const integrateLog = readFileSync(join(evidenceRoot, runIds[0]!, "integrate.log"), "utf8");
        expect(integrateLog.split("\n")).toContain("╭── hook output ──╮");
        expect(integrateLog).not.toContain("\u001b");
        // PJR-SQKP: hook があるときは Git の merge が hook を流し、拒まれたら merge を中止する。
        expect(integrateLog).toContain("git merge --no-ff ");
        expect(integrateLog).toContain("--- merge --abort ---\nexit: 0");
        expect(committedRunLogs(root)).toEqual([]);

        rmSync(rejectMarker);
        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          "PJR-AB12",
          "--worktree",
          "--worktree-base",
          worktreeBase,
          "--resume",
        ]);

        expect(process.exitCode ?? 0).toBe(0);
        expect(execWorktreePath(root)).toBeNull();
        expect(Number(git(root, "rev-list", "--first-parent", "--count", "HEAD"))).toBe(
          firstParentBefore + 3,
        );
        expect(readFileSync(join(root, CONCURRENT_ARTIFACT), "utf8")).toBe(
          "# concurrent artifact\n",
        );
        expect(git(root, "diff", "--name-only", "HEAD^1", "HEAD")).not.toContain(
          CONCURRENT_ARTIFACT,
        );
        expect(
          readFileSync(join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md"), "utf8"),
        ).toContain("item_status: review");
        const mergedEvidenceRoot = join(root, EXECUTION_REL, "runs", "register", "PJR-AB12");
        const mergedRunIds = readdirSync(mergedEvidenceRoot);
        expect(mergedRunIds).toEqual(runIds);
        expect(committedRunLogs(root)).toEqual([]);
        expect(
          readFileSync(join(mergedEvidenceRoot, mergedRunIds[0]!, "integrate.log"), "utf8"),
        ).toContain("--- merge --abort ---");
        const mergedState = JSON.parse(
          readFileSync(join(mergedEvidenceRoot, mergedRunIds[0]!, "pipeline-state.json"), "utf8"),
        ) as {
          stages: Record<string, { status: string; attempts: number }>;
        };
        expect(mergedState.stages.integrate).toMatchObject({ status: "succeeded", attempts: 2 });
        expect(mergedState.stages.executor).toMatchObject({ status: "succeeded", attempts: 1 });
        expect(mergedState.stages.reporter).toMatchObject({ status: "succeeded", attempts: 1 });
      });
    },
  );

  it(
    "stops before register start when a template name belongs to a different item",
    { timeout: 120_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        const stdout: string[] = [];
        vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
          stdout.push(String(chunk));
          return true;
        });
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);
        const products = enableProductRepositories(root, undefined, {
          branch_template: "feature/{topic}",
        });
        const ticket = join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md");
        const before = readFileSync(ticket, "utf8");
        const head = git(root, "rev-parse", "HEAD");
        try {
          reserveProductBranch(products.app1, "test:PJR-OTHER", "feature/pipeline-test");
          git(products.app1, "branch", "feature/pipeline-test");
          const tip = git(products.app1, "rev-parse", "feature/pipeline-test");
          await runExec([
            "run",
            "--project",
            "test",
            "--register",
            "PJR-AB12",
            "--executor-by",
            "exec-multi-repo",
            "--reporter-by",
            "report-1",
            "--worktree",
            "--worktree-base",
            worktreeBase,
          ]);
          expect(process.exitCode).toBe(1);
          expect(stdout.join("\n")).toMatch(/change topic.*--branch/);
          expect(readFileSync(ticket, "utf8")).toBe(before);
          expect(git(root, "rev-parse", "HEAD")).toBe(head);
          expect(git(products.app1, "rev-parse", "feature/pipeline-test")).toBe(tip);
          expect(execWorktreePath(root)).toBeNull();
        } finally {
          rmSync(products.app1, { recursive: true, force: true });
          rmSync(products.app2, { recursive: true, force: true });
        }
      });
    },
  );
});
