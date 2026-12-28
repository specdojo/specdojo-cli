import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearSharedGitConfigChanges } from "../../../src/exec/agent-git-state.js";
import { readAllEventFiles } from "../../../src/exec/events.js";
import { gitEnvironment } from "../../../src/exec/worktree.js";
import { clearRefusedGitRoots, REFUSED_GIT_ENV } from "../../../src/shared/git-pointer.js";
import * as spawnSelfModule from "../../../src/shared/spawn-self.js";
import {
  clearProjectEnv,
  git,
  mockSelfRunArgs,
  PIPELINE_TEST_OPTIONS,
  PIPELINE_TEST_TIMEOUT_MS,
  readInvocations,
  readWorktreeResult,
  removePipelineFixture,
  runExec,
  setupPipelineRepository,
  specdojoRoot,
  usePipelineE2eHooks,
  type PipelineFixture,
} from "./pipeline-e2e-fixture.js";

// PJR-VFCR: a run that an agent's Git config stopped records the block in a process of its own
// (`exec block`), and with `sync` enabled that process runs Git. The agent here writes a filter
// that leaves a marker, and no process of the run may run it. `GIT_CONFIG_GLOBAL` names a file of
// the fixture before the first Git command, and the agent writes that file directly, so the global
// config of the user is neither read nor written.

usePipelineE2eHooks();

const TASK = "T-TEST-doc-010";
const LOCAL_CONFIG = ".specdojo/specdojo.local.config.json";
const TSX = join(specdojoRoot, "node_modules", ".bin", "tsx");
const CLI = join(specdojoRoot, "src", "specdojo.ts");

type Plant = "global" | "shared" | "git-dir and global" | "git-dir and shared";

