import { existsSync, readFileSync } from "node:fs";
import { cp, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { InstallCommand } from "../../../src/update/package-manager.js";
import { hashContent, readDistributedFiles } from "../../../src/shared/distributed-files.js";
import { runUpdate, UpdateStoppedError, type UpdateDeps } from "../../../src/update/run.js";
import { writeFiles, writePackage } from "./update-fixture.js";

const NEW_CHANGELOG = [
  "# Changelog",
  "",
  "## [0.9.2] - 2026-11-21",
  "",
  "- skill `specdojo-exec-in-session` を配るようにしました。",
  "- `exec-defaults.yaml` の routing を見直してください。",
  "",
  "## [0.9.1] - 2026-11-20",
  "",
  "- 0.9.1 の変更。",
  "",
].join("\n");

let dir: string;
let repoRoot: string;
let newRoot: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "specdojo-update-run-"));
  repoRoot = path.join(dir, "repo");
  await writeFiles(repoRoot, {
    "package.json": `${JSON.stringify({ devDependencies: { specdojo: "^0.9.1", "@specdojo/docs-lint": "0.5.0" } })}\n`,
    "package-lock.json": "{}\n",
    ".claude/agents/specdojo-orchestrator.md": "agent v1\n",
    ".claude/rules/markdown.md": "rules v1\n",
  });
  await writePackage(path.join(repoRoot, "node_modules/specdojo"), "0.9.1", {
    "claude/agents/specdojo-orchestrator.md": "agent v1\n",
    "claude/rules/markdown.md": "rules v1\n",
  });
  await writeFiles(repoRoot, {
    "node_modules/@specdojo/docs-lint/package.json": '{"version":"0.5.0"}\n',
  });
  newRoot = await writePackage(
    path.join(dir, "new"),
    "0.9.2",
    {
      "claude/agents/specdojo-orchestrator.md": "agent v2\n",
      "claude/rules/markdown.md": "rules v2\n",
      "agent-skills/specdojo-exec-in-session/SKILL.md": "in-session\n",
    },
    NEW_CHANGELOG,
  );
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

interface FakeDeps extends UpdateDeps {
  output: string[];
  commands: InstallCommand[];
  questions: string[];
}

function fakeDeps(answers: string[] = [], overrides: Partial<UpdateDeps> = {}): FakeDeps {
  const deps: FakeDeps = {
    output: [],
    commands: [],
    questions: [],
    write(text) {
      deps.output.push(text);
    },
    resolveRegistryVersion: (name) => Promise.resolve(name === "specdojo" ? "0.9.2" : "0.5.1"),
    readTarballVersion: () => Promise.resolve("0.9.3"),
    materializePackage: async (_source, destinationDir) => {
      const root = path.join(destinationDir, "package");
      await cp(newRoot, root, { recursive: true });
      return root;
    },
    runCommand: (command) => {
      deps.commands.push(command);
      return Promise.resolve(0);
    },
    ask: (question) => {
      deps.questions.push(question);
      return Promise.resolve(answers.shift() ?? "");
    },
    isInteractiveTerminal: true,
    ...overrides,
  };
  return deps;
}

async function repoFile(relPath: string): Promise<string> {
  return readFile(path.join(repoRoot, relPath), "utf8");
}

