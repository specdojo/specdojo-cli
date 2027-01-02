import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { dump, load } from "js-yaml";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildDashboard,
  buildDashboardMarkdown,
  resolveDashboardPaths,
} from "../../../src/dashboard/dashboard.js";
import { renderTraceStaleLines } from "../../../src/dashboard/trace-stale.js";
import { gradeContentHash } from "../../../src/shared/grade-result.js";
import type { OutputLocale } from "../../../src/shared/output-locale.js";
import type { TraceStaleReport } from "../../../src/trace/stale.js";
import {
  DASHBOARD_FIXTURE_NOW,
  DASHBOARD_FIXTURE_OUTPUT,
  DASHBOARD_FIXTURE_PROJECT,
  writeDashboardFixture,
} from "../../helpers/dashboard-locale-fixture.js";
import { maskRoot } from "../../helpers/mask-root.js";

const OUTPUT_FILES = ["dashboard.md", "exec-records.md", "catalog-scaffold.md"];
const GOLDEN = "../../fixtures/dashboard-locale";
const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/u;
const PROJECTS = [
  { name: "full", empty: false },
  { name: "empty", empty: true },
];

let root: string;
let previousDirectory: string;

beforeEach(() => {
  previousDirectory = process.cwd();
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-dashboard-locale-")));
  vi.useFakeTimers({ now: DASHBOARD_FIXTURE_NOW, toFake: ["Date"] });
  vi.stubEnv("SPECDOJO_PROJECT", "");
});

