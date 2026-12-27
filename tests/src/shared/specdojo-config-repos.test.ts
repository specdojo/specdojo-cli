import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getProjectRepos,
  isMultiRepoProjectWorktree,
  loadConfig,
  resolveRepoQualifiedPath,
  resolveRepoQualifiedRef,
  resolveRepoRoot,
  validateProjectRepos,
} from "../../../src/shared/specdojo-config.js";
import type { SpecDojoProjectConfig } from "../../../src/shared/specdojo-config.js";

const originalCwd = process.cwd();
let root: string;

beforeEach(() => {
  // <tmp>/app1-specdojo is the SpecDojo root; <tmp>/app1 is the product repository beside it.
  const parent = mkdtempSync(join(tmpdir(), "specdojo-config-repos-"));
  root = join(parent, "app1-specdojo");
  mkdirSync(join(root, ".git"), { recursive: true });
  mkdirSync(join(parent, "app1"));
  writeFileSync(join(parent, "README.md"), "not a directory\n", "utf8");
});

afterEach(() => {
  vi.restoreAllMocks();
  process.chdir(originalCwd);
  try {
    rmSync(resolve(root, ".."), { recursive: true, force: true });
  } finally {
    root = "";
  }
});

function writeConfig(projects: Record<string, unknown>): void {
  mkdirSync(join(root, ".specdojo"), { recursive: true });
  writeFileSync(
    join(root, ".specdojo", "specdojo.config.json"),
    JSON.stringify({ version: 1, current_project: "prj-0001", projects }, null, 2),
    "utf8",
  );
}

function withRepos(repos: unknown): SpecDojoProjectConfig {
  return { base_path: "docs/ja/projects/prj-0001", repos } as SpecDojoProjectConfig;
}

