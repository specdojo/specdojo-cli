import { describe, expect, it } from "vitest";
import { gradeIntegrationMessage } from "../../../src/grade/run.js";

describe("gradeIntegrationMessage", () => {
  it("states the run id and document count and lists the documents", () => {
    const actual = gradeIntegrationMessage("nightly", ["docs/a.md", "docs/b.md"]);

    expect(actual).toBe("chore(grade): record nightly (2 documents)\n\n- docs/a.md\n- docs/b.md");
  });

  it("keeps the subject alone when nothing was graded", () => {
    expect(gradeIntegrationMessage("nightly", [])).toBe(
      "chore(grade): record nightly (0 documents)",
    );
  });

  it("states why a stopped run ended and how many documents are left", () => {
    const actual = gradeIntegrationMessage("nightly", ["docs/a.md"], {
      reason: "SIGTERM",
      graded: 1,
      remaining: ["docs/b.md", "docs/c.md"],
    });

    expect(actual).toBe(
      [
        "chore(grade): record nightly (1 document)",
        "",
        "Stopped by SIGTERM",
        "Graded 1, remaining 2; rerun --run-id nightly",
        "",
        "- docs/a.md",
      ].join("\n"),
    );
  });

  it("keeps the stop lines when a stopped run graded nothing", () => {
    const actual = gradeIntegrationMessage("nightly", [], {
      reason: "SIGINT",
      graded: 0,
      remaining: ["docs/a.md"],
    });

    expect(actual).toBe(
      [
        "chore(grade): record nightly (0 documents)",
        "",
        "Stopped by SIGINT",
        "Graded 0, remaining 1; rerun --run-id nightly",
      ].join("\n"),
    );
  });

  it("summarizes documents past the first 20 and keeps lines within 100 characters", () => {
    const paths = Array.from({ length: 23 }, (_, index) => `docs/${"x".repeat(120)}-${index}.md`);

    const lines = gradeIntegrationMessage("nightly", paths).split("\n");

    expect(lines[0]).toBe("chore(grade): record nightly (23 documents)");
    expect(lines).toHaveLength(2 + 20 + 1);
    expect(lines.at(-1)).toBe("- … and 3 more");
    expect(lines.every((line) => [...line].length <= 100)).toBe(true);
  });
});
