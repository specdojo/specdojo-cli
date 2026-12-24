import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerYamlPagesCommands } from "../../../src/docs/yaml-pages-command.js";
import { yamlPageRelPath, YAML_PAGE_MARKER } from "../../../src/docs/yaml-pages.js";
import { YAML_PAGES_LOCALE_FIXTURE } from "../../helpers/yaml-pages-locale-fixture.js";

const GOLDEN = "../../fixtures/yaml-pages-locale";
const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/u;
const SOURCES = Object.keys(YAML_PAGES_LOCALE_FIXTURE).map((name) => `docs/ja/${name}`);

let root: string;
let previousDirectory: string;
let previousExitCode: typeof process.exitCode;

function write(path: string, text: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text, "utf8");
}

beforeEach(() => {
  previousDirectory = process.cwd();
  previousExitCode = process.exitCode;
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-yaml-pages-locale-")));
  vi.stubEnv("SPECDOJO_PROJECT", "");
  for (const [name, text] of Object.entries(YAML_PAGES_LOCALE_FIXTURE)) {
    write(`docs/ja/${name}`, text);
  }
});

afterEach(() => {
  process.chdir(previousDirectory);
  process.exitCode = previousExitCode;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

async function build(config: Record<string, unknown> = {}): Promise<string> {
  write(".specdojo/specdojo.config.json", JSON.stringify({ version: 1, ...config, projects: {} }));
  process.chdir(root);
  const shown: string[] = [];
  const stdout = vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    shown.push(String(chunk));
    return true;
  });
  try {
    const program = new Command();
    registerYamlPagesCommands(program);
    await program.parseAsync(["yaml-pages", "build"], { from: "user" });
  } finally {
    stdout.mockRestore();
  }
  expect(shown.join("")).toBe(
    `Generated YAML pages: ${SOURCES.length} written, 0 unchanged, 0 skipped\n`,
  );
  return SOURCES.map((source) => {
    const page = readFileSync(join(root, yamlPageRelPath(source)), "utf8");
    expect(page).toContain(YAML_PAGE_MARKER);
    return `===== ${source}\n${page}`;
  }).join("\n");
}

// ja.snap は、文を表へ移す前の実装で作った。日本語の文面を意図して変えるとき以外は作り直さない。
describe("YAML page language", () => {
  it("keeps the Japanese pages when no language is set", async () => {
    await expect(await build()).toMatchFileSnapshot(`${GOLDEN}/ja.snap`);
  });

  it("does not follow kata_locale", async () => {
    await expect(await build({ kata_locale: "en" })).toMatchFileSnapshot(`${GOLDEN}/ja.snap`);
  });

  it("leaves no Japanese text in the English pages", async () => {
    const pages = await build({ output_locale: "en" });

    expect(pages.split("\n").filter((line) => JAPANESE_RE.test(line))).toEqual([]);
    await expect(pages).toMatchFileSnapshot(`${GOLDEN}/en.snap`);
  });

  it("rebuilds the pages of one language over those of the other", async () => {
    const english = await build({ output_locale: "en" });
    const japanese = await build();

    await expect(japanese).toMatchFileSnapshot(`${GOLDEN}/ja.snap`);
    expect(await build({ output_locale: "en" })).toBe(english);
  });
});