describe("validateProjectRepos", () => {
  it("accepts a fully specified repository whose path exists", () => {
    const project = withRepos([
      {
        name: "app1",
        path: "../app1",
        integration_branch: "main",
        setup: { install: true, build: false },
      },
    ]);

    expect(validateProjectRepos("prj-0001", project, ["prj-0001"], root)).toEqual([]);
  });

  it("returns no errors when repos is omitted", () => {
    expect(validateProjectRepos("prj-0001", {}, ["prj-0001"], root)).toEqual([]);
  });

  it.each(["merge", "branch-only", "ff"])("accepts integration_strategy %s", (strategy) => {
    expect(
      validateProjectRepos(
        "prj-0001",
        withRepos([{ name: "app1", path: "../app1", integration_strategy: strategy }]),
        ["prj-0001"],
        root,
      ),
    ).toEqual([]);
  });

  it.each(["squash", "", null, false, 1, {}])(
    "rejects invalid integration_strategy %j",
    (strategy) => {
      expect(
        validateProjectRepos(
          "prj-0001",
          withRepos([{ name: "app1", path: "../app1", integration_strategy: strategy }]),
          ["prj-0001"],
          root,
        ),
      ).toEqual([
        'projects.prj-0001.repos[0].integration_strategy must be "merge", "branch-only" or "ff" when present',
      ]);
    },
  );

  it.each([
    [{ preview_branch: "site/next" }],
    [{ preview_branch: "gh-pages" }],
    [{ integration_branch: "project/prj-0001/develop", preview_branch: "site/next" }],
  ])("accepts preview_branch %j", (keys) => {
    expect(
      validateProjectRepos(
        "prj-0001",
        withRepos([{ name: "app1", path: "../app1", ...keys }]),
        ["prj-0001"],
        root,
      ),
    ).toEqual([]);
  });

  it.each([
    [{ preview_branch: "develop" }, "must differ from the integration branch (develop)"],
    [
      { integration_branch: "trunk", preview_branch: "trunk" },
      "must differ from the integration branch (trunk)",
    ],
    [{ preview_branch: "main" }, "is reserved"],
    [{ preview_branch: "master" }, "is reserved"],
    [{ preview_branch: "release/1.0" }, "is reserved"],
    [{ preview_branch: "exec/prj-0001-T1" }, "is reserved"],
    [{ preview_branch: "feature/site" }, "is reserved"],
    [{ preview_branch: "hotfix/site" }, "is reserved"],
    [{ preview_branch: "project/prj-0001/develop" }, "is reserved"],
    [{ preview_branch: "refs/heads/site" }, "is reserved"],
    [{ preview_branch: "site/next:main" }, "is not a valid Git branch name"],
    [{ preview_branch: "+site/next" }, "is not a valid Git branch name"],
    [{ preview_branch: "site..next" }, "is not a valid Git branch name"],
    [{ preview_branch: "-site" }, "is not a valid Git branch name"],
    [{ preview_branch: "" }, "must be a non-empty branch name"],
    [{ preview_branch: " site/next" }, "must be a non-empty branch name"],
    [{ preview_branch: 1 }, "must be a non-empty branch name"],
  ])("rejects preview_branch %j", (keys, message) => {
    const errors = validateProjectRepos(
      "prj-0001",
      withRepos([{ name: "app1", path: "../app1", ...keys }]),
      ["prj-0001"],
      root,
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("projects.prj-0001.repos[0].preview_branch");
    expect(errors[0]).toContain(message);
  });

  it.each([
    "exec/{project}-{id}",
    "feature/{topic}",
    "{type}/{topic}",
    "{type}/{scope}/{id}-{title}",
  ])("accepts branch template %s", (template) => {
    expect(
      validateProjectRepos(
        "prj-0001",
        withRepos([{ name: "app1", path: "../app1", branch_template: template }]),
        ["prj-0001"],
        root,
      ),
    ).toEqual([]);
  });

  it.each([
    "feature/static",
    "{branch}/{id}",
    "{target}/{topic}",
    "{unknown}/{id}",
    "feature/{id",
    "bad name/{id}",
    "a..b/{topic}",
    "a.lock/{id}",
    "-{id}",
    "{topic}/",
    "a//{id}",
    "{id}\\x",
    "{id}\u0001",
    "",
    null,
    1,
  ])("rejects invalid branch template %j", (template) => {
    expect(
      validateProjectRepos(
        "prj-0001",
        withRepos([{ name: "app1", path: "../app1", branch_template: template }]),
        ["prj-0001"],
        root,
      ).join("; "),
    ).toContain("branch_template");
  });

  it("rejects a name outside [a-z0-9-] and names the offending entry", () => {
    const errors = validateProjectRepos(
      "prj-0001",
      withRepos([{ name: "App_1", path: "../app1" }]),
      ["prj-0001"],
      root,
    );

    expect(errors).toEqual([
      'projects.prj-0001.repos[0].name must match /^[a-z0-9-]+$/ (got "App_1")',
    ]);
  });

  it("rejects a repository name equal to a project id", () => {
    const errors = validateProjectRepos(
      "prj-0001",
      withRepos([{ name: "prj-0002", path: "../app1" }]),
      ["prj-0001", "prj-0002"],
      root,
    );

    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(
      /^projects\.prj-0001\.repos\[0\]\.name "prj-0002" collides with project id "prj-0002"/,
    );
  });

  it("rejects a duplicated name and points at the first declaration", () => {
    const errors = validateProjectRepos(
      "prj-0001",
      withRepos([
        { name: "app1", path: "../app1" },
        { name: "app1", path: "../app1" },
      ]),
      ["prj-0001"],
      root,
    );

    expect(errors).toEqual([
      'projects.prj-0001.repos[1].name "app1" duplicates projects.prj-0001.repos[0].name',
    ]);
  });

  it("accepts a path that does not exist until an operation uses it", () => {
    const errors = validateProjectRepos(
      "prj-0001",
      withRepos([{ name: "app2", path: "../app2" }]),
      ["prj-0001"],
      root,
    );

    expect(errors).toEqual([]);
  });

  it("rejects a path that points at a file instead of a directory", () => {
    const errors = validateProjectRepos(
      "prj-0001",
      withRepos([{ name: "app1", path: "../README.md" }]),
      ["prj-0001"],
      root,
    );

    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/repos\[0\]\.path "\.\.\/README\.md" is not a directory/);
  });

  it("rejects an absolute path because paths are relative to the SpecDojo root", () => {
    const errors = validateProjectRepos(
      "prj-0001",
      withRepos([{ name: "app1", path: resolve(root, "../app1") }]),
      ["prj-0001"],
      root,
    );

    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/repos\[0\]\.path must be relative to the SpecDojo root/);
  });

  it("rejects unknown keys and non-boolean setup flags", () => {
    const errors = validateProjectRepos(
      "prj-0001",
      withRepos([
        {
          name: "app1",
          path: "../app1",
          branch: "main",
          integration_branch: "",
          setup: { install: "yes", lint: true },
        },
      ]),
      ["prj-0001"],
      root,
    );

    expect(errors).toEqual([
      'projects.prj-0001.repos[0]: unknown key "branch"',
      "projects.prj-0001.repos[0].integration_branch must be a non-empty string when present",
      "projects.prj-0001.repos[0].setup.install must be a boolean",
      'projects.prj-0001.repos[0].setup: unknown key "lint"',
    ]);
  });

  it("rejects repos that is not an array", () => {
    expect(
      validateProjectRepos("prj-0001", withRepos({ app1: "../app1" }), ["prj-0001"], root),
    ).toEqual(["projects.prj-0001.repos must be an array"]);
  });
});

