import { describe, expect, it } from "vitest";
import type { ExecEvidence } from "../../../src/exec/evidence.js";
import { extractProtectedConfigHandoff } from "../../../src/exec/handoff.js";
import { mechanicalEditReporterOutput } from "../../../src/exec/mechanical-result.js";
import {
  applyProtectionHandoff,
  type AgentProtectionHandoff,
} from "../../../src/exec/protection-handoff.js";
import {
  renderResultTraceBody,
  upsertResultTraceSection,
  type ProductIntegrationTrace,
} from "../../../src/exec/repo-trace.js";
import {
  mechanicallyNotApplicableReason,
  runnerOwnedValidationReason,
} from "../../../src/exec/reporter-validation-applicability.js";
import type {
  EditReporterOutput,
  ReviewReporterOutput,
} from "../../../src/exec/reporter-output.js";
import {
  renderCondenseRecords,
  renderEditReporterBody,
  renderReviewReporterBody,
} from "../../../src/exec/result-reporter-body.js";
import { appendSmokeTargets } from "../../../src/exec/smoke.js";
import { renderWatchDiagnosisBody } from "../../../src/exec/watch-diagnosis.js";
import { decideRemedy, resolveWatchRemedies } from "../../../src/exec/watch-remedy.js";
import { classifyStall, type StallObservation } from "../../../src/exec/watch-scan-classify.js";
import {
  diffWatchScan,
  renderWatchReport,
  type WatchLogLine,
  type WatchStalledLine,
} from "../../../src/exec/watch-scan.js";
import { applyRootNewFilesHandoff } from "../../../src/exec/worktree-ops.js";
import type { SpecDojoConfig } from "../../../src/shared/specdojo-config.js";
import type { OutputLocale } from "../../../src/shared/output-locale.js";

// 文は CLI が作ったものだけを確かめるため、データは ASCII にする。
// ja-*.snap は、文を表へ移す前の実装で作った。日本語の文面を意図して変えるとき以外は作り直さない。
const GOLDEN = "../../fixtures/exec-run-locale";
const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/u;
const LOCALES: OutputLocale[] = ["ja", "en"];
const OTHER: Record<OutputLocale, OutputLocale> = { ja: "en", en: "ja" };
const NOW = "2026-11-14T00:00:00Z";

function expectNoJapanese(text: string): void {
  expect(text.split("\n").filter((line) => JAPANESE_RE.test(line))).toEqual([]);
}

function blocks(entries: Record<string, string | undefined>): string {
  return Object.entries(entries)
    .map(([name, text]) => `=== ${name}\n${text}\n`)
    .join("\n");
}

const edit: EditReporterOutput = {
  schema_version: 1,
  mode: "edit",
  summary: ["Updated the design."],
  changed_files: [{ path: "docs/described.md", summary: "Described by the reporter." }],
  handoff: ["Check the design."],
  approach: "Followed the plan.",
};

const review: ReviewReporterOutput = {
  schema_version: 1,
  mode: "review",
  grade_check: "The grade is fresh.",
  rationale: ["All criteria are met."],
  improvements: ["Add an example."],
  approach: "Checked the diff.",
  verdict: "complete",
} as ReviewReporterOutput;

function evidence(overrides: Partial<ExecEvidence> = {}): ExecEvidence {
  return {
    schema_version: 1,
    task_id: "T-1",
    run_id: "run-1",
    stage: {
      role: "executor",
      actor: "exec-1",
      status: "succeeded",
      started_at: NOW,
      completed_at: NOW,
      exit_code: 0,
      attempts: 1,
    },
    changes: [
      { path: "docs/described.md", status: "M" },
      { path: "docs/changed.md", status: "M" },
      { path: "docs/one-line.md", status: "M" },
      { path: "docs/added.md", status: "??" },
      { path: "docs/deleted.md", status: "D" },
      { path: "docs/old.md -> docs/renamed.md", status: "R" },
    ],
    diff_summary: { files_changed: 6, summary: "" },
    validations: [],
    final_message: "Done.",
    log_refs: [],
    ...overrides,
  };
}

const recovery = {
  from_actor: "exec-1",
  resumed_at: "2026-11-14T02:00:00Z",
} as const;

