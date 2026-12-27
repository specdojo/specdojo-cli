import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { stageRegisterTicketResponse } from "../../../src/exec/run/register-sync.js";
import {
  runExec,
  runConfig,
  git,
  REGISTER_REL,
  CONFIG,
  FAKE_PIPELINE_AGENT_SCRIPT,
  withRepo,
  execWorktreePath,
  rejectMergeCommit,
  useRegisterPipelineE2eHooks,
} from "./register-pipeline-e2e-fixture.js";

// PJR-XQHG: 登録簿の専用ブランチ（sync）を有効にした project で、waiting の間に同じ
// ファイルを変える別の項目が統合先へ入った後の再開を確かめる。観測 1 は再開の前の同期が実行の
// 記録と個票で止まり、観測 2 は再開の後の統合が個票で止まった。どちらも回避の手順（記録を登録簿へ
// 移す、統合先と同じ中身の記録を戻す）なしで統合まで通ることを確かめる。

useRegisterPipelineE2eHooks();

const SHARED = "docs/xqhg-shared.md";
const SHARED_BASE = ["first line", "a", "b", "c", "d", "e", "f", "g", "last line", ""].join("\n");
const SHARED_EXECUTOR = SHARED_BASE.replace("first line", "executor line");
const SHARED_OTHER = SHARED_BASE.replace("last line", "other item line");
const SHARED_MERGED = SHARED_EXECUTOR.replace("last line", "other item line");
const TICKET = `${REGISTER_REL}/pjr-ab12-pipeline-test.md`;
const BRANCH = "project/test/sync/register";
// The register pipeline publishes no exec events, so this branch stays at the base.
const EVENTS_BRANCH = "project/test/sync/exec-events";
const RESPONSE = "Validated executor response";
const EARLIER = "Earlier executor response moved to the register";

type SyncFixture = {
  root: string;
  remote: string;
  failureMarker: string;
  duringRunMarker: string;
  otherItemMarker: string;
  args: string[];
};

// 1 回目の run の間（reporter の起動時）に統合先で起きることを、印のファイルで切り替える。
// - duringRunMarker: オーケストレーターが登録簿の専用ブランチ（start の記帳）を統合先へ取り込む。
//   exec branch の分岐の後に統合先の個票が変わるため、wait の後の同期が個票で止まっていた。
// - otherItemMarker: 同じ成果物の別の行を変える別の項目が統合先へ入る。wait の後の同期は
//   executor の未 commit の変更で止まり、worktree に wait の commit と同じ中身の実行の記録が残る。
// - failureMarker: reporter が失敗し、項目は reporter の段で waiting になる。
function fakeAgent(fixture: Omit<SyncFixture, "root" | "remote" | "args">): string {
  const otherItemCommit = [
    `writeFileSync(root + "/${SHARED}", ${JSON.stringify(SHARED_OTHER)}, "utf8");`,
    `execFileSync("git", ["-C", root, "add", "--", "${SHARED}"]);`,
    `execFileSync("git", ["-C", root, "commit", "--no-verify", "-m", "exec(register PJR-ZZ99): other item", "--", "${SHARED}"]);`,
  ].join("\n");
  return FAKE_PIPELINE_AGENT_SCRIPT.replace(
    'if (role === "reporter") {',
    `if (role === "reporter" && existsSync(${JSON.stringify(fixture.duringRunMarker)})) {
        rmSync(${JSON.stringify(fixture.duringRunMarker)});
        const root = execFileSync("git", ["worktree", "list", "--porcelain"], { encoding: "utf8" })
          .split("\\n").find((line) => line.startsWith("worktree "))?.slice("worktree ".length);
        if (!root) throw new Error("root worktree was not found");
        execFileSync("git", ["-C", root, "merge", "--no-ff", "--no-verify", "-m", "chore(register): merge ${BRANCH}", "${BRANCH}"]);
        if (existsSync(${JSON.stringify(fixture.otherItemMarker)})) {
          rmSync(${JSON.stringify(fixture.otherItemMarker)});
          ${otherItemCommit}
        }
      }
      if (role === "reporter" && existsSync(${JSON.stringify(fixture.failureMarker)})) process.exit(1);
      if (role === "reporter") {`,
  )
    .replace(
      'import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";',
      'import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";',
    )
    .replace(
      'if (role === "executor") {',
      `if (role === "executor") {
      const shared = readFileSync(${JSON.stringify(SHARED)}, "utf8");
      writeFileSync(${JSON.stringify(SHARED)}, shared.replace("first line", "executor line"), "utf8");
      const path = ${JSON.stringify(TICKET)};
      const ticket = readFileSync(path, "utf8");
      if (!ticket.includes(${JSON.stringify(RESPONSE)})) {
        // 対応結果が空なら置き換え、前の記録があればその前に足す。
        writeFileSync(path, ticket.includes("## 4. 対応結果\\n\\n-\\n")
          ? ticket.replace("## 4. 対応結果\\n\\n-\\n", "## 4. 対応結果\\n\\n- ${RESPONSE}\\n")
          : ticket.replace("## 4. 対応結果\\n\\n", "## 4. 対応結果\\n\\n- ${RESPONSE}\\n"));
      }
      if (prompt.includes("incomplete lower bound, not an upper bound")) {
        process.stdout.write("<specdojo_executor_evidence>" + JSON.stringify({
          final_message: "再開で成果物と個票を確かめた。",
          // 統合の段で止まった run では、前の試行の変更が exec branch に commit 済みで差分に出ない。
          target_coverage: [${JSON.stringify(SHARED)}, path].map((target) =>
            execFileSync("git", ["status", "--porcelain", "--", target], { encoding: "utf8" }).trim()
              ? { target, status: "changed", path: target, reason: "" }
              : { target, status: "unchanged", path: "", reason: "前の試行の変更が commit 済み。" },
          ),
          validations: [{ command: "npm test", status: "passed", summary: "全テスト成功。" }],
        }) + "</specdojo_executor_evidence>\\n");
        process.exit(0);
      }`,
    );
}

