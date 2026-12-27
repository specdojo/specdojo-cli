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
import { maskRoot } from "../../helpers/mask-root.js";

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

function readConfig(): Record<string, unknown> {
  return JSON.parse(readFileSync(join(repo, ".specdojo/specdojo.config.json"), "utf8")) as Record<
    string,
    unknown
  >;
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
    screen: maskRoot(shown.join(""), repo),
    members: read("030-project-management/pm-members.yaml"),
    roles: read("030-project-management/pm-roles.yaml"),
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
    const { members, roles, catalog } = await init(false);

    await expect(members).toMatchFileSnapshot(`${GOLDEN}/ja-pm-members.snap`);
    await expect(roles).toMatchFileSnapshot(`${GOLDEN}/ja-pm-roles.snap`);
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
    expect(members).toContain("title: 'Member Definition: Example'");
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

  it("writes both languages and English documents when English is chosen", async () => {
    const { screen, members, roles, register, git } = await init(false, "en");

    expect(readConfig()).toMatchObject({ kata_locale: "en", output_locale: "en" });
    expect(japaneseLines([screen, members, roles, register, git].join("\n"))).toEqual([]);
  });

  it("does not add output_locale when Japanese is chosen", async () => {
    await init(false);

    expect(readConfig()).toMatchObject({ kata_locale: "ja" });
    expect(readConfig()).not.toHaveProperty("output_locale");
  });

  it("carries the language from the first init to config init", async () => {
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    await runInit({ kataLocale: "en" }, { prompter: prompterWith(["codex", "alice"]) });
    expect(readConfig()).toEqual({
      version: 1,
      kata_locale: "en",
      output_locale: "en",
      projects: {},
    });

    const { members } = await init(true);

    expect(readConfig()).toMatchObject({ kata_locale: "en", output_locale: "en" });
    expect(members).toContain("title: 'Member Definition: Example'");
  });

  it("keeps the first config minimal when Japanese is chosen", async () => {
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);

    await runInit({}, { prompter: prompterWith(["ja", "codex", "alice"]) });

    expect(readConfig()).toEqual({ version: 1, projects: {} });
  });

  it.each([true, false])(
    "keeps the existing output_locale (completing the first init: %s)",
    async (completeBootstrap) => {
      writeConfig("ja");

      const { members } = await init(completeBootstrap, "en");

      expect(readConfig()).toMatchObject({ output_locale: "ja" });
      expect(members).toContain("title: 'メンバー定義: Example'");
    },
  );

  it("does not derive output_locale from an existing kata_locale", async () => {
    mkdirSync(join(repo, ".specdojo"), { recursive: true });
    writeFileSync(
      join(repo, ".specdojo/specdojo.config.json"),
      JSON.stringify({ version: 1, kata_locale: "en", projects: {} }),
    );

    await init(true);

    expect(readConfig()).toMatchObject({ kata_locale: "en" });
    expect(readConfig()).not.toHaveProperty("output_locale");
  });

  it("falls back to Japanese when the existing output_locale is invalid", async () => {
    writeConfig("fr");

    const { members } = await init(false);

    expect(members).toContain("title: 'メンバー定義: Example'");
  });

  it.each([
    { language: "ja", message: "yes/no で答えてください: later" },
    { language: "en", message: "Answer yes or no: later" },
  ])("asks again in $language and accepts both languages", async ({ language, message }) => {
    const errors: string[] = [];
    vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
      errors.push(String(chunk));
      return true;
    });
    // 言語, project, name, register, nickname, display name, provider, exec, Dev Container, ...
    const answers = [language, "", "", "later", "いいえ", "", "", "none"];
    answers.push("no", "no", "no", "はい", "no");

    const collected = await collectInitAnswers({ project: "prj-1234" }, prompterWith(answers));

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
