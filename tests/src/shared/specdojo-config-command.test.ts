import { Command } from "commander";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { load } from "js-yaml";
import { resolveCatalogPath } from "../../../src/catalog/catalog.js";
import {
  registerConfigCommands,
  SPECDOJO_CONFIG_REFERENCE_URL,
} from "../../../src/shared/specdojo-config.js";
import {
  DEFAULT_GITIGNORE_PATTERNS,
  mergeGitignore,
} from "../../../src/shared/specdojo-gitignore.js";
import { stubHostTimeZone } from "../../helpers/host-time-zone.js";

// Each finally returns here before removing its directory: Windows cannot remove the current directory.
const originalCwd = process.cwd();

async function runConfigCommand(args: string[]): Promise<void> {
  const program = new Command();
  program.exitOverride();
  registerConfigCommands(program);
  await program.parseAsync(["config", ...args], { from: "user" });
}

afterEach(() => {
  process.chdir(originalCwd);
  vi.restoreAllMocks();
});

describe("config onboarding commands", () => {
  it("lists antigravity in config scaffold help", async () => {
    const program = new Command();
    let output = "";
    program.exitOverride().configureOutput({
      writeOut: (chunk) => {
        output += chunk;
      },
    });
    registerConfigCommands(program);
    await expect(
      program.parseAsync(["config", "scaffold", "--help"], { from: "user" }),
    ).rejects.toMatchObject({ code: "commander.helpDisplayed" });
    expect(output).toMatch(/Provider template to copy\s+\([^)]*\bantigravity\b/);
  });

  it("lists antigravity among available templates for an unknown provider", async () => {
    const errors: string[] = [];
    const previousExitCode = process.exitCode;
    vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
      errors.push(String(chunk));
      return true;
    });
    try {
      await runConfigCommand(["scaffold", "--provider", "unknown-provider", "--dry-run"]);
      expect(process.exitCode).toBe(1);
      expect(errors.join("")).toMatch(/Available:[^\n]*\bantigravity\b/);
    } finally {
      process.exitCode = previousExitCode;
    }
  });

  it.each([
    ".markdownlint.yaml",
    ".markdownlint.yml",
    ".markdownlint.json",
    ".markdownlint.jsonc",
    ".markdownlintrc",
    ".markdownlint-cli2.yaml",
  ])("keeps existing %s when config init is repeated", async (filename) => {
    const repo = mkdtempSync(join(tmpdir(), "specdojo-config-existing-markdownlint-"));
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    try {
      mkdirSync(join(repo, ".git"));
      process.chdir(repo);
      const original = '{"MD013":true}\n';
      writeFileSync(join(repo, filename), original);
      await runConfigCommand(["init"]);
      await runConfigCommand(["init"]);
      expect(readFileSync(join(repo, filename), "utf8")).toBe(original);
      expect(existsSync(join(repo, ".markdownlint.yaml"))).toBe(filename === ".markdownlint.yaml");
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("creates a register-ready config in an empty directory and prints the next steps", async () => {
    const repo = mkdtempSync(join(tmpdir(), "specdojo-config-init-"));
    const output: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });

    try {
      mkdirSync(join(repo, ".git"));
      process.chdir(repo);
      stubHostTimeZone("Asia/Tokyo");
      await runConfigCommand(["init"]);

      const worktreeBase = `../${basename(repo)}-worktrees`;

      const configPath = join(repo, ".specdojo", "specdojo.config.json");
      expect(JSON.parse(readFileSync(configPath, "utf8"))).toEqual({
        version: 1,
        current_project: "prj-0001",
        projects: {
          "prj-0001": {
            base_path: "docs/ja/projects/prj-0001",
            project_register_path: "controls/project-register",
            project_context: ["prj-overview"],
            run: {
              worktree_base: worktreeBase,
              register_date_timezone: "Asia/Tokyo",
            },
          },
        },
      });
      expect(output.join("")).toContain("Time zone: Asia/Tokyo");
      expect(output.join("")).toContain("app1-specdojo/");
      expect(output.join("")).toContain(worktreeBase);
      expect(output.join("")).toContain("npx specdojo config scaffold --provider <name>");
      expect(output.join("")).toContain("npx specdojo register scaffold --project prj-0001");
      expect(output.join("")).toContain(SPECDOJO_CONFIG_REFERENCE_URL);
      expect(output.join("")).toContain('declare it under "repos"');
      expect(output.join("")).toContain("app1:<path>");
      expect(load(readFileSync(join(repo, ".markdownlint.yaml"), "utf8"))).toEqual({
        MD013: false,
        MD024: false,
        MD033: false,
        MD036: false,
        MD041: false,
        MD060: false,
      });

      expect(() => resolveCatalogPath({ project: "prj-0001" })).toThrow(
        SPECDOJO_CONFIG_REFERENCE_URL,
      );
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("scaffolds provider files from the package through the config command", async () => {
    const repo = mkdtempSync(join(tmpdir(), "specdojo-config-scaffold-"));
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);

    try {
      mkdirSync(join(repo, ".git"));
      process.chdir(repo);
      await runConfigCommand(["scaffold", "--provider", "codex"]);

      expect(existsSync(join(repo, ".codex", "agents", "codex-executor.toml"))).toBe(true);
      expect(existsSync(join(repo, ".prettierrc"))).toBe(false);
      expect(existsSync(join(repo, ".markdownlintignore"))).toBe(false);
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it.each([false, true])(
    "scaffolds Slidev through config and keeps settings (lefthook: %s)",
    async (lefthook) => {
      const repo = mkdtempSync(join(tmpdir(), "specdojo-config-slidev-"));
      const output: string[] = [];
      vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
        output.push(String(chunk));
        return true;
      });
      try {
        mkdirSync(join(repo, ".git"));
        writeFileSync(join(repo, "package.json"), '{"name":"fixture"}\n');
        process.chdir(repo);
        if (lefthook) {
          await runConfigCommand(["init"]);
          // Follow the documented YAML -> rc migration before enabling CLI2 overrides.
          const rules = load(readFileSync(join(repo, ".markdownlint.yaml"), "utf8"));
          writeFileSync(join(repo, ".markdownlintrc"), `${JSON.stringify(rules)}\n`);
          rmSync(join(repo, ".markdownlint.yaml"));
        }
        const flags = lefthook ? ["--slidev", "--lefthook"] : ["--slidev"];
        await runConfigCommand(["scaffold", ...flags, "--dry-run"]);
        expect(existsSync(join(repo, ".prettierrc"))).toBe(false);
        expect(existsSync(join(repo, ".markdownlintrc"))).toBe(lefthook);
        expect(existsSync(join(repo, ".markdownlint-cli2.yaml"))).toBe(false);
        expect(readFileSync(join(repo, "package.json"), "utf8")).toBe('{"name":"fixture"}\n');

        await runConfigCommand(["scaffold", ...flags]);
        expect(existsSync(join(repo, ".prettierrc"))).toBe(true);
        expect(readFileSync(join(repo, "package.json"), "utf8")).toContain('"@slidev/cli"');
        expect(load(readFileSync(join(repo, ".markdownlint-cli2.yaml"), "utf8"))).toMatchObject({
          config: { extends: ".markdownlintrc" },
          overrides: [{ combine: "merge", config: { MD025: false } }],
        });
        writeFileSync(join(repo, ".prettierrc"), '{"tabWidth":4}\n');
        writeFileSync(join(repo, ".markdownlintignore"), "custom/\n");
        writeFileSync(join(repo, ".markdownlintrc"), '{"MD013":true}\n');
        const cli2 = 'overrides:\n  - filter: ["**/*.md"]\n    config: {MD025: true}\n';
        writeFileSync(join(repo, ".markdownlint-cli2.yaml"), cli2);
        await runConfigCommand(["scaffold", ...flags, "--force"]);
        expect(readFileSync(join(repo, ".prettierrc"), "utf8")).toBe('{"tabWidth":4}\n');
        expect(readFileSync(join(repo, ".markdownlintignore"), "utf8")).toBe("custom/\n");
        expect(readFileSync(join(repo, ".markdownlintrc"), "utf8")).toBe('{"MD013":true}\n');
        expect(readFileSync(join(repo, ".markdownlint-cli2.yaml"), "utf8")).toBe(cli2);
        expect(output.join("")).toContain("Merge the overrides above manually");
      } finally {
        process.chdir(originalCwd);
        rmSync(repo, { recursive: true, force: true });
      }
    },
  );

  it("scaffolds agent member snippets with the protected registry name and guidance", async () => {
    const repo = mkdtempSync(join(tmpdir(), "specdojo-config-scaffold-"));
    const output: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });

    try {
      mkdirSync(join(repo, ".git"));
      process.chdir(repo);
      await runConfigCommand(["scaffold", "--provider", "copilot"]);

      expect(existsSync(join(repo, ".specdojo", "copilot", "agent-members-snippet.yaml"))).toBe(
        true,
      );
      expect(existsSync(join(repo, ".specdojo", "copilot", "pm-members-snippet.yaml"))).toBe(false);
      expect(existsSync(join(repo, ".github", "agents", "specdojo-orchestrator.md"))).toBe(true);
      expect(output.join("")).toContain("Written: .specdojo/copilot/agent-members-snippet.yaml");
      expect(output.join("")).toContain("Define agent members in .specdojo/agent-members.yaml");
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("scaffolds lefthook files through the config command", async () => {
    const repo = mkdtempSync(join(tmpdir(), "specdojo-config-lefthook-"));
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);

    try {
      mkdirSync(join(repo, ".git"));
      mkdirSync(join(repo, ".specdojo"));
      writeFileSync(
        join(repo, ".specdojo/specdojo.config.json"),
        `${JSON.stringify(
          {
            version: 1,
            current_project: "prj-0001",
            projects: {
              "prj-0001": {
                base_path: "docs/ja/projects/prj-0001",
                project_register_path: "controls/project-register",
              },
            },
          },
          null,
          2,
        )}\n`,
        "utf8",
      );
      writeFileSync(join(repo, "package.json"), '{"name":"fixture","scripts":{}}\n', "utf8");
      process.chdir(repo);
      await runConfigCommand(["scaffold", "--lefthook"]);

      expect(existsSync(join(repo, "lefthook.yml"))).toBe(true);
      expect(existsSync(join(repo, "tools/specdojo-pre-commit.mjs"))).toBe(true);
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });
});

describe("config init .gitignore", () => {
  function captureStdout(): string[] {
    const output: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });
    return output;
  }

  it("creates a .gitignore excluding specdojo outputs with untrack guidance", async () => {
    const repo = mkdtempSync(join(tmpdir(), "specdojo-config-gitignore-"));
    const output = captureStdout();

    try {
      mkdirSync(join(repo, ".git"));
      process.chdir(repo);
      await runConfigCommand(["init"]);

      expect(readFileSync(join(repo, ".gitignore"), "utf8")).toBe(
        mergeGitignore("", [...DEFAULT_GITIGNORE_PATTERNS]).content,
      );
      expect(output.join("")).toContain("Added: node_modules/");
      expect(output.join("")).toContain("Added: docs/**/generated/*");
      expect(output.join("")).toContain("git rm -r --cached");
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("appends only missing lines to an existing .gitignore and is idempotent on rerun", async () => {
    const repo = mkdtempSync(join(tmpdir(), "specdojo-config-gitignore-"));
    const output = captureStdout();

    try {
      mkdirSync(join(repo, ".git"));
      writeFileSync(join(repo, ".gitignore"), "node_modules/\n.specdojo/doc-index.json\n", "utf8");
      process.chdir(repo);
      await runConfigCommand(["init"]);
      const afterFirst = readFileSync(join(repo, ".gitignore"), "utf8");
      output.length = 0;
      await runConfigCommand(["init"]);

      expect(afterFirst).toContain("\n\nnode_modules/\n.specdojo/doc-index.json\n\n");
      expect(afterFirst.match(/\.specdojo\/doc-index\.json/g)).toHaveLength(1);
      expect(readFileSync(join(repo, ".gitignore"), "utf8")).toBe(afterFirst);
      expect(output.join("")).toContain("Already exists:");
      expect(afterFirst.match(/node_modules/g)).toHaveLength(1);
      expect(output.join("")).toContain("Skipped (already present): node_modules/");
      expect(output.join("")).toContain("Skipped (already present): docs/**/generated/*");
      expect(output.join("")).not.toContain("git rm -r --cached");
      rmSync(join(repo, ".markdownlint.yaml"));
      await runConfigCommand(["init"]);
      expect(load(readFileSync(join(repo, ".markdownlint.yaml"), "utf8"))).toMatchObject({
        MD013: false,
      });
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("shows the planned lines without writing anything with --dry-run", async () => {
    const repo = mkdtempSync(join(tmpdir(), "specdojo-config-gitignore-"));
    const output = captureStdout();

    try {
      mkdirSync(join(repo, ".git"));
      process.chdir(repo);
      await runConfigCommand(["init", "--dry-run"]);

      expect(existsSync(join(repo, ".gitignore"))).toBe(false);
      expect(existsSync(join(repo, ".specdojo", "specdojo.config.json"))).toBe(false);
      expect(existsSync(join(repo, ".markdownlint.yaml"))).toBe(false);
      expect(output.join("")).toContain("[dry-run] would write: .markdownlint.yaml");
      expect(output.join("")).toContain("Would add: node_modules/");
      expect(output.join("")).toContain("Would add: docs/**/generated/*");
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("adds node_modules/ to an existing .gitignore that does not mention it", async () => {
    const repo = mkdtempSync(join(tmpdir(), "specdojo-config-gitignore-"));
    const output = captureStdout();

    try {
      mkdirSync(join(repo, ".git"));
      writeFileSync(join(repo, ".gitignore"), "dist/\n", "utf8");
      process.chdir(repo);
      await runConfigCommand(["init"]);

      expect(readFileSync(join(repo, ".gitignore"), "utf8")).toBe(
        mergeGitignore("dist/\n", [...DEFAULT_GITIGNORE_PATTERNS]).content,
      );
      expect(output.join("")).toContain("Added: node_modules/");
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });
});
