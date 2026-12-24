import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configDoctorChecks, noticeDoctorChecks } from "../../../src/doctor/doctor.js";
import {
  applyNotices,
  describeBeforeUpdateNotices,
  evaluateRepositoryNotices,
  evaluateRepositoryNoticesWithConfig,
  formatNoticeList,
  registerNoticeCommands,
  type NoticeSource,
} from "../../../src/notice/command.js";
import { gitEnvironment } from "../../../src/shared/git.js";

const sourceRoot = resolve(import.meta.dirname, "../../..");
const source: NoticeSource = { packageRoot: sourceRoot, version: "0.15.0" };
const LEGACY_REGISTER = "docs/legacy/controls/project-register";
const NOTICE_ID = "records-migration-0-15";

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(`${args.join(" ")}: ${result.stdout}\n${result.stderr}`);
  return result.stdout.trimEnd();
}

function write(path: string, value: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, value, "utf8");
}

describe("notice apply with legacy run records", () => {
  const originalCwd = process.cwd();
  let parent: string;
  let repo: string;
  let output: string[];

  function tickets(): string[] {
    const directory = join(repo, LEGACY_REGISTER);
    return existsSync(directory)
      ? readdirSync(directory)
          .filter((file) => /^pjr-.*\.md$/u.test(file) && file !== "pjr-index.md")
          .sort()
      : [];
  }

  function setup(legacySync = false): void {
    write(
      join(repo, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: "legacy",
        projects: {
          legacy: {
            base_path: "docs/legacy",
            project_register_path: "controls/project-register",
            execution_path: "execution",
            ...(legacySync ? { sync: { enabled: true } } : {}),
          },
          fresh: {
            base_path: "docs/fresh",
            project_register_path: "controls/project-register",
            execution_path: "execution",
          },
        },
      }),
    );
    // 日本語版だけを置くと、en でも利用リポジトリの日本語版が package の英語版より優先される。
    for (const templates of ["docs/ja/specdojo/templates", "docs/en/specdojo/templates"]) {
      cpSync(join(sourceRoot, templates), join(repo, templates), { recursive: true });
    }
    write(
      join(repo, "docs/legacy/execution/exec/plans/xep-pjr-ab12-20261101t000000z-plan.md"),
      "---\nspecdojo:\n  task_id: PJR-AB12\n---\n\n# plan\n",
    );
    write(join(repo, "docs/fresh/execution/runs/.gitkeep"), "");
    write(join(repo, ".gitignore"), "**/generated/\n**/exec/.locks/\nnode_modules/\n");
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: initial repository");
  }

  beforeEach(() => {
    parent = mkdtempSync(join(tmpdir(), "specdojo-notice-apply-"));
    repo = join(parent, "repo");
    mkdirSync(repo);
    git(repo, "init", "-b", "main");
    process.chdir(repo);
    output = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });
    vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });
  });

  afterEach(() => {
    process.chdir(originalCwd);
    vi.restoreAllMocks();
    process.exitCode = undefined;
    rmSync(parent, { recursive: true, force: true });
  });

  it("shows the notice only for the project with legacy records", () => {
    setup();

    const evaluations = evaluateRepositoryNotices(repo, source);

    expect(formatNoticeList(evaluations, false)).toBe(
      `legacy  ${NOTICE_ID}  実行記録を 0.15.0 の置き場と名前へ移す  (applies; not filed yet)\n`,
    );
    expect(noticeDoctorChecks(evaluations).map((check) => check.name)).toEqual(["notice legacy"]);
  });

  it("previews the item with --dry-run without writing the register", async () => {
    setup();

    const filed = await applyNotices(repo, source, { project: "legacy", dryRun: true });

    expect(filed.map(({ notice }) => notice.id)).toEqual([NOTICE_ID]);
    expect(tickets()).toEqual([]);
    const text = output.join("");
    expect(text).toContain(`Would file 1 migration notice(s) for legacy:`);
    expect(text).toContain(`\`notice:${NOTICE_ID}\``);
    expect(text).toContain(
      "node node_modules/specdojo/dist/migrations/migrate-records.js --project legacy --dry-run",
    );
    expect(process.exitCode).toBeUndefined();
  });

  it("files the notice once and does not file it again", async () => {
    setup();

    await applyNotices(repo, source, { project: "legacy" });

    const [ticket] = tickets();
    expect(ticket).toMatch(/^pjr-[a-z0-9]{4}-notice-records-migration-0-15\.md$/u);
    const content = readFileSync(join(repo, LEGACY_REGISTER, ticket as string), "utf8");
    expect(content).toContain(`\`notice:${NOTICE_ID}\``);
    expect(content).toContain(
      "`npx specdojo exec validate --project legacy --records-only` が通る。",
    );
    expect(process.exitCode).toBeUndefined();

    output.length = 0;
    const second = await applyNotices(repo, source, { project: "legacy" });

    expect(second).toEqual([]);
    expect(output.join("")).toContain("No migration notices to file for legacy.");
    expect(tickets()).toEqual([ticket]);
    expect(noticeDoctorChecks(evaluateRepositoryNotices(repo, source))).toEqual([]);
  });

  it("files the notice with English fixed text when output_locale is en", async () => {
    setup();
    const configPath = join(repo, ".specdojo/specdojo.config.json");
    const config = JSON.parse(readFileSync(configPath, "utf8")) as object;
    write(configPath, JSON.stringify({ ...config, output_locale: "en" }));

    await applyNotices(repo, source, { project: "legacy" });

    const [ticket] = tickets();
    const content = readFileSync(join(repo, LEGACY_REGISTER, ticket as string), "utf8");
    expect(content).toContain(
      `Filed from the specdojo 0.15.0 migration notice \`notice:${NOTICE_ID}\``,
    );
    // 英語の雛形の章へ、英語の列の表を入れる。雛形の仮の行は残さない。
    expect(content).toMatch(
      /## \d+\. Work items\n\n\| No +\| Work +\| Owner \| State \| Notes \|/u,
    );
    expect(content).toMatch(/## \d+\. Done criteria\n\n- (?!_TODO_)/u);
    expect(await applyNotices(repo, source, { project: "legacy" })).toEqual([]);
  });

  it("files nothing for a project the notice does not apply to", async () => {
    setup();

    const filed = await applyNotices(repo, source, { project: "fresh" });

    expect(filed).toEqual([]);
    expect(existsSync(join(repo, "docs/fresh/controls/project-register"))).toBe(false);
    expect(output.join("")).toContain("No migration notices to file for fresh.");
  });

  it("treats a ticket that exists only on the sync register branch as filed", () => {
    setup(true);
    git(repo, "checkout", "-b", "project/legacy/sync/register");
    write(
      join(repo, LEGACY_REGISTER, "pjr-cd34-notice-records-migration-0-15.md"),
      "- specdojo 0.15.0 の移行のお知らせ `notice:records-migration-0-15` から起票した\n",
    );
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: file the notice on the sync branch");
    git(repo, "checkout", "main");

    const evaluations = evaluateRepositoryNotices(repo, source, "legacy");

    expect(
      evaluations.filter(({ notice }) => notice.id === NOTICE_ID).map(({ state }) => state),
    ).toEqual(["filed"]);
  });

  it("treats a ticket fetched only into the remote-tracking sync branch as filed", () => {
    setup(true);
    git(repo, "checkout", "-b", "work");
    write(
      join(repo, LEGACY_REGISTER, "pjr-ef56-notice-records-migration-0-15.md"),
      "- specdojo 0.15.0 の移行のお知らせ `notice:records-migration-0-15` から起票した\n",
    );
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: file the notice on another clone");
    git(repo, "update-ref", "refs/remotes/origin/project/legacy/sync/register", "HEAD");
    git(repo, "checkout", "main");
    git(repo, "branch", "-D", "work");

    const evaluations = evaluateRepositoryNotices(repo, source, "legacy");

    expect(
      evaluations.filter(({ notice }) => notice.id === NOTICE_ID).map(({ state }) => state),
    ).toEqual(["filed"]);
  });
});

