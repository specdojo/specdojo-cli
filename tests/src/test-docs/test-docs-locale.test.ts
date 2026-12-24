import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OutputLocale } from "../../../src/shared/output-locale.js";
import { parseJsonInput } from "../../../src/test-docs/cbt/json-input.js";
import { registerTestDocsCommands } from "../../../src/test-docs/command.js";
import {
  breakLegacyIndex,
  CBT_MISTAKES,
  putFile,
  removeOutput,
  writeCbtMistake,
  writeCbtProject,
  writeEmptyLegacyProject,
  writeHandwrittenLegacyProject,
  writeLegacyProject,
  writeMinimalCbtProject,
  writeUnmetCbtProject,
} from "../../helpers/test-docs-locale-fixture.js";
import { maskRoot } from "../../helpers/mask-root.js";

const GOLDEN = "../../fixtures/test-docs-locale";

let root: string;
let previousDirectory: string;
let previousExitCode: typeof process.exitCode;

beforeEach(() => {
  previousDirectory = process.cwd();
  previousExitCode = process.exitCode;
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-test-docs-locale-")));
});

afterEach(() => {
  process.chdir(previousDirectory);
  process.exitCode = previousExitCode;
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

const read = (path: string): string => readFileSync(join(root, path), "utf8");

function setLocale(locale: OutputLocale | undefined, extra: Record<string, unknown> = {}): void {
  putFile(
    root,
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
async function generate(config: string): Promise<string> {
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
    registerTestDocsCommands(program);
    await program.parseAsync(["test-docs", "generate", "--config", config], { from: "user" });
  } finally {
    stdout.mockRestore();
    stderr.mockRestore();
  }
  return `${maskRoot(shown.join(""), root)}exit ${process.exitCode}\n`;
}

function withFiles(shown: string, files: string[]): string {
  return [shown, ...files.map((file) => `===== ${file}\n${read(file)}`)].join("\n");
}

const CBT_MARKDOWN = "reports/cbt/cbt-report.md";
const CBT_JSON = "reports/cbt/cbt-report.json";

async function runCbt(): Promise<string> {
  return withFiles(await generate("cbt.yaml"), [CBT_MARKDOWN, CBT_JSON]);
}

const LEGACY_FILES = [
  "docs/atc/atc-cash-sale.md",
  "docs/atc/atc-empty.md",
  "docs/utc/utc-checkout.md",
  "docs/perf/perf-load.md",
  "docs/trace.md",
];

async function runLegacy(files = LEGACY_FILES): Promise<string> {
  return withFiles(await generate("test-docs.yaml"), files);
}

async function runMistakes(language: OutputLocale): Promise<string> {
  const shown: string[] = [];
  for (const name of Object.keys(CBT_MISTAKES)) {
    writeCbtProject(root, language);
    writeCbtMistake(root, language, name, read);
    removeOutput(root);
    shown.push(`${name}\n${await generate("cbt.yaml")}`);
    expect(existsSync(join(root, "reports/cbt")), name).toBe(false);
  }
  return shown.join("\n");
}

// ja-*.snap は、文を表へ移す前の実装で作った。日本語の文面を意図して変えるとき以外は作り直さない。
describe("test-docs generate in Japanese", () => {
  it("keeps the CBT report", async () => {
    writeCbtProject(root, "ja");

    await expect(await runCbt()).toMatchFileSnapshot(`${GOLDEN}/ja-cbt.snap`);
  });

  it("keeps the CBT report with empty tables", async () => {
    writeMinimalCbtProject(root, "ja");

    await expect(await runCbt()).toMatchFileSnapshot(`${GOLDEN}/ja-cbt-minimal.snap`);
  });

  it("keeps the CBT report with unmet requirements and no smoke suite", async () => {
    writeUnmetCbtProject(root, "ja");

    await expect(await runCbt()).toMatchFileSnapshot(`${GOLDEN}/ja-cbt-unmet.snap`);
  });

  it("keeps the handwritten sections of the legacy documents", async () => {
    writeHandwrittenLegacyProject(root, "ja");

    await expect(await runLegacy()).toMatchFileSnapshot(`${GOLDEN}/ja-legacy-handwritten.snap`);
  });

  it("keeps the CBT errors", async () => {
    await expect(await runMistakes("ja")).toMatchFileSnapshot(`${GOLDEN}/ja-cbt-errors.snap`);
  });

  it("keeps the legacy documents and trace", async () => {
    writeLegacyProject(root, "ja");

    await expect(await runLegacy()).toMatchFileSnapshot(`${GOLDEN}/ja-legacy.snap`);
  });

  it("keeps the empty legacy documents and trace", async () => {
    writeEmptyLegacyProject(root);

    const output = await runLegacy(["docs/stc/stc-none.md", "docs/trace.md"]);

    await expect(output).toMatchFileSnapshot(`${GOLDEN}/ja-legacy-empty.snap`);
  });

  it("keeps the legacy error", async () => {
    writeLegacyProject(root, "ja");
    breakLegacyIndex(root, "ja");

    await expect(await generate("test-docs.yaml")).toMatchFileSnapshot(
      `${GOLDEN}/ja-legacy-error.snap`,
    );
  });

  it("does not follow kata_locale", async () => {
    setLocale(undefined, { kata_locale: "en" });
    writeLegacyProject(root, "ja");

    await expect(await runLegacy()).toMatchFileSnapshot(`${GOLDEN}/ja-legacy.snap`);
  });
});

const JAPANESE = /[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/u;

// 日本語の残った行だけを示す。
function expectEnglish(text: string): void {
  expect(text.split("\n").filter((line) => JAPANESE.test(line))).toEqual([]);
}

describe("test-docs generate with output_locale en", () => {
  beforeEach(() => setLocale("en"));

  it.each([
    ["cbt", writeCbtProject],
    ["cbt-minimal", writeMinimalCbtProject],
    ["cbt-unmet", writeUnmetCbtProject],
  ])("writes the %s report without fixed Japanese text", async (name, write) => {
    write(root, "en");

    const output = await runCbt();

    expectEnglish(output);
    parseJsonInput(read(CBT_JSON), CBT_JSON, "cbt-report.schema.yaml");
    await expect(output).toMatchFileSnapshot(`${GOLDEN}/en-${name}.snap`);
  });

  it("shows the CBT errors in English", async () => {
    const output = await runMistakes("en");

    expectEnglish(output);
    await expect(output).toMatchFileSnapshot(`${GOLDEN}/en-cbt-errors.snap`);
  });

  it.each([
    ["legacy", writeLegacyProject, LEGACY_FILES],
    ["legacy-handwritten", writeHandwrittenLegacyProject, LEGACY_FILES],
    ["legacy-empty", writeEmptyLegacyProject, ["docs/stc/stc-none.md", "docs/trace.md"]],
  ])("writes the %s documents without fixed Japanese text", async (name, write, files) => {
    write(root, "en");

    const output = await runLegacy(files);

    expectEnglish(output);
    await expect(output).toMatchFileSnapshot(`${GOLDEN}/en-${name}.snap`);
  });

  it("shows the legacy error in English", async () => {
    writeLegacyProject(root, "en");
    breakLegacyIndex(root, "en");

    const output = await generate("test-docs.yaml");

    expectEnglish(output);
    await expect(output).toMatchFileSnapshot(`${GOLDEN}/en-legacy-error.snap`);
  });
});

// 入力の文書のハッシュは、書かれた言語で変わる。
function reportText(): string {
  return read(CBT_MARKDOWN).replace(/\b[0-9a-f]{64}\b/g, "<sha256>");
}

// 表の桁そろえと、対象の表から写したセルの中の区切りは、書かれた言語で変わる。
function squash(text: string): string {
  return text.replace(/、|, /g, ",").replace(/ +/g, " ").replace(/-{3,}/g, "---");
}

describe.each([
  { written: "ja", locale: "en" },
  { written: "en", locale: "ja" },
] as const)("test-docs generate from $written documents in $locale", ({ written, locale }) => {
  beforeEach(() => setLocale(locale));

  it.each([
    ["cbt", writeCbtProject],
    ["cbt-minimal", writeMinimalCbtProject],
    ["cbt-unmet", writeUnmetCbtProject],
  ])("writes the same %s report as from %s documents", async (_name, write) => {
    write(root, locale);
    const shown = await generate("cbt.yaml");
    const report = reportText();
    write(root, written);

    expect(await generate("cbt.yaml")).toBe(shown);
    expect(reportText()).toBe(report);
    parseJsonInput(read(CBT_JSON), CBT_JSON, "cbt-report.schema.yaml");
  });

  it("matches fixed stages written in different languages in the config and the documents", async () => {
    writeCbtProject(root, locale);
    await generate("cbt.yaml");
    const report = reportText();
    const config = read("cbt.yaml");
    writeCbtProject(root, written);
    putFile(root, "cbt.yaml", config);
    await generate("cbt.yaml");

    expect(reportText()).toBe(report);
  });

  it("rewrites the legacy documents of the other language", async () => {
    writeLegacyProject(root, locale);
    const expected = await runLegacy();
    rmSync(join(root, "docs"), { recursive: true });
    writeLegacyProject(root, written);
    setLocale(written);
    await generate("test-docs.yaml");
    setLocale(locale);

    expect(squash(await runLegacy())).toBe(squash(expected));
  });

  it("keeps the sections and cases that a person wrote in the other language", async () => {
    writeHandwrittenLegacyProject(root, written);
    const before = {
      cases: read("docs/atc/atc-cash-sale.md").split("\n").slice(4).join("\n").trim(),
      gaps: read("docs/trace.md").split("\n").slice(8, 11).join("\n"),
    };

    await runLegacy();
    const catalog = read("docs/atc/atc-cash-sale.md");
    const trace = read("docs/trace.md");

    expect(squash(catalog)).toContain(squash(before.cases));
    expect(catalog.match(/manual-010/g)?.length).toBeGreaterThan(1);
    expect(trace).toContain("Sales only.");
    expect(squash(trace)).toContain(squash(before.gaps));
    expect(trace).toContain("- First version");
    expect(await runLegacy()).toContain(trace);
  });
});
