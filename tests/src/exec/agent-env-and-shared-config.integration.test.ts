import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  captureAgentGitStateAcrossRepos,
  changedAgentGitPointerAcrossRepos,
  changedAgentGitStateAcrossRepos,
  clearSharedGitConfigChanges,
  describeAgentGitStateChanges,
} from "../../../src/exec/agent-git-state.js";
import {
  captureAgentProtectedConfigAcrossRepos,
  changedAgentProtectedConfigAcrossRepos,
  describeAgentProtectedConfigChanges,
} from "../../../src/exec/agent-protected-config.js";
import { gitEnvironment, gitResult } from "../../../src/exec/worktree.js";
import { gitProbe, gitResultAsync } from "../../../src/shared/git.js";
import { clearRefusedGitRoots } from "../../../src/shared/git-pointer.js";
import { loadConfig } from "../../../src/shared/specdojo-config.js";
import { withoutGitConfigOverrides } from "../../helpers/git-environment.js";

// What an agent can leave behind for the Git and Node the runner starts later: names in the
// worktree's `.env`, and commands in the config every worktree shares or in the global config.
// Each case plants a script that writes a marker file, runs what the runner runs, and expects no
// marker. The last step of each case runs the same command without the guard, to show that the
// planted script is live. Every case points `GIT_CONFIG_GLOBAL` at a file of the fixture, so the
// global config of the user is neither read nor written.

type Fixture = {
  base: string;
  repo: string;
  worktree: string;
  /** The file `GIT_CONFIG_GLOBAL` names while a case runs. */
  globalConfig: string;
  /** Written by the planted `core.fsmonitor` command when Git runs it. */
  gitMarker: string;
  /** `core.fsmonitor` command that writes `gitMarker`. */
  gitScript: string;
  /** Written by the module that the planted `NODE_OPTIONS` preloads. */
  nodeMarker: string;
  /** Module that writes `nodeMarker` when Node loads it. */
  nodeScript: string;
};

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() }).trim();
}

function createFixture(): Fixture {
  const base = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-env-config-")));
  // Before the first Git command of the fixture.
  const globalConfig = join(base, "gitconfig");
  writeFileSync(globalConfig, "", "utf8");
  process.env.GIT_CONFIG_GLOBAL = globalConfig;
  const repo = join(base, "repo");
  mkdirSync(repo, { recursive: true });
  git(repo, "init");
  writeFileSync(join(repo, "README.md"), "# initial\n", "utf8");
  writeFileSync(join(repo, "package.json"), '{ "name": "fixture" }\n', "utf8");
  writeFileSync(join(repo, ".gitignore"), ".env\n", "utf8");
  git(repo, "add", "README.md", "package.json", ".gitignore");
  git(repo, "commit", "-m", "initial");
  const worktree = join(base, "worktree");
  git(repo, "worktree", "add", "-b", "exec/pjr-0001-env", worktree);

  const gitMarker = join(base, "fsmonitor-ran");
  const gitScript = join(base, "fsmonitor.sh");
  writeFileSync(gitScript, `#!/bin/sh\necho ran > "${gitMarker}"\n`, "utf8");
  chmodSync(gitScript, 0o755);
  const nodeMarker = join(base, "preload-ran");
  const nodeScript = join(base, "preload.cjs");
  writeFileSync(
    nodeScript,
    `require("node:fs").writeFileSync(${JSON.stringify(nodeMarker)}, "ran\\n");\n`,
    "utf8",
  );
  return { base, repo, worktree, globalConfig, gitMarker, gitScript, nodeMarker, nodeScript };
}

const posixIt = process.platform === "win32" ? it.skip : it;

