// 導入から最初の起動までの手順を、小さな一時リポジトリでたどる（PJR-MK71）。
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { Command } from "commander";
import { load } from "js-yaml";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerConfigCommands } from "../../../src/commands/config.js";
import { runInit, type InitOptions } from "../../../src/init/init.js";
import { runOrchestratorBrief, type BriefReport } from "../../../src/orchestrator/brief.js";
import { resolveOrchestratorLaunch } from "../../../src/orchestrator/launch.js";
import { registerRegisterCommands } from "../../../src/register/register.js";
import {
  readDistributedFiles,
  recordMatchingDistributedFiles,
} from "../../../src/shared/distributed-files.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";
import { loadConfig, type SpecDojoConfig } from "../../../src/shared/specdojo-config.js";
import { collectGeneratedDriftCandidates } from "../../../src/update/generated-drift.js";
import { applyDriftCandidate } from "../../../src/update/scaffold-drift.js";

const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/u;
const CONFIG = ".specdojo/specdojo.config.json";
const originalCwd = process.cwd();

let repo: string;
let shown: string[];

beforeEach(() => {
  repo = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-first-run-")));
  git("init", "--quiet");
  writeFileSync(join(repo, "package.json"), '{ "name": "fixture", "private": true }\n');
  process.chdir(repo);
  shown = [];
  const capture = (chunk: string | Uint8Array): boolean => {
    shown.push(String(chunk));
    return true;
  };
  vi.spyOn(process.stdout, "write").mockImplementation(capture);
  vi.spyOn(process.stderr, "write").mockImplementation(capture);
  vi.stubEnv("SPECDOJO_PROJECT", undefined);
  vi.stubEnv("LC_ALL", "en_US.UTF-8");
});

afterEach(() => {
  process.chdir(originalCwd);
  process.exitCode = undefined;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(repo, { recursive: true, force: true });
});

function git(...args: string[]): string {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8", env: gitEnvironment() });
}

function files(): string[] {
  return readdirSync(repo, { recursive: true, encoding: "utf8" })
    .map((path) => path.replaceAll("\\", "/"))
    .filter((path) => !path.startsWith(".git/"))
    .sort();
}

function read(path: string): string {
  return readFileSync(join(repo, path), "utf8");
}

function writeConfig(config: unknown): void {
  mkdirSync(join(repo, ".specdojo"), { recursive: true });
  writeFileSync(join(repo, CONFIG), `${JSON.stringify(config, null, 2)}\n`);
}

function readConfig(): SpecDojoConfig {
  return JSON.parse(read(CONFIG)) as SpecDojoConfig;
}

/** 対話の `init`。言語・provider・ニックネームの順に答える。 */
async function interactiveInit(answers: string[], options: InitOptions = {}): Promise<string[]> {
  const prompts: string[] = [];
  await runInit(options, {
    prompter: {
      async question(prompt) {
        prompts.push(prompt);
        return answers.shift() ?? "";
      },
      close() {},
    },
  });
  return prompts;
}

async function cli(register: (program: Command) => void, ...args: string[]): Promise<void> {
  const program = new Command().exitOverride();
  register(program);
  await program.parseAsync(args, { from: "user" });
}

function rosterNicknames(path: string): string[] {
  const roster = load(read(path)) as { members: { nickname: string }[] };
  return roster.members.map(({ nickname }) => nickname);
}

