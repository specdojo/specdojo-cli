// real-project-isolation.integration.test.ts が、子の Vitest で流す。名前が *.test.ts でないため、
// 通常の実行の対象には入らない。使い捨てのリポジトリで、利用者の状態に届きうる操作を行う。
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { expect, it } from "vitest";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { gitEnvironment } from "../../../src/shared/git.js";

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  expect(result.status, result.stderr).toBe(0);
  return result.stdout.trim();
}

it("使い捨てのリポジトリで記帳し、Git のグローバルの設定を書く", async () => {
  const sourceRoot = process.cwd();
  const repo = mkdtempSync(join(tmpdir(), "specdojo-isolation-probe-"));
  try {
    mkdirSync(join(repo, ".specdojo"));
    writeFileSync(
      join(repo, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: "prj-0001",
        projects: {
          "prj-0001": {
            base_path: "docs/prj-0001",
            project_register_path: "project-register",
            execution_path: "execution",
            run: { register_date_timezone: "UTC" },
          },
        },
      }),
    );
    writeFileSync(join(repo, ".gitignore"), "**/generated/\n**/execution/exec/.locks/\n");
    cpSync(
      join(sourceRoot, "docs/ja/specdojo/templates"),
      join(repo, "docs/ja/specdojo/templates"),
      { recursive: true },
    );
    git(repo, "init", "-b", "main");
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: initial repository");
    process.chdir(repo);

    git(repo, "config", "--global", "specdojo.probe", "written");
    const program = new Command();
    program.exitOverride();
    registerRegisterCommands(program);
    await program.parseAsync(
      [
        ...["register", "add", "--project", "prj-0001", "--type", "todo", "--title", "probe"],
        ...["--topic", "probe", "--id", "PJR-AB12", "--commit"],
      ],
      { from: "user" },
    );

    expect(process.exitCode).toBeUndefined();
    // 記帳の commit まで届いたことを確かめる。届かなければ、書き込まないことの証明にならない。
    expect(git(repo, "rev-list", "--count", "HEAD")).toBe("2");
  } finally {
    process.chdir(sourceRoot);
    rmSync(repo, { recursive: true, force: true });
  }
});
