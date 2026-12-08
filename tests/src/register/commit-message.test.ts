import { describe, expect, it } from "vitest";
import {
  defaultRegisterCommitMessage,
  registerCommitMessageFromParagraphs,
} from "../../../src/register/register.js";

describe("defaultRegisterCommitMessage", () => {
  it("keeps the single-item subject with the ID in the scope", () => {
    expect(defaultRegisterCommitMessage("close", [{ id: "PJR-AAAA", title: "題名  A" }])).toBe(
      "docs(register PJR-AAAA): close 題名 A",
    );
  });

  it("lists every ID in the subject and one ID and title per body line for a batch", () => {
    const actual = defaultRegisterCommitMessage("close", [
      { id: "PJR-AAAA", title: "題名 A" },
      { id: "PJR-BBBB", title: "題名 B" },
    ]);

    expect(actual).toBe(
      "docs(register): close PJR-AAAA, PJR-BBBB\n\n- PJR-AAAA: 題名 A\n- PJR-BBBB: 題名 B",
    );
  });

  it("truncates the subject and each body line to 100 characters", () => {
    const results = Array.from({ length: 12 }, (_, index) => ({
      id: `PJR-${String(index).padStart(4, "0")}`,
      title: "x".repeat(120),
    }));

    const lines = defaultRegisterCommitMessage("close", results).split("\n");

    expect(lines.every((line) => line.length <= 100)).toBe(true);
    expect(lines[0]!.endsWith("…")).toBe(true);
    expect(lines).toHaveLength(14);
  });
});

describe("registerCommitMessageFromParagraphs", () => {
  it("joins repeated -m values as paragraphs like git commit -m", () => {
    const actual = registerCommitMessageFromParagraphs([
      "docs(register PJR-AAAA): close",
      "本文\n\nCo-Authored-By: A <a@example.com>",
    ]);

    expect(actual).toBe(
      "docs(register PJR-AAAA): close\n\n本文\n\nCo-Authored-By: A <a@example.com>",
    );
  });

  it("returns undefined when every value is blank so the default message is used", () => {
    expect(registerCommitMessageFromParagraphs(["  ", ""])).toBeUndefined();
    expect(registerCommitMessageFromParagraphs(undefined)).toBeUndefined();
  });

  it("replaces {id} with the actual item ID in every paragraph", () => {
    const actual = registerCommitMessageFromParagraphs(
      ["docs(register {id}): add", "Refs: {id}"],
      "PJR-RBET",
    );

    expect(actual).toBe("docs(register PJR-RBET): add\n\nRefs: PJR-RBET");
  });

  it("keeps {id} untouched when no actual ID is given", () => {
    expect(registerCommitMessageFromParagraphs(["Refs: {id}"])).toBe("Refs: {id}");
  });
});