async function prepareRegisterSync(root: string, worktreeBase: string): Promise<SyncFixture> {
  const remote = join(worktreeBase, "remote.git");
  const markers = {
    failureMarker: join(worktreeBase, "fail-reporter"),
    duringRunMarker: join(worktreeBase, "merge-register-during-run"),
    otherItemMarker: join(worktreeBase, "other-item-during-run"),
  };
  writeFileSync(
    join(root, TICKET),
    readFileSync(join(root, TICKET), "utf8").replace(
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
          run: { ...CONFIG.projects.test.run, worktree_base: worktreeBase },
        },
      },
    }),
  );
  writeFileSync(join(root, SHARED), SHARED_BASE, "utf8");
  writeFileSync(join(root, "fake-agent.mjs"), fakeAgent(markers), "utf8");
  await runConfig(["init"]);
  const ignored = git(root, "ls-files", "-ci", "--exclude-standard").split("\n").filter(Boolean);
  if (ignored.length) git(root, "rm", "-r", "--cached", "--quiet", ...ignored);
  git(root, "add", "-A");
  git(root, "commit", "-m", "test: dedicated runner register branch");
  git(root, "init", "--bare", remote);
  git(root, "remote", "add", "origin", remote);
  git(root, "branch", BRANCH);
  git(root, "branch", EVENTS_BRANCH);
  git(root, "push", "origin", BRANCH, EVENTS_BRANCH);
  return {
    root,
    remote,
    ...markers,
    args: [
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
    ],
  };
}

type StopStage = "reporter" | "integrate";
type OtherItemTiming = "during the run" | "after the wait";

