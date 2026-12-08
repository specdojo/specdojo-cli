import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { afterEach, describe, expect, it } from "vitest";

const fixtureDirectories: string[] = [];
const script = resolve("tools/grade/run-per-document.sh");

function makeFixture(): {
  root: string;
  fakeSpecdojo: string;
  stateFile: string;
  pipelineStateFile: string;
  argsFile: string;
  target: string;
  resultFile: string;
} {
  const root = mkdtempSync(join(tmpdir(), "specdojo-grade-per-document-"));
  fixtureDirectories.push(root);
  mkdirSync(join(root, ".specdojo"));
  writeFileSync(
    join(root, ".specdojo/specdojo.config.json"),
    JSON.stringify({
      version: 1,
      current_project: "prj-0001",
      projects: { "prj-0001": {} },
    }),
  );
  const rulebooks = join(root, "docs/ja/specdojo/rulebooks");
  const target = join(rulebooks, "fixture-rulebook.md");
  const secondTarget = join(rulebooks, "fixture-second-rulebook.md");
  const stateFile = join(root, "fake-apply-count.txt");
  const resultFile = join(root, "fake-grade-result.json");
  const pipelineStateFile = join(root, "fake-pipeline-state.json");
  const argsFile = join(root, "fake-args.log");
  const fakeSpecdojo = join(root, "fake-specdojo.mjs");

  const markdown = (id: string, type: string) =>
    `---\nspecdojo:\n  id: ${id}\n  type: ${type}\n  status: draft\n---\n\n# Fixture\n`;
  for (const [kind, directory] of [
    ["rulebook", "rulebooks"],
    ["recipe", "recipes"],
    ["sample", "samples"],
    ["template", "templates"],
  ]) {
    const kindDirectory = join(root, "docs/ja/specdojo", directory);
    mkdirSync(kindDirectory, { recursive: true });
    writeFileSync(
      join(kindDirectory, `prj-overview-${kind}.md`),
      markdown(`specdojo:prj-overview-${kind}`, kind),
    );
  }
  writeFileSync(target, markdown("specdojo:fixture-rulebook", "rulebook"));
  writeFileSync(secondTarget, markdown("specdojo:fixture-second-rulebook", "rulebook"));
  writeFileSync(
    fakeSpecdojo,
    `#!/usr/bin/env node
import { appendFileSync, existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const args = process.argv.slice(2);
if (process.env.FAKE_ARGS_FILE) appendFileSync(process.env.FAKE_ARGS_FILE, args.join(" ") + "\\n");
const value = (option) => {
  const index = args.indexOf(option);
  return index < 0 ? undefined : args[index + 1];
};
if (args[0] === "grade" && args[1] === "state") {
  const statePath = process.env.FAKE_PIPELINE_STATE_FILE;
  const previous = existsSync(statePath) ? JSON.parse(readFileSync(statePath, "utf8")) : undefined;
  if (args.includes("--exhausted")) {
    if (previous && previous.consecutive_failures >= previous.max_failures) {
      process.stdout.write(previous.document + "\\n");
    }
    process.exit(0);
  }
  const status = value("--status");
  if (!status) {
    if (previous) process.stdout.write(JSON.stringify(previous) + "\\n");
    process.exit(0);
  }
  const stage = Number(value("--stage"));
  const stageTotal = Number(value("--stage-total"));
  if (status === "complete" || (status === "passed" && stage >= stageTotal)) {
    if (existsSync(statePath)) unlinkSync(statePath);
    process.exit(0);
  }
  const failed = status === "failed";
  const state = {
    stage_completed: failed ? Math.min(previous?.stage_completed ?? 0, stage - 1) : stage,
    stage_failed: failed ? stage : null,
    stage_total: stageTotal,
    consecutive_failures: failed
      ? previous?.stage_failed === stage ? previous.consecutive_failures + 1 : 1
      : 0,
    max_failures: Number(value("--max-failures")),
    document: value("--path"),
  };
  writeFileSync(statePath, JSON.stringify(state));
  process.stdout.write(JSON.stringify(state) + "\\n");
  process.exit(0);
}
if (args[0] === "grade" && args[1] === "list") {
  const mode = process.env.FAKE_GRADE_LIST_MODE ?? "changed";
  if (mode === "empty") process.exit(0);
  if (args.includes("--changed-only")) {
    process.stdout.write("docs/ja/specdojo/rulebooks/fixture-rulebook.md\\n");
    process.stdout.write("docs/ja/specdojo/recipes/prj-overview-recipe.md\\n");
  }
  if (args.includes("--ungraded")) {
    process.stdout.write("docs/ja/specdojo/rulebooks/fixture-rulebook.md\\n");
    process.stdout.write("docs/ja/specdojo/samples/prj-overview-sample.md\\n");
  }
  if (args.includes("--rubric-outdated")) {
    process.stdout.write("docs/ja/specdojo/samples/prj-overview-sample.md\\n");
  }
  if (args.includes("--incomplete")) {
    const statePath = process.env.FAKE_PIPELINE_STATE_FILE;
    if (existsSync(statePath)) {
      const state = JSON.parse(readFileSync(statePath, "utf8"));
      if (state.consecutive_failures < state.max_failures) {
        process.stdout.write(state.document + "\\n");
      }
    }
  }
  process.exit(0);
}
if (args[0] === "grade" && args[1] === "plan") {
  const out = value("--out");
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "fixture-grade-plan.md"), "executor plan\\n");
  writeFileSync(join(out, "fixture-grade-reporter-plan.md"), "reporter plan\\n");
  process.exit(0);
}
if (args[0] === "grade" && args[1] === "translation-plan") {
  const out = value("--out");
  mkdirSync(dirname(out), { recursive: true });
  const translationIndex = value("--translation-index");
  const inputCount = Number(process.env.FAKE_TRANSLATION_INPUT ?? 0);
  const messages = translationIndex === undefined
    ? Array.from({ length: inputCount }, (_, index) => "Finding " + (index + 1) + ".")
    : ["Finding " + (Number(translationIndex) + 1) + "."];
  writeFileSync(out, "# Grade finding translation\\n\\n" + JSON.stringify(messages, null, 2) + "\\n");
  process.exit(0);
}
if (args[0] === "agent" && args[1] === "run") {
  const limiter = process.env.FAKE_RATE_LIMIT_FILE;
  if (limiter && existsSync(limiter)) {
    unlinkSync(limiter);
    process.exit(75);
  }
  const out = value("--out");
  mkdirSync(dirname(out), { recursive: true });
  const plan = readFileSync(value("--plan"), "utf8");
  writeFileSync(out, plan.includes("Grade finding translation")
    ? "[]\\n"
    : plan.includes("<grade_executor_output>")
      ? "{\\\"rubric\\\":\\\"fixture\\\",\\\"documents\\\":[]}\\n"
      : "[VIEWPOINT fixture]\\nLEVEL: 4\\n[END VIEWPOINT]\\n");
  process.exit(0);
}
if (args[0] === "grade" && args[1] === "apply") {
  const countPath = process.env.FAKE_STATE_FILE;
  const count = existsSync(countPath) ? Number(readFileSync(countPath, "utf8")) + 1 : 1;
  writeFileSync(countPath, String(count));
  if (process.env.FAKE_APPLY_FAIL_PATH === value("--path")) process.exit(1);
  const failFrom = Number(process.env.FAKE_APPLY_FAIL_FROM ?? 0);
  if (failFrom > 0 && count >= failFrom) process.exit(1);
  const failOnly = Number(process.env.FAKE_APPLY_FAIL_ONLY ?? 0);
  if (failOnly > 0 && count === failOnly) process.exit(1);
  const score = count === 1 ? 80 : count === 2 ? 100 : 95;
  // apply は成果物を変更せず、grade result サイドカーだけを書く。
  const resultFile = process.env.FAKE_RESULT_FILE;
  writeFileSync(resultFile, JSON.stringify({
    version: 1,
    document: "specdojo:fixture-rulebook",
    path: value("--path"),
    target: "kata",
    verdict: "pass",
    score,
    finding_counts: { blocker: 0, major: 0, minor: 0, note: 0 },
    findings: [],
  }) + "\\n");
  process.exit(0);
}
if (args[0] === "grade" && args[1] === "result") {
  const resultFile = process.env.FAKE_RESULT_FILE;
  if (resultFile && existsSync(resultFile)) process.stdout.write(readFileSync(resultFile, "utf8"));
  process.exit(0);
}
if (args[0] === "grade" && args[1] === "localize") {
  const rejectionsOut = value("--rejections-out");
  if (rejectionsOut) {
    const translationIndex = value("--translation-index");
    const rejectedIndex = process.env.FAKE_REJECT_TRANSLATION_INDEX;
    const rejectRetry = process.env.FAKE_REJECT_TRANSLATION_RETRY === "1";
    const shouldReject = rejectedIndex !== undefined &&
      (translationIndex === undefined || (rejectRetry && translationIndex === rejectedIndex));
    const rejections = shouldReject
      ? [{ translation_index: Number(rejectedIndex), finding_id: "F002", reason: "missing-inline-code" }]
      : [];
    mkdirSync(dirname(rejectionsOut), { recursive: true });
    writeFileSync(rejectionsOut, JSON.stringify({ version: 1, rejections }) + "\\n");
  }
  process.exit(0);
}
process.exit(1);
`,
  );
  chmodSync(fakeSpecdojo, 0o755);
  return { root, fakeSpecdojo, stateFile, pipelineStateFile, argsFile, target, resultFile };
}

