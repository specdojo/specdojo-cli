import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerTemplateRoots } from "../../../src/register/core.js";
import { setRegisterInput } from "../../../src/register/input.js";
import { VALID_TYPES } from "../../../src/register/item.js";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { replaceTicketSection } from "../../../src/register/section.js";
import type { OutputLocale } from "../../../src/shared/output-locale.js";
import { resolveSpecdojoTemplatePath } from "../../../src/shared/template-resolution.js";

// 個票の雛形は output_locale で選ぶ（PJR-7SF1）。kata_locale には従わない。
const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/u;
const TEMPLATES = join(process.cwd(), "docs");
const originalCwd = process.cwd();

let root: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-register-locale-")));
  vi.stubEnv("SPECDOJO_PROJECT", "");
  vi.stubEnv("SPECDOJO_ACTOR", "");
});

afterEach(() => {
  process.chdir(originalCwd);
  process.exitCode = undefined;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

function configure(settings: { output_locale?: OutputLocale; kata_locale?: OutputLocale }): void {
  mkdirSync(join(root, ".specdojo"), { recursive: true });
  mkdirSync(join(root, "register"), { recursive: true });
  writeFileSync(
    join(root, ".specdojo/specdojo.config.json"),
    JSON.stringify({
      version: 1,
      ...settings,
      projects: { "prj-0001": { execution_path: "execution", project_register_path: "register" } },
    }),
  );
  process.chdir(root);
}

function clearExitCode(): void {
  process.exitCode = undefined;
}

/** `register` を実行し、エラーの表示を返す（成功なら空）。 */
async function register(...args: string[]): Promise<string> {
  clearExitCode();
  let errors = "";
  vi.spyOn(process.stdout, "write").mockReturnValue(true);
  vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
    errors += String(chunk);
    return true;
  });
  const program = new Command().exitOverride();
  registerRegisterCommands(program);
  const [command, ...rest] = args;
  await program.parseAsync(["register", command!, "--project", "prj-0001", ...rest], {
    from: "user",
  });
  return process.exitCode ? errors || `exit ${process.exitCode}` : "";
}

async function add(id: string, type: string, ...args: string[]): Promise<void> {
  const typeArgs = type === "epic" ? ["--track", id.toLowerCase()] : [];
  expect(
    await register(
      ...["add", "--id", id, "--type", type, "--title", "Sample", "--topic", "sample"],
      ...typeArgs,
      ...args,
    ),
  ).toBe("");
}

function readTicket(id: string): string {
  const name = readdirSync(join(root, "register")).find((entry) =>
    entry.startsWith(`${id.toLowerCase()}-`),
  );
  return readFileSync(join(root, "register", name!), "utf8");
}

