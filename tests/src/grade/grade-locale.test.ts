import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  resolveGradingPlanActor as resolveGradeRunActor,
  type runAgentPlan,
} from "../../../src/exec/agent-plan.js";
import { parseGradeDocument } from "../../../src/grade/core.js";
import { registerGradeCommand } from "../../../src/grade/grade.js";
import {
  deterministicResults,
  renderGradePlan,
  renderGradeReporterPlan,
} from "../../../src/grade/plan.js";
import { previousAgentFindings } from "../../../src/grade/previous-findings.js";
import { gradeResultPathForDocument, readGradeResult } from "../../../src/grade/result.js";
import { runGrade, type GradeRunOptions } from "../../../src/grade/run.js";
import { combineSizeFindings, sizeLimitFindings } from "../../../src/grade/size-metrics.js";
import { loadViewpoints } from "../../../src/grade/targets.js";
import type { GradeSizeLimits, ReviewViewpointsDoc } from "../../../src/review/types.js";
import type { OutputLocale } from "../../../src/shared/output-locale.js";
import { dump, load } from "../../../src/shared/yaml.js";
import { GRADE_RUN_DOCUMENT, writeGradeRunFixture } from "../../helpers/grade-run-fixture.js";
import { maskRoot } from "../../helpers/mask-root.js";

const GOLDEN = "../../fixtures/grade-locale";
const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/u;
const LOCALES: OutputLocale[] = ["ja", "en"];
const LIMITS: GradeSizeLimits = {
  sample_ratio: { minor: 1.5, major: 2, min_characters: 10 },
  growth_ratio: { minor: 1.2, major: 1.5, min_characters: 10 },
  operations_ratio: { minor: 0.2, major: 0.4, min_characters: 10 },
  operations_headings: ["Upkeep"],
};
const MARKERS = `[VIEWPOINT vp-content]
LEVEL: 4
Content verified.
[END VIEWPOINT]
[VIEWPOINT vp-arc-conciseness]
LEVEL: 3
FINDING minor line=3: The second paragraph repeats the first one.
QUOTE: Keep the release notes current.
[END VIEWPOINT]
`;
const DOCUMENT_BODY = `Keep the release notes current. _TODO_ add an owner.

## 1. Upkeep

Keep the release notes current. Review them every week and archive the old ones.
`;

const packageRoot = process.cwd();

let root: string;
let previousDirectory: string;
const executePlan = vi.fn<typeof runAgentPlan>();

function write(path: string, text: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text, "utf8");
}

function setLocale(locale: OutputLocale | undefined, extra: Record<string, unknown> = {}): void {
  const path = ".specdojo/specdojo.config.json";
  const { output_locale: _previous, ...config } = JSON.parse(
    readFileSync(join(root, path), "utf8"),
  ) as Record<string, unknown>;
  write(
    path,
    JSON.stringify({ ...config, ...extra, ...(locale ? { output_locale: locale } : {}) }),
  );
}

beforeEach(() => {
  previousDirectory = process.cwd();
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-grade-locale-")));
  writeGradeRunFixture(root);
  const viewpoints = load(
    readFileSync(join(root, "viewpoints.yaml"), "utf8"),
  ) as ReviewViewpointsDoc;
  const [content] = viewpoints.viewpoints!;
  viewpoints.viewpoints!.push(
    { ...content!, id: "vp-arc-conciseness" },
    { ...content!, id: "vp-arc-document-structure", evaluation: "deterministic" },
    { ...content!, id: "vp-qe-config-validity", evaluation: "deterministic" },
  );
  viewpoints.grade_rubric!.size_limits = LIMITS;
  write("viewpoints.yaml", dump(viewpoints));
  write(
    GRADE_RUN_DOCUMENT,
    `---\nspecdojo:\n  id: test:example-rulebook\n  type: rulebook\n  status: draft\n  rulebook: none\n---\n\n${DOCUMENT_BODY}`,
  );
  vi.stubEnv("SPECDOJO_PROJECT", "");
  process.chdir(root);
  executePlan.mockReset();
  executePlan.mockResolvedValue(execution("success", MARKERS));
});

