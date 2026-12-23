import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildDashboard, buildDashboardMarkdown } from "../../../src/dashboard/dashboard.js";
import { renderTraceStaleLines } from "../../../src/dashboard/trace-stale.js";
import type { OutputLocale } from "../../../src/shared/output-locale.js";
import type { TraceStaleReport } from "../../../src/trace/stale.js";
import {
  DASHBOARD_FIXTURE_NOW,
  DASHBOARD_FIXTURE_OUTPUT,
  DASHBOARD_FIXTURE_PROJECT,
  writeDashboardFixture,
} from "../../helpers/dashboard-locale-fixture.js";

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
      readFileSync(join(root, DASHBOARD_FIXTURE_OUTPUT, name), "utf8").replaceAll(root, "<root>"),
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
