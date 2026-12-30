import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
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
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { gitEnvironment } from "../../../src/shared/git.js";

const PROJECT = "sample";
const DEVELOP = "project/sample/develop";
const BRANCH = "records/sample"; // A configured name, rather than the default.
const REGISTER = "docs/sample/controls/project-register";
const SOURCE = `${REGISTER}/pjr-ab12-source.md`;
const originalCwd = process.cwd();
const templates = resolve(__dirname, "../../../docs/ja/specdojo/templates");
let parent: string;
let repo: string;

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(`${args.join(" ")}: ${result.stdout}\n${result.stderr}`);
  return result.stdout.trimEnd();
}

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

async function register(...args: string[]): Promise<void> {
  process.exitCode = undefined;
  const program = new Command().exitOverride();
  registerRegisterCommands(program);
  await program.parseAsync(["register", ...args], { from: "user" });
}

// Include Git metadata, ignored files, empty directories, the remote and any sync worktree.
function files(): Record<string, string> {
  const result: Record<string, string> = {};
  function walk(directory: string, prefix = ""): void {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      const key = `${prefix}/${entry.name}`;
      if (entry.isDirectory()) {
        result[key] = "directory";
        walk(path, key);
      } else {
        result[key] = createHash("sha256").update(readFileSync(path)).digest("hex");
      }
    }
  }
  walk(parent);
  return result;
}

async function fixture(): Promise<void> {
  parent = mkdtempSync(join(tmpdir(), "specdojo-dry-run-sync-"));
  repo = join(parent, "repo");
  mkdirSync(repo);
  git(repo, "init", "-b", DEVELOP);
  write(
    join(repo, ".specdojo/specdojo.config.json"),
    JSON.stringify({
      version: 1,
      current_project: PROJECT,
      projects: {
        [PROJECT]: {
          base_path: "docs/sample",
          project_register_path: "controls/project-register",
          execution_path: "execution",
          sync: { enabled: true, branches: { register: { branch: BRANCH } } },
        },
      },
    }),
  );
  cpSync(templates, join(repo, "docs/ja/specdojo/templates"), { recursive: true });
  write(join(repo, ".gitignore"), "**/generated/\n**/exec/.locks/\n");
  git(repo, "add", ".");
  git(repo, "commit", "-m", "test: initial repository");
  git(repo, "switch", "-c", BRANCH);
  process.chdir(repo);
  vi.spyOn(process.stdout, "write").mockReturnValue(true);
  vi.spyOn(process.stderr, "write").mockReturnValue(true);
  const source = join(parent, "source.yaml");
  write(
    source,
    `items:
  - id: PJR-AB12
    type: todo
    title: source
    description: source item
    topic: source
    owner: DEV
    sections:
      完了条件: verified
      作業内容: |
        | No | 作業 | 担当 | 状態 | メモ |
        | --- | --- | --- | --- | --- |
        | 1 | verify | DEV | done | verified |
      対応結果: verified
      関連ドキュメント: none
`,
  );
  await register("add", "--batch", source, "--origin-project", "upstream");
  expect(process.exitCode).toBeUndefined();
  git(repo, "add", REGISTER);
  git(repo, "commit", "-m", "test: register source");
  git(repo, "switch", DEVELOP);
  const remote = join(parent, "remote.git");
  git(parent, "init", "--bare", remote);
  git(repo, "remote", "add", "origin", remote);
  git(repo, "push", "origin", DEVELOP, BRANCH);
  expect(existsSync(join(repo, SOURCE))).toBe(false);
}

afterEach(() => {
  process.chdir(originalCwd);
  process.exitCode = undefined;
  vi.restoreAllMocks();
  if (parent) rmSync(parent, { recursive: true, force: true });
});

function output(): string {
  return vi
    .mocked(process.stdout.write)
    .mock.calls.map(([chunk]) => String(chunk))
    .join("");
}

function errors(): string {
  return vi
    .mocked(process.stderr.write)
    .mock.calls.map(([chunk]) => String(chunk))
    .join("");
}

const addArgs = [
  "add",
  "--id",
  "PJR-CD34",
  "--type",
  "todo",
  "--title",
  "derived",
  "--topic",
  "derived",
];

