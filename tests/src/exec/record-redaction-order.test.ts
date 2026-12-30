import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildExecutorEvidence,
  recordParentValidationFailureOutput,
  recordReporterFailureOutput,
  recordReporterStderrOutput,
  type BuildExecutorEvidenceInput,
} from "../../../src/exec/evidence.js";
import { runParentValidationBatch } from "../../../src/exec/parent-validation.js";
import { redactProtectedDiff } from "../../../src/exec/protected-diff-redaction.js";
import { appendGitFailureLog } from "../../../src/shared/git.js";
import { appendRecordLog, redactRecordValue } from "../../../src/shared/record-paths.js";

// 合成した値だけを使う。
const ESC = String.fromCharCode(0x1b);
const SECRET = "ghp_" + "A".repeat(36);
const KEY_BODY = "Q".repeat(64);
const COLORED = `next ${ESC}[1;32m${SECRET.slice(0, 20)}${ESC}[0m${SECRET.slice(20)} end`;
const VISIBLE = "next [REDACTED] end";
const CUT_KEY = `-----BEGIN PRIVATE KEY-----\n${KEY_BODY}\n${KEY_BODY.slice(0, 30)}`;

const roots: string[] = [];
function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "specdojo-redaction-order-"));
  roots.push(root);
  return root;
}
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function build(overrides: Partial<BuildExecutorEvidenceInput>) {
  return buildExecutorEvidence({
    taskId: "T-TEST-doc-010",
    runId: "run-1",
    actor: "executor",
    status: "succeeded",
    startedAt: "2026-08-10T07:03:34Z",
    completedAt: "2026-08-10T07:04:34Z",
    exitCode: 0,
    attempts: 1,
    stdout: "",
    stderr: "",
    changes: [],
    diffStat: "",
    logRefPath: "execution/runs/schedule/T-TEST-doc-010/run-1/executor.log",
    ...overrides,
  });
}

function expectClean(text: string): void {
  expect(text).toContain(VISIBLE);
  expect(text).not.toContain("AAAA");
  expect(text).not.toContain(ESC);
}

describe("records of values with terminal control sequences", () => {
  it("redacts the report, the diff summary and the executor log", () => {
    const report = {
      final_message: COLORED,
      handoff: [COLORED],
      validations: [{ command: "npm test", status: "failed", summary: COLORED }],
    };
    const { evidence, logExcerpt } = build({
      stdout: `${COLORED}\n<specdojo_executor_evidence>${JSON.stringify(report)}</specdojo_executor_evidence>`,
      stderr: COLORED,
      diffStat: COLORED,
    });

    expect(evidence.final_message).toBe(VISIBLE);
    expect(evidence.handoff).toEqual([VISIBLE]);
    expect(evidence.validations[0]?.summary).toBe(VISIBLE);
    expect(evidence.diff_summary.summary).toBe(VISIBLE);
    expectClean(logExcerpt);
  });

  it("redacts every reporter and parent-validation log and the integration log", () => {
    const root = tempRoot();
    const evidencePath = join(root, "execution", "runs", "evidence.json");
    const { evidence } = build({});
    const target = { worktreePath: root, evidencePath, evidence };
    const invocationOutputs = [{ stdout: COLORED, stderr: COLORED }];
    const refs = [
      ...recordParentValidationFailureOutput({
        ...target,
        failureOutputs: [
          { label: "test-unit", exitCode: 1, stdout: COLORED, stderr: COLORED, error: COLORED },
        ],
      }).log_refs.slice(1),
      ...recordReporterFailureOutput({ ...target, invocationOutputs }).log_refs.slice(1),
    ];
    expect(refs).toHaveLength(3);
    for (const ref of refs) expectClean(readFileSync(join(root, ref.path), "utf8"));

    const [stderrRef] = recordReporterStderrOutput({ ...target, invocationOutputs }).log_refs.slice(
      1,
    );
    expectClean(readFileSync(join(root, stderrRef!.path), "utf8"));

    const integrateLog = join(root, "nested", "integrate.log");
    appendGitFailureLog(integrateLog, ["commit failed", COLORED]);
    appendRecordLog(integrateLog, `commit-scope: ${COLORED}\n`);
    expect(readFileSync(integrateLog, "utf8")).toBe(
      `commit failed\n${VISIBLE}\ncommit-scope: ${VISIBLE}\n`,
    );
  });

  it("redacts the summary of a failed parent validation", async () => {
    const { validations } = await runParentValidationBatch(["lint-md"], tempRoot(), async () => ({
      exitCode: 1,
      stdout: COLORED,
      stderr: CUT_KEY,
    }));

    expect(validations[0]?.summary).toBe(`exit 1: ${VISIBLE}\n[REDACTED]`);
  });
});

describe("records of an incomplete private key", () => {
  it("redacts it without losing the other stream", () => {
    const { logExcerpt } = build({ stdout: `start\n${CUT_KEY}`, stderr: "network timeout" });

    expect(logExcerpt).toBe("start\n[REDACTED]\nnetwork timeout");
  });

  it("does not take a line of the key as the block reason", () => {
    const { evidence } = build({ status: "failed", exitCode: 1, stderr: `start\n${CUT_KEY}` });

    expect(evidence.block_reason).toBe("agent exited with non-zero code: [REDACTED]");
  });

  it("keeps the other fields of a structured record", () => {
    expect(redactRecordValue({ output: CUT_KEY, items: [COLORED], count: 1 })).toEqual({
      output: "[REDACTED]",
      items: [VISIBLE],
      count: 1,
    });
  });
});

describe("redactProtectedDiff with control sequences", () => {
  it("keeps a diff that hides nothing applicable and redacts one that holds a value", () => {
    const plain = `@@ -1 +1 @@\n-a\n+${ESC}[1mb\n`;

    expect(redactProtectedDiff("lefthook.yml", plain)).toEqual({ text: plain, redacted: false });
    expect(redactProtectedDiff("lefthook.yml", `+${COLORED}\n`)).toEqual({
      text: `+${VISIBLE}\n`,
      redacted: true,
    });
  });
});
