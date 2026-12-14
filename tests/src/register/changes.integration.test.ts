import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RegisterChangesResult } from "../../../src/register/changes.js";
import { runRegisterChanges } from "../../../src/register/changes-command.js";
import {
  REGISTER_CHANGES_CURSOR_ENV,
  registerChangesCursorPath,
} from "../../../src/register/changes-cursor.js";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { gitEnvironment } from "../../../src/shared/git.js";

// PJR-R9MT: hub に統括の prj-0000 と prj-0001、other に同じ ID の prj-0001 を置く。prj-0000 の
// coordinator.manages は hub の prj-0001 と、external_projects の別名 other（other の prj-0001）を挙げる
// （coordinator collect の結合テストと同じ形）。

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

function project(projectId: string): Record<string, unknown> {
  return {
    base_path: `docs/${projectId}`,
    integration_branch: "main",
    project_register_path: "project-register",
    execution_path: "execution",
    run: { register_date_timezone: "UTC" },
  };
}

type Fixture = { parent: string; hub: string; other: string };

function hubConfig(
  manages: string[],
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    version: 1,
    current_project: "prj-0001",
    projects: {
      "prj-0000": {
        ...project("prj-0000"),
        integration_branch: "project/prj-0000/develop",
        coordinator: { manages },
      },
      "prj-0001": { ...project("prj-0001"), coordinated_by: { project: "prj-0000" } },
    },
    external_projects: { other: { path: "../other", project_id: "prj-0001" }, ...extra },
  };
}

function writeConfig(repo: string, config: Record<string, unknown>): void {
  mkdirSync(join(repo, ".specdojo"), { recursive: true });
  writeFileSync(
    join(repo, ".specdojo/specdojo.config.json"),
    `${JSON.stringify(config, null, 2)}\n`,
  );
}

function createFixture(): Fixture {
  const sourceRoot = process.cwd();
  const parent = mkdtempSync(join(tmpdir(), "specdojo-register-changes-"));
  const hub = join(parent, "hub");
  const other = join(parent, "other");
  writeConfig(hub, hubConfig(["prj-0001", "other"]));
  writeConfig(other, {
    version: 1,
    current_project: "prj-0001",
    projects: { "prj-0001": { ...project("prj-0001"), coordinated_by: { project: "hub" } } },
    external_projects: { hub: { path: "../hub", project_id: "prj-0000" } },
  });
  for (const repo of [hub, other]) {
    cpSync(
      join(sourceRoot, "docs/ja/specdojo/templates"),
      join(repo, "docs/ja/specdojo/templates"),
      { recursive: true },
    );
    writeFileSync(
      join(repo, ".gitignore"),
      "**/generated/\n**/execution/exec/.locks/\nnode_modules/\n",
    );
    git(repo, "init", "-b", "main");
    git(repo, "config", "user.name", "SpecDojo Test");
    git(repo, "config", "user.email", "test@specdojo.invalid");
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: initial repository");
  }
  return { parent, hub, other };
}

async function register(repo: string, args: string[]): Promise<void> {
  process.chdir(repo);
  const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  stderr.mockClear();
  const program = new Command();
  program.exitOverride();
  registerRegisterCommands(program);
  await program.parseAsync(["register", ...args, "--project", "prj-0001", "--commit"], {
    from: "user",
  });
  expect(process.exitCode, stderr.mock.calls.flat().join("")).toBeUndefined();
}

function addArgs(id: string, title: string, extra: string[] = []): string[] {
  return [
    "add",
    "--type",
    "todo",
    "--title",
    title,
    "--topic",
    id.toLowerCase(),
    "--id",
    id,
    ...extra,
  ];
}

function changes(fixture: Fixture, ack = true): { code: number; result: RegisterChangesResult } {
  process.chdir(fixture.hub);
  const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  stdout.mockClear();
  const code = runRegisterChanges({ project: "prj-0000", format: "json", ack });
  const output = stdout.mock.calls.map(([chunk]) => String(chunk)).join("");
  stdout.mockClear();
  return { code, result: JSON.parse(output) as RegisterChangesResult };
}

