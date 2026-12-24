import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OutputLocale } from "../../../src/shared/output-locale.js";
import { registerTraceCommands } from "../../../src/trace/command.js";
import { renderTraceStaleMarkdown } from "../../../src/trace/stale-report.js";
import type { TraceStaleReport } from "../../../src/trace/stale.js";
import {
  DASHBOARD_FIXTURE_NOW,
  DASHBOARD_FIXTURE_PROJECT,
  writeDashboardFixture,
} from "../../helpers/dashboard-locale-fixture.js";
import { maskRoot } from "../../helpers/mask-root.js";

const GOLDEN = "../../fixtures/trace-locale";
const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/u;
const OUT = "out/trace.md";
const LOCALES: OutputLocale[] = ["ja", "en"];

let root: string;
let previousDirectory: string;
let previousExitCode: typeof process.exitCode;

beforeEach(() => {
  previousDirectory = process.cwd();
  previousExitCode = process.exitCode;
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-trace-locale-")));
  vi.useFakeTimers({ now: DASHBOARD_FIXTURE_NOW, toFake: ["Date"] });
  vi.stubEnv("SPECDOJO_PROJECT", "");
});

afterEach(() => {
  process.chdir(previousDirectory);
  process.exitCode = previousExitCode;
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

function write(path: string, text: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text, "utf8");
}

function setLocale(locale: OutputLocale | undefined, extra: Record<string, unknown> = {}): void {
  write(
    ".specdojo/specdojo.config.json",
    JSON.stringify({
      version: 1,
      ...extra,
      ...(locale ? { output_locale: locale } : {}),
      projects: {},
    }),
  );
}

// 画面の表示と終了コード。
async function runTrace(args: string[]): Promise<string> {
  process.chdir(root);
  process.exitCode = 0;
  const shown: string[] = [];
  const capture = (chunk: string | Uint8Array): boolean => {
    shown.push(String(chunk));
    return true;
  };
  const stdout = vi.spyOn(process.stdout, "write").mockImplementation(capture);
  const stderr = vi.spyOn(process.stderr, "write").mockImplementation(capture);
  try {
    const program = new Command();
    registerTraceCommands(program);
    await program.parseAsync(["trace", ...args], { from: "user" });
  } finally {
    stdout.mockRestore();
    stderr.mockRestore();
  }
  return `${maskRoot(shown.join(""), root)}exit ${process.exitCode}\n`;
}

async function runSpecs(): Promise<string> {
  const shown = await runTrace(["specs", "--config", "trace.yaml"]);
  return `${shown}\n${readFileSync(join(root, OUT), "utf8")}`;
}

function spec(id: string, status: string, satisfies: string[], body: string): string {
  const relations =
    satisfies.length === 0
      ? ""
      : `  relations:\n    satisfies:\n${satisfies.map((entry) => `      - ${entry}\n`).join("")}`;
  return `---\nspecdojo:\n  id: ${id}\n  type: spec\n  status: ${status}\n${relations}---\n\n# ${id}\n\n${body}\n`;
}

const REQUIREMENTS = `---
specdojo:
  id: test:bac-sales
  type: spec
  status: draft
---

# Acceptance criteria

## 1. Criteria

### 1.1. BAC-01 Complete a cash sale

### 1.2. BAC-02 Reject a sale without stock

### 1.3. BAC-03 Keep the audit trail

### 1.4. BAC-04 Analyze sales
`;

// 章・列・検査の種別・ギャップの文をひととおり通す。データはすべて ASCII にする。
const SPEC_PROJECTS: Record<string, () => void> = {
  full: () => {
    write(
      "trace.yaml",
      `requirements:
  - path: req/bac-sales.md
    items: [BAC-01, BAC-02, BAC-03]
specs:
  - path: specs
    id_pattern: "^(sf|bes)-"
  - common/bes-audit.md
out: ${OUT}
context:
  Source version: "\`main\` at \`7c41e9d\`"
`,
    );
    write(
      "specs/sf-checkout.md",
      spec("test:sf-checkout", "ready", ["bac-sales"], "`@req:bac-sales:BAC-01`"),
    );
    write(
      "specs/bes-stock.md",
      spec(
        "test:bes-stock",
        "draft",
        ["test:bac-sales"],
        "`@req:bac-sales:BAC-01` `@req:bac-sales:BAC-02`\n\n_UNDECIDED_: retries\n\n_TODO_: limits",
      ),
    );
    write(
      "specs/bes-return.md",
      spec("test:bes-return", "ready", ["bac-sales"], "`@req:bac-sales:BAC-02`\n\n_TODO_: refunds"),
    );
    write("specs/sf-empty.md", spec("test:sf-empty", "draft", [], "Nothing declared"));
    write(
      "specs/sf-undeclared.md",
      spec("test:sf-undeclared", "ready", [], "`@req:bac-sales:BAC-01`"),
    );
    write(
      "specs/sf-document-only.md",
      spec("test:sf-document-only", "ready", ["bac-sales"], "No item"),
    );
    write(
      "specs/sf-outside.md",
      spec("test:sf-outside", "ready", ["bac-sales"], "`@req:bac-sales:BAC-04`"),
    );
    write(
      "common/bes-audit.md",
      spec("test:bes-audit", "ready", ["bac-sales", "bac-missing"], "`@req:bac-sales:BAC-09`"),
    );
  },
  satisfied: () => {
    write(
      "trace.yaml",
      `requirements:
  - path: req/bac-sales.md
specs:
  - specs
out: ${OUT}
title: Sales trace
status: ready
purpose: Review the sales requirements.
out_of_scope:
  - target: Analysis
    reason: Not decided yet
`,
    );
    write(
      "specs/sf-all.md",
      spec(
        "test:sf-all",
        "ready",
        ["bac-sales"],
        "`@req:bac-sales:BAC-01` `@req:bac-sales:BAC-02` `@req:bac-sales:BAC-03` `@req:bac-sales:BAC-04`",
      ),
    );
  },
  empty: () => {
    write(
      "trace.yaml",
      `requirements:\n  - path: req/bac-none.md\nspecs:\n  - specs\nout: ${OUT}\n`,
    );
    write("req/bac-none.md", spec("test:bac-none", "draft", [], "No items"));
    mkdirSync(join(root, "specs"), { recursive: true });
  },
};

function writeSpecProject(name: string): void {
  write("req/bac-sales.md", REQUIREMENTS);
  SPEC_PROJECTS[name]!();
}

function expectNoJapanese(text: string): void {
  expect(text.split("\n").filter((line) => JAPANESE_RE.test(line))).toEqual([]);
}

// ja-*.snap は、文を表へ移す前の実装で作った。日本語の文面を意図して変えるとき以外は作り直さない。
describe("trace specs language", () => {
  it.each(Object.keys(SPEC_PROJECTS))("keeps the Japanese output (%s)", async (name) => {
    writeSpecProject(name);

    await expect(await runSpecs()).toMatchFileSnapshot(`${GOLDEN}/ja-${name}.snap`);
  });

  it("does not follow kata_locale", async () => {
    setLocale(undefined, { kata_locale: "en" });
    writeSpecProject("full");

    await expect(await runSpecs()).toMatchFileSnapshot(`${GOLDEN}/ja-full.snap`);
  });

  it.each(Object.keys(SPEC_PROJECTS))("leaves no Japanese in English (%s)", async (name) => {
    setLocale("en");
    writeSpecProject(name);

    const output = await runSpecs();

    expectNoJapanese(output);
    await expect(output).toMatchFileSnapshot(`${GOLDEN}/en-${name}.snap`);
  });

  it.each([
    { from: "ja", to: "en" },
    { from: "en", to: "ja" },
  ] as const)("regenerates a $from document in $to", async ({ from, to }) => {
    setLocale(from);
    writeSpecProject("full");
    await runSpecs();
    setLocale(to);

    await expect(await runSpecs()).toMatchFileSnapshot(`${GOLDEN}/${to}-full.snap`);
  });
});

describe("trace specs guidance for handwritten sections", () => {
  function writeOut(sections: string): void {
    write(
      OUT,
      `---\nspecdojo:\n  id: trace\n  type: project\n  status: ready\n---\n\n# Trace\n\n${sections}`,
    );
  }

  const LEGACY =
    "## 1. 目的と適用範囲\n\nSales only.\n\n## 5. ギャップと対応方針\n\nEdit bes-audit.\n\n## 6. 変更履歴と更新ルール\n\n- First version\n";

  it.each(LOCALES)("stops in %s when legacy sections remain", async (locale) => {
    setLocale(locale);
    writeSpecProject("full");
    writeOut(LEGACY);

    const shown = await runTrace(["specs", "--config", "trace.yaml"]);

    await expect(shown).toMatchFileSnapshot(`${GOLDEN}/${locale}-handwritten.snap`);
    expect(readFileSync(join(root, OUT), "utf8")).toContain("Edit bes-audit.");
  });

  it.each(LOCALES)("keeps an English handwritten section when run in %s", async (locale) => {
    setLocale(locale);
    writeSpecProject("full");
    writeOut("## 1. Purpose and scope\n\nSales only.\n");

    const shown = await runTrace(["specs", "--config", "trace.yaml"]);

    expect(shown).toContain("Purpose and scope");
    expect(shown).toMatch(/exit 2\n$/);
    if (locale === "en") expectNoJapanese(shown);
  });
});

describe("trace stale morning report language", () => {
  const FULL: TraceStaleReport = {
    checked: 2,
    stale: [
      {
        path: "docs/cart.md",
        localId: "cart",
        baseline: { recorded_at: "2026-12-01T00:00:00.000Z", method: "grade" },
        evidence: [
          {
            path: "src/cart.ts",
            symbol: "total",
            change: "changed",
            commits: [{ hash: "abc1234", date: "2026-12-02T00:00:00Z", subject: "fix" }],
          },
          { path: "src/old.ts", change: "removed", commits: [] },
        ],
      },
    ],
    noBaseline: [{ path: "docs/a.md", localId: "a" }],
    notCreated: [{ path: "docs/b.md", localId: "b" }],
    unavailable: [{ path: "docs/c.md", localId: "c", message: "/repo/x `y`\nmissing" }],
    skippedCatalogs: [],
  };
  const EMPTY: TraceStaleReport = {
    checked: 0,
    stale: [],
    noBaseline: [],
    notCreated: [],
    unavailable: [],
    skippedCatalogs: [],
  };

  it.each(
    LOCALES.flatMap((locale) => [
      { locale, name: "full", report: FULL },
      { locale, name: "empty", report: EMPTY },
    ]),
  )("renders the $name report in $locale", async ({ locale, name, report }) => {
    const text = renderTraceStaleMarkdown({
      projectId: "test",
      report,
      generatedAt: "2026-12-03T00:00:00.000Z",
      rootDir: "/repo",
      ...(locale === "ja" ? {} : { locale }),
    });

    if (locale !== "ja") expectNoJapanese(text);
    await expect(text).toMatchFileSnapshot(`${GOLDEN}/${locale}-stale-${name}.snap`);
  });

  it.each([
    { locale: undefined, heading: "# 根拠が変わった文書 朝報告 2026-09-20" },
    { locale: "en" as const, heading: "# Documents whose evidence changed: 2026-09-20" },
  ])("writes the report of the command in $locale", async ({ locale, heading }) => {
    writeDashboardFixture(root, { config: locale ? { output_locale: locale } : {} });

    const shown = await runTrace(["stale", "--report", "--verbose"]);

    const directory = join(root, "execution/reports/trace-stale");
    expect(existsSync(directory)).toBe(true);
    const text = readFileSync(join(directory, readdirSync(directory)[0]!), "utf8");
    expect(text).toContain(heading);
    expect(text).toContain(`--project ${DASHBOARD_FIXTURE_PROJECT}`);
    expectNoJapanese(shown);
    if (locale === "en") expectNoJapanese(text);
  });
});
