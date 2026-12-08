import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { load } from "js-yaml";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GITHUB_ACTIONS_WORKFLOW_PATH,
  renderGithubActionsWorkflow,
  runGithubActionsScaffold,
} from "../../../src/shared/github-actions-scaffold.js";
import type { SpecDojoConfig } from "../../../src/shared/specdojo-config.js";

const packageRoot = process.cwd();

const config: SpecDojoConfig = {
  version: 1,
  current_project: "prj-0002",
  projects: {
    "prj-0002": { base_path: "docs/ja/projects/prj-0002" },
    "prj-0001": {
      base_path: "docs/ja/projects/prj-0001",
      sync: { enabled: true, branches: { "exec-events": { branch: "custom/events" } } },
    },
  },
};

interface Workflow {
  on: { push: { branches: string[] }; pull_request: null; workflow_dispatch: null };
  jobs: Record<string, { steps: Array<{ name?: string; run?: string }> }>;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("renderGithubActionsWorkflow", () => {
  it("skips sync branch pushes and runs on the integration branch and pull requests", () => {
    const workflow = load(renderGithubActionsWorkflow(config)) as Workflow;

    expect(workflow.on.push.branches).toEqual([
      "**",
      "!project/*/sync/**",
      "!project/*/register",
      "!custom/events",
    ]);
    expect(Object.keys(workflow.on)).toEqual(["push", "pull_request", "workflow_dispatch"]);
  });

  it("scans tracked records and checks the record layout of every project", () => {
    const workflow = load(renderGithubActionsWorkflow(config)) as Workflow;
    const runs = (job: string) => workflow.jobs[job]!.steps.flatMap((step) => step.run ?? []);

    expect(runs("evidence-secret-scan")).toEqual([
      "node tools/specdojo-evidence-scan.mjs --tracked",
    ]);
    expect(runs("run-record-layout")).toEqual([
      "npm ci",
      "npx --no-install specdojo exec validate --project prj-0001 --records-only",
      "npx --no-install specdojo exec validate --project prj-0002 --records-only",
    ]);
  });
});

describe("runGithubActionsScaffold", () => {
  it("writes the workflow and the scan entry, and keeps existing files without force", async () => {
    const repoRoot = mkdtempSync(join(tmpdir(), "specdojo-github-actions-"));
    const output: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });
    try {
      await runGithubActionsScaffold({
        packageRoot,
        repoRoot,
        config,
        force: false,
        dryRun: false,
      });
      expect(readFileSync(join(repoRoot, GITHUB_ACTIONS_WORKFLOW_PATH), "utf8")).toBe(
        renderGithubActionsWorkflow(config),
      );
      expect(existsSync(join(repoRoot, "tools/specdojo-evidence-scan.mjs"))).toBe(true);

      writeFileSync(join(repoRoot, GITHUB_ACTIONS_WORKFLOW_PATH), "keep: true\n", "utf8");
      await runGithubActionsScaffold({
        packageRoot,
        repoRoot,
        config,
        force: false,
        dryRun: false,
      });
      expect(readFileSync(join(repoRoot, GITHUB_ACTIONS_WORKFLOW_PATH), "utf8")).toBe(
        "keep: true\n",
      );
      expect(output.join("")).toContain(
        `Skipped (already exists): ${GITHUB_ACTIONS_WORKFLOW_PATH}`,
      );

      await runGithubActionsScaffold({ packageRoot, repoRoot, config, force: true, dryRun: false });
      expect(readFileSync(join(repoRoot, GITHUB_ACTIONS_WORKFLOW_PATH), "utf8")).toBe(
        renderGithubActionsWorkflow(config),
      );
    } finally {
      rmSync(repoRoot, { recursive: true, force: true });
    }
  });

  it("writes nothing during dry-run", async () => {
    const repoRoot = mkdtempSync(join(tmpdir(), "specdojo-github-actions-dry-"));
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    try {
      mkdirSync(join(repoRoot, "tools"));
      await runGithubActionsScaffold({ packageRoot, repoRoot, config, force: false, dryRun: true });

      expect(existsSync(join(repoRoot, GITHUB_ACTIONS_WORKFLOW_PATH))).toBe(false);
      expect(existsSync(join(repoRoot, "tools/specdojo-evidence-scan.mjs"))).toBe(false);
    } finally {
      rmSync(repoRoot, { recursive: true, force: true });
    }
  });
});
