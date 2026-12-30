import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  readExecutorEvidence,
  recordParentValidationFailureOutput,
  writeExecutorEvidence,
  type EvidenceValidation,
  type ExecEvidence,
} from "../../../src/exec/evidence.js";
import {
  MAX_SUPERSEDED_FAILURES,
  ParentValidationGate,
  replaceParentValidationResults,
  runParentValidationBatch,
  type ParentValidationProcessResult,
} from "../../../src/exec/parent-validation.js";
import { evidenceForReporter } from "../../../src/exec/reporter.js";
import { failedOutputTail, MAX_OUTPUT_TAIL_BYTES } from "../../../src/exec/validation-evidence.js";
import { withValidationMetrics } from "../../../src/exec/validation-metrics.js";
import { buildValidator } from "../../helpers/schema.js";

const validate = buildValidator("docs/specdojo/schemas/v1/exec-evidence.schema.yaml");
const directories: string[] = [];

afterEach(() => {
  for (const path of directories.splice(0)) rmSync(path, { recursive: true, force: true });
});

function directory(): string {
  const path = mkdtempSync(join(tmpdir(), "specdojo-validation-evidence-"));
  directories.push(path);
  return path;
}

function evidence(validations: EvidenceValidation[]): ExecEvidence {
  return {
    schema_version: 1,
    task_id: "PJR-AB12",
    run_id: "run-1",
    stage: {
      role: "executor",
      actor: "executor",
      status: "succeeded",
      started_at: "2026-12-30T00:00:00.000Z",
      completed_at: "2026-12-30T00:01:00.000Z",
      exit_code: 0,
      attempts: 1,
    },
    changes: [],
    diff_summary: { files_changed: 0, summary: "" },
    validations,
    final_message: "done",
    log_refs: [],
  };
}

async function runOne(result: ParentValidationProcessResult): Promise<EvidenceValidation> {
  const batch = await runParentValidationBatch(["test-unit"], ".", async () => result);
  return batch.validations[0];
}

describe("timing of parent validations in evidence", () => {
  it("records the start, the run time and the wait of the batch for its slot", async () => {
    const gate = new ParentValidationGate(1, () => undefined);
    const metrics = join(directory(), "metrics.jsonl");
    const run = (label: string) =>
      withValidationMetrics(label, metrics, () =>
        gate.run(label, ["typecheck", "test-unit"], () =>
          runParentValidationBatch(["typecheck", "test-unit"], ".", async () => {
            await new Promise((resolve) => setTimeout(resolve, 30));
            return { exitCode: 0, stdout: "ok", stderr: "" };
          }),
        ),
      );

    const [, waited] = await Promise.all([run("first"), run("second")]);

    for (const validation of waited.validations) {
      expect(Date.parse(validation.started_at ?? "")).not.toBeNaN();
      expect(validation.duration_ms).toBeGreaterThanOrEqual(20);
      expect(validation.gate_wait_ms).toBeGreaterThanOrEqual(40);
    }
    const [first, second] = waited.validations;
    expect(first.gate_wait_ms).toBe(second.gate_wait_ms);
    expect(validate(evidence(waited.validations)), JSON.stringify(validate.errors)).toBe(true);
  });

  it("records no timing or output for a validation that did not run", async () => {
    const batch = await runParentValidationBatch(
      [{ id: "typecheck", paths: ["src/**"] }],
      ".",
      async () => ({ exitCode: 0, stdout: "", stderr: "" }),
      { changedPaths: ["docs/a.md"] },
    );

    expect(batch.validations[0].status).toBe("not_applicable");
    for (const key of ["started_at", "duration_ms", "gate_wait_ms", "output_tail"])
      expect(batch.validations[0]).not.toHaveProperty(key);
  });
});

describe("output tail of failed parent validations", () => {
  it("keeps the end of each stream, and nothing for a passed validation", async () => {
    const failed = await runOne({
      exitCode: 1,
      stdout: `${"passed line\n".repeat(2_000)}1 test failed`,
      stderr: "AssertionError: expected 1 to be 2",
    });
    const passed = await runOne({ exitCode: 0, stdout: "all passed", stderr: "warning" });

    expect(failed.output_tail?.stdout).toMatch(/^…[\s\S]*1 test failed$/u);
    expect(failed.output_tail?.stderr).toBe("AssertionError: expected 1 to be 2");
    expect(passed).not.toHaveProperty("output_tail");
    expect(validate(evidence([failed, passed])), JSON.stringify(validate.errors)).toBe(true);
  });

  it("keeps the output written before a timeout", async () => {
    const validation = await runOne({
      exitCode: null,
      stdout: "RUN tests/hang.test.ts",
      stderr: "",
      timedOut: true,
      durationMs: 600_000,
    });

    expect(validation.status).toBe("failed");
    expect(validation.output_tail).toEqual({ stdout: "RUN tests/hang.test.ts" });
  });

  it("bounds multibyte output by bytes without breaking a character", () => {
    const tail = failedOutputTail({ stdout: "失敗".repeat(5_000), stderr: "" }).output_tail?.stdout;

    expect(Buffer.byteLength(tail ?? "", "utf8")).toBeLessThanOrEqual(MAX_OUTPUT_TAIL_BYTES);
    expect(tail).not.toContain("\ufffd");
  });

  it("omits the field when the failed validation wrote nothing", () => {
    expect(failedOutputTail({ stdout: "\n", stderr: "" })).toEqual({});
  });
});