describe("notices for the settings removed in 0.19.0", () => {
  const originalCwd = process.cwd();
  const current: NoticeSource = { packageRoot: sourceRoot, version: "0.19.0" };
  let repo: string;

  function writeConfig(projects: Record<string, unknown>): void {
    write(join(repo, ".specdojo/specdojo.config.json"), JSON.stringify({ version: 1, projects }));
  }

  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), "specdojo-notice-0-19-"));
    git(repo, "init", "-b", "main");
    process.chdir(repo);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    vi.restoreAllMocks();
    process.exitCode = undefined;
    rmSync(repo, { recursive: true, force: true });
  });

  it("shows the register_sync notice only for that project even though the config stops", () => {
    writeConfig({
      old: { base_path: "docs/old", register_sync: { enabled: true } },
      fresh: { base_path: "docs/fresh", sync: { enabled: true } },
    });

    const { evaluations, configError } = evaluateRepositoryNoticesWithConfig(repo, current);

    expect(formatNoticeList(evaluations, false)).toBe(
      "old  register-sync-removal-0-19  設定の register_sync を sync へ移す  (applies; not filed yet)\n",
    );
    expect(configError?.message).toContain("projects.old.register_sync was removed");
    expect(configDoctorChecks(configError)).toEqual([
      expect.objectContaining({ name: "config", status: "missing" }),
    ]);
  });

  it("describes the register_sync migration to finish before installing 0.19.0", () => {
    writeConfig({
      old: { base_path: "docs/old", register_sync: { enabled: true } },
      fresh: { base_path: "docs/fresh", sync: { enabled: true } },
    });

    const text = describeBeforeUpdateNotices(repo, sourceRoot, "0.18.0", "0.19.0");

    expect(text).toContain("Migrations to finish with specdojo 0.18.0 before installing 0.19.0:");
    expect(text).toContain(
      "== old: register-sync-removal-0-19 — 設定の register_sync を sync へ移す",
    );
    expect(text).toContain("npx specdojo register branch-merge --project old");
    expect(text).not.toContain("== fresh:");
    // 0.19.0 から上げるとき、移し終えたとき、agent の設定（入れた後に移せる）では止めない。
    expect(describeBeforeUpdateNotices(repo, sourceRoot, "0.19.0", "0.19.1")).toBe("");
    write(join(repo, ".specdojo/exec-agent.yaml"), "max_concurrency: 1\n");
    writeConfig({ old: { base_path: "docs/old", sync: { enabled: true } } });
    expect(describeBeforeUpdateNotices(repo, sourceRoot, "0.18.0", "0.19.0")).toBe("");
  });

  it("lists the notice and the cause with notice list, and fails", async () => {
    writeConfig({ old: { base_path: "docs/old", register_sync: { enabled: true } } });
    const output: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });
    vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });

    const program = new Command().exitOverride();
    registerNoticeCommands(program);
    // The running package may still be older than the notice's range, so list every notice.
    await program.parseAsync(["notice", "list", "--all"], { from: "user" });

    const text = output.join("");
    expect(text).toContain("old  register-sync-removal-0-19");
    expect(text).toContain('Replace it with "sync": {"enabled":true}');
    expect(text).toContain("register-operation-guide");
    expect(process.exitCode).toBe(1);
  });

  it("shows the agent settings notice only while .specdojo/exec-agent.yaml exists", () => {
    writeConfig({ app: { base_path: "docs/app" } });
    const pending = () =>
      evaluateRepositoryNotices(repo, current)
        .filter(({ state }) => state === "pending")
        .map(({ notice }) => notice.id);

    expect(pending()).toEqual([]);
    write(join(repo, ".specdojo/exec-agent.yaml"), "max_concurrency: 1\n");
    expect(pending()).toEqual(["legacy-agent-settings-0-19"]);
  });
});