describe("resolveRepoQualifiedRef", () => {
  const repos = [{ name: "app1" }, { name: "web-ui" }];

  it("resolves a declared repository prefix to that repository's path", () => {
    expect(resolveRepoQualifiedRef("app1:src/auth/token.ts", repos)).toEqual({
      kind: "repo",
      repo: "app1",
      path: "src/auth/token.ts",
    });
    expect(resolveRepoQualifiedRef("web-ui:docs/", repos)).toEqual({
      kind: "repo",
      repo: "web-ui",
      path: "docs",
    });
  });

  it("treats a project-qualified doc id as a doc id", () => {
    expect(resolveRepoQualifiedRef("prj-0001:pjr-index", repos)).toEqual({
      kind: "project",
      value: "prj-0001:pjr-index",
    });
  });

  it("keeps un-prefixed values unchanged for the project repository", () => {
    expect(resolveRepoQualifiedRef("ifx-cmd", repos)).toEqual({
      kind: "project",
      value: "ifx-cmd",
    });
    expect(resolveRepoQualifiedRef("docs/ja/index.md", repos)).toEqual({
      kind: "project",
      value: "docs/ja/index.md",
    });
  });

  it("treats every value as project-scoped when no repository is declared", () => {
    expect(resolveRepoQualifiedRef("app1:src/main.ts", [])).toEqual({
      kind: "project",
      value: "app1:src/main.ts",
    });
  });

  it("rejects an empty path after a declared prefix", () => {
    expect(() => resolveRepoQualifiedRef("app1:", repos)).toThrow(
      /Invalid repository path "app1:": the path after "app1:" is empty/,
    );
  });

  it("rejects absolute and escaping paths", () => {
    expect(() => resolveRepoQualifiedRef("app1:/etc/passwd", repos)).toThrow(
      /must be relative to repository "app1"/,
    );
    expect(() => resolveRepoQualifiedRef("app1:src/../../secret", repos)).toThrow(
      /escapes repository "app1"/,
    );
  });
});

describe("resolveRepoQualifiedPath", () => {
  it("rejects use of a missing repository with its name, configured path and resolved root", () => {
    const project = withRepos([{ name: "app2", path: "../app2" }]);

    expect(() => resolveRepoQualifiedPath(root, project, "app2:src/new.ts")).toThrow(
      `Product repository "app2" (repos[].path "../app2", resolved to ${resolve(root, "../app2")}) does not exist`,
    );
    expect(resolveRepoQualifiedPath(root, project, "prj-0001:pjr-index")).toBeNull();
  });

  it("returns the absolute path inside the declared repository", () => {
    const project = withRepos([{ name: "app1", path: "../app1" }]);

    expect(resolveRepoQualifiedPath(root, project, "app1:src/main.ts")).toEqual({
      repo: "app1",
      path: "src/main.ts",
      absolutePath: resolve(root, "../app1/src/main.ts"),
    });
  });

  it("returns null for a doc id so callers keep their current handling", () => {
    const project = withRepos([{ name: "app1", path: "../app1" }]);

    expect(resolveRepoQualifiedPath(root, project, "prj-0001:pjr-index")).toBeNull();
    expect(resolveRepoQualifiedPath(root, {}, "app1:src/main.ts")).toBeNull();
  });
});

