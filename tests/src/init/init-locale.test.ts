import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { load } from "js-yaml";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  catalogDomainName,
  collectInitAnswers,
  runInit,
  type InitPrompter,
} from "../../../src/init/init.js";
import type { OutputLocale } from "../../../src/shared/output-locale.js";

const GOLDEN = "../../fixtures/init-locale";
const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/u;
const BASE = "docs/ja/projects/prj-1234";

let repo: string;
const originalCwd = process.cwd();

beforeEach(() => {
  repo = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-init-locale-")));
  mkdirSync(join(repo, ".git"));
  writeFileSync(join(repo, "package.json"), '{ "name": "fixture", "private": true }\n');
  process.chdir(repo);
});

afterEach(() => {
  process.chdir(originalCwd);
  process.exitCode = undefined;
  vi.restoreAllMocks();
  rmSync(repo, { recursive: true, force: true });
});

function writeConfig(outputLocale: string): void {
  mkdirSync(join(repo, ".specdojo"), { recursive: true });
  writeFileSync(
    join(repo, ".specdojo/specdojo.config.json"),
    JSON.stringify({ version: 1, output_locale: outputLocale, projects: {} }),
  );
}

function japaneseLines(text: string): string[] {
  return text.split("\n").filter((line) => JAPANESE_RE.test(line));
}

/** 画面の表示と、init が文を書く文書。 */
async function init(
  completeBootstrap: boolean,
  kataLocale?: string,
): Promise<Record<string, string>> {
  const shown: string[] = [];
  const capture = (chunk: string | Uint8Array): boolean => {
    shown.push(String(chunk));
    return true;
  };
  vi.spyOn(process.stdout, "write").mockImplementation(capture);
  vi.spyOn(process.stderr, "write").mockImplementation(capture);
  await runInit(
    {
      yes: true,
      project: "prj-1234",
      name: "Example",
      nickname: "alice",
      displayName: "Alice",
      provider: "none",
      catalog: "small",
      kataLocale,
    },
    { completeBootstrap },
  );
  const read = (path: string): string => readFileSync(join(repo, BASE, path), "utf8");
  return {
    screen: shown.join("").replaceAll(repo, "<root>"),
    members: read("030-project-management/pm-members.yaml"),
    catalog: read("010-deliverables-catalog/dct-index.yaml"),
    register: readdirSync(join(repo, BASE, "controls"), { recursive: true, encoding: "utf8" })
      .filter((path) => path.endsWith(".md"))
      .sort()
      .map((path) => read(join("controls", path)))
      .join("\n"),
    git: [".gitignore", ".gitattributes"]
      .map((path) => readFileSync(join(repo, path), "utf8"))
      .join("\n"),
  };
}

function prompterWith(answers: string[]): InitPrompter {
  return { question: async () => answers.shift() ?? "", close() {} };
}

// ja-*.snap は、文を表へ移す前の実装で作った。日本語の文面を意図して変えるとき以外は作り直さない。
describe("init language", () => {
  it("keeps the Japanese documents", async () => {
    const { members, catalog } = await init(false);

    await expect(members).toMatchFileSnapshot(`${GOLDEN}/ja-pm-members.snap`);
    await expect(catalog).toMatchFileSnapshot(`${GOLDEN}/ja-dct-index.snap`);
  });

  it("leaves no Japanese in English except the names taken from the catalog templates", async () => {
    writeConfig("en");

    const { screen, members, catalog, register, git } = await init(true);

    expect(japaneseLines(screen)).toEqual([]);
    expect(japaneseLines(git)).toEqual([]);
    expect(japaneseLines(members)).toEqual([]);
    expect(register).not.toBe("");
    expect(japaneseLines(register)).toEqual([]);
    expect(members).toContain("title: Example Human Member Roster");
    // 領域の表示名は、kata_locale（ここでは既定の ja）の dct-*-template.yaml の題名（データ）から取る。
    const { groups } = load(catalog) as {
      groups: { domains: { name: string }[] }[];
    };
    const names = groups.flatMap((group) => group.domains.map(({ name }) => name));
    const fixedText = names
      .sort((a, b) => b.length - a.length)
      .reduce((text, name) => text.replaceAll(name, "<name>"), catalog);
    expect(japaneseLines(fixedText)).toEqual([]);
    expect(catalog).toContain("title: Example Deliverables Catalog");
    expect(catalog).toContain("overview: Manages the deliverables for ");
  });

  it("leaves no Japanese in the catalogs when the kata language is also English", async () => {
    writeConfig("en");

    const { catalog } = await init(false, "en");

    expect(japaneseLines(catalog)).toEqual([]);
    const directory = join(repo, BASE, "010-deliverables-catalog");
    const files = readdirSync(directory).filter((file) => file.endsWith(".yaml"));
    expect(files.length).toBeGreaterThan(1);
    for (const file of files) {
      expect(japaneseLines(readFileSync(join(directory, file), "utf8")), file).toEqual([]);
    }
  });

  it("falls back to Japanese when the existing output_locale is invalid", async () => {
    writeConfig("fr");

    const { members } = await init(false);

    expect(members).toContain("title: Example メンバー名簿");
  });

  it.each([
    { locale: undefined, message: "yes/no で答えてください: later" },
    { locale: "en" as OutputLocale, message: "Answer yes or no: later" },
  ])("asks again in $locale and accepts both languages", async ({ locale, message }) => {
    const errors: string[] = [];
    vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
      errors.push(String(chunk));
      return true;
    });
    // project, name, kata の言語, register, nickname, display name, provider, exec, Dev Container, ...
    const answers = ["", "", "", "later", "いいえ", "", "", "none", "no", "no", "no", "はい", "no"];

    const collected = await collectInitAnswers(
      { project: "prj-1234" },
      prompterWith(answers),
      false,
      locale,
    );

    expect(errors.join("")).toBe(`${message}\n`);
    expect(collected).toMatchObject({ register: false, lefthook: true });
  });
});

describe("catalogDomainName", () => {
  it.each([
    ["成果物カタログ（業務モデル）", "業務モデル"],
    ["Deliverables Catalog: Business model", "Business model"],
    ["Deliverables Catalog (Business model)", "Business model"],
    ["Business model (draft)", "Business model (draft)"],
    [undefined, "business-model"],
    ["", "business-model"],
  ])("reads the name from %j", (title, expected) => {
    expect(
      catalogDomainName({ domain: "business-model", ...(title === undefined ? {} : { title }) }),
    ).toBe(expected);
  });
});
