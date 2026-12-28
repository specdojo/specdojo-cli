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
// worktree's `.env`, and `core.fsmonitor` in the config every worktree shares. Each case plants a
// script that writes a marker file, runs what the runner runs, and expects no marker. The last step
// of each case runs the same command without the guard, to show that the planted script is live.

type Fixture = {
  base: string;
  repo: string;
  worktree: string;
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
  return { base, repo, worktree, gitMarker, gitScript, nodeMarker, nodeScript };
}

const posixIt = process.platform === "win32" ? it.skip : it;

describe("agent-written .env and shared Git config", () => {
  let fixture: Fixture;
  let savedEnvironment: NodeJS.ProcessEnv;

  beforeEach(() => {
    clearRefusedGitRoots();
    fixture = createFixture();
    savedEnvironment = { ...process.env };
  });

  afterEach(() => {
    for (const name of Object.keys(process.env)) {
      if (!(name in savedEnvironment)) delete process.env[name];
    }
    Object.assign(process.env, savedEnvironment);
    clearRefusedGitRoots();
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

      // Evidence reads status and diffs in the worktree, where Git is now refused. The recording
      // in the main working tree runs Git with `core.fsmonitor` switched off.
      expect(gitResult(fixture.worktree, ["status", "--porcelain"]).status).toBe(128);
      expect(gitResult(fixture.repo, ["status", "--porcelain"]).status).toBe(0);
      expect((await gitResultAsync(fixture.worktree, ["diff", "HEAD", "--stat"])).status).toBe(128);
      expect(gitProbe(fixture.repo, ["status", "--porcelain"]).status).toBe(0);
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
