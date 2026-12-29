import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  buildExecutorEvidence,
  parseExecutorReport,
  recordReporterFailureOutput,
  recordReporterStderrOutput,
  redactSensitiveText,
  validateResumedTargetCoverage,
} from "../../../src/exec/evidence.js";

import { buildValidator } from "../../helpers/schema.js";

describe("executor evidence", () => {
  it.each([undefined, "complete", "incomplete", null, "invalid"])(
    "preserves task completion independently of the process result: %s",
    (completionStatus) => {
      const { evidence } = buildExecutorEvidence({
        taskId: "PJR-TEST",
        runId: "run-1",
        actor: "executor",
        status: "succeeded",
        startedAt: "2026-10-25T00:00:00Z",
        completedAt: "2026-10-25T00:01:00Z",
        exitCode: 0,
        attempts: 1,
        stdout: `<specdojo_executor_evidence>${JSON.stringify({
          completion_status: completionStatus,
          final_message: "未完了。残作業あり。 api_key=do-not-store",
          handoff: ["残りのテストを実装する"],
        })}</specdojo_executor_evidence>`,
        stderr: "",
        changes: [],
        diffStat: "",
        logRefPath: "executor.log",
      });
      const incomplete = completionStatus !== undefined && completionStatus !== "complete";
      expect(evidence.stage).toMatchObject({ status: "succeeded", exit_code: 0 });
      expect(evidence.completion_status).toBe(
        completionStatus === undefined ? undefined : incomplete ? "incomplete" : "complete",
      );
      if (incomplete) {
        expect(evidence.block_reason).toContain("未完了。残作業あり。");
        expect(evidence.block_reason).not.toContain("do-not-store");
      } else {
        expect(evidence.block_reason).toBeUndefined();
      }
      expect(evidence.handoff).toEqual(["残りのテストを実装する"]);
    },
  );

  it.each(["completed", " COMPLETED ", " Complete "])(
    "records %s as complete",
    (completionStatus) => {
      const { evidence } = buildExecutorEvidence({
        taskId: "PJR-TEST",
        runId: "run-1",
        actor: "executor",
        status: "succeeded",
        startedAt: "2026-10-25T00:00:00Z",
        completedAt: "2026-10-25T00:01:00Z",
        exitCode: 0,
        attempts: 1,
        stdout: `<specdojo_executor_evidence>${JSON.stringify({ completion_status: completionStatus })}</specdojo_executor_evidence>`,
        stderr: "",
        changes: [],
        diffStat: "",
        logRefPath: "executor.log",
      });
      expect(evidence.completion_status).toBe("complete");
      expect(evidence.block_reason).toBeUndefined();
    },
  );

  it.each(["done", "success", null])("explains the unrecognized status %s", (completionStatus) => {
    const { evidence } = buildExecutorEvidence({
      taskId: "PJR-TEST",
      runId: "run-1",
      actor: "executor",
      status: "succeeded",
      startedAt: "2026-10-25T00:00:00Z",
      completedAt: "2026-10-25T00:01:00Z",
      exitCode: 0,
      attempts: 1,
      stdout: `<specdojo_executor_evidence>${JSON.stringify({ completion_status: completionStatus })}</specdojo_executor_evidence>`,
      stderr: "",
      changes: [],
      diffStat: "",
      logRefPath: "executor.log",
    });
    expect(evidence.completion_status).toBe("incomplete");
    expect(evidence.block_reason).toContain(JSON.stringify(completionStatus));
    expect(evidence.block_reason).toContain("complete, completed, incomplete");
  });

  it("parses the bounded executor report and redacts credentials", () => {
    const stdout = [
      "tool chatter",
      "<specdojo_executor_evidence>",
      JSON.stringify({
        final_message: "done; api_key=super-secret-value",
        validations: [{ command: "npm test", status: "passed", summary: "42 tests passed" }],
      }),
      "</specdojo_executor_evidence>",
    ].join("\n");

    expect(parseExecutorReport(stdout)).toEqual({
      finalMessage: "done; api_key=[REDACTED]",
      handoff: [],
      validations: [
        {
          source: "executor",
          command: "npm test",
          status: "passed",
          summary: "42 tests passed",
        },
      ],
      targetCoverage: [],
    });
    expect(redactSensitiveText("Authorization: Bearer abc.def.ghi")).not.toContain("abc.def.ghi");
  });

  it("bounds and redacts handoff notes while ignoring invalid or absent handoff fields", () => {
    const report = (handoff: unknown) =>
      parseExecutorReport(
        `<specdojo_executor_evidence>${JSON.stringify({ handoff })}</specdojo_executor_evidence>`,
      );
    expect(report(["  次の確認: api_key=do-not-store  ", null, 42, {}, " "]).handoff).toEqual([
      "次の確認: api_key=[REDACTED]",
    ]);
    for (const handoff of [undefined, null, "note", {}]) {
      expect(report(handoff).handoff).toEqual([]);
    }
    const bounded = report(Array.from({ length: 101 }, () => "あ".repeat(4_001))).handoff;
    expect(bounded).toHaveLength(100);
    expect(bounded.every((note) => note.length === 4_000 && note.endsWith("…"))).toBe(true);
    expect(parseExecutorReport("legacy output").handoff).toEqual([]);
    expect(
      parseExecutorReport("<specdojo_executor_evidence>{oops}</specdojo_executor_evidence>")
        .handoff,
    ).toEqual([]);
  });

  // PJR-3KWM: プロダクトの commit の本文の欄。壊れた項目は落とし、同じリポジトリは最後の本文を使う。
  it("parses bounded product commit bodies and drops malformed entries", () => {
    const report = (commit_bodies: unknown) =>
      parseExecutorReport(
        `<specdojo_executor_evidence>${JSON.stringify({ commit_bodies })}</specdojo_executor_evidence>`,
      );
    expect(
      report([
        { repo: "app1", body: "  First reason.  " },
        { repo: "app2", body: "Uses api_key=do-not-store" },
        { repo: "app1", body: "Second reason." },
        { repo: "App1", body: "invalid name" },
        { repo: "app3", body: " " },
        { repo: "app4" },
        null,
        "app5",
      ]).commitBodies,
    ).toEqual([
      { repo: "app2", body: "Uses api_key=[REDACTED]" },
      { repo: "app1", body: "Second reason." },
    ]);
    for (const commitBodies of [undefined, null, "body", {}, []]) {
      expect(report(commitBodies).commitBodies).toBeUndefined();
    }
    const bounded = report([{ repo: "app1", body: "あ".repeat(8_001) }]).commitBodies;
    expect(bounded?.[0]?.body).toHaveLength(8_000);
  });

  // PJR-5VSS: 題名の案の欄も本文と同じ扱い。改行は検査で断るため、ここでは残す。
  it("parses bounded product commit subjects and drops malformed entries", () => {
    const report = (commit_subjects: unknown) =>
      parseExecutorReport(
        `<specdojo_executor_evidence>${JSON.stringify({ commit_subjects })}</specdojo_executor_evidence>`,
      ).commitSubjects;
    expect(
      report([
        { repo: "app1", subject: "First" },
        { repo: "app2", subject: " One\nTwo " },
        { repo: "app1", subject: "Second" },
        { repo: "app3", subject: "" },
        { repo: "app4", body: "No subject" },
        "app5",
      ]),
    ).toEqual([
      { repo: "app2", subject: "One\nTwo" },
      { repo: "app1", subject: "Second" },
    ]);
    expect(report(undefined)).toBeUndefined();
    expect(report([{ repo: "app1", subject: "x".repeat(501) }])?.[0]?.subject).toHaveLength(500);
  });

  it("accepts a requires_human validation in executor evidence", () => {
    const stdout = [
      "<specdojo_executor_evidence>",
      JSON.stringify({
        final_message: "sandbox 外の確認を申し送る",
        validations: [
          {
            command: "real-agent-cli --version",
            status: "requires_human",
            summary: "実 agent CLI をホスト側で起動する必要がある",
          },
        ],
      }),
      "</specdojo_executor_evidence>",
    ].join("\n");

    expect(parseExecutorReport(stdout).validations).toEqual([
      {
        source: "executor",
        command: "real-agent-cli --version",
        status: "requires_human",
        summary: "実 agent CLI をホスト側で起動する必要がある",
      },
    ]);
  });

  it("preserves the required reason for a not_applicable validation", () => {
    const stdout = [
      "<specdojo_executor_evidence>",
      JSON.stringify({
        final_message: "適用条件を確認した",
        validations: [
          {
            command: "npx prettier --write docs/test.md",
            status: "not_applicable",
            summary: "検査は適用外",
            reason: "prettier が package.json の依存にない",
          },
        ],
      }),
      "</specdojo_executor_evidence>",
    ].join("\n");

    expect(parseExecutorReport(stdout).validations).toEqual([
      {
        source: "executor",
        command: "npx prettier --write docs/test.md",
        status: "not_applicable",
        summary: "検査は適用外",
        reason: "prettier が package.json の依存にない",
      },
    ]);
  });

  it("validates every resumed plan target against cumulative changes or an unchanged reason", () => {
    const { evidence } = buildExecutorEvidence({
      taskId: "T-TEST-doc-010",
      runId: "run-resumed",
      actor: "executor",
      status: "succeeded",
      startedAt: "2026-08-10T07:03:34Z",
      completedAt: "2026-08-10T07:04:34Z",
      exitCode: 0,
      attempts: 1,
      stdout: [
        "<specdojo_executor_evidence>",
        JSON.stringify({
          final_message: "all targets checked",
          validations: [],
          target_coverage: [
            {
              target: "test:doc-a",
              status: "changed",
              path: "docs/a.md",
              reason: "",
            },
            {
              target: "test:doc-b",
              status: "unchanged",
              reason: "現行内容が完了条件を満たしていた。",
            },
          ],
        }),
        "</specdojo_executor_evidence>",
      ].join("\n"),
      stderr: "",
      changes: [{ path: "docs/a.md", status: "M" }],
      diffStat: "docs/a.md | 1 +",
      logRefPath: "execution/runs/schedule/T-TEST-doc-010/run-resumed/executor.log",
    });

    expect(validateResumedTargetCoverage(["test:doc-a", "test:doc-b"], evidence)).toEqual({
      ok: true,
    });
  });

  it("rejects missing targets and changed paths absent from the cumulative diff", () => {
    const base = buildExecutorEvidence({
      taskId: "T-TEST-doc-010",
      runId: "run-resumed",
      actor: "executor",
      status: "succeeded",
      startedAt: "2026-08-10T07:03:34Z",
      completedAt: "2026-08-10T07:04:34Z",
      exitCode: 0,
      attempts: 1,
      stdout:
        "<specdojo_executor_evidence>" +
        JSON.stringify({
          final_message: "partial",
          validations: [],
          target_coverage: [
            {
              target: "test:doc-a",
              status: "changed",
              path: "docs/not-changed.md",
              reason: "",
            },
          ],
        }) +
        "</specdojo_executor_evidence>",
      stderr: "",
      changes: [{ path: "docs/a.md", status: "M" }],
      diffStat: "docs/a.md | 1 +",
      logRefPath: "execution/runs/schedule/T-TEST-doc-010/run-resumed/executor.log",
    }).evidence;

    expect(validateResumedTargetCoverage(["test:doc-a", "test:doc-b"], base)).toEqual({
      ok: false,
      reason: "resumed executor did not account for every plan target: test:doc-b",
    });
    expect(validateResumedTargetCoverage(["test:doc-a"], base)).toEqual({
      ok: false,
      reason:
        "resumed executor target path is absent from the cumulative worktree diff: test:doc-a (docs/not-changed.md)",
    });
  });

  it("qualifies an unprefixed coverage path with the product repository of the target (PJR-5T1G)", () => {
    const make = (target: string, path: string, changePath: string) =>
      buildExecutorEvidence({
        taskId: "T-TEST-doc-011",
        runId: "run-resumed",
        actor: "executor",
        status: "succeeded",
        startedAt: "2026-08-10T07:03:34Z",
        completedAt: "2026-08-10T07:04:34Z",
        exitCode: 0,
        attempts: 1,
        stdout:
          "<specdojo_executor_evidence>" +
          JSON.stringify({
            final_message: "ok",
            validations: [],
            target_coverage: [{ target, status: "changed", path, reason: "" }],
          }) +
          "</specdojo_executor_evidence>",
        stderr: "",
        changes: [{ path: changePath, status: "M" }],
        diffStat: "x | 1 +",
        logRefPath: "execution/runs/schedule/T-TEST-doc-011/run-resumed/executor.log",
      }).evidence;
    const target = "cli:docs/a.md";
    expect(
      validateResumedTargetCoverage([target], make(target, "docs/a.md", "cli:docs/a.md")),
    ).toEqual({ ok: true });
    expect(
      validateResumedTargetCoverage([target], make(target, "cli:docs/a.md", "cli:docs/a.md")),
    ).toEqual({ ok: true });
    expect(
      validateResumedTargetCoverage(["docs/a.md"], make("docs/a.md", "docs/a.md", "docs/a.md")),
    ).toEqual({ ok: true });
    expect(
      validateResumedTargetCoverage([target], make(target, "vscode:docs/a.md", "cli:docs/a.md")),
    ).toMatchObject({ ok: false });
  });

  it("builds schema-valid run-scoped evidence without raw diffs or secrets", () => {
    const stdout = [
      "api_key=do-not-store",
      "<specdojo_executor_evidence>",
      JSON.stringify({
        final_message: "artifact updated",
        handoff: ["設定の案: api_key=do-not-store"],
        validations: [
          { command: "npm test", status: "passed", summary: "ok" },
          {
            command: "real-agent-cli --version",
            status: "requires_human",
            summary: "run on the host",
          },
        ],
      }),
      "</specdojo_executor_evidence>",
    ].join("\n");

    const { evidence, logExcerpt } = buildExecutorEvidence({
      taskId: "T-TEST-doc-010",
      runId: "20260810T070334Z-aabbccdd",
      actor: "executor",
      status: "succeeded",
      startedAt: "2026-08-10T07:03:34Z",
      completedAt: "2026-08-10T07:04:34Z",
      exitCode: 0,
      attempts: 1,
      stdout,
      stderr: "",
      changes: [{ path: "artifact.md", status: "M" }],
      attemptChanges: [{ path: "artifact.md", status: "M" }],
      diffStat: " artifact.md | 2 +-",
      logRefPath:
        "docs/execution/runs/schedule/T-TEST-doc-010/20260810T070334Z-aabbccdd/executor.log",
      parentValidations: [
        {
          id: "test-integration",
          source: "runner",
          command: "npm run test:integration",
          status: "passed",
          summary: "exit 0: 66 tests passed",
        },
      ],
    });

    expect(evidence.changes).toContainEqual({ path: "artifact.md", status: "M" });
    expect(evidence.attempt_changes).toEqual([{ path: "artifact.md", status: "M" }]);
    expect(evidence.diff_summary.files_changed).toBe(1);
    expect(evidence.final_message).toBe("artifact updated");
    expect(evidence.handoff).toEqual(["設定の案: api_key=[REDACTED]"]);
    expect(evidence.validations).toEqual([
      { source: "executor", command: "npm test", status: "passed", summary: "ok" },
      {
        source: "executor",
        command: "real-agent-cli --version",
        status: "requires_human",
        summary: "run on the host",
      },
      {
        id: "test-integration",
        source: "runner",
        command: "npm run test:integration",
        status: "passed",
        summary: "exit 0: 66 tests passed",
      },
    ]);
    expect(evidence.log_refs[0].path).toContain("/runs/schedule/T-TEST-doc-010/");
    expect(JSON.stringify(evidence)).not.toContain("do-not-store");
    expect(logExcerpt).not.toContain("do-not-store");

    const schemaPath = join(
      dirname(fileURLToPath(import.meta.url)),
      "..",
      "..",
      "..",
      "docs",
      "specdojo",
      "schemas",
      "v1",
      "exec-evidence.schema.yaml",
    );
    const validate = buildValidator(schemaPath);
    expect(validate(evidence), JSON.stringify(validate.errors)).toBe(true);
    const { handoff: _handoff, ...legacy } = evidence;
    expect(validate(legacy), JSON.stringify(validate.errors)).toBe(true);
    for (const completion_status of ["complete", "incomplete"]) {
      expect(validate({ ...evidence, completion_status }), JSON.stringify(validate.errors)).toBe(
        true,
      );
    }
    expect(validate({ ...evidence, completion_status: "unknown" })).toBe(false);
    for (const handoff of [[""], ["x".repeat(4_001)], Array(101).fill("note"), "note"]) {
      expect(validate({ ...evidence, handoff })).toBe(false);
    }
    expect(
      validate({ ...evidence, commit_bodies: [{ repo: "app1", body: "Reason." }] }),
      JSON.stringify(validate.errors),
    ).toBe(true);
    for (const commit_bodies of [
      [{ repo: "App1", body: "Reason." }],
      [{ repo: "app1", body: "" }],
      [{ repo: "app1" }],
      [{ repo: "app1", body: "Reason.", extra: true }],
      "Reason.",
    ]) {
      expect(validate({ ...evidence, commit_bodies })).toBe(false);
    }
    expect(
      validate({ ...evidence, commit_subjects: [{ repo: "app1", subject: "Add parser" }] }),
      JSON.stringify(validate.errors),
    ).toBe(true);
    for (const commit_subjects of [
      [{ repo: "app1", subject: "" }],
      [{ repo: "app1", subject: "x".repeat(501) }],
      [{ repo: "app1" }],
    ]) {
      expect(validate({ ...evidence, commit_subjects })).toBe(false);
    }
    expect(
      validate({
        ...evidence,
        validations: [
          {
            source: "executor",
            command: "npx prettier --write artifact.md",
            status: "not_applicable",
            summary: "適用外",
          },
        ],
      }),
    ).toBe(false);
  });

  it("stores a bounded protection reason as a machine-readable evidence fact", () => {
    const { evidence } = buildExecutorEvidence({
      taskId: "T-TEST-doc-010",
      runId: "run-protected",
      actor: "executor",
      status: "failed",
      startedAt: "2026-08-10T07:03:34Z",
      completedAt: "2026-08-10T07:04:34Z",
      exitCode: 1,
      attempts: 1,
      stdout: "",
      stderr: "blocked: agent-config-write: protected configuration changes detected",
      changes: [],
      diffStat: "",
      logRefPath: "execution/runs/schedule/T-TEST-doc-010/run-protected/executor.log",
    });

    expect(evidence.block_reason).toBe(
      "agent exited with non-zero code: blocked: agent-config-write: protected configuration changes detected",
    );
  });

  it("bounds change, validation, final-message, and log payload sizes", () => {
    const validations = Array.from({ length: 55 }, (_, index) => ({
      command: `check-${index}`,
      status: "passed",
      summary: "ok",
    }));
    const stdout = [
      "x".repeat(70_000),
      "<specdojo_executor_evidence>",
      JSON.stringify({ final_message: "m".repeat(5_000), validations }),
      "</specdojo_executor_evidence>",
    ].join("\n");
    const changes = Array.from({ length: 1_005 }, (_, index) => ({
      path: `artifact-${index}.md`,
      status: "M",
    }));

    const { evidence, logExcerpt } = buildExecutorEvidence({
      taskId: "T-TEST-doc-010",
      runId: "run-1",
      actor: "executor",
      status: "succeeded",
      startedAt: "2026-08-10T07:03:34Z",
      completedAt: "2026-08-10T07:04:34Z",
      exitCode: 0,
      attempts: 1,
      stdout,
      stderr: "",
      changes,
      diffStat: "large change",
      logRefPath: "docs/execution/runs/schedule/T-TEST-doc-010/run-1/executor.log",
    });

    expect(evidence.changes).toHaveLength(1_000);
    expect(evidence.validations).toHaveLength(50);
    expect(evidence.final_message.length).toBeLessThanOrEqual(4_000);
    expect(Buffer.byteLength(logExcerpt, "utf8")).toBeLessThanOrEqual(65_536);
    expect(evidence.log_refs[0].truncated).toBe(true);
  });

  it("keeps the redacted stderr of a successful executor in the log excerpt", () => {
    const { evidence, logExcerpt } = buildExecutorEvidence({
      taskId: "T-TEST-doc-010",
      runId: "run-1",
      actor: "executor",
      status: "succeeded",
      startedAt: "2026-08-10T07:03:34Z",
      completedAt: "2026-08-10T07:04:34Z",
      exitCode: 0,
      attempts: 1,
      stdout: "",
      stderr: "jetski: no output produced\napi_key=raw-secret-value\n",
      changes: [],
      diffStat: "",
      logRefPath: "execution/runs/schedule/T-TEST-doc-010/run-1/executor.log",
    });

    expect(logExcerpt).toContain("jetski: no output produced");
    expect(logExcerpt).toContain("api_key=[REDACTED]");
    expect(logExcerpt).not.toContain("raw-secret-value");
    expect(evidence.block_reason).toBeUndefined();
  });

  it("persists only non-empty stderr of successful reporter invocations", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-reporter-stderr-"));
    try {
      const evidenceDir = join(root, "execution", "runs", "schedule", "T-TEST-doc-010", "run-1");
      mkdirSync(evidenceDir, { recursive: true });
      const evidencePath = join(evidenceDir, "evidence.json");
      const { evidence } = buildExecutorEvidence({
        taskId: "T-TEST-doc-010",
        runId: "run-1",
        actor: "executor",
        status: "succeeded",
        startedAt: "2026-08-10T07:03:34Z",
        completedAt: "2026-08-10T07:04:34Z",
        exitCode: 0,
        attempts: 1,
        stdout: "executor done",
        stderr: "",
        changes: [],
        diffStat: "",
        logRefPath: "execution/runs/schedule/T-TEST-doc-010/run-1/executor.log",
      });

      const updated = recordReporterStderrOutput({
        worktreePath: root,
        evidencePath,
        evidence,
        invocationOutputs: [
          { stdout: "{}", stderr: "" },
          { stdout: "{}", stderr: "warning: api_key=raw-secret-value\n" },
        ],
      });

      const reporterRefs = updated.log_refs.filter((ref) => ref.path.includes("reporter-attempt"));
      expect(reporterRefs.map((ref) => ref.path.split("/").at(-1))).toEqual([
        "reporter-attempt-2.stderr.log",
      ]);
      const stderr = readFileSync(join(root, reporterRefs[0]?.path ?? ""), "utf8");
      expect(stderr).toContain("warning: api_key=[REDACTED]");
      expect(stderr).not.toContain("raw-secret-value");
      expect(JSON.parse(readFileSync(evidencePath, "utf8"))).toEqual(updated);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("persists failed reporter stdout and stderr as redacted bounded evidence refs", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-reporter-evidence-"));
    try {
      const evidenceDir = join(root, "execution", "runs", "schedule", "T-TEST-doc-010", "run-1");
      mkdirSync(evidenceDir, { recursive: true });
      const evidencePath = join(evidenceDir, "evidence.json");
      const { evidence } = buildExecutorEvidence({
        taskId: "T-TEST-doc-010",
        runId: "run-1",
        actor: "executor",
        status: "succeeded",
        startedAt: "2026-08-10T07:03:34Z",
        completedAt: "2026-08-10T07:04:34Z",
        exitCode: 0,
        attempts: 1,
        stdout: "executor done",
        stderr: "",
        changes: [],
        diffStat: "",
        logRefPath: "execution/runs/schedule/T-TEST-doc-010/run-1/executor.log",
      });

      const updated = recordReporterFailureOutput({
        worktreePath: root,
        evidencePath,
        evidence,
        invocationOutputs: [
          {
            stdout: "parser input; api_key=raw-secret-value",
            stderr: `SyntaxError: ${"あ".repeat(30_000)}`,
          },
        ],
      });

      const stdoutRef = updated.log_refs.find((ref) => ref.path.endsWith(".stdout.log"));
      const stderrRef = updated.log_refs.find((ref) => ref.path.endsWith(".stderr.log"));
      expect(stdoutRef).toMatchObject({ bytes: expect.any(Number), truncated: false });
      expect(stderrRef).toMatchObject({ bytes: expect.any(Number), truncated: true });
      const stdout = readFileSync(join(root, stdoutRef?.path ?? ""), "utf8");
      const stderr = readFileSync(join(root, stderrRef?.path ?? ""), "utf8");
      expect(stdout).toContain("api_key=[REDACTED]");
      expect(stdout).not.toContain("raw-secret-value");
      expect(stderr).toContain("SyntaxError:");
      expect(Buffer.byteLength(stderr, "utf8")).toBeLessThanOrEqual(65_536);
      expect(stderr).not.toContain("�");
      expect(JSON.parse(readFileSync(evidencePath, "utf8"))).toEqual(updated);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
