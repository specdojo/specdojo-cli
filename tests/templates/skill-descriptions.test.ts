import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { load } from "../../src/shared/yaml.js";

// Agent Skills の仕様（https://agentskills.io/specification）が定める description の上限。
const MAX_DESCRIPTION_LENGTH = 1024;
const SKILL_DIRECTORIES = [
  "templates/agent-skills",
  "templates/claude/skills",
  "templates/coordinator/claude/skills",
  "templates/coordinator/skills",
];

const skillFiles = SKILL_DIRECTORIES.flatMap((directory) =>
  readdirSync(directory).map((name) => path.posix.join(directory, name, "SKILL.md")),
);

describe("distributed skill descriptions", () => {
  it.each(skillFiles)("%s has a description within the provider limit", (file) => {
    const frontmatter = /^---\r?\n([\s\S]*?)^---\r?$/mu.exec(readFileSync(file, "utf8"))?.[1] ?? "";
    const { description } = load(frontmatter) as { description?: unknown };
    expect(typeof description).toBe("string");
    expect(String(description).length).toBeGreaterThan(0);
    expect(String(description).length).toBeLessThanOrEqual(MAX_DESCRIPTION_LENGTH);
  });
});
