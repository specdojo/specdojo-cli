import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadExecDefaultsConfig, resolveMemberCommand } from "../../../src/exec/agent-config.js";
import { runInit } from "../../../src/init/init.js";
import { loadMemberRoster, resolveAgentMember } from "../../../src/shared/specdojo-config.js";

const ROSTER = ".specdojo/agent-members.yaml";
const DEFAULTS = ".specdojo/exec-defaults.yaml";
const originalCwd = process.cwd();
let repo: string;
let output: string;

const read = (path: string): string => readFileSync(join(repo, path), "utf8");
const write = (path: string, text: string): void => writeFileSync(join(repo, path), text, "utf8");
const addProvider = (provider: string, dryRun = false): Promise<void> => {
  output = "";
  return runInit({ yes: true, exec: true, provider, dryRun });
};

beforeEach(async () => {
  repo = mkdtempSync(join(tmpdir(), "specdojo-init-add-provider-"));
  mkdirSync(join(repo, ".git"));
  write("package.json", '{ "name": "fixture", "private": true, "scripts": {} }\n');
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    output += String(chunk);
    return true;
  });
  process.chdir(repo);
  output = "";
  await runInit({ yes: true, exec: true, provider: "claude", outputLocale: "en" });
});

afterEach(() => {
  process.chdir(originalCwd);
  vi.restoreAllMocks();
  rmSync(repo, { recursive: true, force: true });
});

describe("init --exec for a provider added later", () => {
  it("adds runnable agents and keeps edits, comments, order and routing", async () => {
    write(ROSTER, `${read(ROSTER).replace("model: opus", "model: my-opus # mine")}# end\n`);
    write(DEFAULTS, read(DEFAULTS).replace("routing:", "# our routing\nrouting:"));
    const before = { roster: read(ROSTER), defaults: read(DEFAULTS) };
    const routing = loadExecDefaultsConfig(join(repo, DEFAULTS)).routing;

    await addProvider("codex");

    const roster = loadMemberRoster(repo, {});
    const defaults = loadExecDefaultsConfig(join(repo, DEFAULTS));
    for (const name of ["codex-executor", "codex-expert-executor", "codex-reporter"]) {
      const member = resolveAgentMember(roster, name);
      expect(member?.provider, name).toBe("codex");
      expect(resolveMemberCommand(defaults, member!)).toContain("codex exec");
    }
    expect(defaults.routing).toEqual(routing);
    // 前からある行は、1 行も欠けずに同じ順で残る。
    for (const [path, source] of [
      [ROSTER, before.roster],
      [DEFAULTS, before.defaults],
    ] as const) {
      const lines = read(path).split("\n");
      let from = 0;
      for (const line of source.split("\n")) {
        const at = lines.indexOf(line, from);
        expect(at, `${path}: ${line}`).toBeGreaterThanOrEqual(from);
        from = at + 1;
      }
    }
    expect(output).toContain(`Updated: ${ROSTER}`);
    expect(output).toContain(`routing in ${DEFAULTS}) is unchanged`);
    expect(output).toContain("executor_by: codex-expert-executor for hard");
    expect(output).toContain("--executor-by codex-executor --reporter-by codex-reporter");
  });

  it("changes nothing when the provider is already complete", async () => {
    await addProvider("codex");
    const before = [read(ROSTER), read(DEFAULTS)];

    await addProvider("codex");

    expect([read(ROSTER), read(DEFAULTS)]).toEqual(before);
    expect(output).toContain(`Skipped (already exists): ${ROSTER}`);
    expect(output).not.toContain("is unchanged");
  });

  it("leaves entries with the same name and does not guide to a disabled agent", async () => {
    await addProvider("copilot");
    const disabled = read(ROSTER).replace(
      "nickname: copilot-executor",
      "nickname: copilot-executor\n    disabled: true",
    );
    write(ROSTER, disabled);
    write(DEFAULTS, read(DEFAULTS).replace("copilot -p", "my-copilot -p"));
    const defaults = read(DEFAULTS);

    await addProvider("copilot");

    expect(read(ROSTER)).toBe(disabled);
    expect(read(DEFAULTS)).toBe(defaults);
    expect(output).not.toContain("--executor-by copilot-executor");
  });

  it("uses the files that the config points to", async () => {
    const config = read(".specdojo/specdojo.config.json");
    write(".specdojo/team.yaml", read(ROSTER));
    write(".specdojo/launch.yaml", read(DEFAULTS));
    const before = [read(ROSTER), read(DEFAULTS)];
    write(
      ".specdojo/specdojo.config.json",
      config.replace(ROSTER, ".specdojo/team.yaml").replace(DEFAULTS, ".specdojo/launch.yaml"),
    );

    await addProvider("codex");

    expect(read(".specdojo/team.yaml")).toContain("nickname: luna-executor");
    expect(read(".specdojo/launch.yaml")).toContain("codex exec");
    expect([read(ROSTER), read(DEFAULTS)]).toEqual(before);
  });

  it("shows what would be added in a dry run without writing", async () => {
    const before = [read(ROSTER), read(DEFAULTS)];

    await addProvider("codex", true);

    expect([read(ROSTER), read(DEFAULTS)]).toEqual(before);
    expect(output).toContain(`[dry-run] would update: ${ROSTER}`);
    expect(output).toContain("+ members: luna-executor, luna-review-executor");
    expect(output).toContain("+ aliases: codex-executor");
    expect(output).toContain("+ providers: codex");
  });

  it.each([
    ["broken YAML", ROSTER, "members: [\n", "nickname: luna-executor"],
    ["an empty file", ROSTER, "", "nickname: luna-executor"],
    ["a style that cannot be extended", DEFAULTS, "providers: { claude: {} }\n", "codex exec"],
  ])("stops before writing on %s and shows the entries", async (_name, path, text, entry) => {
    write(path, text);
    const other = path === ROSTER ? DEFAULTS : ROSTER;
    const before = read(other);
    const packageJson = read("package.json");

    await expect(addProvider("codex")).rejects.toThrow(
      new RegExp(`Stopped before writing anything[\\s\\S]*${entry}`, "u"),
    );

    expect(read(path)).toBe(text);
    expect(read(other)).toBe(before);
    expect(read("package.json")).toBe(packageJson);
    expect(existsSync(join(repo, ".codex"))).toBe(false);
    expect(output).not.toContain("Next steps");
  });
});
