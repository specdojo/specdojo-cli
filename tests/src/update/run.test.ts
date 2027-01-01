import { existsSync } from "node:fs";
import { cp, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  hashContent,
  readDistributedFiles,
  retainDistributedFile,
} from "../../../src/shared/distributed-files.js";
import { distributedFilesStatus } from "../../../src/update/distributed-status.js";
import { distributedFilesDoctorChecks } from "../../../src/doctor/doctor.js";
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

    it("compares JSONC devcontainer in a files-only dry run", async () => {
      const templates: Record<string, string> = {};
      for (const file of [
        "devcontainer.json",
        "post-create.sh",
        "prepare-agent-dirs.sh",
        "post-start.sh",
        "kill-stale-vscode.sh",
        "install-d2.sh",
        "remote-host/specdojo-tmux.sh.sample",
      ]) {
        templates[`node_modules/specdojo/templates/devcontainer/${file}`] = await readFile(
          path.join(process.cwd(), "templates/devcontainer", file),
          "utf8",
        );
      }
      await writeFiles(repoRoot, {
        ...templates,
        ".devcontainer/devcontainer.json": '{\n // comment\n "name": "workspace",\n}\n',
      });
      const deps = fakeDeps([], { isInteractiveTerminal: false });
      const outcome = await runUpdate(
        { repoRoot, dryRun: true, interactive: true, filesOnly: true },
        deps,
      );
      expect(outcome.skipped.some((item) => item.path === ".devcontainer/devcontainer.json")).toBe(
        false,
      );
      expect(
        outcome.candidates.some(
          (item) => item.entry.destinationRelPath === ".devcontainer/devcontainer.json",
        ),
      ).toBe(true);
      expect(deps.output.join("")).not.toContain("not compared");
    });

    it("reports the position and manual comparison guidance for invalid JSONC", async () => {
      await writeFiles(repoRoot, { ".devcontainer/devcontainer.json": '{\n "name": ,\n}' });
      const deps = fakeDeps([], { isInteractiveTerminal: false });
      await runUpdate({ repoRoot, dryRun: true, interactive: true, filesOnly: true }, deps);
      const output = deps.output.join("");
      expect(output).toContain("not compared");
      expect(output).toContain(".devcontainer/devcontainer.json (devcontainer)");
      expect(output).toContain("line 2, column 10");
      expect(output).toContain("compare .devcontainer/devcontainer.json manually");
      expect(output).toContain("templates/devcontainer/devcontainer.json");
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

    describe("new distributed files (PJR-932S)", () => {
      const sharedSkill = ".agents/skills/specdojo-commit-message/SKILL.md";
      const claudeSkill = ".claude/skills/specdojo-commit-message/SKILL.md";
      const removed = ".agents/skills/specdojo-register/SKILL.md";
      const declined = ".claude/rules/optional.md";
      let packageRoot: string;

      beforeEach(async () => {
        packageRoot = path.join(repoRoot, "node_modules/specdojo");
        await writeFiles(packageRoot, {
          // 新しく配るファイル。手元にも記録にも無い。
          "templates/agent-skills/specdojo-commit-message/SKILL.md": "commit message skill\n",
          "templates/claude/skills/specdojo-commit-message/SKILL.md": "claude wrapper\n",
          // 配った記録があるのに手元に無い（利用者が消した）。
          "templates/agent-skills/specdojo-register/SKILL.md": "register skill\n",
          // 「置かない」と記録した。
          "templates/claude/rules/optional.md": "optional\n",
          // 使っていない provider のファイル。
          "templates/codex/orchestrator.md": "codex\n",
        });
        const record = readDistributedFiles(repoRoot);
        record.files[removed] = {
          sha256: hashContent("register skill\n"),
          specdojo_version: "0.9.0",
        };
        await writeFiles(repoRoot, {
          ".specdojo/distributed-files.json": `${JSON.stringify(record)}\n`,
        });
        await retainDistributedFile(repoRoot, declined, undefined, "optional\n", "0.9.1", "unused");
      });

      it("adds them with --apply-unmodified and leaves removed and declined files absent", async () => {
        const before = await distributedFilesStatus(repoRoot, packageRoot);
        expect([before.candidates.length, before.unchanged, before.edited, before.added]).toEqual([
          4, 1, 1, 2,
        ]);
        const deps = fakeDeps([], { isInteractiveTerminal: false });

        const outcome = await runUpdate(
          { repoRoot, dryRun: false, interactive: true, filesOnly: true, applyUnmodified: true },
          deps,
        );

        expect(outcome.applied).toEqual([
          sharedSkill,
          ".claude/agents/specdojo-orchestrator.md",
          claudeSkill,
        ]);
        expect(await repoFile(sharedSkill)).toBe("commit message skill\n");
        expect(await repoFile(claudeSkill)).toBe("claude wrapper\n");
        for (const relPath of [removed, declined, ".specdojo/codex/orchestrator.md"]) {
          expect(existsSync(path.join(repoRoot, relPath))).toBe(false);
        }
        expect(outcome.absent.map((file) => [file.destinationRelPath, file.cause])).toEqual([
          [removed, "removed"],
          [declined, "declined"],
        ]);
        const output = deps.output.join("");
        expect(output).toContain(`Added (new distributed file): ${sharedSkill}`);
        expect(output).toContain(
          `${removed} (claude; removed from this repository after it was distributed)`,
        );
        expect(output).toContain(
          `${declined} (claude; left absent by your recorded decision: unused)`,
        );
        expect(output).toContain("npx specdojo config scaffold --provider claude");
        const record = readDistributedFiles(repoRoot);
        expect(record.files[sharedSkill]).toEqual({
          sha256: hashContent("commit message skill\n"),
          specdojo_version: "0.9.1",
        });
        expect(record.retained?.[declined]?.reason).toBe("unused");

        // 残るのは手を加えた写しだけ。新しく配るファイルの不足は数えなくなる。
        const after = await distributedFilesStatus(repoRoot, packageRoot);
        expect([after.candidates.length, after.edited, after.added]).toEqual([1, 1, 0]);
        const again = await runUpdate(
          { repoRoot, dryRun: false, interactive: true, filesOnly: true, applyUnmodified: true },
          fakeDeps([], { isInteractiveTerminal: false }),
        );
        expect(again.applied).toEqual([]);
      });

      it("lists them apart from removed files with how to add each, without writing", async () => {
        const deps = fakeDeps([], { isInteractiveTerminal: false });
        const previousRecord = readDistributedFiles(repoRoot);

        const outcome = await runUpdate(
          { repoRoot, dryRun: false, interactive: true, filesOnly: true },
          deps,
        );

        expect(outcome.applied).toEqual([]);
        expect(outcome.changedFiles).toEqual([]);
        expect(existsSync(path.join(repoRoot, sharedSkill))).toBe(false);
        expect(readDistributedFiles(repoRoot)).toEqual(previousRecord);
        const output = deps.output.join("");
        expect(output).toContain(
          `${sharedSkill} (claude; new distributed file; not yet in this repository)`,
        );
        expect(output).toContain(
          "Or update only the unchanged copies and add the new distributed files without asking: npx specdojo update --files-only --apply-unmodified",
        );
        expect(output).toContain("removed from this repository after it was distributed");
        expect(output).toContain("2 new and not yet added");
      });

      it("points to --files-only for a provider that is given no work", async () => {
        await writeFiles(repoRoot, {
          ".specdojo/specdojo.config.json": '{"version":1,"projects":{}}\n',
          ".specdojo/agent-members.yaml": "version: 1\nmembers: []\n",
          ".specdojo/exec-defaults.yaml": "auto_select_providers: [codex]\n",
        });
        const deps = fakeDeps([], { isInteractiveTerminal: false });

        await runUpdate({ repoRoot, dryRun: true, interactive: true, filesOnly: true }, deps);

        const output = deps.output.join("");
        expect(output).toContain("config scaffold --provider claude --files-only --force");
        expect(output).toContain("config scaffold --provider claude --files-only\n");
        expect(existsSync(path.join(repoRoot, ".specdojo/codex/orchestrator.md"))).toBe(false);
      });

      it("only shows what it would add in a dry run", async () => {
        const deps = fakeDeps([], { isInteractiveTerminal: false });

        const outcome = await runUpdate(
          { repoRoot, dryRun: true, interactive: true, filesOnly: true, applyUnmodified: true },
          deps,
        );

        expect(outcome.applied).toEqual([]);
        expect(outcome.recorded).toBe(false);
        expect(existsSync(path.join(repoRoot, sharedSkill))).toBe(false);
        expect(deps.output.join("")).toContain(
          `[dry-run] would add (new distributed file): ${sharedSkill}`,
        );
      });

      it("adds a missing file without any record, since nothing is overwritten", async () => {
        await rm(path.join(repoRoot, ".specdojo/distributed-files.json"));

        const outcome = await runUpdate(
          { repoRoot, dryRun: false, interactive: true, filesOnly: true, applyUnmodified: true },
          fakeDeps([], { isInteractiveTerminal: false }),
        );

        // 記録が無いと消したものと見分けられないため、無いファイルはすべて足す。違う写しは上書きしない。
        expect(outcome.applied).toEqual([sharedSkill, removed, declined, claudeSkill]);
        expect(await repoFile(".claude/agents/specdojo-orchestrator.md")).toBe("agent v0\n");
      });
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
      expect(deps.output.join("")).toContain("Answer y, n, a, or k.");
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

    it("retains local edits and absent files with reasons, and reviews changed decisions", async () => {
      const packageRoot = path.join(repoRoot, "node_modules/specdojo");
      const missing = ".claude/rules/new.md";
      await writeFiles(packageRoot, { "templates/claude/rules/new.md": "new rule\n" });
      // 順番: agent、markdown、new。空の理由は受け付けない。
      const deps = fakeDeps(["k", "", "shared agent", "k", "shared rules", "k", "unused rule"]);
      const outcome = await runUpdate({ repoRoot, dryRun: false, interactive: true }, deps);
      expect(outcome.applied).toEqual([]);
      expect(outcome.recorded).toBe(true);
      expect(outcome.changedFiles).toEqual([".specdojo/distributed-files.json"]);
      expect(deps.output.join("")).toContain("3 retained, 0 left");
      expect(deps.output.join("")).toContain("A non-empty reason is required");
      expect(readDistributedFiles(repoRoot).retained?.[missing]).toMatchObject({
        local_sha256: null,
        source_sha256: hashContent("new rule\n"),
        specdojo_version: "0.9.1",
        reason: "unused rule",
      });
      expect((await distributedFilesStatus(repoRoot, packageRoot)).candidates).toEqual([]);
      const repeated = await runUpdate({ repoRoot, dryRun: false, interactive: false }, fakeDeps());
      expect(repeated.candidates).toEqual([]);
      expect(repeated.recorded).toBe(false);

      await writeFiles(packageRoot, { "templates/claude/rules/new.md": "new rule v2\n" });
      await writeFiles(repoRoot, { ".claude/rules/markdown.md": "another local edit\n" });
      const status = await distributedFilesStatus(repoRoot, packageRoot);
      expect(status.candidates).toHaveLength(2);
      expect(status.edited).toBe(2);
      const detail = distributedFilesDoctorChecks(status, "0.9.1")[0].detail;
      expect(detail).toContain("source changed");
      expect(detail).toContain("local file changed");
      expect(detail).toContain("unused rule");
      expect(detail).toContain("shared rules");
      expect(detail).toContain("update --files-only");
      const dryDeps = fakeDeps();
      const dry = await runUpdate(
        { repoRoot, dryRun: true, interactive: true, applyUnmodified: true },
        dryDeps,
      );
      expect(dry.candidates).toHaveLength(2);
      expect(dryDeps.questions).toEqual([]);
      expect(dry.recorded).toBe(false);
      const reviewed = await runUpdate(
        { repoRoot, dryRun: false, interactive: true, applyUnmodified: true },
        fakeDeps(["k", "revised local rules", "y"]),
      );
      expect(reviewed.applied).toEqual([missing]);
      expect(readDistributedFiles(repoRoot).retained?.[missing]).toBeUndefined();
      expect(await repoFile(missing)).toBe("new rule v2\n");
      expect((await distributedFilesStatus(repoRoot, packageRoot)).candidates).toEqual([]);
    });

    it("reports a deleted retained copy and an added previously absent copy", async () => {
      const packageRoot = path.join(repoRoot, "node_modules/specdojo");
      const agent = ".claude/agents/specdojo-orchestrator.md";
      const absent = ".claude/rules/optional.md";
      await retainDistributedFile(repoRoot, agent, "agent v0\n", "agent v1\n", "0.9.1", "shared");
      await writeFiles(packageRoot, { "templates/claude/rules/optional.md": "optional\n" });
      await retainDistributedFile(repoRoot, absent, undefined, "optional\n", "0.9.1", "unused");
      await rm(path.join(repoRoot, agent));
      await writeFiles(repoRoot, { [absent]: "added locally\n" });
      const candidates = (await distributedFilesStatus(repoRoot, packageRoot)).candidates;
      expect(
        candidates.find((item) => item.entry.destinationRelPath === agent)?.reviewReason,
      ).toContain("local file changed");
      expect(
        candidates.find((item) => item.entry.destinationRelPath === absent)?.reviewReason,
      ).toContain("local file changed");
    });

    it("does not silently accept a changed source that now matches the retained copy", async () => {
      const relPath = ".claude/rules/markdown.md";
      await retainDistributedFile(
        repoRoot,
        relPath,
        "rules v0 with my edit\n",
        "old source\n",
        "0.9.0",
        "shared",
      );
      await writeFiles(repoRoot, {
        "node_modules/specdojo/templates/claude/rules/markdown.md": "rules v0 with my edit\n",
      });
      const outcome = await runUpdate({ repoRoot, dryRun: false, interactive: false }, fakeDeps());
      expect(
        outcome.candidates.find((item) => item.entry.destinationRelPath === relPath)?.reviewReason,
      ).toContain("source changed");
      expect(readDistributedFiles(repoRoot).retained?.[relPath]?.source_sha256).toBe(
        hashContent("old source\n"),
      );
    });

    it("keeps generated files under the same retention rules", async () => {
      await writeFiles(repoRoot, {
        ".specdojo/specdojo.config.json": '{"version":1,"projects":{}}\n',
        "lefthook.yml": "# local hooks\n",
      });
      const first = await runUpdate({ repoRoot, dryRun: true, interactive: false }, fakeDeps());
      const hooks = first.candidates.find(
        (item) => item.entry.destinationRelPath === "lefthook.yml",
      )!;
      await retainDistributedFile(
        repoRoot,
        "lefthook.yml",
        hooks.currentContent,
        hooks.nextContent,
        "0.9.1",
        "shared hooks",
      );
      const second = await runUpdate({ repoRoot, dryRun: false, interactive: false }, fakeDeps());
      expect(
        second.candidates.some((item) => item.entry.destinationRelPath === "lefthook.yml"),
      ).toBe(false);
      await writeFiles(repoRoot, { "lefthook.yml": "# changed local hooks\n" });
      const third = await runUpdate({ repoRoot, dryRun: true, interactive: false }, fakeDeps());
      expect(
        third.candidates.find((item) => item.entry.destinationRelPath === "lefthook.yml")
          ?.reviewReason,
      ).toContain("shared hooks");
    });

    it("records devcontainer decisions that stay valid in a differently named clone", async () => {
      const relPath = ".devcontainer/devcontainer.json";
      await cp(
        path.join(process.cwd(), "templates/devcontainer"),
        path.join(repoRoot, "node_modules/specdojo/templates/devcontainer"),
        { recursive: true },
      );
      await writeFiles(repoRoot, { [relPath]: '{ "name": "my own container" }\n' });
      const listed = await runUpdate({ repoRoot, dryRun: true, interactive: false }, fakeDeps());
      expect(listed.candidates.map((item) => item.entry.destinationRelPath)).toContain(relPath);
      await runUpdate(
        { repoRoot, dryRun: false, interactive: true },
        fakeDeps(listed.candidates.flatMap(() => ["k", "own setup"])),
      );

      const clone = path.join(dir, "elsewhere/node");
      await cp(repoRoot, clone, { recursive: true });
      const packageRoot = path.join(clone, "node_modules/specdojo");
      expect((await distributedFilesStatus(clone, packageRoot)).candidates).toEqual([]);
    });

    it("continues reviewing absent provider files after all local provider markers are gone", async () => {
      const packageRoot = path.join(repoRoot, "node_modules/specdojo");
      const agent = ".claude/agents/specdojo-orchestrator.md";
      const rules = ".claude/rules/markdown.md";
      await rm(path.join(repoRoot, ".claude"), { recursive: true });
      await retainDistributedFile(repoRoot, agent, undefined, "agent v1\n", "0.9.0", "no agents");
      await retainDistributedFile(repoRoot, rules, undefined, "rules v1\n", "0.9.0", "no rules");
      expect((await distributedFilesStatus(repoRoot, packageRoot)).candidates).toEqual([]);
      await writeFiles(packageRoot, {
        "templates/claude/agents/specdojo-orchestrator.md": "agent v2\n",
      });
      const status = await distributedFilesStatus(repoRoot, packageRoot);
      expect(status.candidates).toHaveLength(1);
      expect(status.candidates[0].reviewReason).toContain("no agents");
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