// 1 回目の run を止めて waiting にする。integrate は統合先の merge commit を hook で拒む。
async function runUntilWaiting(
  fixture: SyncFixture,
  stage: StopStage,
  timing: OtherItemTiming,
): Promise<void> {
  writeFileSync(fixture.duringRunMarker, "merge\n");
  if (timing === "during the run") writeFileSync(fixture.otherItemMarker, "commit\n");
  if (stage === "reporter") writeFileSync(fixture.failureMarker, "fail\n");
  const allowMerge = stage === "integrate" ? rejectMergeCommit(fixture.root) : () => undefined;
  await runExec(fixture.args);
  allowMerge();
  rmSync(fixture.failureMarker, { force: true });
  expect(process.exitCode).toBe(1);
  expect(existsSync(fixture.duringRunMarker)).toBe(false);
  expect(git(fixture.remote, "show", `${BRANCH}:${TICKET}`)).toContain("item_status: waiting");
  process.exitCode = undefined;

  // waiting の間に、オーケストレーターが登録簿（waiting の記帳）を取り込み、別の項目が入る。
  git(fixture.root, "merge", "--no-ff", "-m", `chore(register): merge ${BRANCH}`, BRANCH);
  if (timing === "after the wait") {
    writeFileSync(join(fixture.root, SHARED), SHARED_OTHER, "utf8");
    git(fixture.root, "add", "--", SHARED);
    git(fixture.root, "commit", "-m", "exec(register PJR-ZZ99): other item");
  }
}

function captureOutput(): string[] {
  const output: string[] = [];
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    output.push(String(chunk));
    return true;
  });
  vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
    output.push(String(chunk));
    return true;
  });
  return output;
}

function expectIntegrated(fixture: SyncFixture, output: string[]): void {
  expect(process.exitCode ?? 0, output.join("")).toBe(0);
  const published = git(fixture.remote, "show", `${BRANCH}:${TICKET}`);
  expect(published).toContain("item_status: review");
  expect(published.split(RESPONSE)).toHaveLength(2);
  // executor の変更と、別の項目の変更が両方残る。
  expect(readFileSync(join(fixture.root, SHARED), "utf8")).toBe(SHARED_MERGED);
  expect(git(fixture.root, "status", "--porcelain", "--", "docs")).toBe("");
  expect(execWorktreePath(fixture.root)).toBeNull();
}

