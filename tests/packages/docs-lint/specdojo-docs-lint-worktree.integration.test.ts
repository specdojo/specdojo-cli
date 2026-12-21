import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { gitEnvironment } from "../../../src/shared/git-environment.js";

const sourceRoot = resolve("packages/docs-lint");
const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): void {
  const result = spawnSync("git", args, { cwd, env: gitEnvironment(), encoding: "utf8" });
  expect(result.status, result.stderr).toBe(0);
}

function createCheckout(): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-docs-lint-")));
  tempDirs.push(root);
  const checkout = join(root, "main");
  mkdirSync(checkout);
  writeFileSync(join(checkout, "package.json"), '{"type":"module"}\n', "utf8");
  const lintRoot = join(checkout, "packages/docs-lint");
  cpSync(join(sourceRoot, "bin"), join(lintRoot, "bin"), { recursive: true });
  mkdirSync(join(lintRoot, "src"));
  for (const rule of [
    "markdownlint-rule-no-chinese-glyphs.cjs",
    "markdownlint-rule-no-trailing-attribute-braces.cjs",
    "markdownlint-rule-no-unbalanced-html-tags.cjs",
  ]) {
    cpSync(join(sourceRoot, "src", rule), join(lintRoot, "src", rule));
  }
  writeFileSync(join(checkout, "input.md"), "# Main checkout\n", "utf8");
  return checkout;
}

function createLinkedWorktree(): { main: string; worktree: string } {
  const main = createCheckout();
  git(main, "init", "-q");
  git(main, "add", ".");
  git(main, "commit", "-q", "-m", "fixture");
  const worktree = join(dirname(main), ".sync/hash/sync/register/hash/worktree");
  git(main, "worktree", "add", "-q", "--detach", worktree);
  return { main, worktree: realpathSync(worktree) };
}

function runLint(cwd: string, command = "markdownlint", env = gitEnvironment()) {
  return spawnSync(
    process.execPath,
    [join(cwd, "packages/docs-lint/bin/specdojo-docs-lint.js"), command, "input.md"],
    { cwd, env, encoding: "utf8" },
  );
}

function fakeTool(root: string, command: string, marker: string, stringBin = false): void {
  const name = command === "markdownlint" ? "markdownlint-cli" : "remark-cli";
  const packageDir = join(root, "node_modules", name);
  mkdirSync(packageDir, { recursive: true });
  writeFileSync(
    join(packageDir, "package.json"),
    JSON.stringify({ bin: stringBin ? "cli.cjs" : { [command]: "cli.cjs" } }),
    "utf8",
  );
  writeFileSync(join(packageDir, "cli.cjs"), `console.log(${JSON.stringify(marker)});\n`, "utf8");
}