afterEach(() => {
  process.chdir(previousDirectory);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

function build(): Record<string, string> {
  process.chdir(root);
  buildDashboard({ project: DASHBOARD_FIXTURE_PROJECT });
  return Object.fromEntries(
    OUTPUT_FILES.map((name) => [
      name,
      maskRoot(readFileSync(join(root, DASHBOARD_FIXTURE_OUTPUT, name), "utf8"), root),
    ]),
  );
}

async function expectGolden(files: Record<string, string>, name: string): Promise<void> {
  for (const file of OUTPUT_FILES) {
    await expect(files[file]).toMatchFileSnapshot(`${GOLDEN}/${name}-${file}.snap`);
  }
}

// ja-*.snap は、文を表へ移す前の実装で作った。日本語の文面を意図して変えるとき以外は作り直さない。
describe("dashboard language", () => {
  it.each(PROJECTS)("keeps the Japanese output of the $name project", async ({ name, empty }) => {
    writeDashboardFixture(root, { empty });

    await expectGolden(build(), `ja-${name}`);
  });

  it("does not follow kata_locale", async () => {
    writeDashboardFixture(root, { empty: true, config: { kata_locale: "en" } });

    await expectGolden(build(), "ja-empty");
  });

  it.each(PROJECTS)(
    "leaves no Japanese text in the English output of the $name project",
    async ({ name, empty }) => {
      writeDashboardFixture(root, { empty, config: { output_locale: "en" } });

      const files = build();

      const japaneseLines = Object.values(files).flatMap((text) =>
        text.split("\n").filter((line) => JAPANESE_RE.test(line)),
      );
      expect(japaneseLines).toEqual([]);
      await expectGolden(files, `en-${name}`);
    },
  );

  it("rebuilds the Japanese output over an English one", async () => {
    writeDashboardFixture(root, { config: { output_locale: "en" } });
    build();
    writeDashboardFixture(root, {});

    await expectGolden(build(), "ja-full");
  });
});

describe("dashboard sources that are outdated or cannot be read", () => {
  const BROKEN_YAML = "<<<<<<< HEAD\nversion: [\n";
  const resultsPath = () => join(root, "execution/grade/results");
  const section = (markdown: string, number: number): string =>
    markdown.split(/^## /mu).find((part) => part.startsWith(`${number}. `)) ?? "";
  const buildSection = (number: number): string => section(build()["dashboard.md"]!, number);

  it.each(["ja", "en"] as const)(
    "keeps the grade list and counts when a deliverable is manually confirmed (%s)",
    (output_locale) => {
      writeDashboardFixture(root, { config: { output_locale } });
      const documentPath = join(root, "docs/cart.md");
      const recordPath = join(resultsPath(), "cart.yaml");
      const saved = readFileSync(recordPath, "utf8");
      const before = buildSection(6);
      expect(before).toContain("pass=1");

      writeFileSync(
        documentPath,
        readFileSync(documentPath, "utf8").replace("status: draft", "status: ready"),
      );

      expect(buildSection(6)).toEqual(before);
      expect(readFileSync(recordPath, "utf8")).toBe(saved);
    },
  );

  it.each([
    ["ja", "採点の後に本文が変わったもの（verdict 別件数に含めない）: 1 件", "本文が変わった"],
    ["en", "Changed after the grade (not in the count by verdict): 1", "content changed"],
  ] as const)(
    "does not count the verdict of a document changed after its grade (%s)",
    (output_locale, counted, mark) => {
      writeDashboardFixture(root, { config: { output_locale } });
      const documentPath = join(root, "docs/cart.md");
      const before = buildSection(6);
      expect(before).toContain("pass=1");
      expect(before).not.toContain(mark);

      writeFileSync(documentPath, `${readFileSync(documentPath, "utf8")}\nAdded.\n`, "utf8");
      const after = buildSection(6);

      expect(after).not.toContain("pass=1");
      expect(after).toContain(counted);
      expect(after.split("\n").filter((line) => line.startsWith("| `test:cart`"))).toEqual([
        expect.stringContaining(mark),
        expect.stringContaining(mark),
      ]);
    },
  );

  it.each([
    ["ja", "読めない採点結果: 1 件"],
    ["en", "Grade results that cannot be read: 1"],
  ] as const)("names the grade results it cannot read (%s)", (output_locale, expected) => {
    writeDashboardFixture(root, { config: { output_locale } });
    writeFileSync(join(resultsPath(), "broken.yaml"), BROKEN_YAML, "utf8");

    const markdown = buildSection(6);

    expect(markdown).toContain(expected);
    expect(markdown).toContain("`broken.yaml`");
    expect(markdown).toContain("pass=1");
  });

  it("does not say there are no grade results when none of them can be read", () => {
    writeDashboardFixture(root);
    writeFileSync(join(resultsPath(), "cart.yaml"), BROKEN_YAML, "utf8");

    const markdown = buildSection(6);

    expect(markdown).toContain("`cart.yaml`");
    expect(markdown).not.toContain("- ありません");
  });

  // 採点の結果を 1 件書く。`content` を省くと、文書がこの作業ツリーにない結果になる。
  const writeGrade = (options: {
    name: string;
    path: string;
    target: "kata" | "deliverable";
    content?: string;
  }): string => {
    if (options.content !== undefined) {
      mkdirSync(dirname(join(root, options.path)), { recursive: true });
      writeFileSync(join(root, options.path), options.content, "utf8");
    }
    const cart = readFileSync(join(resultsPath(), "cart.yaml"), "utf8");
    const file = join(resultsPath(), `${options.name}.yaml`);
    const result = {
      ...(load(cart) as Record<string, unknown>),
      document: `specdojo:${options.name}`,
      path: options.path,
      target: options.target,
      verdict: "needs-work",
      score: 10,
      content_hash: gradeContentHash(options.content ?? ""),
      recheck: [{ viewpoint: "vp-test", level: 2, findings: [] }],
    };
    writeFileSync(file, dump(result), "utf8");
    return file;
  };
  const markdownKata = (name: string, status: string): string =>
    `---\nspecdojo:\n  id: specdojo:${name}\n  type: sample\n  status: ${status}\n---\n\n# ${name}\n`;
  const SAMPLES = "docs/ja/specdojo/samples";

  it.each([
    ["ja", "集計から外した非推奨の型（`status: deprecated`）: 2 件"],
    ["en", "Deprecated kata left out of the summary (`status: deprecated`): 2"],
  ] as const)("leaves deprecated kata out of the grade summary (%s)", (output_locale, expected) => {
    writeDashboardFixture(root, { config: { output_locale } });
    const file = writeGrade({
      name: "old-sample",
      path: `${SAMPLES}/old-sample.md`,
      target: "kata",
      content: markdownKata("old-sample", "deprecated"),
    });
    writeGrade({
      name: "old-yaml-sample",
      path: `${SAMPLES}/old-yaml-sample.yaml`,
      target: "kata",
      content: "id: specdojo:old-yaml-sample\ntype: sample\nstatus: deprecated\nrulebook: none\n",
    });
    writeGrade({
      name: "live-sample",
      path: `${SAMPLES}/live-sample.md`,
      target: "kata",
      content: markdownKata("live-sample", "draft"),
    });
    const saved = readFileSync(file, "utf8");

    const markdown = buildSection(6);

    expect(markdown).toContain("`needs-work=1, pass=1`");
    expect(markdown.split("\n")).toContain(`- ${expected}`);
    expect(markdown).not.toContain("specdojo:old-");
    // 要再確認・点の低い 5 件・全体の表
    expect(markdown.split("| `specdojo:live-sample` |")).toHaveLength(4);
    expect(readFileSync(file, "utf8")).toBe(saved);
  });

  it.each([
    [
      "ja",
      "- `pass` のうち、判断待ちの印が残るもの（要修正ではない）: 1 件",
      "（判断待ち 2 件）",
      "（判断待ち 1 件）",
    ],
    [
      "en",
      "waiting for a decision (nothing to rework): 1",
      " (2 pending decisions)",
      " (1 pending decision)",
    ],
  ] as const)(
    "shows pending decisions apart from documents to correct (%s)",
    (output_locale, count, passMark, needsWorkMark) => {
      writeDashboardFixture(root, { config: { output_locale } });
      const entry = { marker: "_UNDECIDED_", line: 5, anchor: "_UNDECIDED_: x" };
      const save = (name: string, verdict: string, pending: unknown[]): void => {
        const file = writeGrade({ name, path: `docs/${name}.md`, target: "deliverable" });
        const saved = load(readFileSync(file, "utf8")) as Record<string, unknown>;
        writeFileSync(file, dump({ ...saved, verdict, pending_decisions: pending }), "utf8");
      };
      save("waiting", "pass", [entry, { ...entry, line: 7 }]);
      save("omission", "needs-work", [entry]);

      const markdown = buildSection(6);

      const row = (name: string): string =>
        markdown
          .split("\n")
          .find((line) => line.startsWith(`| \`specdojo:${name}\` | \`deliverable\``)) ?? "";
      expect(markdown).toContain(count);
      expect(row("waiting")).toContain(passMark);
      expect(row("omission")).toContain(needsWorkMark);
    },
  );

  it("leaves out deprecated kata graded as deliverables", () => {
    writeDashboardFixture(root);
    for (const kind of ["rulebook", "recipe", "sample", "template"]) {
      writeGrade({
        name: `old-${kind}`,
        path: `docs/ja/specdojo/${kind}s/old-${kind}.md`,
        target: "deliverable",
        content: markdownKata(`old-${kind}`, "deprecated"),
      });
    }

    const markdown = buildSection(6);

    expect(markdown).toContain("非推奨の型（`status: deprecated`）: 4 件");
    expect(markdown).toContain("`pass=1`");
    expect(markdown).not.toContain("specdojo:old-");
  });

  it("keeps deprecated deliverables and kata whose document is not found", () => {
    writeDashboardFixture(root);
    // 型の置き場の隣にあっても、ガイドは型ではない。
    writeGrade({
      name: "old-guide",
      path: "docs/ja/specdojo/guides/old-guide.md",
      target: "deliverable",
      content: markdownKata("old-guide", "deprecated"),
    });
    writeGrade({
      name: "old-deliverable",
      path: "docs/old-deliverable.md",
      target: "deliverable",
      content: markdownKata("old-deliverable", "deprecated"),
    });
    writeGrade({ name: "gone-sample", path: `${SAMPLES}/gone-sample.md`, target: "kata" });

    const markdown = buildSection(6);

    expect(markdown).toContain("`needs-work=3, pass=1`");
    expect(markdown).not.toContain("非推奨");
  });

  it("shows only the count when every result is a deprecated kata", () => {
    writeDashboardFixture(root);
    writeGrade({
      name: "old-sample",
      path: `${SAMPLES}/old-sample.md`,
      target: "kata",
      content: markdownKata("old-sample", "deprecated"),
    });
    rmSync(join(resultsPath(), "cart.yaml"));

    const markdown = buildSection(6);

    expect(markdown).toContain("非推奨の型（`status: deprecated`）: 1 件");
    expect(markdown).not.toContain("- ありません");
    expect(markdown).not.toContain("specdojo:old-sample");
  });

  it.each([
    ["ja", "読めない個票が 1 件あり"],
    ["en", "1 ticket cannot be read"],
  ] as const)("names the tickets it cannot read and shows the rest (%s)", (locale, expected) => {
    writeDashboardFixture(root, { config: { output_locale: locale } });
    writeFileSync(join(root, "register/pjr-bad1-topic.md"), `---\n${BROKEN_YAML}---\n`, "utf8");

    const markdown = build()["dashboard.md"]!;

    for (const number of [1, 2, 7]) {
      expect(section(markdown, number)).toContain(expected);
      expect(section(markdown, number)).toContain("`register/pjr-bad1-topic.md`");
    }
    expect(section(markdown, 1)).toContain("PJR-REV1");
    expect(section(markdown, 2)).toContain("PJR-DAY1");
  });

  it.each([
    ["ja", "登録簿を読めない", "- ありません"],
    ["en", "The register cannot be read", "- None"],
  ] as const)(
    "does not say there is nothing to do when the register cannot be read (%s)",
    (output_locale, expected, none) => {
      writeDashboardFixture(root, { config: { output_locale } });
      rmSync(join(root, "register"), { recursive: true });
      writeFileSync(join(root, "register"), "not a directory\n", "utf8");
      process.chdir(root);

      const markdown = buildDashboardMarkdown(
        resolveDashboardPaths({ project: DASHBOARD_FIXTURE_PROJECT }),
      );

      for (const number of [1, 2, 3, 4, 7]) {
        expect(section(markdown, number)).toContain(expected);
        expect(section(markdown, number).split("\n")).not.toContain(none);
      }
    },
  );
});

// root は権限を外したファイルも読めるため、読めない状態は壊れた中身か、種類の違う置き場で作る。
describe("action-required records that cannot be read", () => {
  const LOCALES = [
    { locale: "ja", notice: "読めない記録が 1 件あり", unread: "読めない", none: "- ありません" },
    { locale: "en", notice: "1 record cannot be read", unread: "cannot be read", none: "- None" },
  ] as const;
  const RECORDS = [
    "execution/generated/ready.json",
    "execution/generated/state.json",
    "schedule/sch-track-demo.yaml",
    "catalog/dct-cart.yaml",
  ];
  const firstSection = (markdown: string): string =>
    markdown.split(/^## /mu).find((part) => part.startsWith("1. ")) ?? "";
  const buildFirst = (): string => firstSection(build()["dashboard.md"]!);
  const breakRecord = (path: string, text = "{ broken: ["): void => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text, "utf8");
  };

  describe.each(LOCALES)("in $locale", ({ locale, notice, unread, none }) => {
    it.each(RECORDS)("names %s instead of saying there is nothing to do", (path) => {
      writeDashboardFixture(root, { empty: true, config: { output_locale: locale } });
      breakRecord(path);

      const markdown = buildFirst();

      expect(markdown).toContain(notice);
      expect(markdown).toContain(`  - \`${path}\`: `);
      expect(markdown.split("\n")).not.toContain(none);
    });

    it("says there is nothing to do when the records do not exist yet", () => {
      writeDashboardFixture(root, { empty: true, config: { output_locale: locale } });

      const markdown = buildFirst();

      expect(markdown.split("\n")).toContain(none);
      expect(markdown).not.toContain(unread);
    });
  });

  it.each([...RECORDS, "register/events/pjr-wat1.yaml"])(
    "keeps the rows of the other records when %s is broken",
    (path) => {
      writeDashboardFixture(root);
      breakRecord(path);

      const markdown = buildFirst();

      expect(markdown).toContain(`  - \`${path}\`: `);
      for (const id of ["PJR-REV1", "PJR-DEC1", "PJR-QST1", "PJR-WAT1", "PJR-WAT2"]) {
        expect(markdown).toContain(id);
      }
      expect(markdown.includes("T-DEMO-stock-020")).toBe(!path.endsWith("ready.json"));
      expect(markdown.includes("T-DEMO-ship-010")).toBe(!path.endsWith("state.json"));
    },
  );

  it.each([
    ["a task without a state", '{"tasks":{"T-BAD":null,"T-OK":{"state":"doing"}}}', true],
    ["no tasks", "{}", false],
  ])("reports state.json with %s", (_label, text, hasRow) => {
    writeDashboardFixture(root);
    breakRecord("execution/generated/state.json", text);

    const markdown = buildFirst();

    expect(markdown).toContain("  - `execution/generated/state.json`: ");
    expect(markdown.includes("| `T-OK` |")).toBe(hasRow);
  });

  it("reports an empty ticket", () => {
    writeDashboardFixture(root, { empty: true });
    breakRecord("register/pjr-emp1-topic.md", "");

    const markdown = buildFirst();

    expect(markdown).toContain("`register/pjr-emp1-topic.md`");
    expect(markdown.split("\n")).not.toContain("- ありません");
  });

  it("keeps the tickets when the register index cannot be read", () => {
    writeDashboardFixture(root);
    mkdirSync(join(root, "register/pjr-index.md"));

    const markdown = build()["dashboard.md"]!;

    expect(firstSection(markdown)).toContain("  - `register/pjr-index.md`: ");
    expect(firstSection(markdown)).toContain("PJR-REV1");
    expect(markdown).toContain("PJR-DAY1");
  });

  it.each([
    ["ja", "読めない記録があるため、検出していない"],
    ["en", "Not checked, because a record cannot be read"],
  ] as const)("does not propose catalogs when one cannot be read (%s)", (output_locale, notice) => {
    writeDashboardFixture(root, { config: { output_locale } });
    breakRecord("catalog/dct-cart.yaml");

    const page = build()["catalog-scaffold.md"]!;

    expect(page).toContain(notice);
    expect(page).not.toContain("catalog scaffold --domain");
  });

  it("names run records that cannot be read and keeps generating", () => {
    writeDashboardFixture(root);
    rmSync(join(root, "execution/runs"), { recursive: true });
    breakRecord("execution/runs", "not a directory\n");

    const files = build();

    expect(firstSection(files["dashboard.md"]!)).toContain("  - `execution/runs`: ");
    expect(firstSection(files["dashboard.md"]!)).toContain("PJR-REV1");
    expect(files["exec-records.md"]).toContain("  - `execution/runs`: ");
  });

  it.skipIf(process.getuid?.() === 0 || process.platform === "win32")(
    "keeps the other tickets when one ticket file cannot be opened",
    () => {
      writeDashboardFixture(root);
      chmodSync(join(root, "register/pjr-dec1-topic.md"), 0o000);

      const markdown = buildFirst();

      expect(markdown).toContain("`register/pjr-dec1-topic.md`");
      expect(markdown).toContain("PJR-REV1");
    },
  );
});

describe("dashboard messages outside a normal project", () => {
  const STALE_REPORT: TraceStaleReport = {
    checked: 1,
    stale: [
      {
        path: "docs/cart.md",
        localId: "cart",
        baseline: { recorded_at: "2026-12-01T00:00:00.000Z", method: "grade" },
        evidence: [{ path: "src/cart.ts", change: "changed", commits: [] }],
      },
    ],
    noBaseline: [],
    notCreated: [],
    unavailable: [],
    skippedCatalogs: [],
  };

  it.each([
    {
      locale: undefined,
      header: "| 成果物 | 記録の時刻 | 手段 | 変わった根拠 |",
      failure: "- 取得できなかった: `trace requires .specdojo/specdojo.config.json`",
    },
    {
      locale: "en" as const,
      header: "| Deliverable | Recorded at | Method | Changed evidence |",
      failure: "- Could not be determined: `trace requires .specdojo/specdojo.config.json`",
    },
  ])("shows changed evidence in $locale", ({ locale, header, failure }) => {
    const lines = renderTraceStaleLines({ projectId: "test", report: STALE_REPORT, locale });
    const failed = renderTraceStaleLines({ projectId: "test", rootDir: root, locale });

    expect(lines).toContain(header);
    expect(failed).toContain(failure);
  });

  function buildBroken(locale?: OutputLocale): string {
    const register = join(root, "register");
    const generated = join(root, "execution", "generated");
    const routines = join(root, "routines");
    for (const directory of [register, generated, routines]) {
      mkdirSync(directory, { recursive: true });
    }
    writeFileSync(join(generated, "state.json"), "{", "utf8");
    writeFileSync(join(routines, "rtn-off.yaml"), "id: rtn-off\nenabled: false\n", "utf8");
    return buildDashboardMarkdown({
      projectId: "test",
      projectPath: root,
      repoRoot: root,
      timelinePath: join(root, "timeline"),
      registerPath: register,
      routinesPath: routines,
      executionGeneratedPath: generated,
      ...(locale ? { locale } : {}),
    });
  }

  it.each([
    {
      locale: undefined,
      expected: [
        "- 直近 24 時間に失敗した routine はありません。",
        "- 次に動くもの: 予定なし",
        "- Schedule の集計に失敗しました。",
        "（該当項目なし）",
      ],
    },
    {
      locale: "en" as const,
      expected: [
        "- No routine failed in the last 24 hours.",
        "- Next run: nothing scheduled",
        "- Failed to aggregate the schedule.",
        "(No matching items)",
      ],
    },
  ])("reports unreadable state in $locale", ({ locale, expected }) => {
    const lines = buildBroken(locale).split("\n");

    for (const line of expected) expect(lines).toContain(line);
  });
});
