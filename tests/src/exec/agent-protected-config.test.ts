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
    "docs/.gitattributes",
    ".github/PULL_REQUEST_TEMPLATE.md",
    ".github/dependabot.yml",
    ".config/other.yml",
    "docs/lefthook-local.yml",
    "lefthook-local.md",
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
    expect(before.has(membersPath)).toBe(false);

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
  });
});
