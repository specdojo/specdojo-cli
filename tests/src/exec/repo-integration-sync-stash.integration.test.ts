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
import { delimiter, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { syncWorktreeWithIntegrationTarget } from "../../../src/exec/repo-integration-sync.js";
import { gitOutput } from "../../../src/shared/git.js";

// PJR-93PN: stash は全 worktree で共有される。同期は自分が積んだ stash だけを apply・drop する。
const originalPath = process.env.PATH;
let root: string;
let repo: string;
let worktree: string;

function git(cwd: string, ...args: string[]): string {
  return gitOutput(cwd, args).trim();
}

function commitFile(cwd: string, file: string, content: string): void {
  writeFileSync(join(cwd, file), content);
  git(cwd, "add", file);
  git(cwd, "commit", "-m", `update ${file}`);
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-sync-stash-")));
  repo = join(root, "repo");
  worktree = join(root, "exec");
  mkdirSync(repo);
  git(repo, "init", "--initial-branch=main");
  commitFile(repo, "base.md", "base\n");
  commitFile(repo, "user.md", "user\n");
});

afterEach(() => {
  process.env.PATH = originalPath;
  rmSync(root, { recursive: true, force: true });
});

function addWorktree(): void {
  git(repo, "worktree", "add", "-b", "exec/task", worktree);
}

function stashUserChange(): string {
  writeFileSync(join(repo, "user.md"), "the user's work\n");
  git(repo, "stash", "push", "-m", "user work");
  return git(repo, "rev-parse", "refs/stash");
}

function sync(): ReturnType<typeof syncWorktreeWithIntegrationTarget> {
  return syncWorktreeWithIntegrationTarget({
    repo: "project",
    cwd: worktree,
    target: "main",
    message: "merge integration target",
  });
}

// `git stash <subcommand>` の直後に、別の利用者の stash を 1 回だけ積む git を PATH の先頭へ置く。
function pushForeignStashAfter(subcommand: string): void {
  const bin = join(root, "bin");
  mkdirSync(bin);
  const realGit = (originalPath ?? "")
    .split(delimiter)
    .map((dir) => join(dir, "git"))
    .find((path) => existsSync(path));
  if (!realGit) throw new Error("git was not found in PATH");
  const wrapper = join(bin, "git");
  writeFileSync(
    wrapper,
    `#!/bin/sh
'${realGit}' "$@"
status=$?
case " $* " in
  *" stash ${subcommand} "*)
    if [ ! -e '${root}/foreign' ]; then
      : > '${root}/foreign'
      echo "foreign work" > '${repo}/user.md'
      '${realGit}' -C '${repo}' stash push -m "foreign work" >/dev/null 2>&1
    fi
    ;;
esac
exit $status
`,
  );
  chmodSync(wrapper, 0o755);
  process.env.PATH = `${bin}${delimiter}${originalPath}`;
}

describe.skipIf(process.platform === "win32")("sync with stashes of other owners", () => {
  it("does not take another stash when git saved nothing", () => {
    const module = join(root, "module");
    mkdirSync(module);
    git(module, "init", "--initial-branch=main");
    commitFile(module, "m.md", "module\n");
    git(repo, "-c", "protocol.file.allow=always", "submodule", "add", module, "sub");
    git(repo, "commit", "-m", "add submodule");
    addWorktree();
    git(worktree, "-c", "protocol.file.allow=always", "submodule", "update", "--init");
    writeFileSync(join(worktree, "sub", "m.md"), "changed inside the submodule\n");
    commitFile(repo, "base.md", "integration\n");
    const userStash = stashUserChange();
    const head = git(worktree, "rev-parse", "HEAD");

    expect(() => sync()).toThrow(/stash.*sub/su);

    expect(git(repo, "stash", "list", "--format=%H")).toBe(userStash);
    expect(readFileSync(join(worktree, "user.md"), "utf8")).toBe("user\n");
    expect(readFileSync(join(worktree, "sub", "m.md"), "utf8")).toBe(
      "changed inside the submodule\n",
    );
    expect(git(worktree, "rev-parse", "HEAD")).toBe(head);
  });

  // push の直後と、drop の番号を調べた直後の両方で、間に別の stash が積まれる。
  it.each(["push", "apply", "list"])(
    "applies and drops only its own stash when another one is pushed after stash %s",
    (subcommand) => {
      addWorktree();
      commitFile(repo, "base.md", "integration\n");
      const userStash = stashUserChange();
      writeFileSync(join(worktree, "work.md"), "executor work\n");
      pushForeignStashAfter(subcommand);

      expect(sync().status).toBe("merged");

      expect(existsSync(join(root, "foreign"))).toBe(true);
      expect(readFileSync(join(worktree, "work.md"), "utf8")).toBe("executor work\n");
      expect(readFileSync(join(worktree, "user.md"), "utf8")).toBe("user\n");
      expect(git(repo, "stash", "list", "--format=%gs").split("\n")).toEqual([
        "On main: foreign work",
        "On main: user work",
      ]);
      expect(git(repo, "rev-parse", "stash@{1}")).toBe(userStash);
    },
  );
});
