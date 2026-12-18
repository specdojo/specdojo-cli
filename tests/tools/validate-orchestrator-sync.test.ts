import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { gitEnvironment } from "../../src/shared/git-environment.js";

type Wrapper = { path: string; format: "markdown" | "toml" | "raw" };
type SkillCopy = { source: string; path: string };
type ValidateOrchestratorSync = (rootDir: string) => Array<{
  path: string;
  line: number;
  offset: number;
  kind?: string;
}>;
type RunValidateOrchestratorSync = (options: {
  rootDir: string;
  report: (message: string) => void;
  confirm: (message: string) => void;
}) => number;
type RunGenerateOrchestratorWrappers = (options: {
  rootDir: string;
  report?: (message: string) => void;
  confirm?: (message: string) => void;
  stage?: boolean;
  stagePaths?: (rootDir: string, paths: string[]) => void;
}) => number;

let orchestratorSource: string;
let orchestratorWrappers: Wrapper[];
let listSkillCopies: (rootDir: string) => SkillCopy[];
let generateOrchestratorWrappers: (rootDir: string) => string[];
let validateOrchestratorSync: ValidateOrchestratorSync;
let runValidateOrchestratorSync: RunValidateOrchestratorSync;
let runGenerateOrchestratorWrappers: RunGenerateOrchestratorWrappers;
const temporaryDirectories: string[] = [];

beforeAll(async () => {
  const moduleUrl = pathToFileURL(path.resolve("tools/validate-orchestrator-sync.mjs")).href;
  const entryModule = (await import(moduleUrl)) as {
    ORCHESTRATOR_SOURCE: string;
    ORCHESTRATOR_WRAPPERS: Wrapper[];
    listSkillCopies: (rootDir: string) => SkillCopy[];
    validateOrchestratorSync: ValidateOrchestratorSync;
    runValidateOrchestratorSync: RunValidateOrchestratorSync;
  };
  orchestratorSource = entryModule.ORCHESTRATOR_SOURCE;
  orchestratorWrappers = entryModule.ORCHESTRATOR_WRAPPERS;
  listSkillCopies = entryModule.listSkillCopies;
  validateOrchestratorSync = entryModule.validateOrchestratorSync;
  runValidateOrchestratorSync = entryModule.runValidateOrchestratorSync;
  const generatorUrl = pathToFileURL(path.resolve("tools/generate-orchestrator-wrappers.mjs")).href;
  const generatorModule = (await import(generatorUrl)) as {
    generateOrchestratorWrappers: (rootDir: string) => string[];
    runGenerateOrchestratorWrappers: RunGenerateOrchestratorWrappers;
  };
  generateOrchestratorWrappers = generatorModule.generateOrchestratorWrappers;
  runGenerateOrchestratorWrappers = generatorModule.runGenerateOrchestratorWrappers;
});

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true })),
  );
});

// raw は本文をそのまま持つ形式で、codex のようにファイル定義 agent を使わない provider 向け。
function wrapperFixtureContent(wrapper: Wrapper, body: string): string {
  if (wrapper.format === "raw") return body;
  if (wrapper.format === "markdown") return `---\nname: fixture\n---\n\n${body}`;
  return `name = "fixture"\ndeveloper_instructions = """\n${body}"""\n`;
}

// 本文が skill を呼ぶ一文の形。名前と正本のパスを同じ行に書く。
const DEFAULT_BODY =
  "# Shared body\n\nSame instructions.\n\n" +
  "- skill `specdojo-fixture`（`.agents/skills/specdojo-fixture/SKILL.md`）に従う。\n";

const FIXTURE_SKILL_COPIES: SkillCopy[] = [
  {
    source: ".agents/skills/specdojo-fixture/SKILL.md",
    path: "templates/agent-skills/specdojo-fixture/SKILL.md",
  },
  {
    source: ".claude/skills/specdojo-fixture/SKILL.md",
    path: "templates/claude/skills/specdojo-fixture/SKILL.md",
  },
];

