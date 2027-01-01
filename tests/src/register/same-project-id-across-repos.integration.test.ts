import { spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { readRegisterEventsFromContent } from "../../../src/register/events.js";
import { gitEnvironment } from "../../../src/shared/git.js";

// PJR-ERGC: 2 つのリポジトリの両方に prj-0001 がある。lessons の prj-0001 から external_projects の
// 別名（dojo）で dojo の prj-0001 へ起票したとき、起票元・--from・受信箱で 2 つの prj-0001 を区別する。

const PROJECT = "prj-0001";
// 両方のリポジトリとも、main を開いた主の作業ツリーで prj-0001 を記帳する。
const TARGET_BRANCH = "main";
const REGISTER = "docs/project-register";

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    env: gitEnvironment(),
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.status !== 0) {
    throw new Error(
      [result.error?.message, result.stdout, result.stderr].filter(Boolean).join("\n"),
    );
  }
  return result.stdout.trimEnd();
}

function shellQuote(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}

async function runRegister(args: string[]): Promise<void> {
  const program = new Command();
  program.exitOverride();
  registerRegisterCommands(program);
  await program.parseAsync(["register", ...args], { from: "user" });
}

type Fixture = { parent: string; lessons: string; dojo: string };

function project(integrationBranch: string): Record<string, unknown> {
  return {
    base_path: "docs",
    integration_branch: integrationBranch,
    project_register_path: "project-register",
    execution_path: "execution",
    run: { register_date_timezone: "UTC" },
  };
}

function createFixture(): Fixture {
  const sourceRoot = process.cwd();
  const parent = mkdtempSync(join(tmpdir(), "specdojo-same-project-id-"));
  const lessons = join(parent, "lessons");
  const dojo = join(parent, "dojo");
  const configs: [string, Record<string, unknown>][] = [
    [
      lessons,
      {
        version: 1,
        current_project: PROJECT,
        projects: { [PROJECT]: project("main") },
        external_projects: { dojo: { path: "../dojo", project_id: PROJECT } },
      },
    ],
    [
      dojo,
      {
        version: 1,
        current_project: PROJECT,
        projects: { [PROJECT]: project(TARGET_BRANCH) },
        external_projects: { lessons: { path: "../lessons", project_id: PROJECT } },
      },
    ],
  ];
  for (const [repo, config] of configs) {
    mkdirSync(join(repo, ".specdojo"), { recursive: true });
    writeFileSync(
      join(repo, ".specdojo/specdojo.config.json"),
      `${JSON.stringify(config, null, 2)}\n`,
    );
    cpSync(
      join(sourceRoot, "docs/ja/specdojo/templates"),
      join(repo, "docs/ja/specdojo/templates"),
      {
        recursive: true,
      },
    );
    writeFileSync(
      join(repo, ".gitignore"),
      "**/generated/\n**/execution/exec/.locks/\nnode_modules/\n",
    );
  }
  const binDir = join(dojo, "node_modules/.bin");
  mkdirSync(binDir, { recursive: true });
  const executable = join(binDir, "specdojo");
  writeFileSync(
    executable,
    "#!/bin/sh\n" +
      `exec ${shellQuote(process.execPath)} ${shellQuote(join(sourceRoot, "node_modules/tsx/dist/cli.mjs"))} ` +
      `${shellQuote(join(sourceRoot, "src/specdojo.ts"))} "$@"\n`,
  );
  chmodSync(executable, 0o755);
  for (const repo of [lessons, dojo]) {
    git(repo, "init", "-b", "main");
    git(repo, "config", "user.name", "SpecDojo Test");
    git(repo, "config", "user.email", "test@specdojo.invalid");
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: initial repository");
  }
  return { parent, lessons, dojo };
}

function dojoCli(fixture: Fixture, ...args: string[]): void {
  const result = spawnSync(join(fixture.dojo, "node_modules/.bin/specdojo"), args, {
    cwd: fixture.dojo,
    encoding: "utf8",
    env: process.env,
  });
  if (result.status !== 0) {
    throw new Error([result.stdout, result.stderr].filter(Boolean).join("\n"));
  }
}