afterEach(() => {
  process.chdir(previousDirectory);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

function execution(
  result: "success" | "failure" | "rate_limit",
  stdout = "",
): Awaited<ReturnType<typeof runAgentPlan>> {
  return {
    actor: "actual-grader",
    command: "test",
    execution: { result, exitCode: result === "success" ? 0 : 1, stdout, stderr: "" },
  };
}

// 画面の表示。失敗した run の文も含める。
async function runAndShow(options: GradeRunOptions): Promise<string> {
  const shown: string[] = [];
  const capture = (chunk: string | Uint8Array): boolean => {
    shown.push(String(chunk));
    return true;
  };
  const stdout = vi.spyOn(process.stdout, "write").mockImplementation(capture);
  const stderr = vi.spyOn(process.stderr, "write").mockImplementation(capture);
  try {
    await runGrade(options, { executePlan, resolveActor: resolveGradeRunActor });
  } catch (error) {
    shown.push(`${error instanceof Error ? error.message : String(error)}\n`);
  } finally {
    stdout.mockRestore();
    stderr.mockRestore();
  }
  return maskRoot(shown.join(""), root);
}

const single = (runId: string): GradeRunOptions => ({
  target: "kata",
  project: "test",
  paths: [GRADE_RUN_DOCUMENT],
  runId,
});

const resultPath = (): string =>
  gradeResultPathForDocument({ documentPath: join(root, GRADE_RUN_DOCUMENT), project: "test" });

const recorded = (): string =>
  readFileSync(resultPath(), "utf8").replace(/^graded_at: .*$/m, "graded_at: <time>");

function setupKata(name: string): void {
  write(
    `docs/ja/specdojo/rulebooks/${name}-rulebook.md`,
    `---\nspecdojo:\n  id: test:${name}-rulebook\n  type: rulebook\n  status: draft\n  rulebook: none\n---\n\n# ${name}\n`,
  );
}

function expectNoJapanese(text: string): void {
  expect(text.split("\n").filter((line) => JAPANESE_RE.test(line))).toEqual([]);
}

const FINDING_DOCUMENTS = {
  markdown: { path: "docs/a.md", content: "---\nspecdojo:\n  rulebook: none\n---\n\n_TODO_ x\n" },
  yaml: {
    path: "docs/a.yaml",
    content: "id: a\ntype: data\nstatus: draft\nrulebook: none\nx: _TODO_\n",
  },
};

function deterministicMessages(locale: OutputLocale): string {
  const definitions = loadViewpoints("test");
  return (["kata", "deliverable"] as const)
    .flatMap((target) =>
      Object.entries(FINDING_DOCUMENTS).flatMap(([format, { path, content }]) => {
        const document = parseGradeDocument(content, path);
        // YAML はメタ情報がないと読み込みで止まるため、読んだ後に外して検査の文を出す。
        document.data.specdojo = { rulebook: "none" };
        const results =
          locale === "ja"
            ? deterministicResults(document, definitions, target)
            : deterministicResults(document, definitions, target, locale);
        return results.flatMap((result) =>
          (result.findings ?? []).map(
            (finding) =>
              `${target}/${format} ${result.id} ${finding.severity} ${finding.line}: ${finding.message}`,
          ),
        );
      }),
    )
    .join("\n");
}

const SIZE_METRICS = {
  characters: 12345,
  sample: "specdojo:example-sample",
  sample_characters: 6000,
  sample_ratio: 2.06,
  previous_characters: 9000,
  growth_ratio: 1.37,
  operations_characters: 5000,
  operations_ratio: 0.41,
};

const sizeFindings = (locale: OutputLocale) =>
  locale === "ja"
    ? sizeLimitFindings(SIZE_METRICS, LIMITS)
    : sizeLimitFindings(SIZE_METRICS, LIMITS, locale);

// ja-*.snap は、文を表へ移す前の実装で作った。日本語の文面を意図して変えるとき以外は作り直さない。
describe("grade output language", () => {
  it.each(LOCALES)("records the machine findings of a run in %s", async (locale) => {
    setLocale(locale === "ja" ? undefined : locale);

    const shown = await runAndShow(single("locale-run"));

    if (locale === "en") {
      expectNoJapanese(shown);
      expectNoJapanese(recorded());
    }
    await expect(`${shown}\n${recorded()}`).toMatchFileSnapshot(`${GOLDEN}/${locale}-run.snap`);
  });

  it("does not follow kata_locale", async () => {
    setLocale(undefined, { kata_locale: "en" });

    const shown = await runAndShow(single("locale-run"));

    await expect(`${shown}\n${recorded()}`).toMatchFileSnapshot(`${GOLDEN}/ja-run.snap`);
  });

  it("keeps the fields and values other than the messages in English", async () => {
    const withoutMessages = () =>
      recorded().replace(/^( *)(message|message_ja):.*(?:\n\1 +.*)*$/gm, "$1$2: <text>");
    await runAndShow(single("ja-run"));
    const japanese = withoutMessages();
    rmSync(resultPath());
    setLocale("en");
    await runAndShow(single("en-run"));

    expect(withoutMessages()).toBe(japanese);
  });

  it.each(LOCALES)("shows the result of each kata in %s", async (locale) => {
    setLocale(locale === "ja" ? undefined : locale);
    for (const name of ["alpha", "beta", "gamma"]) setupKata(name);
    executePlan.mockResolvedValueOnce(execution("success", MARKERS));
    executePlan.mockResolvedValueOnce(execution("failure"));
    executePlan.mockResolvedValueOnce(execution("rate_limit"));

    const shown = await runAndShow({
      target: "kata",
      project: "test",
      runId: "locale-kata",
      kata: ["alpha", "beta", "gamma"],
      kind: "rulebook",
    });

    if (locale === "en") expectNoJapanese(shown);
    await expect(shown).toMatchFileSnapshot(`${GOLDEN}/${locale}-kata.snap`);
  });

  it.each(LOCALES)("words every machine finding in %s", async (locale) => {
    const text = [
      deterministicMessages(locale),
      ...sizeFindings(locale).map((finding) => `${finding.severity}: ${finding.message}`),
      "",
    ].join("\n");

    if (locale === "en") expectNoJapanese(text);
    await expect(text).toMatchFileSnapshot(`${GOLDEN}/${locale}-findings.snap`);
  });

  it("applies saved markers in English", async () => {
    setLocale("en");
    write("analysis.txt", MARKERS);
    const program = new Command();
    registerGradeCommand(program);
    const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    await program.parseAsync(
      [
        "grade",
        "apply",
        "--target",
        "kata",
        "--project",
        "test",
        "--path",
        GRADE_RUN_DOCUMENT,
        "--analysis-from",
        "analysis.txt",
        "--by",
        "actual-grader",
      ],
      { from: "user" },
    );
    stdout.mockRestore();

    expect(recorded()).toContain("Size metrics:");
    expectNoJapanese(recorded());
  });
});

describe("instructions to the grader", () => {
  const DELIVERABLES = {
    markdown: {
      path: "docs/overview.md",
      content: `---\nspecdojo:\n  id: test:overview\n  type: project\n  status: draft\n  rulebook: test:example-rulebook\n---\n\n# Overview\n\n${DOCUMENT_BODY}`,
    },
    yaml: {
      path: "docs/list.yaml",
      content: "id: test:list\ntype: api\nstatus: draft\ntitle: List\nrulebook: none\n",
    },
  };
  const MACHINE_LINE_RE =
    /^(?:\[(?:END )?(?:VIEWPOINT|DONE_CRITERIA)|LEVEL:|CAUSE:|- `(?:target|rubric))/;

  function plans(locale: OutputLocale): string[] {
    const viewpoints = loadViewpoints("test");
    const common = { projectId: "test", viewpoints, locale };
    const doneCriteria = [
      { id: "DC-001", text: "Has an owner.", roles: ["QE"], viewpoint: "vp-content" },
    ];
    return [
      { target: "kata" as const, path: GRADE_RUN_DOCUMENT },
      { target: "deliverable" as const, path: DELIVERABLES.markdown.path, doneCriteria },
      { target: "deliverable" as const, path: DELIVERABLES.yaml.path, doneCriteria },
    ].flatMap((document) => [
      renderGradePlan({ ...common, ...document }),
      renderGradePlan({
        ...common,
        ...document,
        embedDocuments: true,
        references: ["docs/example-authoring-standard.md"],
        referenceExample: DELIVERABLES.markdown.path,
      }),
      renderGradePlan({
        ...common,
        ...document,
        embedDocuments: true,
        maxEmbeddedDocumentCharacters: 1,
      }),
      renderGradeReporterPlan({ ...common, ...document }),
    ]);
  }

  it("writes every plan in English with the same markers as in Japanese", () => {
    for (const { path, content } of Object.values(DELIVERABLES)) write(path, content);
    write("docs/example-authoring-standard.md", "# Standard\n");

    const english = plans("en");
    const japanese = plans("ja");

    const machineLines = (plan: string): string[] =>
      plan.split("\n").filter((line) => MACHINE_LINE_RE.test(line));
    english.forEach((plan, index) => {
      expectNoJapanese(plan);
      expect(plan).not.toMatch(/\{[A-Za-z]+\}/);
      expect(machineLines(plan)).toEqual(machineLines(japanese[index]!));
    });
    expect(english[0]).toContain("message of new findings in English");
    expect(japanese[0]).toContain("message は日本語で記述する");
  });

  it("shows the common viewpoints and the rubric levels in English", () => {
    const common = join(packageRoot, "docs/ja/specdojo/defaults/pm-review-viewpoints.yaml");
    const viewpoints = load(readFileSync(common, "utf8")) as ReviewViewpointsDoc;

    const plan = renderGradePlan({
      target: "kata",
      path: GRADE_RUN_DOCUMENT,
      projectId: "test",
      viewpoints,
      locale: "en",
    });

    expectNoJapanese(plan);
    expect(plan).toContain("- 4 (Good, review=complete)");
    expect(plan).toContain("vp-arc-conciseness");
  });

  it("follows output_locale in a run", async () => {
    setLocale("en");
    const read: string[] = [];
    executePlan.mockImplementation((options) => {
      read.push(readFileSync(options.planPath, "utf8"));
      return Promise.resolve(execution("success", MARKERS));
    });

    await runAndShow(single("plan-language"));

    expect(read).toHaveLength(1);
    expectNoJapanese(read[0]!);
  });
});

describe("grade records read back under the other language", () => {
  it.each([
    { from: "ja", to: "en" },
    { from: "en", to: "ja" },
  ] as const)("does not show $from machine findings to the grader in $to", async ({ from, to }) => {
    setLocale(from);
    await runAndShow(single(`${from}-run`));
    setLocale(to);

    const stored = readGradeResult(resultPath());
    const shown = previousAgentFindings({
      previous: stored,
      target: "kata",
      viewpoints: loadViewpoints("test"),
      metadata: {},
    }).agent.filter((finding) => finding.rule === "vp-arc-conciseness");
    expect(shown.map((finding) => finding.message)).toEqual([
      "The second paragraph repeats the first one.",
    ]);
    const plan = renderGradePlan({
      target: "kata",
      path: GRADE_RUN_DOCUMENT,
      projectId: "test",
      viewpoints: loadViewpoints("test"),
    });
    for (const finding of stored!.findings) {
      if (finding.rule === "vp-qe-config-validity") expect(plan).not.toContain(finding.message);
    }

    await runAndShow(single(`${to}-run`));
    const sizeMessages = readGradeResult(resultPath())!.findings.filter(
      (finding) =>
        finding.rule === "vp-arc-conciseness" && !finding.message.startsWith("The second"),
    );
    expect(sizeMessages).toHaveLength(1);
    expect(JAPANESE_RE.test(sizeMessages[0]!.message)).toBe(to === "ja");
  });

  it.each([
    { from: "ja", to: "en" },
    { from: "en", to: "ja" },
  ] as const)("replaces a restated $from size finding with the $to one", ({ from, to }) => {
    const [restated] = sizeFindings(from);
    const [current] = sizeFindings(to);

    const [viewpoint] = combineSizeFindings(
      [{ id: "vp-arc-conciseness", level: 3, findings: [restated!] }],
      [current!],
      () => 4,
    );

    // 指標の言い直しだけでは削れる箇所を示したことにならないため、note のまま残す。
    expect(viewpoint!.findings).toEqual([{ ...current, severity: "note" }]);
  });

  it("resumes a run after the language changes", async () => {
    executePlan.mockResolvedValueOnce(execution("rate_limit"));
    expect(await runAndShow(single("resumed"))).toContain("stopped by rate limit");
    setLocale("en");

    expect(await runAndShow(single("resumed"))).toContain(`graded: ${GRADE_RUN_DOCUMENT}`);
    expectNoJapanese(recorded());
  });
});
