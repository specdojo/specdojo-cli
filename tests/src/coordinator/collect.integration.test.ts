import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runCoordinatorCollect } from "../../../src/commands/coordinator.js";
import type {
  CoordinatorCollectResult,
  CoordinatorItemRow,
} from "../../../src/coordinator/collect.js";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { gitEnvironment } from "../../../src/shared/git.js";

// PJR-QYGZ: hub に統括の prj-0000 と prj-0001、other に同じ ID の prj-0001 を置く。prj-0000 の
// coordinator.manages は hub の prj-0001 と、external_projects の別名 other（other の prj-0001）を挙げる。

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
      // 統括は自分の統合ブランチを持つ（main で起票した項目の起票元を prj-0001 にするため）。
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
  const parent = mkdtempSync(join(tmpdir(), "specdojo-coordinator-collect-"));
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
      {
        recursive: true,
      },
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

async function addItem(repo: string, args: string[]): Promise<void> {
  process.chdir(repo);
  const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  stderr.mockClear();
  const program = new Command();
  program.exitOverride();
  registerRegisterCommands(program);
  await program.parseAsync(["register", "add", "--project", "prj-0001", ...args, "--commit"], {
    from: "user",
  });
  expect(process.exitCode, stderr.mock.calls.flat().join("")).toBeUndefined();
}

function collect(
  fixture: Fixture,
  args: { status?: string } = {},
): { code: number; result: CoordinatorCollectResult } {
  process.chdir(fixture.hub);
  const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  stdout.mockClear();
  const code = runCoordinatorCollect({ project: "prj-0000", format: "json", ...args });
  const output = stdout.mock.calls.map(([chunk]) => String(chunk)).join("");
  stdout.mockClear();
  return { code, result: JSON.parse(output) as CoordinatorCollectResult };
}

function itemRows(result: CoordinatorCollectResult): CoordinatorItemRow[] {
  return result.rows.filter((row): row is CoordinatorItemRow => row.status !== "unreadable");
}

