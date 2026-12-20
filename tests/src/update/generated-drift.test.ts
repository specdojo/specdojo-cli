import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { renderDevcontainerFiles } from "../../../src/devcontainer/scaffold.js";
import { renderGithubActionsWorkflow } from "../../../src/shared/github-actions-scaffold.js";
import {
  LEFTHOOK_TOOL_FILES,
  renderLefthookConfig,
} from "../../../src/shared/lefthook-scaffold.js";
import type { SpecDojoConfig } from "../../../src/shared/specdojo-config.js";
import { collectGeneratedDriftCandidates } from "../../../src/update/generated-drift.js";
import { applyDriftCandidate } from "../../../src/update/scaffold-drift.js";
import { writeFiles } from "./update-fixture.js";

const config = { version: 1, projects: {} } as unknown as SpecDojoConfig;
const POST_CREATE = ".devcontainer/post-create.sh";

let dir: string;
let oldRoot: string;
let newRoot: string;
let repoRoot: string;

async function writeDevcontainer(packageRoot: string, edit?: (text: string) => string) {
  const files = await renderDevcontainerFiles({
    packageRoot,
    repoRoot,
    workspaceName: "ws",
    providers: [],
    editors: [],
    ollama: false,
    cron: false,
    tmux: false,
  });
  await writeFiles(repoRoot, {
    ".devcontainer/devcontainer.json": `${JSON.stringify(files.devcontainer, null, 2)}\n`,
    ...Object.fromEntries(
      Object.entries(files.lifecycleScripts ?? {}).map(([name, content]) => [
        `.devcontainer/${name}`,
        content,
      ]),
    ),
    [POST_CREATE]: edit ? edit(files.postCreateScript) : files.postCreateScript,
    ".devcontainer/remote-host/specdojo-tmux.sh.sample": files.specdojoTmuxScript,
    ".devcontainer/remote-host/ssh-config.sample": files.sshConfigScript,
  });
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "specdojo-update-generated-"));
  oldRoot = path.join(dir, "old");
  newRoot = path.join(dir, "new");
  repoRoot = path.join(dir, "repo");
  // このテストの生成条件で読む原本だけを写し、Windows での準備の I/O を抑える。
  const templates: Record<string, string> = {};
  for (const relPath of [
    "devcontainer/devcontainer.json",
    "devcontainer/post-create.sh",
    ...["prepare-agent-dirs.sh", "post-start.sh", "kill-stale-vscode.sh", "ensure-cron.sh"].map(
      (name) => `devcontainer/${name}`,
    ),
    "devcontainer/remote-host/specdojo-tmux.sh.sample",
    ...LEFTHOOK_TOOL_FILES.map((filename) => `lefthook/tools/${filename}`),
  ]) {
    templates[`templates/${relPath}`] = await readFile(
      path.join(process.cwd(), "templates", ...relPath.split("/")),
      "utf8",
    );
  }
  for (const root of [oldRoot, newRoot]) {
    await writeFiles(root, templates);
  }
  const newPost = path.join(newRoot, "templates", "devcontainer", "post-create.sh");
  await writeFile(newPost, `${await readFile(newPost, "utf8")}# new in this version\n`, "utf8");
  await writeFiles(repoRoot, {
    ".specdojo/specdojo.config.json": '{"version":1,"projects":{}}\n',
  });
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

