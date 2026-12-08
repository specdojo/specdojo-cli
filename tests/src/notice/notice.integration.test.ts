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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { noticeDoctorChecks } from "../../../src/doctor/doctor.js";
import {
  applyNotices,
  evaluateRepositoryNotices,
  formatNoticeList,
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
    cpSync(
      join(sourceRoot, "docs/ja/specdojo/templates"),
      join(repo, "docs/ja/specdojo/templates"),
      {
        recursive: true,
      },
    );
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

    expect(evaluations.map(({ state }) => state)).toEqual(["filed"]);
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

    expect(evaluations.map(({ state }) => state)).toEqual(["filed"]);
  });
});
