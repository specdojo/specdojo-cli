import { existsSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  EXECUTION_REL,
  REAL_REPO_ROOT,
  REGISTER_REL,
  execWorktreePath,
  git,
  rejectMergeCommit,
  runExec,
  useRegisterPipelineE2eHooks,
  withRepo,
} from "./register-pipeline-e2e-fixture.js";

useRegisterPipelineE2eHooks();

// Exercise the CI command and the actual protect-main record-check entry with its default
// validator. The temporary source link lets that entry launch the CLI from the fixture root.
async function checkRecords(root: string, expected: number, output: string[]): Promise<void> {
  let outputStart = output.length;
  await runExec(["validate", "--project", "test", "--records-only"]);
  expect(process.exitCode ?? 0, output.slice(outputStart).join("")).toBe(expected);
  if (expected !== 0)
    expect(output.slice(outputStart).join("")).toContain("evidence.json: [missing]");
  const head = git(root, "rev-parse", "HEAD");
  outputStart = output.length;
  await runExec(["validate", "--project", "test", "--records-only", "--commit", head]);
  expect(process.exitCode ?? 0, output.slice(outputStart).join("")).toBe(expected);
  if (expected !== 0)
    expect(output.slice(outputStart).join("")).toContain("evidence.json: [missing]");
  const moduleUrl = pathToFileURL(join(REAL_REPO_ROOT, "tools/check-run-record-layout-push.mjs"));
  const { runCheckRunRecordLayoutPush } = (await import(moduleUrl.href)) as {
    runCheckRunRecordLayoutPush: (options: {
      root: string;
      argv: string[];
      input: Readable;
      report: (message: string) => void;
    }) => Promise<number>;
  };
  symlinkSync(join(REAL_REPO_ROOT, "src"), join(root, "src"));
  try {
    const reports: string[] = [];
    const exitCode = await runCheckRunRecordLayoutPush({
      root,
      argv: ["--project", "test"],
      input: Readable.from(`refs/heads/develop ${head} refs/heads/develop ${"0".repeat(40)}\n`),
      report: (message) => reports.push(message),
    });
    expect(exitCode, reports.join("")).toBe(expected);
  } finally {
    rmSync(join(root, "src"));
  }
}

describe("register waiting run records", () => {
  it.each(["parent validation", "integration"] as const)(
    "passes CI and push checks while waiting after %s failure and after resume",
    { timeout: 120_000 },
    async (failure) => {
      await withRepo(async ({ root, worktreeBase }) => {
        // Match config init: a waiting run retains its change-scope reservation under
        // exec/.locks. Without this rule the working-tree check rejects that local state
        // even when every committed run record is present.
        writeFileSync(join(root, ".gitignore"), `/${EXECUTION_REL}/exec/.locks/\n`);
        git(root, "add", ".gitignore");
        git(root, "commit", "-m", "ignore local runtime locks as config init does");
        const output: string[] = [];
        vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
          output.push(String(chunk));
          return true;
        });
        vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
          output.push(String(chunk));
          return true;
        });
        const marker = join(root, ".git", "reject-parent-validation");
        const allowMerge = failure === "integration" ? rejectMergeCommit(root) : () => undefined;
        if (failure === "parent validation") {
          writeFileSync(marker, "fail\n");
          writeFileSync(
            join(root, "package.json"),
            JSON.stringify({
              scripts: {
                "test:integration": `node -e 'process.exit(require("node:fs").existsSync(${JSON.stringify(marker)}) ? 1 : 0)'`,
              },
            }),
          );
          git(root, "add", "package.json");
          git(root, "commit", "-m", "configure controllable parent validation");
        }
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
        try {
          await runExec([...args, "--executor-by", "exec-1", "--reporter-by", "report-1"]);
          expect(process.exitCode, output.join("")).toBe(1);
          const ticket = join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md");
          expect(readFileSync(ticket, "utf8")).toContain("item_status: waiting");
          const worktree = execWorktreePath(root)!;
          expect(worktree).toBeTruthy();
          const itemRef = join(EXECUTION_REL, "runs/register/PJR-AB12");
          const [runId] = readdirSync(join(root, itemRef));
          const runRef = join(itemRef, runId);
          for (const name of ["plan.md", "result.md", "pipeline-state.json", "evidence.json"]) {
            expect(git(root, "show", `HEAD:${runRef}/${name}`)).toBe(
              readFileSync(join(worktree, runRef, name), "utf8").trim(),
            );
          }
          const waitingState = JSON.parse(
            readFileSync(join(root, runRef, "pipeline-state.json"), "utf8"),
          );
          if (failure === "parent validation") {
            expect(waitingState.stages.executor.status).toBe("succeeded");
            expect(waitingState.stages.reporter.status).toBe("failed");
            const evidence = JSON.parse(readFileSync(join(root, runRef, "evidence.json"), "utf8"));
            expect(evidence.validations).toContainEqual(
              expect.objectContaining({
                command: "npm run test:integration",
                source: "runner",
                status: "failed",
              }),
            );
          } else {
            expect(waitingState.stages.integrate.status).toBe("failed");
          }
          await checkRecords(root, 0, output);

          // Another change can be pushed while this item remains waiting.
          writeFileSync(join(root, "docs/another-change.md"), "# Another change\n");
          git(root, "add", "docs/another-change.md");
          git(root, "commit", "-m", "unrelated change while a run is waiting");
          await checkRecords(root, 0, output);

          rmSync(marker, { force: true });
          allowMerge();
          await runExec([...args, "--resume"]);
          expect(process.exitCode ?? 0, output.join("")).toBe(0);
          expect(execWorktreePath(root)).toBeNull();
          expect(readFileSync(ticket, "utf8")).toContain("item_status: review");
          expect(readFileSync(join(root, runRef, "result.md"), "utf8")).toContain(
            "status: complete",
          );
          expect(existsSync(join(root, "docs/another-change.md"))).toBe(true);
          const finalEvidence = JSON.parse(
            readFileSync(join(root, runRef, "evidence.json"), "utf8"),
          );
          expect(finalEvidence.validations).toContainEqual(
            expect.objectContaining({
              command: "npm run test:integration",
              source: "runner",
              status: "passed",
            }),
          );
          await checkRecords(root, 0, output);

          // Completed runs still require evidence, in both the working tree and pushed tree.
          git(root, "rm", join(runRef, "evidence.json"));
          git(root, "commit", "-m", "simulate missing evidence after integration");
          await checkRecords(root, 1, output);
        } finally {
          allowMerge();
          rmSync(marker, { force: true });
        }
      });
    },
  );
});
