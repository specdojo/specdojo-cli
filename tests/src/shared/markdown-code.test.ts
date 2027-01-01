import { describe, expect, it } from "vitest";
import { stripMarkdownCode } from "../../../src/shared/markdown-code.js";

describe("stripMarkdownCode", () => {
  it.each([
    ["inline code", "a `X` b", "a  b"],
    ["a longer backtick run", "a ``X ` X`` b", "a  b"],
    ["inline code ending with a backslash", "a `X\\` b `X`", "a  b "],
    ["inline code across lines", "a `X\nX` b", "a \n b"],
    ["a backtick fence", "a\n```md\nX\n\nX\n```\nb", "a\n\n\n\n\n\nb"],
    ["a tilde fence containing backticks", "~~~\n```\nX\n~~~\nb", "\n\n\n\nb"],
    [
      "a fence nested in lists",
      "- a\n  - b\n\n    ```md\n    X\n\n    X\n    ```\n",
      "- a\n  - b\n\n\n\n\n\n\n",
    ],
    ["a fence on the list marker line", "1. ```md\n   X\n   ```\nb", "\n\n\nb"],
    ["a fence in a block quote", "> ```md\n> X\n> ```\nb", "\n\n\nb"],
    ["a fence in CRLF text", "```\r\nX\r\n```\r\nb\r\n", "\n\n\nb\r\n"],
    ["an unclosed fence", "a\n```\nX", "a\n\n"],
  ])("removes %s while keeping line breaks", (_label, input, expected) => {
    expect(stripMarkdownCode(input)).toBe(expected);
  });

  it.each([
    ["an unclosed backtick", "a ` X"],
    ["unclosed backticks in separate paragraphs", "a ` X\n\nb ` c"],
    ["unclosed backticks in separate list items", "- a ` X\n- b ` c"],
    ["unclosed backticks in separate table cells", "| a ` | X | b ` |\n| c ` | d |"],
    ["unclosed backticks around a heading", "# a ` X\nb ` c"],
    ["escaped backticks", "a \\`X\\` b"],
    ["runs of different lengths", "a `` X ` b"],
  ])("keeps text after %s", (_label, input) => {
    expect(stripMarkdownCode(input)).toBe(input);
  });

  it("keeps what keepInlineCode returns, and still removes fences", () => {
    const actual = stripMarkdownCode("a `X` b\n```\nX\n```\n`` `Y ``", (code) =>
      code.toLowerCase(),
    );
    expect(actual).toBe("a x b\n\n\n\n `y ");
  });
});
