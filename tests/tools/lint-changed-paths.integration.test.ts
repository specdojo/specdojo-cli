import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { listChangedFiles, selectFiles } from "../../packages/docs-lint/src/lint-changed.mjs";
import { gitEnvironment } from "../../src/shared/git-environment.js";

let root: string;

function write(path: string, content: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content, "utf8");
}

function git(...args: string[]): void {
  execFileSync("git", args, { cwd: root, env: gitEnvironment(), stdio: "ignore" });
}

function changedFiles(quotePath: boolean): string[] {
  return listChangedFiles((args) =>
    spawnSync("git", ["-c", `core.quotePath=${quotePath}`, ...args], {
      cwd: root,
      env: gitEnvironment(),
      encoding: "utf8",
    }),
  );
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-lint-changed-"));
  git("init", "-q", "-b", "main");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("lint-changed with non-ASCII file names", () => {
  it.each([true, false])(
    "selects modified, added, and untracked documents when core.quotePath is %s",
    (quotePath) => {
      write("docs/変更.md", "# before\n");
      git("add", "-A");
      git("commit", "-q", "--no-verify", "-m", "initial");
      write("docs/変更.md", "# after\n");
      write("docs/追加.md", "# added\n");
      git("add", "docs/追加.md");
      write("docs/未追跡 é.md", "# untracked\n");

      const files = changedFiles(quotePath);

      const expected = ["docs/変更.md", "docs/未追跡 é.md", "docs/追加.md"].sort();
      expect(selectFiles("md", files)).toEqual(expected);
      expect(selectFiles("fm", files)).toEqual(expected);
    },
  );

  it("selects indexed documents before the first commit", () => {
    write("docs/最初.md", "# first\n");
    git("add", "-A");

    expect(selectFiles("md", changedFiles(true))).toEqual(["docs/最初.md"]);
  });
});