describe("specdojo-docs-lint dependency discovery", () => {
  it("runs real markdownlint from an external linked worktree using its files and config", () => {
    const { main, worktree } = createLinkedWorktree();
    symlinkSync(resolve("node_modules"), join(main, "node_modules"), "junction");
    writeFileSync(join(worktree, "input.md"), "# Worktree\n\n### Skipped heading\n", "utf8");
    writeFileSync(join(worktree, ".markdownlint.json"), '{"MD001":false}\n', "utf8");

    const accepted = runLint(worktree);
    expect(accepted.status, accepted.stderr).toBe(0);

    writeFileSync(join(worktree, ".markdownlint.json"), '{"MD001":true}\n', "utf8");
    const rejected = runLint(worktree);
    expect(rejected.status).toBe(1);
    expect(rejected.stderr).toContain("input.md:3");
    expect(rejected.stderr).toContain("MD001");
    expect(existsSync(join(worktree, "node_modules"))).toBe(false);
  });

  it("reads HTML as the docs site does from a linked worktree without node_modules", () => {
    const { main, worktree } = createLinkedWorktree();
    symlinkSync(resolve("node_modules"), join(main, "node_modules"), "junction");
    // Only the docs site reads the first line as an HTML block, where backticks are not code.
    writeFileSync(join(worktree, "input.md"), "# A\n\n<Foo>x `<bar>` y</Foo>\n", "utf8");

    const actual = runLint(worktree);

    expect(actual.status).toBe(1);
    expect(actual.stderr).toContain("input.md:3");
    expect(actual.stderr).toContain("MD063");
    expect(actual.stderr).toContain("`<bar>`");
  });

  it.each(["markdownlint", "remark"])("falls back to the main checkout for %s", (command) => {
    const { main, worktree } = createLinkedWorktree();
    fakeTool(main, command, "MAIN");
    mkdirSync(join(worktree, "node_modules/unrelated-package"), { recursive: true });

    const actual = runLint(worktree, command);

    expect(actual.status, actual.stderr).toBe(0);
    expect(actual.stdout.trim()).toBe("MAIN");
  });

  it("prefers a package in a linked worktree's ancestors over the main checkout", () => {
    const { main, worktree } = createLinkedWorktree();
    fakeTool(main, "markdownlint", "MAIN");
    fakeTool(worktree, "markdownlint", "LOCAL", true);

    const actual = runLint(worktree);

    expect(actual.status, actual.stderr).toBe(0);
    expect(actual.stdout.trim()).toBe("LOCAL");
  });

  it("keeps ordinary parent discovery working without Git", () => {
    const checkout = createCheckout();
    fakeTool(checkout, "markdownlint", "PARENT");

    const actual = runLint(checkout, "markdownlint", { ...gitEnvironment(), PATH: "" });

    expect(actual.status, actual.stderr).toBe(0);
    expect(actual.stdout.trim()).toBe("PARENT");
  });

  it("resolves this package's repository despite foreign hook Git environment variables", () => {
    const { main, worktree } = createLinkedWorktree();
    fakeTool(main, "markdownlint", "MAIN");
    const foreign = createLinkedWorktree();
    fakeTool(foreign.main, "markdownlint", "FOREIGN");

    const actual = runLint(worktree, "markdownlint", {
      ...gitEnvironment(),
      GIT_DIR: join(foreign.main, ".git"),
      GIT_WORK_TREE: foreign.main,
      GIT_COMMON_DIR: join(foreign.main, ".git"),
    });

    expect(actual.status, actual.stderr).toBe(0);
    expect(actual.stdout.trim()).toBe("MAIN");
  });

  it.each(["unavailable Git", "non-Git directory", "missing main dependency"])(
    "retains the missing-package error for %s",
    (scenario) => {
      const checkout =
        scenario === "non-Git directory" ? createCheckout() : createLinkedWorktree().worktree;
      const env = gitEnvironment();
      if (scenario === "unavailable Git") env.PATH = "";

      const actual = runLint(checkout, "markdownlint", env);

      expect(actual.status).toBe(1);
      expect(actual.stderr).toContain(
        "markdownlint-cli is not installed (needed for markdownlint)",
      );
    },
  );

  it("does not hide an invalid local bin declaration with the main checkout dependency", () => {
    const { main, worktree } = createLinkedWorktree();
    fakeTool(main, "markdownlint", "MAIN");
    const localDir = join(worktree, "node_modules/markdownlint-cli");
    mkdirSync(localDir, { recursive: true });
    writeFileSync(join(localDir, "package.json"), "{}\n", "utf8");

    const actual = runLint(worktree);

    expect(actual.status).toBe(1);
    expect(actual.stderr).toContain("markdownlint-cli does not declare the markdownlint command");
  });

  it("retains the missing-package error when a separate Git directory cannot locate a main checkout", () => {
    const checkout = createCheckout();
    const external = join(dirname(checkout), "external");
    mkdirSync(external);
    git(checkout, "init", "-q", "--separate-git-dir", join(external, "metadata"));
    // The parent of an arbitrary Git directory must not be treated as a checkout.
    fakeTool(external, "markdownlint", "UNRELATED");

    const actual = runLint(checkout);

    expect(actual.status).toBe(1);
    expect(actual.stderr).toContain("markdownlint-cli is not installed (needed for markdownlint)");
  });
});