describe("after the interactive init", () => {
  it("launches the orchestrator without a project", async () => {
    await interactiveInit(["en", "claude", "alice"]);
    expect(readConfig().projects).toEqual({});

    const launch = resolveOrchestratorLaunch({ provider: "claude", providerArgs: ["prompt"] });

    expect(launch).toMatchObject({ command: "claude", args: ["prompt"], cwd: repo });
  });

  it("still rejects a project named explicitly", async () => {
    await interactiveInit(["en", "claude", "alice"]);

    expect(() =>
      resolveOrchestratorLaunch({ provider: "claude", providerArgs: [], project: "prj-0009" }),
    ).toThrow("Unknown project: prj-0009");
  });

  it.each([{}, { exec: true, provider: "claude" }])(
    "completes the empty config with init --project and %j",
    async (options) => {
      await interactiveInit(["en", "claude", "alice"]);

      await runInit({ project: "prj-0001", ...options });

      const { config, userNickname } = loadConfig(repo);
      expect(config).toMatchObject({
        current_project: "prj-0001",
        kata_locale: "en",
        output_locale: "en",
      });
      expect(Object.keys(config!.projects)).toEqual(["prj-0001"]);
      expect(userNickname).toBe("alice");
      expect(
        rosterNicknames("docs/ja/projects/prj-0001/030-project-management/pm-members.yaml"),
      ).toEqual(["alice"]);
      if ("exec" in options) {
        expect(config!.projects["prj-0001"].run?.exec_defaults).toBe(
          ".specdojo/exec-defaults.yaml",
        );
      }

      await cli(
        registerRegisterCommands,
        ...["register", "add", "--project", "prj-0001", "--type", "todo"],
        ...["--title", "Add an FAQ section", "--topic", "add-faq-section"],
      );

      expect(process.exitCode, shown.join("")).toBeUndefined();
      expect(files().some((path) => path.endsWith("-add-faq-section.md"))).toBe(true);
    },
  );

  it("explains the fix when an existing roster lacks the saved nickname", async () => {
    await interactiveInit(["en", "claude", "alice"]);
    const members = "docs/ja/projects/prj-0001/030-project-management";
    mkdirSync(join(repo, members), { recursive: true });
    writeFileSync(
      join(repo, members, "pm-members.yaml"),
      [
        "id: prj-0001:pm-members",
        "type: project",
        "status: draft",
        "title: Roster",
        "rulebook: specdojo:pm-members-rulebook",
        "version: 1",
        "project_id: prj-0001",
        "members:",
        "  - nickname: owner",
        "    display_name: Owner",
        "    email: null",
        "    roles: []",
        "    type: human",
        "",
      ].join("\n"),
    );

    await runInit({ project: "prj-0001", provider: "none" });

    expect(shown.join("")).toContain("npx specdojo config set-user --nickname");
  });
});

async function brief(): Promise<BriefReport> {
  return JSON.parse(await runOrchestratorBrief({ format: "json" })) as BriefReport;
}

function commitAll(message: string): void {
  git("add", ".");
  git("-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-qm", message);
}

/** 段階 2 の案内（PJR-KP46）を確かめ、`sync` を使わないと決めて commit し、起票の案内を返す。 */
async function chooseLocalOnly(projectId: string): Promise<BriefReport> {
  const undecided = await brief();
  expect(undecided.stage.key).toBe("empty-register");
  expect(undecided.next.command).toBe("git remote add origin <url>");

  const config = readConfig();
  config.projects[projectId]!.sync = { enabled: false };
  writeConfig(config);
  commitAll(`chore: work on ${projectId} locally`);
  const decided = await brief();
  expect(decided.stage.key).toBe("empty-register");
  return decided;
}

const LOCAL_CONFIG = ".specdojo/specdojo.local.config.json";