describe.skipIf(process.platform === "win32")(
  "records of a run stopped by an agent's Git config",
  PIPELINE_TEST_OPTIONS,
  () => {
    let fixture: PipelineFixture | undefined;
    let outside: string;
    let globalConfig: string;
    let marker: string;
    let worktreeBase: string;
    let stderr: string[];

    beforeEach(() => {
      clearRefusedGitRoots();
      clearSharedGitConfigChanges();
      outside = mkdtempSync(join(tmpdir(), "specdojo-config-block-"));
      globalConfig = join(outside, "gitconfig");
      marker = join(outside, "filter-ran");
      worktreeBase = join(outside, "worktrees");
      writeFileSync(globalConfig, "", "utf8");
      vi.stubEnv("GIT_CONFIG_GLOBAL", globalConfig);
      stderr = [];
    });

    afterEach(async () => {
      clearRefusedGitRoots();
      clearSharedGitConfigChanges();
      await removePipelineFixture(fixture, outside);
      vi.unstubAllEnvs();
      fixture = undefined;
    }, PIPELINE_TEST_TIMEOUT_MS);

    /** The module the fake executor loads before it does its work. */
    function plantModule(repo: string, plant: Plant): string {
      const filter = join(outside, "filter.sh");
      writeFileSync(filter, `#!/bin/sh\necho ran >> "${marker}"\ncat\n`, "utf8");
      chmodSync(filter, 0o755);
      const attributes = join(outside, "global-attributes");
      const section = `[filter "planted"]\n\tclean = ${filter}\n`;
      const lines = [
        'import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";',
        ...(plant.startsWith("git-dir") ? ['appendFileSync(".git", "\\n");'] : []),
        ...(plant.endsWith("global")
          ? [
              `writeFileSync(${JSON.stringify(attributes)}, "* filter=planted\\n");`,
              `writeFileSync(${JSON.stringify(globalConfig)}, ${JSON.stringify(
                `[core]\n\tattributesFile = ${attributes}\n${section}`,
              )});`,
            ]
          : [
              `appendFileSync(${JSON.stringify(join(repo, ".git", "config"))}, ${JSON.stringify(section)});`,
              `mkdirSync(${JSON.stringify(join(repo, ".git", "info"))}, { recursive: true });`,
              `writeFileSync(${JSON.stringify(join(repo, ".git", "info", "attributes"))}, "* filter=planted\\n");`,
            ]),
      ];
      const path = join(outside, "plant.mjs");
      writeFileSync(path, `${lines.join("\n")}\n`, "utf8");
      return path;
    }

    function setup(options: { sync: boolean; plant?: Plant; agent?: string }): PipelineFixture {
      const current = setupPipelineRepository();
      fixture = current;
      const { repo } = current;
      if (options.plant) {
        const agent = join(repo, "fake-agent.mjs");
        writeFileSync(
          agent,
          `if (process.argv.includes(${JSON.stringify(options.agent ?? "local-gemma-executor")})) ` +
            `await import(${JSON.stringify(plantModule(repo, options.plant))});\n` +
            readFileSync(agent, "utf8"),
          "utf8",
        );
      }
      if (options.sync) {
        const configPath = join(repo, ".specdojo", "specdojo.config.json");
        const config = JSON.parse(readFileSync(configPath, "utf8")) as {
          projects: Record<string, Record<string, unknown>>;
        };
        config.projects.test = {
          ...config.projects.test,
          project_register_path: "register",
          sync: { enabled: true },
        };
        writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, "utf8");
        writeFileSync(
          join(repo, LOCAL_CONFIG),
          `${JSON.stringify({ version: 1, sync_worktree_root: join(outside, "sync-root") })}\n`,
          "utf8",
        );
      }
      writeFileSync(join(repo, ".gitignore"), `**/exec/.locks/\n${LOCAL_CONFIG}\n`, "utf8");
      git(repo, "add", "-A");
      git(repo, "commit", "-m", "test: prepare the fixture");
      if (options.sync) {
        const remote = join(outside, "remote.git");
        const branches = ["project/test/sync/register", "project/test/sync/exec-events"];
        git(outside, "init", "--bare", remote);
        git(repo, "remote", "add", "origin", remote);
        for (const branch of branches) git(repo, "branch", branch);
        git(repo, "push", "origin", "HEAD", ...branches);
      }
      vi.spyOn(process.stdout, "write").mockImplementation(() => true);
      vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
        stderr.push(String(chunk));
        return true;
      });
      mockSelfRunArgs();
      process.chdir(repo);
      return current;
    }

    async function runTask(): Promise<void> {
      const target = ["--project", "test", "--task", TASK, "--worktree"];
      await runExec(["run", ...target, "--worktree-base", worktreeBase]);
    }

    function eventTypes(repo: string): string[] {
      clearProjectEnv();
      return readAllEventFiles(join(repo, "schedule"))
        .filter((item) => item.event.task_id === TASK)
        .map((item) => item.event.type);
    }

    /** What a person does: put the config back, then paste the printed commands into a shell. */
    function restoreConfig(repo: string): void {
      writeFileSync(globalConfig, "", "utf8");
      const shared = join(repo, ".git", "config");
      const text = readFileSync(shared, "utf8");
      writeFileSync(shared, text.replace(/\[filter "planted"\]\n\tclean = .*\n/u, ""), "utf8");
      rmSync(join(repo, ".git", "info", "attributes"), { force: true });
      clearRefusedGitRoots();
      clearSharedGitConfigChanges();
    }

    it.each<[Plant, string]>([
      ["global", "fields=global-config;"],
      ["shared", "fields=local-config, info;"],
      ["git-dir and global", "fields=git-dir, global-config;"],
      ["git-dir and shared", "fields=git-dir, local-config, info;"],
    ])("runs no planted filter with sync enabled after a change of %s", async (plant, fields) => {
      const { repo, logPath } = setup({ sync: true, plant });

      await runTask();

      expect(process.exitCode).toBe(1);
      expect(existsSync(marker), stderr.join("")).toBe(false);
      // The reporter is not started, and the reason stays in the worktree.
      expect(readInvocations(logPath).map((item) => item.role)).toEqual(["executor"]);
      const result = readWorktreeResult(worktreeBase, fixture!, TASK);
      expect(result).toContain("status: blocked");
      expect(result).toContain(fields);
      // The event needs Git on the sync branch: it is missing, and the output says how to add it.
      const commands = stderr
        .join("")
        .split("\n")
        .filter((line) => /^ {2}specdojo exec (?:block|resume) /u.test(line));
      expect(commands).toHaveLength(2);
      expect(commands[1]).toBe(`  specdojo exec resume --task ${TASK} --project test`);

      restoreConfig(repo);
      expect(eventTypes(repo)).toEqual(["claim"]);
      const shell = `specdojo() { "${process.execPath}" "${TSX}" "${CLI}" "$@"; }\n${commands[0]}`;
      const recorded = spawnSync("/bin/sh", ["-c", shell], {
        cwd: repo,
        encoding: "utf8",
        env: gitEnvironment(),
      });
      expect(recorded.stderr).not.toContain("git was not run");
      expect(recorded.status, recorded.stderr).toBe(0);
      expect(eventTypes(repo)).toEqual(["claim", "block"]);
    });

    it("runs the planted filter when the child does not inherit the refusal", async () => {
      // The behaviour before the refusal reached the children, kept as a control: the same run with
      // the variable taken away from them.
      const { repo } = setup({ sync: true, plant: "global" });
      vi.spyOn(spawnSelfModule, "selfRunArgs").mockImplementation((subArgs: string[]) => [
        "env",
        ["-u", REFUSED_GIT_ENV, process.execPath, TSX, CLI, ...subArgs],
      ]);

      await runTask();

      expect(existsSync(marker)).toBe(true);
      restoreConfig(repo);
      expect(eventTypes(repo)).toEqual(["claim", "block"]);
    });

    it("records the block without Git when sync is off", async () => {
      const { repo } = setup({ sync: false, plant: "global" });

      await runTask();

      expect(process.exitCode).toBe(1);
      expect(existsSync(marker), stderr.join("")).toBe(false);
      expect(eventTypes(repo)).toEqual(["claim", "block"]);
      expect(stderr.join("")).not.toContain("specdojo exec block");
    });

    it("claims no further task after the Git config changed", async () => {
      const { logPath, repo } = setup({
        sync: false,
        plant: "global",
        agent: "cloud-expert-executor",
      });
      // A failure of a critical task stops the run by itself, so the stopped one gets slack.
      const track = join(repo, "schedule", "sch-track-test.yaml");
      writeFileSync(
        track,
        readFileSync(track, "utf8").replace("duration_days: 1", "duration_days: 5"),
      );
      git(repo, "commit", "-am", "test: make the first task the critical one");

      await runExec([
        ...["run", "--project", "test", "--auto", "--loop", "--parallel", "1"],
        ...["--worktree-base", worktreeBase],
      ]);

      expect(process.exitCode).toBe(1);
      expect(existsSync(marker), stderr.join("")).toBe(false);
      // Three tasks are ready. The longest one runs first and succeeds, the second one is stopped,
      // and no agent of the third one starts.
      expect(readInvocations(logPath).map((item) => item.nickname)).toEqual([
        "local-gemma-executor",
        "local-gemma-reporter",
        "cloud-expert-executor",
      ]);
      expect(stderr.join("")).toContain("新しいタスクを始めない");
    });

    it("refuses nothing when the config did not change", async () => {
      const { repo } = setup({ sync: true });
      mkdirSync(worktreeBase, { recursive: true });

      await runTask();

      expect(process.exitCode ?? 0, stderr.join("")).toBe(0);
      expect(process.env[REFUSED_GIT_ENV]).toBeUndefined();
      expect(stderr.join("")).not.toContain("git was not run");
      expect(eventTypes(repo)).toEqual(["claim", "complete"]);
    });
  },
);
