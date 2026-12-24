import { describe, expect, it } from "vitest";
import { compareInFixedLocale } from "../../../src/shared/text.js";
import { buildStrategyDocument } from "../../../src/schedule/strategy-generate-document.js";
import { orderTests } from "../../../src/test-docs/analyze.js";
import { uniqueSorted } from "../../../src/test-docs/tags.js";
import type { TestRecord } from "../../../src/test-docs/types.js";
import { withDefaultLocale } from "../../helpers/default-locale.js";

// 「亜」と「一」は、日本語の照合順では「亜」、英語の照合順では「一」が先になる。
const NAMES = ["亜", "一"];

async function inBothLocales<T>(run: () => T): Promise<[T, T]> {
  return [await withDefaultLocale("ja", run), await withDefaultLocale("en", run)];
}

describe("compareInFixedLocale", () => {
  it("does not depend on the default locale, unlike localeCompare without a locale", async () => {
    const plain = await inBothLocales(() => [...NAMES].sort((a, b) => a.localeCompare(b)));
    const fixed = await inBothLocales(() => [...NAMES].sort(compareInFixedLocale));

    expect(plain[0]).not.toEqual(plain[1]);
    expect(fixed).toEqual([
      ["一", "亜"],
      ["一", "亜"],
    ]);
  });

  it("keeps the order that Japanese and English environments give to ASCII names", () => {
    const names = ["b-1", "B", "a_b", "a-b", "ab", "A:1", "a10", "a2", "a/b", "a.b"];
    const fixed = [...names].sort(compareInFixedLocale);

    expect(fixed).toEqual([...names].sort((a, b) => a.localeCompare(b, "ja")));
    expect(fixed).toEqual([...names].sort((a, b) => a.localeCompare(b, "en")));
  });

  it("orders strings that differ only in Unicode normalization", () => {
    const composed = "が".normalize("NFC");
    const decomposed = "が".normalize("NFD");

    expect(compareInFixedLocale(composed, decomposed)).not.toBe(0);
    expect(compareInFixedLocale(composed, decomposed)).toBe(
      -compareInFixedLocale(decomposed, composed),
    );
    expect(compareInFixedLocale(composed, composed)).toBe(0);
  });
});

describe("the order of generated documents", () => {
  it("is the same in every locale for the ids and tests of test-docs", async () => {
    const tests = NAMES.map((name, order) => ({ file: `tests/${name}.ts`, order }) as TestRecord);

    const [jaIds, enIds] = await inBothLocales(() => uniqueSorted(NAMES));
    const [jaTests, enTests] = await inBothLocales(() => orderTests(tests, ["tests/"]));

    expect(jaIds).toEqual(enIds);
    expect(jaTests).toEqual(enTests);
  });

  it("is the same in every locale for the owner rules of a strategy", async () => {
    const [ja, en] = await inBothLocales(() =>
      JSON.stringify(
        buildStrategyDocument({
          projectId: "prj-0001",
          track: "demo",
          catalogs: [],
          deliverables: NAMES.map((name) => ({
            local_id: name,
            catalog_id: "prj-0001:dct-demo",
            approach: "rulebook-maintenance",
          })),
          dependsOn: new Map(),
          owners: new Map(NAMES.map((name) => [name, name])),
          gateOwner: "PO",
          milestoneOwner: "PO",
          bootstrapOrdering: false,
          includeKinds: ["work"],
          preserved: { ownerByLocalId: new Map(), approachRules: [] },
        }).doc,
      ),
    );

    expect(ja).toContain("一");
    expect(ja).toEqual(en);
  });
});