const fullEvidence = evidence({
  target_coverage: [
    { target: "docs/same.md", status: "unchanged", reason: "Already correct." },
  ] as ExecEvidence["target_coverage"],
  validations: [
    { command: "real agent", status: "requires_human", summary: "Launch it." },
    { command: "real agent 2", status: "requires_human", summary: "" },
    { command: "npm run docs", status: "not_applicable", summary: "", reason: "No script." },
    { command: "npm run docs2", status: "not_applicable", summary: "" },
    { command: "specdojo index build", status: "not_run", summary: "" },
    { command: "npx no-such-package-for-locale", status: "not_run", summary: "" },
  ],
  rate_limit_events: [
    { ...recovery, action: "wait", to_actor: "exec-1", resume_at: "2026-11-14T01:00:00Z" },
    { ...recovery, action: "wait", to_actor: "exec-1" },
    { ...recovery, action: "switch", to_actor: "exec-2" },
    { ...recovery, action: "switch", to_actor: "exec-2", trigger: "connection_error" },
  ] as unknown as ExecEvidence["rate_limit_events"],
});

const lineStats = new Map([
  ["docs/changed.md", { additions: 3, deletions: 2 }],
  ["docs/one-line.md", { additions: 0, deletions: 1 }],
  ["docs/added.md", { additions: 10, deletions: 0 }],
]);

const finding = {
  no: "1",
  stage: "draft",
  location: "a.md",
  finding: "Wrong.",
  fix: "Fix it.",
  basis: "rule",
  mark: "x",
};

const protection: AgentProtectionHandoff = {
  mechanism: "agent-config-write",
  subjectLabel: "",
  subjects: ["package.json"],
  reason: "agent-config-write: paths=package.json",
  evidenceLabel: "",
  evidenceLanguage: "diff",
  evidence: "--- a/package.json\n+++ b/package.json\n@@ -1 +1 @@\n-a\n+b",
};

// 旧の実装と新しい実装で同じ見出しを渡す。文面は recordProtectedConfigBlock が渡すものと同じ。
function protectionFor(locale: OutputLocale): AgentProtectionHandoff {
  return {
    ...protection,
    subjectLabel: locale === "ja" ? "対象パス" : "Target paths",
    evidenceLabel: locale === "ja" ? "提案差分" : "Proposed diff",
  };
}

const trace: ProductIntegrationTrace = {
  repo: "app1",
  integrationBranch: "develop",
  execBranch: "exec/test-PJR-AB12",
  state: "merged",
  commit: "0123456",
  pullRequest: null,
};

function results(locale: OutputLocale): string {
  const editBody = (
    value: ExecEvidence,
    options: Parameters<typeof renderEditReporterBody>[2] = {},
    output: EditReporterOutput = edit,
  ): string => renderEditReporterBody(output, value, { lineStats, locale, ...options });
  const plain = editBody(evidence({ changes: [] }), {}, { ...edit, summary: [], handoff: [] });
  const pending = "# Edit Result\n\n## 1. Work\n\n_TODO_\n";
  const long = { ...protectionFor(locale), evidence: "line\n".repeat(250) };
  const traceBody = renderResultTraceBody({
    traceKey: "test:PJR-AB12",
    traces: [trace],
    recordedAt: NOW,
    locale,
  });
  return blocks({
    edit: editBody(fullEvidence),
    "edit, nothing to report": plain,
    "edit, grouped by directory": editBody(fullEvidence, { maxIndividualChangedFiles: 1 }),
    "edit, grouped without line counts": editBody(
      evidence({ changes: [{ path: "docs/changed.md", status: "M" }, ...evidence().changes] }),
      { maxIndividualChangedFiles: 1, lineStats: new Map() },
      { ...edit, changed_files: [] },
    ),
    "edit with an approach and findings": editBody(evidence(), { approach: "draft" }, {
      ...edit,
      findings: [finding],
    } as EditReporterOutput),
    condense: editBody(evidence(), { approach: "condense" }),
    "condense records": renderCondenseRecords(
      [
        {
          location: "a.md",
          category: "repetition",
          action: "removed",
          reason: "Same text.",
          cause: { type: "document" },
        },
      ] as unknown as Parameters<typeof renderCondenseRecords>[0],
      locale,
    ),
    "no condense records": renderCondenseRecords([], locale),
    mechanical: mechanicalEditReporterOutput(evidence(), "edit", locale)?.approach,
    review: renderReviewReporterBody(review, fullEvidence, locale),
    "review, nothing to report": renderReviewReporterBody(
      { ...review, rationale: [], improvements: [] },
      evidence(),
      locale,
    ),
    "protection handoff": applyProtectionHandoff(plain, protectionFor(locale), locale),
    "protection handoff in its own section": applyProtectionHandoff(
      pending,
      protectionFor(locale),
      locale,
    ),
    "protection handoff after agent notes": applyProtectionHandoff(
      editBody(evidence()),
      { ...protectionFor(locale), subjects: [], evidence: "" },
      locale,
    ),
    "protection handoff, too many lines": applyProtectionHandoff(pending, long, locale),
    "protection handoff, too long": applyProtectionHandoff(
      pending,
      { ...long, evidence: "x".repeat(9000) },
      locale,
    ),
    "root files": applyRootNewFilesHandoff(plain, ["a.txt"], locale),
    "root files without a handoff section": applyRootNewFilesHandoff(pending, ["a.txt"], locale),
    trace: upsertResultTraceSection(plain, traceBody, locale),
    "smoke targets": appendSmokeTargets(
      "<!-- specdojo:smoke-targets -->\n<!-- /specdojo:smoke-targets -->",
      ["PJR-AAAA", "PJR-BBBB"],
      locale,
    ),
  });
}

