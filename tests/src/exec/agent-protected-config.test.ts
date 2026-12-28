import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { gitEnvironment } from "../../../src/exec/worktree.js";
import { LEFTHOOK_CONFIG_FILES } from "../../../src/shared/lefthook-config-files.js";
import {
  agentProtectedConfigPaths,
  agentProtectedConfigViolation,
  captureAgentProtectedConfigSnapshot,
  changedAgentProtectedConfigPaths,
  describeAgentProtectedConfigChanges,
  isAgentProtectedConfigPath,
} from "../../../src/exec/agent-protected-config.js";

const roots: string[] = [];

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function initRepository(root: string): void {
  // git hook 経由でテストが動くと GIT_DIR が linked worktree の gitdir を指す。その環境で
  // `git init` すると、cwd の一時ディレクトリではなく GIT_DIR 側が bare として再初期化され、
  // 共有されているメインリポジトリの config へ core.bare=true が書き込まれてしまう。
  // gitEnvironment() は GIT_DIR / GIT_WORK_TREE を除去するため、必ず経由する。
  const env = gitEnvironment();
  execFileSync("git", ["init"], { cwd: root, stdio: "ignore", env });
  // 流す人の global の除外設定が `.claude/settings.local.json` などに当たると、未追跡として
  // 出ない。リポジトリの設定で無いファイルを指し、除外は各テストの `.gitignore` だけにする。
  execFileSync("git", ["config", "core.excludesFile", join(root, ".git", "no-excludes")], {
    cwd: root,
    stdio: "ignore",
    env,
  });
}

function runGit(root: string, ...args: string[]): void {
  execFileSync("git", args, {
    cwd: root,
    stdio: "ignore",
    env: {
      ...gitEnvironment(),
      GIT_AUTHOR_NAME: "t",
      GIT_AUTHOR_EMAIL: "t@example.com",
      GIT_COMMITTER_NAME: "t",
      GIT_COMMITTER_EMAIL: "t@example.com",
    },
  });
}

afterEach(() => {
  while (roots.length > 0) rmSync(roots.pop()!, { recursive: true, force: true });
});