describe("loadConfig with repos", () => {
  it("warns once on stderr for each missing declaration across projects and repeated loads", () => {
    const projects = {
      "prj-0001": withRepos([{ name: "app2", path: "../app2" }]),
      "prj-0002": withRepos([{ name: "app3", path: "../app3" }]),
    };
    writeConfig(projects);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

    expect(loadConfig(root).config?.projects).toEqual(projects);
    expect(loadConfig(root).config?.projects).toEqual(projects);

    expect(stderr).toHaveBeenCalledTimes(2);
    for (const [projectId, name] of [
      ["prj-0001", "app2"],
      ["prj-0002", "app3"],
    ]) {
      expect(stderr).toHaveBeenCalledWith(
        `WARN: projects.${projectId}.repos[0].path "../${name}" does not exist ` +
          `(repository "${name}", resolved to ${resolve(root, "..", name)}). ` +
          "Operations using this repository will fail.\n",
      );
    }
  });

  it("warns only for missing paths after applying local overrides and additions", () => {
    writeConfig({ "prj-0001": withRepos([{ name: "app1", path: "../missing-shared" }]) });
    writeFileSync(
      join(root, ".specdojo/specdojo.local.config.json"),
      JSON.stringify({
        version: 1,
        projects: {
          "prj-0001": {
            repos: [
              { name: "app1", path: "../app1" },
              { name: "app2", path: "../app2" },
            ],
          },
        },
      }),
    );
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

    expect(loadConfig(root).config?.projects["prj-0001"].repos).toEqual([
      { name: "app1", path: "../app1" },
      { name: "app2", path: "../app2" },
    ]);
    expect(stderr).toHaveBeenCalledTimes(1);
    expect(stderr.mock.calls[0]?.[0]).toContain('repos[1].path "../app2"');
    expect(stderr.mock.calls[0]?.[0]).not.toContain("missing-shared");
  });

  it("loads both product message templates", () => {
    const repo = {
      name: "app1",
      path: "../app1",
      commit_subject_template: "{type}({scope}): {title}",
      merge_message_template: "Merge branch '{branch}' into {target}\n\nTopic: {topic}",
    };
    writeConfig({ "prj-0001": withRepos([repo]) });
    expect(loadConfig(root).config?.projects["prj-0001"].repos).toEqual([repo]);
  });

  it.each(["commit_subject_template", "merge_message_template"])(
    "rejects invalid %s during config loading",
    (key) => {
      for (const value of ["{unknown}", "{title", "{}", " ", false, 1, null, "a\0b"]) {
        writeConfig({ "prj-0001": withRepos([{ name: "app1", path: "../app1", [key]: value }]) });
        expect(() => loadConfig(root)).toThrow(key);
      }
    },
  );

  // PJR-3KWM: プロダクトの commit の本文の設定。
  it("loads commit_body and commit_body_instructions", () => {
    const repo = {
      name: "app1",
      path: "../app1",
      commit_body: true,
      commit_body_instructions: "Write the body in English.",
    };
    writeConfig({ "prj-0001": withRepos([repo]) });
    expect(loadConfig(root).config?.projects["prj-0001"].repos).toEqual([repo]);
  });

  // PJR-7VTQ: commit_body の既定が true のため、指示だけでも設定できる。
  it("accepts commit_body_instructions without commit_body", () => {
    expect(
      validateProjectRepos(
        "prj-0001",
        withRepos([{ name: "app1", path: "../app1", commit_body_instructions: "English." }]),
        ["prj-0001"],
        root,
      ),
    ).toEqual([]);
  });

  it.each([
    [{ commit_body: "yes" }, "commit_body must be a boolean"],
    [{ commit_body: true, commit_body_instructions: " " }, "must be a non-empty string"],
    [{ commit_body: true, commit_body_instructions: 1 }, "must be a non-empty string"],
    [{ commit_body: true, commit_body_instructions: "a\0b" }, "must not contain NUL"],
    [{ commit_body: true, commit_body_instructions: "x".repeat(4_001) }, "at most 4000"],
    [
      { commit_body: false, commit_body_instructions: "English." },
      "cannot be used with projects.prj-0001.repos[0].commit_body: false",
    ],
  ])("rejects invalid commit body settings %j", (settings, message) => {
    expect(
      validateProjectRepos(
        "prj-0001",
        withRepos([{ name: "app1", path: "../app1", ...settings }]),
        ["prj-0001"],
        root,
      ).join("\n"),
    ).toContain(message);
  });

  // PJR-5VSS: commit の題名の元。
  it.each(["change", "item"])("loads commit_subject_source %s", (value) => {
    const repo = { name: "app1", path: "../app1", commit_subject_source: value };
    writeConfig({ "prj-0001": withRepos([repo]) });
    expect(loadConfig(root).config?.projects["prj-0001"].repos).toEqual([repo]);
  });

  it.each(["title", "", true])("rejects commit_subject_source %j", (value) => {
    expect(
      validateProjectRepos(
        "prj-0001",
        withRepos([{ name: "app1", path: "../app1", commit_subject_source: value }]),
        ["prj-0001"],
        root,
      ).join("\n"),
    ).toContain("commit_subject_source must be one of: change, item");
  });

  // PJR-AHZK: 流し直しの commit の形。
  it.each(["numbered", "fixup"])("loads rerun_commit %s", (value) => {
    const repo = { name: "app1", path: "../app1", rerun_commit: value };
    writeConfig({ "prj-0001": withRepos([repo]) });
    expect(loadConfig(root).config?.projects["prj-0001"].repos).toEqual([repo]);
  });

  it.each(["amend", "", true])("rejects rerun_commit %j", (value) => {
    expect(
      validateProjectRepos(
        "prj-0001",
        withRepos([{ name: "app1", path: "../app1", rerun_commit: value }]),
        ["prj-0001"],
        root,
      ).join("\n"),
    ).toContain("rerun_commit must be one of: numbered, fixup");
  });

  it("loads a project without repos exactly as before", () => {
    const project = {
      base_path: "docs/ja/projects/prj-0001",
      project_register_path: "controls/project-register",
      project_context: ["prj-overview"],
      run: { worktree_base: "../app1-worktrees" },
    };
    writeConfig({ "prj-0001": project });
    process.chdir(root);

    const { config } = loadConfig();

    const loaded = config?.projects["prj-0001"];
    expect(loaded).toEqual(project);
    expect(getProjectRepos(loaded ?? {})).toEqual([]);
  });

  it("loads declared repositories", () => {
    writeConfig({
      "prj-0001": { repos: [{ name: "app1", path: "../app1", integration_branch: "main" }] },
    });
    process.chdir(root);

    const { config } = loadConfig();

    expect(getProjectRepos(config?.projects["prj-0001"] ?? {})).toEqual([
      { name: "app1", path: "../app1", integration_branch: "main" },
    ]);
  });

  it("reports every invalid repository across projects with the config path", () => {
    writeConfig({
      "prj-0001": { repos: [{ name: "prj-0002", path: "../app1" }] },
      "prj-0002": { repos: [{ name: "app9", path: "../README.md" }] },
    });
    process.chdir(root);

    let message = "";
    try {
      loadConfig();
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toContain("specdojo.config.json");
    expect(message).toContain(
      'projects.prj-0001.repos[0].name "prj-0002" collides with project id "prj-0002"',
    );
    expect(message).toContain('projects.prj-0002.repos[0].path "../README.md" is not a directory');
  });
});

describe("reserved repository name", () => {
  it("rejects project because the project repository worktree uses <task-id>/project/", () => {
    const errors = validateProjectRepos(
      "prj-0001",
      withRepos([{ name: "project", path: "../app1" }]),
      ["prj-0001"],
      root,
    );

    expect(errors).toEqual([
      'projects.prj-0001.repos[0].name "project" is reserved: the project repository worktree ' +
        "uses <worktree_base>/<task-id>/project/",
    ]);
  });
});

describe("repository paths inside a multi-repository exec worktree", () => {
  // <parent>/worktrees/prj-0001-PJR-1/{project,app1} mimics the layout exec run creates. The
  // project worktree is a linked worktree whose .git file points at a gitdir with the exec HEAD.
  function linkedProjectWorktree(branch: string): { projectDir: string; app1Dir: string } {
    const parent = resolve(root, "..");
    const taskDir = join(parent, "worktrees", "prj-0001-PJR-1");
    const projectDir = join(taskDir, "project");
    const app1Dir = join(taskDir, "app1");
    const gitdir = join(parent, "gitdirs", "prj-0001-PJR-1");
    mkdirSync(projectDir, { recursive: true });
    mkdirSync(app1Dir, { recursive: true });
    mkdirSync(gitdir, { recursive: true });
    writeFileSync(join(projectDir, ".git"), `gitdir: ${gitdir}\n`, "utf8");
    writeFileSync(join(gitdir, "HEAD"), `ref: refs/heads/${branch}\n`, "utf8");
    return { projectDir, app1Dir };
  }

  it("resolves a declared repository to the sibling product worktree", () => {
    const { projectDir, app1Dir } = linkedProjectWorktree("exec/prj-0001-PJR-1");

    expect(isMultiRepoProjectWorktree(projectDir)).toBe(true);
    expect(resolveRepoRoot(projectDir, { name: "app1", path: "../app1-main" })).toBe(app1Dir);
  });

  it("keeps resolving from path when the worktree is not on the task exec branch", () => {
    const { projectDir } = linkedProjectWorktree("main");

    expect(isMultiRepoProjectWorktree(projectDir)).toBe(false);
    expect(resolveRepoRoot(projectDir, { name: "app1", path: "../app1-main" })).toBe(
      resolve(projectDir, "../app1-main"),
    );
  });

  it("loads the config and resolves <repo>:<path> inside the project worktree", () => {
    const { projectDir, app1Dir } = linkedProjectWorktree("exec/prj-0001-PJR-1");
    const project = { repos: [{ name: "app1", path: "../app1-main" }] };
    mkdirSync(join(projectDir, ".specdojo"), { recursive: true });
    writeFileSync(
      join(projectDir, ".specdojo", "specdojo.config.json"),
      JSON.stringify({ version: 1, projects: { "prj-0001": project } }),
      "utf8",
    );
    process.chdir(projectDir);

    const { config } = loadConfig();

    expect(
      resolveRepoQualifiedPath(projectDir, config?.projects["prj-0001"] ?? {}, "app1:src/a.ts"),
    ).toEqual({ repo: "app1", path: "src/a.ts", absolutePath: join(app1Dir, "src", "a.ts") });
  });
});

describe("resolveRepoRoot in a linked worktree", () => {
  it("resolves path from the main working tree root, not the linked worktree", () => {
    const linked = join(resolve(root, ".."), "linked-wt");
    const gitdir = join(root, ".git", "worktrees", "linked-wt");
    mkdirSync(linked, { recursive: true });
    mkdirSync(gitdir, { recursive: true });
    writeFileSync(join(linked, ".git"), `gitdir: ${gitdir}\n`, "utf8");

    const actual = resolveRepoRoot(linked, { name: "app1", path: "../app1" });

    expect(actual).toBe(resolve(root, "..", "app1"));
  });

  it("warns and rejects use at the main working tree path even when a worktree-relative directory exists", () => {
    const linked = join(root, "nested", "linked-wt");
    const gitdir = join(root, ".git", "worktrees", "linked-wt");
    mkdirSync(join(linked, ".specdojo"), { recursive: true });
    mkdirSync(gitdir, { recursive: true });
    mkdirSync(resolve(linked, "../app2"));
    writeFileSync(join(linked, ".git"), `gitdir: ${gitdir}\n`);
    const project = withRepos([{ name: "app2", path: "../app2" }]);
    writeFileSync(
      join(linked, ".specdojo/specdojo.config.json"),
      JSON.stringify({ version: 1, projects: { "prj-0001": project } }),
    );
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

    expect(loadConfig(linked).config?.projects["prj-0001"]).toEqual(project);
    expect(stderr.mock.calls[0]?.[0]).toContain(`resolved to ${resolve(root, "../app2")}`);
    expect(() => resolveRepoQualifiedPath(linked, project, "app2:src/new.ts")).toThrow(
      `resolved to ${resolve(root, "../app2")}) does not exist`,
    );
  });
});