const config = {
  version: 1,
  projects: { with: { catalog_path: "catalog" }, without: {} },
} as unknown as SpecDojoConfig;

function applicability(locale: OutputLocale): string {
  const reason = (
    command: string,
    options: Parameters<typeof mechanicallyNotApplicableReason>[1] = {},
  ): string | undefined =>
    mechanicallyNotApplicableReason(command, {
      specdojoConfig: config,
      packageScripts: { test: 'echo "Error: no test specified" && exit 1' },
      packageDependencies: new Set<string>(),
      changedPaths: ["src/a.txt"],
      projectId: "with",
      locale,
      ...options,
    });
  return blocks({
    "index build": runnerOwnedValidationReason("specdojo index build", locale),
    "schema file": reason("npm run validate:schema:file -- --data a.yaml"),
    prettier: reason("npx prettier --check a"),
    markdownlint: reason("npx markdownlint a.md"),
    "history links": reason("npm run validate:history-links"),
    "catalog, outside the project": reason("specdojo catalog validate"),
    "catalog, not configured": reason("specdojo catalog validate", { projectId: "without" }),
    "missing script": reason("npm run missing"),
    "placeholder script": reason("npm test"),
    "missing package": reason("npx missing-package"),
    "missing script in a product repository": reason("npm run missing (in app1)", {
      specdojoConfig: {
        version: 1,
        projects: { with: { repos: [{ name: "app1", path: "../app1" }] } },
      } as unknown as SpecDojoConfig,
      productPackageManifests: { app1: { scripts: {}, dependencies: new Set() } },
    }),
  });
}

function stall(id: string, text: string, extra: Partial<StallObservation> = {}): StallObservation {
  return {
    kind: "schedule-task",
    id,
    state: "blocked",
    since: "2026-11-13T14:00:00Z",
    message: { source: "events/block.json", text },
    logs: [],
    ...extra,
  };
}

// 次にすべきことの文をすべて通す。
const STALLS: StallObservation[] = [
  stall("T-limit", "quota_exhausted reached"),
  stall("T-limit-meta", "", { meta: { limit_kind: "rate_limit" } }),
  stall("T-load-meta", "", { meta: { limit_kind: "timeout" } }),
  stall("T-config", "agent-config-write"),
  stall("T-git", "agent-git-state-write"),
  stall("T-scope", "uncommitted=2"),
  stall("T-kata", "enum coverage"),
  stall("T-conflict", "CONFLICT (content)"),
  stall("T-dirty", "Staged changes in integration target"),
  stall("T-behind", "non-fast-forward"),
  stall("T-timeout", "Test timed out in 5000ms"),
  stall("T-overloaded", "overloaded"),
  stall("T-lock", "index.lock"),
  stall("T-incomplete", "executor reported incomplete"),
  stall("T-validation", "parent validation failed: lint"),
  stall("T-interrupted", "", { state: "doing", interrupted: true }),
  stall("PJR-REVW", "review", { kind: "register-item", state: "review" }),
  stall("T-manual", "stopped by hand", { manual: true }),
  stall("night", "step 1", { kind: "queue", state: "stopped" }),
  stall("T-unknown", "something else"),
];

