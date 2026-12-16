import { describe, expect, it } from "vitest";
import { PROJECTS_SEGMENT_TEXT } from "../../../packages/docs-site/.vitepress/sidebar-config.js";

describe("PROJECTS_SEGMENT_TEXT", () => {
  it.each(["050-impact-analysis", "020-impact-analysis"])("shows %s as 影響調査", (segment) => {
    expect(PROJECTS_SEGMENT_TEXT[segment]).toBe("影響調査");
  });
});
