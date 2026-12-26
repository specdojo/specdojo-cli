// 一時のリポジトリで init・起票・exec plan・exec validate を順に流す（PJR-V67A）。
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { registerExecCommands } from "../../../src/exec/commands.js";
import { clearPlannedRunMark } from "../../../src/exec/planned-run.js";
import { runInit } from "../../../src/init/init.js";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";

const originalCwd = process.cwd();
const originalExitCode = process.exitCode;
let repo: string;
let shown: string;

function git(...args: string[]): void {
  execFileSync("git", args, { cwd: repo, env: gitEnvironment() });
}

async function specdojo(...args: string[]): Promise<{ exitCode: unknown; output: string }> {
  shown = "";
  process.exitCode = undefined;
  const program = new Command().exitOverride();
  registerRegisterCommands(program);
  registerExecCommands(program);
  await program.parseAsync(args, { from: "user" });
  return { exitCode: process.exitCode ?? 0, output: shown };
}

beforeEach(() => {
  repo = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-planned-run-flow-")));
  git("init", "--quiet");
  writeFileSync(join(repo, "package.json"), '{ "name": "fixture", "private": true }\n');
  process.chdir(repo);
  const capture = (chunk: string | Uint8Array): boolean => {
    shown += String(chunk);
    return true;
  };
  vi.spyOn(process.stdout, "write").mockImplementation(capture);
  vi.spyOn(process.stderr, "write").mockImplementation(capture);
  for (const key of ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"])
    vi.stubEnv(key, undefined);
});

afterEach(() => {
  process.chdir(originalCwd);
  process.exitCode = originalExitCode;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(repo, { recursive: true, force: true });
});

it("does not warn about a run that only exec plan made, from init to exec validate", async () => {
  await runInit({ yes: true, provider: "none" });
  const added = await specdojo(
    ...["register", "add", "--project", "prj-0001", "--type", "todo"],
    ...["--title", "Add an FAQ section", "--topic", "add-faq-section", "--id", "PJR-AB12"],
  );
  expect(added.exitCode, added.output).toBe(0);
  const planned = await specdojo("exec", "plan", "--project", "prj-0001", "--register", "PJR-AB12");
  expect(planned.exitCode, planned.output).toBe(0);
  const planPath = readdirSync(repo, { recursive: true, encoding: "utf8" })
    .map((path) => join(repo, path))
    .filter((path) => /PJR-AB12[\\/][^\\/]+[\\/]plan\.md$/.test(path))[0]!;
  expect(readFileSync(planPath, "utf8")).toContain("\n  run_state: not_started\n---\n");

  const validate = ["exec", "validate", "--project", "prj-0001"];
  git("add", "-A");
  git("-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-qm", "planned");
  for (const flags of [[], ["--records-only"], ["--records-only", "--commit", "HEAD"]]) {
    const checked = await specdojo(...validate, ...flags);
    expect(checked.output).not.toContain("[missing]");
    expect(checked.exitCode, checked.output).toBe(0);
  }

  // 実行を始めた run（印が外れた plan）で記録が欠けたときは、今までどおり知らせる。
  clearPlannedRunMark(planPath);
  const warned = await specdojo(...validate);
  expect(warned.output.match(/WARN: .*\[missing\]/g)).toHaveLength(2);
  expect(warned.exitCode).toBe(0);
  const failed = await specdojo(...validate, "--records-only");
  expect(failed.output.match(/ERROR: .*\[missing\]/g)).toHaveLength(2);
  expect(failed.exitCode).toBe(1);
});