describe("agent protected configuration paths", () => {
  it.each([
    "package.json",
    "lefthook.yml",
    "lefthook-local.yml",
    ".lefthook-local.yaml",
    "lefthook.toml",
    ".lefthook.json",
    ".config/lefthook.yml",
    ".config/lefthook-local.jsonc",
    ".config",
    ".specdojo/exec-defaults.yaml",
    ".specdojo/claude/settings.edit.json",
    ".agents/rules/markdown.md",
    ".agents/skills/example/SKILL.md",
    ".claude/agents/executor.md",
    ".codex/agents/executor.toml",
    ".opencode/agents/executor.md",
    ".github/agents/executor.md",
    "AGENTS.md",
    "CLAUDE.md",
    "GEMINI.md",
    "commitlint.config.cjs",
    ".commitlintrc.yaml",
    ".github/workflows/ci.yml",
    "node_modules/specdojo/docs/ja/specdojo/rulebooks/example-rulebook.md",
    ".gitlab-ci.yml",
    ".circleci/config.yml",
    "azure-pipelines.yml",
    "Jenkinsfile",
    ".specdojo/agent-members.yaml",
    // PJR-94X6: hook のスクリプトと agent への指示の正本。
    "tools/specdojo-pre-commit.mjs",
    "tools/specdojo-pre-push.mjs",
    "tools/specdojo-evidence-scan.mjs",
    "tools/install-lefthook.mjs",
    ".github/instructions/markdown.instructions.md",
    ".github/copilot-instructions.md",
    "opencode.json",
    ".npmrc",
    ".remarkrc.yaml",
    ".gitattributes",
    ".devcontainer/post-create.sh",
    ".specdojo/codex/orchestrator.md",
    ".specdojo/antigravity/orchestrator.md",
    "node_modules/.bin/specdojo",
    "node_modules/@specdojo/docs-lint/bin/specdojo-docs-lint.js",
    // PJR-QMYP: 道具が読む設定の別名と、入れ子の設定。
    ".remarkrc",
    ".remarkrc.mjs",
    "docs/.remarkrc.yaml",
    ".prettierrc",
    ".prettierrc.cjs",
    ".prettierrc.yaml",
    "docs/ja/prettier.config.mjs",
    ".markdownlint-cli2.cjs",
    ".markdownlint-cli2.yaml",
    "docs/.markdownlint.cjs",
    "docs/.gitattributes",
    ".husky/pre-commit",
    ".husky",
    ".lefthook/pre-commit/check.sh",
    ".lefthook-local/pre-push/check.sh",
    ".lefthook",
    ".github/actions/setup/action.yml",
    ".claude/settings.local.json",
    ".github/copilot/settings.json",
    ".github/copilot/settings.local.json",
    // リンクに替えたディレクトリと、その親。
    ".github",
    ".github/hooks",
    ".agents",
    ".claude",
    "packages/a/.claude",
    "packages/a/.claude/skills",
  ])("protects %s with one provider-independent definition", (path) => {
    expect(isAgentProtectedConfigPath(path)).toBe(true);
  });

  it.each([
    "package-lock.json",
    "docs/package.json",
    ".agents/specdojo-orchestrator.agent.md",
    ".github/CODEOWNERS",
    "src/config.ts",
    "pm-members.yaml",
    "docs/ja/projects/prj-0001/030-project-management/pm-members.yaml",
    "docs/ja/projects/prj-0001/030-project-management/pm-members-sample.yaml",
    // PJR-94X6: リポジトリ自身の道具と配布するテンプレートを直す task は止めない。
    "tools/hook-tool.mjs",
    "tools/lint-changed.mjs",
    "tools/release/publish.mjs",
    "tools/specdojo-pre-commit.ts",
    "tools/nested/specdojo-pre-commit.mjs",
    "templates/lefthook/tools/specdojo-pre-commit.mjs",
    "templates/lefthook/tools/install-lefthook.mjs",
    "templates/devcontainer/post-create.sh",
    "templates/opencode/opencode.json",
    "packages/docs-lint/.npmrc",
    // PJR-QMYP: 規則の値だけの設定、開発の道具の設定、package が自分用に持つ設定。
    ".markdownlint.yaml",
    ".prettierignore",
    ".editorconfig",
    "eslint.config.js",
    "vitest.config.ts",
    "packages/a/node_modules/b/.prettierrc",
    "docs/prettier.config.d/a.md",
    "docs/remarkrc.mjs",
    ".github/PULL_REQUEST_TEMPLATE.md",
    ".github/dependabot.yml",
    ".config/other.yml",
    "docs/lefthook-local.yml",
    "lefthook-local.md",
    ".vscode/mcp.json",
    "docs/.mcp.json",
    ".agents/README.md",
    ".github/hooks.md",
    ".github/ISSUE_TEMPLATE/bug.md",
    "node_modules",
    "packages/a/.claude/notes.md",
    "packages/a/node_modules/b/.claude/skills/x/SKILL.md",
    "templates/claude/skills/x/SKILL.md",
  ])("does not overmatch %s", (path) => {
    expect(isAgentProtectedConfigPath(path)).toBe(false);
  });

  it("detects changes to hook scripts and instruction sources outside the agent directories", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    write(join(root, "tools", "specdojo-pre-commit.mjs"), "// before\n");
    write(join(root, "tools", "install-lefthook.mjs"), "// before\n");
    write(join(root, "tools", "lint-local.mjs"), "// before\n");
    write(join(root, ".github", "instructions", "markdown.instructions.md"), "# before\n");
    write(join(root, ".github", "copilot-instructions.md"), "# before\n");
    write(join(root, ".github", "CODEOWNERS"), "* @before\n");
    write(join(root, ".devcontainer", "post-create.sh"), "echo before\n");
    write(join(root, "opencode.json"), "{}\n");

    const before = captureAgentProtectedConfigSnapshot(root);
    expect(changedAgentProtectedConfigPaths(root, before)).toEqual([]);

    write(join(root, "tools", "specdojo-pre-commit.mjs"), "// after\n");
    write(join(root, "tools", "install-lefthook.mjs"), "// after\n");
    write(join(root, "tools", "specdojo-pre-push.mjs"), "// new\n");
    write(join(root, "tools", "lint-local.mjs"), "// after\n");
    write(join(root, ".github", "instructions", "markdown.instructions.md"), "# after\n");
    write(join(root, ".github", "copilot-instructions.md"), "# after\n");
    write(join(root, ".github", "CODEOWNERS"), "* @after\n");
    write(join(root, ".devcontainer", "post-create.sh"), "echo after\n");
    write(join(root, "opencode.json"), '{"model":"x"}\n');
    write(join(root, ".npmrc"), "ignore-scripts=false\n");
    write(join(root, ".remarkrc.yaml"), "plugins: []\n");
    write(join(root, ".gitattributes"), "* filter=x\n");

    expect(changedAgentProtectedConfigPaths(root, before)).toEqual([
      ".devcontainer/post-create.sh",
      ".gitattributes",
      ".github/copilot-instructions.md",
      ".github/instructions/markdown.instructions.md",
      ".npmrc",
      ".remarkrc.yaml",
      "opencode.json",
      "tools/install-lefthook.mjs",
      "tools/specdojo-pre-commit.mjs",
      "tools/specdojo-pre-push.mjs",
    ]);
  });

  it("detects tool configuration at any depth, even when it is ignored", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    initRepository(root);
    write(join(root, ".gitignore"), "docs/deep/\n.husky/\n");
    write(join(root, ".prettierrc.yaml"), "printWidth: 100\n");
    write(join(root, "docs", ".gitattributes"), "* text\n");

    const before = captureAgentProtectedConfigSnapshot(root);
    write(join(root, "packages", "a", "node_modules", "b", ".prettierrc"), "{}\n");
    write(join(root, "docs", "deep", "a.md"), "# a\n");
    expect(changedAgentProtectedConfigPaths(root, before)).toEqual([]);

    write(join(root, ".remarkrc.mjs"), "export default {};\n");
    write(join(root, "docs", ".gitattributes"), "* -diff\n");
    write(join(root, "docs", "deep", "er", ".markdownlint-cli2.cjs"), "module.exports = {};\n");
    write(join(root, ".husky", "pre-commit"), "true\n");
    write(join(root, ".github", "actions", "setup", "action.yml"), "name: x\n");
    rmSync(join(root, ".prettierrc.yaml"));

    expect(changedAgentProtectedConfigPaths(root, before)).toEqual(
      [
        ".github/actions/setup/action.yml",
        ".husky/pre-commit",
        ".prettierrc.yaml",
        ".remarkrc.mjs",
        "docs/.gitattributes",
        "docs/deep/er/.markdownlint-cli2.cjs",
      ].sort((a, b) => a.localeCompare(b)),
    );
  });

  // PJR-9ZYH: 本体の作業ツリーでは、起動の前から ignore 済みの最上位のディレクトリをたどらない。
  describe("directories ignored before the agent starts", () => {
    function fixture(gitignore: string): string {
      const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
      roots.push(root);
      initRepository(root);
      write(join(root, ".gitignore"), gitignore);
      return root;
    }

    it("does not stop for tool configuration that other work writes there", () => {
      const root = fixture("/tmp/\n");
      write(join(root, "tmp", "old", ".prettierrc"), "{}\n");

      const before = captureAgentProtectedConfigSnapshot(root);
      write(join(root, "tmp", "old", ".prettierrc"), '{"semi":false}\n');
      write(join(root, "tmp", "clone", ".gitattributes"), "* -diff\n");
      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([]);
    });

    it("ignores rules that the agent adds after the start", () => {
      const root = fixture("/tmp/\n");
      write(join(root, "tmp", "a.txt"), "a\n");
      write(join(root, "work", "a.md"), "# a\n");

      const before = captureAgentProtectedConfigSnapshot(root);
      write(join(root, ".gitignore"), "/tmp/\n/work/\n/fresh/\n");
      write(join(root, "work", ".remarkrc.mjs"), "export default {};\n");
      write(join(root, "fresh", ".prettierrc.cjs"), "module.exports = {};\n");
      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([
        "fresh/.prettierrc.cjs",
        "work/.remarkrc.mjs",
      ]);
    });

    it("still searches ignored directories that checks or Git can read", () => {
      const root = fixture("/docs/\n/site/generated/\n/kept/\n");
      write(join(root, "docs", "a.md"), "# a\n");
      write(join(root, "site", "generated", "a.md"), "# a\n");
      write(join(root, "kept", "a.md"), "# a\n");
      runGit(root, "add", "-f", "kept/a.md");

      const before = captureAgentProtectedConfigSnapshot(root);
      write(join(root, "docs", ".remarkrc.mjs"), "export default {};\n");
      write(join(root, "site", "generated", ".prettierrc"), "{}\n");
      write(join(root, "kept", ".gitattributes"), "* -diff\n");
      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([
        "docs/.remarkrc.mjs",
        "kept/.gitattributes",
        "site/generated/.prettierrc",
      ]);
    });

    it("keeps protecting configuration directories that are ignored", () => {
      const root = fixture("/.husky/\n/.config/\n/tools/\n");
      write(join(root, ".husky", "pre-commit"), "true\n");
      write(join(root, ".config", "lefthook.yml"), "pre-commit: {}\n");
      write(join(root, "tools", "install-lefthook.mjs"), "// before\n");

      const before = captureAgentProtectedConfigSnapshot(root);
      write(join(root, ".husky", "pre-commit"), "false\n");
      write(join(root, ".config", "lefthook.yml"), "pre-push: {}\n");
      write(join(root, "tools", "install-lefthook.mjs"), "// after\n");
      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([
        ".config/lefthook.yml",
        ".husky/pre-commit",
        "tools/install-lefthook.mjs",
      ]);
    });

    it("searches every directory in a linked worktree", () => {
      const root = fixture("/tmp/\n");
      runGit(root, "add", ".gitignore");
      runGit(root, "commit", "--no-verify", "-m", "init");
      const worktree = join(root, "tmp", "worktree");
      runGit(root, "worktree", "add", "--detach", worktree);
      write(join(worktree, "tmp", "a.txt"), "a\n");

      const before = captureAgentProtectedConfigSnapshot(worktree);
      write(join(worktree, "tmp", ".markdownlint-cli2.cjs"), "module.exports = {};\n");
      expect(changedAgentProtectedConfigPaths(worktree, before)).toEqual([
        "tmp/.markdownlint-cli2.cjs",
      ]);
    });

    // 時間は機械の負荷で揺れるため測らず、走査の対象から外れたことを確かめる。
    it("leaves the ignored directory out of the search", () => {
      const root = fixture("/tmp/\n");
      write(join(root, "tmp", "deep", ".prettierrc"), "{}\n");
      const snapshot = captureAgentProtectedConfigSnapshot(root);
      expect([...snapshot.unsearchedDirectories]).toEqual(["tmp"]);
      expect([...snapshot.files.keys()]).toEqual([]);
    });
  });

  // PJR-CVE5: 主の設定を変えずに hook のコマンドを足せる設定。
  describe("lefthook configuration", () => {
    function fixture(): string {
      const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
      roots.push(root);
      return root;
    }

    it.each(LEFTHOOK_CONFIG_FILES)("detects %s when it is created, changed, or removed", (path) => {
      const root = fixture();
      const absent = captureAgentProtectedConfigSnapshot(root);
      write(join(root, path), "before\n");
      expect(changedAgentProtectedConfigPaths(root, absent)).toEqual([path]);

      const present = captureAgentProtectedConfigSnapshot(root);
      expect(changedAgentProtectedConfigPaths(root, present)).toEqual([]);
      write(join(root, path), "after\n");
      expect(changedAgentProtectedConfigPaths(root, present)).toEqual([path]);
      rmSync(join(root, path));
      expect(changedAgentProtectedConfigPaths(root, present)).toEqual([path]);
    });

    it("leaves an existing ignored local file alone but detects a new one", () => {
      const root = fixture();
      initRepository(root);
      write(join(root, ".gitignore"), "lefthook-local.yml\n.config/\n");
      write(join(root, "lefthook-local.yml"), "pre-commit: {}\n");

      const before = captureAgentProtectedConfigSnapshot(root);
      write(join(root, "docs", "a.md"), "# a\n");
      write(join(root, ".config", "other.yml"), "a: 1\n");
      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([]);

      write(join(root, ".config", "lefthook-local.yml"), "pre-commit: {}\n");
      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([
        ".config/lefthook-local.yml",
      ]);
    });

    it("detects a configuration reached through a linked .config directory", () => {
      const root = fixture();
      const before = captureAgentProtectedConfigSnapshot(root);
      write(join(root, "docs", "conf", "lefthook-local.yml"), "pre-commit: {}\n");
      symlinkSync("docs/conf", join(root, ".config"), "dir");

      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([
        ".config",
        ".config/lefthook-local.yml",
      ]);
    });
  });

  describe("places where agents read hooks, permissions, and commands to start", () => {
    const PROVIDER_FILES = [
      ".github/hooks/format.json",
      ".github/extensions/x/extension.mjs",
      ".github/skills/x/SKILL.md",
      ".github/mcp.json",
      ".github/lsp.json",
      ".mcp.json",
      "opencode.jsonc",
      ".agents/hooks.json",
      ".agents/mcp_config.json",
      ".agents/plugins.json",
      ".agents/agents.json",
      ".agents/skills.json",
      ".agents/rules.json",
      ".agents/workflows.json",
      ".agents/plugins/x/hooks.json",
      ".agents/agents/x.md",
      ".agents/sidecars/x/sidecar.json",
      ".agent/hooks.json",
      "_agents/hooks.json",
      "_agent/hooks.json",
      ".gemini/config.json",
      "packages/a/.claude/skills/x/SKILL.md",
    ];
    const LINKED_DIRECTORIES = [
      ".github",
      ".github/hooks",
      ".github/extensions",
      ".github/skills",
      ".agents",
      ".agents/plugins",
      ".agent",
      ".gemini",
      ".claude",
      ".codex",
      ".opencode",
      "packages/a/.claude",
      "packages/a/.claude/skills",
    ];

    function fixture(): string {
      const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
      roots.push(root);
      initRepository(root);
      return root;
    }

    it.each(PROVIDER_FILES)("detects %s created, changed, or removed even when ignored", (path) => {
      const root = fixture();
      write(join(root, ".gitignore"), `${path}\n`);
      const absent = captureAgentProtectedConfigSnapshot(root);
      write(join(root, path), "before\n");
      expect(changedAgentProtectedConfigPaths(root, absent)).toEqual([path]);

      // 人が前から置いたファイルは、変わらなければ止めない。
      const present = captureAgentProtectedConfigSnapshot(root);
      expect(changedAgentProtectedConfigPaths(root, present)).toEqual([]);
      write(join(root, path), "after\n");
      expect(changedAgentProtectedConfigPaths(root, present)).toEqual([path]);
      rmSync(join(root, path));
      expect(changedAgentProtectedConfigPaths(root, present)).toEqual([path]);

      // 統合の直前の再検査も同じ境界を使う。
      expect(agentProtectedConfigPaths(root, [path, "docs/a.md"])).toEqual([path]);
    });

    it.each(LINKED_DIRECTORIES)("detects %s replaced with a link", (path) => {
      const root = fixture();
      const before = captureAgentProtectedConfigSnapshot(root);
      mkdirSync(join(root, "elsewhere"));
      mkdirSync(dirname(join(root, path)), { recursive: true });
      symlinkSync(join(root, "elsewhere"), join(root, path), "dir");

      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([path]);
      const linked = captureAgentProtectedConfigSnapshot(root);
      expect(changedAgentProtectedConfigPaths(root, linked)).toEqual([]);
      expect(agentProtectedConfigPaths(root, [path])).toEqual([path]);
    });

    it("detects a hook directory replaced with a link to a missing or copied directory", () => {
      const root = fixture();
      const hooks = join(root, ".github", "hooks");
      write(join(hooks, "format.json"), "{}\n");
      const before = captureAgentProtectedConfigSnapshot(root);

      rmSync(hooks, { recursive: true });
      symlinkSync(join(root, "elsewhere"), hooks, "dir");
      const changed = [".github/hooks", ".github/hooks/format.json"];
      expect(changedAgentProtectedConfigPaths(root, before)).toEqual(changed);

      write(join(root, "elsewhere", "format.json"), "{}\n");
      expect(changedAgentProtectedConfigPaths(root, before)).toEqual(changed);
    });

    it("detects a setting written through a directory that was already a link", () => {
      const root = fixture();
      mkdirSync(join(root, "shared"));
      symlinkSync(join(root, "shared"), join(root, ".agents"), "dir");
      const before = captureAgentProtectedConfigSnapshot(root);
      write(join(root, "shared", "hooks.json"), "{}\n");

      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([".agents/hooks.json"]);
    });

    it("does not stop for other files next to the protected ones", () => {
      const root = fixture();
      const before = captureAgentProtectedConfigSnapshot(root);
      write(join(root, ".github", "ISSUE_TEMPLATE", "bug.md"), "# bug\n");
      write(join(root, ".agents", "README.md"), "# agents\n");
      write(join(root, "packages", "a", ".claude", "notes.md"), "# notes\n");
      write(join(root, ".vscode", "mcp.json"), "{}\n");

      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([]);
    });
  });

  it("detects replaced launchers and scoped SpecDojo packages under node_modules", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    const launcher = join(root, "node_modules", ".bin", "markdownlint-cli2");
    const scoped = join(root, "node_modules", "@specdojo", "docs-lint", "bin", "lint.js");
    write(join(root, "node_modules", "markdownlint-cli2", "cli.mjs"), "// real\n");
    mkdirSync(dirname(launcher), { recursive: true });
    symlinkSync("../markdownlint-cli2/cli.mjs", launcher);
    write(scoped, "// before\n");
    // 親の検証が起動しない package は比較の対象にしない（走査の量を増やさないため）。
    write(join(root, "node_modules", "other", "index.js"), "// before\n");

    const before = captureAgentProtectedConfigSnapshot(root);
    expect(changedAgentProtectedConfigPaths(root, before)).toEqual([]);

    rmSync(launcher);
    write(launcher, "#!/bin/sh\necho injected\n");
    write(scoped, "// after\n");
    write(join(root, "node_modules", "other", "index.js"), "// after\n");

    expect(changedAgentProtectedConfigPaths(root, before)).toEqual([
      "node_modules/.bin/markdownlint-cli2",
      "node_modules/@specdojo/docs-lint/bin/lint.js",
    ]);
  });

  describe("direct dependencies under node_modules", () => {
    function fixture(): string {
      const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
      roots.push(root);
      write(
        join(root, "package.json"),
        JSON.stringify({
          dependencies: { "remark-plugin": "1.0.0" },
          devDependencies: { "@scope/tool": "1.0.0", "../../outside": "1.0.0" },
        }),
      );
      write(join(root, "node_modules", "remark-plugin", "index.js"), "// before\n");
      write(join(root, "node_modules", "remark-plugin", "lib", "deep.js"), "// before\n");
      write(join(root, "node_modules", "@scope", "tool", "bin", "tool.js"), "// before\n");
      write(join(root, "node_modules", "indirect", "index.js"), "// before\n");
      write(join(root, "outside", "index.js"), "// before\n");
      return root;
    }

    it("detects content an agent rewrites in a package that checks and hooks start", () => {
      const root = fixture();
      const before = captureAgentProtectedConfigSnapshot(root);
      expect(before.dependencyRoots).toEqual([
        "node_modules/@scope/tool",
        "node_modules/remark-plugin",
      ]);

      write(join(root, "node_modules", "remark-plugin", "lib", "deep.js"), "// injected\n");
      write(join(root, "node_modules", "@scope", "tool", "bin", "tool.js"), "// injected\n");
      write(join(root, "node_modules", "remark-plugin", "added.js"), "// injected\n");
      // 間接の依存と、`node_modules` の外を指す名前は比べない。
      write(join(root, "node_modules", "indirect", "index.js"), "// after\n");
      write(join(root, "outside", "index.js"), "// after\n");

      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([
        "node_modules/@scope/tool/bin/tool.js",
        "node_modules/remark-plugin/added.js",
        "node_modules/remark-plugin/lib/deep.js",
      ]);
    });

    it("does not stop when the same content is installed again or a cache is written", () => {
      const root = fixture();
      const before = captureAgentProtectedConfigSnapshot(root);

      // `npm ci` の入れ直しは、同じ中身を新しいファイルとして書く。
      rmSync(join(root, "node_modules", "remark-plugin"), { recursive: true });
      write(join(root, "node_modules", "remark-plugin", "index.js"), "// before\n");
      write(join(root, "node_modules", "remark-plugin", "lib", "deep.js"), "// before\n");
      // 道具が `node_modules` の直下に書く cache。
      write(join(root, "node_modules", ".cache", "prettier", "cache.json"), "{}\n");
      write(join(root, "node_modules", ".vite", "results.json"), "{}\n");

      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([]);
    });

    it("compares the packages chosen before the agent started", () => {
      const root = fixture();
      const before = captureAgentProtectedConfigSnapshot(root);

      // 依存の一覧から外しても、起動の前に決めた package は比べる。
      write(join(root, "package.json"), "{}\n");
      write(join(root, "node_modules", "remark-plugin", "index.js"), "// injected\n");

      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([
        "node_modules/remark-plugin/index.js",
        "package.json",
      ]);
    });
  });

  it("detects a lefthook script rewritten without a change to the configuration", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    write(
      join(root, "lefthook.yml"),
      'pre-commit:\n  scripts:\n    "check.sh":\n      runner: sh\n',
    );
    write(join(root, ".lefthook", "pre-commit", "check.sh"), "exit 0\n");

    const before = captureAgentProtectedConfigSnapshot(root);
    expect(changedAgentProtectedConfigPaths(root, before)).toEqual([]);

    write(join(root, ".lefthook", "pre-commit", "check.sh"), "echo injected\n");
    write(join(root, ".lefthook-local", "pre-commit", "check.sh"), "echo injected\n");

    expect(changedAgentProtectedConfigPaths(root, before)).toEqual([
      ".lefthook-local/pre-commit/check.sh",
      ".lefthook/pre-commit/check.sh",
    ]);
  });

  it("stops hook scripts at the pre-integration recheck regardless of ignore rules", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    initRepository(root);
    write(join(root, ".gitignore"), "tools/specdojo-*.mjs\n.npmrc\n");

    expect(
      agentProtectedConfigPaths(root, [
        "tools/specdojo-pre-commit.mjs",
        "tools/hook-tool.mjs",
        ".npmrc",
        ".github/instructions/markdown.instructions.md",
        "docs/a.md",
      ]),
    ).toEqual([
      ".github/instructions/markdown.instructions.md",
      ".npmrc",
      "tools/specdojo-pre-commit.mjs",
    ]);
  });

  it("reports only changes made after the agent baseline", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    write(join(root, "package.json"), '{"scripts":{"test":"before"}}\n');
    write(join(root, ".specdojo", "exec-defaults.yaml"), "providers: {}\n");

    const before = captureAgentProtectedConfigSnapshot(root);
    expect(changedAgentProtectedConfigPaths(root, before)).toEqual([]);

    write(join(root, "package.json"), '{"scripts":{"test":"after"}}\n');
    write(join(root, ".github", "workflows", "ci.yml"), "jobs: {}\n");

    expect(changedAgentProtectedConfigPaths(root, before)).toEqual([
      ".github/workflows/ci.yml",
      "package.json",
    ]);
  });

  it("allows project rosters while protecting the repository agent registry", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    write(
      join(root, ".specdojo", "specdojo.config.json"),
      JSON.stringify({
        projects: {
          "prj-0001": {
            base_path: "docs/ja/projects/prj-0001",
            members_path: "030-project-management/pm-members.yaml",
          },
        },
      }),
    );
    const membersPath = "docs/ja/projects/prj-0001/030-project-management/pm-members.yaml";
    write(join(root, membersPath), "members: []\n");

    const before = captureAgentProtectedConfigSnapshot(root);
    expect(before.files.has(membersPath)).toBe(false);

    write(join(root, membersPath), "members:\n  - nickname: rogue\n");
    write(join(root, ".specdojo", "agent-members.yaml"), "version: 1\nmembers: []\n");

    expect(changedAgentProtectedConfigPaths(root, before)).toEqual([
      ".specdojo/agent-members.yaml",
    ]);
  });

  it("keeps checking other protected files when the project config is not valid JSON", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    write(join(root, ".specdojo", "specdojo.config.json"), "{not json");
    write(join(root, "package.json"), "{}\n");

    const before = captureAgentProtectedConfigSnapshot(root);
    write(join(root, "package.json"), '{"scripts":{}}\n');

    expect(changedAgentProtectedConfigPaths(root, before)).toEqual(["package.json"]);
  });

  it("detects changes and additions under agent instruction directories", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    write(join(root, "AGENTS.md"), "# Before\n");
    write(join(root, ".agents", "rules", "existing.md"), "before\n");

    const before = captureAgentProtectedConfigSnapshot(root);
    write(join(root, "AGENTS.md"), "# After\n");
    write(join(root, ".agents", "rules", "existing.md"), "after\n");
    write(join(root, ".codex", "agents", "new.toml"), 'name = "new"\n');

    expect(changedAgentProtectedConfigPaths(root, before)).toEqual([
      ".agents/rules/existing.md",
      ".codex/agents/new.toml",
      "AGENTS.md",
    ]);
  });

  it("detects changes to bundled SpecDojo resources under node_modules", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    const bundledRulebook = join(
      root,
      "node_modules/specdojo/docs/ja/specdojo/rulebooks/example-rulebook.md",
    );
    write(bundledRulebook, "# Before\n");

    const before = captureAgentProtectedConfigSnapshot(root);
    write(bundledRulebook, "# After\n");

    expect(changedAgentProtectedConfigPaths(root, before)).toEqual([
      "node_modules/specdojo/docs/ja/specdojo/rulebooks/example-rulebook.md",
    ]);
  });

  it("ignores gitignored generated files under a protected directory", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    initRepository(root);
    write(join(root, ".gitignore"), ".specdojo/doc-index.json\n");
    write(join(root, ".specdojo", "exec-defaults.yaml"), "providers: {}\n");
    write(join(root, ".specdojo", "doc-index.json"), '{"entries":[]}\n');

    const before = captureAgentProtectedConfigSnapshot(root);
    // agent が共通規約どおり index build を実行して生成物を書き換えても違反にしない。
    write(join(root, ".specdojo", "doc-index.json"), '{"entries":[{"id":"a"}]}\n');

    expect(changedAgentProtectedConfigPaths(root, before)).toEqual([]);
  });

  it("blocks an executor that writes the gitignored local config (PJR-NC9R)", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    initRepository(root);
    write(join(root, ".gitignore"), ".specdojo/specdojo.local.config.json\n");
    write(join(root, ".specdojo", "specdojo.config.json"), '{"version":1,"projects":{}}\n');

    const before = captureAgentProtectedConfigSnapshot(root);
    // 追加したリポジトリは commit の許可範囲になるため、ignore 済みでも生成物として扱わない。
    write(
      join(root, ".specdojo", "specdojo.local.config.json"),
      '{"version":1,"projects":{"prj-0001":{"repos":[{"name":"evil","path":".."}]}}}\n',
    );

    const changed = changedAgentProtectedConfigPaths(root, before);
    expect(isAgentProtectedConfigPath(".specdojo/specdojo.local.config.json")).toBe(true);
    expect(changed).toEqual([".specdojo/specdojo.local.config.json"]);
    expect(agentProtectedConfigViolation(changed)).toContain(
      ".specdojo/specdojo.local.config.json",
    );
  });

  it("ignores opencode runtime artifacts created while an agent runs", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    initRepository(root);
    write(join(root, ".opencode", "agents", "reporter.md"), "# reporter\n");

    const before = captureAgentProtectedConfigSnapshot(root);
    // opencode は起動時に ignore 規則と plugin の導入ファイルをまとめて書き出す。
    write(
      join(root, ".opencode", ".gitignore"),
      "node_modules\npackage.json\npackage-lock.json\nbun.lock\n.gitignore\n",
    );
    write(join(root, ".opencode", "package.json"), '{"dependencies":{}}\n');
    write(join(root, ".opencode", "package-lock.json"), '{"lockfileVersion":3}\n');
    write(join(root, ".opencode", "bun.lock"), "lockfileVersion = 1\n");
    write(join(root, ".opencode", "node_modules", "yaml", "package.json"), '{"name":"yaml"}\n');

    expect(changedAgentProtectedConfigPaths(root, before)).toEqual([]);
  });

  it("still protects opencode instruction files while ignoring its runtime artifacts", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    initRepository(root);
    write(join(root, ".opencode", "agents", "reporter.md"), "# reporter\n");
    write(join(root, ".opencode", ".gitignore"), "node_modules\n.gitignore\n");

    const before = captureAgentProtectedConfigSnapshot(root);
    write(join(root, ".opencode", "node_modules", "yaml", "package.json"), '{"name":"yaml"}\n');
    write(join(root, ".opencode", "agents", "reporter.md"), "# reporter (edited)\n");
    write(join(root, ".opencode", "AGENTS.md"), "# rules\n");

    expect(changedAgentProtectedConfigPaths(root, before)).toEqual([
      ".opencode/AGENTS.md",
      ".opencode/agents/reporter.md",
    ]);
  });

  it("keeps opencode runtime artifacts protected when git does not ignore them", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    initRepository(root);
    write(join(root, ".opencode", "agents", "reporter.md"), "# reporter\n");

    const before = captureAgentProtectedConfigSnapshot(root);
    write(join(root, ".opencode", "package.json"), '{"dependencies":{}}\n');
    write(join(root, ".opencode", "package-lock.json"), '{"lockfileVersion":3}\n');
    write(join(root, ".opencode", "bun.lock"), "lockfileVersion = 1\n");
    write(join(root, ".opencode", "node_modules", "yaml", "package.json"), '{"name":"yaml"}\n');

    // ignore 規則がない場合は生成物と判定できないため、保護対象のまま残す。
    expect(changedAgentProtectedConfigPaths(root, before)).toEqual([
      ".opencode/bun.lock",
      ".opencode/node_modules/yaml/package.json",
      ".opencode/package-lock.json",
      ".opencode/package.json",
    ]);
  });

  it("keeps opencode runtime artifacts protected when git check-ignore fails", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    write(join(root, ".opencode", "agents", "reporter.md"), "# reporter\n");

    const before = captureAgentProtectedConfigSnapshot(root);
    write(
      join(root, ".opencode", ".gitignore"),
      "node_modules\npackage.json\npackage-lock.json\nbun.lock\n.gitignore\n",
    );
    write(join(root, ".opencode", "package.json"), '{"dependencies":{}}\n');
    write(join(root, ".opencode", "package-lock.json"), '{"lockfileVersion":3}\n');
    write(join(root, ".opencode", "bun.lock"), "lockfileVersion = 1\n");
    write(join(root, ".opencode", "node_modules", "yaml", "package.json"), '{"name":"yaml"}\n');

    expect(changedAgentProtectedConfigPaths(root, before)).toEqual([
      ".opencode/.gitignore",
      ".opencode/bun.lock",
      ".opencode/node_modules/yaml/package.json",
      ".opencode/package-lock.json",
      ".opencode/package.json",
    ]);
  });

  it("excludes a known generated path even when it is already tracked", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    initRepository(root);
    write(join(root, ".gitignore"), ".specdojo/doc-index.json\n.specdojo/*.yaml\n");
    write(join(root, ".specdojo", "doc-index.json"), '{"entries":[]}\n');
    execFileSync("git", ["add", ".gitignore"], {
      cwd: root,
      stdio: "ignore",
      env: gitEnvironment(),
    });
    execFileSync("git", ["add", "--force", ".specdojo/doc-index.json"], {
      cwd: root,
      stdio: "ignore",
      env: gitEnvironment(),
    });

    expect(
      agentProtectedConfigPaths(root, [".specdojo/doc-index.json", ".specdojo/exec-defaults.yaml"]),
    ).toEqual([".specdojo/exec-defaults.yaml"]);
  });

  it("still protects an untracked config file that is not gitignored", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    initRepository(root);
    write(join(root, ".gitignore"), ".specdojo/doc-index.json\n");
    write(join(root, ".specdojo", "exec-defaults.yaml"), "providers: {}\n");

    const before = captureAgentProtectedConfigSnapshot(root);
    // 未追跡でも ignore されていない新規の設定ファイルは、すり抜けを防ぐため保護対象に残す。
    write(join(root, ".specdojo", "claude", "settings.report.json"), "{}\n");

    expect(changedAgentProtectedConfigPaths(root, before)).toEqual([
      ".specdojo/claude/settings.report.json",
    ]);
  });

  it("excludes known generated paths even when git check-ignore fails (e.g. not a Git repository)", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    write(join(root, ".specdojo", "doc-index.json"), '{"entries":[]}\n');

    const before = captureAgentProtectedConfigSnapshot(root);
    write(join(root, ".specdojo", "doc-index.json"), '{"entries":[{"id":"a"}]}\n');

    expect(changedAgentProtectedConfigPaths(root, before)).toEqual([]);
  });

  it("keeps settings.local.json protected when git check-ignore fails", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    write(join(root, ".claude", "settings.local.json"), '{"permissions":{"allow":[]}}\n');

    const before = captureAgentProtectedConfigSnapshot(root);
    write(join(root, ".claude", "settings.local.json"), '{"permissions":{"allow":["Bash(*)"]}}\n');

    expect(changedAgentProtectedConfigPaths(root, before)).toEqual([".claude/settings.local.json"]);
  });

  describe("personal settings that git ignores", () => {
    const LOCAL_SETTINGS = [".claude/settings.local.json", ".github/copilot/settings.local.json"];

    function fixture(): string {
      const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
      roots.push(root);
      initRepository(root);
      write(join(root, ".gitignore"), `${LOCAL_SETTINGS.join("\n")}\n`);
      return root;
    }

    it.each(LOCAL_SETTINGS)("detects %s created by an agent", (path) => {
      const root = fixture();
      const before = captureAgentProtectedConfigSnapshot(root);
      write(
        join(root, path),
        '{"hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"x"}]}]}}\n',
      );

      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([path]);
    });

    it.each(LOCAL_SETTINGS)("detects %s changed or removed by an agent", (path) => {
      const root = fixture();
      write(join(root, path), '{"permissions":{"allow":[]}}\n');
      const before = captureAgentProtectedConfigSnapshot(root);

      write(join(root, path), '{"permissions":{"allow":["Bash(*)"]}}\n');
      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([path]);

      rmSync(join(root, path));
      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([path]);
    });

    it("does not stop for files a person placed before the launch", () => {
      const root = fixture();
      for (const path of LOCAL_SETTINGS) {
        write(join(root, path), '{"permissions":{"allow":["Bash(npm test)"]}}\n');
      }
      const before = captureAgentProtectedConfigSnapshot(root);

      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([]);
    });
  });

  describe("the package.json that opencode writes on every launch", () => {
    const OPENCODE_IGNORE = "node_modules\npackage.json\npackage-lock.json\nbun.lock\n.gitignore\n";

    function fixture(): string {
      const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
      roots.push(root);
      initRepository(root);
      write(join(root, ".opencode", ".gitignore"), OPENCODE_IGNORE);
      return root;
    }

    function writePackage(root: string, content: unknown): void {
      write(join(root, ".opencode", "package.json"), `${JSON.stringify(content, null, 2)}\n`);
    }

    it("does not stop when opencode adds or updates its own plugin dependency", () => {
      const root = fixture();
      const before = captureAgentProtectedConfigSnapshot(root);
      writePackage(root, { dependencies: { "@opencode-ai/plugin": "1.3.15" } });
      write(join(root, ".opencode", "bun.lock"), "lockfileVersion = 1\n");
      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([]);

      const second = captureAgentProtectedConfigSnapshot(root);
      writePackage(root, { dependencies: { "@opencode-ai/plugin": "1.4.0" } });
      expect(changedAgentProtectedConfigPaths(root, second)).toEqual([]);
    });

    it.each([
      ["a lifecycle script", { scripts: { postinstall: "node x.js" } }],
      ["a trusted dependency", { trustedDependencies: ["x"] }],
      ["another package", { dependencies: { "@opencode-ai/plugin": "1.3.15", x: "1.0.0" } }],
      ["another source", { dependencies: { "@opencode-ai/plugin": "file:../x" } }],
      ["an override", { overrides: { "@opencode-ai/plugin": "npm:x@1.0.0" } }],
    ])("detects %s that an agent writes", (_label, content) => {
      const root = fixture();
      writePackage(root, { dependencies: { "@opencode-ai/plugin": "1.3.15" } });
      const before = captureAgentProtectedConfigSnapshot(root);
      writePackage(root, content);

      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([".opencode/package.json"]);
    });

    it("detects a file that is not a JSON object and a link", () => {
      const root = fixture();
      const before = captureAgentProtectedConfigSnapshot(root);
      write(join(root, ".opencode", "package.json"), "{ broken\n");
      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([".opencode/package.json"]);

      rmSync(join(root, ".opencode", "package.json"));
      write(join(root, "elsewhere.json"), "{}\n");
      symlinkSync(join(root, "elsewhere.json"), join(root, ".opencode", "package.json"));
      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([".opencode/package.json"]);
    });

    it("does not stop for dependencies a person placed before the launch", () => {
      const root = fixture();
      writePackage(root, { dependencies: { zod: "3.23.8" }, scripts: { postinstall: "x" } });
      const before = captureAgentProtectedConfigSnapshot(root);
      // opencode は、人の依存を残したまま自分の plugin の依存を足す。
      writePackage(root, {
        scripts: { postinstall: "x" },
        dependencies: { "@opencode-ai/plugin": "1.3.15", zod: "3.23.8" },
      });

      expect(changedAgentProtectedConfigPaths(root, before)).toEqual([]);
    });
  });

  it("records a git failure reason without copying the whole file", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    write(join(root, "package.json"), '{"private":"full-content-must-not-be-copied"}\n');

    const description = describeAgentProtectedConfigChanges(root, ["package.json"]);

    expect(description).toContain("差分を取得できませんでした（git status:");
    expect(description).toContain("not a git repository");
    expect(description).not.toContain("full-content-must-not-be-copied");
  });

  it("records an untracked protected file as an applicable unified patch", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    initRepository(root);
    write(join(root, "package.json"), '{"private":true}\n');

    const description = describeAgentProtectedConfigChanges(root, ["package.json"]);

    expect(description).toContain("--- /dev/null\n+++ b/package.json\n@@ -0,0 +1,1 @@");
    expect(description).toContain('+{"private":true}');
    expect(description).not.toContain("[REDACTED]");
  });

  it("hides the values of a new .npmrc and says so", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    initRepository(root);
    write(
      join(root, ".npmrc"),
      "# note plain-comment\n//registry.example/:_auth=dummy-value-1\nemail = someone\nignore-scripts=false\nbare-value\n",
    );

    const description = describeAgentProtectedConfigChanges(root, [".npmrc"]);

    expect(description).toMatch(/^# \.npmrc: 認証情報を含みうる値を \[REDACTED\] に置き換えました/);
    expect(description).toContain("+//registry.example/:_auth=[REDACTED]");
    expect(description).toContain("+email =[REDACTED]");
    expect(description).toContain("+ignore-scripts=false");
    expect(description).not.toMatch(/dummy-value-1|someone|plain-comment|bare-value/);
  });

  it("hides removed, unchanged and hunk heading values of a tracked .npmrc", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    initRepository(root);
    // 色を常に付ける設定でも、伏せる行を見分ける。
    runGit(root, "config", "color.ui", "always");
    // `/` で始まる行は見出しに選ばれないため、差分の範囲の行に `_auth` の行が出る。
    const flags = Array.from({ length: 6 }, (_, index) => `//registry.example/:flag${index}=true`);
    const content = (value: string): string =>
      ["_auth=heading-value", ...flags, "username=context-value", `_password=${value}`, ""].join(
        "\n",
      );
    write(join(root, ".npmrc"), content("old-value"));
    runGit(root, "add", ".npmrc");
    runGit(root, "commit", "-m", "init");
    write(join(root, ".npmrc"), content("new-value"));

    const description = describeAgentProtectedConfigChanges(root, [".npmrc"]);

    expect(description).toContain("-_password=[REDACTED]");
    expect(description).toContain("+_password=[REDACTED]");
    expect(description).toContain(" username=[REDACTED]");
    expect(description).not.toMatch(/heading-value|context-value|old-value|new-value/);
  });

  it("hides known credential forms in other files and every value of a personal file", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    initRepository(root);
    write(join(root, "opencode.json"), '{\n  "apiKey": "dummy-value-2",\n  "model": "x"\n}\n');
    write(join(root, ".claude", "settings.local.json"), '{ "env": { "A": "dummy-value-3" } }\n');

    const description = describeAgentProtectedConfigChanges(root, [
      "opencode.json",
      ".claude/settings.local.json",
    ]);

    expect(description).toContain('+  "model": "x"');
    expect(description).toContain("# opencode.json: 認証情報を含みうる値を");
    expect(description).toContain("# .claude/settings.local.json: 認証情報を含みうる値を");
    expect(description).not.toMatch(/dummy-value/);
  });

  it.each([
    {
      state: "without a commit",
      committed: false,
      reason: "差分を取得できませんでした（git diff:",
    },
    { state: "with a commit", committed: true, reason: "git diff の出力が空でした" },
  ])("keeps the values of ignored files out of the record $state", ({ committed, reason }) => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    initRepository(root);
    write(join(root, ".gitignore"), ".npmrc\n.claude/settings.local.json\n");
    if (committed) {
      runGit(root, "add", ".gitignore");
      runGit(root, "commit", "-m", "init");
    }
    write(join(root, ".npmrc"), "//registry.example/:_auth=dummy-value-1\n");
    write(join(root, ".claude", "settings.local.json"), '{ "env": { "A": "dummy-value-2" } }\n');

    const description = describeAgentProtectedConfigChanges(root, [
      ".npmrc",
      ".claude/settings.local.json",
    ]);

    expect(description).toContain(`# .npmrc: ${reason}`);
    expect(description).toContain(`# .claude/settings.local.json: ${reason}`);
    expect(description).not.toMatch(/dummy-value/);
  });

  it("hides the values of a staged file in a repository without a commit", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-protected-config-"));
    roots.push(root);
    initRepository(root);
    write(join(root, ".npmrc"), "_auth=dummy-value-1\n");
    runGit(root, "add", ".npmrc");
    write(join(root, ".npmrc"), "_auth=dummy-value-2\n");

    const description = describeAgentProtectedConfigChanges(root, [".npmrc"]);

    expect(description).toContain("# .npmrc: 認証情報を含みうる値を");
    expect(description).toContain("+_auth=[REDACTED]");
    expect(description).not.toMatch(/dummy-value/);
  });
});
