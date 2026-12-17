import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { gitEnvironment } from "../../src/shared/git-environment.js";
import { releaseLock, tryAcquireLock } from "../../src/shared/cross-process-lock.js";

const sourceRoot = process.cwd();
const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function fixture(project: string, multiple = true) {
  const root = mkdtempSync(join(tmpdir(), "specdojo-local-hooks-"));
  roots.push(root);
  const write = (file: string, content: string) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), content);
  };
  const run = (command: string, args: string[], input?: string) =>
    spawnSync(command, args, {
      cwd: root,
      encoding: "utf8",
      input,
      env: { ...gitEnvironment(), SPECDOJO_PROJECT: "absent-external" },
    });
  const git = (...args: string[]) => {
    const result = run("git", args);
    expect(result.status, result.stderr).toBe(0);
    return result.stdout.trim();
  };
  git("init", "-b", `project/${project}/develop`);
  write(
    ".specdojo/specdojo.config.json",
    JSON.stringify({
      version: 1,
      current_project: project,
      projects: {
        [project]: {
          base_path: `docs/ja/projects/${project}`,
          execution_path: "execution",
          project_register_path: "controls/project-register",
          sync: { enabled: true },
        },
        ...(multiple
          ? {
              secondary: {
                base_path: "docs/ja/projects/secondary",
                execution_path: "execution",
                project_register_path: "controls/project-register",
                sync: { enabled: true },
              },
              disabled: {
                base_path: "docs/ja/projects/disabled",
                project_register_path: "controls/project-register",
              },
            }
          : {}),
      },
      external_projects:
        project === "prj-0001"
          ? {}
          : {
              "prj-0001": { path: "../unavailable-prj-0001", project_id: "prj-0001" },
            },
    }),
  );
  write(".gitignore", "node_modules\nsrc\ntools\nlefthook.yml\n**/exec/.locks/\n");
  git("add", ".specdojo/specdojo.config.json", ".gitignore");
  git("-c", "core.hooksPath=/dev/null", "commit", "-m", "test: fixture");
  // Sync guards require a named remote and the bookkeeping refs, just like a real checkout.
  // Publish only to this disposable local bare repository, before installing the hook commands.
  const remote = mkdtempSync(join(tmpdir(), "specdojo-local-hooks-remote-"));
  roots.push(remote);
  git("init", "--bare", remote);
  git("remote", "add", "origin", remote);
  const syncBranches = [
    `project/${project}/sync/register`,
    `project/${project}/sync/exec-events`,
    ...(multiple ? ["project/secondary/sync/register", "project/secondary/sync/exec-events"] : []),
  ];
  for (const branch of syncBranches) git("branch", branch);
  git(
    "-c",
    "core.hooksPath=/dev/null",
    "push",
    "origin",
    `project/${project}/develop`,
    ...syncBranches,
  );
  for (const name of ["src", "node_modules"]) {
    symlinkSync(
      resolve(sourceRoot, name),
      join(root, name),
      process.platform === "win32" ? "junction" : "dir",
    );
  }
  // These entries resolve their repository from import.meta.url, so copy them into the fixture.
  for (const name of [
    "check-run-record-layout-push",
    "check-register-push",
    "push-projects",
    "protect-main-push",
  ]) {
    write(`tools/${name}.mjs`, readFileSync(join(sourceRoot, "tools", `${name}.mjs`), "utf8"));
  }
  const cli = (args: string[]) =>
    run(process.execPath, ["--import", "tsx", "src/specdojo.ts", ...args]);
  // Exercise the proposed pre-commit commands through lefthook, using the source CLI in place of dist.
  const command = `${JSON.stringify(process.execPath)} --import tsx src/specdojo.ts`;
  const prepushCommand =
    'input="$(cat)"; printf \'%s\\n\' "$input" | node tools/protect-main-push.mjs && printf \'%s\\n\' "$input" | node tools/check-run-record-layout-push.mjs --all-projects && printf \'%s\\n\' "$input" | node tools/check-register-push.mjs --all-projects';
  write(
    "lefthook.yml",
    `pre-commit:\n  commands:\n    warning:\n      run: ${JSON.stringify(`${command} git --all-projects --warn-unlocked`)}\n    guard:\n      glob: "docs/ja/projects/*/{controls/project-register,execution/exec/events}/**"\n      run: ${JSON.stringify(`${command} register branch-guard --all-projects --staged`)}\npre-push:\n  commands:\n    protect-main:\n      run: ${JSON.stringify(prepushCommand)}\n      use_stdin: true\n`,
  );
  const precommit = () =>
    run(resolve(sourceRoot, "node_modules/.bin/lefthook"), [
      "run",
      "pre-commit",
      "--force",
      "--no-auto-install",
    ]);
  const push = (tool: string, commit: string, ref = `refs/heads/project/${project}/develop`) =>
    run(
      process.execPath,
      [`tools/${tool}.mjs`, "--all-projects"],
      `x ${commit} ${ref} ${"0".repeat(40)}\n`,
    );
  const prepush = (commit: string) =>
    run(
      resolve(sourceRoot, "node_modules/.bin/lefthook"),
      ["run", "pre-push", "--force", "--no-auto-install"],
      `x ${commit} refs/heads/project/${project}/develop ${"0".repeat(40)}\n`,
    );
  return { root, write, git, cli, precommit, push, prepush };
}