// README と Quick Start の道（PJR-6JDC）。案内の順に進め、案内どおりのコマンドが通ることを確かめる。
describe("following the guidance from init --yes to register add", () => {
  it.each(["ja", "en"])("works on develop in %s", async (locale) => {
    git("symbolic-ref", "HEAD", "refs/heads/develop");
    await runInit({
      yes: true,
      kataLocale: locale,
      provider: "claude",
      exec: true,
      nickname: "taro",
    });

    expect(readConfig().projects["prj-0001"].integration_branch).toBe("develop");
    const steps = shown.join("").split(/^(?:次の手順|Next steps):$/mu)[1];
    expect(steps).toMatch(/ 1\. .*commit.*\n {2}2\. .*npm run orch:opus/u);

    // commit の前に brief を流しても、作れないブランチではなく commit を先に案内する。
    const before = await brief();
    expect(before.cautions).toEqual([]);
    expect(before.stage.key).toBe("no-branch");
    expect(before.next.command).toContain("git commit");

    commitAll("chore: initialize SpecDojo project");
    expect(git("ls-files", LOCAL_CONFIG)).toBe("");
    const after = await chooseLocalOnly("prj-0001");
    expect(after.cautions).toEqual([]);
    expect(after.next.command).toContain("register add --project prj-0001");
    expect(after.next.command).toContain("--by taro");

    await cli(
      registerRegisterCommands,
      ...["register", "add", "--project", "prj-0001", "--type", "todo", "--by", "taro"],
      ...["--title", "Add an FAQ section", "--topic", "add-faq-section"],
    );
    expect(process.exitCode, shown.join("")).toBeUndefined();
    expect((await brief()).stage.key).toBe("operating");
    expect(git("branch", "--format=%(refname:short)").trim()).toBe("develop");
  });

  it("keeps the default integration branch when started on another branch", async () => {
    git("symbolic-ref", "HEAD", "refs/heads/main");
    await runInit({ yes: true, provider: "none" });
    expect(readConfig().projects["prj-0001"].integration_branch).toBeUndefined();
    // 「次の手順」は commit → 統合ブランチ → 起票の順に並ぶ。
    const steps = shown.join("").split(/^次の手順:$/mu)[1];
    expect(steps).toMatch(
      / 1\. .*commit.*\n {2}2\. .*git switch -c project\/prj-0001\/develop main（.*\n {2}3\. /u,
    );
    expect((await brief()).next.command).toContain("git commit");

    commitAll("chore: initialize SpecDojo project");
    const { next } = await brief();
    expect(next.command).toBe("git switch -c project/prj-0001/develop main");
    git(...next.command.split(" ").slice(1));

    expect((await brief()).stage.key).toBe("empty-register");
  });

  // PJR-TNS0: `main` に無い commit に設定があるとき、`main` から分けると設定の無いブランチになる。
  it("branches from the current commit when init ran on a branch outside main", async () => {
    git("symbolic-ref", "HEAD", "refs/heads/main");
    commitAll("chore: initial commit");
    git("switch", "--quiet", "-c", "setup");
    await runInit({ yes: true, provider: "none" });
    const steps = shown.join("").split(/^次の手順:$/mu)[1];
    expect(steps).toMatch(/ 2\. .*: git switch -c project\/prj-0001\/develop（/u);

    commitAll("chore: initialize SpecDojo project");
    const { next } = await brief();
    expect(next.command).toBe("git switch -c project/prj-0001/develop");
    expect(next.message).toContain("from the current commit");
    git(...next.command.split(" ").slice(1), "--quiet");

    expect(existsSync(join(repo, CONFIG))).toBe(true);
    expect((await brief()).stage.key).toBe("empty-register");
  });
});

// main に土台だけを置き、project ごとの統合ブランチを分ける道（PJR-F7A7 の案 B、PJR-CCCY）。
describe("starting on main and branching each project from it", () => {
  const ticket = (topic: string): string[] =>
    git("ls-files")
      .split("\n")
      .filter((path) => path.endsWith(`-${topic}.md`));

  /** brief の案内どおりに project を作り、統合ブランチへ切り替えて、最初の項目を commit する。 */
  async function addProject(projectId: string, topic: string): Promise<void> {
    git("switch", "--quiet", "main");
    await cli(registerConfigCommands, "config", "init", "--project", projectId);
    expect(process.exitCode, shown.join("")).toBeUndefined();

    vi.stubEnv("SPECDOJO_PROJECT", projectId);
    const branch = await brief();
    expect(branch.stage.key).toBe("no-branch");
    expect(branch.next.command).toBe(`git switch -c project/${projectId}/develop main`);
    git(...branch.next.command.split(" ").slice(1), "--quiet");
    commitAll(`chore: add project ${projectId}`);

    const first = await chooseLocalOnly(projectId);
    expect(first.next.command).toContain(`register add --project ${projectId}`);
    await cli(
      registerRegisterCommands,
      ...["register", "add", "--project", projectId, "--type", "todo", "--by", "taro"],
      ...["--title", "Add an FAQ section", "--topic", topic, "--commit"],
    );
    expect(process.exitCode, shown.join("")).toBeUndefined();
    expect((await brief()).stage.key).toBe("operating");
    expect(git("status", "--porcelain")).toBe("");
    expect(ticket(topic)).toHaveLength(1);
  }

  it.each(["ja", "en"])("goes from init to the first item in %s", async (locale) => {
    git("symbolic-ref", "HEAD", "refs/heads/main");
    await interactiveInit([locale, "claude", "taro"]);

    // 土台の commit の前は、作れないブランチではなく、利用者の commit を案内する。
    expect(shown.join("")).toMatch(/ 1\. .*commit/u);
    commitAll("chore: initialize SpecDojo");
    const foundation = git("rev-parse", "main").trim();
    expect((await brief()).stage.key).toBe("unconfigured");

    await addProject("prj-0001", "add-faq-section");
    await addProject("prj-0002", "add-contact-form");

    // main は土台のままで、2 つ目の project は 1 つ目の設定と記録を含まない。
    expect(git("rev-parse", "main").trim()).toBe(foundation);
    expect(git("branch", "--show-current").trim()).toBe("project/prj-0002/develop");
    expect(Object.keys(readConfig().projects)).toEqual(["prj-0002"]);
    expect(ticket("add-faq-section")).toEqual([]);
    expect(git("ls-files", "docs/ja/projects/prj-0001")).toBe("");
    expect(git("merge-base", "project/prj-0001/develop", "project/prj-0002/develop").trim()).toBe(
      foundation,
    );
  });
});

