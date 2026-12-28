import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearSharedGitConfigChanges } from "../../../src/exec/agent-git-state.js";
import { gitEnvironment } from "../../../src/exec/worktree.js";
import { readSpecdojoFields } from "../../../src/register/item.js";
import { clearRefusedGitRoots } from "../../../src/shared/git-pointer.js";
import {
  CONFIG,
  execWorktreePath,
  FAKE_PIPELINE_AGENT_SCRIPT,
  git,
  REAL_REPO_ROOT,
  REGISTER_REL,
  runConfig,
  runExec,
  useRegisterPipelineE2eHooks,
  withRepo,
} from "./register-pipeline-e2e-fixture.js";

// PJR-VFCR: the register counterpart of agent-config-block-record.integration.test.ts. The runner
// records the stop with `register wait` in a process of its own; with `sync` enabled that process
// runs Git on the register branch. The agent writes the global config of the fixture, a file named
// by `GIT_CONFIG_GLOBAL`, so the global config of the user is neither read nor written.

useRegisterPipelineE2eHooks();

const TICKET = `${REGISTER_REL}/pjr-ab12-pipeline-test.md`;

describe.skipIf(process.platform === "win32")(
  "register records of a run stopped by the Git config",
  () => {
    beforeEach(() => {
      clearRefusedGitRoots();
      clearSharedGitConfigChanges();
    });

    afterEach(() => {
      clearRefusedGitRoots();
      clearSharedGitConfigChanges();
      vi.unstubAllEnvs();
    });

    it.each([
      ["--worktree", true],
      ["--worktree", false],
      ["--in-place", true],
    ] as const)(
      "runs no planted filter with %s (sync: %s) and says what was not recorded",
      { timeout: 120_000 },
      async (mode, sync) => {
        await withRepo(async ({ root, worktreeBase }) => {
          const globalConfig = join(worktreeBase, "gitconfig");
          const marker = join(worktreeBase, "filter-ran");
          const filter = join(worktreeBase, "filter.sh");
          const attributes = join(worktreeBase, "global-attributes");
          writeFileSync(globalConfig, "", "utf8");
          vi.stubEnv("GIT_CONFIG_GLOBAL", globalConfig);
          writeFileSync(filter, `#!/bin/sh\necho ran >> "${marker}"\ncat\n`, "utf8");
          chmodSync(filter, 0o755);
          writeFileSync(attributes, "* filter=planted\n", "utf8");
          const planted = `[core]\n\tattributesFile = ${attributes}\n[filter "planted"]\n\tclean = ${filter}\n`;
          writeFileSync(
            join(root, "fake-agent.mjs"),
            FAKE_PIPELINE_AGENT_SCRIPT.replace(
              'if (role === "executor") {',
              `if (role === "executor") {\n  writeFileSync(${JSON.stringify(globalConfig)}, ${JSON.stringify(planted)});`,
            ),
            "utf8",
          );
          // The register commands check that the document ID matches the file name.
          writeFileSync(
            join(root, TICKET),
            readFileSync(join(root, TICKET), "utf8").replace(
              "id: test:pjr-ab12-topic",
              "id: test:pjr-ab12-pipeline-test",
            ),
            "utf8",
          );
          const project = {
            ...CONFIG.projects.test,
            ...(sync ? { sync: { enabled: true } } : {}),
            run: { ...CONFIG.projects.test.run, worktree_base: worktreeBase },
          };
          writeFileSync(
            join(root, ".specdojo", "specdojo.config.json"),
            JSON.stringify({ ...CONFIG, projects: { test: project } }),
            "utf8",
          );
          await runConfig(["init"]);
          const ignored = git(root, "ls-files", "-ci", "--exclude-standard")
            .split("\n")
            .filter(Boolean);
          if (ignored.length) git(root, "rm", "-r", "--cached", "--quiet", ...ignored);
          git(root, "add", "-A");
          git(root, "commit", "-m", "test: prepare the fixture");
          if (sync) {
            const remote = join(worktreeBase, "remote.git");
            const branches = ["project/test/sync/register", "project/test/sync/exec-events"];
            git(root, "init", "--bare", remote);
            git(root, "remote", "add", "origin", remote);
            for (const branch of branches) git(root, "branch", branch);
            git(root, "push", "origin", ...branches);
          }
          const stderr: string[] = [];
          vi.spyOn(process.stdout, "write").mockReturnValue(true);
          vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
            stderr.push(String(chunk));
            return true;
          });

          await runExec([
            ...["run", "--project", "test", "--register", "PJR-AB12", mode],
            ...["--executor-by", "exec-1", "--reporter-by", "report-1"],
            ...["--worktree-base", worktreeBase],
          ]);

          const output = stderr.join("");
          expect(process.exitCode).toBe(1);
          expect(existsSync(marker), output).toBe(false);
          writeFileSync(globalConfig, "", "utf8");
          clearRefusedGitRoots();
          clearSharedGitConfigChanges();
          const status = (content: string) => readSpecdojoFields(content).item_status;
          const command = output.split("\n").find((line) => line.startsWith("  specdojo register"));
          if (!sync) {
            // The transition needs no Git: it is in the file, and only its commit is left.
            expect(command).toBeUndefined();
            expect(status(readFileSync(join(root, TICKET), "utf8"))).toBe("waiting");
            expect(git(root, "status", "--porcelain", "--", TICKET)).not.toBe("");
            expect(output).toContain("commit していない");
            return;
          }
          const branch = "origin/project/test/sync/register";
          expect(status(git(root, "show", `${branch}:${TICKET}`))).toBe("in-progress");
          expect(output).toContain("  specdojo exec run --register PJR-AB12 --worktree --resume");
          if (mode === "--worktree") expect(execWorktreePath(root)).toBeTruthy();
          // The printed command records the transition once the config is restored.
          const tsx = join(REAL_REPO_ROOT, "node_modules", ".bin", "tsx");
          const cli = join(REAL_REPO_ROOT, "src", "specdojo.ts");
          const recorded = spawnSync(
            "/bin/sh",
            ["-c", `specdojo() { "${process.execPath}" "${tsx}" "${cli}" "$@"; }\n${command}`],
            { cwd: root, encoding: "utf8", env: gitEnvironment() },
          );
          expect(recorded.status, recorded.stderr).toBe(0);
          expect(status(git(root, "show", `${branch}:${TICKET}`))).toBe("waiting");
        });
      },
    );
  },
);
