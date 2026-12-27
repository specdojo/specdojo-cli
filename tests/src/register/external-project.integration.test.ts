import { spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { gitEnvironment } from "../../../src/shared/git.js";

const TARGET_BRANCH = "project/prj-target/develop";
const TARGET_REGISTER = "docs/project-register";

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

async function runRegister(args: string[]): Promise<void> {
  const program = new Command();
  program.exitOverride();
  registerRegisterCommands(program);
  await program.parseAsync(["register", ...args], { from: "user" });
}

type Fixture = { parent: string; source: string; target: string };

function shellQuote(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}

function createFixture(installTargetCli: boolean | "self"): Fixture {
  const sourceRoot = process.cwd();
  const parent = mkdtempSync(join(tmpdir(), "specdojo-external-register-"));
  const source = join(parent, "source");
  const target = join(parent, "target");
  mkdirSync(join(source, ".specdojo"), { recursive: true });
  mkdirSync(join(target, ".specdojo"), { recursive: true });
  writeFileSync(
    join(source, ".specdojo/specdojo.config.json"),
    `${JSON.stringify(
      {
        version: 1,
        current_project: "prj-source",
        projects: { "prj-source": {} },
        external_projects: {
          customer: { path: "../target", project_id: "prj-target" },
        },
      },
      null,
      2,
    )}\n`,
  );
  writeFileSync(
    join(target, ".specdojo/specdojo.config.json"),
    `${JSON.stringify(
      {
        version: 1,
        current_project: "prj-host",
        projects: {
          "prj-host": {},
          "prj-target": {
            base_path: "docs",
            integration_branch: TARGET_BRANCH,
            project_register_path: "project-register",
            execution_path: "execution",
          },
        },
      },
      null,
      2,
    )}\n`,
  );
  cpSync(
    join(sourceRoot, "docs/ja/specdojo/templates"),
    join(target, "docs/ja/specdojo/templates"),
    { recursive: true },
  );
  writeFileSync(join(target, ".gitignore"), "**/generated/\n**/execution/exec/.locks/\n");

  if (installTargetCli === "self") {
    writeFileSync(
      join(target, "package.json"),
      JSON.stringify({ name: "specdojo", type: "module" }),
    );
    mkdirSync(join(target, "dist"));
    // A Node entrypoint, deliberately without executable permissions or a .bin shim.
    writeFileSync(
      join(target, "dist/specdojo.js"),
      'import { spawnSync } from "node:child_process";\n' +
        `const result = spawnSync(process.execPath, ${JSON.stringify([
          join(sourceRoot, "node_modules/tsx/dist/cli.mjs"),
          join(sourceRoot, "src/specdojo.ts"),
        ])}.concat(process.argv.slice(2)), { stdio: "inherit" });\n` +
        "process.exitCode = result.status ?? 1;\n",
      { mode: 0o644 },
    );
  } else if (installTargetCli) {
    const binDir = join(target, "node_modules/.bin");
    mkdirSync(binDir, { recursive: true });
    const executable = join(binDir, "specdojo");
    writeFileSync(
      executable,
      "#!/bin/sh\n" +
        `exec ${shellQuote(process.execPath)} ${shellQuote(join(sourceRoot, "node_modules/tsx/dist/cli.mjs"))} ` +
        `${shellQuote(join(sourceRoot, "src/specdojo.ts"))} "$@"\n`,
    );
    chmodSync(executable, 0o755);
  }

  for (const repo of [source, target]) {
    git(repo, "init", "-b", "main");
    git(repo, "config", "user.name", "SpecDojo Test");
    git(repo, "config", "user.email", "test@specdojo.invalid");
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: initial repository");
  }
  git(target, "branch", TARGET_BRANCH);
  return { parent, source, target };
}

function targetCli(fixture: Fixture, ...args: string[]): void {
  const result = spawnSync(join(fixture.target, "node_modules/.bin/specdojo"), args, {
    cwd: fixture.target,
    encoding: "utf8",
    env: process.env,
  });
  if (result.status !== 0) {
    throw new Error([result.stdout, result.stderr].filter(Boolean).join("\n"));
  }
}

describe("cross-repository register add", () => {
  const originalCwd = process.cwd();
  let fixture: Fixture | undefined;

  afterEach(() => {
    process.chdir(originalCwd);
    if (fixture) rmSync(fixture.parent, { recursive: true, force: true });
    fixture = undefined;
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  it("delegates to the target CLI, commits once on its integration branch, and leaves the source unchanged", async () => {
    fixture = createFixture(true);
    targetCli(
      fixture,
      "register",
      "add",
      "--project",
      "prj-target",
      "--type",
      "decision",
      "--title",
      "起票元",
      "--topic",
      "source-item",
      "--id",
      "PJR-SRC1",
      "--commit",
    );
    const targetHead = git(fixture.target, "rev-parse", TARGET_BRANCH);
    const sourceHead = git(fixture.source, "rev-parse", "HEAD");
    const sourceStatus = git(fixture.source, "status", "--porcelain");
    process.chdir(fixture.source);

    await runRegister([
      "add",
      "--project",
      "customer",
      "--type",
      "todo",
      "--title",
      "別リポジトリへ追加する",
      "--topic",
      "external-item",
      "--id",
      "PJR-NEW1",
      "--from",
      "customer:PJR-SRC1",
      "--commit",
    ]);

    expect(process.exitCode).toBeUndefined();
    expect(git(fixture.source, "rev-parse", "HEAD")).toBe(sourceHead);
    expect(git(fixture.source, "status", "--porcelain")).toBe(sourceStatus);
    expect(git(fixture.target, "rev-list", "--count", `${targetHead}..${TARGET_BRANCH}`)).toBe("1");
    const content = git(
      fixture.target,
      "show",
      `${TARGET_BRANCH}:${TARGET_REGISTER}/pjr-new1-external-item.md`,
    );
    expect(content).toContain("derived_from:\n    - prj-target:PJR-SRC1");
    expect(existsSync(join(fixture.source, "docs"))).toBe(false);
  });

  it("fills sections in the same commit and writes nothing for an unknown section (PJR-EN3C)", async () => {
    fixture = createFixture(true);
    const { source, target } = fixture;
    writeFileSync(join(source, "criteria.md"), "- 起票と同時に埋めた条件\n");
    const targetHead = git(target, "rev-parse", TARGET_BRANCH);
    const add = (id: string, section: string): Promise<void> =>
      runRegister([
        ...["add", "--project", "customer", "--type", "todo", "--title", "章を埋めて起票する"],
        ...["--topic", "with-section", "--id", id],
        ...["--section", section, "--section-file", "criteria.md"],
        ...["--commit", "-m", "docs: add item", "-m", "Refs: {id}"],
      ]);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    process.chdir(source);

    await add("PJR-SEC1", "無い章");
    expect(process.exitCode).toBe(1);
    expect(stderr.mock.calls.flat().join("")).toContain('Section "無い章" not found');
    expect(git(target, "rev-parse", TARGET_BRANCH)).toBe(targetHead);
    expect(git(target, "status", "--porcelain")).toBe("");

    process.exitCode = undefined;
    await add("PJR-SEC2", "完了条件");
    expect(process.exitCode).toBeUndefined();
    expect(git(target, "rev-list", "--count", `${targetHead}..${TARGET_BRANCH}`)).toBe("1");
    expect(git(target, "log", "-1", "--format=%B", TARGET_BRANCH)).toContain("Refs: PJR-SEC2");
    expect(
      git(target, "show", `${TARGET_BRANCH}:${TARGET_REGISTER}/pjr-sec2-with-section.md`),
    ).toContain("完了条件\n\n- 起票と同時に埋めた条件\n");
  });

  it("records commit and target options and writes nothing when the target rejects them (PJR-9212)", async () => {
    fixture = createFixture(true);
    const { source, target } = fixture;
    const targetHead = git(target, "rev-parse", TARGET_BRANCH);
    const add = (id: string, commitType: string, targetPath: string): Promise<void> =>
      runRegister([
        ...["add", "--project", "customer", "--type", "todo", "--title", "指定を渡して起票する"],
        ...["--topic", "with-options", "--id", id, "--commit"],
        ...["--approach", "freeform", "--target", "prj-target:new-doc"],
        ...["--target-path", targetPath, "--target-rulebook", "none"],
        ...["--commit-type", commitType, "--commit-scope", "register"],
      ]);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    process.chdir(source);

    for (const [commitType, targetPath, message] of [
      ["unknown", "docs/new-doc.md", 'Invalid commit type: "unknown"'],
      ["fix", "../new-doc.md", "--target-path points outside the repository"],
    ]) {
      process.exitCode = undefined;
      stderr.mockClear();
      await add("PJR-0PT1", commitType, targetPath);
      expect(process.exitCode).toBe(1);
      expect(stderr.mock.calls.flat().join("")).toContain(message);
      expect(git(target, "rev-parse", TARGET_BRANCH)).toBe(targetHead);
      expect(git(target, "status", "--porcelain")).toBe("");
    }

    process.exitCode = undefined;
    await add("PJR-0PT2", "fix", "docs/new-doc.md");
    expect(process.exitCode).toBeUndefined();
    expect(git(target, "rev-list", "--count", `${targetHead}..${TARGET_BRANCH}`)).toBe("1");
    const content = git(
      target,
      "show",
      `${TARGET_BRANCH}:${TARGET_REGISTER}/pjr-0pt2-with-options.md`,
    );
    for (const line of [
      "commit_type: fix",
      "commit_scope: register",
      "target_path: docs/new-doc.md",
      "target_rulebook: none",
    ]) {
      expect(content).toContain(line);
    }
  }, 60_000);

  it("stops before writing when the target repository has no SpecDojo installation", async () => {
    fixture = createFixture(false);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const targetHead = git(fixture.target, "rev-parse", TARGET_BRANCH);
    process.chdir(fixture.source);

    await runRegister([
      "add",
      "--project",
      "customer",
      "--type",
      "todo",
      "--title",
      "失敗する起票",
      "--topic",
      "missing-cli",
      "--commit",
    ]);

    expect(process.exitCode).toBe(1);
    expect(stderr.mock.calls.flat().join("")).toContain("does not have SpecDojo installed");
    expect(git(fixture.target, "rev-parse", TARGET_BRANCH)).toBe(targetHead);
    expect(git(fixture.target, "ls-tree", "-r", "--name-only", TARGET_BRANCH)).not.toContain(
      "missing-cli",
    );
  });

  it("delegates through Node to a SpecDojo self repository without a .bin shim", async () => {
    fixture = createFixture("self");
    const targetHead = git(fixture.target, "rev-parse", TARGET_BRANCH);
    const sourceHead = git(fixture.source, "rev-parse", "HEAD");
    const sourceStatus = git(fixture.source, "status", "--porcelain");
    expect(existsSync(join(fixture.target, "node_modules/.bin/specdojo"))).toBe(false);
    process.chdir(fixture.source);

    await runRegister([
      "add",
      "--project",
      "customer",
      "--type",
      "todo",
      "--title",
      "SpecDojo 本体へ起票する",
      "--topic",
      "self-repo-item",
      "--id",
      "PJR-SE1F",
      "--commit",
    ]);

    expect(process.exitCode).toBeUndefined();
    expect(git(fixture.source, "rev-parse", "HEAD")).toBe(sourceHead);
    expect(git(fixture.source, "status", "--porcelain")).toBe(sourceStatus);
    expect(git(fixture.target, "rev-list", "--count", `${targetHead}..${TARGET_BRANCH}`)).toBe("1");
    const content = git(
      fixture.target,
      "show",
      `${TARGET_BRANCH}:${TARGET_REGISTER}/pjr-se1f-self-repo-item.md`,
    );
    expect(content).toContain("SpecDojo 本体へ起票する");
    expect(content).toContain("prj-target:pjr-se1f-self-repo-item");
    expect(existsSync(join(fixture.source, "docs"))).toBe(false);
  });

  // PJR-WW5X: after PJR-DK3Q the project repository keeps both projects on one `develop` and
  // publishes bookkeeping through the `sync` branches. Filing from another repository and from the
  // other project on the same `develop` must reach the target's register branch, not `develop`.
  it("files into a project that shares develop with another project through its sync branch", async () => {
    fixture = createFixture(true);
    const { parent, source, target } = fixture;
    const remote = join(parent, "target.git");
    const syncRegister = (project: string): string => `project/${project}/sync/register`;
    const syncEvents = (project: string): string => `project/${project}/sync/exec-events`;
    const project = (id: string): Record<string, unknown> => ({
      base_path: `docs/${id}`,
      integration_branch: "develop",
      project_register_path: "project-register",
      execution_path: "execution",
      sync: { enabled: true },
    });
    writeFileSync(
      join(target, ".specdojo/specdojo.config.json"),
      `${JSON.stringify(
        {
          version: 1,
          current_project: "prj-host",
          projects: { "prj-host": project("prj-host"), "prj-target": project("prj-target") },
        },
        null,
        2,
      )}\n`,
    );
    git(target, "branch", "-M", "develop");
    git(target, "commit", "-am", "test: share develop between two projects");
    git(parent, "init", "--bare", remote);
    git(target, "remote", "add", "origin", remote);
    const syncBranches = ["prj-host", "prj-target"].flatMap((id) => [
      syncRegister(id),
      syncEvents(id),
    ]);
    for (const branch of syncBranches) git(target, "branch", branch);
    git(target, "push", "--quiet", "origin", "develop", ...syncBranches);
    const developHead = git(target, "rev-parse", "develop");
    const sourceHead = git(source, "rev-parse", "HEAD");
    vi.spyOn(process.stdout, "write").mockReturnValue(true);

    process.chdir(source);
    await runRegister([
      "add",
      "--project",
      "customer",
      "--type",
      "todo",
      "--title",
      "外部から起票する",
      "--topic",
      "external-item",
      "--id",
      "PJR-NEW1",
      "--commit",
    ]);
    process.chdir(target);
    await runRegister([
      "add",
      "--project",
      "prj-target",
      "--type",
      "todo",
      "--title",
      "同じ develop の別の project から起票する",
      "--topic",
      "sibling-item",
      "--id",
      "PJR-NEW2",
      "--commit",
    ]);

    expect(process.exitCode).toBeUndefined();
    expect(git(source, "rev-parse", "HEAD")).toBe(sourceHead);
    // develop には直接書かず、prj-target の登録簿の専用ブランチだけが進む。
    expect(git(target, "rev-parse", "develop")).toBe(developHead);
    expect(git(remote, "rev-parse", "develop")).toBe(developHead);
    const register = `docs/prj-target/project-register`;
    expect(
      git(remote, "ls-tree", "--name-only", `${syncRegister("prj-target")}`, `${register}/`),
    ).toBe(
      [
        `${register}/events`,
        `${register}/pjr-new1-external-item.md`,
        `${register}/pjr-new2-sibling-item.md`,
      ].join("\n"),
    );
    expect(git(remote, "rev-parse", syncRegister("prj-host"))).toBe(developHead);
    expect(git(remote, "rev-parse", syncEvents("prj-target"))).toBe(developHead);
  });

  it("directs external-project state transitions to the target repository", async () => {
    fixture = createFixture(false);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    process.chdir(fixture.source);

    await runRegister(["close", "--project", "customer", "--id", "PJR-ANY1"]);

    expect(process.exitCode).toBe(1);
    expect(stderr.mock.calls.flat().join("")).toContain(
      `Run the command in ${fixture.target} for project prj-target`,
    );
  });
});