// PJR-8WGR: Dev Container を project より先に作っても、後で作る project の worktree_base と一致させる。
describe("the exec worktree location in the Dev Container files", () => {
  const JSON_PATH = ".devcontainer/devcontainer.json";
  const POST_CREATE = ".devcontainer/post-create.sh";

  /** volume の mount 先と `WORKTREE_DIR`。どちらもコンテナ内のパス。 */
  function locations(): (string | undefined)[] {
    const { mounts } = JSON.parse(read(JSON_PATH)) as { mounts: string[] };
    const volume = mounts.find((mount) => mount.includes("-specdojo-worktrees,"));
    return [
      /target=([^,]+)/u.exec(volume ?? "")?.[1],
      /^WORKTREE_DIR="(.*)"$/mu.exec(read(POST_CREATE))?.[1],
    ];
  }

  function expected(worktreeBase: string): string[] {
    const container = join("/workspaces", basename(dirname(repo)), basename(repo), worktreeBase);
    return [container, container].map((path) => path.replaceAll("\\", "/"));
  }

  async function devcontainerDrift(): Promise<string[]> {
    const record = readDistributedFiles(repo);
    const { candidates, skipped } = await collectGeneratedDriftCandidates({
      repoRoot: repo,
      nextRoot: originalCwd,
      record,
    });
    expect(skipped).toEqual([]);
    return candidates.map(({ entry }) => entry.destinationRelPath);
  }

  const project = "prj-0001";

  it.each<[string, () => Promise<void>]>([
    [
      "config init --project",
      () => cli(registerConfigCommands, "config", "init", "--project", project),
    ],
    ["init --exec --project", () => runInit({ project, exec: true, provider: "claude" })],
  ])("matches a project created later by %s", async (_name, create) => {
    git("symbolic-ref", "HEAD", "refs/heads/main");
    await interactiveInit(["en", "claude", "alice"], { devcontainer: true });
    expect(readConfig().projects).toEqual({});
    const base = `../${basename(repo)}-worktrees`;
    expect(locations()).toEqual(expected(base));
    expect(await devcontainerDrift()).toEqual([]);
    commitAll("chore: initialize SpecDojo");
    git("switch", "--quiet", "-c", `project/${project}/develop`, "main");

    await create();

    expect(process.exitCode, shown.join("")).toBeUndefined();
    expect(readConfig().projects[project].run?.worktree_base).toBe(base);
    expect(locations()).toEqual(expected(base));
    // `update --files-only` と同じ比べ方。brief は違いを distributed-files の注意として示す。
    expect(await devcontainerDrift()).toEqual([]);
    expect((await brief()).cautions.map(({ kind }) => kind)).not.toContain("distributed-files");
  });

  it("explains how to add a provider to an existing container without changing it", async () => {
    const notice = "container settings were not changed";
    await runInit({ yes: true, provider: "claude", devcontainer: true, outputLocale: "en" });
    expect(shown.join("")).not.toContain(notice);
    const before = [JSON_PATH, POST_CREATE].map(read);

    for (const add of [
      () => runInit({ yes: true, provider: "copilot", devcontainer: true }),
      () => runInit({ yes: true, provider: "copilot" }),
      () => cli(registerConfigCommands, "config", "scaffold", "--provider", "copilot"),
    ]) {
      shown.length = 0;
      await add();
      expect(process.exitCode, shown.join("")).toBeUndefined();
      expect(shown.join("").split(notice)).toHaveLength(2);
      expect(shown.join("")).toContain(
        "npx specdojo devcontainer scaffold --force --provider claude,copilot\n",
      );
    }
    expect([JSON_PATH, POST_CREATE].map(read)).toEqual(before);

    shown.length = 0;
    await runInit({ yes: true, provider: "claude", devcontainer: true });
    expect(shown.join("")).not.toContain(notice);
  });

  it("keeps the location of init --yes --devcontainer", async () => {
    await runInit({ yes: true, provider: "claude", devcontainer: true });

    expect(locations()).toEqual(expected(`../${basename(repo)}-worktrees`));
    expect(await devcontainerDrift()).toEqual([]);
  });

  it.each<[string | undefined, string]>([
    ["../wt", "../wt"],
    [undefined, "../worktrees"],
  ])("follows a project whose worktree_base is %s", async (configured, base) => {
    const run = configured ? { worktree_base: configured } : {};
    const settings = { base_path: `docs/ja/projects/${project}`, run };
    writeConfig({ version: 1, current_project: project, projects: { [project]: settings } });

    await runInit({ yes: true, provider: "claude", devcontainer: true });

    expect(locations()).toEqual(expected(base));
    expect(await devcontainerDrift()).toEqual([]);
  });

  it("offers files made by 0.21.0 without a project as unchanged copies", async () => {
    await interactiveInit(["en", "claude", "alice"], { devcontainer: true });
    // 0.21.0 は project が無いとき ../worktrees で作り、その中身を記録した。
    const old = [JSON_PATH, POST_CREATE].map((relPath) => ({
      relPath,
      content: read(relPath).replaceAll(`/${basename(repo)}-worktrees`, "/worktrees"),
    }));
    for (const { relPath, content } of old) writeFileSync(join(repo, relPath), content);
    await recordMatchingDistributedFiles(repo, old, "0.21.0");
    expect(locations()).toEqual(expected("../worktrees"));

    const { candidates } = await collectGeneratedDriftCandidates({
      repoRoot: repo,
      nextRoot: originalCwd,
      record: readDistributedFiles(repo),
    });

    expect(candidates.map((c) => [c.entry.destinationRelPath, c.origin])).toEqual([
      [JSON_PATH, "stale"],
      [POST_CREATE, "stale"],
    ]);
    for (const candidate of candidates) await applyDriftCandidate(candidate);
    await runInit({ project, provider: "none" });
    expect(locations()).toEqual(expected(`../${basename(repo)}-worktrees`));
    expect(await devcontainerDrift()).toEqual([]);
  });
});

