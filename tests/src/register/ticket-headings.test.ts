import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TICKET_HEADING, ticketHeadingRegex } from "../../../src/register/ticket-headings.js";

const TEMPLATES = "docs/en/specdojo/templates";

describe("done criteria heading of a ticket", () => {
  // Completion criteria は、Done criteria に改める前に作られた個票の見出し。
  it.each(["完了条件", "Done criteria", "Completion criteria"])("reads %s", (title) => {
    const heading = ticketHeadingRegex(TICKET_HEADING.completion);

    expect(heading.test(`## ${title}`)).toBe(true);
    expect(heading.test(`## 3. ${title}`)).toBe(true);
    expect(heading.test(`## 3. ${title} of others`)).toBe(false);
  });

  it.each([
    ["pjr-todo-template.md", "## 3. Done criteria\n"],
    ["pjr-epic-template.md", "## 3. Done criteria\n"],
    ["pjr-issue-template.md", "| Done criteria "],
    ["pjr-change-request-template.md", "| Done criteria "],
  ])("is written as Done criteria in the English template %s", (filename, expected) => {
    const template = readFileSync(`${TEMPLATES}/${filename}`, "utf8");

    expect(template).toContain(expected);
    expect(template).not.toMatch(/completion criteria/i);
  });
});
