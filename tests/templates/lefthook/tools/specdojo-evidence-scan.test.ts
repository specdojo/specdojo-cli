import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { SENSITIVE_TEXT_RULES } from "../../../../src/shared/text.js";

const scanPath = join(process.cwd(), "templates/lefthook/tools/specdojo-evidence-scan.mjs");

function isRuleList(
  value: unknown,
): value is Array<{ kind: string; pattern: RegExp; replacement: string }> {
  return (
    Array.isArray(value) &&
    value.every(
      (rule: unknown) =>
        typeof rule === "object" &&
        rule !== null &&
        "pattern" in rule &&
        rule.pattern instanceof RegExp,
    )
  );
}

describe("distributed specdojo-evidence-scan", () => {
  it("keeps the credential rules equal to src/shared/text.ts", async () => {
    const module: unknown = await import(pathToFileURL(scanPath).href);
    const rules =
      typeof module === "object" && module !== null && "SENSITIVE_TEXT_RULES" in module
        ? module.SENSITIVE_TEXT_RULES
        : undefined;
    if (!isRuleList(rules)) throw new Error(`SENSITIVE_TEXT_RULES is missing in ${scanPath}`);

    const describeRules = (
      list: readonly { kind: string; pattern: RegExp; replacement: string }[],
    ) =>
      list.map(({ kind, pattern, replacement }) => ({
        kind,
        source: pattern.source,
        flags: pattern.flags,
        replacement,
      }));

    expect(describeRules(rules)).toEqual(describeRules(SENSITIVE_TEXT_RULES));
  });
});