describe("the nickname given to a batch init", () => {
  it("keeps the other values of the local config", async () => {
    mkdirSync(join(repo, ".specdojo"));
    const local = { version: 1, sync_worktree_root: join(repo, "sync"), user: { nickname: "old" } };
    writeFileSync(join(repo, LOCAL_CONFIG), JSON.stringify(local));

    await runInit({ yes: true, provider: "none", nickname: "taro" });

    expect(JSON.parse(read(LOCAL_CONFIG))).toEqual({ ...local, user: { nickname: "taro" } });
  });

  it("is not saved when the roster lacks it, and init goes on", async () => {
    await runInit({ yes: true, kataLocale: "en", provider: "none", nickname: "taro" });

    await runInit({ yes: true, provider: "claude", exec: true, nickname: "hanako" });

    expect(loadConfig(repo).userNickname).toBe("taro");
    expect(shown.join("")).toContain('could not save the nickname "hanako"');
    expect(files()).toContain(".specdojo/agent-members.yaml");
  });

  it("is not written by a dry run, nor is the default name saved", async () => {
    await runInit({ yes: true, provider: "none", nickname: "taro", dryRun: true });
    expect(shown.join("")).toContain(LOCAL_CONFIG);
    expect(files()).not.toContain(".specdojo");

    await runInit({ yes: true, provider: "none" });
    expect(files()).not.toContain(LOCAL_CONFIG);
  });
});

