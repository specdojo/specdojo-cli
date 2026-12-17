import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { runAgentPlan } from "../../../src/exec/agent-plan.js";
import {
  agentReadOnlyRootArguments,
  withAgentReadOnlyRoots,
} from "../../../src/exec/agent-read-roots.js";
import { claudeRulePath } from "../../../src/exec/task-repos.js";
import { runGrade } from "../../../src/grade/run.js";
import { gradeAgentReadRoots, resolveSafeMarkdownPath } from "../../../src/grade/targets.js";
import { readGradeResult } from "../../../src/grade/result.js";
import { GRADE_RUN_MARKERS, writeGradeRunFixture } from "../../helpers/grade-run-fixture.js";

const CLI_DOCUMENT = "docs/ja/specdojo/rulebooks/cli-rulebook.md";
const originalCwd = process.cwd();
let directory: string;
let mainRoot: string;
let worktreeRoot: string;
let cliRoot: string;

// A linked worktree as `grade run --worktree` creates it: `.git` is a file pointing into the main
// checkout's `.git/worktrees/<name>`, and the worktree lives away from the main checkout.
function writeProject(root: string): void {
  writeGradeRunFixture(root);
  const configPath = join(root, ".specdojo/specdojo.config.json");
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  config.projects.test.repos = [{ name: "cli", path: "../specdojo-cli" }];
  writeFileSync(configPath, JSON.stringify(config));
}

beforeEach(() => {
  directory = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-grade-worktree-paths-")));
  mainRoot = join(directory, "project");
  cliRoot = join(directory, "specdojo-cli");
  worktreeRoot = join(directory, "worktrees", "grade", "project-run");
  writeProject(mainRoot);
  writeProject(worktreeRoot);
  mkdirSync(join(mainRoot, ".git", "worktrees", "project-run"), { recursive: true });
  writeFileSync(
    join(worktreeRoot, ".git"),
    `gitdir: ${join(mainRoot, ".git", "worktrees", "project-run")}\n`,
  );
  const document = join(cliRoot, CLI_DOCUMENT);
  mkdirSync(dirname(document), { recursive: true });
  writeFileSync(
    document,
    "---\nspecdojo:\n  id: specdojo:cli-rulebook\n  type: rulebook\n  status: draft\n  rulebook: none\n---\n\n# CLI\n\nContent to grade.\n",
  );
  process.chdir(worktreeRoot);
});

afterEach(() => {
  process.chdir(originalCwd);
  rmSync(directory, { recursive: true, force: true });
});

describe("grade paths of declared repositories inside a linked worktree", () => {
  it.each([`../specdojo-cli/${CLI_DOCUMENT}`, `cli:${CLI_DOCUMENT}`])(
    "resolves %s to the declared repository document",
    (input) => {
      expect(resolveSafeMarkdownPath(input, worktreeRoot, "test")).toBe(
        join(cliRoot, CLI_DOCUMENT),
      );
    },
  );

  it("still rejects a main-checkout-relative path outside every declared repository", () => {
    mkdirSync(join(directory, "other"), { recursive: true });
    writeFileSync(join(directory, "other", "doc.md"), "---\nspecdojo:\n  id: x\n---\n");

    expect(() => resolveSafeMarkdownPath("../other/doc.md", worktreeRoot, "test")).toThrow(
      /outside repository or declared project.repos/,
    );
  });

  it("gives the grader the declared repository roots to read", () => {
    expect(gradeAgentReadRoots("test", worktreeRoot)).toEqual([cliRoot]);
  });

  it("grades the path printed by grade list and stores the result under the repository", async () => {
    const executePlan = vi.fn<typeof runAgentPlan>().mockResolvedValue({
      actor: "actual-grader",
      command: "test",
      execution: { result: "success", exitCode: 0, stdout: GRADE_RUN_MARKERS, stderr: "" },
    });

    await runGrade(
      {
        target: "kata",
        project: "test",
        paths: [`../specdojo-cli/${CLI_DOCUMENT}`],
        runId: "cli-worktree",
      },
      { executePlan, resolveActor: () => "actual-grader" },
    );

    expect(executePlan).toHaveBeenCalledTimes(1);
    expect(executePlan.mock.calls[0][0].readRoots).toEqual([cliRoot]);
    expect(
      readGradeResult(join(worktreeRoot, "execution/grade/results/cli/specdojo.cli-rulebook.yaml")),
    ).toMatchObject({ graded_by: "actual-grader" });
  });
});

describe("read-only agent roots", () => {
  // OS の絶対パスで作る（Windows では C:\work\...）。
  const root = resolve("/work/specdojo-cli");
  const slashed = root.replaceAll("\\", "/");

  it("adds the directory to claude and denies edits there", () => {
    expect(agentReadOnlyRootArguments("claude", [root])).toEqual([
      "--add-dir",
      root,
      "--disallowedTools",
      `Edit(/${claudeRulePath(root).replaceAll("\\", "/")}/**)`,
    ]);
  });

  it("adds the directory to copilot and denies writes there", () => {
    expect(agentReadOnlyRootArguments("copilot", [root])).toEqual([
      "--add-dir",
      root,
      "--deny-tool",
      `write(${slashed}/**)`,
    ]);
  });

  it("passes the directory to the antigravity launcher before the agy arguments", () => {
    const command =
      'specdojo agent launch --provider antigravity --role review -- --model m -p "$(cat)"';

    expect(withAgentReadOnlyRoots(command, "antigravity", [root, root], { project: "test" })).toBe(
      `specdojo agent launch '--reference-dir' '${root}' '--project' 'test' ` +
        '--provider antigravity --role review -- --model m -p "$(cat)"',
    );
    expect(withAgentReadOnlyRoots(command, "antigravity", [])).toBe(command);
  });

  it("leaves a command that runs agy directly unchanged", () => {
    const command = 'agy --model m -p "$(cat)"';
    expect(withAgentReadOnlyRoots(command, "antigravity", [root])).toBe(command);
  });

  it.each(["codex", "custom"] as const)(
    "leaves the %s command unchanged because it has no read-only flag",
    (provider) => {
      expect(withAgentReadOnlyRoots("agent run", provider, [root])).toBe("agent run");
    },
  );

  it("allows reading and denies edits for the opencode agent through its config", () => {
    const command = withAgentReadOnlyRoots(
      "opencode run --agent opencode-review",
      "opencode",
      [root],
      { cwd: resolve(root, "../project"), env: {} },
    );

    const match = /^OPENCODE_CONFIG_CONTENT='([^']*)' opencode run/.exec(command);
    expect(match).not.toBeNull();
    const permission = JSON.parse(match![1]).agent["opencode-review"].permission;
    expect(permission.external_directory[`${slashed}/**`]).toBe("allow");
    expect(permission.edit["../specdojo-cli/**"]).toBe("deny");
  });

  it("returns the command unchanged without directories", () => {
    expect(withAgentReadOnlyRoots("claude -p", "claude", [])).toBe("claude -p");
  });
});
