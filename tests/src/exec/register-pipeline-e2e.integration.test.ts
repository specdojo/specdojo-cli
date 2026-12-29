import { chmodSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { listRunRecords } from "../../../src/exec/run-records.js";
import { readRegisterEventsFromContent } from "../../../src/register/events.js";
import { readSpecdojoFields } from "../../../src/register/item.js";
import {
  runExec,
  runRegister,
  runConfig,
  git,
  REGISTER_REL,
  EXECUTION_REL,
  TASK_DIR_NAME,
  EXEC_BRANCH,
  CONFIG,
  buildTicket,
  FAKE_PIPELINE_AGENT_SCRIPT,
  readRootResult,
  withRepo,
  execWorktreePath,
  prepareSmokeFixture,
  smokeArgs,
  useRegisterPipelineE2eHooks,
} from "./register-pipeline-e2e-fixture.js";

// PJR-TNDH: `exec run --register` を executor/reporter パイプラインで実行する E2E 検証。
// fixture と実行経路の説明は register-pipeline-e2e-fixture.ts を参照する。
// PJR-N4R1: 1 ファイルでは直列に約 140 秒かかるため 4 ファイルに分け、vitest の worker で並べて流す。
// 本ファイルは smoke と、記帳・reporter の再試行・部分的な完了からの再開を扱う。

useRegisterPipelineE2eHooks();

describe("exec smoke integration", () => {
  it(
    "records targets, reopens, runs and integrates with the alias resolved to concrete event actors",
    { timeout: 120_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        prepareSmokeFixture(root);
        const output: string[] = [];
        vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
          output.push(String(chunk));
          return true;
        });
        vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
          output.push(String(chunk));
          return true;
        });
        await runExec(smokeArgs(worktreeBase));
        expect(process.exitCode ?? 0, output.join("")).toBe(0);
        const events = readRegisterEventsFromContent(
          readFileSync(join(root, REGISTER_REL, "events/pjr-ab12.yaml"), "utf8"),
          "smoke",
        );
        expect(events.map((event) => event.action)).toEqual(["add", "reopen", "start", "review"]);
        expect(events.slice(-2).map((event) => event.actor)).toEqual(["exec-1", "exec-1"]);
        const ticket = readFileSync(join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md"), "utf8");
        expect(ticket).toContain("PJR-CD34");
        expect(readSpecdojoFields(ticket).item_status).toBe("review");
        expect(output.join("")).toContain("Smoke passed:");
        expect(git(root, "status", "--porcelain")).toBe("");
        expect(git(root, "log", "--format=%s")).toContain("smoke-targets");
      });
    },
  );

  it("prints every dry-run step without writes, commits, worktrees or agent launches", async () => {
    await withRepo(async ({ root, worktreeBase }) => {
      prepareSmokeFixture(root);
      const before = git(root, "rev-parse", "HEAD");
      const worktrees = git(root, "worktree", "list", "--porcelain");
      const output: string[] = [];
      vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
        output.push(String(chunk));
        return true;
      });
      await runExec([...smokeArgs(worktreeBase), "--dry-run"]);
      expect(process.exitCode ?? 0).toBe(0);
      expect(output.join("")).toContain("[smoke:verify]");
      expect(output.join("")).toContain("concrete actor exec-1");
      expect(git(root, "rev-parse", "HEAD")).toBe(before);
      expect(git(root, "status", "--porcelain")).toBe("");
      expect(git(root, "worktree", "list", "--porcelain")).toBe(worktrees);
      expect(readdirSync(worktreeBase)).toEqual([]);
    });
  });

  it("stops at target recording and preserves preexisting ticket edits", async () => {
    await withRepo(async ({ root, worktreeBase }) => {
      prepareSmokeFixture(root);
      const path = join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md");
      const dirty = readFileSync(path, "utf8") + "\nUser edit\n";
      writeFileSync(path, dirty);
      const head = git(root, "rev-parse", "HEAD");
      const output: string[] = [];
      vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
        output.push(String(chunk));
        return true;
      });
      await runExec(smokeArgs(worktreeBase));
      expect(process.exitCode).toBe(1);
      expect(output.join("")).toContain("[smoke:targets] failed:");
      expect(readFileSync(path, "utf8")).toBe(dirty);
      expect(git(root, "rev-parse", "HEAD")).toBe(head);
      expect(readdirSync(worktreeBase)).toEqual([]);
    });
  });

  it.each(["target-open", "missing-executor", "missing-list"])(
    "rejects %s before any lifecycle writes",
    async (failure) => {
      await withRepo(async ({ root, worktreeBase }) => {
        prepareSmokeFixture(root);
        const args = smokeArgs(worktreeBase);
        if (failure === "target-open") {
          const path = join(root, REGISTER_REL, "pjr-cd34-topic.md");
          writeFileSync(
            path,
            readFileSync(path, "utf8").replace("item_status: review", "item_status: open"),
          );
        } else if (failure === "missing-executor") {
          args[args.indexOf("smoke-alias")] = "unknown-executor";
        } else {
          const path = join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md");
          writeFileSync(
            path,
            readFileSync(path, "utf8").replace("<!-- specdojo:smoke-targets -->", ""),
          );
        }
        const head = git(root, "rev-parse", "HEAD");
        const status = git(root, "status", "--porcelain");
        const output: string[] = [];
        vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
          output.push(String(chunk));
          return true;
        });
        await runExec(args);
        expect(process.exitCode).toBe(1);
        expect(output.join("")).toContain("[smoke:preflight] failed:");
        expect(git(root, "rev-parse", "HEAD")).toBe(head);
        expect(git(root, "status", "--porcelain")).toBe(status);
        expect(readdirSync(worktreeBase)).toEqual([]);
      });
    },
  );

  it(
    "stops after a failed executor and does not treat older events as a success",
    { timeout: 120_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        prepareSmokeFixture(root);
        const output: string[] = [];
        vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
          output.push(String(chunk));
          return true;
        });
        const args = smokeArgs(worktreeBase);
        args[args.indexOf("smoke-alias")] = "exec-rate-limit";
        await runExec(args);
        expect(process.exitCode).toBe(1);
        expect(output.join("")).toContain("[smoke:run] failed:");
        const ticket = readSpecdojoFields(
          readFileSync(join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md"), "utf8"),
        );
        expect(ticket.item_status).toBe("waiting");
      });
    },
  );
});