describe("with a project in the config", () => {
  const project = {
    base_path: "records/app",
    members_path: "people.yaml",
    project_register_path: "ledger/items",
  };

  it("scaffolds from the configured project and layout", async () => {
    writeConfig({ version: 1, projects: { app: project } });
    const before = read(CONFIG);
    git("symbolic-ref", "HEAD", "refs/heads/develop");

    await runInit({ yes: true, provider: "none", lefthook: true });

    expect(read(CONFIG)).toBe(before);
    expect(files().filter((path) => path.startsWith("docs"))).toEqual([]);
    expect(files()).toContain("records/app/people.yaml");
    expect(files()).toContain("records/app/ledger/items/generated/pjr-index.md");
    expect(read("lefthook.yml")).toContain("register-build:");
    expect(read(".gitignore")).toContain("records/app/**/generated/*");
  });

  it("derives lefthook.yml from the configured paths only", async () => {
    writeConfig({ version: 1, projects: { app: { base_path: "records/app" } } });

    await runInit({ yes: true, provider: "none", lefthook: true });

    expect(read("lefthook.yml")).not.toContain("register-build:");
    expect(files().filter((path) => path.startsWith("records"))).toEqual([]);
  });

  it.each([false, true])(
    "stops before writing for an unknown project (config init: %s)",
    async (completeBootstrap) => {
      writeConfig({ version: 1, output_locale: "en", projects: { app: project } });
      const before = files();

      await expect(
        runInit({ project: "prj-0009", provider: "none", lefthook: true }, { completeBootstrap }),
      ).rejects.toThrow(/prj-0009.*app/su);

      expect(files()).toEqual(before);
    },
  );

  it("stops before writing when the catalog has no configured path", async () => {
    writeConfig({ version: 1, output_locale: "en", projects: { app: project } });
    const before = files();

    await expect(runInit({ yes: true, provider: "none", catalog: "small" })).rejects.toThrow(
      "catalog_path",
    );

    expect(files()).toEqual(before);
  });

  it("stops before writing when the config cannot be read", async () => {
    mkdirSync(join(repo, ".specdojo"));
    writeFileSync(join(repo, CONFIG), "{ broken");
    const before = files();

    await expect(runInit({ yes: true, provider: "none" })).rejects.toThrow(CONFIG);

    expect(files()).toEqual(before);
  });
});

it("continues config init --project after an interruption", async () => {
  writeConfig({ version: 1, projects: {} });
  mkdirSync(join(repo, "docs/ja/projects/prj-0001"), { recursive: true });
  // ディレクトリを作れない場所を置き、名簿の書き出しで止める。
  const blocker = join(repo, "docs/ja/projects/prj-0001/030-project-management");
  writeFileSync(blocker, "");
  const args = ["config", "init", "--project", "prj-0001", "--nickname", "alice"];
  await cli(registerConfigCommands, ...args);
  expect(process.exitCode).toBe(1);
  process.exitCode = undefined;
  rmSync(blocker);

  await cli(registerConfigCommands, ...args);

  expect(Object.keys(loadConfig(repo).config!.projects)).toEqual(["prj-0001"]);
  expect(
    rosterNicknames("docs/ja/projects/prj-0001/030-project-management/pm-members.yaml"),
  ).toEqual(["alice"]);
  expect(
    existsSync(
      join(repo, "docs/ja/projects/prj-0001/controls/project-register/generated/pjr-index.md"),
    ),
  ).toBe(true);
});

it("keeps the line endings that .gitattributes already sets for a file type", async () => {
  writeFileSync(join(repo, ".gitattributes"), "*.sln text eol=crlf\n*.csv -text\n");
  const attributes = (): string => git("check-attr", "text", "eol", "--", "app.sln", "data.csv");
  const before = attributes().split("\n");

  await runInit({ yes: true, provider: "none" });

  const after = attributes().split("\n");
  expect(after).toContain("app.sln: eol: crlf");
  expect(after).toContain("data.csv: text: unset");
  // `-text` のファイルは変換しないため、`eol` は働かない。
  expect(after.filter((line) => !line.startsWith("data.csv: eol"))).toEqual(
    before.filter((line) => !line.startsWith("data.csv: eol")),
  );
  expect(git("check-attr", "eol", "--", "notes.md")).toContain("eol: lf");
});