function sectionTitles(content: string): string[] {
  return [...content.matchAll(/^## (?:\d+\. )?(.+)$/gmu)].map((match) => match[1]!);
}

function template(locale: OutputLocale, type: string): string {
  return readFileSync(
    join(TEMPLATES, locale, `specdojo/templates/pjr-${type}-template.md`),
    "utf8",
  );
}

function sectionFile(name: string, body: string): string {
  const path = join(root, name);
  writeFileSync(path, body);
  return path;
}

describe("register ticket template language", () => {
  it.each(VALID_TYPES)("creates a %s from the English template", async (type) => {
    configure({ output_locale: "en" });

    await add("PJR-AB12", type);

    const content = readTicket("PJR-AB12");
    expect(sectionTitles(content)).toEqual(sectionTitles(template("en", type)));
    expect(content).toContain("# PJR-AB12 Sample\n");
    expect(content).not.toContain("translated_from");
    expect(content.split("\n").filter((line) => JAPANESE_RE.test(line))).toEqual([]);
  });

  it.each(VALID_TYPES)("keeps the Japanese %s for ja and without the setting", async (type) => {
    configure({ kata_locale: "en" });
    await add("PJR-AB12", type);
    configure({ output_locale: "ja" });
    await add("PJR-AB13", type);

    for (const id of ["PJR-AB12", "PJR-AB13"]) {
      expect(sectionTitles(readTicket(id))).toEqual(sectionTitles(template("ja", type)));
    }
  });

  it("selects the template from output_locale, not from kata_locale", () => {
    configure({ kata_locale: "en" });
    for (const locale of ["ja", "en"]) {
      const directory = join(root, `docs/${locale}/specdojo/templates`);
      mkdirSync(directory, { recursive: true });
      writeFileSync(join(directory, "pjr-todo-template.md"), `# ${locale}\n`);
    }
    const roots = { repositoryRoot: root, packageRoot: root };
    const resolve = (locale?: OutputLocale): string =>
      readFileSync(
        resolveSpecdojoTemplatePath("pjr-todo-template.md", {
          ...roots,
          ...registerTemplateRoots(locale),
        }),
        "utf8",
      );

    expect(resolve()).toBe("# ja\n");
    expect(resolve("ja")).toBe("# ja\n");
    expect(resolve("en")).toBe("# en\n");
  });
});

describe("sections of English and Japanese tickets", () => {
  it.each(VALID_TYPES)("finds every section of a %s by either name", (type) => {
    const japanese = template("ja", type);
    const english = template("en", type);
    const names = sectionTitles(japanese).map(
      (name, index) => [name, sectionTitles(english)[index]!] as const,
    );

    expect(names).toHaveLength(sectionTitles(english).length);
    for (const [ja, en] of names) {
      expect(replaceTicketSection(english, ja, "filled")).toEqual(
        replaceTicketSection(english, en, "filled"),
      );
      expect(replaceTicketSection(japanese, en, "filled")).toEqual(
        replaceTicketSection(japanese, ja, "filled"),
      );
    }
  });

  it("adds the inputs section in the language of the ticket, whatever the setting is", async () => {
    configure({ output_locale: "en" });
    await add("PJR-AB12", "decision", "--input", "First premise");
    configure({ output_locale: "ja" });
    await add("PJR-AB13", "decision", "--input", "First premise");

    // 設定と違う言語の個票にも、その個票の言語で足す。
    await add("PJR-AB14", "note");
    configure({ output_locale: "en" });
    expect(await register("update", "--id", "PJR-AB14", "--input", "Later")).toBe("");

    expect(readTicket("PJR-AB12")).toContain("## 2. Inputs\n\n- First premise\n");
    expect(readTicket("PJR-AB12")).toContain("## 3. Options considered\n");
    expect(readTicket("PJR-AB13")).toContain("## 2. 入力\n\n- First premise\n");
    expect(readTicket("PJR-AB14")).toContain("## 2. 入力\n\n- Later\n");
    expect(sectionTitles(readTicket("PJR-AB14"))).not.toContain("Inputs");
  });

  it("uses the Japanese heading when the ticket has no known section", () => {
    expect(setRegisterInput("# PJR-AB12 Sample\n", ["A"])).toContain("## 1. 入力\n");
  });

  it.each(["ja", "en"] as const)(
    "fills, updates and closes tickets of both languages (output_locale: %s)",
    async (locale) => {
      const languages = [
        { id: "PJR-AB12", ticket: "en", done: "完了条件", results: "対応結果" },
        { id: "PJR-AB13", ticket: "ja", done: "Done criteria", results: "Results" },
      ] as const;
      const done = sectionFile("done.md", "- It works\n");
      const results = sectionFile("results.md", "Finished.\n");
      for (const { id, ticket, done: name } of languages) {
        configure({ output_locale: ticket });
        await add(id, "todo", "--input", "Premise", "--section", name, "--section-file", done);
      }
      const titles = languages.map(({ id }) => sectionTitles(readTicket(id)));
      configure({ output_locale: locale });

      for (const { id, results: name } of languages) {
        // 雛形の作業内容の行に `_TODO_` が残る間は、どちらの言語の個票も close できない。
        expect(await register("close", "--id", id)).toContain("still contains _TODO_");
        const row = ["--work-row", "1", "--work-title", "Build", "--work-owner", "DEV"];
        expect(await register("update", "--id", id, ...row)).toBe("");
        expect(await register("close", "--id", id)).toContain(`Cannot close ${id}`);
        expect(
          await register("update", "--id", id, "--work-row", "1", "--work-status", "done"),
        ).toBe("");
        expect(
          await register("update", "--id", id, "--work-add", "Ship", "--work-memo", "Later"),
        ).toBe("");
        expect(
          await register("update", "--id", id, "--section", name, "--section-file", results),
        ).toBe("");
        expect(await register("update", "--id", id, "--section", name, "--append", "More.")).toBe(
          "",
        );
        expect(await register("close", "--id", id)).toBe("");
      }
      expect(await register("build")).toBe("");

      languages.forEach(({ id }, index) => {
        const content = readTicket(id);
        expect(sectionTitles(content)).toEqual(titles[index]);
        expect(content).toContain("- Premise\n");
        expect(content).toContain("- It works\n");
        expect(content).toContain("Finished.\n\nMore.\n");
        expect(content).toMatch(/\| 1 +\| Build +\| DEV +\| done/u);
        expect(content).toMatch(/\| 2 +\| Ship +\| - +\| open/u);
        expect(content).toContain("item_status: done");
      });
    },
  );

  it.each([
    { decision: "決定内容", approval: "承認" },
    { decision: "Decision", approval: "Approval" },
  ])("fills $decision and $approval of an English decision and closes it", async (names) => {
    configure({ output_locale: "en" });
    const decision = sectionFile("decision.md", "Use A.\n");
    const approval = sectionFile("approval.md", "Approved by the PO.\n");
    await add("PJR-AB12", "decision");

    expect(
      await register(
        ...["update", "--id", "PJR-AB12", "--section", names.decision, "--section-file", decision],
        ...["--section", names.approval, "--section-file", approval],
      ),
    ).toBe("");
    expect(await register("close", "--id", "PJR-AB12")).toBe("");

    const content = readTicket("PJR-AB12");
    expect(content).toContain("## 3. Decision\n\nUse A.\n");
    expect(content).toContain("## 5. Approval\n\nApproved by the PO.\n");
    expect(content).toContain("item_status: decided");
  });

  it.each([
    ["進行中", "判断待ち"],
    ["In progress", "Awaiting decisions"],
  ])("updates %s and %s of an English handoff", async (inProgress, pending) => {
    configure({ output_locale: "en" });
    const body = sectionFile("body.md", "- PJR-AB13\n");
    await add("PJR-AB12", "handoff", "--section", inProgress, "--section-file", body);

    expect(
      await register(
        ...["update", "--id", "PJR-AB12", "--section", pending, "--section-file", body],
      ),
    ).toBe("");

    const content = readTicket("PJR-AB12");
    expect(content).toContain("## 3. In progress\n\n- PJR-AB13\n");
    expect(content).toContain("## 4. Awaiting decisions\n\n- PJR-AB13\n");
  });
});
