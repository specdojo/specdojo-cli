import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parse } from "jsonc-parser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runDevcontainerScaffold } from "../../../src/devcontainer/scaffold.js";
import type { OutputLocale } from "../../../src/shared/output-locale.js";

let repoRoot: string;
let extensionsPath: string;
let output: string[];

beforeEach(() => {
  repoRoot = mkdtempSync(path.join(tmpdir(), "specdojo-extensions-json-"));
  extensionsPath = path.join(repoRoot, ".vscode", "extensions.json");
  output = [];
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    output.push(String(chunk));
    return true;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(repoRoot, { recursive: true, force: true });
});

async function scaffold(content: string, locale: OutputLocale = "en"): Promise<string> {
  mkdirSync(path.dirname(extensionsPath), { recursive: true });
  writeFileSync(extensionsPath, content, "utf8");
  await runDevcontainerScaffold({
    packageRoot: process.cwd(),
    repoRoot,
    workspaceName: "ws",
    preset: "recommended",
    providers: [],
    editors: [],
    ollama: false,
    cron: false,
    tmux: false,
    force: false,
    dryRun: false,
    locale,
  });
  return readFileSync(extensionsPath, "utf8");
}

describe("devcontainer scaffold with an existing .vscode/extensions.json", () => {
  it("adds only the missing recommendations and keeps comments and trailing commas", async () => {
    const original = [
      "{",
      "  // The team picked these.",
      '  "recommendations": [',
      '    "existing.extension", // keep',
      '    "mhutchie.git-graph",',
      "  ],",
      '  "unwantedRecommendations": ["other.extension"],',
      "}",
      "",
    ].join("\n");

    const actual = await scaffold(original);

    expect(actual).toContain("// The team picked these.");
    expect(actual).toContain('"existing.extension", // keep');
    const parsed = parse(actual, [], { allowTrailingComma: true });
    expect(parsed.recommendations.slice(0, 2)).toEqual([
      "existing.extension",
      "mhutchie.git-graph",
    ]);
    expect(parsed.recommendations).toContain("esbenp.prettier-vscode");
    expect(new Set(parsed.recommendations).size).toBe(parsed.recommendations.length);
    expect(parsed.unwantedRecommendations).toEqual(["other.extension"]);
  });

  it("adds recommendations to a commented file that has none", async () => {
    const actual = await scaffold("{\n  // nothing yet\n}\n");

    expect(actual).toContain("// nothing yet");
    expect(parse(actual).recommendations).toContain("esbenp.prettier-vscode");
  });

  it.each([
    ["en", '{ "recommendations": ["a.b" ', "Add these recommendations by hand"],
    ["ja", '{ "recommendations": "a.b" }', "手で足してください"],
    ["en", "[]\n", "Add these recommendations by hand"],
  ] as const)(
    "keeps a file it cannot merge, lists what to add, and creates the rest (%s: %s)",
    async (locale, original, guidance) => {
      const actual = await scaffold(original, locale);

      expect(actual).toBe(original);
      expect(existsSync(path.join(repoRoot, ".devcontainer", "devcontainer.json"))).toBe(true);
      expect(output.join("")).toContain(guidance);
      expect(output.join("")).toContain("esbenp.prettier-vscode");
      expect(output.join("")).not.toContain("Written: .vscode/extensions.json");
    },
  );
});
