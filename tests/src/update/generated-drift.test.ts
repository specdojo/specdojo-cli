import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  renderDevcontainerFiles,
  type RenderDevcontainerOptions,
} from "../../../src/devcontainer/scaffold.js";
import {
  readDistributedFiles,
  recordDistributedFiles,
  retainDistributedFile,
} from "../../../src/shared/distributed-files.js";
import { renderGithubActionsWorkflow } from "../../../src/shared/github-actions-scaffold.js";
import {
  LEFTHOOK_TOOL_FILES,
  renderLefthookConfig,
} from "../../../src/shared/lefthook-scaffold.js";
import type { SpecDojoConfig } from "../../../src/shared/specdojo-config.js";
import { collectGeneratedDriftCandidates } from "../../../src/update/generated-drift.js";
import { applyDriftCandidate, isNewDistributedFile } from "../../../src/update/scaffold-drift.js";
import { writeFiles } from "./update-fixture.js";

const config = { version: 1, projects: {} } as unknown as SpecDojoConfig;
const POST_CREATE = ".devcontainer/post-create.sh";

let dir: string;
let oldRoot: string;
let newRoot: string;
let repoRoot: string;

async function writeDevcontainer(
  packageRoot: string,
  edit?: (text: string) => string,
  options: Partial<RenderDevcontainerOptions> = {},
) {
  const files = await renderDevcontainerFiles({
    packageRoot,
    repoRoot,
    workspaceName: "ws",
    providers: [],
    editors: [],
    ollama: false,
    cron: false,
    tmux: false,
    ...options,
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
    ...(files.tmuxConfTemplate ? { ".devcontainer/tmux.conf": files.tmuxConfTemplate } : {}),
    ...(files.emacsInitTemplate ? { ".devcontainer/emacs/init.el": files.emacsInitTemplate } : {}),
    ...(files.vimrcTemplate ? { ".devcontainer/vim/vimrc": files.vimrcTemplate } : {}),
  });
}

