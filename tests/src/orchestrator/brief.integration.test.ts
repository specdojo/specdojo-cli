import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerOrchestratorBriefCommand } from "../../../src/commands/orchestrator-brief.js";
import type { BriefReport } from "../../../src/orchestrator/brief.js";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { gitEnvironment } from "../../../src/shared/git.js";
import { buildValidator, formatErrors } from "../../helpers/schema.js";

// PJR-EW25: 空のリポジトリから、設定・統合ブランチ・登録簿の項目を順に足し、
// `orchestrator brief` の段階が 0→1→2→3 と進むことを CLI の経路で確かめる。
// あわせて、brief が作業ツリー・ブランチを変えないことを各段で確かめる。

const PROJECT = "sample";
const DEVELOP = `project/${PROJECT}/develop`;
const validate = buildValidator("docs/specdojo/schemas/v1/orchestrator-brief.schema.yaml");

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(`${args.join(" ")}: ${result.stdout}\n${result.stderr}`);
  return result.stdout.trimEnd();
}

function write(path: string, value: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, value);
}

describe("orchestrator brief from an empty repository", () => {
  const originalCwd = process.cwd();
  const sourceRoot = resolve(originalCwd);
  const originalProject = process.env.SPECDOJO_PROJECT;
  let parent: string | undefined;

  afterEach(() => {
    process.chdir(originalCwd);
    if (parent) rmSync(parent, { recursive: true, force: true });
    parent = undefined;
    if (originalProject === undefined) delete process.env.SPECDOJO_PROJECT;
    else process.env.SPECDOJO_PROJECT = originalProject;
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  function snapshot(repo: string): string {
    return [
      git(repo, "status", "--porcelain", "--ignored", "--untracked-files=all"),
      git(repo, "for-each-ref", "--format=%(refname) %(objectname)"),
    ].join("\n--\n");
  }

  async function brief(repo: string, format: "json" | "text" = "json"): Promise<string> {
    const before = snapshot(repo);
    const stdout: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk: string | Uint8Array) => {
      stdout.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
      return true;
    });
    vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const program = new Command().exitOverride();
    registerOrchestratorBriefCommand(program.command("orchestrator"));
    await program.parseAsync(["orchestrator", "brief", "--format", format], { from: "user" });
    vi.restoreAllMocks();
    expect(process.exitCode ?? 0).toBe(0);
    expect(snapshot(repo)).toBe(before);
    return stdout.join("");
  }

  async function briefJson(repo: string): Promise<BriefReport> {
    const report = JSON.parse(await brief(repo)) as BriefReport;
    expect(validate(report), formatErrors(validate.errors)).toBe(true);
    return report;
  }

  async function register(...args: string[]): Promise<void> {
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const program = new Command().exitOverride();
    registerRegisterCommands(program);
    await program.parseAsync(["register", ...args], { from: "user" });
    vi.restoreAllMocks();
    expect(process.exitCode ?? 0).toBe(0);
  }

  /** 設定の `sync` を書き換えて brief を流し、段階 2 の次の一手のコマンドを確かめる。 */
  async function expectNextForSync(
    repo: string,
    sync: Record<string, unknown> | undefined,
    command: string,
  ): Promise<void> {
    const path = join(repo, ".specdojo/specdojo.config.json");
    const config = JSON.parse(readFileSync(path, "utf8")) as {
      projects: Record<string, Record<string, unknown>>;
    };
    if (sync) config.projects[PROJECT]!.sync = sync;
    else delete config.projects[PROJECT]!.sync;
    write(path, `${JSON.stringify(config)}\n`);
    const report = await briefJson(repo);
    expect(report.stage.number).toBe(2);
    expect(report.next.command.startsWith(command), report.next.command).toBe(true);
  }

  it("advances from stage 0 to 3 as the config, branch and first item are added", async () => {
    delete process.env.SPECDOJO_PROJECT;
    parent = mkdtempSync(join(tmpdir(), "specdojo-brief-"));
    const repo = join(parent, "repo");
    mkdirSync(repo);
    git(repo, "init", "-b", "main");
    write(join(repo, ".gitignore"), "**/generated/\n**/exec/.locks/\nnode_modules/\n");
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: initial repository");
    process.chdir(repo);

    // 段階 0: 設定が無い。
    const stage0 = await briefJson(repo);
    expect(stage0.stage).toMatchObject({ number: 0, key: "unconfigured" });
    expect(stage0.project).toBeNull();
    expect(stage0.next.command).toBe("npx specdojo init --project <project-id> --name <name>");
    expect(await brief(repo, "text")).toContain("stage: 0 unconfigured");

    // 段階 1: 設定に project があるが、統合ブランチが無い。
    write(
      join(repo, ".specdojo/specdojo.config.json"),
      `${JSON.stringify({
        version: 1,
        current_project: PROJECT,
        projects: {
          [PROJECT]: {
            base_path: "docs/sample",
            project_register_path: "controls/project-register",
            execution_path: "execution",
          },
        },
      })}\n`,
    );
    cpSync(
      join(sourceRoot, "docs/ja/specdojo/templates"),
      join(repo, "docs/ja/specdojo/templates"),
      { recursive: true },
    );
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: add config");
    const stage1 = await briefJson(repo);
    expect(stage1.project).toBe(PROJECT);
    expect(stage1.stage).toMatchObject({ number: 1, key: "no-branch" });
    expect(stage1.next.command).toBe(`git switch -c ${DEVELOP} main`);

    // 段階 2: 統合ブランチができたが、登録簿が無い・空。
    git(repo, ...stage1.next.command.split(" ").slice(1));
    const stage2 = await briefJson(repo);
    expect(stage2.stage).toMatchObject({ number: 2, key: "empty-register" });
    expect(stage2.next.command).toBe(`npx specdojo register scaffold --project ${PROJECT}`);

    await register("scaffold", "--project", PROJECT);
    const stage2Scaffolded = await briefJson(repo);
    expect(stage2Scaffolded.stage.number).toBe(2);
    // `sync` をまだ決めていないため、起票より先に準備を案内する。
    expect(stage2Scaffolded.next.command).toBe("git remote add origin <url>");
    await expectNextForSync(repo, { enabled: false }, "npx specdojo register add");

    // 段階 3: 最初の項目を起票した。
    await register("add", "--project", PROJECT, "--type", "todo", "--title", "最初の作業");
    const stage3 = await briefJson(repo);
    expect(stage3.stage).toMatchObject({ number: 3, key: "operating" });
    // 手元の設定にニックネームが無いため、注意の先頭が次の一手になる。
    expect(stage3.cautions.map((caution) => caution.kind)).toContain("missing-nickname");
    expect(stage3.next).toMatchObject({ source: "caution", kind: stage3.cautions[0]!.kind });
    // `register changes` のカーソル（Git 共通ディレクトリの下）も作らない。
    expect(existsSync(join(repo, ".git", "specdojo", "register-changes"))).toBe(false);
  });

  // PJR-KP46: 登録簿が空のとき、リモートと専用ブランチの有無を通信せずに読む。
  it("guides the sync preparation from the local refs while the register is empty", async () => {
    delete process.env.SPECDOJO_PROJECT;
    parent = mkdtempSync(join(tmpdir(), "specdojo-brief-sync-"));
    const repo = join(parent, "repo");
    mkdirSync(repo);
    git(repo, "init", "-b", DEVELOP);
    write(join(repo, "docs/sample/controls/project-register/.gitkeep"), "");
    write(
      join(repo, ".specdojo/specdojo.config.json"),
      `${JSON.stringify({
        version: 1,
        projects: {
          [PROJECT]: {
            base_path: "docs/sample",
            project_register_path: "controls/project-register",
          },
        },
      })}\n`,
    );
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: initial repository");
    process.chdir(repo);
    const enabled = { enabled: true };

    await expectNextForSync(repo, undefined, "git remote add origin <url>");
    await expectNextForSync(repo, enabled, "git remote add origin <url>");

    // 届かない URL でも結果が出るので、通信していないことも分かる。
    git(repo, "remote", "add", "origin", join(parent, "missing.git"));
    await expectNextForSync(repo, undefined, "npx specdojo config show");
    await expectNextForSync(repo, enabled, "npx specdojo register branch-push");
    await expectNextForSync(repo, { ...enabled, remote: "other" }, "git remote add other <url>");

    const syncBranch = `project/${PROJECT}/sync/register`;
    git(repo, "update-ref", `refs/remotes/origin/${syncBranch}`, "HEAD");
    await expectNextForSync(repo, enabled, "npx specdojo register add");
    git(repo, "update-ref", "-d", `refs/remotes/origin/${syncBranch}`);
    git(repo, "branch", syncBranch);
    await expectNextForSync(repo, enabled, "npx specdojo register add");
  });

  // PJR-Q29S: 起票した項目が、まだ取り込んでいない専用ブランチにだけある。
  it("counts the items on the register sync branch before they are merged", async () => {
    delete process.env.SPECDOJO_PROJECT;
    parent = mkdtempSync(join(tmpdir(), "specdojo-brief-unmerged-"));
    const repo = join(parent, "repo");
    const registerDir = "docs/sample/controls/project-register";
    const syncBranch = `project/${PROJECT}/sync/register`;
    mkdirSync(repo);
    git(repo, "init", "-b", DEVELOP);
    write(join(repo, registerDir, ".gitkeep"), "");
    const writeConfig = (enabled: boolean): void =>
      write(
        join(repo, ".specdojo/specdojo.config.json"),
        `${JSON.stringify({
          version: 1,
          projects: {
            [PROJECT]: {
              base_path: "docs/sample",
              project_register_path: "controls/project-register",
              sync: { enabled },
            },
          },
        })}\n`,
      );
    writeConfig(true);
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: initial repository");
    git(repo, "remote", "add", "origin", join(parent, "missing.git"));
    git(repo, "branch", syncBranch);
    process.chdir(repo);

    // 専用ブランチはあるが、項目は無い。
    expect((await briefJson(repo)).stage.number).toBe(2);

    git(repo, "switch", syncBranch);
    write(
      join(repo, registerDir, "pjr-ab12-first.md"),
      "---\nspecdojo:\n  id: sample:pjr-ab12-first\n  type: project\n  status: draft\n" +
        "  item_type: todo\n  item_status: open\n  priority: medium\n---\n\n# PJR-AB12 first\n",
    );
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: first item");
    git(repo, "switch", DEVELOP);
    const unmerged = await briefJson(repo);
    expect(unmerged.stage).toMatchObject({ number: 3, key: "operating" });
    expect(unmerged.next.source).toBe("caution");
    expect(unmerged.cautions.map(({ kind }) => kind)).toContain("missing-exec-settings");

    // リモート追跡だけにある項目も数える。
    git(repo, "update-ref", `refs/remotes/origin/${syncBranch}`, syncBranch);
    git(repo, "branch", "-D", syncBranch);
    expect((await briefJson(repo)).stage.number).toBe(3);

    // `sync` が無効なら、残っている専用ブランチを見ない。
    writeConfig(false);
    expect((await briefJson(repo)).stage.number).toBe(2);

    // tree を読めない ref は無いものとして続ける。
    writeConfig(true);
    const missingTree = "1".repeat(40);
    const broken = spawnSync("git", ["hash-object", "-t", "commit", "-w", "--stdin"], {
      cwd: repo,
      encoding: "utf8",
      env: gitEnvironment(),
      input: `tree ${missingTree}\nauthor a <a@example.com> 0 +0000\ncommitter a <a@example.com> 0 +0000\n\nbroken\n`,
    }).stdout.trim();
    git(repo, "update-ref", `refs/remotes/origin/${syncBranch}`, broken);
    expect((await briefJson(repo)).stage.number).toBe(2);
  });

  // PJR-TNS0: 0.21.0 の `develop` で `init` した環境（`integration_branch` の設定が無い）。
  it("branches from the current commit when the config is not in main", async () => {
    delete process.env.SPECDOJO_PROJECT;
    parent = mkdtempSync(join(tmpdir(), "specdojo-brief-develop-"));
    const repo = join(parent, "repo");
    mkdirSync(repo);
    git(repo, "init", "-b", "main");
    write(join(repo, "README.md"), "# sample\n");
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: initial repository");
    git(repo, "switch", "-c", "develop");
    const configPath = join(repo, ".specdojo/specdojo.config.json");
    write(
      configPath,
      `${JSON.stringify({ version: 1, projects: { [PROJECT]: { base_path: "docs/sample" } } })}\n`,
    );
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: init on develop");
    process.chdir(repo);

    const report = await briefJson(repo);

    expect(report.stage).toMatchObject({ number: 1, key: "no-branch" });
    expect(report.next.command).toBe(`git switch -c ${DEVELOP}`);
    git(repo, ...report.next.command.split(" ").slice(1));
    expect(existsSync(configPath)).toBe(true);
    expect((await briefJson(repo)).stage.number).toBe(2);

    // `main` へ取り込んだ後は、今の commit が `main` に含まれるため `main` を起点にする。
    git(repo, "switch", "main");
    git(repo, "merge", "--ff-only", DEVELOP);
    git(repo, "switch", "-c", "topic");
    git(repo, "branch", "-D", DEVELOP);
    expect((await briefJson(repo)).next.command).toBe(`git switch -c ${DEVELOP} main`);
  });

  it("treats a remote-tracking integration branch as present", async () => {
    delete process.env.SPECDOJO_PROJECT;
    parent = mkdtempSync(join(tmpdir(), "specdojo-brief-remote-"));
    const repo = join(parent, "repo");
    const remote = join(parent, "remote.git");
    mkdirSync(repo);
    git(parent, "init", "--bare", remote);
    git(repo, "init", "-b", "main");
    write(
      join(repo, ".specdojo/specdojo.config.json"),
      `${JSON.stringify({ version: 1, projects: { [PROJECT]: { base_path: "docs/sample" } } })}\n`,
    );
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: initial repository");
    git(repo, "remote", "add", "origin", remote);
    git(repo, "push", "origin", `main:${DEVELOP}`);
    git(repo, "fetch", "origin");
    process.chdir(repo);

    const report = await briefJson(repo);

    // ブランチはリモート追跡にだけあり、登録簿は未設定のため段階 2。
    expect(report.stage).toMatchObject({ number: 2, key: "empty-register" });
    expect(report.next.message).toContain("project_register_path");
  });

  it("returns stage 0 with the error caution when the config cannot be loaded", async () => {
    delete process.env.SPECDOJO_PROJECT;
    parent = mkdtempSync(join(tmpdir(), "specdojo-brief-broken-"));
    const repo = join(parent, "repo");
    mkdirSync(repo);
    git(repo, "init", "-b", DEVELOP);
    write(
      join(repo, ".specdojo/specdojo.config.json"),
      `${JSON.stringify({
        version: 1,
        projects: { [PROJECT]: { register_sync: { enabled: true } } },
      })}\n`,
    );
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: legacy config");
    process.chdir(repo);

    const report = await briefJson(repo);

    expect(report.stage.number).toBe(0);
    expect(report.cautions[0]).toMatchObject({
      kind: "config-error",
      command: "npx specdojo doctor",
    });
    expect(report.cautions[0]!.message).toContain("register_sync");
    expect(report.next.command).toBe("npx specdojo doctor");
  });
});