describe("register dry-run reads the sync branch without changing it", () => {
  it.each([false, true])(
    "validates single and batch additions like commit (batch=%s)",
    async (batch) => {
      await fixture();
      const file = join(parent, "add.yaml");
      write(
        file,
        `items:\n  - id: PJR-CD34\n    type: todo\n    title: derived\n    topic: derived\n    from: [PJR-AB12]\n    depends_on: [sample:PJR-AB12]\n`,
      );
      const args = batch
        ? ["add", "--batch", file]
        : [...addArgs, "--from", "PJR-AB12", "--depends-on", "sample:PJR-AB12"];
      const before = files();
      await register(...args, "--dry-run");
      expect(process.exitCode, errors()).toBeUndefined();
      expect(output()).toContain(`Read register dry-run from refs/heads/${BRANCH}`);
      expect(output()).toContain("derived_from:");
      expect(output()).toContain("depends_on:");
      expect(files()).toEqual(before);
      await register(...args, "--commit");
      expect(process.exitCode, errors()).toBeUndefined();
      expect(git(repo, "show", `${BRANCH}:${REGISTER}/pjr-cd34-derived.md`)).toContain("PJR-AB12");
    },
  );

  it.each(["--from", "--depends-on"])(
    "rejects missing %s references in single and batch additions",
    async (flag) => {
      await fixture();
      const before = files();
      await register(...addArgs, flag, "PJR-ZZ99", "--dry-run");
      expect(process.exitCode).toBe(1);
      expect(errors()).toContain("item not found: PJR-ZZ99");
      expect(files()).toEqual(before);
      const file = join(parent, "missing.yaml");
      write(
        file,
        `items:\n  - type: todo\n    title: missing\n    ${flag === "--from" ? "from" : "depends_on"}: [PJR-ZZ99]\n`,
      );
      const batchBefore = files();
      await register("add", "--batch", file, "--dry-run", "--commit");
      expect(process.exitCode).toBe(1);
      expect(files()).toEqual(batchBefore);
    },
  );

  it("previews updates, every transition, identity changes and triage from the same snapshot", async () => {
    await fixture();
    const batch = join(parent, "update.yaml");
    write(batch, "items:\n  - id: PJR-AB12\n    priority: high\n");
    const commands = [
      ["update", "--id", "PJR-AB12", "--priority", "high"],
      ["update", "--batch", batch],
      ["update", "--id", "PJR-AB12", "--topic", "renamed"],
      ["update", "--id", "PJR-AB12", "--work-row", "1", "--work-memo", "new memo"],
      ["start", "--id", "PJR-AB12"],
      ["wait", "--id", "PJR-AB12", "--reason", "pending"],
      ["review", "--id", "PJR-AB12"],
      ["close", "--id", "PJR-AB12"],
      ["reject", "--id", "PJR-AB12"],
      ["defer", "--id", "PJR-AB12"],
      ["renumber", "--id", "PJR-AB12", "--to", "PJR-CD34"],
      ["triage", "--id", "PJR-AB12", "--note", "checked"],
    ];
    // Reading an existing dedicated worktree must not modify it either.
    git(repo, "worktree", "add", join(parent, "sync"), BRANCH);
    const before = files();
    for (const command of commands) {
      await register(...command, "--dry-run", "--commit");
      expect(process.exitCode, `${command.join(" ")}: ${errors()}`).toBeUndefined();
      expect(files()).toEqual(before);
    }
    // Reopen must see the terminal status on the branch, not the absent working-tree item.
    await register("close", "--id", "PJR-AB12", "--commit");
    expect(process.exitCode, errors()).toBeUndefined();
    const closed = files();
    await register("reopen", "--id", "PJR-AB12", "--dry-run");
    expect(process.exitCode, errors()).toBeUndefined();
    expect(files()).toEqual(closed);
    await register("start", "--id", "PJR-AB12", "--dry-run");
    expect(process.exitCode).toBe(1);
    expect(errors()).toContain('status is "done" (terminal)');
    expect(files()).toEqual(closed);
  });

  it("checks update relations and dependency cycles using the branch's items", async () => {
    await fixture();
    await register(...addArgs, "--depends-on", "PJR-AB12", "--commit");
    expect(process.exitCode, errors()).toBeUndefined();
    const before = files();
    await register(
      "update",
      "--id",
      "PJR-CD34",
      "--from",
      "PJR-AB12",
      "--depends-on",
      "PJR-AB12",
      "--dry-run",
    );
    expect(process.exitCode, errors()).toBeUndefined();
    await register("update", "--id", "PJR-AB12", "--depends-on", "PJR-CD34", "--dry-run");
    expect(process.exitCode).toBe(1);
    expect(errors()).toContain("depends_on cycle");
    await register("update", "--id", "PJR-CD34", "--from", "PJR-ZZ99", "--dry-run");
    expect(process.exitCode).toBe(1);
    expect(errors()).toContain("Derived-from item not found: PJR-ZZ99");
    expect(files()).toEqual(before);
  });

  it("uses a remote-tracking-only branch without creating a local branch or fetching", async () => {
    await fixture();
    git(repo, "branch", "-D", BRANCH);
    git(repo, "remote", "set-url", "origin", join(parent, "offline.git"));
    const before = files();
    await register(...addArgs, "--from", "PJR-AB12", "--depends-on", "PJR-AB12", "--dry-run");
    expect(process.exitCode, errors()).toBeUndefined();
    expect(output()).toContain(`Read register dry-run from refs/remotes/origin/${BRANCH}`);
    expect(files()).toEqual(before);
  });

  it("ignores working-tree-only items and preserves dirty local tickets", async () => {
    await fixture();
    const source = git(repo, "show", `${BRANCH}:${SOURCE}`);
    write(join(repo, SOURCE), source.replace("| done | verified |", "| open | - |"));
    write(
      join(repo, REGISTER, "pjr-ef56-local.md"),
      source.replaceAll("PJR-AB12", "PJR-EF56").replaceAll("pjr-ab12-source", "pjr-ef56-local"),
    );
    const before = files();
    await register("close", "--id", "PJR-AB12", "--dry-run");
    expect(process.exitCode, errors()).toBeUndefined();
    await register(...addArgs, "--from", "PJR-EF56", "--dry-run");
    expect(process.exitCode).toBe(1);
    expect(errors()).toContain("Derived-from item not found: PJR-EF56");
    await register(
      "add",
      "--id",
      "PJR-AB12",
      "--type",
      "todo",
      "--title",
      "duplicate",
      "--dry-run",
    );
    expect(process.exitCode).toBe(1);
    for (const command of ["update", "close"]) {
      await register(
        command,
        "--id",
        "PJR-ZZ99",
        ...(command === "update" ? ["--priority", "high"] : []),
        "--dry-run",
      );
      expect(process.exitCode).toBe(1);
      expect(errors()).toContain("Item not found: PJR-ZZ99");
    }
    expect(files()).toEqual(before);
  });

  it("asks to synchronize diverged refs without changing either side", async () => {
    await fixture();
    git(repo, "switch", BRANCH);
    const base = git(repo, "rev-parse", "HEAD");
    write(join(repo, SOURCE), readFileSync(join(repo, SOURCE), "utf8") + "\nlocal note\n");
    git(repo, "add", SOURCE);
    git(repo, "commit", "-m", "test: local bookkeeping");
    git(repo, "switch", "-c", "peer", base);
    write(join(repo, SOURCE), readFileSync(join(repo, SOURCE), "utf8") + "\nremote note\n");
    git(repo, "add", SOURCE);
    git(repo, "commit", "-m", "test: remote bookkeeping");
    git(repo, "update-ref", `refs/remotes/origin/${BRANCH}`, "HEAD");
    git(repo, "switch", DEVELOP);
    const before = files();
    await register(...addArgs, "--from", "PJR-AB12", "--dry-run");
    expect(process.exitCode).toBe(1);
    expect(errors()).toContain("have diverged. Run register branch-push --project sample");
    expect(files()).toEqual(before);
  });

  it("prefers the newer tracking ref when a ticket was changed without adding events", async () => {
    await fixture();
    git(repo, "switch", BRANCH);
    const old = git(repo, "rev-parse", "HEAD");
    write(
      join(repo, SOURCE),
      readFileSync(join(repo, SOURCE), "utf8").replace("| done | verified |", "| open | - |"),
    );
    git(repo, "add", SOURCE);
    git(repo, "commit", "-m", "test: change work table only");
    git(repo, "update-ref", `refs/remotes/origin/${BRANCH}`, "HEAD");
    git(repo, "switch", DEVELOP);
    git(repo, "branch", "-f", BRANCH, old);
    const before = files();
    await register("close", "--id", "PJR-AB12", "--dry-run");
    expect(process.exitCode).toBe(1);
    expect(errors()).toContain("Cannot close PJR-AB12");
    expect(files()).toEqual(before);
  });

  it("keeps local reads when sync is disabled and restores them after failed previews", async () => {
    await fixture();
    await register(...addArgs, "--from", "PJR-ZZ99", "--dry-run");
    expect(process.exitCode).toBe(1);
    // A non-dry-run operation still reads the working tree, even after snapshot failure.
    await register("update", "--id", "PJR-AB12", "--priority", "high");
    expect(process.exitCode).toBe(1);
    expect(errors()).toContain("Item not found: PJR-AB12");
    const configPath = join(repo, ".specdojo/specdojo.config.json");
    const config = JSON.parse(readFileSync(configPath, "utf8"));
    config.projects.sample.sync.enabled = false;
    write(configPath, JSON.stringify(config));
    const before = files();
    await register(...addArgs, "--from", "PJR-AB12", "--dry-run");
    expect(process.exitCode).toBe(1);
    expect(files()).toEqual(before);
    write(join(repo, SOURCE), git(repo, "show", `${BRANCH}:${SOURCE}`));
    const local = files();
    await register(...addArgs, "--from", "PJR-AB12", "--depends-on", "PJR-AB12", "--dry-run");
    expect(process.exitCode, errors()).toBeUndefined();
    expect(files()).toEqual(local);
  });
});