describe("runUpdate", () => {
  it("shows the versions and the CHANGELOG sections after the installed version", async () => {
    const deps = fakeDeps(["n", "n", "n"]);

    await runUpdate({ repoRoot, dryRun: false, interactive: true }, deps);

    const output = deps.output.join("");
    expect(output).toContain("specdojo: 0.9.1 (installed) -> 0.9.2 (npm specdojo@latest)");
    expect(output).toContain("## [0.9.2] - 2026-11-21");
    expect(output).not.toContain("0.9.1 の変更");
    expect(output).toMatch(
      /Settings to review by hand[^\n]*\n {2}\[0\.9\.2\] - `exec-defaults\.yaml`/u,
    );
  });

  it("shows the migration notices of the new version after reviewing the files", async () => {
    const seen: { version: string; packageVersion: string }[] = [];
    const deps = fakeDeps(["n", "n", "n"], {
      reportNotices: (packageRoot, version) => {
        const manifest = JSON.parse(
          readFileSync(path.join(packageRoot, "package.json"), "utf8"),
        ) as { version: string };
        seen.push({ version, packageVersion: manifest.version });
        return "Migration notices that apply to your projects:\n  - prj-0001: sample\n";
      },
    });

    await runUpdate({ repoRoot, dryRun: true, interactive: true }, deps);

    expect(seen).toEqual([{ version: "0.9.2", packageVersion: "0.9.2" }]);
    expect(deps.output.join("")).toContain("Migration notices that apply to your projects:");
  });

  it("warns and continues when the migration notices cannot be evaluated", async () => {
    const deps = fakeDeps(["n", "n", "n"], {
      reportNotices: () => {
        throw new Error("Invalid migration notice definitions");
      },
    });

    await runUpdate({ repoRoot, dryRun: true, interactive: true }, deps);

    const output = deps.output.join("");
    expect(output).toContain(
      "WARN: cannot evaluate migration notices: Invalid migration notice definitions",
    );
    expect(output).toContain("[dry-run] No files were changed.");
  });

  it("updates specdojo and installed companions keeping each spec form", async () => {
    const deps = fakeDeps(["n", "n", "n"]);

    const outcome = await runUpdate({ repoRoot, dryRun: false, interactive: true }, deps);

    expect(deps.commands).toEqual([
      {
        command: "npm",
        args: ["install", "--save-dev", "--save-exact", "@specdojo/docs-lint@0.5.1"],
      },
      { command: "npm", args: ["install", "--save-dev", "specdojo@^0.9.2"] },
    ]);
    expect(outcome.changedFiles).toEqual([
      "package.json",
      "package-lock.json",
      ".specdojo/distributed-files.json",
    ]);
    expect(deps.output.join("")).toContain("commit them yourself");
    // 前の版の原本のままの写しは、前の版として記録する。
    const record = readDistributedFiles(repoRoot);
    expect(record.files[".claude/rules/markdown.md"]).toEqual({
      sha256: hashContent("rules v1\n"),
      specdojo_version: "0.9.1",
    });
  });

  it("records applied files with the new version", async () => {
    const deps = fakeDeps(["a"]);

    await runUpdate({ repoRoot, dryRun: false, interactive: true }, deps);

    const record = readDistributedFiles(repoRoot);
    expect(record.files[".claude/rules/markdown.md"]).toEqual({
      sha256: hashContent("rules v2\n"),
      specdojo_version: "0.9.2",
    });
    expect(record.files[".agents/skills/specdojo-exec-in-session/SKILL.md"]?.specdojo_version).toBe(
      "0.9.2",
    );
  });

  it("shows the next steps after the update", async () => {
    const deps = fakeDeps(["n", "n", "n"], {
      reportNotices: () => "Migration notices that apply to your projects:\n  - prj-0001: x\n",
    });

    await runUpdate({ repoRoot, dryRun: false, interactive: true }, deps);

    const nextSteps = deps.output.join("").split("Next steps:")[1] ?? "";
    expect(nextSteps).toContain("restart the orchestrator");
    expect(nextSteps).toContain("specdojo 0.9.2");
    expect(nextSteps).toContain("File the migration notices listed above");
    expect(nextSteps).toContain('Review the settings listed under "Settings to review by hand"');
    expect(nextSteps).toContain(
      "Distributed files: 0 updated, 3 left as they are (2 unchanged since distributed, 0 edited locally, 1 new or of unknown origin)",
    );
  });

  it("stops before installing when a migration must be finished with the installed version", async () => {
    const calls: string[][] = [];
    const deps = fakeDeps([], {
      checkBeforeUpdate: (packageRoot, currentVersion, targetVersion) => {
        const manifest = JSON.parse(
          readFileSync(path.join(packageRoot, "package.json"), "utf8"),
        ) as { version: string };
        calls.push([manifest.version, currentVersion, targetVersion]);
        return "Migrations to finish with specdojo 0.9.1 before installing 0.9.2:\n== prj-0001: x\n";
      },
    });
    const before = await repoFile("package.json");

    await expect(
      runUpdate({ repoRoot, dryRun: false, interactive: true }, deps),
    ).rejects.toBeInstanceOf(UpdateStoppedError);

    expect(calls).toEqual([["0.9.2", "0.9.1", "0.9.2"]]);
    expect(deps.commands).toEqual([]);
    expect(await repoFile("package.json")).toBe(before);
    const output = deps.output.join("");
    expect(output).toContain("Migrations to finish with specdojo 0.9.1 before installing 0.9.2:");
    expect(output).toContain(
      "Stopped before installing 0.9.2; nothing was installed and specdojo stays at 0.9.1.",
    );
    expect(output).toContain("go back first: npm install --save-dev specdojo@^0.9.1");
  });

  it("stops at the same place in a dry run", async () => {
    const deps = fakeDeps([], { checkBeforeUpdate: () => "Migrations to finish\n" });

    await expect(runUpdate({ repoRoot, dryRun: true, interactive: true }, deps)).rejects.toThrow(
      /stopped before installing 0\.9\.2/u,
    );
    expect(deps.output.join("")).toContain("[dry-run] Stopped before installing 0.9.2");
  });

  it("continues when no migration has to be finished first", async () => {
    const deps = fakeDeps(["n", "n", "n"], { checkBeforeUpdate: () => "" });

    const outcome = await runUpdate({ repoRoot, dryRun: false, interactive: true }, deps);

    expect(outcome.updated).toBe(true);
  });

  it("applies, skips, and applies all remaining files as answered", async () => {
    const deps = fakeDeps(["n", "a"]);

    const outcome = await runUpdate({ repoRoot, dryRun: false, interactive: true }, deps);

    expect(deps.questions).toHaveLength(2);
    expect(outcome.applied).toEqual([
      ".claude/agents/specdojo-orchestrator.md",
      ".claude/rules/markdown.md",
    ]);
    expect(
      existsSync(path.join(repoRoot, ".agents/skills/specdojo-exec-in-session/SKILL.md")),
    ).toBe(false);
    expect(await repoFile(".claude/agents/specdojo-orchestrator.md")).toBe("agent v2\n");
    expect(await repoFile(".claude/rules/markdown.md")).toBe("rules v2\n");
  });

  it("shows the diff and related CHANGELOG lines before asking", async () => {
    const deps = fakeDeps(["y", "n", "n"]);

    await runUpdate({ repoRoot, dryRun: false, interactive: true }, deps);

    const beforeFirstQuestion = deps.output.join("").split("Applied:")[0];
    expect(beforeFirstQuestion).toContain("+in-session");
    expect(beforeFirstQuestion).toContain(
      "[0.9.2] - skill `specdojo-exec-in-session` を配るようにしました。",
    );
    expect(await repoFile(".agents/skills/specdojo-exec-in-session/SKILL.md")).toBe("in-session\n");
  });

  it("asks before overwriting a locally edited file", async () => {
    await writeFiles(repoRoot, { ".claude/rules/markdown.md": "rules v1 with my edit\n" });
    const deps = fakeDeps(["n", "n", "n"]);

    await runUpdate({ repoRoot, dryRun: false, interactive: true }, deps);

    expect(deps.output.join("")).toContain(
      ".claude/rules/markdown.md (claude; edited locally; applying overwrites your edits)",
    );
    expect(await repoFile(".claude/rules/markdown.md")).toBe("rules v1 with my edit\n");
  });

  it("only lists candidates without rewriting when stdin is not a terminal", async () => {
    const deps = fakeDeps([], { isInteractiveTerminal: false });

    const outcome = await runUpdate({ repoRoot, dryRun: false, interactive: true }, deps);

    expect(deps.questions).toEqual([]);
    expect(outcome.applied).toEqual([]);
    expect(await repoFile(".claude/agents/specdojo-orchestrator.md")).toBe("agent v1\n");
    expect(deps.output.join("")).toContain(
      "npx specdojo config scaffold --provider claude --force",
    );
  });

  it("only lists candidates with --no-interactive", async () => {
    const deps = fakeDeps();

    await runUpdate({ repoRoot, dryRun: false, interactive: false }, deps);

    expect(deps.questions).toEqual([]);
    expect(await repoFile(".claude/rules/markdown.md")).toBe("rules v1\n");
  });

  it("changes nothing with --dry-run and shows the commands it would run", async () => {
    const before = await repoFile("package.json");
    const deps = fakeDeps(["a"]);

    const outcome = await runUpdate({ repoRoot, dryRun: true, interactive: true }, deps);

    expect(deps.commands).toEqual([]);
    expect(deps.questions).toEqual([]);
    expect(outcome.changedFiles).toEqual([]);
    expect(await repoFile("package.json")).toBe(before);
    expect(await repoFile(".claude/agents/specdojo-orchestrator.md")).toBe("agent v1\n");
    expect(deps.output.join("")).toContain(
      "[dry-run] would run: npm install --save-dev specdojo@^0.9.2",
    );
  });

  it("skips the version update at the same version and still checks distributed files", async () => {
    const deps = fakeDeps([], {
      resolveRegistryVersion: () => Promise.resolve("0.9.1"),
      isInteractiveTerminal: false,
    });
    await writeFiles(repoRoot, { ".claude/rules/markdown.md": "rules edited\n" });

    const outcome = await runUpdate({ repoRoot, dryRun: false, interactive: true }, deps);

    expect(outcome.updated).toBe(false);
    expect(deps.commands).toEqual([]);
    expect(outcome.candidates.map((candidate) => candidate.entry.destinationRelPath)).toEqual([
      ".claude/rules/markdown.md",
    ]);
  });

  describe("--files-only", () => {
    beforeEach(async () => {
      // 入っている版（0.9.1）の原本より古い写しが残り、配ったときの記録がある。
      await writeFiles(repoRoot, {
        ".claude/agents/specdojo-orchestrator.md": "agent v0\n",
        ".claude/rules/markdown.md": "rules v0 with my edit\n",
        ".specdojo/distributed-files.json": `${JSON.stringify({
          version: 1,
          files: {
            ".claude/agents/specdojo-orchestrator.md": {
              sha256: hashContent("agent v0\n"),
              specdojo_version: "0.9.0",
            },
            ".claude/rules/markdown.md": {
              sha256: hashContent("rules v0\n"),
              specdojo_version: "0.9.0",
            },
          },
        })}\n`,
      });
    });

    it("tells unchanged and edited copies apart by the record without asking npm", async () => {
      const deps = fakeDeps([], {
        resolveRegistryVersion: () => Promise.reject(new Error("must not ask npm")),
        isInteractiveTerminal: false,
      });

      const outcome = await runUpdate(
        { repoRoot, dryRun: false, interactive: true, filesOnly: true },
        deps,
      );

      expect(outcome.updated).toBe(false);
      expect(deps.commands).toEqual([]);
      expect(
        outcome.candidates.map((candidate) => [
          candidate.entry.destinationRelPath,
          candidate.origin,
        ]),
      ).toEqual([
        [".claude/agents/specdojo-orchestrator.md", "stale"],
        [".claude/rules/markdown.md", "modified"],
      ]);
      expect(deps.output.join("")).toContain("npx specdojo update --files-only --apply-unmodified");
    });

    it("updates only the unchanged copies with --apply-unmodified", async () => {
      const deps = fakeDeps([], { isInteractiveTerminal: false });

      const outcome = await runUpdate(
        { repoRoot, dryRun: false, interactive: true, filesOnly: true, applyUnmodified: true },
        deps,
      );

      expect(outcome.applied).toEqual([".claude/agents/specdojo-orchestrator.md"]);
      expect(await repoFile(".claude/agents/specdojo-orchestrator.md")).toBe("agent v1\n");
      expect(await repoFile(".claude/rules/markdown.md")).toBe("rules v0 with my edit\n");
      expect(outcome.changedFiles).toEqual([
        ".claude/agents/specdojo-orchestrator.md",
        ".specdojo/distributed-files.json",
      ]);
      const record = readDistributedFiles(repoRoot);
      expect(record.files[".claude/agents/specdojo-orchestrator.md"]).toEqual({
        sha256: hashContent("agent v1\n"),
        specdojo_version: "0.9.1",
      });
      expect(record.files[".claude/rules/markdown.md"]?.specdojo_version).toBe("0.9.0");
    });

    it("only shows what it would apply in a dry run", async () => {
      const deps = fakeDeps([], { isInteractiveTerminal: false });

      const outcome = await runUpdate(
        { repoRoot, dryRun: true, interactive: true, filesOnly: true, applyUnmodified: true },
        deps,
      );

      expect(outcome.applied).toEqual([]);
      expect(outcome.recorded).toBe(false);
      expect(await repoFile(".claude/agents/specdojo-orchestrator.md")).toBe("agent v0\n");
      expect(deps.output.join("")).toContain(
        "[dry-run] would apply (unchanged since distributed): .claude/agents/specdojo-orchestrator.md",
      );
    });

    it("keeps the unknown origin for copies without a record", async () => {
      await rm(path.join(repoRoot, ".specdojo/distributed-files.json"));
      const deps = fakeDeps([], { isInteractiveTerminal: false });

      const outcome = await runUpdate(
        { repoRoot, dryRun: false, interactive: true, filesOnly: true, applyUnmodified: true },
        deps,
      );

      expect(outcome.candidates.map((candidate) => candidate.origin)).toEqual([
        "unknown",
        "unknown",
      ]);
      expect(outcome.applied).toEqual([]);
    });

    it("cannot be combined with --to", async () => {
      await expect(
        runUpdate(
          { repoRoot, to: "0.9.2", dryRun: true, interactive: true, filesOnly: true },
          fakeDeps(),
        ),
      ).rejects.toThrow("--files-only cannot be combined with --to");
    });
  });

  it("installs from a tarball path given to --to", async () => {
    await writeFiles(dir, { "specdojo-0.9.3.tgz": "" });
    const deps = fakeDeps(["n", "n", "n"]);

    const outcome = await runUpdate(
      { repoRoot, to: "../specdojo-0.9.3.tgz", dryRun: false, interactive: true },
      deps,
    );

    expect(outcome.targetVersion).toBe("0.9.3");
    expect(deps.commands).toContainEqual({
      command: "npm",
      args: ["install", "--save-dev", path.join(dir, "specdojo-0.9.3.tgz")],
    });
  });

  it("stops with the command when the package manager fails", async () => {
    const deps = fakeDeps([], { runCommand: () => Promise.resolve(1) });

    await expect(runUpdate({ repoRoot, dryRun: false, interactive: true }, deps)).rejects.toThrow(
      /exit code 1: npm install/u,
    );
  });

  it("lists an old lefthook.yml and workflow in a dry run without rewriting them", async () => {
    await writeFiles(repoRoot, {
      ".specdojo/specdojo.config.json": '{"version":1,"projects":{}}\n',
      "lefthook.yml": "# old lefthook\n",
      ".github/workflows/specdojo-checks.yml": "# old workflow\n",
    });
    const deps = fakeDeps();

    const outcome = await runUpdate({ repoRoot, dryRun: true, interactive: true }, deps);

    const listed = outcome.candidates.map((candidate) => candidate.entry.destinationRelPath);
    expect(listed).toEqual(
      expect.arrayContaining(["lefthook.yml", ".github/workflows/specdojo-checks.yml"]),
    );
    expect(deps.output.join("")).toContain("config scaffold --lefthook --force");
    expect(await repoFile("lefthook.yml")).toBe("# old lefthook\n");
  });
});