describe("register changes across two repositories (PJR-R9MT)", () => {
  const originalCwd = process.cwd();
  let fixture: Fixture | undefined;

  afterEach(() => {
    process.chdir(originalCwd);
    if (fixture) rmSync(fixture.parent, { recursive: true, force: true });
    fixture = undefined;
    process.exitCode = undefined;
    delete process.env[REGISTER_CHANGES_CURSOR_ENV];
    vi.restoreAllMocks();
  });

  it("counts new items, transitions and inbox items of every managed project", async () => {
    fixture = createFixture();
    const { hub, other } = fixture;
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    vi.spyOn(process.stderr, "write").mockReturnValue(true);
    await register(hub, addArgs("PJR-AAA1", "hub の項目"));
    await register(other, addArgs("PJR-AAA1", "other の項目"));

    // カーソルの無い初回は今の位置を覚えるだけ。
    const first = changes(fixture);
    expect(first.code).toBe(0);
    expect(first.result.initialized).toBe(true);
    expect(first.result.counts.total).toBe(0);
    expect(
      first.result.projects.map((entry) => [entry.label, entry.repository, entry.status]),
    ).toEqual([
      ["prj-0001", "hub", "initialized"],
      ["other", "other", "initialized"],
    ]);

    // 他の主体の変化: other に受信箱の項目、hub に遷移と欄の書き換えだけの update。
    await register(
      other,
      addArgs("PJR-NB01", "よそから来た項目", ["--origin-project", "prj-0009"]),
    );
    await register(hub, ["start", "--id", "PJR-AAA1"]);
    await register(hub, ["update", "--id", "PJR-AAA1", "--priority", "high"]);
    // 自分の変化: カーソルの置き場を環境変数で渡した register のコマンドの commit は既読になる。
    process.env[REGISTER_CHANGES_CURSOR_ENV] = registerChangesCursorPath(hub, "prj-0000");
    await register(hub, addArgs("PJR-ME01", "自分の起票"));
    delete process.env[REGISTER_CHANGES_CURSOR_ENV];

    // 作業ツリーの途中の変更は読まない。
    writeFileSync(join(hub, "docs/prj-0001/project-register/pjr-w001-draft.md"), "draft\n");

    const peek = changes(fixture, false);
    expect(peek.code).toBe(0);
    expect(peek.result.acked).toBe(false);
    expect(peek.result.counts).toEqual({ total: 3, new: 1, transition: 1, inbox: 1 });
    expect(peek.result.changes.map((change) => [change.ref, change.kind])).toEqual([
      ["prj-0001:PJR-AAA1", "transition"],
      ["other:PJR-NB01", "new"],
      ["other:PJR-NB01", "inbox"],
    ]);
    expect(JSON.stringify(peek.result)).not.toContain("PJR-ME01");
    expect(JSON.stringify(peek.result)).not.toContain("PJR-W001");

    // --no-ack はカーソルを進めないため、もう一度読んでも同じ変化が出る。
    const read = changes(fixture);
    expect(read.result.acked).toBe(true);
    expect(read.result.changes).toEqual(peek.result.changes);

    // カーソルを進めた後は数えず、ref が動いていない project は event を読まない。
    const after = changes(fixture);
    expect(after.result.counts.total).toBe(0);
    expect(after.result.projects.map((entry) => entry.status)).toEqual(["unchanged", "unchanged"]);
    expect(after.result.projects[0].refs).toEqual([
      { ref: "refs/heads/main", commit: git(hub, "rev-parse", "main") },
    ]);
  }, 180_000);

  it("reports an unreadable project with exit code 2 and keeps reading the others", async () => {
    fixture = createFixture();
    const { hub } = fixture;
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    await register(hub, addArgs("PJR-AAA1", "hub の項目"));
    writeConfig(
      hub,
      hubConfig(["prj-0001", "gone", "other"], {
        gone: { path: "../gone", project_id: "prj-0001" },
      }),
    );

    const { code, result } = changes(fixture);

    expect(code).toBe(2);
    expect(result.projects.map((entry) => [entry.label, entry.status])).toEqual([
      ["prj-0001", "initialized"],
      ["gone", "unreadable"],
      ["other", "initialized"],
    ]);
    expect(stderr.mock.calls.flat().join("")).toContain("WARN: gone (gone) is unreadable");

    // 宣言の誤りは何も読まずに投げる（コマンドの終了コードは 1）。
    writeConfig(hub, hubConfig(["prj-0001", "nowhere"]));
    expect(() => runRegisterChanges({ project: "prj-0000", format: "json" })).toThrow(
      /"nowhere" is neither a project id/,
    );
  }, 120_000);
});