// 既存のテストは 3 段構成（検証用）の挙動を確かめる。PJR-W5JT で既定が単段になったため、
// --stages を渡さない呼び出しでは 3 段を明示する。既定の単段は専用のテストで確かめる。
function withStages(extraArguments: string[]): string[] {
  return extraArguments.includes("--stages")
    ? extraArguments
    : ["--stages", "3", ...extraArguments];
}

function runPipeline(
  fixture: ReturnType<typeof makeFixture>,
  extraEnv: Record<string, string> = {},
  extraArguments: string[] = [],
  runId = "fixture-run",
) {
  return spawnSync(
    "bash",
    [
      script,
      "--run-id",
      runId,
      "--kind",
      "rulebook",
      "--path",
      "docs/ja/specdojo/rulebooks/fixture-rulebook.md",
      "--specdojo-bin",
      fixture.fakeSpecdojo,
      ...withStages(extraArguments),
    ],
    {
      cwd: fixture.root,
      encoding: "utf8",
      env: {
        ...process.env,
        SPECDOJO_PROJECT: "",
        FAKE_STATE_FILE: fixture.stateFile,
        FAKE_RESULT_FILE: fixture.resultFile,
        FAKE_PIPELINE_STATE_FILE: fixture.pipelineStateFile,
        FAKE_ARGS_FILE: fixture.argsFile,
        ...extraEnv,
      },
    },
  );
}