describe("exec run --register executor/reporter pipeline (E2E)", () => {
  it.skipIf(process.platform === "win32" || process.getuid?.() === 0)(
    "keeps the item open when the worktree base cannot be written",
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        chmodSync(worktreeBase, 0o555);
        try {
          const run = [
            ...["run", "--project", "test", "--register", "PJR-AB12", "--worktree"],
            ...["--executor-by", "exec-1", "--reporter-by", "report-1"],
            ...["--worktree-base", worktreeBase],
          ];
          const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
          await runExec(run);
          expect(process.exitCode).toBe(1);
          expect(stdout.mock.calls.join("")).toContain(`chmod u+rwx '${worktreeBase}'`);
          const ticket = readFileSync(
            join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md"),
            "utf8",
          );
          expect(readSpecdojoFields(ticket).item_status).toBe("open");
          expect(git(root, "status", "--porcelain")).toBe("");
        } finally {
          chmodSync(worktreeBase, 0o755);
        }
      });
    },
  );

  it.each([
    ["--worktree", false],
    ["--in-place", false],
    ["--worktree", true],
  ] as const)(
    "publishes runner transitions and the executor response with %s (reporter retry: %s)",
    { timeout: 120_000 },
    async (mode, retryReporter) => {
      await withRepo(async ({ root, worktreeBase }) => {
        const branch = "project/test/sync/register";
        // The register pipeline publishes no exec events, so this branch stays at the base.
        const eventsBranch = "project/test/sync/exec-events";
        const remote = join(worktreeBase, "remote.git");
        const failureMarker = join(worktreeBase, "fail-reporter");
        const ticket = `${REGISTER_REL}/pjr-ab12-pipeline-test.md`;
        // register CLI の --commit 経路は記帳前に id とファイル名の一致を検査する。
        writeFileSync(
          join(root, ticket),
          readFileSync(join(root, ticket), "utf8").replace(
            "id: test:pjr-ab12-topic",
            "id: test:pjr-ab12-pipeline-test",
          ),
        );
        writeFileSync(
          join(root, ".specdojo/specdojo.config.json"),
          JSON.stringify({
            ...CONFIG,
            projects: {
              test: {
                ...CONFIG.projects.test,
                sync: { enabled: true },
                // The sync worktrees go under <worktree_base>/.sync/; keep them in the
                // test's temporary directory.
                run: { ...CONFIG.projects.test.run, worktree_base: worktreeBase },
              },
            },
          }),
        );
        writeFileSync(
          join(root, "fake-agent.mjs"),
          FAKE_PIPELINE_AGENT_SCRIPT.replace(
            'if (role === "reporter") {',
            `if (role === "reporter" && existsSync(${JSON.stringify(failureMarker)})) process.exit(1);\nif (role === "reporter") {`,
          ).replace(
            'if (role === "executor") {',
            `if (role === "executor") {
            const path = ${JSON.stringify(ticket)};
            writeFileSync(path, readFileSync(path, "utf8") + "\\nValidated executor response\\n");`,
          ),
        );
        await runConfig(["init"]);
        const ignored = git(root, "ls-files", "-ci", "--exclude-standard")
          .split("\n")
          .filter(Boolean);
        if (ignored.length) git(root, "rm", "-r", "--cached", "--quiet", ...ignored);
        git(root, "add", "-A");
        git(root, "commit", "-m", "test: dedicated runner register branch");
        const base = git(root, "rev-parse", "HEAD");
        git(root, "init", "--bare", remote);
        git(root, "remote", "add", "origin", remote);
        git(root, "branch", branch);
        git(root, "branch", eventsBranch);
        git(root, "push", "origin", branch, eventsBranch);
        const args = [
          "run",
          "--project",
          "test",
          "--register",
          "PJR-AB12",
          "--executor-by",
          "exec-1",
          "--reporter-by",
          "report-1",
          mode,
          "--worktree-base",
          worktreeBase,
        ];
        if (retryReporter) writeFileSync(failureMarker, "fail\n");
        await runExec(args);
        if (retryReporter) {
          expect(process.exitCode).toBe(1);
          expect(git(remote, "show", `${branch}:${ticket}`)).toContain("item_status: waiting");
          expect(git(remote, "show", `${branch}:${ticket}`)).not.toContain(
            "Validated executor response",
          );
          const worktree = execWorktreePath(root)!;
          expect(readFileSync(join(worktree, ticket), "utf8")).toContain(
            "Validated executor response",
          );
          expect(git(root, "diff", "--name-only", `${base}..${EXEC_BRANCH}`)).not.toContain(ticket);
          rmSync(failureMarker);
          await runExec([...args, "--resume"]);
        }
        expect(process.exitCode ?? 0).toBe(0);
        const published = git(remote, "show", `${branch}:${ticket}`);
        expect(published).toContain("item_status: review");
        expect(published).toContain("Validated executor response");
        const events = git(remote, "show", `${branch}:${REGISTER_REL}/events/pjr-ab12.yaml`);
        expect(events).toContain("action: start");
        expect(events).toContain("action: review");
        expect(
          git(remote, "diff", "--name-only", `${base}..${branch}`)
            .split("\n")
            .every((path) => path.startsWith(`${REGISTER_REL}/`)),
        ).toBe(true);
        if (mode === "--worktree") {
          // PJR-797D: develop で作る commit は、統合の 1 件と登録簿の取り込みの merge commit の
          // 2 件。遷移と対応結果の転記は登録簿の専用ブランチにだけ積まれ、取り込みでまとめて入る。
          // 止まった実行の再開では、止まったときの wait の 1 件と、再開の前の登録簿の取り込みの
          // merge commit 1 件（PJR-XQHG）が加わる。
          const remoteHead = git(remote, "rev-parse", branch);
          // PJR-CRMQ: 取り込みの題名は、取り込んだ記帳の項目を挙げる。
          const intake = `chore(register): merge ${branch} into ${git(root, "branch", "--show-current")} (PJR-AB12)`;
          const waited = "exec(register PJR-AB12): 実行が停止: pipeline test item";
          expect(
            git(root, "log", "--format=%s", `${base}..HEAD`, "--not", remoteHead).split("\n"),
          ).toEqual([
            intake,
            "exec(register PJR-AB12): pipeline test item",
            ...(retryReporter ? [intake, waited] : []),
          ]);
          // 専用ブランチでは、対応結果の転記と review への遷移が 1 件の commit になる。
          const reviewed = "docs(register PJR-AB12): 実行して確認待ち: pipeline test item";
          const started = "docs(register PJR-AB12): 着手: pipeline test item";
          expect(git(remote, "log", "--format=%s", `${base}..${branch}`).split("\n")).toEqual([
            reviewed,
            ...(retryReporter
              ? [started, "docs(register PJR-AB12): 待ち: pipeline test item"]
              : []),
            started,
          ]);
          const reviewCommit = git(remote, "log", "-1", "--format=%B", branch);
          expect(git(remote, "show", "--format=", "--name-only", branch).split("\n")).toEqual([
            `${REGISTER_REL}/events/pjr-ab12.yaml`,
            ticket,
          ]);
          expect(reviewCommit).toContain("pipeline-artifact.md を更新した。");
          expect(reviewCommit).toContain("Status: in-progress → review");
          const reviewTrailers = "Register-Event: review\nRefs: test:PJR-AB12";
          expect(reviewCommit.trimEnd().endsWith(reviewTrailers)).toBe(true);
          const integration = git(
            root,
            "log",
            "--first-parent",
            "--format=%H",
            "--grep=^exec(register PJR-AB12): pipeline test item$",
          ).split("\n")[0]!;
          // 統合の commit は親が 1 つで、個票と登録簿のイベントを含まない。
          expect(git(root, "rev-list", "--parents", "-1", integration).split(" ")).toHaveLength(2);
          expect(
            git(root, "diff", "--name-only", `${integration}^1`, integration)
              .split("\n")
              .some((path) => path.startsWith(`${REGISTER_REL}/`)),
          ).toBe(false);
          expect(readFileSync(join(root, ticket), "utf8")).toContain("Validated executor response");
          // sync のブランチは統合先の祖先のままで、範囲の検査・記録の検証・履歴が今までどおり働く。
          expect(() => git(root, "merge-base", "--is-ancestor", remoteHead, "HEAD")).not.toThrow();
          await runRegister(["branch-guard", "--project", "test", "--range", `${base}..HEAD`]);
          expect(process.exitCode ?? 0).toBe(0);
          await runExec(["validate", "--project", "test", "--records-only"]);
          expect(process.exitCode ?? 0).toBe(0);
          const history: string[] = [];
          const capture = vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
            history.push(String(chunk));
            return true;
          });
          await runRegister(["history", "--project", "test", "--id", "PJR-AB12", "--status-only"]);
          capture.mockRestore();
          expect(process.exitCode ?? 0).toBe(0);
          expect(history.join("")).toContain("PJR-AB12");
          expect(history.join("")).toContain("review");
        } else {
          expect(git(root, "diff", "--name-only")).not.toContain(ticket);
          // PJR-KCDX: in-place でも、対応結果の転記と review への遷移は専用ブランチの 1 件の commit に
          // なる。対応結果だけの commit（`exec(register): publish response ...`）は作らない。
          expect(git(remote, "log", "--format=%s", `${base}..${branch}`).split("\n")).toEqual([
            "docs(register PJR-AB12): 確認待ち: pipeline test item",
            "docs(register PJR-AB12): 着手: pipeline test item",
          ]);
          expect(git(remote, "show", "--format=", "--name-only", branch).split("\n")).toEqual([
            `${REGISTER_REL}/events/pjr-ab12.yaml`,
            ticket,
          ]);
        }
      });
    },
  );

  it.each(["passed", "failed", "skipped"] as const)(
    "records post-integration %s in the root run after merge and preserves review",
    { timeout: 120_000 },
    async (status) => {
      await withRepo(async ({ root, worktreeBase }) => {
        const defaultsPath = join(root, ".specdojo/exec-defaults.yaml");
        writeFileSync(
          defaultsPath,
          readFileSync(defaultsPath, "utf8").replace(
            "pipeline:\n",
            `pipeline:\n  post_integration:\n    - id: build-dist\n      paths: ["${status === "skipped" ? "src/**" : "docs/**"}"]\n`,
          ),
        );
        writeFileSync(
          join(root, "package.json"),
          JSON.stringify({
            scripts: {
              "test:integration": 'node -e "process.exit(0)"',
              build: `node -e "process.exit(${status === "failed" ? 1 : 0})"`,
            },
          }),
        );
        git(root, "add", "-A");
        git(root, "commit", "-m", "configure post integration");
        const baseCommit = git(root, "rev-parse", "HEAD");
        const output: string[] = [];
        vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
          output.push(String(chunk));
          return true;
        });
        vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
          output.push(String(chunk));
          return true;
        });
        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          "PJR-AB12",
          "--worktree",
          "--worktree-base",
          worktreeBase,
          "--executor-by",
          "exec-1",
          "--reporter-by",
          "report-1",
        ]);
        expect(process.exitCode ?? 0, output.join("")).toBe(0);
        const resultPath = listRunRecords(join(root, EXECUTION_REL), "result")[0];
        const record = JSON.parse(
          readFileSync(join(resultPath, "..", "post-integration.log"), "utf8"),
        );
        expect(record).toMatchObject({
          status,
          base_commit: baseCommit,
          output_commit: git(root, "rev-parse", "HEAD"),
        });
        expect(git(root, "rev-parse", `${record.output_commit}^1`)).toBe(baseCommit);
        expect(
          readFileSync(join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md"), "utf8"),
        ).toContain("item_status: review");
        expect(execWorktreePath(root)).toBeNull();
        expect(output.join("")).toContain(`[post-integration] build-dist: ${status}`);
        if (status === "failed") expect(output.join("")).toContain("integration kept");
      });
    },
  );

  it.each([
    ["--worktree", "executor", false],
    ["--in-place", "executor", false],
    ["--worktree", "reporter", false],
    ["--in-place", "reporter", false],
    ["--worktree", "executor", true],
    ["--in-place", "executor", true],
  ] as const)(
    "rejects %s with an explicit fallback matching the pinned %s before any run artifacts (later item: %s)",
    { timeout: 120_000 },
    async (executionMode, stage, laterItem) => {
      await withRepo(async ({ root, worktreeBase }) => {
        const ticketPath = join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md");
        writeFileSync(
          ticketPath,
          buildTicket("PJR-AB12").replace(
            "  priority: medium",
            "  priority: medium\n  difficulty: medium",
          ),
        );
        if (laterItem) {
          writeFileSync(
            join(root, REGISTER_REL, "pjr-cd34-topic.md"),
            buildTicket("PJR-CD34").replace(
              "  priority: medium",
              "  priority: medium\n  difficulty: medium",
            ),
          );
        }
        const defaultsPath = join(root, ".specdojo/exec-defaults.yaml");
        writeFileSync(
          defaultsPath,
          readFileSync(defaultsPath, "utf8") +
            "routing:\n  medium:\n    executor_by: exec-2\n    reporter_by: report-1\n" +
            "    on_rate_limit: fallback\n    fallback_executor_by: exec-1\n" +
            (stage === "reporter" ? "    fallback_reporter_by: report-1\n" : ""),
        );
        git(root, "add", "-A");
        git(root, "commit", "-m", "configure routed fallbacks");
        const initialHead = git(root, "rev-parse", "HEAD");
        const initialTicket = readFileSync(ticketPath, "utf8");
        const initialWorktrees = git(root, "worktree", "list", "--porcelain");
        const output: string[] = [];
        vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
          output.push(String(chunk));
          return true;
        });
        vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
          output.push(String(chunk));
          return true;
        });

        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          laterItem ? "PJR-AB12,PJR-CD34" : "PJR-AB12",
          "--executor-by",
          laterItem
            ? "PJR-AB12=exec-2,PJR-CD34=exec-1"
            : stage === "executor"
              ? "exec-1"
              : "exec-2",
          "--reporter-by",
          "report-1",
          `--fallback-${stage}-by`,
          stage === "executor" ? "exec-1" : "report-1",
          executionMode,
          "--worktree-base",
          worktreeBase,
        ]);

        expect(process.exitCode, output.join("")).toBe(1);
        expect(output.join("")).toContain(
          `Fallback ${stage} must differ from the pinned agent: ${stage === "executor" ? "exec-1" : "report-1"}`,
        );
        expect(readFileSync(ticketPath, "utf8")).toBe(initialTicket);
        expect(existsSync(join(root, REGISTER_REL, "events/pjr-ab12.yaml"))).toBe(false);
        expect(existsSync(join(root, REGISTER_REL, "events/pjr-cd34.yaml"))).toBe(false);
        expect(listRunRecords(join(root, EXECUTION_REL), "plan")).toEqual([]);
        expect(listRunRecords(join(root, EXECUTION_REL), "result")).toEqual([]);
        expect(git(root, "worktree", "list", "--porcelain")).toBe(initialWorktrees);
        expect(readdirSync(worktreeBase)).toEqual([]);
        expect(git(root, "rev-parse", "HEAD")).toBe(initialHead);
        expect(git(root, "status", "--porcelain")).toBe("");

        if (executionMode === "--worktree" && stage === "executor" && !laterItem) {
          // After fixing the selection, a force restart must record the agent that actually runs.
          await runExec([
            "run",
            "--project",
            "test",
            "--register",
            "PJR-AB12",
            "--executor-by",
            "exec-2",
            "--reporter-by",
            "report-1",
            "--worktree",
            "--worktree-base",
            worktreeBase,
            "--force-restart",
          ]);
          expect(process.exitCode ?? 0, output.join("")).toBe(0);
          const eventPath = join(root, REGISTER_REL, "events/pjr-ab12.yaml");
          const events = readRegisterEventsFromContent(readFileSync(eventPath, "utf8"), eventPath);
          expect(
            events.filter((event) => event.action === "start").map((event) => event.actor),
          ).toEqual(["exec-2"]);
          expect(events.find((event) => event.action === "review")?.actor).toBe("exec-2");
          expect(readRootResult(root)).toContain("status: complete");
        }
      });
    },
  );

  it(
    "integrates child run records into the invoking Job branch without nesting worktrees",
    { timeout: 120_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        const parentJob = join(worktreeBase, "parent-job");
        writeFileSync(
          join(root, ".specdojo/specdojo.config.json"),
          JSON.stringify({
            ...CONFIG,
            projects: {
              test: {
                ...CONFIG.projects.test,
                run: { ...CONFIG.projects.test.run, worktree_base: relative(root, worktreeBase) },
              },
            },
          }),
        );
        git(root, "add", ".specdojo/specdojo.config.json");
        git(root, "commit", "-m", "configure relative worktree base");
        git(root, "worktree", "add", "-b", "exec/parent-job", parentJob);
        const rootHead = git(root, "rev-parse", "HEAD");
        process.chdir(parentJob);
        const output: string[] = [];
        vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
          output.push(String(chunk));
          return true;
        });
        vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
          output.push(String(chunk));
          return true;
        });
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
        ]);

        expect(process.exitCode ?? 0, output.join("")).toBe(0);
        expect(output.join("")).toContain(join(worktreeBase, TASK_DIR_NAME));
        expect(existsSync(join(worktreeBase, "worktrees"))).toBe(false);
        expect(existsSync(join(worktreeBase, TASK_DIR_NAME))).toBe(false);
        const records = git(parentJob, "ls-files", `${EXECUTION_REL}/runs/register/PJR-AB12`).split(
          "\n",
        );
        for (const name of ["plan.md", "result.md", "evidence.json", "pipeline-state.json"]) {
          expect(
            records.some((path) => path.endsWith(`/${name}`)),
            name,
          ).toBe(true);
        }
        expect(readRootResult(parentJob)).toContain("status: complete");
        // PJR-797D: 統合は Job の branch の先端に載せた 1 件の commit になる（親は 1 つ）。
        expect(git(parentJob, "log", "-1", "--pretty=%P").split(" ")).toHaveLength(1);
        expect(git(parentJob, "log", "-1", "--pretty=%B")).toContain("Integrated-Exec-Commit: ");
        expect(git(root, "rev-parse", "HEAD")).toBe(rootHead);
        expect(git(parentJob, "worktree", "list", "--porcelain")).not.toContain(EXEC_BRANCH);
      });
    },
  );

  it.each([
    {
      run: { parent_validations_exclude: ["arbitrary-command"] },
      error: "Unknown parent validation id",
    },
    {
      run: { parent_validations_exclude: ["test-unit"] },
      error: "test-unit is not present in shared pipeline.parent_validations",
    },
    {
      run: { parent_validations: [{ id: "test-integration", repo: "project" }] },
      error: "Duplicate parent validation id",
    },
    {
      run: {
        parent_validations_exclude: ["test-integration"],
        parent_validations: ["lint-md", { id: "lint-md", repo: "project" }],
      },
      error: "Duplicate parent validation id",
    },
  ])(
    "rejects invalid effective parent validations before starting agents: %j",
    async ({ run, error }) => {
      await withRepo(async ({ root, worktreeBase }) => {
        const stdout: string[] = [];
        vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
          stdout.push(String(chunk));
          return true;
        });
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);
        const ticketPath = join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md");
        const ticketBefore = readFileSync(ticketPath, "utf8");
        const headBefore = git(root, "rev-parse", "HEAD");
        writeFileSync(
          join(root, ".specdojo", "specdojo.config.json"),
          JSON.stringify({
            ...CONFIG,
            projects: {
              test: { ...CONFIG.projects.test, run: { ...CONFIG.projects.test.run, ...run } },
            },
          }),
        );
        writeFileSync(
          join(root, "fake-agent.mjs"),
          'import { writeFileSync } from "node:fs"; writeFileSync("agent-launched", "unexpected"); process.exit(1);\n',
        );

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
        expect(stdout.join("")).toContain(error);
        expect(existsSync(join(root, "agent-launched"))).toBe(false);
        expect(execWorktreePath(root)).toBeNull();
        expect(readFileSync(ticketPath, "utf8")).toBe(ticketBefore);
        expect(git(root, "rev-parse", "HEAD")).toBe(headBefore);
      });
    },
  );

  it.each([false, true])(
    "keeps incomplete work waiting without integration and resumes from executor (explicit=%s)",
    { timeout: 120_000 },
    async (explicit) => {
      await withRepo(async ({ root, worktreeBase }) => {
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);
        const args = [
          "run",
          "--project",
          "test",
          "--register",
          "PJR-AB12",
          "--worktree",
          "--worktree-base",
          worktreeBase,
        ];
        await runExec([...args, "--executor-by", "exec-incomplete", "--reporter-by", "report-1"]);
        expect(process.exitCode).toBe(1);
        const ticketPath = join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md");
        const ticket = readFileSync(ticketPath, "utf8");
        expect(ticket).toContain("item_status: waiting");
        expect(ticket).toContain("未完了。残りの処理とテストが必要です。");
        expect(readSpecdojoFields(ticket).block_reason).toBe(
          "executor reported incomplete: 未完了。残りの処理とテストが必要です。",
        );
        expect(existsSync(join(root, "docs/incomplete-artifact.md"))).toBe(false);
        const worktree = execWorktreePath(root);
        expect(worktree).not.toBeNull();
        expect(readFileSync(join(worktree!, "docs/incomplete-artifact.md"), "utf8")).toContain(
          "partial implementation",
        );
        const evidenceDir = join(worktree!, EXECUTION_REL, "runs", "register", "PJR-AB12");
        const runId = readdirSync(evidenceDir)[0]!;
        const evidence = JSON.parse(
          readFileSync(join(evidenceDir, runId, "evidence.json"), "utf8"),
        );
        expect(evidence).toMatchObject({
          completion_status: "incomplete",
          stage: { status: "succeeded", exit_code: 0 },
        });
        const state = JSON.parse(
          readFileSync(join(evidenceDir, runId, "pipeline-state.json"), "utf8"),
        );
        expect(state.stages.executor.status).toBe("blocked");
        expect(state.stages.reporter.status).toBe("pending");
        expect(
          evidence.validations.every(
            (validation: { source: string }) => validation.source !== "runner",
          ),
        ).toBe(true);
        let editedPlan: string | undefined;
        const planRel = state.artifacts.plan_ref as string;
        expect(readFileSync(join(worktree!, planRel), "utf8")).toContain("共通規約 sha256:");
        if (explicit) {
          const originalPlan = readFileSync(join(worktree!, planRel), "utf8");
          editedPlan = originalPlan.replace(
            "`共通規約 sha256:",
            "## Additional Instructions\n\nPreserve this edited plan in resume.\n\n`共通規約 sha256:",
          );
          writeFileSync(join(worktree!, planRel), editedPlan, "utf8");
        }
        await runExec([...args, "--resume", ...(explicit ? ["--resume-from", "executor"] : [])]);
        expect(process.exitCode ?? 0).toBe(0);
        expect(readFileSync(ticketPath, "utf8")).toContain("item_status: review");
        expect(readFileSync(join(root, "docs/incomplete-artifact.md"), "utf8")).toContain(
          "completed implementation",
        );
        const mergedFiles = git(root, "diff", "--name-only", "HEAD^1..HEAD");
        if (explicit && editedPlan) {
          expect(readFileSync(join(root, planRel), "utf8")).toBe(editedPlan);
          expect(mergedFiles).toContain(planRel);
        } else {
          expect(mergedFiles).not.toContain(planRel);
        }
        expect(execWorktreePath(root)).toBeNull();
      });
    },
  );
});

// register CLI 自体は本テストの前提整備にのみ使う（add で個票を作れることの確認）。
describe("register add (fixture sanity check)", () => {
  it("creates a ticket file the pipeline E2E test can rely on", async () => {
    await withRepo(async ({ root }) => {
      vi.spyOn(process.stdout, "write").mockImplementation(() => true);
      await runRegister([
        "add",
        "--project",
        "test",
        "--type",
        "todo",
        "--title",
        "sanity",
        "--id",
        "PJR-ZZ99",
        "--owner",
        "ARC",
      ]);
      expect(
        existsSync(join(root, REGISTER_REL, "pjr-zz99-sanity.md")) ||
          readdirSync(join(root, REGISTER_REL)).some((f) => f.startsWith("pjr-zz99-")),
      ).toBe(true);
    });
  });
});