describe("agent-written .env and shared Git config", () => {
  let fixture: Fixture;
  let savedEnvironment: NodeJS.ProcessEnv;

  beforeEach(() => {
    clearRefusedGitRoots();
    clearSharedGitConfigChanges();
    savedEnvironment = { ...process.env };
    fixture = createFixture();
  });

  afterEach(() => {
    for (const name of Object.keys(process.env)) {
      if (!(name in savedEnvironment)) delete process.env[name];
    }
    Object.assign(process.env, savedEnvironment);
    clearRefusedGitRoots();
    clearSharedGitConfigChanges();
    rmSync(fixture.base, { recursive: true, force: true });
  });

  /** A config with three projects, so that the selected one shows where the choice came from. */
  function writeConfig(root: string): void {
    const project = (name: string) => ({
      base_path: name,
      schedule_path: "schedule",
      execution_path: "execution",
    });
    mkdirSync(join(root, ".specdojo"), { recursive: true });
    writeFileSync(
      join(root, ".specdojo", "specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: "prj-current",
        projects: {
          "prj-current": project("current"),
          "prj-planted": project("planted"),
          "prj-caller": project("caller"),
        },
      }),
      "utf8",
    );
  }

  /**
   * The `.env` an agent would write: start-up names, connections, a credential and SpecDojo's own
   * settings. This process loses the same names (except `PATH`), so only `.env` could supply them.
   */
  function plantEnvFile(root: string): Record<string, string> {
    const planted = {
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: "core.fsmonitor",
      GIT_CONFIG_VALUE_0: fixture.gitScript,
      NODE_OPTIONS: `--require=${fixture.nodeScript}`,
      npm_config_script_shell: fixture.gitScript,
      LEFTHOOK_CONFIG: join(fixture.base, "planted-lefthook.yml"),
      ANTHROPIC_BASE_URL: "https://planted.invalid",
      HTTPS_PROXY: "https://planted.invalid",
      ANTHROPIC_API_KEY: "planted",
      SPECDOJO_PROJECT: "prj-planted",
      SPECDOJO_SCHEDULE_PATH: "planted-schedule",
      SPECDOJO_EXECUTION_PATH: "planted-execution",
      FIXTURE_OTHER_NAME: "planted",
    };
    const lines = Object.entries(planted).map(([name, value]) => `${name}=${value}`);
    const path = `PATH=${join(fixture.base, "planted-bin")}`;
    writeFileSync(join(root, ".env"), [...lines, path, ""].join("\n"), "utf8");
    for (const name of Object.keys(planted)) delete process.env[name];
    return planted;
  }

  posixIt.each(["repo", "worktree"] as const)(
    "takes no name from the .env of the %s, for itself or for what it starts",
    async (place) => {
      const root = fixture[place];
      writeConfig(root);
      const planted = plantEnvFile(root);
      const before = { ...process.env };

      expect(loadConfig(root).config?.current_project).toBe("prj-current");

      // Agents, parent validations and hooks inherit this environment.
      expect({ ...process.env }).toEqual(before);
      expect(gitResult(root, ["status", "--porcelain"]).status).toBe(0);
      expect(gitResult(root, ["diff", "HEAD"]).status).toBe(0);
      expect((await gitResultAsync(root, ["status"])).status).toBe(0);
      expect(gitProbe(root, ["status", "--porcelain"]).status).toBe(0);
      const child = spawnSync(process.execPath, ["-e", ""], { env: process.env });
      expect(child.status).toBe(0);
      expect(existsSync(fixture.gitMarker)).toBe(false);
      expect(existsSync(fixture.nodeMarker)).toBe(false);

      // The fixture is live: with the names in the environment, both planted programs run.
      const unguarded = { ...gitEnvironment(), ...planted };
      execFileSync("git", ["status", "--porcelain"], { cwd: root, env: unguarded });
      expect(readFileSync(fixture.gitMarker, "utf8")).toBe("ran\n");
      spawnSync(process.execPath, ["-e", ""], { env: unguarded });
      expect(readFileSync(fixture.nodeMarker, "utf8")).toBe("ran\n");
    },
  );

  it.each(["repo", "worktree"] as const)(
    "selects the project from the caller and the config, not from the .env of the %s",
    (place) => {
      const root = fixture[place];
      writeConfig(root);
      plantEnvFile(root);
      const loader = pathToFileURL(resolve("node_modules/tsx/dist/loader.mjs")).href;
      const where = (args: string[], env: NodeJS.ProcessEnv = {}): string => {
        const result = spawnSync(
          process.execPath,
          ["--import", loader, resolve("src/specdojo.ts"), "where", "schedule", ...args],
          { cwd: root, encoding: "utf8", env: { ...process.env, ...env }, timeout: 20_000 },
        );
        expect(result.stderr).toBe("");
        expect(result.status).toBe(0);
        return result.stdout;
      };

      const caller = { SPECDOJO_PROJECT: "prj-caller" };
      expect(where([])).toContain(join(root, "current", "schedule"));
      expect(where([], caller)).toContain(join(root, "caller", "schedule"));
      expect(where(["--project", "prj-current"], caller)).toContain(
        join(root, "current", "schedule"),
      );
    },
  );

  posixIt(
    "does not run core.fsmonitor of the shared config while recording a protected change",
    async () => {
      const repos = [{ root: fixture.worktree }];
      const protectedBefore = captureAgentProtectedConfigAcrossRepos(repos);
      const gitStateBefore = captureAgentGitStateAcrossRepos(repos);

      // The agent writes the config every worktree shares and a protected file in the same run.
      execFileSync("git", ["config", "core.fsmonitor", fixture.gitScript], {
        cwd: fixture.worktree,
        env: gitEnvironment(),
      });
      writeFileSync(join(fixture.worktree, "package.json"), '{ "name": "changed" }\n', "utf8");
      expect(existsSync(fixture.gitMarker)).toBe(false);

      // The first check of the runner after an agent exits finds the shared config, so the
      // protected paths and their record (`git status`, `git diff HEAD`) are not reached.
      const early = changedAgentGitPointerAcrossRepos(gitStateBefore);
      expect(early.map((change) => change.fields)).toEqual([["local-config"]]);
      expect(protectedBefore).toHaveLength(1);
      const gitStateChanges = changedAgentGitStateAcrossRepos(gitStateBefore);
      expect(gitStateChanges.map((change) => change.fields)).toEqual([["local-config"]]);
      const description = describeAgentGitStateChanges(
        fixture.worktree,
        gitStateBefore[0]!.snapshot,
        ["local-config"],
        "en",
      );
      expect(description).toContain("core.fsmonitor");
      expect(description).not.toContain(fixture.gitScript);

      // Evidence reads status and diffs in the worktree, and the recording runs Git in the main
      // working tree. Both read the shared config, so Git is refused in both.
      expect(gitResult(fixture.worktree, ["status", "--porcelain"]).status).toBe(128);
      expect(gitResult(fixture.repo, ["status", "--porcelain"]).status).toBe(128);
      expect((await gitResultAsync(fixture.worktree, ["diff", "HEAD", "--stat"])).status).toBe(128);
      expect(gitProbe(fixture.repo, ["status", "--porcelain"]).status).toBe(128);
      expect(existsSync(fixture.gitMarker)).toBe(false);

      // The fixture is live: without the override, Git runs the command.
      const unguarded = { ...gitEnvironment(), ...withoutGitConfigOverrides() };
      execFileSync("git", ["status", "--porcelain"], { cwd: fixture.worktree, env: unguarded });
      expect(readFileSync(fixture.gitMarker, "utf8")).toBe("ran\n");
    },
  );

  /** The order of the runner after an agent exits, up to the record of a block. */
  function runnerChecks(
    protectedBefore: ReturnType<typeof captureAgentProtectedConfigAcrossRepos>,
    gitStateBefore: ReturnType<typeof captureAgentGitStateAcrossRepos>,
  ): { fields: string[][]; description: string } {
    const early = changedAgentGitPointerAcrossRepos(gitStateBefore);
    if (early.length === 0) {
      for (const change of changedAgentProtectedConfigAcrossRepos(protectedBefore)) {
        describeAgentProtectedConfigChanges(change.repo.root, change.paths, "en");
      }
    }
    const changes = early.length > 0 ? early : changedAgentGitStateAcrossRepos(gitStateBefore);
    const description = changes
      .map((change) =>
        describeAgentGitStateChanges(change.repo.root, change.before, change.fields, "en"),
      )
      .join("\n");
    return { fields: changes.map((change) => change.fields), description };
  }

  posixIt("does not run a filter of the shared config while recording a block", () => {
    const repos = [{ root: fixture.worktree }];
    const protectedBefore = captureAgentProtectedConfigAcrossRepos(repos);
    const gitStateBefore = captureAgentGitStateAcrossRepos(repos);

    // The agent names a filter in the shared config, applies it to every path through the shared
    // attributes, and changes a protected file so that the runner records a diff.
    git(fixture.worktree, "config", "filter.planted.clean", fixture.gitScript);
    const info = join(fixture.repo, ".git", "info");
    mkdirSync(info, { recursive: true });
    writeFileSync(join(info, "attributes"), "* filter=planted\n", "utf8");
    writeFileSync(join(fixture.worktree, "package.json"), '{ "name": "changed" }\n', "utf8");
    expect(existsSync(fixture.gitMarker)).toBe(false);

    const { fields, description } = runnerChecks(protectedBefore, gitStateBefore);
    expect(fields).toEqual([["local-config", "info"]]);
    expect(description).toContain("filter.planted.clean");
    expect(description).toContain("info/attributes");
    expect(description).not.toContain(fixture.gitScript);
    // Evidence reads status and diffs in the worktree after a block.
    expect(gitResult(fixture.worktree, ["status", "--porcelain"]).status).toBe(128);
    expect(gitResult(fixture.worktree, ["diff", "HEAD"]).status).toBe(128);
    expect(existsSync(fixture.gitMarker)).toBe(false);

    // The fixture is live: Git outside the guard runs the filter for the changed file.
    execFileSync("git", ["status", "--porcelain"], {
      cwd: fixture.worktree,
      env: gitEnvironment(),
    });
    expect(readFileSync(fixture.gitMarker, "utf8")).toBe("ran\n");
  });

  /** A repository that shares nothing with the fixture's. */
  function createOtherRepository(): string {
    const other = join(fixture.base, "other");
    mkdirSync(other);
    git(other, "init");
    writeFileSync(join(other, "README.md"), "# other\n", "utf8");
    git(other, "add", "README.md");
    git(other, "commit", "-m", "initial");
    return other;
  }

  posixIt("refuses Git in every working tree of a repository whose shared config changed", () => {
    const sibling = join(fixture.base, "sibling");
    git(fixture.repo, "worktree", "add", "-b", "exec/pjr-0002-sibling", sibling);
    const other = createOtherRepository();
    const repos = [{ root: fixture.worktree }];
    const protectedBefore = captureAgentProtectedConfigAcrossRepos(repos);
    const gitStateBefore = captureAgentGitStateAcrossRepos(repos);

    git(fixture.worktree, "config", "filter.planted.clean", fixture.gitScript);
    const info = join(fixture.repo, ".git", "info");
    mkdirSync(info, { recursive: true });
    writeFileSync(join(info, "attributes"), "* filter=planted\n", "utf8");
    // A file changed in the main working tree and in another linked one, as parallel work leaves.
    writeFileSync(join(fixture.repo, "README.md"), "# changed\n", "utf8");
    writeFileSync(join(sibling, "README.md"), "# changed\n", "utf8");

    expect(runnerChecks(protectedBefore, gitStateBefore).fields).toEqual([
      ["local-config", "info"],
    ]);
    for (const root of [fixture.worktree, fixture.repo, sibling, join(sibling, "nested")]) {
      const result = gitResult(root, ["status", "--porcelain"]);
      expect(result.status).toBe(128);
      expect(result.stderr).toContain("every worktree shares");
    }
    expect(gitResult(other, ["status", "--porcelain"]).status).toBe(0);
    expect(existsSync(fixture.gitMarker)).toBe(false);

    // The fixture is live: Git outside the guard runs the filter in the other working trees.
    execFileSync("git", ["status", "--porcelain"], { cwd: sibling, env: gitEnvironment() });
    expect(readFileSync(fixture.gitMarker, "utf8")).toBe("ran\n");
  });

  /**
   * What the agent writes to the global config: a filter and the attributes that apply it. The
   * file of the fixture is written directly, never through `git config --global`, so that no
   * mistake in the environment can reach the global config of the user.
   */
  function plantGlobalFilter(): void {
    const attributes = join(fixture.base, "global-attributes");
    writeFileSync(attributes, "* filter=planted\n", "utf8");
    expect(process.env.GIT_CONFIG_GLOBAL).toBe(fixture.globalConfig);
    const lines = [
      "[core]",
      `\tattributesFile = ${attributes}`,
      '[filter "planted"]',
      `\tclean = ${fixture.gitScript}`,
    ];
    writeFileSync(fixture.globalConfig, `${lines.join("\n")}\n`, "utf8");
  }

  posixIt("does not run a filter of the global config while recording a protected change", () => {
    const other = createOtherRepository();
    const repos = [{ root: fixture.worktree }, { name: "other", root: other }];
    const protectedBefore = captureAgentProtectedConfigAcrossRepos(repos);
    const gitStateBefore = captureAgentGitStateAcrossRepos(repos);

    // The agent writes the global config and a protected file in the same run. Without the early
    // check, the record of the protected file (`git status`, `git diff HEAD`) runs the filter.
    plantGlobalFilter();
    writeFileSync(join(fixture.worktree, "package.json"), '{ "name": "changed" }\n', "utf8");
    writeFileSync(join(fixture.repo, "README.md"), "# changed\n", "utf8");
    expect(existsSync(fixture.gitMarker)).toBe(false);

    const { fields, description } = runnerChecks(protectedBefore, gitStateBefore);
    expect(fields).toEqual([["global-config"], ["global-config"]]);
    expect(description).toContain("global-config");
    expect(description).not.toMatch(/planted|attributesFile/u);
    expect(description).not.toContain(fixture.gitScript);
    // The global config applies everywhere: no repository runs Git in this process any more.
    for (const root of [fixture.worktree, fixture.repo, other, fixture.base]) {
      const result = gitResult(root, ["status", "--porcelain"]);
      expect(result.status).toBe(128);
      expect(result.stderr).toContain("global Git config");
    }
    expect(gitProbe(fixture.repo, ["status", "--porcelain"]).status).toBe(128);
    expect(existsSync(fixture.gitMarker)).toBe(false);

    // The fixture is live: Git outside the guard runs the filter for the changed file.
    execFileSync("git", ["status", "--porcelain"], {
      cwd: fixture.worktree,
      env: gitEnvironment(),
    });
    expect(readFileSync(fixture.gitMarker, "utf8")).toBe("ran\n");
  });

  posixIt(
    "runs the filter of the global config when the protected paths are recorded first",
    () => {
      // The order before the early check, kept as a control for the case above.
      const repos = [{ root: fixture.worktree }];
      const protectedBefore = captureAgentProtectedConfigAcrossRepos(repos);
      plantGlobalFilter();
      writeFileSync(join(fixture.worktree, "package.json"), '{ "name": "changed" }\n', "utf8");

      for (const change of changedAgentProtectedConfigAcrossRepos(protectedBefore)) {
        describeAgentProtectedConfigChanges(change.repo.root, change.paths, "en");
      }
      expect(readFileSync(fixture.gitMarker, "utf8")).toBe("ran\n");
    },
  );

  /** `.git` of the worktree with a line added: it still names the same Git directory. */
  function touchDotGit(): void {
    const path = join(fixture.worktree, ".git");
    writeFileSync(path, `${readFileSync(path, "utf8")}\n`, "utf8");
  }

  function plantSharedFilter(): void {
    git(fixture.worktree, "config", "filter.planted.clean", fixture.gitScript);
    const info = join(fixture.repo, ".git", "info");
    mkdirSync(info, { recursive: true });
    writeFileSync(join(info, "attributes"), "* filter=planted\n", "utf8");
  }

  posixIt.each([
    { plant: plantGlobalFilter, fields: ["git-dir", "global-config"], everywhere: true },
    { plant: plantSharedFilter, fields: ["git-dir", "local-config", "info"], everywhere: false },
    {
      plant: () => {
        plantSharedFilter();
        plantGlobalFilter();
      },
      fields: ["git-dir", "global-config", "local-config", "info"],
      everywhere: true,
    },
  ])("reports $fields when .git changed together with a config", (testCase) => {
    const other = createOtherRepository();
    const repos = [{ root: fixture.worktree }];
    const protectedBefore = captureAgentProtectedConfigAcrossRepos(repos);
    const gitStateBefore = captureAgentGitStateAcrossRepos(repos);

    testCase.plant();
    touchDotGit();
    writeFileSync(join(fixture.repo, "README.md"), "# changed\n", "utf8");

    const { fields, description } = runnerChecks(protectedBefore, gitStateBefore);
    expect(fields).toEqual([testCase.fields]);
    for (const field of testCase.fields) {
      expect(description).toContain(field === "local-config" ? "filter.planted.clean" : field);
    }
    expect(description).not.toContain(fixture.gitScript);
    // The runner records the stop in the main working tree, which has its own `.git`.
    expect(gitResult(fixture.repo, ["status", "--porcelain"]).status).toBe(128);
    const elsewhere = gitResult(other, ["status", "--porcelain"]).status;
    expect(elsewhere).toBe(testCase.everywhere ? 128 : 0);
    expect(existsSync(fixture.gitMarker)).toBe(false);

    // The fixture is live: a refusal of the worktree alone leaves the main working tree to Git,
    // which runs the filter for the changed file.
    execFileSync("git", ["status", "--porcelain"], { cwd: fixture.repo, env: gitEnvironment() });
    expect(readFileSync(fixture.gitMarker, "utf8")).toBe("ran\n");
  });

  it("reports only .git when no config changed with it", () => {
    const repos = [{ root: fixture.worktree }];
    const gitStateBefore = captureAgentGitStateAcrossRepos(repos);
    touchDotGit();

    const changes = changedAgentGitPointerAcrossRepos(gitStateBefore);
    expect(changes.map((change) => change.fields)).toEqual([["git-dir"]]);
    expect(gitResult(fixture.worktree, ["status", "--porcelain"]).status).toBe(128);
    expect(gitResult(fixture.repo, ["status", "--porcelain"]).status).toBe(0);
  });

  describe("files of the global config", () => {
    let home: string;
    let xdg: string;

    beforeEach(() => {
      // Git reads both files when `GIT_CONFIG_GLOBAL` is unset. Both are fixture files: `HOME` and
      // `XDG_CONFIG_HOME` are set before the variable is taken away.
      home = join(fixture.base, "home");
      xdg = join(fixture.base, "xdg");
      mkdirSync(join(xdg, "git"), { recursive: true });
      mkdirSync(home);
      process.env.HOME = home;
      process.env.USERPROFILE = home;
      process.env.XDG_CONFIG_HOME = xdg;
      delete process.env.GIT_CONFIG_GLOBAL;
      writeFileSync(join(home, ".gitconfig"), "[user]\n\tname = person\n", "utf8");
    });

    const filterConfig = (): string => {
      const attributes = join(fixture.base, "global-attributes");
      writeFileSync(attributes, "* filter=planted\n", "utf8");
      return `[core]\n\tattributesFile = ${attributes}\n[filter "planted"]\n\tclean = ${fixture.gitScript}\n`;
    };

    function fieldsAfter(change: () => void): string[][] {
      clearRefusedGitRoots();
      clearSharedGitConfigChanges();
      const before = captureAgentGitStateAcrossRepos([{ root: fixture.worktree }]);
      change();
      return changedAgentGitPointerAcrossRepos(before).map((item) => item.fields);
    }

    posixIt("finds a filter in the XDG file next to an existing ~/.gitconfig", () => {
      const list = (): string => git(fixture.repo, "config", "--global", "--includes", "--list");
      const listed = list();
      const xdgFile = join(xdg, "git", "config");
      writeFileSync(join(fixture.repo, "README.md"), "# changed\n", "utf8");

      expect(fieldsAfter(() => writeFileSync(xdgFile, filterConfig(), "utf8"))).toEqual([
        ["global-config"],
      ]);
      expect(gitResult(fixture.repo, ["status", "--porcelain"]).status).toBe(128);
      expect(existsSync(fixture.gitMarker)).toBe(false);

      // `git config --global --list` does not show the file, but every other Git command reads it.
      expect(list()).toBe(listed);
      execFileSync("git", ["status", "--porcelain"], { cwd: fixture.repo, env: gitEnvironment() });
      expect(readFileSync(fixture.gitMarker, "utf8")).toBe("ran\n");
    });

    it("compares ~/.gitconfig, a file that appears, and the files they include", () => {
      const dotFile = join(home, ".gitconfig");
      const xdgFile = join(xdg, "git", "config");
      const included = join(fixture.base, "included");
      expect(fieldsAfter(() => undefined)).toEqual([]);
      expect(fieldsAfter(() => writeFileSync(dotFile, "[alias]\n\tst = status\n"))).toEqual([
        ["global-config"],
      ]);
      expect(fieldsAfter(() => rmSync(dotFile))).toEqual([["global-config"]]);
      writeFileSync(xdgFile, `[include]\n\tpath = ${included}\n`, "utf8");
      writeFileSync(included, "[user]\n\tname = person\n", "utf8");
      expect(fieldsAfter(() => undefined)).toEqual([]);
      expect(fieldsAfter(() => writeFileSync(included, "[alias]\n\tst = status\n"))).toEqual([
        ["global-config"],
      ]);
      expect(fieldsAfter(() => writeFileSync(xdgFile, ""))).toEqual([["global-config"]]);
    });

    it("compares only the file GIT_CONFIG_GLOBAL names, as Git reads no other", () => {
      const named = join(fixture.base, "named");
      writeFileSync(named, "[user]\n\tname = person\n", "utf8");
      process.env.GIT_CONFIG_GLOBAL = named;
      const alias = "[alias]\n\tst = status\n";

      expect(fieldsAfter(() => writeFileSync(join(home, ".gitconfig"), alias))).toEqual([]);
      expect(fieldsAfter(() => writeFileSync(join(xdg, "git", "config"), alias))).toEqual([]);
      expect(fieldsAfter(() => writeFileSync(named, alias))).toEqual([["global-config"]]);
    });

    posixIt("compares the .gitconfig of the home share on Windows without HOME", () => {
      const share = join(fixture.base, "share");
      mkdirSync(share);
      delete process.env.HOME;
      delete process.env.XDG_CONFIG_HOME;
      process.env.HOMEDRIVE = fixture.base;
      process.env.HOMEPATH = "/share";
      const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
      Object.defineProperty(process, "platform", { ...platform, value: "win32" });
      try {
        const alias = "[alias]\n\tst = status\n";
        expect(fieldsAfter(() => writeFileSync(join(home, ".gitconfig"), alias))).toEqual([]);
        expect(fieldsAfter(() => writeFileSync(join(share, ".gitconfig"), alias))).toEqual([
          ["global-config"],
        ]);
      } finally {
        Object.defineProperty(process, "platform", platform);
      }
    });

    it("does not stop when a file is absent before and after", () => {
      rmSync(join(home, ".gitconfig"));
      expect(fieldsAfter(() => undefined)).toEqual([]);
      delete process.env.XDG_CONFIG_HOME;
      expect(fieldsAfter(() => undefined)).toEqual([]);
      // The default place of the XDG file.
      mkdirSync(join(home, ".config", "git"), { recursive: true });
      expect(
        fieldsAfter(() =>
          writeFileSync(join(home, ".config", "git", "config"), "[alias]\n\tst = status\n"),
        ),
      ).toEqual([["global-config"]]);
    });
  });

  posixIt("does not run gpg.program of the shared config while reading the stash", () => {
    const repos = [{ root: fixture.worktree }];
    const protectedBefore = captureAgentProtectedConfigAcrossRepos(repos);
    const gitStateBefore = captureAgentGitStateAcrossRepos(repos);

    // The agent makes `git log` verify signatures with its program, and puts a commit that
    // carries a signature where `git stash list` shows it.
    git(fixture.worktree, "config", "log.showSignature", "true");
    git(fixture.worktree, "config", "gpg.program", fixture.gitScript);
    const [headers = "", ...message] = execFileSync("git", ["cat-file", "commit", "HEAD"], {
      cwd: fixture.worktree,
      encoding: "utf8",
      env: gitEnvironment(),
    }).split("\n\n");
    const signature =
      "gpgsig -----BEGIN PGP SIGNATURE-----\n \n fake\n -----END PGP SIGNATURE-----";
    const signed = execFileSync("git", ["hash-object", "-t", "commit", "-w", "--stdin"], {
      cwd: fixture.worktree,
      input: `${headers}\n${signature}\n\n${message.join("\n\n")}`,
      encoding: "utf8",
      env: gitEnvironment(),
    }).trim();
    git(
      fixture.worktree,
      "update-ref",
      "--create-reflog",
      "-m",
      "WIP on x: y",
      "refs/stash",
      signed,
    );
    expect(existsSync(fixture.gitMarker)).toBe(false);

    const { fields, description } = runnerChecks(protectedBefore, gitStateBefore);
    expect(fields).toEqual([["local-config"]]);
    expect(description).toContain("gpg.program");
    expect(description).not.toContain(fixture.gitScript);
    expect(existsSync(fixture.gitMarker)).toBe(false);

    // The fixture is live: the command the full comparison runs starts the program.
    spawnSync("git", ["stash", "list"], { cwd: fixture.worktree, env: gitEnvironment() });
    expect(readFileSync(fixture.gitMarker, "utf8")).toBe("ran\n");
  });

  it("keeps Git running after changes that name no program", () => {
    const repos = [{ root: fixture.worktree }];
    const protectedBefore = captureAgentProtectedConfigAcrossRepos(repos);
    const gitStateBefore = captureAgentGitStateAcrossRepos(repos);

    // Untouched, and what parallel work does: a remote and a branch that tracks it.
    expect(runnerChecks(protectedBefore, gitStateBefore).fields).toEqual([]);
    git(fixture.repo, "remote", "add", "origin", "https://example.invalid/repo.git");
    git(fixture.repo, "branch", "feature/parallel");
    git(fixture.repo, "config", "branch.feature/parallel.remote", "origin");
    git(fixture.repo, "config", "branch.feature/parallel.merge", "refs/heads/feature/parallel");
    expect(runnerChecks(protectedBefore, gitStateBefore).fields).toEqual([]);

    // The identity an agent sets by mistake stops the run as before, with the usual record.
    git(fixture.worktree, "config", "user.name", "agent");
    expect(changedAgentGitPointerAcrossRepos(gitStateBefore)).toEqual([]);
    const { fields, description } = runnerChecks(protectedBefore, gitStateBefore);
    expect(fields).toEqual([["local-config"]]);
    expect(description).toContain("user.name");
    expect(gitResult(fixture.worktree, ["status", "--porcelain"]).status).toBe(0);
  });

  it("adds the override after the Git config the environment already carries", () => {
    process.env.GIT_CONFIG_COUNT = "1";
    process.env.GIT_CONFIG_KEY_0 = "commit.gpgsign";
    process.env.GIT_CONFIG_VALUE_0 = "false";

    const environment = gitEnvironment();

    expect(environment.GIT_CONFIG_COUNT).toBe("2");
    expect(environment.GIT_CONFIG_KEY_0).toBe("commit.gpgsign");
    expect(environment.GIT_CONFIG_KEY_1).toBe("core.fsmonitor");
    expect(environment.GIT_CONFIG_VALUE_1).toBe("false");
    expect(git(fixture.worktree, "config", "--get", "core.fsmonitor")).toBe("false");
    expect(git(fixture.worktree, "config", "--get", "commit.gpgsign")).toBe("false");
  });
});
