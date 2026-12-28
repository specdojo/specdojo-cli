import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { buildRegisterEvent, serializeRegisterEvents } from "../../../src/register/events.js";
import {
  runExec,
  runConfig,
  runRegister,
  git,
  REGISTER_REL,
  CONFIG,
  buildTicket,
  FAKE_PIPELINE_AGENT_SCRIPT,
  withRepo,
  useRegisterPipelineE2eHooks,
} from "./register-pipeline-e2e-fixture.js";

// PJR-KCDX: sync を有効にした project で、登録簿の項目 3 件を並べて流し、close するまでの commit を
// 種類ごとに数える。統合のたびの取り込みは run の終わりの 1 回になり、対応結果は review への遷移と
// 同じ commit に入る。記帳の読み取り（履歴・範囲の検査・記録の検証）は今までどおり働く。

useRegisterPipelineE2eHooks();

const IDS = ["PJR-AB12", "PJR-CD34", "PJR-EF56"] as const;
const BRANCH = "project/test/sync/register";
const EVENTS_BRANCH = "project/test/sync/exec-events";
const TITLE = "pipeline test item";

function ticketPath(id: string): string {
  return `${REGISTER_REL}/${id.toLowerCase()}-pipeline-test.md`;
}

function count(subjects: readonly string[], matches: (subject: string) => boolean): number {
  return subjects.filter(matches).length;
}