describe("exec run --register --resume with sync (PJR-XQHG)", () => {
  it.each([
    ["executor", "reporter", "during the run"],
    ["executor", "reporter", "after the wait"],
    ["reporter", "reporter", "during the run"],
    ["integration", "integrate", "during the run"],
    ["integration", "integrate", "after the wait"],
    ["executor", "integrate", "during the run"],
    ["executor", "integrate", "after the wait"],
  ] as const)(
    "resumes from the %s after a %s stop with another item on the same file landing %s",
    { timeout: 180_000 },
    async (resumeFrom, stage, timing) => {
      await withRepo(async ({ root, worktreeBase }) => {
        const fixture = await prepareRegisterSync(root, worktreeBase);
        const output = captureOutput();
        await runUntilWaiting(fixture, stage, timing);

        output.length = 0;
        await runExec([
          ...fixture.args,
          "--resume",
          ...(resumeFrom === "executor" ? ["--resume-from", "executor"] : []),
        ]);

        expectIntegrated(fixture, output);
        // PJR-TJ56: 個票の本文は専用ブランチだけに入り、畳んだ exec の commit には入らない。
        if (resumeFrom === "executor" && stage === "integrate") {
          const folded = git(root, "log", "-1", "--format=%H", "--grep=Folded-Exec-Commits");
          expect(folded).not.toBe("");
          expect(git(root, "show", "--format=", "--name-only", folded)).not.toContain(TICKET);
        }
      });
    },
  );

  // 2 回目の観測（PJR-ZPT3）: waiting の間にオーケストレーターが worktree の個票の記録を登録簿の
  // 専用ブランチへ移し、worktree の個票を HEAD へ戻した。develop はまだそのブランチを取り込んで
  // いない。再開の前の同期が登録簿の取り込みより先だと、exec branch の個票は移した記録を含まず、
  // executor が同じ節を書き直すと、統合の段の個票の公開が古い基準で 3 方向に合わせて止まっていた。
  it(
    "resumes from the executor after the ticket record was moved to the register branch",
    { timeout: 180_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        const fixture = await prepareRegisterSync(root, worktreeBase);
        const output = captureOutput();
        await runUntilWaiting(fixture, "reporter", "during the run");
        const worktree = execWorktreePath(root) ?? "";
        const moved = join(worktreeBase, "move-ticket-record");
        git(root, "fetch", "origin", BRANCH);
        git(root, "worktree", "add", "--detach", moved, "FETCH_HEAD");
        const registerTicket = readFileSync(join(moved, TICKET), "utf8");
        expect(registerTicket).toContain("## 4. 対応結果\n\n-\n");
        writeFileSync(
          join(moved, TICKET),
          registerTicket.replace("## 4. 対応結果\n\n-\n", `## 4. 対応結果\n\n- ${EARLIER}\n`),
          "utf8",
        );
        git(
          moved,
          "commit",
          "--no-verify",
          "-m",
          "docs(register PJR-AB12): move record",
          "--",
          TICKET,
        );
        git(moved, "push", "origin", `HEAD:refs/heads/${BRANCH}`);
        git(root, "worktree", "remove", "--force", moved);
        git(worktree, "checkout", "HEAD", "--", TICKET);

        output.length = 0;
        await runExec([...fixture.args, "--resume", "--resume-from", "executor"]);

        expectIntegrated(fixture, output);
        const published = git(fixture.remote, "show", `${BRANCH}:${TICKET}`);
        expect(published).toContain(`- ${RESPONSE}\n- ${EARLIER}\n`);
      });
    },
  );

  // PJR-SQKP（PJR-N12P の F3）: 対応結果を退避した直後に runner が落ちた run を executor から再開する。
  // 退避を個票へ戻さないと、executor が同じ節を書いた時点で前の対応結果と衝突するか、失われる。
  it(
    "resumes from the executor without losing a response set aside before a crash",
    { timeout: 180_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        const fixture = await prepareRegisterSync(root, worktreeBase);
        const output = captureOutput();
        await runUntilWaiting(fixture, "reporter", "during the run");
        const worktree = execWorktreePath(root) ?? "";
        const ticket = join(worktree, TICKET);
        writeFileSync(ticket, readFileSync(ticket, "utf8").replace(RESPONSE, EARLIER), "utf8");
        expect(stageRegisterTicketResponse("test", worktree, ticket)).toBeDefined();
        expect(readFileSync(ticket, "utf8")).not.toContain(EARLIER);

        output.length = 0;
        await runExec([...fixture.args, "--resume", "--resume-from", "executor"]);

        expectIntegrated(fixture, output);
        const published = git(fixture.remote, "show", `${BRANCH}:${TICKET}`);
        expect(published).toContain(`- ${RESPONSE}\n- ${EARLIER}\n`);
      });
    },
  );

  it(
    "stops with the conflicting file and keeps the executor change when the other item overlaps it",
    { timeout: 180_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        const fixture = await prepareRegisterSync(root, worktreeBase);
        const output = captureOutput();
        await runUntilWaiting(fixture, "reporter", "during the run");
        writeFileSync(join(root, SHARED), SHARED_OTHER.replace("first line", "other line"), "utf8");
        git(root, "add", "--", SHARED);
        git(root, "commit", "-m", "exec(register PJR-ZZ98): overlapping item");
        const worktree = execWorktreePath(root) ?? "";
        const before = git(worktree, "status", "--porcelain");

        output.length = 0;
        await runExec([...fixture.args, "--resume"]);

        expect(process.exitCode).toBe(1);
        const text = output.join("");
        expect(text).toContain("cannot sync the worktree with the integration target");
        expect(text).toContain(`conflicting files: ${SHARED}`);
        // executor の変更・個票・実行の記録は、同期の前の状態のまま worktree に残る。
        expect(readFileSync(join(worktree, SHARED), "utf8")).toBe(
          SHARED_BASE.replace("first line", "executor line"),
        );
        expect(readFileSync(join(worktree, TICKET), "utf8")).toContain(RESPONSE);
        expect(git(worktree, "status", "--porcelain")).toBe(before);
      });
    },
  );
});
