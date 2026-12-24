import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gitEnvironment } from "../../../src/shared/git-environment.js";
import {
  registerConfigCommands,
  registerProjectCommands,
} from "../../../src/shared/specdojo-config.js";
import {
  formatGitignoreReport,
  LIST_IGNORED_TRACKED_COMMAND,
  UNTRACK_IGNORED_COMMAND,
} from "../../../src/shared/specdojo-gitignore.js";

const originalCwd = process.cwd();
let repo: string;

beforeEach(() => {
  repo = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-config-guidance-")));
});

afterEach(() => {
  process.chdir(originalCwd);
  process.exitCode = undefined;
  vi.restoreAllMocks();
  rmSync(repo, { recursive: true, force: true });
});

function write(relPath: string, content: string): void {
  mkdirSync(dirname(join(repo, relPath)), { recursive: true });
  writeFileSync(join(repo, relPath), content, "utf8");
}

describe("config that is not valid JSON", () => {
  it.each([
    ["config", "init"],
    ["project", "list"],
  ])("%s %s ends with one line that names the file", async (...args) => {
    write(".git/HEAD", "");
    write(".specdojo/specdojo.config.json", '{ "version": 1, }\n');
    process.chdir(repo);
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const errors: string[] = [];
    vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
      errors.push(String(chunk));
      return true;
    });
    const program = new Command();
    program.exitOverride();
    registerConfigCommands(program);
    registerProjectCommands(program);

    await program.parseAsync(args, { from: "user" });

    expect(process.exitCode).toBe(1);
    const text = errors.join("");
    expect(text.trim().split("\n")).toHaveLength(1);
    expect(text).toContain("Invalid .specdojo/specdojo.config.json");
    expect(text).toContain(join(repo, ".specdojo", "specdojo.config.json"));
  });
});

describe("untrack guidance", () => {
  const added = {
    content: "",
    added: ["docs/**/generated/*"],
    skipped: [],
    gitignorePath: "/repo/.gitignore",
    created: false,
    written: true,
  };

  it.each(["ja", "en"] as const)("asks to review the list before untracking (%s)", (locale) => {
    const report = formatGitignoreReport(added, false, locale);

    const list = report.indexOf(`  ${LIST_IGNORED_TRACKED_COMMAND}\n`);
    expect(list).toBeGreaterThan(-1);
    expect(report.indexOf("!<path>")).toBeGreaterThan(list);
    expect(report.indexOf(`  ${UNTRACK_IGNORED_COMMAND}\n`)).toBeGreaterThan(
      report.indexOf("!<path>"),
    );
  });

  it("lists tracked files that match the patterns, and leaves out the excepted ones", () => {
    const git = (...args: string[]) =>
      spawnSync("git", args, { cwd: repo, env: gitEnvironment(), encoding: "utf8" }).stdout;
    git("init", "-q");
    write("docs/api/generated/client.md", "x\n");
    write("docs/p1/generated/pjr-inbox.md", "x\n");
    git("add", ".");
    write(".gitignore", "docs/**/generated/*\n");
    const list = () => git(...LIST_IGNORED_TRACKED_COMMAND.split(" ").slice(1));

    expect(list()).toBe("docs/api/generated/client.md\ndocs/p1/generated/pjr-inbox.md\n");
    write(".gitignore", "docs/**/generated/*\n!docs/api/generated/client.md\n");
    expect(list()).toBe("docs/p1/generated/pjr-inbox.md\n");
  });
});
