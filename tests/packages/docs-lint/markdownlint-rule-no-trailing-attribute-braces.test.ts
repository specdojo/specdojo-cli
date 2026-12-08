import { describe, expect, it } from "vitest";
import markdownIt from "markdown-it";
import { lint as markdownlint } from "markdownlint/promise";

// @ts-expect-error: CJS custom rule is not typed
import rule from "../../../packages/docs-lint/src/markdownlint-rule-no-trailing-attribute-braces.cjs";

async function lint(content: string) {
  const result = await markdownlint({
    strings: { "test.md": content },
    config: { default: false, "no-trailing-attribute-braces": true },
    customRules: [rule],
    markdownItFactory: () => markdownIt({ html: true }),
  });
  return result["test.md"] ?? [];
}

describe("MD062/no-trailing-attribute-braces", () => {
  it("reports a table row whose cell ends with braces, with the line and the fix", async () => {
    const errors = await lint(
      [
        "| file | error |",
        "| ---- | ----- |",
        "| a.ts | expected [ …(350) ] to contain StringContaining{…} |",
      ].join("\n"),
    );

    expect(errors).toHaveLength(1);
    expect(errors[0]?.lineNumber).toBe(3);
    expect(errors[0]?.ruleNames).toEqual(["MD062", "no-trailing-attribute-braces"]);
    expect(errors[0]?.errorDetail).toContain("'{…}'");
    expect(errors[0]?.errorDetail).toContain("コードの書式");
  });

  it("reports a list item that ends with braces", async () => {
    const errors = await lint("- expected { kind: 'session_limit', …(2) }\n");

    expect(errors.map((error) => error.lineNumber)).toEqual([1]);
  });

  it("reports braces right after inline code", async () => {
    const errors = await lint("値 `x`{.cls} を書く。\n");

    expect(errors.map((error) => error.lineNumber)).toEqual([1]);
    expect(errors[0]?.errorDetail).toContain("'{.cls}'");
  });

  it("ignores braces inside inline code and code blocks", async () => {
    const errors = await lint(
      [
        "| file | error |",
        "| ---- | ----- |",
        "| a.ts | `StringContaining{…}` |",
        "",
        "- `{ kind: 'x' }`",
        "",
        "```text",
        "expected { …(3) }",
        "```",
      ].join("\n"),
    );

    expect(errors).toHaveLength(0);
  });

  it("ignores braces followed by more text or too short to be attributes", async () => {
    const errors = await lint("- expected { a } to equal b\n- empty {} and {.}\n");

    expect(errors).toHaveLength(0);
  });
});
