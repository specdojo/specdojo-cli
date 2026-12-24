import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import {
  createTranslator,
  type PluralMessage,
  type TranslatedMessages,
} from "../../../src/shared/messages.js";
import { OUTPUT_LOCALES } from "../../../src/shared/output-locale.js";

type Table = Record<string, string | PluralMessage>;

const sourceRoot = join(process.cwd(), "src");
const features = readdirSync(sourceRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .filter((entry) => existsSync(join(sourceRoot, entry.name, "messages", "ja.ts")))
  .map((entry) => entry.name);

async function loadTable(feature: string, locale: string): Promise<Table> {
  const url = pathToFileURL(join(sourceRoot, feature, "messages", `${locale}.ts`)).href;
  const module = (await import(url)) as Record<string, Table>;
  return module[locale]!;
}

function placeholders(text: string): string[] {
  return [...new Set([...text.matchAll(/\{([A-Za-z]\w*)\}/g)].map((match) => match[1]!))].sort();
}

function forms(message: string | PluralMessage): string[] {
  return typeof message === "string" ? [message] : [message.one, message.other];
}

describe("message tables", () => {
  it("covers the features that have a Japanese table", () => {
    expect(features).toEqual(expect.arrayContaining(["dashboard", "docs", "test-docs", "trace"]));
  });

  describe.each(features)("%s", (feature) => {
    const translations = OUTPUT_LOCALES.filter((locale) => locale !== "ja");

    it.each(translations)("has the same keys and values in ja and %s", async (locale) => {
      const ja = await loadTable(feature, "ja");
      const translated = await loadTable(feature, locale);

      expect(Object.keys(translated)).toEqual(Object.keys(ja));
      const different = Object.entries(translated).flatMap(([key, message]) =>
        forms(message)
          .filter(
            (form) =>
              JSON.stringify(placeholders(form)) !==
              JSON.stringify(placeholders(ja[key] as string)),
          )
          .map((form) => `${key}: ${form}`),
      );
      expect(different).toEqual([]);
    });

    it.each(translations)("selects %s plural forms by a count value", async (locale) => {
      const translated = await loadTable(feature, locale);
      const missing = Object.entries(translated)
        .filter(([, message]) => typeof message !== "string")
        .filter(([, message]) => !forms(message).every((form) => form.includes("{count}")))
        .map(([key]) => key);

      expect(missing).toEqual([]);
    });
  });
});

describe("createTranslator", () => {
  const ja = { plain: "なし", items: "{name}（{count}件）" } as const;
  const en = {
    plain: "None",
    items: { one: "{name} ({count} item)", other: "{name} ({count} items)" },
  } as const satisfies TranslatedMessages<typeof ja>;

  it("fills in the values of the selected language", () => {
    const japanese = createTranslator<typeof ja>({ ja, en }, "ja");
    const english = createTranslator<typeof ja>({ ja, en }, "en");

    expect(japanese("items", { name: "cart", count: 1 })).toBe("cart（1件）");
    expect(english("items", { name: "cart", count: 1 })).toBe("cart (1 item)");
    expect(english("items", { name: "cart", count: 0 })).toBe("cart (0 items)");
    expect(english("plain")).toBe("None");
  });

  it("does not expand placeholders inside a value", () => {
    const english = createTranslator<typeof ja>({ ja, en }, "en");

    expect(english("items", { name: "{count} $&", count: 2 })).toBe("{count} $& (2 items)");
  });

  it("rejects missing keys and values at compile time", () => {
    // 実行はしない。型検査（npm run typecheck）が、想定した誤りを見つけることを確かめる。
    const typeErrors = (t: ReturnType<typeof createTranslator<typeof ja>>): void => {
      // @ts-expect-error unknown key
      t("missing");
      // @ts-expect-error missing values
      t("items");
      // @ts-expect-error missing value `count`
      t("items", { name: "cart" });
      // @ts-expect-error missing key `items`
      const incomplete: TranslatedMessages<typeof ja> = { plain: "None" };
      void incomplete;
    };

    expect(typeErrors).toBeTypeOf("function");
  });
});