describe("collectGeneratedDriftCandidates", () => {
  it("reports nothing when the files match or the repository does not use them", async () => {
    await writeFiles(repoRoot, {
      "lefthook.yml": renderLefthookConfig(config),
      ".github/workflows/specdojo-checks.yml": renderGithubActionsWorkflow(config),
    });

    const actual = await collectGeneratedDriftCandidates({ repoRoot, nextRoot: newRoot });

    expect(actual.candidates).toEqual([]);
    expect(actual.skipped).toEqual([]);
  });

  it("compares lifecycle scripts during files-only updates", async () => {
    await writeDevcontainer(oldRoot);
    const template = path.join(newRoot, "templates/devcontainer/post-start.sh");
    await writeFile(template, `${await readFile(template, "utf8")}# updated startup\n`);
    const actual = await collectGeneratedDriftCandidates({ repoRoot, nextRoot: newRoot });
    expect(
      actual.candidates.some((c) => c.entry.destinationRelPath === ".devcontainer/post-start.sh"),
    ).toBe(true);
  });

  it("compares a devcontainer with comments and trailing commas", async () => {
    await writeDevcontainer(oldRoot);
    const file = path.join(repoRoot, ".devcontainer/devcontainer.json");
    const json = await readFile(file, "utf8");
    await writeFile(file, json.replace("{", "{\n  // local comment").replace(/\}\s*$/u, ",\n}\n"));
    const actual = await collectGeneratedDriftCandidates({ repoRoot, nextRoot: newRoot });
    expect(actual.skipped).toEqual([]);
    expect(
      actual.candidates.some(
        (c) => c.entry.destinationRelPath === ".devcontainer/devcontainer.json",
      ),
    ).toBe(true);
  });

  it("reports the location and manual comparison guidance for invalid JSONC", async () => {
    await writeDevcontainer(oldRoot);
    await writeFile(path.join(repoRoot, ".devcontainer/devcontainer.json"), '{\n "name": ,\n}');
    const actual = await collectGeneratedDriftCandidates({ repoRoot, nextRoot: newRoot });
    expect(actual.skipped).toHaveLength(1);
    expect(actual.skipped[0].reason).toContain("line 2, column");
    expect(actual.skipped[0].reason).toContain("templates/devcontainer/devcontainer.json");
    expect(actual.skipped[0].reason).toContain("compare");
  });

  it("marks a file equal to the previous version as unedited", async () => {
    await writeDevcontainer(oldRoot);

    const actual = await collectGeneratedDriftCandidates({
      repoRoot,
      nextRoot: newRoot,
      previousRoot: oldRoot,
    });

    expect(actual.candidates.map((c) => [c.entry.destinationRelPath, c.origin])).toEqual([
      [POST_CREATE, "stale"],
    ]);
  });

  it("marks a file that differs from the previous version as edited and applies it", async () => {
    await writeDevcontainer(oldRoot, (text) => `${text}# my edit\n`);

    const actual = await collectGeneratedDriftCandidates({
      repoRoot,
      nextRoot: newRoot,
      previousRoot: oldRoot,
    });

    expect(actual.candidates.map((c) => c.origin)).toEqual(["modified"]);
    await applyDriftCandidate(actual.candidates[0]);
    expect(await readFile(path.join(repoRoot, POST_CREATE), "utf8")).toContain(
      "new in this version",
    );
  });

  it("does not report a deleted file that the previous version also distributed", async () => {
    await writeDevcontainer(oldRoot);
    await rm(path.join(repoRoot, POST_CREATE));

    const actual = await collectGeneratedDriftCandidates({
      repoRoot,
      nextRoot: newRoot,
      previousRoot: oldRoot,
    });

    expect(actual.candidates).toEqual([]);
  });

  describe("lefthook hook entry files", () => {
    const TOOL = "tools/specdojo-pre-commit.mjs";
    const toolTemplate = (root: string) =>
      path.join(root, "templates", "lefthook", "tools", "specdojo-pre-commit.mjs");

    async function useLefthook(toolContent: string): Promise<void> {
      await writeFiles(repoRoot, {
        "lefthook.yml": renderLefthookConfig(config),
        [TOOL]: toolContent,
      });
      const newTool = toolTemplate(newRoot);
      await writeFile(
        newTool,
        `${await readFile(newTool, "utf8")}// new in this version\n`,
        "utf8",
      );
    }

    it("reports an outdated unedited hook entry as stale", async () => {
      await useLefthook(await readFile(toolTemplate(oldRoot), "utf8"));

      const actual = await collectGeneratedDriftCandidates({
        repoRoot,
        nextRoot: newRoot,
        previousRoot: oldRoot,
      });

      expect(actual.candidates.map((c) => [c.entry.destinationRelPath, c.origin])).toEqual([
        [TOOL, "stale"],
      ]);
    });

    it("reports an edited hook entry as modified", async () => {
      await useLefthook("// my edit\n");

      const actual = await collectGeneratedDriftCandidates({
        repoRoot,
        nextRoot: newRoot,
        previousRoot: oldRoot,
      });

      expect(actual.candidates.map((c) => [c.entry.destinationRelPath, c.origin])).toEqual([
        [TOOL, "modified"],
      ]);
    });
  });

  it("skips a generated file with the reason when the config is missing", async () => {
    await rm(path.join(repoRoot, ".specdojo"), { recursive: true });
    await writeFiles(repoRoot, { "lefthook.yml": "pre-commit:\n" });

    const actual = await collectGeneratedDriftCandidates({ repoRoot, nextRoot: newRoot });

    expect(actual.candidates).toEqual([]);
    expect(actual.skipped).toEqual([
      expect.objectContaining({ group: "lefthook", path: "lefthook.yml" }),
    ]);
  });
});