describe("grade default project", () => {
  it.each([
    [{}, [], "prj-0002"],
    [{ SPECDOJO_PROJECT: "env-project" }, [], "env-project"],
    [{ SPECDOJO_PROJECT: "env-project" }, ["--project", "explicit"], "explicit"],
  ] as const)("resolves the project consistently for dry-run", (env, args, expected) => {
    const fixture = makeFixture();
    writeFileSync(
      join(fixture.root, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: "prj-0002",
        projects: { first: {}, "prj-0002": {}, "env-project": {}, explicit: {} },
        external_projects: { "prj-0001": { path: "../absent", project_id: "prj-0001" } },
      }),
    );
    const result = runPipeline(fixture, env, ["--dry-run", ...args]);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain(`project=${expected}`);
  });
});

function runDryRun(
  fixture: ReturnType<typeof makeFixture>,
  kind: string,
  extraArguments: string[] = [],
  extraEnv: Record<string, string> = {},
) {
  return spawnSync(
    "bash",
    [
      script,
      "--run-id",
      "fixture-dry-run",
      "--kind",
      kind,
      "--dry-run",
      ...withStages(extraArguments),
    ],
    { cwd: fixture.root, encoding: "utf8", env: { ...process.env, ...extraEnv } },
  );
}

afterEach(() => {
  for (const directory of fixtureDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("grade per-document pipeline", () => {
  it.each([
    ["rulebook", "rulebooks"],
    ["recipe", "recipes"],
    ["sample", "samples"],
    ["template", "templates"],
  ])("uses the %s prj-overview document as the stage 1 default", (kind, directory) => {
    const fixture = makeFixture();

    const result = runDryRun(fixture, kind);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain(
      `stage=1 executor=gemma-expert-executor reporter=machine reference=docs/ja/specdojo/${directory}/prj-overview-${kind}.md`,
    );
  });

  it("defaults to a single codex stage when --stages is omitted", () => {
    const fixture = makeFixture();

    const result = spawnSync(
      "bash",
      [script, "--run-id", "fixture-default-stages", "--kind", "rulebook", "--dry-run"],
      { cwd: fixture.root, encoding: "utf8", env: { ...process.env } },
    );

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("stages=1");
    expect(result.stdout).toContain("stage=1 executor=codex-expert-executor");
    expect(result.stdout).toContain("translation_by=gemma26-translator");
    expect(result.stdout).not.toContain("stage=2 ");
  });

  it("prefers an explicit same-kind stage 1 reference", () => {
    const fixture = makeFixture();
    const customReference = join(
      fixture.root,
      "docs/ja/specdojo/recipes/prj-overview-custom-recipe.md",
    );
    writeFileSync(customReference, "# Custom recipe reference\n");

    const result = runDryRun(fixture, "recipe", [
      "--stage-1-reference",
      "./docs/ja/specdojo/recipes/prj-overview-custom-recipe.md",
    ]);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain(
      "reference=./docs/ja/specdojo/recipes/prj-overview-custom-recipe.md",
    );
  });

  it("rejects an explicit stage 1 reference from another kind", () => {
    const fixture = makeFixture();

    const result = runDryRun(fixture, "sample", [
      "--stage-1-reference",
      "docs/ja/specdojo/recipes/prj-overview-recipe.md",
    ]);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "--stage-1-reference must be a sample prj-overview document under docs/ja/specdojo/samples",
    );
  });

  it("warns and continues without a reference when the kind default is missing", () => {
    const fixture = makeFixture();
    rmSync(join(fixture.root, "docs/ja/specdojo/samples/prj-overview-sample.md"));

    const result = runDryRun(fixture, "sample");

    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toContain(
      "default stage 1 reference not found for kind sample; continuing without a reference",
    );
    expect(result.stdout).toContain(
      "stage=1 executor=gemma-expert-executor reporter=machine reference=none",
    );
  });

  it("selects the union of changed and ungraded documents across all kinds", () => {
    const fixture = makeFixture();

    const result = runDryRun(fixture, "all", [
      "--changed-only",
      "--ungraded",
      "--specdojo-bin",
      fixture.fakeSpecdojo,
    ]);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain(
      "kind=all changed_only=true ungraded=true incomplete=false rubric_outdated=false embed_documents=false max_stage_failures=3 stages=3 documents=3",
    );
    expect(result.stdout).toContain("reference=per-kind");
    expect(result.stdout.match(/fixture-rulebook\.md/g)).toHaveLength(1);
    expect(result.stdout).toContain("docs/ja/specdojo/recipes/prj-overview-recipe.md");
    expect(result.stdout).toContain("docs/ja/specdojo/samples/prj-overview-sample.md");
  });

  it("selects only documents with an outdated rubric when --rubric-outdated is the only filter", () => {
    const fixture = makeFixture();

    const result = runDryRun(fixture, "all", [
      "--rubric-outdated",
      "--specdojo-bin",
      fixture.fakeSpecdojo,
    ]);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain(
      "kind=all changed_only=false ungraded=false incomplete=false rubric_outdated=true embed_documents=false max_stage_failures=3 stages=3 documents=1",
    );
    expect(result.stdout).toContain("docs/ja/specdojo/samples/prj-overview-sample.md");
    expect(result.stdout).not.toContain("fixture-rulebook.md");
  });

  it("rejects a non-boolean --rubric-outdated value", () => {
    const fixture = makeFixture();

    const result = runDryRun(fixture, "rulebook", ["--rubric-outdated=yes"]);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("--rubric-outdated must be true or false");
  });

  it("treats an empty filtered selection as a successful no-op", () => {
    const fixture = makeFixture();

    const result = spawnSync(
      "bash",
      [
        script,
        "--run-id",
        "fixture-noop",
        "--kind",
        "all",
        "--changed-only",
        "--specdojo-bin",
        fixture.fakeSpecdojo,
      ],
      {
        cwd: fixture.root,
        encoding: "utf8",
        env: { ...process.env, FAKE_GRADE_LIST_MODE: "empty" },
      },
    );

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("documents=0");
    expect(result.stdout).toContain("grade pipeline complete: selected=0 processed=0");
  });

  it("runs all three stages for one document and skips it on resume", () => {
    const fixture = makeFixture();

    const first = runPipeline(fixture);
    expect(first.status, first.stderr).toBe(0);
    expect(readFileSync(fixture.stateFile, "utf8")).toBe("3");

    const results = readFileSync(
      join(fixture.root, "logs/grade/runs/per-document/fixture-run/results.tsv"),
      "utf8",
    );
    expect(results).toContain("\t1\tpassed\t");
    expect(results).toContain("\t2\tpassed\t");
    expect(results).toContain("\t3\tpassed\t");
    const stage2 = results.split("\n").find((line) => line.includes("\t2\tpassed\t"));
    expect(stage2?.split("\t").slice(5, 8)).toEqual(["pass", "100", "0"]);

    const resumed = runPipeline(fixture);
    expect(resumed.status, resumed.stderr).toBe(0);
    expect(resumed.stdout).toContain("resume skip document=");
    expect(readFileSync(fixture.stateFile, "utf8")).toBe("3");
  });

  it("runs a single codex stage without the conditional later stages", () => {
    const fixture = makeFixture();

    const result = runPipeline(fixture, {}, ["--stages", "1"]);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("stages=1");
    expect(result.stdout).toContain(
      "stage=1 executor=codex-expert-executor reporter=machine reference=none",
    );
    expect(result.stdout).not.toContain("stage=2 executor=");
    expect(result.stdout).not.toContain("stage=3 executor=");
    expect(readFileSync(fixture.stateFile, "utf8")).toBe("1");

    const results = readFileSync(
      join(fixture.root, "logs/grade/runs/per-document/fixture-run/results.tsv"),
      "utf8",
    );
    expect(results).toContain("\t1\tpassed\t");
    expect(results).not.toContain("\t2\t");
    expect(results).not.toContain("\t3\t");
    expect(readFileSync(fixture.argsFile, "utf8")).toContain("agent run --project prj-0001");
    expect(readFileSync(fixture.argsFile, "utf8")).toContain("--by codex-expert-executor");
  });

  it("passes the document embedding option to every grade plan stage", () => {
    const fixture = makeFixture();

    const result = runPipeline(fixture, {}, ["--stages", "1", "--embed-documents"]);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("embed_documents=true");
    expect(readFileSync(fixture.argsFile, "utf8")).toContain(
      "grade plan --target kata --project prj-0001 --path docs/ja/specdojo/rulebooks/fixture-rulebook.md --out",
    );
    expect(readFileSync(fixture.argsFile, "utf8")).toContain("--embed-documents");
  });

  it("re-evaluates a current three-stage state when switching to one stage", () => {
    const fixture = makeFixture();
    writeFileSync(
      fixture.pipelineStateFile,
      JSON.stringify({
        stage_completed: 2,
        stage_failed: 3,
        stage_total: 3,
        consecutive_failures: 1,
        max_failures: 3,
        document: "docs/ja/specdojo/rulebooks/fixture-rulebook.md",
      }),
    );

    const result = runPipeline(fixture, {}, ["--stages", "1"]);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toContain(
      "reset incompatible state document=docs/ja/specdojo/rulebooks/fixture-rulebook.md persisted_stage_total=3 requested_stage_total=1; re-evaluating",
    );
    expect(readFileSync(fixture.stateFile, "utf8")).toBe("1");
    expect(existsSync(fixture.pipelineStateFile)).toBe(false);
    expect(
      readFileSync(
        join(fixture.root, "logs/grade/runs/per-document/fixture-run/results.tsv"),
        "utf8",
      ),
    ).toContain("\t1\tpassed\t");
  });

  it("routes deliverables through deliverable grade plans and apply", () => {
    const fixture = makeFixture();

    const result = runPipeline(fixture, {}, ["--target", "deliverable"]);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("target=deliverable kind=none");
    expect(result.stdout).toContain(
      "stage=1 executor=gemma-expert-executor reporter=machine reference=none",
    );
    const invocations = readFileSync(fixture.argsFile, "utf8");
    expect(invocations).toContain("grade plan --target deliverable");
    expect(invocations).toContain("grade apply --target deliverable");
  });

  it("exits with 1 when every selected document fails", () => {
    const fixture = makeFixture();

    const result = runPipeline(fixture, { FAKE_APPLY_FAIL_FROM: "2" }, [], "fixture-incomplete");

    expect(result.status, result.stderr).toBe(1);
    expect(result.stdout).toContain("grade pipeline complete: selected=1 processed=1");
    expect(result.stdout).toContain("incomplete=1");
    expect(result.stderr).toContain(
      "grade pipeline incomplete: completed=0 incomplete=1 run_id=fixture-incomplete",
    );
    expect(result.stderr).toContain(
      "grade pipeline incomplete document: docs/ja/specdojo/rulebooks/fixture-rulebook.md failed_stage=2",
    );
    expect(result.stderr).not.toContain("grade pipeline aborted:");
  });

  it("exits with 2 when completed and failed documents are mixed", () => {
    const fixture = makeFixture();

    const result = runPipeline(
      fixture,
      { FAKE_APPLY_FAIL_PATH: "docs/ja/specdojo/rulebooks/fixture-second-rulebook.md" },
      ["--stages", "1", "--path", "docs/ja/specdojo/rulebooks/fixture-second-rulebook.md"],
      "fixture-partial",
    );

    expect(result.status, result.stderr).toBe(2);
    expect(result.stdout).toContain("selected=2 processed=2 completed_now=1 incomplete=1");
    expect(result.stderr).toContain(
      "grade pipeline partial: completed=1 incomplete=1 run_id=fixture-partial",
    );
    expect(result.stderr).toContain(
      "grade pipeline incomplete document: docs/ja/specdojo/rulebooks/fixture-second-rulebook.md failed_stage=1",
    );
  });

  it("exits with 0 when no document is left incomplete", () => {
    const fixture = makeFixture();

    const result = runPipeline(fixture, {}, [], "fixture-complete");

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("incomplete=0");
    expect(result.stderr).not.toContain("grade pipeline incomplete");
    expect(result.stderr).not.toContain("grade pipeline aborted:");
  });

  it("retries a failed stage in a new run without repeating completed stages", () => {
    const fixture = makeFixture();

    const failed = runPipeline(fixture, { FAKE_APPLY_FAIL_FROM: "3" }, [], "fixture-failed");
    expect(failed.status, failed.stderr).toBe(1);
    expect(failed.stdout).toContain("document incomplete:");
    expect(failed.stdout).toContain("failed_stage=3");
    expect(JSON.parse(readFileSync(fixture.pipelineStateFile, "utf8"))).toMatchObject({
      stage_completed: 2,
      stage_failed: 3,
      consecutive_failures: 1,
    });

    const retried = runPipeline(fixture, {}, [], "fixture-retried");
    expect(retried.status, retried.stderr).toBe(0);
    expect(retried.stdout).toContain("start_stage=3");
    expect(retried.stdout).toContain("stage=1 document=");
    expect(retried.stdout).toContain("status=resumed_completed");
    expect(readFileSync(fixture.stateFile, "utf8")).toBe("5");
    expect(existsSync(fixture.pipelineStateFile)).toBe(false);
  });

  // 3 段構成で失敗を重ねて retry_exhausted に至るため、子プロセス（run-per-document.sh / fake-specdojo.mjs）を
  // 4 回起動する。統合時の負荷下で既定の 5 秒を超えることがあるため、このテストに限って 30 秒へ広げる（PJR-FK0Y）。
  it("excludes an exhausted stage from retries and reports it", { timeout: 30_000 }, () => {
    const fixture = makeFixture();

    for (const runId of ["fixture-failure-1", "fixture-failure-2", "fixture-failure-3"]) {
      const result = runPipeline(fixture, { FAKE_APPLY_FAIL_FROM: "3" }, [], runId);
      expect(result.status, result.stderr).toBe(1);
      if (runId === "fixture-failure-3") {
        expect(result.stdout).toContain("reason=failure_limit");
        expect(result.stdout).toContain("consecutive_failures=3 max_failures=3");
      }
    }
    expect(JSON.parse(readFileSync(fixture.pipelineStateFile, "utf8"))).toMatchObject({
      stage_completed: 2,
      stage_failed: 3,
      consecutive_failures: 3,
      max_failures: 3,
    });

    const reported = runPipeline(
      fixture,
      { FAKE_APPLY_FAIL_FROM: "3" },
      ["--incomplete"],
      "fixture-exhausted-report",
    );
    expect(reported.status, reported.stderr).toBe(0);
    expect(reported.stdout).toContain("documents=0 exhausted=1");
    expect(reported.stdout).toContain("selected=0 processed=0");
    expect(reported.stdout).toContain("document retry exhausted:");
    expect(
      readFileSync(
        join(fixture.root, "logs/grade/runs/per-document/fixture-exhausted-report/results.tsv"),
        "utf8",
      ),
    ).toContain("\t3\tretry_exhausted\t");
    expect(readFileSync(fixture.stateFile, "utf8")).toBe("8");
  });

  it("does not reselect an exhausted ungraded document through the filter union", () => {
    const fixture = makeFixture();

    for (const runId of [
      "fixture-stage-1-failure-1",
      "fixture-stage-1-failure-2",
      "fixture-stage-1-failure-3",
    ]) {
      const result = runPipeline(fixture, { FAKE_APPLY_FAIL_FROM: "1" }, [], runId);
      expect(result.status, result.stderr).toBe(1);
    }
    expect(JSON.parse(readFileSync(fixture.pipelineStateFile, "utf8"))).toMatchObject({
      stage_completed: 0,
      stage_failed: 1,
      consecutive_failures: 3,
      max_failures: 3,
    });

    const reported = runPipeline(
      fixture,
      { FAKE_APPLY_FAIL_FROM: "1" },
      ["--ungraded", "--incomplete", "--limit", "1"],
      "fixture-exhausted-ungraded-report",
    );
    expect(reported.status, reported.stderr).toBe(0);
    expect(reported.stdout).toContain("documents=0 exhausted=1");
    expect(reported.stdout).toContain("selected=0 processed=0");
    expect(readFileSync(fixture.stateFile, "utf8")).toBe("6");
  });

  it("converts executor markers mechanically and starts the display translator afterward", () => {
    const fixture = makeFixture();

    const result = runPipeline(fixture, { FAKE_TRANSLATION_INPUT: "1" }, ["--stages", "1"]);

    expect(result.status, result.stderr).toBe(0);
    const invocations = readFileSync(fixture.argsFile, "utf8").trim().split("\n");
    const agentRuns = invocations.filter((line) => line.startsWith("agent run "));
    expect(agentRuns).toHaveLength(2);
    expect(agentRuns[0]).toContain("--by codex-expert-executor");
    expect(agentRuns[1]).toContain("--by gemma26-translator");
    const apply = invocations.find((line) => line.startsWith("grade apply "));
    expect(apply).toContain("--analysis-from");
    expect(apply).toContain("--submission-out");
    expect(apply).not.toContain("--from ");
    expect(invocations).toContainEqual(expect.stringMatching(/^grade translation-plan /));
    expect(invocations).toContainEqual(expect.stringMatching(/^grade localize /));
  });

  it("skips the translation stage when every canonical finding is Japanese", () => {
    const fixture = makeFixture();

    const result = runPipeline(fixture, {}, ["--stages", "1"]);

    expect(result.status, result.stderr).toBe(0);
    const invocations = readFileSync(fixture.argsFile, "utf8").trim().split("\n");
    const agentRuns = invocations.filter((line) => line.startsWith("agent run "));
    expect(agentRuns).toHaveLength(1);
    expect(agentRuns[0]).toContain("--by codex-expert-executor");
    expect(invocations).toContainEqual(expect.stringMatching(/^grade translation-plan /));
    expect(invocations).not.toContainEqual(expect.stringMatching(/^grade localize /));
  });

  it("retries only rejected translations one at a time", () => {
    const fixture = makeFixture();

    const result = runPipeline(
      fixture,
      { FAKE_TRANSLATION_INPUT: "2", FAKE_REJECT_TRANSLATION_INDEX: "1" },
      ["--stages", "1"],
    );

    expect(result.status, result.stderr).toBe(0);
    const invocations = readFileSync(fixture.argsFile, "utf8").trim().split("\n");
    const translationAgentRuns = invocations.filter(
      (line) => line.startsWith("agent run ") && line.includes("--by gemma26-translator"),
    );
    expect(translationAgentRuns).toHaveLength(2);
    expect(invocations).toContainEqual(
      expect.stringMatching(/^grade translation-plan .*--translation-index 1 /),
    );
    expect(invocations).toContainEqual(
      expect.stringMatching(/^grade localize .*--translation-index 1 /),
    );
    expect(invocations.some((line) => line.includes("--translation-index 0"))).toBe(false);
  });

  it("tries a rejected translation only once before keeping the canonical fallback", () => {
    const fixture = makeFixture();

    const result = runPipeline(
      fixture,
      {
        FAKE_TRANSLATION_INPUT: "2",
        FAKE_REJECT_TRANSLATION_INDEX: "1",
        FAKE_REJECT_TRANSLATION_RETRY: "1",
      },
      ["--stages", "1"],
    );

    expect(result.status, result.stderr).toBe(0);
    const invocations = readFileSync(fixture.argsFile, "utf8").trim().split("\n");
    expect(
      invocations.filter(
        (line) =>
          line.startsWith("grade translation-plan ") && line.includes("--translation-index 1"),
      ),
    ).toHaveLength(1);
    const logsRoot = join(fixture.root, "logs/grade/runs/per-document/fixture-run/documents");
    // readdirSync returns native separators.
    const commandLog = readdirSync(logsRoot, { recursive: true, encoding: "utf8" }).find((path) =>
      path.replaceAll("\\", "/").endsWith("stage-1/commands.log"),
    );
    expect(commandLog).toBeDefined();
    expect(readFileSync(join(logsRoot, commandLog!), "utf8")).toContain(
      "finding translation retry rejected index=1; using canonical message",
    );
  });

  it("reruns the executor once when grade apply rejects the executor markers", () => {
    const fixture = makeFixture();

    const result = runPipeline(fixture, { FAKE_APPLY_FAIL_ONLY: "1" });
    expect(result.status, result.stderr).toBe(0);
    // Stage 1: count 1 (rejected) -> executor rerun -> count 2 (success, score=100)
    // Stage 2: count 3 (success, score=95)
    // Stage 3: skipped because score < 96
    expect(readFileSync(fixture.stateFile, "utf8")).toBe("3");
    const invocations = readFileSync(fixture.argsFile, "utf8");
    expect(invocations.match(/^agent run .*--by gemma-expert-executor/gm)).toHaveLength(3);
    expect(invocations).not.toContain("--by gemma-reporter");
    const documentsDirectory = join(
      fixture.root,
      "logs/grade/runs/per-document/fixture-run/documents",
    );
    // readdirSync returns native separators.
    const savedFiles = readdirSync(documentsDirectory, { recursive: true, encoding: "utf8" }).map(
      (path) => path.replaceAll("\\", "/"),
    );
    expect(savedFiles).toContainEqual(
      expect.stringMatching(/stage-1\/executor-output\.rejected\.txt$/),
    );
    expect(savedFiles).toContainEqual(expect.stringMatching(/stage-1\/apply-rejection\.log$/));
  });

  it("runs an explicitly selected LLM reporter and retries it once when apply fails", () => {
    const fixture = makeFixture();

    const result = runPipeline(fixture, { FAKE_APPLY_FAIL_ONLY: "1" }, [
      "--stages",
      "1",
      "--stage-1-reporter",
      "gemma-reporter",
    ]);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain(
      "stage=1 executor=codex-expert-executor reporter=gemma-reporter",
    );
    const invocations = readFileSync(fixture.argsFile, "utf8");
    expect(invocations.match(/^agent run .*--by gemma-reporter/gm)).toHaveLength(2);
    expect(invocations.match(/^agent run .*--by codex-expert-executor/gm)).toHaveLength(1);
    expect(invocations).toMatch(/^grade apply .*--analysis-from .*--from /m);
    expect(readFileSync(fixture.stateFile, "utf8")).toBe("2");
  });

  it("leaves the current stage incomplete on rate limit and resumes it", () => {
    const fixture = makeFixture();
    const limiter = join(fixture.root, "rate-limit-once");
    writeFileSync(limiter, "1");

    const limited = runPipeline(fixture, { FAKE_RATE_LIMIT_FILE: limiter });
    expect(limited.status).toBe(75);
    expect(limited.stderr).toContain("grade pipeline aborted: reason=rate_limit exit_code=75");
    expect(limited.stderr).toContain(
      "current_document=docs/ja/specdojo/rulebooks/fixture-rulebook.md",
    );
    expect(limited.stdout).not.toContain("grade pipeline complete:");
    expect(existsSync(fixture.stateFile)).toBe(false);

    const resumed = runPipeline(fixture, { FAKE_RATE_LIMIT_FILE: limiter });
    expect(resumed.status, resumed.stderr).toBe(0);
    expect(readFileSync(fixture.stateFile, "utf8")).toBe("3");
  });

  it("preserves the grade exit code when the caller enables pipefail", () => {
    const fixture = makeFixture();
    const limiter = join(fixture.root, "rate-limit-piped-once");
    writeFileSync(limiter, "1");

    const result = spawnSync(
      "bash",
      [
        "-o",
        "pipefail",
        "-c",
        '"$1" --run-id fixture-piped --kind rulebook --path docs/ja/specdojo/rulebooks/fixture-rulebook.md --specdojo-bin "$2" --stages 3 | tail -20',
        "grade-pipeline-test",
        script,
        fixture.fakeSpecdojo,
      ],
      {
        cwd: fixture.root,
        encoding: "utf8",
        env: {
          ...process.env,
          FAKE_STATE_FILE: fixture.stateFile,
          FAKE_RESULT_FILE: fixture.resultFile,
          FAKE_PIPELINE_STATE_FILE: fixture.pipelineStateFile,
          FAKE_ARGS_FILE: fixture.argsFile,
          FAKE_RATE_LIMIT_FILE: limiter,
        },
      },
    );

    expect(result.status).toBe(75);
    expect(result.stderr).toContain("grade pipeline aborted: reason=rate_limit exit_code=75");
    expect(result.stdout).not.toContain("grade pipeline complete:");
  });

  it("reuses the initial filtered selection when resuming", () => {
    const fixture = makeFixture();
    const limiter = join(fixture.root, "rate-limit-filtered-once");
    writeFileSync(limiter, "1");

    const limited = runPipeline(
      fixture,
      { FAKE_RATE_LIMIT_FILE: limiter, FAKE_GRADE_LIST_MODE: "changed" },
      ["--changed-only"],
    );
    expect(limited.status).toBe(75);

    const resumed = runPipeline(
      fixture,
      { FAKE_RATE_LIMIT_FILE: limiter, FAKE_GRADE_LIST_MODE: "empty" },
      ["--changed-only"],
    );
    expect(resumed.status, resumed.stderr).toBe(0);
    expect(readFileSync(fixture.stateFile, "utf8")).toBe("3");
  });
});