describe("coordinator collect across two repositories (PJR-QYGZ)", () => {
  const originalCwd = process.cwd();
  let fixture: Fixture | undefined;

  afterEach(() => {
    process.chdir(originalCwd);
    if (fixture) rmSync(fixture.parent, { recursive: true, force: true });
    fixture = undefined;
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  it("reads both projects from refs in one shape and keeps the same IDs apart", async () => {
    fixture = createFixture();
    const { hub, other } = fixture;
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    vi.spyOn(process.stderr, "write").mockReturnValue(true);

    await addItem(hub, [
      "--type",
      "epic",
      "--track",
      "coordinator",
      "--title",
      "hub の epic",
      "--topic",
      "hub-epic",
      "--id",
      "PJR-E000",
    ]);
    await addItem(hub, [
      "--type",
      "todo",
      "--title",
      "hub の項目",
      "--topic",
      "hub-item",
      "--id",
      "PJR-AAA1",
      "--from",
      "PJR-E000",
      "--priority",
      "high",
      "--due",
      "2026-12-24",
    ]);
    await addItem(hub, [
      "--type",
      "todo",
      "--title",
      "hub の後続",
      "--topic",
      "hub-next",
      "--id",
      "PJR-DEP1",
      "--depends-on",
      "PJR-AAA1",
    ]);
    await addItem(other, [
      "--type",
      "todo",
      "--title",
      "other の項目",
      "--topic",
      "other-item",
      "--id",
      "PJR-AAA1",
    ]);
    await addItem(other, [
      "--type",
      "todo",
      "--title",
      "よそから来た項目",
      "--topic",
      "inbound",
      "--id",
      "PJR-NB01",
      "--origin-project",
      "prj-0009",
    ]);

    // 作業ツリーの途中の変更（commit していない題の書き換えと新しい個票）は読まない。
    const ticket = join(hub, "docs/prj-0001/project-register/pjr-aaa1-hub-item.md");
    writeFileSync(
      ticket,
      readFileSync(ticket, "utf8").replace("# PJR-AAA1 hub の項目", "# PJR-AAA1 書きかけ"),
    );
    writeFileSync(
      join(hub, "docs/prj-0001/project-register/pjr-w001-draft.md"),
      readFileSync(ticket, "utf8").replaceAll("PJR-AAA1", "PJR-W001"),
    );

    const { code, result } = collect(fixture);
    expect(code).toBe(0);
    expect(
      result.projects.map((entry) => [
        entry.label,
        entry.project_id,
        entry.repository,
        entry.status,
      ]),
    ).toEqual([
      ["prj-0001", "prj-0001", "hub", "read"],
      ["other", "prj-0001", "other", "read"],
    ]);
    expect(result.projects[0].refs).toEqual([
      { ref: "refs/heads/main", commit: git(hub, "rev-parse", "main") },
    ]);

    const rows = itemRows(result);
    expect(rows.map((row) => row.ref)).toEqual([
      "prj-0001:PJR-AAA1",
      "prj-0001:PJR-DEP1",
      "prj-0001:PJR-E000",
      "other:PJR-AAA1",
      "other:PJR-NB01",
    ]);
    const byRef = new Map(rows.map((row) => [row.ref, row]));
    // 同じ ID でも別の行として、それぞれのリポジトリの項目を読む。
    expect(byRef.get("prj-0001:PJR-AAA1")).toMatchObject({
      title: "hub の項目",
      repository: "hub",
      priority: "high",
      due_on: "2026-12-24",
      epic: ["PJR-E000"],
      inbox: { listed: false, origins: [] },
      autopilot: { value: null, by: null, approval_ref: null },
      last_event: { action: "add" },
    });
    expect(byRef.get("other:PJR-AAA1")).toMatchObject({
      title: "other の項目",
      repository: "other",
    });
    // 依存の止まりと受信箱は既存の判定と同じ結果になる。
    expect(byRef.get("prj-0001:PJR-DEP1")?.depends_on).toEqual({
      refs: ["PJR-AAA1"],
      blocked: true,
      reason: "Unfinished depends_on: PJR-AAA1 (open)",
    });
    expect(byRef.get("other:PJR-NB01")?.inbox).toEqual({ listed: true, origins: ["prj-0009"] });
    expect(JSON.stringify(result)).not.toContain("PJR-W001");
    expect(JSON.stringify(result)).not.toContain("書きかけ");

    // --status で絞る。
    expect(itemRows(collect(fixture, { status: "done" }).result)).toEqual([]);
  }, 120_000);

  it("rejects declarations that resolve to the same project twice before reading", () => {
    fixture = createFixture();
    const { hub } = fixture;
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    vi.spyOn(process.stderr, "write").mockReturnValue(true);
    writeConfig(
      hub,
      hubConfig(["prj-0001", "self"], { self: { path: ".", project_id: "prj-0001" } }),
    );
    process.chdir(hub);

    expect(() => runCoordinatorCollect({ project: "prj-0000", format: "json" })).toThrow(
      /"prj-0001" and "self" both resolve to project prj-0001 in repository hub/,
    );

    writeConfig(hub, hubConfig(["prj-0001", "nowhere"]));
    expect(() => runCoordinatorCollect({ project: "prj-0000", format: "json" })).toThrow(
      /coordinator\.manages "nowhere" is neither a project id in projects nor an alias in external_projects/,
    );
  });

  it("reports an unreadable project with its reason and keeps reading the others", async () => {
    fixture = createFixture();
    const { hub } = fixture;
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    await addItem(hub, [
      "--type",
      "todo",
      "--title",
      "hub の項目",
      "--topic",
      "hub-item",
      "--id",
      "PJR-AAA1",
    ]);
    writeConfig(
      hub,
      hubConfig(["prj-0001", "gone", "other"], {
        gone: { path: "../gone", project_id: "prj-0001" },
      }),
    );

    const { code, result } = collect(fixture);

    expect(code).toBe(2);
    const gone = result.rows.find((row) => row.ref === "gone:");
    expect(gone).toMatchObject({
      status: "unreadable",
      project_id: "prj-0001",
      repository: "gone",
    });
    expect(gone && "reason" in gone ? gone.reason : "").toContain(
      'external_projects.gone.path "../gone" does not exist',
    );
    // other は統合ブランチに登録簿がまだ無くても読め、hub の項目も出る。
    expect(result.projects.map((entry) => [entry.label, entry.status])).toEqual([
      ["prj-0001", "read"],
      ["gone", "unreadable"],
      ["other", "read"],
    ]);
    expect(itemRows(result).map((row) => row.ref)).toEqual(["prj-0001:PJR-AAA1"]);
    expect(stderr.mock.calls.flat().join("")).toContain("WARN: gone: (gone) is unreadable");
  }, 120_000);
});