function remedies(locale: OutputLocale): string {
  const target = { kind: "schedule-task", id: "T-1" } as const;
  const resumable = { pipeline_stage: "reporter", pipeline_state_ref: "state.json" };
  const decide = (
    remedy: Parameters<typeof resolveWatchRemedies>[0],
    category: Parameters<typeof decideRemedy>[0]["stall"]["category"],
    extra: Partial<Parameters<typeof decideRemedy>[0]["stall"]> = {},
  ): string => {
    const decision = decideRemedy({
      stall: {
        key: "k",
        target,
        state: "blocked",
        since: "2026-11-13T00:00:00Z",
        category,
        ...extra,
      },
      config: resolveWatchRemedies(remedy),
      projectId: "test",
      now: new Date(NOW),
      attempts: 0,
      locale,
    });
    if (decision.kind === "launch") return decision.plan.summary;
    return decision.kind === "none" ? decision.reason : decision.kind;
  };
  const wait = { remedies: { usage_limit: { action: "wait" } } } as const;
  const fallback = {
    remedies: { usage_limit: { action: "fallback", fallback_executor_by: "exec-2" } },
  } as const;
  const rerun = { remedies: { load_timeout: { action: "rerun" } } } as const;
  const sync = { remedies: { needs_target_sync: { action: "sync" } } } as const;
  return blocks({
    "switch agent": decide(fallback, "usage_limit", { meta: resumable }),
    "cannot switch": decide(fallback, "usage_limit"),
    "resume when due": decide(wait, "usage_limit", { meta: { limit_auto_resume: "true" } }),
    resume: decide(wait, "usage_limit", { meta: resumable }),
    "cannot resume": decide(wait, "usage_limit"),
    "other category": decide(wait, "unknown"),
    "not chosen": decide(wait, "load_timeout"),
    "other target": decide(wait, "usage_limit", { target: { kind: "queue", id: "q" } }),
    "cannot rerun": decide(rerun, "load_timeout"),
    rerun: decide(rerun, "load_timeout", { meta: resumable }),
    sync: decide(sync, "needs_target_sync", { meta: resumable }),
  });
}

const target = { kind: "schedule-task", id: "T-limit" } as const;

// 記録の文は書いたときの言語で残る。`recorded` は記録を書いた言語、`locale` は報告の言語。
function report(locale: OutputLocale, recorded: OutputLocale): string {
  const { current } = diffWatchScan([], STALLS, NOW, { locale: recorded });
  const line = { v: 1, ts: NOW, key: "k", target, by: "watch-scan" } as const;
  const summary = decideRemedy({
    stall: {
      key: "k",
      target,
      state: "blocked",
      since: "2026-11-13T00:00:00Z",
      category: "usage_limit",
      meta: { limit_auto_resume: "true" },
    },
    config: resolveWatchRemedies({ remedies: { usage_limit: { action: "wait" } } }),
    projectId: "test",
    now: new Date(NOW),
    attempts: 0,
    locale: recorded,
  });
  if (summary.kind !== "launch") throw new Error("a remedy was expected");
  return renderWatchReport({
    projectId: "test",
    date: "2026-11-14",
    scannedAt: NOW,
    current,
    held: (["paused", "manual_actor", "live_process"] as const).map((reason) => ({
      target: { kind: "register-item", id: `PJR-${reason}` },
      state: "in-progress",
      since: NOW,
      hold: { reason, detail: "detail" },
    })),
    clearedToday: [
      { ...line, event: "cleared" },
      { ...line, event: "cleared", state: "done" },
    ],
    warnings: ["broken.json: invalid JSON"],
    remediesToday: [
      {
        ...line,
        event: "remedy",
        category: "usage_limit",
        action: "resume_due",
        summary: summary.plan.summary,
        argv: ["exec", "resume"],
        attempt: 1,
        max_attempts: 3,
        log: "remedy.log",
      },
    ],
    stoppedToday: [
      {
        ...line,
        event: "remedy_stopped",
        category: "usage_limit",
        attempts: 3,
        reason:
          recorded === "ja"
            ? "3 回まで手を打ったが止まったまま"
            : "still stalled after reaching the limit of 3 attempts",
      },
    ],
    waiting: [{ id: "T-limit", until: NOW }],
    locale,
  });
}

function watch(locale: OutputLocale): string {
  return blocks({
    "next actions": STALLS.map((item) => classifyStall(item, locale).nextAction).join("\n"),
    remedies: remedies(locale),
    report: report(locale, locale),
    "empty report": renderWatchReport({
      projectId: "test",
      date: "2026-11-14",
      scannedAt: NOW,
      current: [],
      clearedToday: [],
      warnings: [],
      locale,
    }),
    diagnosis: renderWatchDiagnosisBody(
      [{ target, by: "agent", status: "proposed", started_at: NOW, proposal: "Look at it." }],
      ["warning"],
      locale,
    ),
    "no diagnosis": renderWatchDiagnosisBody([], [], locale),
  });
}

