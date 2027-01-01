import { describe, expect, it } from "vitest";
import { addToYamlText } from "../../../src/shared/yaml-additions.js";

describe("addToYamlText", () => {
  it("inserts entries and keeps comments, order and unrelated text", () => {
    const source = [
      "# top",
      "members:",
      "  - name: a # mine",
      "    note: 'x'",
      "    # about a",
      "",
      "# before aliases",
      "aliases:",
      "- b",
      "",
      "last: 1 # end",
      "",
    ].join("\n");

    const text = addToYamlText(source, [
      { path: ["members"], items: [{ name: "c" }] },
      { path: ["aliases"], items: ["d"] },
      { path: ["providers"], entries: { codex: { by: "c" } } },
    ]);

    expect(text).toBe(
      [
        "# top",
        "members:",
        "  - name: a # mine",
        "    note: 'x'",
        "    # about a",
        "  - name: c",
        "",
        "# before aliases",
        "aliases:",
        "- b",
        "- d",
        "",
        "last: 1 # end",
        "providers:",
        "  codex:",
        "    by: c",
        "",
      ].join("\n"),
    );
  });

  it.each([
    ["an inline list", "list: [a] # keep\n", 'list: [a, "b"] # keep\n'],
    ["an empty list", "list: [] # keep\nz: 1\n", "list: # keep\n  - b\nz: 1\n"],
    ["a key without a value", "list:\nz: 1\n", "list:\n  - b\nz: 1\n"],
    ["CRLF", "list:\r\n  - a\r\n", "list:\r\n  - a\r\n  - b\r\n"],
    ["a missing final newline", "list:\n  - a", "list:\n  - a\n  - b\n"],
  ])("handles %s", (_name, source, expected) => {
    const text = addToYamlText(source, [{ path: ["list"], items: ["b"] }]);

    expect(text.replace(/ +(?=#)/gu, " ")).toBe(expected);
  });

  it.each([
    ["a filled inline mapping", "map: { a: 1 }\n"],
    ["an anchor", "map: &shared\n  a: 1\n"],
    ["an entry that already exists", "map:\n  b: 1\n"],
    ["a value that is not a mapping", "map: text\n"],
  ])("rejects %s instead of rewriting the file", (_name, source) => {
    expect(() => addToYamlText(source, [{ path: ["map"], entries: { b: 2 } }])).toThrow();
  });

  it("returns the text unchanged without additions", () => {
    expect(addToYamlText("a:   1", [])).toBe("a:   1");
  });
});