describe("exec run --register with sync: commits of a parallel run (PJR-KCDX)", () => {
  it(
    "takes the sync branch in once for three integrated items and publishes no separate response",
    { timeout: 240_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);
        const remote = join(worktreeBase, "remote.git");
        mkdirSync(join(root, REGISTER_REL, "events"), { recursive: true });
        for (const id of IDS) {
          // register の --commit は、記帳の前に id とファイル名の一致と、イベントのファイルを検査する。
          const content = buildTicket(id).replace(
            `id: test:${id.toLowerCase()}-topic`,
            `id: test:${id.toLowerCase()}-pipeline-test`,
          );
          writeFileSync(join(root, ticketPath(id)), content, "utf8");
          const added = buildRegisterEvent({
            afterContent: content,
            filename: `${id.toLowerCase()}-pipeline-test.md`,
            timeZone: "UTC",
            action: "add",
            actor: "SpecDojo",
            reason: "commit count fixture",
          });
          writeFileSync(
            join(root, REGISTER_REL, "events", `${id.toLowerCase()}.yaml`),
            serializeRegisterEvents([added!]),
          );
        }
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
        // executor は、自分の項目の個票に対応結果を書き、作業内容の行を done にする。
        writeFileSync(
          join(root, "fake-agent.mjs"),
          FAKE_PIPELINE_AGENT_SCRIPT.replace(
            'if (role === "executor") {',
            `if (role === "executor") {
            const item = /# Edit Plan: (PJR-[0-9A-Z]{4})/u.exec(prompt)?.[1];
            if (!item) throw new Error("register item is missing from the plan");
            const path = ${JSON.stringify(REGISTER_REL)} + "/" + item.toLowerCase() + "-pipeline-test.md";
            writeFileSync(
              path,
              readFileSync(path, "utf8").replace("| ARC | open | - |", "| ARC | done | 済み |") +
                "\\nResponse of " + item + "\\n",
            );`,
          ),
        );
        await runConfig(["init"]);
        const ignored = git(root, "ls-files", "-ci", "--exclude-standard")
          .split("\n")
          .filter(Boolean);
        if (ignored.length) git(root, "rm", "-r", "--cached", "--quiet", ...ignored);
        git(root, "add", "-A");
        git(root, "commit", "-m", "test: three register items with sync");
        const base = git(root, "rev-parse", "HEAD");
        const develop = git(root, "branch", "--show-current");
        git(root, "init", "--bare", remote);
        git(root, "remote", "add", "origin", remote);
        git(root, "branch", BRANCH);
        git(root, "branch", EVENTS_BRANCH);
        git(root, "push", "origin", BRANCH, EVENTS_BRANCH);

        await runExec([
          "run",
          "--project",
          "test",
          "--register",
          ...IDS,
          "--executor-by",
          "exec-1",
          "--reporter-by",
          "report-1",
          "--worktree",
          "--worktree-base",
          worktreeBase,
          "--parallel",
          "3",
        ]);
        expect(process.exitCode ?? 0).toBe(0);

        // run の後: 統合の commit が項目ごとに 1 件、取り込みの merge commit は run で 1 件。
        const afterRun = git(root, "log", "--first-parent", "--format=%s", `${base}..HEAD`)
          .split("\n")
          .reverse();
        const intake = `chore(register): merge ${BRANCH} into ${develop} (${IDS.join(", ")})`;
        expect(count(afterRun, (subject) => subject.startsWith("exec(register PJR-"))).toBe(3);
        expect(afterRun.filter((subject) => subject.startsWith("chore(register): merge "))).toEqual(
          [intake],
        );
        // 取り込みは最後の統合の後にあり、統合先の個票は公開済みの review と対応結果を持つ。
        expect(afterRun.at(-1)).toBe(intake);
        for (const id of IDS) {
          const ticket = readFileSync(join(root, ticketPath(id)), "utf8");
          expect(ticket).toContain("item_status: review");
          expect(ticket).toContain(`Response of ${id}`);
        }

        // 専用ブランチ: 着手と、対応結果を載せた確認待ちが項目ごとに 1 件ずつ。
        const syncAfterRun = git(remote, "log", "--format=%s", `${base}..${BRANCH}`).split("\n");
        expect(syncAfterRun.sort()).toEqual(
          IDS.flatMap((id) => [
            `docs(register ${id}): 実行して確認待ち: ${TITLE}`,
            `docs(register ${id}): 着手: ${TITLE}`,
          ]).sort(),
        );
        expect(syncAfterRun.join("\n")).not.toContain("publish response");

        // close と、その後の取り込み（次の run の開始時か `register branch-merge`）。
        for (const id of IDS) {
          await runRegister([
            "close",
            "--project",
            "test",
            "--id",
            id,
            "--conclusion",
            "確かめた",
            "--commit",
          ]);
          expect(process.exitCode ?? 0).toBe(0);
        }
        await runRegister(["branch-merge", "--project", "test"]);
        expect(process.exitCode ?? 0).toBe(0);

        const develops = git(root, "log", "--first-parent", "--format=%s", `${base}..HEAD`).split(
          "\n",
        );
        expect(count(develops, (subject) => subject.startsWith("exec(register PJR-"))).toBe(3);
        expect(count(develops, (subject) => subject.startsWith("chore(register): merge "))).toBe(2);
        expect(develops).toHaveLength(5);
        const sync = git(remote, "log", "--format=%s", `${base}..${BRANCH}`).split("\n");
        expect(count(sync, (subject) => subject.includes("): 着手: "))).toBe(3);
        expect(count(sync, (subject) => subject.includes("): 実行して確認待ち: "))).toBe(3);
        expect(count(sync, (subject) => subject.includes("): 完了: "))).toBe(3);
        expect(sync).toHaveLength(9);

        // 専用ブランチは統合先の祖先で、範囲の検査・記録の検証・履歴が今までどおり働く。
        const remoteHead = git(remote, "rev-parse", BRANCH);
        expect(() => git(root, "merge-base", "--is-ancestor", remoteHead, "HEAD")).not.toThrow();
        await runRegister(["branch-guard", "--project", "test", "--range", `${base}..HEAD`]);
        expect(process.exitCode ?? 0).toBe(0);
        await runExec(["validate", "--project", "test", "--records-only"]);
        expect(process.exitCode ?? 0).toBe(0);
        for (const id of IDS) {
          expect(readFileSync(join(root, ticketPath(id)), "utf8")).toContain("item_status: done");
          const history: string[] = [];
          const capture = vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
            history.push(String(chunk));
            return true;
          });
          await runRegister(["history", "--project", "test", "--id", id, "--status-only"]);
          capture.mockRestore();
          expect(process.exitCode ?? 0).toBe(0);
          for (const status of ["in-progress", "review", "done"]) {
            expect(history.join("")).toContain(status);
          }
        }
      });
    },
  );
});
