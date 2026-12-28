import * as childProcess from "node:child_process";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  runGuardedPush,
  runPushRange,
  runWaitChecks,
  type PushRangeOptions,
} from "../../../src/git/guarded-push.js";
import { executeAgent } from "../../../src/exec/run/agent.js";
import { spawnAgent } from "../../../src/exec/trial-core.js";
import { registerLifecyclePoolPath } from "../../../src/register/lifecycle-lock.js";
import { AGENT_ROLE_ENV } from "../../../src/shared/agent-role.js";
import { acquirePoolSlot, releaseLock } from "../../../src/shared/cross-process-lock.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";
import * as githubChecks from "../../../src/git/github-checks.js";

vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof childProcess>()),
}));
vi.mock("../../../src/git/github-checks.js", async (original) => ({
  ...(await original<typeof githubChecks>()),
}));

const entry = resolve("src/specdojo.ts");
const loader = import.meta.resolve("tsx");

beforeEach(() => {
  vi.stubEnv(AGENT_ROLE_ENV, undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
});

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, {
    cwd,
    env: gitEnvironment(),
    encoding: "utf8",
    stdio: "pipe",
  }).trim();
}

async function fixture(test: (root: string, remote: string) => Promise<void>): Promise<void> {
  const temp = mkdtempSync(join(tmpdir(), "specdojo-guarded-push-"));
  const root = join(temp, "local");
  const remote = join(temp, "remote.git");
  mkdirSync(root);
  try {
    git(root, "init", "--initial-branch=project/p/develop");
    git(root, "init", "--bare", remote);
    git(root, "remote", "add", "origin", remote);
    mkdirSync(join(root, ".specdojo"));
    writeFileSync(
      join(root, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        projects: { p: { execution_path: "execution" } },
      }),
    );
    commit(root, "initial");
    await test(root, remote);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

function commit(root: string, content: string): string {
  writeFileSync(join(root, "file.txt"), content);
  git(root, "add", "file.txt");
  git(root, "commit", "-m", content);
  return git(root, "rev-parse", "HEAD");
}

describe("guarded-push with a local bare remote", () => {
  it("releases the lifecycle lock before waiting and preserves the exact pushed SHA when checks fail", async () => {
    await fixture(async (root, remote) => {
      const tip = git(root, "rev-parse", "HEAD");
      const wait = vi
        .spyOn(githubChecks, "waitForGithubChecks")
        .mockImplementation(async (target) => {
          expect(target.commit).toBe(tip);
          expect(git(remote, "rev-parse", "refs/heads/project/p/develop")).toBe(tip);
          const slot = await acquirePoolSlot(
            registerLifecyclePoolPath(join(root, "execution")),
            1,
            { actor: "test", label: "check wait has no push lock" },
          );
          releaseLock(slot);
          commit(root, "local branch advances during wait");
          expect(target.commit).toBe(tip);
          return githubChecks.CHECKS_FAILED;
        });
      try {
        expect(
          await runGuardedPush({ project: "p", cwd: root, expect: tip, waitChecks: true }),
        ).toBe(githubChecks.CHECKS_FAILED);
        expect(wait).toHaveBeenCalledOnce();
        expect(git(remote, "rev-parse", "refs/heads/project/p/develop")).toBe(tip);
      } finally {
        wait.mockRestore();
      }
    });
  });

  it("resumes checks against the push URL without pushing, fetching or changing refs", async () => {
    await fixture(async (root) => {
      const tip = git(root, "rev-parse", "HEAD");
      git(
        root,
        "remote",
        "set-url",
        "--push",
        "origin",
        "https://github.com/push-owner/push-repo.git",
      );
      const refs = git(root, "for-each-ref");
      const wait = vi.spyOn(githubChecks, "waitForGithubChecks").mockResolvedValue(2);
      try {
        expect(await runWaitChecks({ project: "p", cwd: root, commit: tip })).toBe(2);
        expect(wait).toHaveBeenCalledWith(
          { root, endpoint: "https://github.com/push-owner/push-repo.git", commit: tip },
          expect.objectContaining({ commit: tip }),
        );
        expect(git(root, "for-each-ref")).toBe(refs);
        expect(existsSync(join(root, ".git/FETCH_HEAD"))).toBe(false);
      } finally {
        wait.mockRestore();
      }
    });
  });

  it("does not start check monitoring when the push fails", async () => {
    await fixture(async (root, remote) => {
      // A pre-receive hook rejects the push at the remote, after range validation.
      writeFileSync(join(remote, "hooks/pre-receive"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
      const wait = vi.spyOn(githubChecks, "waitForGithubChecks");
      try {
        expect(await runGuardedPush({ project: "p", cwd: root, waitChecks: true })).toBe(1);
        expect(wait).not.toHaveBeenCalled();
      } finally {
        wait.mockRestore();
      }
    });
  });
  it("pushes matching expected tips for new and existing branches", async () => {
    await fixture(async (root, remote) => {
      const options = { project: "p", cwd: root, branch: "project/p/develop" };
      const initial = git(root, "rev-parse", "HEAD");
      expect(await runGuardedPush({ ...options, expect: initial })).toBe(0);
      expect(git(remote, "rev-parse", "refs/heads/project/p/develop")).toBe(initial);
      const tip = commit(root, "approved");
      git(root, "switch", "-c", "feature/p/unapproved");
      commit(root, "unapproved on another branch");
      expect(await runGuardedPush({ ...options, expect: tip })).toBe(0);
      expect(git(remote, "rev-parse", "refs/heads/project/p/develop")).toBe(tip);
    });
  });

  it("prints a reusable dry-run tip and refuses extra commits after approval", async () => {
    await fixture(async (root, remote) => {
      const options = { project: "p", cwd: root };
      await runGuardedPush(options);
      const approved = commit(root, "approved");
      const output = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
      try {
        expect(await runGuardedPush({ ...options, dryRun: true })).toBe(0);
        const shown = output.mock.calls.map(([line]) => String(line)).join("");
        const expected = /^Tip: ([a-f0-9]+)$/mu.exec(shown)?.[1];
        expect(expected).toBe(approved);
        const refs = git(remote, "for-each-ref");
        commit(root, "unapproved 1");
        const actual = commit(root, "unapproved 2");
        for (const dryRun of [false, true]) {
          await expect(runGuardedPush({ ...options, expect: expected, dryRun })).rejects.toThrow(
            `Expected: ${approved}\nActual: ${actual}\nCommits between (symmetric difference): 2`,
          );
          expect(git(remote, "for-each-ref")).toBe(refs);
        }
      } finally {
        output.mockRestore();
      }
    });
  });

  it("counts both sides of divergent tips and refuses unavailable expected commits", async () => {
    await fixture(async (root, remote) => {
      const initial = git(root, "rev-parse", "HEAD");
      git(root, "switch", "-c", "feature/p/approved");
      const approved = commit(root, "approved side");
      git(root, "switch", "project/p/develop");
      const actual = commit(root, "actual side");
      const options = { project: "p", cwd: root, expect: approved };
      await expect(runGuardedPush(options)).rejects.toThrow(
        `Expected: ${approved}\nActual: ${actual}\nCommits between (symmetric difference): 2`,
      );
      await expect(runGuardedPush({ ...options, expect: initial })).rejects.toThrow(
        "Commits between (symmetric difference): 1",
      );
      for (const expected of ["0".repeat(40), git(root, "rev-parse", "HEAD^{tree}")]) {
        await expect(runGuardedPush({ ...options, expect: expected })).rejects.toThrow(
          `Expected: ${expected}\nActual: ${actual}\nCommits between (symmetric difference): unavailable`,
        );
      }
      expect(git(remote, "for-each-ref")).toBe("");
    });
  });

  it("creates develop and feature refs, ignores configured mirror/refspec/tag pushes, and shows the range", async () => {
    await fixture(async (root, remote) => {
      const output = vi.spyOn(process.stdout, "write");
      try {
        const base = git(root, "rev-parse", "HEAD");
        expect(await runGuardedPush({ project: "p", cwd: root })).toBe(0);
        expect(git(remote, "rev-parse", "refs/heads/project/p/develop")).toBe(base);
        git(root, "switch", "-c", "feature/p/topic");
        const tip = commit(root, "feature");
        git(root, "tag", "-a", "v1", "-m", "tag");
        git(root, "config", "remote.origin.mirror", "true");
        git(root, "config", "remote.origin.push", "+HEAD:refs/heads/main");
        git(root, "config", "push.followTags", "true");
        expect(await runGuardedPush({ project: "p", cwd: root })).toBe(0);
        expect(git(remote, "rev-parse", "refs/heads/feature/p/topic")).toBe(tip);
        expect(git(remote, "for-each-ref", "--format=%(refname)")).toBe(
          "refs/heads/feature/p/topic\nrefs/heads/project/p/develop",
        );
        const next = commit(root, "next");
        expect(await runGuardedPush({ project: "p", cwd: root })).toBe(0);
        expect(output.mock.calls.map(([line]) => String(line)).join("")).toContain(
          `Branch: feature/p/topic\nRemote: origin\nRange: ${tip}..${next}\nCommits: 1`,
        );
      } finally {
        output.mockRestore();
      }
    });
  });

  it("counts only commits missing from every remote branch when showing a new branch", async () => {
    await fixture(async (root, remote) => {
      const output = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
      try {
        const options = { project: "p", cwd: root, dryRun: true };
        expect(await runGuardedPush(options)).toBe(0);
        const initial = git(root, "rev-parse", "HEAD");
        expect(output.mock.calls.map(([line]) => String(line)).join("")).toContain(
          `Range: (new branch) ${initial}; origin has no branches, so the full history is counted\nCommits: 1\n`,
        );
        commit(root, "published");
        expect(await runGuardedPush({ project: "p", cwd: root })).toBe(0);
        // A remote-only commit on another branch is not local; the dry-run must fetch it.
        const other = join(root, "..", "other");
        git(root, "clone", "--quiet", remote, other);
        git(other, "switch", "-c", "project/p/other");
        commit(other, "remote only");
        git(other, "push", "--quiet", "origin", "project/p/other");
        git(root, "switch", "-c", "feature/p/topic");
        commit(root, "topic 1");
        const tip = commit(root, "topic 2");
        output.mockClear();
        expect(await runGuardedPush({ ...options, branch: "feature/p/topic" })).toBe(0);
        expect(output.mock.calls.map(([line]) => String(line)).join("")).toContain(
          `Range: (new branch) ${tip}, excluding commits on 2 origin branches (project/p/develop, project/p/other)\nCommits: 2\n`,
        );
        expect(git(remote, "for-each-ref", "--format=%(refname)")).toBe(
          "refs/heads/project/p/develop\nrefs/heads/project/p/other",
        );
      } finally {
        output.mockRestore();
      }
    });
  });

  it("dry-run checks the live push endpoint and leaves its refs and local tracking refs unchanged", async () => {
    await fixture(async (root, remote) => {
      const options = { project: "p", cwd: root };
      expect(await runGuardedPush({ ...options, dryRun: true })).toBe(0);
      expect(git(remote, "for-each-ref")).toBe("");
      expect(await runGuardedPush(options)).toBe(0);
      const base = git(root, "rev-parse", "HEAD");
      commit(root, "outgoing");
      // A stale/misleading remote-tracking ref must never serve as the fast-forward base.
      git(root, "update-ref", "refs/remotes/origin/project/p/develop", "HEAD");
      const refs = git(root, "for-each-ref");
      const fetchHead = join(root, ".git/FETCH_HEAD");
      const before = existsSync(fetchHead) ? readFileSync(fetchHead, "utf8") : undefined;
      expect(await runGuardedPush({ ...options, dryRun: true })).toBe(0);
      expect(git(remote, "rev-parse", "refs/heads/project/p/develop")).toBe(base);
      expect(git(root, "for-each-ref")).toBe(refs);
      expect(existsSync(fetchHead) ? readFileSync(fetchHead, "utf8") : undefined).toBe(before);
    });
  });

  it.each([false, true])(
    "pins the displayed commit when a branch moves (expect: %s)",
    async (checkExpected) => {
      await fixture(async (root, remote) => {
        const displayed = git(root, "rev-parse", "HEAD");
        let changed = false;
        const output = vi.spyOn(process.stdout, "write").mockImplementation((line) => {
          if (!changed && String(line).startsWith("Branch:")) {
            changed = true;
            commit(root, "changed after inspection");
          }
          return true;
        });
        try {
          expect(
            await runGuardedPush({
              project: "p",
              cwd: root,
              expect: checkExpected ? displayed : undefined,
            }),
          ).toBe(0);
          expect(changed).toBe(true);
          expect(git(root, "rev-parse", "HEAD")).not.toBe(displayed);
          expect(git(remote, "rev-parse", "refs/heads/project/p/develop")).toBe(displayed);
        } finally {
          output.mockRestore();
        }
      });
    },
  );

  it("rejects a remote tip not in local history, even when tracking refs claim otherwise", async () => {
    await fixture(async (root, remote) => {
      const options = { project: "p", cwd: root };
      await runGuardedPush(options);
      const base = git(root, "rev-parse", "HEAD");
      const tip = commit(root, "remote ahead");
      await runGuardedPush(options);
      git(root, "reset", "--hard", base);
      commit(root, "divergent");
      git(root, "update-ref", "refs/remotes/origin/project/p/develop", "HEAD");
      await expect(runGuardedPush(options)).rejects.toThrow("non-fast-forward");
      await expect(runGuardedPush({ ...options, dryRun: true })).rejects.toThrow(
        "non-fast-forward",
      );
      expect(git(remote, "rev-parse", "refs/heads/project/p/develop")).toBe(tip);
    });
  });

  it("checks the push URL rather than the fetch URL and refuses multiple push URLs", async () => {
    await fixture(async (root, remote) => {
      const second = join(root, "second.git");
      git(root, "init", "--bare", second);
      git(root, "remote", "set-url", "--push", "origin", second);
      await runGuardedPush({ project: "p", cwd: root });
      expect(git(remote, "for-each-ref")).toBe("");
      expect(git(second, "rev-parse", "refs/heads/project/p/develop")).toBe(
        git(root, "rev-parse", "HEAD"),
      );
      git(root, "remote", "set-url", "--add", "--push", "origin", remote);
      await expect(runGuardedPush({ project: "p", cwd: root })).rejects.toThrow(
        "exactly one push URL",
      );
    });
  });

  it.each([false, true])(
    "checks after the lifecycle lock is acquired (tip changes: %s)",
    async (changeTip) => {
      await fixture(async (root, remote) => {
        const expected = git(root, "rev-parse", "HEAD");
        const holder = await acquirePoolSlot(
          registerLifecyclePoolPath(join(root, "execution")),
          1,
          {
            actor: "runner",
          },
        );
        const env = gitEnvironment();
        delete env[AGENT_ROLE_ENV];
        const child = spawn(
          process.execPath,
          ["--import", loader, entry, "guarded-push", "--project", "p", "--expect", expected],
          {
            cwd: root,
            env,
            stdio: ["ignore", "pipe", "pipe"],
          },
        );
        const exited = new Promise<number | null>((done, reject) => {
          child.once("error", reject);
          child.once("close", done);
        });
        let stderr = "";
        child.stderr.on("data", (chunk: Buffer) => {
          stderr += chunk.toString();
        });
        try {
          await new Promise<void>((done, reject) => {
            child.stderr.on("data", (chunk: Buffer) => {
              if (chunk.toString().includes("Waiting for the exec-lifecycle lock")) done();
            });
            child.once("close", () => reject(new Error("Push exited before waiting for the lock")));
          });
          expect(git(remote, "for-each-ref")).toBe("");
          if (changeTip) commit(root, "integrated while waiting");
        } finally {
          releaseLock(holder);
        }
        expect(await exited).toBe(changeTip ? 1 : 0);
        if (changeTip) {
          expect(stderr).toContain(
            `Expected: ${expected}\nActual: ${git(root, "rev-parse", "HEAD")}\nCommits between (symmetric difference): 1`,
          );
          expect(git(remote, "for-each-ref")).toBe("");
        } else {
          expect(git(remote, "rev-parse", "refs/heads/project/p/develop")).toBe(expected);
        }
      });
    },
  );
});

type TwoRepoFixture = {
  project: string;
  projectRemote: string;
  product: string;
  productRemote: string;
};

/**
 * Project repository whose single `develop` is the integration branch, and a declared product
 * repository `core` beside it (the specdojo-specdojo / specdojo-cli layout of PJR-DK3Q).
 */
async function twoRepoFixture(
  productIntegrationBranch: string | undefined,
  test: (fixture: TwoRepoFixture) => Promise<void>,
  productKeys: Record<string, unknown> = {},
): Promise<void> {
  const temp = mkdtempSync(join(tmpdir(), "specdojo-guarded-push-repos-"));
  const project = join(temp, "project");
  const product = join(temp, "core");
  const projectRemote = join(temp, "project.git");
  const productRemote = join(temp, "core.git");
  try {
    for (const [root, remote] of [
      [project, projectRemote],
      [product, productRemote],
    ] as const) {
      mkdirSync(root);
      git(root, "init", "--initial-branch=develop");
      git(root, "init", "--bare", remote);
      git(root, "remote", "add", "origin", remote);
    }
    mkdirSync(join(project, ".specdojo"));
    writeFileSync(
      join(project, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        projects: {
          p: {
            execution_path: "execution",
            integration_branch: "develop",
            repos: [
              {
                name: "core",
                path: "../core",
                ...(productIntegrationBranch
                  ? { integration_branch: productIntegrationBranch }
                  : {}),
                ...productKeys,
              },
            ],
          },
        },
      }),
    );
    commit(project, "project initial");
    commit(product, "product initial");
    await test({ project, projectRemote, product, productRemote });
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

describe("guarded-push branch scope from the project config", () => {
  it("pushes the configured develop and refuses project/<id>/develop when develop is declared", async () => {
    await twoRepoFixture(undefined, async ({ project, projectRemote }) => {
      expect(await runGuardedPush({ project: "p", cwd: project })).toBe(0);
      expect(git(projectRemote, "rev-parse", "refs/heads/develop")).toBe(
        git(project, "rev-parse", "HEAD"),
      );
      git(project, "branch", "project/p/develop");
      await expect(
        runGuardedPush({ project: "p", cwd: project, branch: "project/p/develop" }),
      ).rejects.toThrow("integrates into develop");
      git(project, "branch", "hotfix/urgent");
      await expect(
        runGuardedPush({ project: "p", cwd: project, branch: "hotfix/urgent" }),
      ).rejects.toThrow("outside guarded-push scope");
      git(project, "branch", "release/0.23.0");
      await expect(
        runGuardedPush({ project: "p", cwd: project, branch: "release/0.23.0" }),
      ).rejects.toThrow("outside guarded-push scope");
      await expect(
        runPushRange({ project: "p", cwd: project, branch: "release/0.23.0" }),
      ).rejects.toThrow("outside guarded-push scope");
      git(project, "branch", "feature/topic");
      await expect(
        runGuardedPush({ project: "p", cwd: project, branch: "feature/topic" }),
      ).rejects.toThrow("outside guarded-push scope");
      expect(git(projectRemote, "for-each-ref", "--format=%(refname)")).toBe("refs/heads/develop");
    });
  });

  it("pushes develop, feature and hotfix branches of a declared product repository only", async () => {
    await twoRepoFixture(undefined, async ({ project, projectRemote, product, productRemote }) => {
      const output = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
      try {
        const develop = git(product, "rev-parse", "HEAD");
        expect(await runGuardedPush({ project: "p", repo: "core", cwd: project })).toBe(0);
        expect(output.mock.calls.map(([line]) => String(line)).join("")).toContain(
          "Repository: core\nBranch: develop\n",
        );
        git(product, "switch", "-c", "feature/p/topic");
        const feature = commit(product, "feature");
        expect(await runGuardedPush({ project: "p", repo: "core", cwd: project })).toBe(0);
        git(product, "switch", "-c", "feature/login", develop);
        const topic = commit(product, "topic");
        expect(await runGuardedPush({ project: "p", repo: "core", cwd: project })).toBe(0);
        git(product, "switch", "-c", "hotfix/urgent", develop);
        const hotfix = commit(product, "hotfix");
        expect(await runGuardedPush({ project: "p", repo: "core", cwd: project })).toBe(0);
        expect(git(productRemote, "for-each-ref", "--format=%(refname) %(objectname)")).toBe(
          [
            `refs/heads/develop ${develop}`,
            `refs/heads/feature/login ${topic}`,
            `refs/heads/feature/p/topic ${feature}`,
            `refs/heads/hotfix/urgent ${hotfix}`,
          ].join("\n"),
        );
        // The project repository and its remote are untouched by a product push.
        expect(git(projectRemote, "for-each-ref")).toBe("");
        await expect(runGuardedPush({ project: "p", repo: "other", cwd: project })).rejects.toThrow(
          "declared in projects.p.repos: other",
        );
      } finally {
        output.mockRestore();
      }
    });
  });

  it("pushes release/<topic> of a declared product repository, fast-forward only (PJR-VKDS)", async () => {
    await twoRepoFixture(undefined, async ({ project, projectRemote, product, productRemote }) => {
      const output = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
      try {
        const options = { project: "p", repo: "core", cwd: project, branch: "release/0.23.0" };
        const develop = git(product, "rev-parse", "HEAD");
        git(product, "switch", "-c", "release/0.23.0");
        const first = commit(product, "release fix");
        expect(await runPushRange(options)).toBe(0);
        expect(output.mock.calls.map(([line]) => String(line)).join("")).toContain(
          `Repository: core\nBranch: release/0.23.0\nRemote: origin\n`,
        );
        expect(git(productRemote, "for-each-ref")).toBe("");
        expect(await runGuardedPush({ ...options, expect: first })).toBe(0);
        const second = commit(product, "version bump");
        expect(await runGuardedPush(options)).toBe(0);
        expect(git(productRemote, "for-each-ref", "--format=%(refname) %(objectname)")).toBe(
          `refs/heads/release/0.23.0 ${second}`,
        );
        // A rewritten release branch is refused like any other branch.
        git(product, "reset", "--hard", develop);
        commit(product, "rewritten");
        await expect(runGuardedPush(options)).rejects.toThrow("non-fast-forward");
        // Names Git does not accept as a branch are refused after the shape check.
        await expect(runGuardedPush({ ...options, branch: "release/a..b" })).rejects.toThrow(
          "git check-ref-format failed",
        );
        await expect(runGuardedPush({ ...options, branch: "release/x.lock" })).rejects.toThrow(
          "git check-ref-format failed",
        );
        // main and the project repository stay out of scope.
        git(product, "branch", "main", develop);
        await expect(runGuardedPush({ ...options, branch: "main" })).rejects.toThrow(
          "outside guarded-push scope",
        );
        expect(git(productRemote, "for-each-ref", "--format=%(refname) %(objectname)")).toBe(
          `refs/heads/release/0.23.0 ${second}`,
        );
        expect(git(projectRemote, "for-each-ref")).toBe("");
      } finally {
        output.mockRestore();
      }
    });
  });

  it("refuses a declared product integration branch outside the standard names", async () => {
    await twoRepoFixture("main", async ({ project, product, productRemote }) => {
      git(product, "branch", "main");
      await expect(
        runGuardedPush({ project: "p", repo: "core", cwd: project, branch: "develop" }),
      ).rejects.toThrow("the repository core declares main");
      expect(git(productRemote, "for-each-ref")).toBe("");
    });
  });
});

describe("guarded-push to a declared preview branch (PJR-J0WP)", () => {
  const preview = { preview_branch: "site/next" };

  function shown(output: { mock: { calls: unknown[][] } }): string {
    return output.mock.calls.map(([line]) => String(line)).join("");
  }

  it("fast-forwards the preview branch to the integration branch tip and shows source and range", async () => {
    await twoRepoFixture(
      undefined,
      async ({ project, projectRemote, product, productRemote }) => {
        const output = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        try {
          const options = { project: "p", repo: "core", cwd: project, branch: "site/next" };
          const first = git(product, "rev-parse", "develop");
          // Work on another branch must not decide what the preview branch receives.
          git(product, "switch", "-c", "feature/login");
          commit(product, "unrelated topic");
          expect(await runGuardedPush({ ...options, dryRun: true })).toBe(0);
          expect(shown(output)).toContain(
            `Repository: core\nSource: develop ${first}\nBranch: site/next\nRemote: origin\nRange: (new branch) ${first}; origin has no branches, so the full history is counted\nCommits: 1\nTip: ${first}\nDry run: nothing pushed\n`,
          );
          expect(git(productRemote, "for-each-ref")).toBe("");
          expect(await runGuardedPush({ ...options, expect: first })).toBe(0);
          expect(git(productRemote, "for-each-ref", "--format=%(refname) %(objectname)")).toBe(
            `refs/heads/site/next ${first}`,
          );

          git(product, "switch", "develop");
          commit(product, "next 1");
          const next = commit(product, "next 2");
          output.mockClear();
          expect(await runGuardedPush({ ...options, from: "develop", dryRun: true })).toBe(0);
          expect(shown(output)).toContain(
            `Source: develop ${next}\nBranch: site/next\nRemote: origin\nRange: ${first}..${next}\nCommits: 2\n`,
          );
          // --expect pins the source tip, as for any other push.
          await expect(runGuardedPush({ ...options, expect: first })).rejects.toThrow(
            `Expected: ${first}\nActual: ${next}`,
          );
          expect(await runGuardedPush({ ...options, expect: next })).toBe(0);
          expect(git(productRemote, "rev-parse", "refs/heads/site/next")).toBe(next);
          // Only the preview ref moved; develop itself was not sent, nor the project repository.
          expect(git(productRemote, "for-each-ref", "--format=%(refname)")).toBe(
            "refs/heads/site/next",
          );
          expect(git(projectRemote, "for-each-ref")).toBe("");
        } finally {
          output.mockRestore();
        }
      },
      preview,
    );
  });

  it("refuses a preview branch that is not an ancestor of the integration branch", async () => {
    await twoRepoFixture(
      undefined,
      async ({ project, product, productRemote }) => {
        const options = { project: "p", repo: "core", cwd: project, branch: "site/next" };
        const base = git(product, "rev-parse", "develop");
        commit(product, "published");
        expect(await runGuardedPush(options)).toBe(0);
        const published = git(productRemote, "rev-parse", "refs/heads/site/next");
        // Rewind: develop moved back behind the published preview.
        git(product, "reset", "--hard", base);
        await expect(runGuardedPush(options)).rejects.toThrow(
          "non-fast-forward push: origin site/next is not an ancestor of develop",
        );
        // Diverge: develop gained a commit beside the published preview.
        commit(product, "divergent");
        for (const dryRun of [false, true]) {
          await expect(runGuardedPush({ ...options, dryRun })).rejects.toThrow("non-fast-forward");
        }
        expect(git(productRemote, "rev-parse", "refs/heads/site/next")).toBe(published);
      },
      preview,
    );
  });

  it("refuses a source other than the integration branch", async () => {
    await twoRepoFixture(
      undefined,
      async ({ project, product, productRemote }) => {
        git(product, "branch", "feature/login");
        git(product, "branch", "hotfix/urgent");
        for (const from of ["feature/login", "hotfix/urgent", "main", "site/next"]) {
          await expect(
            runGuardedPush({ project: "p", repo: "core", cwd: project, branch: "site/next", from }),
          ).rejects.toThrow(
            `sends only the integration branch develop to the preview branch site/next`,
          );
        }
        // --from never applies to an ordinary push.
        await expect(
          runGuardedPush({
            project: "p",
            repo: "core",
            cwd: project,
            branch: "develop",
            from: "develop",
          }),
        ).rejects.toThrow("--from applies only to a push to the declared preview branch");
        expect(git(productRemote, "for-each-ref")).toBe("");
      },
      preview,
    );
  });

  it("refuses an undeclared preview branch and a repository without preview_branch", async () => {
    await twoRepoFixture(
      undefined,
      async ({ project, productRemote }) => {
        await expect(
          runGuardedPush({ project: "p", repo: "core", cwd: project, branch: "site/old" }),
        ).rejects.toThrow("not the preview_branch declared for the repository core");
        expect(git(productRemote, "for-each-ref")).toBe("");
      },
      preview,
    );
    await twoRepoFixture(undefined, async ({ project, productRemote }) => {
      await expect(
        runGuardedPush({ project: "p", repo: "core", cwd: project, branch: "site/next" }),
      ).rejects.toThrow("not the preview_branch declared for the repository core");
      expect(git(productRemote, "for-each-ref")).toBe("");
    });
  });

  it("refuses the preview branch for the project repository", async () => {
    await twoRepoFixture(
      undefined,
      async ({ project, projectRemote }) => {
        await expect(
          runGuardedPush({ project: "p", cwd: project, branch: "site/next" }),
        ).rejects.toThrow("outside guarded-push scope");
        expect(git(projectRemote, "for-each-ref")).toBe("");
      },
      preview,
    );
  });

  it("refuses a config that declares the preview branch as the integration branch or main", async () => {
    for (const declared of ["develop", "main"]) {
      await twoRepoFixture(
        undefined,
        async ({ project, productRemote }) => {
          // Reading the config fails before any branch is considered, whichever branch is named.
          for (const branch of ["develop", "site/next"]) {
            await expect(
              runGuardedPush({ project: "p", repo: "core", cwd: project, branch }),
            ).rejects.toThrow("repos[0].preview_branch");
          }
          expect(git(productRemote, "for-each-ref")).toBe("");
        },
        { preview_branch: declared },
      );
    }
  });
});

describe("push-range shows the range and never pushes (PJR-VDET)", () => {
  /** What a command printed with its exit code, or the error message it stopped with. */
  async function outcome(run: () => Promise<number>): Promise<string> {
    const output = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    try {
      const code = await run();
      return `${output.mock.calls.map(([line]) => String(line)).join("")}exit ${code}`;
    } catch (error) {
      return `Error: ${(error as Error).message}`;
    } finally {
      output.mockRestore();
    }
  }

  /** Same result as `guarded-push --dry-run`, no `git push`, and an unchanged remote. */
  async function shownWithoutPush(options: PushRangeOptions, remote: string): Promise<string> {
    const refs = git(remote, "for-each-ref");
    const spawned = vi.spyOn(childProcess, "spawn");
    const spawnedSync = vi.spyOn(childProcess, "spawnSync");
    try {
      const shown = await outcome(() => runPushRange(options));
      expect(spawned).not.toHaveBeenCalled();
      const subcommands = spawnedSync.mock.calls.map(([, args]) => args?.[1]);
      expect(subcommands).toContain("rev-parse");
      expect(subcommands).not.toContain("push");
      expect(git(remote, "for-each-ref")).toBe(refs);
      expect(shown).toBe(await outcome(() => runGuardedPush({ ...options, dryRun: true })));
      return shown;
    } finally {
      spawned.mockRestore();
      spawnedSync.mockRestore();
    }
  }

  it("shows new and existing branches of the project repository", async () => {
    await fixture(async (root, remote) => {
      const options = { project: "p", cwd: root };
      const base = git(root, "rev-parse", "HEAD");
      expect(await shownWithoutPush(options, remote)).toContain(
        `Branch: project/p/develop\nRemote: origin\nRange: (new branch) ${base};`,
      );
      expect(await outcome(() => runGuardedPush(options))).toContain("exit 0");
      const tip = commit(root, "next");
      const shown = `Branch: project/p/develop\nRemote: origin\nRange: ${base}..${tip}\nCommits: 1\nTip: ${tip}\nDry run: nothing pushed\nexit 0`;
      expect(await shownWithoutPush(options, remote)).toBe(shown);
      const every = { ...options, branch: "project/p/develop", remote: "origin", expect: tip };
      expect(await shownWithoutPush(every, remote)).toBe(shown);
      // A caller that slips in the guarded-push option still gets the display only.
      const forced = { ...options, dryRun: false } as PushRangeOptions;
      expect(await outcome(() => runPushRange(forced))).toBe(shown);
      expect(git(remote, "rev-parse", "refs/heads/project/p/develop")).toBe(base);
    });
  });

  it("stops on the same scope, tip and fast-forward errors", async () => {
    await fixture(async (root, remote) => {
      const options = { project: "p", cwd: root };
      const base = git(root, "rev-parse", "HEAD");
      commit(root, "published");
      expect(await outcome(() => runGuardedPush(options))).toContain("exit 0");
      expect(await shownWithoutPush({ ...options, expect: base }, remote)).toContain(
        `Error: guarded-push tip mismatch\nExpected: ${base}`,
      );
      git(root, "reset", "--hard", base);
      commit(root, "divergent");
      expect(await shownWithoutPush(options, remote)).toContain("non-fast-forward");
      git(root, "switch", "-c", "feature/q/topic");
      expect(await shownWithoutPush(options, remote)).toContain("outside guarded-push scope");
    });
  });

  it("shows a product repository and its declared preview branch", async () => {
    await twoRepoFixture(
      undefined,
      async ({ project, product, productRemote }) => {
        const options = { project: "p", repo: "core", cwd: project };
        const tip = git(product, "rev-parse", "develop");
        expect(await shownWithoutPush(options, productRemote)).toContain(
          "Repository: core\nBranch: develop\n",
        );
        const preview = { ...options, branch: "site/next", from: "develop" };
        expect(await shownWithoutPush(preview, productRemote)).toContain(
          `Repository: core\nSource: develop ${tip}\nBranch: site/next\n`,
        );
        expect(await shownWithoutPush({ ...preview, from: "main" }, productRemote)).toContain(
          "sends only the integration branch develop",
        );
      },
      { preview_branch: "site/next" },
    );
  });
});

describe("agent process role propagation", () => {
  it.each(["executor", "reporter"] as const)(
    "stamps %s in normal and trial child environments",
    async (role) => {
      await fixture(async (root) => {
        const command = `${process.execPath} -e 'process.stdout.write(process.env.SPECDOJO_AGENT_ROLE)'`;
        const env = { ...gitEnvironment(), [AGENT_ROLE_ENV]: "forged" };
        const normal = await executeAgent(
          command,
          "",
          undefined,
          undefined,
          undefined,
          root,
          env,
          true,
          role,
        );
        expect(normal.stdout).toBe(role);
        const trial = await spawnAgent(command, "", root, env, role);
        expect(trial.stdout).toBe(role);
        expect(env[AGENT_ROLE_ENV]).toBe("forged");
      });
    },
  );
});