async function createFixture(body = DEFAULT_BODY, writeSkillCopies = true) {
  const rootDir = await mkdtemp(path.join(tmpdir(), "orchestrator-sync-"));
  temporaryDirectories.push(rootDir);

  const write = (relativePath: string, content: string) => {
    const target = path.join(rootDir, relativePath);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content, "utf8");
  };

  write(orchestratorSource, body);
  for (const wrapper of orchestratorWrappers) {
    write(wrapper.path, wrapperFixtureContent(wrapper, body));
  }
  for (const copy of FIXTURE_SKILL_COPIES) {
    write(copy.source, `---\nname: skill\n---\n\n# ${copy.source}\n`);
    if (writeSkillCopies) write(copy.path, `---\nname: skill\n---\n\n# ${copy.source}\n`);
  }

  return { rootDir, write };
}

function runAndCollectErrors(rootDir: string): { exitCode: number; errors: string } {
  const errors: string[] = [];
  const exitCode = runValidateOrchestratorSync({
    rootDir,
    report: (message) => errors.push(message),
    confirm: () => undefined,
  });
  return { exitCode, errors: errors.join("") };
}

describe("tools/validate-orchestrator-sync.mjs", () => {
  it("agy の対話用配布本文のずれを検出し、同期で正本へ戻す", async () => {
    const target = { path: "templates/antigravity/orchestrator.md", format: "raw" };
    expect(orchestratorWrappers).toContainEqual(target);
    const fixture = await createFixture();
    fixture.write(target.path, "# Stale agy instructions\n");

    expect(validateOrchestratorSync(fixture.rootDir)).toEqual([
      expect.objectContaining({ path: target.path }),
    ]);
    expect(generateOrchestratorWrappers(fixture.rootDir)).toEqual([target.path]);
    expect(validateOrchestratorSync(fixture.rootDir)).toEqual([]);
  });

  it("agy の配布設定は対話の承認と push・秘密ファイルの拒否を保つ", () => {
    const settings = JSON.parse(
      readFileSync("templates/antigravity/settings.orchestrator.json", "utf8"),
    ) as {
      agentMode: string;
      toolPermission: string;
      permissions: { ask: string[]; deny: string[] };
    };

    expect(settings.agentMode).toBe("");
    expect(settings.toolPermission).toBe("request-review");
    expect(settings.permissions.ask).toContain("write_file(*)");
    expect(settings.permissions.deny).toEqual(
      expect.arrayContaining([
        "command(git push)",
        "read_file(.env)",
        "read_file(.env.local)",
        "read_file(.env.production)",
        "read_file(secrets/)",
        "read_file(.aws/)",
        "read_file(.ssh/)",
        "write_file(.git/)",
      ]),
    );
  });

  it("Markdown と TOML の全ラッパーが正本と一致すると成功する", async () => {
    const fixture = await createFixture();

    expect(validateOrchestratorSync(fixture.rootDir)).toEqual([]);
  });

  it("Markdown ラッパーの本文不一致を検出する", async () => {
    const fixture = await createFixture();
    const target = orchestratorWrappers.find((wrapper) => wrapper.format === "markdown");
    expect(target).toBeDefined();
    fixture.write(target!.path, "---\nname: fixture\n---\n\n# Changed body\n");

    expect(validateOrchestratorSync(fixture.rootDir)).toEqual([
      expect.objectContaining({ path: target!.path, line: 1 }),
    ]);
  });

  it("raw 形式はファイル全体が本文として比較される", async () => {
    const fixture = await createFixture();
    const target = orchestratorWrappers.find((wrapper) => wrapper.format === "raw");
    expect(target).toBeDefined();
    fixture.write(target!.path, "# Stale body\n");

    expect(validateOrchestratorSync(fixture.rootDir)).toEqual([
      expect.objectContaining({ path: target!.path }),
    ]);
  });

  it("TOML の developer_instructions 不一致時に終了コード1を返す", async () => {
    const fixture = await createFixture();
    const target = orchestratorWrappers.find((wrapper) => wrapper.format === "toml");
    expect(target).toBeDefined();
    fixture.write(
      target!.path,
      'name = "fixture"\ndeveloper_instructions = """\n# Stale body\n"""\n',
    );
    const errors: string[] = [];

    const exitCode = runValidateOrchestratorSync({
      rootDir: fixture.rootDir,
      report: (message) => errors.push(message),
      confirm: () => undefined,
    });

    expect(exitCode).toBe(1);
    expect(errors.join("\n")).toContain(target!.path);
  });

  it("リポジトリの skill の写しは specdojo- で始まる skill を走査して決まる", () => {
    expect(listSkillCopies(process.cwd())).toEqual(
      expect.arrayContaining([
        {
          source: ".agents/skills/specdojo-exec-in-session/SKILL.md",
          path: "templates/agent-skills/specdojo-exec-in-session/SKILL.md",
        },
        {
          source: ".claude/skills/specdojo-exec-in-session/SKILL.md",
          path: "templates/claude/skills/specdojo-exec-in-session/SKILL.md",
        },
      ]),
    );
  });

  it("skill のディレクトリを足すと一覧を書き足さずに写しの対象へ入り、付属のファイルも写す", async () => {
    const fixture = await createFixture();
    fixture.write(".agents/skills/specdojo-added/SKILL.md", "# added\n");
    fixture.write(".agents/skills/specdojo-added/references/steps.md", "# steps\n");
    fixture.write(".claude/skills/specdojo-added/SKILL.md", "# added wrapper\n");

    expect(listSkillCopies(fixture.rootDir)).toEqual([
      {
        source: ".agents/skills/specdojo-added/SKILL.md",
        path: "templates/agent-skills/specdojo-added/SKILL.md",
      },
      {
        source: ".agents/skills/specdojo-added/references/steps.md",
        path: "templates/agent-skills/specdojo-added/references/steps.md",
      },
      FIXTURE_SKILL_COPIES[0],
      {
        source: ".claude/skills/specdojo-added/SKILL.md",
        path: "templates/claude/skills/specdojo-added/SKILL.md",
      },
      FIXTURE_SKILL_COPIES[1],
    ]);
  });

  it("specdojo- で始まらない skill は配らず、写しの対象に入れない", async () => {
    const fixture = await createFixture();
    fixture.write(".agents/skills/prj-0001-release/SKILL.md", "# release\n");

    expect(listSkillCopies(fixture.rootDir)).toEqual(FIXTURE_SKILL_COPIES);
    expect(validateOrchestratorSync(fixture.rootDir)).toEqual([]);
  });

  it("skill の写しが無いと写し漏れとして終了コード1を返す", async () => {
    const fixture = await createFixture(undefined, false);

    const { exitCode, errors } = runAndCollectErrors(fixture.rootDir);

    expect(exitCode).toBe(1);
    for (const copy of FIXTURE_SKILL_COPIES) {
      expect(errors).toContain(`MISSING ${copy.path}`);
    }
  });

  it("skill の写しが正本と食い違うと不一致を検出する", async () => {
    const fixture = await createFixture();
    const target = FIXTURE_SKILL_COPIES[0]!;
    fixture.write(target.path, "---\nname: skill\n---\n\n# Stale\n");

    expect(validateOrchestratorSync(fixture.rootDir)).toEqual([
      expect.objectContaining({ path: target.path }),
    ]);
  });

  it("正本に無い skill の写しが配布原本に残ると ORPHAN を報告し、同期で消す", async () => {
    const fixture = await createFixture();
    const orphan = "templates/agent-skills/specdojo-removed/SKILL.md";
    fixture.write(orphan, "# removed\n");

    expect(runAndCollectErrors(fixture.rootDir)).toEqual({
      exitCode: 1,
      errors: expect.stringContaining(`ORPHAN ${orphan}`),
    });
    expect(generateOrchestratorWrappers(fixture.rootDir)).toEqual([orphan]);
    expect(validateOrchestratorSync(fixture.rootDir)).toEqual([]);
  });

  it("配る skill の Claude Code の入口が無いと UNPAIRED を報告する", async () => {
    const fixture = await createFixture();
    fixture.write(".agents/skills/specdojo-added/SKILL.md", "# added\n");
    fixture.write("templates/agent-skills/specdojo-added/SKILL.md", "# added\n");

    const { exitCode, errors } = runAndCollectErrors(fixture.rootDir);

    expect(exitCode).toBe(1);
    expect(errors).toContain("UNPAIRED .claude/skills/specdojo-added/SKILL.md");
  });

  it("本文が skill を呼ぶ行に正本のパスが無いと SKILL CALL を報告する", async () => {
    const body = "# Body\n\n- skill `specdojo-fixture` に従う。\n";
    const fixture = await createFixture(body);

    const { exitCode, errors } = runAndCollectErrors(fixture.rootDir);

    expect(exitCode).toBe(1);
    expect(errors).toContain(`SKILL CALL ${orchestratorSource} (line 3)`);
    expect(errors).toContain("`.agents/skills/specdojo-fixture/SKILL.md`");
  });

  it("本文が配らない skill や正本の無い skill を呼ぶと SKILL CALL を報告する", async () => {
    const body =
      "# Body\n\n" +
      "- skill `prj-0001-release`（`.agents/skills/prj-0001-release/SKILL.md`）に従う。\n" +
      "- skill `specdojo-absent`（`.agents/skills/specdojo-absent/SKILL.md`）に従う。\n";
    const fixture = await createFixture(body);

    expect(validateOrchestratorSync(fixture.rootDir)).toEqual([
      expect.objectContaining({ path: orchestratorSource, line: 3, kind: "call" }),
      expect.objectContaining({ path: orchestratorSource, line: 4, kind: "call" }),
    ]);
  });

  it("orchestrator:sync の生成は skill の写しを作り、検査を通す", async () => {
    const fixture = await createFixture(undefined, false);

    const updated = generateOrchestratorWrappers(fixture.rootDir);

    expect(updated).toEqual(FIXTURE_SKILL_COPIES.map((copy) => copy.path));
    expect(validateOrchestratorSync(fixture.rootDir)).toEqual([]);
  });

  // PJR-6HDC: lefthook の stage_fixed は stage 済みのファイルしか足し直さないため、正本だけを
  // stage した commit に、作り直した写しが入らなかった。--stage で写しも stage する。
  it("--stage では作り直した写しを stage し、指定が無ければ stage しない", async () => {
    const fixture = await createFixture(undefined, false);
    execFileSync("git", ["init", "-q"], { cwd: fixture.rootDir, env: gitEnvironment() });
    const staged = () =>
      execFileSync("git", ["diff", "--cached", "--name-only"], {
        cwd: fixture.rootDir,
        env: gitEnvironment(),
        encoding: "utf8",
      })
        .split("\n")
        .filter(Boolean);

    expect(
      runGenerateOrchestratorWrappers({ rootDir: fixture.rootDir, confirm: () => undefined }),
    ).toBe(0);
    expect(staged()).toEqual([]);

    for (const copy of FIXTURE_SKILL_COPIES) fixture.write(copy.path, "# stale copy\n");
    expect(
      runGenerateOrchestratorWrappers({
        rootDir: fixture.rootDir,
        confirm: () => undefined,
        stage: true,
      }),
    ).toBe(0);
    expect(staged()).toEqual(FIXTURE_SKILL_COPIES.map((copy) => copy.path).sort());
  });

  it("--stage で git add に失敗すると終了コード1を返す", async () => {
    const fixture = await createFixture(undefined, false);
    const errors: string[] = [];

    const exitCode = runGenerateOrchestratorWrappers({
      rootDir: fixture.rootDir,
      report: (message) => errors.push(message),
      confirm: () => undefined,
      stage: true,
      stagePaths: () => {
        throw new Error("git add failed: not a git repository");
      },
    });

    expect(exitCode).toBe(1);
    expect(errors.join("")).toContain("git add failed");
  });
});
