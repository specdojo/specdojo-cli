import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { hashContent, readDistributedFiles } from "../../../src/shared/distributed-files.js";
import { runUpdate, type UpdateDeps } from "../../../src/update/run.js";
import { writeFiles, writePackage } from "./update-fixture.js";

let dir: string;
let repoRoot: string;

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
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

interface FakeDeps extends UpdateDeps {
  output: string[];
  questions: string[];
}

function fakeDeps(answers: string[] = [], overrides: Partial<UpdateDeps> = {}): FakeDeps {
  const deps: FakeDeps = {
    output: [],
    questions: [],
    write(text) {
      deps.output.push(text);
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
        isInteractiveTerminal: false,
      });

      const outcome = await runUpdate(
        { repoRoot, dryRun: false, interactive: true, filesOnly: true },
        deps,
      );

      expect(outcome.updated).toBe(false);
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

    it("asks before overwriting edited files and records accepted copies", async () => {
      const deps = fakeDeps(["n", "y"]);
      const outcome = await runUpdate(
        { repoRoot, dryRun: false, interactive: true, filesOnly: true },
        deps,
      );
      expect(deps.questions).toHaveLength(2);
      expect(deps.output.join("")).toContain("edited locally; applying overwrites your edits");
      expect(outcome.applied).toEqual([".claude/rules/markdown.md"]);
      expect(await repoFile(".claude/rules/markdown.md")).toBe("rules v1\n");
      expect(
        readDistributedFiles(repoRoot).files[".claude/rules/markdown.md"]?.specdojo_version,
      ).toBe("0.9.1");
    });

    it("skips by default without changing the copies or their record", async () => {
      const deps = fakeDeps(["", ""]);
      const previousRecord = readDistributedFiles(repoRoot);
      const outcome = await runUpdate(
        { repoRoot, dryRun: false, interactive: true, filesOnly: true },
        deps,
      );
      expect(deps.questions).toHaveLength(2);
      expect(outcome.applied).toEqual([]);
      expect(await repoFile(".claude/agents/specdojo-orchestrator.md")).toBe("agent v0\n");
      expect(await repoFile(".claude/rules/markdown.md")).toBe("rules v0 with my edit\n");
      expect(readDistributedFiles(repoRoot)).toEqual(previousRecord);
    });

    it("retries invalid input and applies all remaining copies with one confirmation", async () => {
      const deps = fakeDeps(["invalid", " A "]);
      const outcome = await runUpdate(
        { repoRoot, dryRun: false, interactive: true, filesOnly: true },
        deps,
      );
      expect(deps.questions).toHaveLength(2);
      expect(deps.output.join("")).toContain("Answer y, n, or a.");
      expect(outcome.applied).toEqual([
        ".claude/agents/specdojo-orchestrator.md",
        ".claude/rules/markdown.md",
      ]);
      expect(await repoFile(".claude/agents/specdojo-orchestrator.md")).toBe("agent v1\n");
      expect(await repoFile(".claude/rules/markdown.md")).toBe("rules v1\n");
      const record = readDistributedFiles(repoRoot);
      for (const relPath of outcome.applied) {
        expect(record.files[relPath]?.sha256).toBe(hashContent(await repoFile(relPath)));
        expect(record.files[relPath]?.specdojo_version).toBe("0.9.1");
      }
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