describe("exec run and watch report output language", () => {
  it.each(LOCALES.flatMap((locale) => [{ locale }]))(
    "writes results, reasons and the watch report in $locale",
    async ({ locale }) => {
      for (const [name, text] of [
        ["results", results(locale)],
        ["applicability", applicability(locale)],
        ["watch", watch(locale)],
      ] as const) {
        if (locale === "en") expectNoJapanese(text);
        await expect(text).toMatchFileSnapshot(`${GOLDEN}/${locale}-${name}.snap`);
      }
    },
  );
});

describe("documents written in the other language", () => {
  const otherLocales = LOCALES.map((locale) => ({ locale, other: OTHER[locale] }));

  function editResult(locale: OutputLocale): string {
    return renderEditReporterBody({ ...edit, handoff: [] }, evidence({ changes: [] }), { locale });
  }

  it.each(otherLocales)(
    "adds the $locale protection handoff to the section of a result in $other",
    ({ locale, other }) => {
      const first = applyProtectionHandoff(editResult(other), protectionFor(other), other);
      const second = applyProtectionHandoff(first, protectionFor(locale), locale);

      expect(second.match(/^## 3\. /gmu)).toHaveLength(1);
      expect(second.match(/^## /gmu)).toHaveLength(4);
      expect(second.match(/specdojo:agent-protection-handoff/gu)).toHaveLength(1);
      expect(extractProtectedConfigHandoff(second)).toEqual({
        subjects: ["package.json"],
        patch: `${protection.evidence}\n`,
      });
    },
  );

  it.each(otherLocales)(
    "replaces the own protection section of a result in $other when writing $locale",
    ({ locale, other }) => {
      const base = "# Review Result\n\n## 1. Check\n\nFine.\n";
      const first = applyProtectionHandoff(base, protectionFor(other), other);
      const second = applyProtectionHandoff(first, protectionFor(locale), locale);

      expect(second.match(/^## /gmu)).toHaveLength(2);
      if (locale === "en") expectNoJapanese(second);
    },
  );

  it.each(LOCALES)("rejects a truncated patch written in %s", (locale) => {
    for (const text of ["line\n".repeat(250), "x".repeat(9000)]) {
      const content = applyProtectionHandoff(
        "# Result\n",
        { ...protectionFor(locale), evidence: text },
        locale,
      );
      expect(() => extractProtectedConfigHandoff(content)).toThrow("truncated");
    }
  });

  it.each(otherLocales)(
    "merges root files into the line written in $other when writing $locale",
    ({ locale, other }) => {
      const first = applyRootNewFilesHandoff(editResult(other), ["a.txt"], other);
      const second = applyRootNewFilesHandoff(first, ["b.txt"], locale);

      expect(second.match(/`a\.txt`, `b\.txt`/gu)).toHaveLength(1);
      expect(second.match(/`a\.txt`/gu)).toHaveLength(1);
      expect(second.match(/^## /gmu)).toHaveLength(4);
    },
  );

  it.each(otherLocales)(
    "replaces the trace section written in $other with $locale",
    ({ locale, other }) => {
      const body = (value: OutputLocale): string =>
        renderResultTraceBody({
          traceKey: "test:PJR-AB12",
          traces: [trace],
          recordedAt: NOW,
          locale: value,
        });
      const base = "# Result\n\n## 1. Work\n\nDone.\n";
      const first = upsertResultTraceSection(base, body(other), other);
      const second = upsertResultTraceSection(first, body(locale), locale);

      expect(second).toBe(upsertResultTraceSection(base, body(locale), locale));
    },
  );

  it.each(otherLocales)("reports events recorded in $other in $locale", ({ locale, other }) => {
    expect(report(locale, other)).toBe(report(locale, locale));
  });

  it("keeps the names and the shape of a recorded stall in both languages", () => {
    const [ja, en] = LOCALES.map(
      (locale) => diffWatchScan([], STALLS, NOW, { locale }).appended as WatchLogLine[],
    );
    const withoutText = (lines: WatchLogLine[] | undefined): unknown =>
      lines?.map((line) => ({
        ...line,
        next_action: typeof (line as WatchStalledLine).next_action,
      }));

    expect(withoutText(en)).toEqual(withoutText(ja));
  });
});