async function lefthookTools(): Promise<Record<string, string>> {
  const root = path.join(newRoot, "templates", "lefthook", "tools");
  return Object.fromEntries(
    await Promise.all(
      LEFTHOOK_TOOL_FILES.map(async (filename): Promise<[string, string]> => [
        `tools/${filename}`,
        await readFile(path.join(root, filename), "utf8"),
      ]),
    ),
  );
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
    ...[
      "prepare-agent-dirs.sh",
      "post-start.sh",
      "kill-stale-vscode.sh",
      "install-d2.sh",
      "ensure-cron.sh",
    ].map((name) => `devcontainer/${name}`),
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
      ...(await lefthookTools()),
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

  describe("files added by a later version, without the previous version (PJR-Q4K0)", () => {
    const D2_SCRIPT = ".devcontainer/install-d2.sh";
    const missing = (actual: Awaited<ReturnType<typeof collectGeneratedDriftCandidates>>) =>
      actual.candidates
        .filter(({ kind }) => kind === "missing")
        .map(({ entry, origin }) => [entry.destinationRelPath, origin]);

    beforeEach(async () => {
      await writeDevcontainer(newRoot);
    });

    it("treats a file absent from the record of its group as newly distributed", async () => {
      const content = await readFile(path.join(repoRoot, D2_SCRIPT), "utf8");
      await rm(path.join(repoRoot, D2_SCRIPT));
      const post = await readFile(path.join(repoRoot, POST_CREATE), "utf8");
      await recordDistributedFiles(repoRoot, [POST_CREATE], "0.23.4");

      const actual = await collectGeneratedDriftCandidates({
        repoRoot,
        nextRoot: newRoot,
        record: readDistributedFiles(repoRoot),
      });

      expect(actual.candidates).toHaveLength(1);
      expect(isNewDistributedFile(actual.candidates[0])).toBe(true);
      expect(missing(actual)).toEqual([[D2_SCRIPT, "new-file"]]);
      await applyDriftCandidate(actual.candidates[0]);
      expect(await readFile(path.join(repoRoot, D2_SCRIPT), "utf8")).toBe(content);
      expect(await readFile(path.join(repoRoot, POST_CREATE), "utf8")).toBe(post);
    });

    it("leaves out a file removed after it was distributed or declined", async () => {
      await recordDistributedFiles(repoRoot, [POST_CREATE, D2_SCRIPT], "0.23.5");
      await rm(path.join(repoRoot, D2_SCRIPT));
      const removed = await collectGeneratedDriftCandidates({
        repoRoot,
        nextRoot: newRoot,
        record: readDistributedFiles(repoRoot),
      });
      expect(removed.candidates).toEqual([]);

      await rm(path.join(repoRoot, ".specdojo/distributed-files.json"));
      await recordDistributedFiles(repoRoot, [POST_CREATE], "0.23.4");
      const source = await readFile(
        path.join(newRoot, "templates/devcontainer/install-d2.sh"),
        "utf8",
      );
      await retainDistributedFile(repoRoot, D2_SCRIPT, undefined, source, "0.23.5", "no site");
      const declined = await collectGeneratedDriftCandidates({
        repoRoot,
        nextRoot: newRoot,
        record: readDistributedFiles(repoRoot),
      });
      expect(declined.candidates).toEqual([]);
    });

    it("only reports the file as unknown when the group has no record", async () => {
      await rm(path.join(repoRoot, D2_SCRIPT));

      const actual = await collectGeneratedDriftCandidates({ repoRoot, nextRoot: newRoot });

      expect(missing(actual)).toEqual([[D2_SCRIPT, "unknown"]]);
      expect(actual.candidates.some(isNewDistributedFile)).toBe(false);
    });

    it("does not add hook tools because only the shared workflow tool is recorded", async () => {
      const shared = "tools/specdojo-evidence-scan.mjs";
      await writeFiles(repoRoot, {
        "lefthook.yml": "pre-commit:\n",
        [shared]: (await lefthookTools())[shared],
      });
      await recordDistributedFiles(repoRoot, [shared], "0.23.5");

      const actual = await collectGeneratedDriftCandidates({
        repoRoot,
        nextRoot: newRoot,
        record: readDistributedFiles(repoRoot),
      });

      expect(missing(actual).length).toBeGreaterThan(0);
      expect(missing(actual).every(([, origin]) => origin === "unknown")).toBe(true);
    });
  });

  describe("devcontainer preset detection (PJR-26KJ, PJR-DRY5)", () => {
    const JSON_PATH = ".devcontainer/devcontainer.json";
    const APT = "ghcr.io/rocker-org/devcontainer-features/apt-packages:1";
    const packageRoot = process.cwd();

    interface ContainerJson {
      features: Record<string, { packages: string }>;
      customizations: { vscode: { extensions: string[] } };
      postAttachCommand: string;
    }

    async function editJson(edit: (json: ContainerJson) => void): Promise<void> {
      const file = path.join(repoRoot, JSON_PATH);
      const json = JSON.parse(await readFile(file, "utf8")) as ContainerJson;
      edit(json);
      await writeFile(file, `${JSON.stringify(json, null, 2)}\n`);
    }

    const collect = () => collectGeneratedDriftCandidates({ repoRoot, nextRoot: packageRoot });

    /** 0.21.0 までの recommended の写し。検索と shell の道具と、fd のリンクが無い。 */
    async function writeOldRecommended(options: Partial<RenderDevcontainerOptions>) {
      await writeDevcontainer(
        packageRoot,
        (text) => text.replace(/# Debian installs fd as fdfind\.[\s\S]*?\nfi\n\n/u, ""),
        { ...options, preset: "recommended" },
      );
      await editJson((json) => {
        json.features[APT].packages = [
          "gh,tmux",
          ...(options.cron ? ["cron"] : []),
          "emacs-nox,ripgrep,vim-nox",
        ].join(",");
      });
    }

    /** 0.21.0 までの full の写し。拡張の一覧の最後に Slidev がある。ほかの中身は今の full と同じ。 */
    async function writeOldFull(): Promise<void> {
      await writeDevcontainer(packageRoot, undefined, { preset: "full", providers: ["claude"] });
      await editJson((json) => json.customizations.vscode.extensions.push("antfu.slidev"));
    }

    // minimal の中身は 0.21.0 と同じため、新しい版の描画が前の版の写しを兼ねる。
    it.each<[string, Partial<RenderDevcontainerOptions>]>([
      ["minimal", { preset: "minimal" }],
      ["minimal with every option", { preset: "minimal", ollama: true, cron: true, tmux: true }],
      ["recommended", { preset: "recommended" }],
      ["recommended with Ollama and cron", { preset: "recommended", ollama: true, cron: true }],
      ["full", { preset: "full" }],
    ])("reports nothing for an unedited %s copy", async (_name, options) => {
      await writeDevcontainer(packageRoot, undefined, options);

      expect(await collect()).toEqual({ candidates: [], skipped: [] });
    });

    it.each<[string, Partial<RenderDevcontainerOptions>]>([
      ["without options", {}],
      ["with Ollama and cron", { ollama: true, cron: true }],
    ])("keeps an earlier recommended copy %s as recommended", async (_name, options) => {
      await writeOldRecommended(options);

      const { candidates } = await collect();

      expect(candidates.map((c) => c.entry.destinationRelPath)).toEqual([JSON_PATH, POST_CREATE]);
      for (const candidate of candidates) await applyDriftCandidate(candidate);
      const updated = await readFile(path.join(repoRoot, JSON_PATH), "utf8");
      expect(updated).toContain("gh,ripgrep,fd-find,fzf,yq,shellcheck,shfmt,tmux");
      expect(updated).not.toContain("antfu.slidev");
      expect(updated.includes("OLLAMA_BASE_URL")).toBe(options.ollama === true);
      expect((await collect()).candidates).toEqual([]);
    });

    it.each(["minimal", "recommended"])(
      "reports nothing for a %s copy with a hand-added Slidev extension",
      async (preset) => {
        await writeDevcontainer(packageRoot, undefined, { preset });
        await editJson((json) => json.customizations.vscode.extensions.push("antfu.slidev"));

        expect(await collect()).toEqual({ candidates: [], skipped: [] });
      },
    );

    it("does not suggest removing Slidev from a full copy of an earlier version", async () => {
      await writeOldFull();
      expect(await collect()).toEqual({ candidates: [], skipped: [] });

      // 利用者が外した後は、足し直す差分も出さない。
      await editJson((json) => json.customizations.vscode.extensions.pop());
      expect(await collect()).toEqual({ candidates: [], skipped: [] });
    });

    it("keeps Slidev in an earlier full copy when another part of the file is updated", async () => {
      await writeOldFull();
      await editJson((json) => (json.features[APT].packages = "gh,tmux,cron"));

      const { candidates } = await collect();

      expect(candidates.map((c) => c.entry.destinationRelPath)).toEqual([JSON_PATH]);
      expect(candidates[0].nextContent).toContain("antfu.slidev");
      expect(candidates[0].nextContent).toContain("OLLAMA_BASE_URL");
      expect(candidates[0].nextContent).toContain("shellcheck");
    });

    it("updates a full copy whose commands use paths relative to the repository", async () => {
      await writeDevcontainer(packageRoot, undefined, { preset: "full" });
      const file = path.join(repoRoot, JSON_PATH);
      const old = (await readFile(file, "utf8"))
        .replace(/,\n\s*"SPECDOJO_DEVCONTAINER_DIR": "[^"]*"/u, "")
        .replace(/\\"\$SPECDOJO_DEVCONTAINER_DIR\/([^\\]+)\\"/gu, ".devcontainer/$1");
      expect(old).not.toContain("SPECDOJO_DEVCONTAINER_DIR");
      expect(old).toContain("bash .devcontainer/ensure-cron.sh");
      await writeFile(file, old);

      const { candidates, skipped } = await collect();

      expect(skipped).toEqual([]);
      expect(candidates.map((c) => c.entry.destinationRelPath)).toEqual([JSON_PATH]);
      await applyDriftCandidate(candidates[0]);
      expect(await collect()).toEqual({ candidates: [], skipped: [] });
    });

    it("detects full in a copy from a version that did not check cron when attaching", async () => {
      await writeDevcontainer(packageRoot, undefined, { preset: "full" });
      await editJson((json) => {
        json.postAttachCommand = "bash .devcontainer/kill-stale-vscode.sh";
      });

      const { candidates } = await collect();

      expect(candidates.map((c) => c.entry.destinationRelPath)).toEqual([JSON_PATH]);
      expect(candidates[0].nextContent).not.toContain("antfu.slidev");
      expect(candidates[0].nextContent).toContain("OLLAMA_BASE_URL");
      expect(candidates[0].nextContent).toContain("ensure-cron.sh");
    });
  });

  describe("devcontainer provider detection (PJR-HRN6)", () => {
    const JSON_PATH = ".devcontainer/devcontainer.json";
    const packageRoot = process.cwd();
    const collect = () => collectGeneratedDriftCandidates({ repoRoot, nextRoot: packageRoot });
    const render = (providers: string[]) =>
      writeDevcontainer(packageRoot, undefined, { preset: "recommended", providers });

    const names = ["claude", "codex", "opencode", "antigravity", "copilot"];
    /** 2 つを選ぶときの、すべての順。 */
    const pairs = names.flatMap((a) => names.filter((b) => b !== a).map((b) => `${a},${b}`));

    it.each([
      ...names,
      ...pairs,
      "codex,copilot,claude",
      "claude,codex,opencode,copilot,antigravity",
      "antigravity,opencode,codex,claude",
      "opencode,antigravity,claude,codex",
      "antigravity,copilot,opencode,codex,claude",
      "copilot,antigravity,opencode,codex,claude",
    ])("reports nothing right after choosing %s", async (chosen) => {
      const write = vi.spyOn(process.stdout, "write").mockReturnValue(true);
      try {
        await render(chosen.split(","));

        expect(await collect()).toEqual({ candidates: [], skipped: [] });
        expect(write).not.toHaveBeenCalled();
      } finally {
        write.mockRestore();
      }
    });

    it.each(["minimal", "full"])("restores the chosen order in a %s copy", async (preset) => {
      const providers = ["antigravity", "opencode", "codex", "claude"];
      await writeDevcontainer(packageRoot, undefined, { preset, providers });

      expect(await collect()).toEqual({ candidates: [], skipped: [] });
    });

    it("keeps the chosen order when another part of the file is updated", async () => {
      await render(["codex", "claude"]);
      const file = path.join(repoRoot, JSON_PATH);
      const original = await readFile(file, "utf8");
      await writeFile(file, original.replace("shellcheck,", ""));

      const { candidates } = await collect();

      expect(candidates.map((c) => c.nextContent)).toEqual([original]);
    });

    describe("copies compared in the fixed order by an earlier version (PJR-YMWR)", () => {
      /** 前の版が比べていた順（claude、codex）の中身を返し、写しは codex、claude の順で置く。 */
      async function useReversedOrder() {
        await render(["claude", "codex"]);
        const fixed = {
          json: await readFile(path.join(repoRoot, JSON_PATH), "utf8"),
          postCreate: await readFile(path.join(repoRoot, POST_CREATE), "utf8"),
        };
        await render(["codex", "claude"]);
        return fixed;
      }

      it("reports nothing for a file already updated to the fixed order", async () => {
        const { postCreate } = await useReversedOrder();
        expect(await readFile(path.join(repoRoot, POST_CREATE), "utf8")).not.toBe(postCreate);
        await writeFiles(repoRoot, { [POST_CREATE]: postCreate });
        const distributed = new Map<string, string>();

        const actual = await collectGeneratedDriftCandidates({
          repoRoot,
          nextRoot: packageRoot,
          distributed,
        });

        expect(actual).toEqual({ candidates: [], skipped: [] });
        expect(distributed.get(POST_CREATE)).toBe(postCreate);
      });

      it("keeps a retained decision valid until the local file changes", async () => {
        const { json } = await useReversedOrder();
        const file = path.join(repoRoot, JSON_PATH);
        const local = (await readFile(file, "utf8")).replace("shellcheck,", "");
        await writeFile(file, local);
        await retainDistributedFile(repoRoot, JSON_PATH, local, json, "1.0.0", "own setup");
        const collectRetained = () =>
          collectGeneratedDriftCandidates({
            repoRoot,
            nextRoot: packageRoot,
            record: readDistributedFiles(repoRoot),
          });

        expect(await collectRetained()).toEqual({ candidates: [], skipped: [] });

        await writeFile(file, local.replace("shfmt,", ""));
        expect((await collectRetained()).candidates.map((c) => c.reviewReason)).toEqual([
          expect.stringContaining("local file changed"),
        ]);
      });
    });

    it("keeps the Copilot extensions when another part of the file is updated", async () => {
      await render(["claude", "copilot"]);
      const file = path.join(repoRoot, JSON_PATH);
      const original = await readFile(file, "utf8");
      await writeFile(file, original.replace("shellcheck,", ""));

      const { candidates } = await collect();

      expect(candidates.map((c) => c.nextContent)).toEqual([original]);
    });

    it("adds the CLI and its storage to a copy whose Copilot had only the extensions", async () => {
      await render(["claude", "copilot"]);
      const names = [JSON_PATH, POST_CREATE, ".devcontainer/prepare-agent-dirs.sh"];
      const paths = names.map((name) => path.join(repoRoot, name));
      const current = await Promise.all(paths.map((file) => readFile(file, "utf8")));
      const json = JSON.parse(current[0]) as {
        mounts: string[];
        containerEnv: Record<string, string>;
      };
      json.mounts = json.mounts.filter((mount) => !mount.includes("/.copilot"));
      delete json.containerEnv.COPILOT_HOME;
      await writeFile(paths[0], `${JSON.stringify(json, null, 2)}\n`);
      const install = /if ! sudo npm install -g @github\/copilot[\s\S]*?\nfi\n\n/u;
      await writeFile(paths[1], current[1].replace(install, ""));
      await writeFile(paths[2], current[2].replace('  "${HOME}/.copilot"\n', ""));

      const { candidates } = await collect();

      expect(candidates.map((c) => c.entry.destinationRelPath).sort()).toEqual([...names].sort());
      for (const candidate of candidates) await applyDriftCandidate(candidate);
      expect(await Promise.all(paths.map((file) => readFile(file, "utf8")))).toEqual(current);
    });

    it("still suggests removing a single hand-added Copilot extension", async () => {
      await render(["claude"]);
      const file = path.join(repoRoot, JSON_PATH);
      const original = await readFile(file, "utf8");
      await writeFile(
        file,
        original.replace(
          '"anthropic.claude-code"',
          '"anthropic.claude-code",\n        "github.copilot"',
        ),
      );

      const { candidates } = await collect();

      expect(candidates.map((c) => c.nextContent)).toEqual([original]);
    });
  });

  describe("retained devcontainer decisions (PJR-B8M4)", () => {
    const JSON_PATH = ".devcontainer/devcontainer.json";

    const collect = (root: string) =>
      collectGeneratedDriftCandidates({
        repoRoot: root,
        nextRoot: newRoot,
        record: readDistributedFiles(root),
      });

    const configWithBase = (base: string) =>
      JSON.stringify({
        version: 1,
        current_project: "p",
        projects: { p: { run: { worktree_base: base } } },
      });

    /** 独自の構成の写しを置き、出た候補をすべて「残す」と記録する。legacy は前の版の計算。 */
    async function retainAll(hash: "stable" | "legacy", configText?: string): Promise<void> {
      await writeFiles(repoRoot, {
        [JSON_PATH]: '{ "name": "my own container" }\n',
        [POST_CREATE]: "# my own setup\n",
        ...(configText ? { ".specdojo/specdojo.config.json": configText } : {}),
      });
      for (const candidate of (await collect(repoRoot)).candidates) {
        await retainDistributedFile(
          repoRoot,
          candidate.entry.destinationRelPath,
          candidate.currentContent,
          hash === "stable"
            ? (candidate.stableContent ?? candidate.nextContent)
            : candidate.nextContent,
          "1.0.0",
          "own setup",
        );
      }
      expect(Object.keys(readDistributedFiles(repoRoot).retained ?? {})).toEqual(
        expect.arrayContaining([JSON_PATH, POST_CREATE]),
      );
    }

    async function cloneTo(relPath: string): Promise<string> {
      const clone = path.join(dir, relPath);
      await cp(repoRoot, clone, { recursive: true });
      return clone;
    }

    // 3 つ目からは、フォルダの名前が雛形のほかの語（パスの一部・volume の名前など）と重なる場合。
    it.each([
      "renamed",
      "other-parent/Repo_2",
      "workspaces/specdojo",
      "node/worktrees",
      "type/source",
    ])("stays valid in a clone at %s", async (relPath) => {
      await retainAll("stable");

      const actual = await collect(await cloneTo(relPath));

      expect(actual).toEqual({ candidates: [], skipped: [] });
    });

    it("still asks for a review in every folder when the template changes", async () => {
      await retainAll("stable");
      const clone = await cloneTo("node/worktrees");
      const template = path.join(newRoot, "templates/devcontainer/devcontainer.json");
      const json = JSON.parse(await readFile(template, "utf8")) as Record<string, unknown>;
      await writeFile(template, JSON.stringify({ ...json, name: "changed name" }));

      for (const root of [repoRoot, clone]) {
        const actual = await collect(root);
        expect(actual.candidates.map((c) => [c.entry.destinationRelPath, c.reviewReason])).toEqual([
          [JSON_PATH, expect.stringContaining("(source changed)")],
        ]);
      }
    });

    it("keeps a record hashed by an earlier version valid in the folder that made it", async () => {
      await retainAll("legacy");
      expect((await collect(repoRoot)).candidates).toEqual([]);

      const template = path.join(newRoot, "templates/devcontainer/post-create.sh");
      await writeFile(template, `${await readFile(template, "utf8")}# changed\n`);
      expect((await collect(repoRoot)).candidates.map((c) => c.reviewReason)).toEqual([
        expect.stringContaining("(source changed)"),
      ]);
    });

    it("follows worktree_base of the config and warns about it only once", async () => {
      await retainAll("stable", configWithBase("../wt"));
      const clone = await cloneTo("elsewhere/wt-clone");
      expect((await collect(clone)).candidates).toEqual([]);

      await writeFiles(clone, { ".specdojo/specdojo.config.json": configWithBase("/abs/wt") });
      const write = vi.spyOn(process.stdout, "write").mockReturnValue(true);
      let changed: string[];
      let warnings: number;
      try {
        changed = (await collect(clone)).candidates.map((c) => c.entry.destinationRelPath);
        warnings = write.mock.calls.filter(([text]) => String(text).includes("/abs/wt")).length;
      } finally {
        write.mockRestore();
      }
      expect(changed).toContain(JSON_PATH);
      expect(warnings).toBe(1);
    });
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

  // PJR-TNS0: workflow が呼ぶ検査のスクリプトは、hook を使わない環境でも比べる。
  describe("the evidence scan script of the workflow", () => {
    const SCAN = "tools/specdojo-evidence-scan.mjs";
    const WORKFLOW = ".github/workflows/specdojo-checks.yml";
    const scanTemplate = (root: string) =>
      path.join(root, "templates", "lefthook", "tools", "specdojo-evidence-scan.mjs");

    async function useOldScan(extra: Record<string, string> = {}): Promise<string> {
      const old = await readFile(scanTemplate(oldRoot), "utf8");
      await writeFiles(repoRoot, {
        [WORKFLOW]: renderGithubActionsWorkflow(config),
        [SCAN]: old,
        ...extra,
      });
      await writeFile(scanTemplate(newRoot), `${old}// new in this version\n`, "utf8");
      return `${old}// new in this version\n`;
    }

    const collect = () =>
      collectGeneratedDriftCandidates({ repoRoot, nextRoot: newRoot, previousRoot: oldRoot });

    it("reports and applies the script without lefthook.yml", async () => {
      const next = await useOldScan();

      const actual = await collect();

      expect(actual.skipped).toEqual([]);
      expect(
        actual.candidates.map((c) => [c.provider, c.entry.destinationRelPath, c.origin]),
      ).toEqual([["github-actions", SCAN, "stale"]]);
      // `--apply-unmodified` は、由来が stale の候補をこの関数で書き込む。
      await applyDriftCandidate(actual.candidates[0]);
      expect(await readFile(path.join(repoRoot, SCAN), "utf8")).toBe(next);
      expect((await collect()).candidates).toEqual([]);
    });

    it("reports the script once when lefthook.yml is also used", async () => {
      await useOldScan({ "lefthook.yml": renderLefthookConfig(config) });

      const actual = await collect();

      expect(
        actual.candidates
          .filter((c) => c.entry.destinationRelPath === SCAN)
          .map((c) => [c.provider, c.origin]),
      ).toEqual([["lefthook", "stale"]]);
    });

    it("honors a decision to keep the script without lefthook.yml", async () => {
      const next = await useOldScan();
      const current = await readFile(path.join(repoRoot, SCAN), "utf8");
      await retainDistributedFile(repoRoot, SCAN, current, next, "1.0.0", "keep the old scan");

      const actual = await collectGeneratedDriftCandidates({
        repoRoot,
        nextRoot: newRoot,
        previousRoot: oldRoot,
        record: readDistributedFiles(repoRoot),
      });

      expect(actual.candidates).toEqual([]);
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