describe("language", () => {
  it.each([
    { env: { LC_ALL: "ja_JP.UTF-8" }, expected: "ja" },
    { env: { LC_ALL: "", LC_MESSAGES: "ja_JP.UTF-8", LANG: "en_US.UTF-8" }, expected: "ja" },
    { env: { LC_ALL: "", LC_MESSAGES: "", LANG: "ja_JP.UTF-8" }, expected: "ja" },
    { env: { LC_ALL: "C", LC_MESSAGES: "", LANG: "ja_JP.UTF-8" }, expected: "en" },
    { env: { LC_ALL: "", LC_MESSAGES: "", LANG: "" }, expected: "en" },
  ])("asks for the language first with the default from $env", async ({ env, expected }) => {
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);

    const prompts = await interactiveInit(["", "codex", "alice"]);

    expect(prompts).toHaveLength(3);
    expect(prompts[0]).toContain(`(ja / en) [${expected}]`);
    expect(prompts.slice(1).some((prompt) => JAPANESE_RE.test(prompt))).toBe(expected === "ja");
    const { kata_locale: kata = "ja", output_locale: output = "ja" } = readConfig();
    expect([kata, output]).toEqual([expected, expected]);
  });

  it("asks the later questions and shows the screen in the answered language", async () => {
    const prompts = await interactiveInit(["fr", "ja", "unknown", "codex", "alice"]);

    expect(prompts).toHaveLength(5);
    expect(prompts.slice(2).every((prompt) => JAPANESE_RE.test(prompt))).toBe(true);
    const sentences = shown
      .join("")
      .split("\n")
      .filter((line) => /[a-z] [a-z]+ [a-z]/u.test(line) && !JAPANESE_RE.test(line));
    // 言語を答えるまでは端末の言語（ここでは英語）で聞き直す。
    expect(sentences.filter((line) => !line.includes("git "))).toEqual(["Answer ja or en: fr"]);
  });

  it("does not ask with --kata-locale, or when a config already exists", async () => {
    expect(await interactiveInit(["codex", "alice"], { kataLocale: "en" })).toHaveLength(2);
    expect(await interactiveInit(["codex", "alice"])).toHaveLength(2);
    expect(readConfig()).toMatchObject({ kata_locale: "en", output_locale: "en" });
  });

  it("uses Japanese with --yes whatever the environment is", async () => {
    await runInit({ yes: true, provider: "none" });

    expect(readConfig().kata_locale).toBe("ja");
    expect(shown.join("")).toMatch(JAPANESE_RE);
  });

  it("leaves no Japanese on the screen and in the files of an English setup", async () => {
    await runInit({
      yes: true,
      kataLocale: "en",
      provider: "claude,codex,opencode,copilot,antigravity",
      exec: true,
      catalog: "small",
      devcontainer: true,
      devcontainerPreset: "full",
      lefthook: true,
      githubActions: true,
      slidev: true,
    });
    await runInit({ yes: true, provider: "none", tmux: true });

    expect(
      shown
        .join("")
        .split("\n")
        .filter((line) => JAPANESE_RE.test(line)),
    ).toEqual([]);
    // agent と skill への指示は日本語を正本とし、会話と記録の言語は output_locale で選ぶ。
    const instructions = /(?:^|\/)(?:agents|skills)\/|\/orchestrator\.md$/u;
    const japanese = files()
      .filter((path) => /\.[a-z.]+$|\.git/u.test(path) && !instructions.test(path))
      .filter((path) => JAPANESE_RE.test(readIfFile(path)));
    expect(japanese).toEqual([]);
  });

  it.each(["ja", "en"])("points to published documents in %s", async (locale) => {
    await runInit({
      yes: true,
      kataLocale: locale,
      provider: "none",
      devcontainer: true,
      lefthook: true,
      slidev: true,
    });
    await runInit({ yes: true, provider: "none", slidev: true });
    const text = shown.join("");

    expect(text).not.toMatch(
      /(?<!specdojo\.org\/)docs\/(?:ja|en)\/specdojo\/(?:guides|references)/u,
    );
    const urls = [...text.matchAll(/https:\/\/docs\.specdojo\.org\/(\S+?)\.html/gu)];
    expect(urls.map(([, path]) => path)).toEqual(
      expect.arrayContaining([
        `${locale}/specdojo/guides/quick-start-guide`,
        `${locale}/specdojo/guides/remote-host-development-guide`,
        `${locale}/specdojo/guides/kata-guide`,
      ]),
    );
    for (const [, path] of urls) {
      expect(existsSync(join(originalCwd, "docs", `${path}.md`)), path).toBe(true);
    }
  });
});

function readIfFile(path: string): string {
  try {
    return read(path);
  } catch {
    return "";
  }
}