describe("repository hooks with local projects", () => {
  it("preserves checks in the original single-project checkout", { timeout: 60_000 }, () => {
    const f = fixture("prj-0001", false);
    const hook = f.precommit();
    expect(hook.status, hook.stdout + hook.stderr).toBe(0);
    const checked = f.prepush(f.git("rev-parse", "HEAD"));
    expect(checked.status, checked.stdout + checked.stderr).toBe(0);
  });
  it.each(["prj-0001", "prj-0002"])(
    "checks local projects with %s current",
    { timeout: 120_000 },
    (project) => {
      const f = fixture(project);
      const head = f.git("rev-parse", "HEAD");
      const first = f.precommit();
      expect(first.status, first.stdout + first.stderr).toBe(0);
      const locks = join(f.root, "docs/ja/projects/secondary/execution/exec/.locks");
      mkdirSync(locks, { recursive: true });
      const lock = tryAcquireLock(join(locks, "exec-run.lock"), { actor: "runner" })!;
      try {
        const warning = f.precommit();
        expect(warning.status, warning.stdout + warning.stderr).toBe(0);
        expect(warning.stdout + warning.stderr).toContain("[specdojo] warning: exec run is active");
      } finally {
        releaseLock(lock);
      }
      const result = f.prepush(head);
      expect(result.status, result.stdout + result.stderr).toBe(0);
      // An unsynchronized project must not be blocked by the register guard.
      f.write("docs/ja/projects/disabled/controls/project-register/pjr-test.md", "disabled\n");
      f.git("add", "docs/ja/projects/disabled/controls/project-register/pjr-test.md");
      expect(f.precommit().status).toBe(0);
      // The non-current synchronized project must still be guarded.
      f.write(
        "docs/ja/projects/secondary/controls/project-register/pjr-test.md",
        "direct change\n",
      );
      f.git("add", "docs/ja/projects/secondary/controls/project-register/pjr-test.md");
      const blocked = f.precommit();
      expect(blocked.status).not.toBe(0);
      expect(blocked.stdout + blocked.stderr).toContain("secondary");
      f.git("-c", "core.hooksPath=/dev/null", "commit", "-m", "test: invalid register change");
      const rejected = f.push(
        "check-register-push",
        f.git("rev-parse", "HEAD"),
        "refs/heads/project/secondary/sync/register",
      );
      expect(rejected.status).toBe(1);
      // The records check must not stop after a passing current project.
      f.write(
        "docs/ja/projects/secondary/execution/runs/register/PJR-TEST/20261205T000000Z-test/plan.md",
        "plan\n",
      );
      f.git("add", "docs/ja/projects/secondary/execution");
      f.git("-c", "core.hooksPath=/dev/null", "commit", "-m", "test: incomplete record");
      const records = f.push("check-run-record-layout-push", f.git("rev-parse", "HEAD"));
      expect(records.status, records.stdout + records.stderr).toBe(1);
      const ci = f.cli(["exec", "validate", "--all-projects", "--records-only"]);
      expect(ci.status, ci.stdout + ci.stderr).toBe(1);
    },
  );
});
