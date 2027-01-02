import { readFileSync } from "node:fs";
import { join } from "node:path";
import { load } from "js-yaml";
import { describe, expect, it } from "vitest";
import { specdojoPackageRootDir } from "../../../src/shared/package-paths.js";

// オーケストレーターが起動時に必ず読む `orchestrator brief` を、配る許可の雛形が確認なしで許し、
// 書き込むほかの `orchestrator` のコマンドまでは許していないことを確かめる（PJR-1E0P）。

const BRIEF = ["specdojo orchestrator brief", "npx specdojo orchestrator brief"];
const WRITING = [
  "specdojo orchestrator handoff",
  "npx specdojo orchestrator handoff",
  "npx specdojo orchestrator night",
  "npx specdojo orchestrator launch",
];

function template(path: string): string {
  return readFileSync(join(specdojoPackageRootDir(), "templates", path), "utf8");
}

/** JSON の設定の規則から、コマンドの先頭部分を取り出す。 */
function commandPrefixes(rules: string[], pattern: RegExp): string[] {
  return rules.flatMap((rule) => pattern.exec(rule)?.[1] ?? []);
}

function startsWithWords(command: string, prefix: string): boolean {
  return command === prefix || command.startsWith(`${prefix} `);
}

/** OpenCode の規則の `*` を、任意の文字の並びとして照合する。 */
function matchesGlob(glob: string, command: string): boolean {
  const parts = glob.split("*").map((part) => part.replace(/[.\\+?^${}()|[\]]/gu, "\\$&"));
  return new RegExp(`^${parts.join(".*")}$`, "u").test(command);
}

describe("permission templates for orchestrator brief", () => {
  it.each([
    ["claude/settings.orchestrator.json", /^Bash\((.+):\*\)$/u],
    ["coordinator/claude/settings.coordinator.json", /^Bash\((.+):\*\)$/u],
    ["antigravity/settings.orchestrator.json", /^command\((.+)\)$/u],
  ])("%s allows only brief", (path, pattern) => {
    const { permissions } = JSON.parse(template(path)) as {
      permissions: { allow: string[]; ask?: string[]; deny: string[] };
    };
    const allow = commandPrefixes(permissions.allow, pattern);
    const blocked = commandPrefixes([...(permissions.ask ?? []), ...permissions.deny], pattern);
    const matches = (rules: string[], command: string): boolean =>
      rules.some((prefix) => startsWithWords(command, prefix));

    for (const command of BRIEF) {
      expect(matches(allow, `${command} --project prj-0001`), command).toBe(true);
      expect(matches(blocked, `${command} --project prj-0001`), command).toBe(false);
    }
    for (const command of WRITING) expect(matches(allow, command), command).toBe(false);
  });

  it.each(["codex/rules/specdojo.rules", "coordinator/codex/coordinator.rules"])(
    "%s allows only brief",
    (path) => {
      const rules = template(path)
        .split(/^prefix_rule\(/mu)
        .slice(1)
        .map((block) => ({
          pattern: JSON.parse(/^\s*pattern = (.+),$/mu.exec(block)![1]!) as (string | string[])[],
          decision: /^\s*decision = "(.+)",$/mu.exec(block)![1],
        }));
      const decisions = (command: string): (string | undefined)[] => {
        const words = command.split(" ");
        return rules
          .filter(({ pattern }) =>
            pattern.every((part, index) => [part].flat().includes(words[index] ?? "")),
          )
          .map((rule) => rule.decision);
      };

      for (const command of [...BRIEF, "./node_modules/.bin/specdojo orchestrator brief"]) {
        expect(decisions(`${command} --project prj-0001`), command).toEqual(["allow"]);
      }
      for (const command of WRITING) expect(decisions(command), command).toEqual([]);
    },
  );

  it("opencode allows only brief, with the last matching rule", () => {
    const source = template("opencode/agents/specdojo-orchestrator.md");
    const frontmatter = load(/^---\n([\s\S]*?)\n---\n/u.exec(source)![1]!) as {
      permission: { bash: Record<string, string> };
    };
    const decision = (command: string): string | undefined =>
      Object.entries(frontmatter.permission.bash)
        .reverse()
        .find(([glob]) => matchesGlob(glob, command))?.[1];

    for (const command of BRIEF) {
      expect(decision(command), command).toBe("allow");
      expect(decision(`${command} --project prj-0001`), command).toBe("allow");
    }
    for (const command of WRITING) expect(decision(command), command).not.toBe("allow");
  });
});