describe("secrets in the output tail", () => {
  const secret = "raw-secret-value-0123456789";
  // The value straddles the cut: only its second half would remain if the cut came first.
  const straddling = (value: string) => {
    const half = Math.floor(value.length / 2);
    return `${value}${"x".repeat(MAX_OUTPUT_TAIL_BYTES - half - 1)}`;
  };
  const keyBody = "MIIEvQIBADANBgkqhkiG9w0BAQEFAASC\n".repeat(60);
  // Assembled here so that this file does not hold the shape of a key.
  const pem = (edge: string) => `-----${edge} PRIVATE KEY-----`;

  it.each([
    ["a named value", `api_key=${secret}`, secret],
    ["a value cut in half", straddling(`api_key="${secret}"`), secret.slice(-8)],
    ["a colored token", `\u001b[32msk-ant-${secret}\u001b[39m`, secret],
    ["a whole private key", `${pem("BEGIN")}\n${keyBody}${pem("END")}`, "MIIEvQIBADAN"],
    ["a key cut off by a timeout", `${pem("BEGIN")}\n${keyBody}`, "MIIEvQIBADAN"],
  ])("removes %s from both streams and from the saved file", async (_name, output, leaked) => {
    const root = directory();
    const path = join(root, "evidence.json");
    const batch = await runParentValidationBatch(["test-unit"], ".", async () => ({
      exitCode: null,
      stdout: output,
      stderr: output,
      timedOut: true,
    }));
    const tail = batch.validations[0].output_tail;

    expect(tail?.stdout).toBeTruthy();
    expect(tail?.stderr).toBeTruthy();
    expect(JSON.stringify(tail)).not.toContain(leaked);
    writeExecutorEvidence(path, evidence(batch.validations.map((v) => ({ ...v, summary: "" }))));
    expect(readFileSync(path, "utf8")).not.toContain(leaked);
  });
});

describe("evidence fields across resume and stages", () => {
  it("keeps the fields after saving, reading back and handing over to the reporter", async () => {
    const root = directory();
    const path = join(root, "evidence.json");
    const batch = await runParentValidationBatch(["test-unit"], ".", async () => ({
      exitCode: 1,
      stdout: "",
      stderr: "boom",
    }));
    recordParentValidationFailureOutput({
      worktreePath: root,
      evidencePath: path,
      evidence: replaceParentValidationResults(evidence([]), batch.validations),
      failureOutputs: batch.failureOutputs,
    });

    const saved = readExecutorEvidence(path);
    const handed = evidenceForReporter(saved, {
      repoRoot: root,
      worktreePath: root,
      executionPath: join(root, "execution"),
    });

    expect(saved.validations).toEqual(batch.validations);
    expect(saved).not.toHaveProperty("superseded_failures");
    expect(handed.validations).toEqual(batch.validations);
  });

  it("keeps a replaced failure as history, outside the view of the reporter", async () => {
    const failed = await runOne({ exitCode: 1, stdout: "", stderr: "first failure" });
    const passed = await runOne({ exitCode: 0, stdout: "ok", stderr: "" });

    const once = replaceParentValidationResults(evidence([failed]), [passed]);
    const twice = replaceParentValidationResults(once, [passed]);

    expect(twice.validations).toEqual([passed]);
    expect(twice.superseded_failures).toEqual([failed]);
    expect(validate(twice), JSON.stringify(validate.errors)).toBe(true);
    const handed = evidenceForReporter(twice, {
      repoRoot: "/repo",
      worktreePath: "/repo",
      executionPath: "/repo/execution",
    });
    expect(handed).not.toHaveProperty("superseded_failures");
    expect(twice).toHaveProperty("superseded_failures");
  });

  it("drops the oldest replaced failures over the limit", async () => {
    const failure = await runOne({ exitCode: 1, stdout: "", stderr: "boom" });
    let current = evidence([]);
    for (let index = 0; index <= MAX_SUPERSEDED_FAILURES + 1; index++)
      current = replaceParentValidationResults(current, [{ ...failure, summary: `run ${index}` }]);

    expect(current.superseded_failures).toHaveLength(MAX_SUPERSEDED_FAILURES);
    expect(current.superseded_failures?.[0].summary).toBe("run 1");
    expect(validate(current), JSON.stringify(validate.errors)).toBe(true);
  });
});

describe("evidence schema for the added fields", () => {
  const base: EvidenceValidation = {
    id: "test-unit",
    source: "runner",
    command: "npm run test:unit",
    status: "failed",
    summary: "exit 1",
  };

  it("accepts evidence written before the fields existed", () => {
    expect(validate(evidence([base])), JSON.stringify(validate.errors)).toBe(true);
  });

  it.each([
    { duration_ms: -1 },
    { gate_wait_ms: "1s" },
    { started_at: "yesterday" },
    { output_tail: {} },
    { output_tail: { stdout: "x".repeat(MAX_OUTPUT_TAIL_BYTES + 1) } },
    { output_tail: { stdin: "x" } },
  ])("rejects %j", (fields) => {
    expect(validate(evidence([{ ...base, ...(fields as object) }]))).toBe(false);
  });
});
