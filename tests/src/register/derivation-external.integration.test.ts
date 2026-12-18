import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { gitEnvironment } from "../../../src/shared/git.js";

const PROJECT_ONE_DEVELOP = "project/prj-0001/develop";
const PROJECT_ONE_SYNC_REGISTER = "project/prj-0001/sync/register";
const PROJECT_TWO_DEVELOP = "project/prj-0002/develop";
const PROJECT_ONE_REGISTER = "docs/ja/projects/prj-0001/controls/project-register";
const PROJECT_TWO_REGISTER = "docs/ja/projects/prj-0002/controls/project-register";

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

function writeJson(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function projectOneConfig(sync: boolean): unknown {
  return {
    version: 1,
    current_project: "prj-0001",
    projects: {
      "prj-0001": {
        base_path: "docs/ja/projects/prj-0001",
        project_register_path: "controls/project-register",
        execution_path: "execution",
        ...(sync ? { sync: { enabled: true } } : {}),
      },
    },
  };
}

/** The PJR-7QR8 shape: prj-0002 is current, prj-0001 is an external project. */
const PROJECT_TWO_CONFIG = {
  version: 1,
  current_project: "prj-0002",
  projects: {
    "prj-0002": {
      base_path: "docs/ja/projects/prj-0002",
      integration_branch: PROJECT_TWO_DEVELOP,
      project_register_path: "controls/project-register",
      execution_path: "execution",
    },
  },
  external_projects: {
    "prj-0001": { project_id: "prj-0001", path: "../specdojo-prj-0001" },
  },
};

type Fixture = { parent: string; repo: string; worktree: string; localConfig: string };

async function createFixture(): Promise<Fixture> {
  const sourceRoot = process.cwd();
  const parent = mkdtempSync(join(tmpdir(), "specdojo-derivation-external-"));
  const repo = join(parent, "repo");
  const worktree = join(parent, "prj-0002-worktree");
  mkdirSync(join(repo, ".specdojo"), { recursive: true });
  writeJson(join(repo, ".specdojo/specdojo.config.json"), projectOneConfig(false));
  cpSync(join(sourceRoot, "docs/ja/specdojo/templates"), join(repo, "docs/ja/specdojo/templates"), {
    recursive: true,
  });
  writeFileSync(join(repo, ".gitignore"), "**/generated/\n**/execution/exec/.locks/\n", "utf8");
  git(repo, "init", "-b", "main");
  git(repo, "add", ".");
  git(repo, "commit", "-m", "test: initial repository");
  git(repo, "branch", PROJECT_TWO_DEVELOP);
  git(repo, "switch", "-c", PROJECT_ONE_DEVELOP);

  process.chdir(repo);
  await runRegister([
    "add",
    "--type",
    "decision",
    "--title",
    "起票元を決める",
    "--topic",
    "source-decision",
    "--id",
    "PJR-SRC1",
    "--registered",
    "2026-12-05T00:00:00Z",
  ]);
  git(repo, "add", ".");
  git(repo, "commit", "-m", "test: add prj-0001 register item");

  // The linked worktree for prj-0002 points the external project back at this repository.
  git(repo, "worktree", "add", worktree, PROJECT_TWO_DEVELOP);
  writeJson(join(worktree, ".specdojo/specdojo.config.json"), PROJECT_TWO_CONFIG);
  const localConfig = join(worktree, ".specdojo/specdojo.local.config.json");
  writeJson(localConfig, { version: 1, external_projects: { "prj-0001": { path: "." } } });
  process.chdir(worktree);
  await runRegister(["scaffold", "--project", "prj-0002"]);
  return { parent, repo, worktree, localConfig };
}

async function addDerivedItem(id: string, from: string): Promise<void> {
  await runRegister([
    "add",
    "--type",
    "todo",
    "--title",
    `派生する項目 ${id}`,
    "--topic",
    `derived-${id.toLowerCase()}`,
    "--id",
    id,
    "--registered",
    "2026-12-05T01:00:00Z",
    "--from",
    from,
  ]);
}

function ticketPath(worktree: string, id: string): string {
  const directory = join(worktree, PROJECT_TWO_REGISTER);
  const name = readdirSync(directory).find((file) => file.startsWith(`${id.toLowerCase()}-`));
  if (!name) throw new Error(`ticket not found: ${id}`);
  return join(directory, name);
}

describe("derived_from to an external project", () => {
  const originalDirectory = process.cwd();
  let fixture: Fixture | undefined;
  let stderrText = "";

  beforeEach(() => {
    stderrText = "";
    vi.spyOn(process.stderr, "write").mockImplementation((chunk: string | Uint8Array) => {
      stderrText += String(chunk);
      return true;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
    process.chdir(originalDirectory);
    if (fixture) rmSync(fixture.parent, { recursive: true, force: true });
    fixture = undefined;
  });

  it("verifies prj-0001 items through the local path override and builds prj-0002", async () => {
    fixture = await createFixture();

    await addDerivedItem("PJR-DRV1", "prj-0001:PJR-SRC1");
    await runRegister(["build", "--project", "prj-0002"]);

    expect(readFileSync(ticketPath(fixture.worktree, "PJR-DRV1"), "utf8")).toContain(
      "derived_from:\n    - prj-0001:PJR-SRC1",
    );
    expect(process.exitCode).toBeUndefined();
    expect(stderrText).not.toContain("cannot verify derived_from");
  });

  it("rejects in add but warns in build for an ID the external register lacks", async () => {
    fixture = await createFixture();

    await addDerivedItem("PJR-DRV2", "prj-0001:PJR-ZZZZ");
    expect(process.exitCode).toBe(1);
    expect(stderrText).toContain("Derived-from item not found: prj-0001:PJR-ZZZZ");
    process.exitCode = undefined;

    await addDerivedItem("PJR-DRV1", "prj-0001:PJR-SRC1");
    const ticket = ticketPath(fixture.worktree, "PJR-DRV1");
    writeFileSync(
      ticket,
      readFileSync(ticket, "utf8").replace("prj-0001:PJR-SRC1", "prj-0001:PJR-ZZZZ"),
      "utf8",
    );
    stderrText = "";
    // PJR-HWRM: building the views only warns about another project's item it cannot find.
    await runRegister(["build", "--project", "prj-0002"]);
    expect(process.exitCode).toBeUndefined();
    expect(stderrText).not.toContain("Invalid register item files");
    expect(stderrText).toContain(
      "WARN: PJR-DRV1: derived_from item not found: prj-0001:PJR-ZZZZ (searched configured project prj-0001)",
    );
  });

  it("warns and still builds when the external repository is not on this machine", async () => {
    fixture = await createFixture();
    await addDerivedItem("PJR-DRV1", "prj-0001:PJR-SRC1");
    rmSync(fixture.localConfig);

    await runRegister(["build", "--project", "prj-0002"]);

    expect(process.exitCode).toBeUndefined();
    expect(stderrText).toMatch(
      /WARN: PJR-DRV1: cannot verify derived_from prj-0001:PJR-SRC1 in external project prj-0001: .*does not exist/,
    );
  });

  it("also reads the register sync branch when the external project enables sync", async () => {
    fixture = await createFixture();
    const syncWorktree = join(fixture.parent, "prj-0001-sync");
    git(fixture.repo, "worktree", "add", "-b", PROJECT_ONE_SYNC_REGISTER, syncWorktree);
    const source = readdirSync(join(syncWorktree, PROJECT_ONE_REGISTER)).find((file) =>
      file.startsWith("pjr-src1-"),
    );
    if (!source) throw new Error("source ticket not found on the sync branch");
    cpSync(
      join(syncWorktree, PROJECT_ONE_REGISTER, source),
      join(syncWorktree, PROJECT_ONE_REGISTER, "pjr-syn1-synced-only.md"),
    );
    git(syncWorktree, "add", ".");
    git(syncWorktree, "commit", "-m", "test: register item only on the sync branch");
    writeJson(join(fixture.repo, ".specdojo/specdojo.config.json"), projectOneConfig(true));

    await addDerivedItem("PJR-DRV1", "prj-0001:PJR-SYN1");
    await runRegister(["build", "--project", "prj-0002"]);

    expect(process.exitCode).toBeUndefined();
    expect(stderrText).not.toContain("cannot verify derived_from");
  });
});