describe("same project ID in two repositories (PJR-ERGC)", () => {
  const originalCwd = process.cwd();
  let fixture: Fixture | undefined;

  afterEach(() => {
    process.chdir(originalCwd);
    if (fixture) rmSync(fixture.parent, { recursive: true, force: true });
    fixture = undefined;
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  it("records the origin repository, rewrites --from to the target's alias, and lists the item in the inbox", async () => {
    fixture = createFixture();
    const { lessons, dojo } = fixture;
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

    // 両方の prj-0001 に同じ ID の項目を置く。
    dojoCli(
      fixture,
      "register",
      "add",
      "--project",
      PROJECT,
      "--type",
      "decision",
      "--title",
      "dojo の項目",
      "--topic",
      "dojo-item",
      "--id",
      "PJR-SRC1",
      "--commit",
    );
    // 記録の無い今までの起票（受け手と同じ ID を origin_project に渡しただけ）は受信箱に載らない。
    dojoCli(
      fixture,
      "register",
      "add",
      "--project",
      PROJECT,
      "--type",
      "todo",
      "--title",
      "古い起票",
      "--topic",
      "old-item",
      "--id",
      "PJR-0D12",
      "--origin-project",
      PROJECT,
      "--commit",
    );
    process.chdir(lessons);
    await runRegister([
      "add",
      "--project",
      PROJECT,
      "--type",
      "decision",
      "--title",
      "lessons の項目",
      "--topic",
      "lessons-item",
      "--id",
      "PJR-SRC1",
      "--commit",
    ]);
    expect(process.exitCode).toBeUndefined();

    const dojoHead = git(dojo, "rev-parse", TARGET_BRANCH);
    await runRegister([
      "add",
      "--project",
      "dojo",
      "--type",
      "todo",
      "--title",
      "lessons から dojo へ起票する",
      "--topic",
      "from-lessons",
      "--id",
      "PJR-NEW1",
      "--from",
      `${PROJECT}:PJR-SRC1`,
      "--from",
      "dojo:PJR-SRC1",
      "--commit",
    ]);
    expect(process.exitCode, stderr.mock.calls.flat().join("")).toBeUndefined();
    expect(git(dojo, "rev-list", "--count", `${dojoHead}..${TARGET_BRANCH}`)).toBe("1");

    // 起票元の項目は受け手の別名（lessons:）、受け手の項目は受け手の project ID で残る。
    const ticket = git(dojo, "show", `${TARGET_BRANCH}:${REGISTER}/pjr-new1-from-lessons.md`);
    expect(ticket).toContain(`derived_from:\n    - lessons:PJR-SRC1\n    - ${PROJECT}:PJR-SRC1`);
    const eventPath = `${REGISTER}/events/pjr-new1.yaml`;
    const [addEvent] = readRegisterEventsFromContent(
      git(dojo, "show", `${TARGET_BRANCH}:${eventPath}`),
      eventPath,
    );
    expect(addEvent).toMatchObject({ origin_project: PROJECT, origin_repository: "lessons" });

    // 受け手の受信箱は起票元を受け手の別名で出し、記録の無い古い起票は載せない。
    process.chdir(dojo);
    await runRegister(["build"]);
    expect(process.exitCode).toBeUndefined();
    const inbox = readFileSync(join(dojo, REGISTER, "generated/pjr-inbox.md"), "utf8");
    const row = inbox.split("\n").find((line) => line.includes("PJR-NEW1"));
    expect(row).toContain("| lessons |");
    expect(inbox).not.toContain("PJR-0D12");
    expect(inbox).not.toContain("PJR-SRC1");
    expect(stderr.mock.calls.flat().join("")).not.toContain("WARN: external project dojo");
  }, 120_000);

  it("keeps the directory name out of the target when repository_name is set", async () => {
    fixture = createFixture();
    const { parent, dojo } = fixture;
    // 起票元のフォルダの名前は、別名にも project ID にも現れない名前にする。
    const origin = join(parent, "hidden-folder");
    renameSync(fixture.lessons, origin);
    const changeConfig = (repo: string, values: Record<string, unknown>): void => {
      const path = join(repo, ".specdojo/specdojo.config.json");
      const config = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
      writeFileSync(path, `${JSON.stringify({ ...config, ...values }, null, 2)}\n`);
    };
    changeConfig(origin, { repository_name: "partner-a" });
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

    process.chdir(origin);
    await runRegister([
      "add",
      "--project",
      "dojo",
      "--type",
      "todo",
      "--title",
      "公開してよい名前で起票する",
      "--topic",
      "from-partner",
      "--id",
      "PJR-NEW1",
      "--commit",
    ]);
    expect(process.exitCode, stderr.mock.calls.flat().join("")).toBeUndefined();

    const commit = git(dojo, "show", "--format=fuller", TARGET_BRANCH);
    expect(commit).toContain("origin_repository: partner-a");
    expect(commit).not.toContain("hidden-folder");

    const inboxRow = async (): Promise<string | undefined> => {
      await runRegister(["build"]);
      const inbox = readFileSync(join(dojo, REGISTER, "generated/pjr-inbox.md"), "utf8");
      expect(inbox).not.toContain("hidden-folder");
      return inbox.split("\n").find((line) => line.includes("PJR-NEW1"));
    };
    process.chdir(dojo);
    expect(await inboxRow()).toContain(`| ${PROJECT}@partner-a |`);

    // 受け手が別名を宣言していれば、相手の repository_name で別名に引ける。
    changeConfig(dojo, {
      external_projects: { partner: { path: "../hidden-folder", project_id: PROJECT } },
    });
    expect(await inboxRow()).toContain("| partner |");
  }, 120_000);

  it("stops before writing when the target has no alias for the origin repository", async () => {
    fixture = createFixture();
    const { lessons, dojo } = fixture;
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const configPath = join(dojo, ".specdojo/specdojo.config.json");
    const config = JSON.parse(readFileSync(configPath, "utf8")) as Record<string, unknown>;
    delete config.external_projects;
    writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);
    git(dojo, "commit", "-qam", "test: drop the alias for lessons");
    const dojoHead = git(dojo, "rev-parse", TARGET_BRANCH);

    process.chdir(lessons);
    await runRegister([
      "add",
      "--project",
      "dojo",
      "--type",
      "todo",
      "--title",
      "取り違える起票",
      "--topic",
      "ambiguous-from",
      "--from",
      `${PROJECT}:PJR-SRC1`,
      "--commit",
    ]);

    expect(process.exitCode).toBe(1);
    expect(stderr.mock.calls.flat().join("")).toContain(
      `Declare this repository in the target's external_projects (project_id "${PROJECT}")`,
    );
    expect(git(dojo, "rev-parse", TARGET_BRANCH)).toBe(dojoHead);
  }, 120_000);
});
