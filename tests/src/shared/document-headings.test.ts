import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { execMessageTexts, execTranslator } from "../../../src/exec/messages/index.js";
import {
  DOCUMENT_HEADINGS,
  documentHeading,
  documentHeadingPattern,
} from "../../../src/shared/document-headings.js";
import { OUTPUT_LOCALES, type OutputLocale } from "../../../src/shared/output-locale.js";

const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/u;
const directory = (locale: OutputLocale): string => `docs/${locale}/specdojo/exec-templates`;
const read = (locale: OutputLocale, name: string): string =>
  readFileSync(join(directory(locale), name), "utf8");
const templates = (locale: OutputLocale): string[] =>
  readdirSync(directory(locale)).filter((name) => name.endsWith("-template.md"));

type Heading = { level: number; number: string; title: string };

function headings(text: string): Heading[] {
  return [...text.matchAll(/^(#{2,3}) (\d+(?:\.\d+)*\. )?(.+)$/gmu)].map((match) => ({
    level: match[1]!.length,
    number: match[2] ?? "",
    title: match[3]!,
  }));
}

describe("headings of the exec templates", () => {
  it.each(OUTPUT_LOCALES)("are all in the table in %s", (locale) => {
    const known = new Set<string>(Object.values(DOCUMENT_HEADINGS).map((entry) => entry[locale]));
    const unknown = templates(locale).flatMap((name) =>
      headings(read(locale, name))
        .filter(({ title }) => !known.has(title))
        .map(({ title }) => `${name}: ${title}`),
    );

    expect(templates(locale).length).toBeGreaterThan(0);
    expect(unknown).toEqual([]);
  });

  it.each(templates("en"))("follow the Japanese template in %s", (name) => {
    expect(existsSync(join(directory("ja"), name))).toBe(true);
    const ja = read("ja", name);
    const en = read("en", name);
    const placeholders = (text: string): string[] =>
      [...new Set(text.match(/_[A-Z][A-Z_]*_/gu) ?? [])].sort();
    const lines = (text: string, pattern: RegExp): number =>
      text.split("\n").filter((line) => pattern.test(line)).length;

    const english = new Map<string, string>(
      Object.values(DOCUMENT_HEADINGS).map((entry) => [entry.ja, entry.en]),
    );
    expect(headings(en)).toEqual(
      headings(ja).map((heading) => ({ ...heading, title: english.get(heading.title) })),
    );
    expect(placeholders(en)).toEqual(placeholders(ja));
    for (const pattern of [/^# /u, /^- /u, /^\d+\. /u, /^\|/u, /^<!-- plan-essentials:/u])
      expect(lines(en, pattern), String(pattern)).toBe(lines(ja, pattern));
    expect(en.split("\n").filter((line) => JAPANESE_RE.test(line))).toEqual([]);
  });
});

describe("result guidance the runner reads back", () => {
  const todos = {
    "xer-template.md": ["result.todo.work", "result.todo.changedFiles", "result.todo.handoff"],
    "xer-condense-template.md": ["result.todo.handoffCondense"],
    "xrr-template.md": [
      "result.todo.gradeCheck",
      "result.todo.rationale",
      "result.todo.improvements",
      "result.todo.approachCheck",
    ],
  } as const;

  it.each(OUTPUT_LOCALES)("matches the templates in %s", (locale) => {
    for (const [name, keys] of Object.entries(todos)) {
      const text = read(locale, name);
      for (const key of keys) {
        expect(execMessageTexts(key)).toHaveLength(OUTPUT_LOCALES.length);
        expect(text).toContain(`_TODO_: ${execTranslator(locale)(key)}`);
      }
    }
  });
});

describe("documentHeadingPattern", () => {
  it("matches a heading in every language and nothing longer", () => {
    const pattern = new RegExp(`^${documentHeadingPattern("approach", "ticketInput")}$`, "u");

    for (const locale of OUTPUT_LOCALES) {
      expect(documentHeading("approach", locale)).toMatch(pattern);
      expect(documentHeading("ticketInput", locale)).toMatch(pattern);
    }
    expect("Approach and use of kata").not.toMatch(pattern);
  });
});
