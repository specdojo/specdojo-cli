import { existsSync } from "node:fs";
import { appendFile, cp, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { briefCautions, emptyBriefFacts } from "../../../src/orchestrator/brief.js";
import { runProviderScaffold } from "../../../src/shared/provider-scaffold.js";
import { distributedFilesStatus } from "../../../src/update/distributed-status.js";
import { runUpdate, type UpdateDeps } from "../../../src/update/run.js";
import { writeFiles } from "./update-fixture.js";

// 前の版で claude と codex を配ったリポジトリを、skill が 1 つ増えた版へ上げた形（PJR-932S）。
// 配る原本は、このリポジトリの templates をそのまま使う。前の版は、そこから新しい skill を除いたもの。

const NEW_SKILL = "specdojo-commit-message";
const NEW_FILES = [`.agents/skills/${NEW_SKILL}/SKILL.md`, `.claude/skills/${NEW_SKILL}/SKILL.md`];
const STALE_FILE = ".specdojo/codex/orchestrator.md";

let dir: string;
let repoRoot: string;
let packageRoot: string;

async function writePackageFromTemplates(root: string, version: string): Promise<void> {
  await cp(path.join(process.cwd(), "templates"), path.join(root, "templates"), {
    recursive: true,
  });
  await writeFiles(root, {
    "package.json": `${JSON.stringify({ name: "specdojo", version })}\n`,
    "CHANGELOG.md": "# Changelog\n",
  });
}

function quietDeps(output: string[]): UpdateDeps {
  return {
    write: (text) => output.push(text),
    ask: () => Promise.resolve(""),
    isInteractiveTerminal: false,
  };
}

function distributedFilesCautions(status: Awaited<ReturnType<typeof distributedFilesStatus>>) {
  return briefCautions({
    ...emptyBriefFacts(),
    distributedFiles: {
      count: status.candidates.length,
      unchanged: status.unchanged,
      edited: status.edited,
      added: status.added,
      unknown: status.unknown,
    },
  }).filter((caution) => caution.kind === "distributed-files");
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "specdojo-update-new-files-"));
  repoRoot = path.join(dir, "repo");
  packageRoot = path.join(repoRoot, "node_modules/specdojo");
  await writeFiles(repoRoot, {
    "package.json": `${JSON.stringify({ devDependencies: { specdojo: "^0.21.0" } })}\n`,
  });

  // 前の版: 新しい skill が無く、codex の orchestrator の中身が古い。
  const oldRoot = path.join(dir, "old");
  await writePackageFromTemplates(oldRoot, "0.21.0");
  await rm(path.join(oldRoot, "templates/agent-skills", NEW_SKILL), { recursive: true });
  await rm(path.join(oldRoot, "templates/claude/skills", NEW_SKILL), { recursive: true });
  await appendFile(path.join(oldRoot, "templates/codex/orchestrator.md"), "\nold line\n");
  const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  try {
    for (const provider of ["claude", "codex"]) {
      await runProviderScaffold(provider, {
        packageRoot: oldRoot,
        repoRoot,
        force: false,
        dryRun: false,
        showNextSteps: false,
      });
    }
  } finally {
    stdout.mockRestore();
  }

  // 新しい版を入れる。
  await writePackageFromTemplates(packageRoot, "0.22.0");
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("update --files-only after a version that distributes a new skill", () => {
  it("counts the missing skill files, adds them in one --apply-unmodified run, and clears the caution", async () => {
    for (const relPath of NEW_FILES) expect(existsSync(path.join(repoRoot, relPath))).toBe(false);

    const before = await distributedFilesStatus(repoRoot, packageRoot);
    expect(before.candidates.map((candidate) => candidate.entry.destinationRelPath)).toEqual([
      NEW_FILES[0],
      NEW_FILES[1],
      STALE_FILE,
    ]);
    expect([before.unchanged, before.edited, before.added, before.unknown]).toEqual([1, 0, 2, 0]);
    expect(distributedFilesCautions(before)).toMatchObject([
      { count: 3, command: "npx specdojo update --files-only --apply-unmodified" },
    ]);

    const output: string[] = [];
    const outcome = await runUpdate(
      { repoRoot, dryRun: false, interactive: false, filesOnly: true, applyUnmodified: true },
      quietDeps(output),
    );

    expect([...outcome.applied].sort()).toEqual([...NEW_FILES, STALE_FILE].sort());
    for (const relPath of NEW_FILES) expect(existsSync(path.join(repoRoot, relPath))).toBe(true);
    expect(outcome.absent).toEqual([]);
    // 使っていない provider の配布の対象は足さない。
    for (const relPath of [".opencode", "opencode.json", ".specdojo/antigravity", ".github"]) {
      expect(existsSync(path.join(repoRoot, relPath))).toBe(false);
    }
    expect(await readdir(path.join(repoRoot, ".specdojo"))).toEqual(
      expect.arrayContaining(["claude", "codex", "distributed-files.json"]),
    );

    const after = await distributedFilesStatus(repoRoot, packageRoot);
    expect(after.candidates).toEqual([]);
    expect(distributedFilesCautions(after)).toEqual([]);
  });

  it("only lists the missing skill files without --apply-unmodified", async () => {
    const output: string[] = [];
    const outcome = await runUpdate(
      { repoRoot, dryRun: false, interactive: false, filesOnly: true },
      quietDeps(output),
    );

    expect(outcome.applied).toEqual([]);
    expect(outcome.changedFiles).toEqual([]);
    for (const relPath of NEW_FILES) expect(existsSync(path.join(repoRoot, relPath))).toBe(false);
    expect(output.join("")).toContain(
      `${NEW_FILES[0]} (claude; new distributed file; not yet in this repository)`,
    );
  });
});
