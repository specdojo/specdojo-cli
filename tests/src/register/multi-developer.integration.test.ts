import { execFileSync, spawn } from "node:child_process";
import {
  chmodSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { load } from "js-yaml";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ExecEventV1 } from "../../../src/exec/types.js";
import type { RegisterEventV1 } from "../../../src/register/events.js";
import { AGENT_ROLE_ENV } from "../../../src/shared/agent-role.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";

const entry = resolve("src/specdojo.ts");
const loader = import.meta.resolve("tsx");
const PROJECT = "sample";
const DEVELOP = "project/sample/develop";
const REGISTER_BRANCH = "project/sample/sync/register";
const EVENTS_BRANCH = "project/sample/sync/exec-events";
const REGISTER = "docs/sample/controls/project-register";
const EVENTS = "docs/sample/execution/exec/events";
const task = (local: string): string => `T-TEAM-${local}-010`;

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    env: gitEnvironment(),
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

type Outcome = { code: number | null; stdout: string; stderr: string };

// Every invocation is a fresh CLI process in the developer's clone, without runner overrides.
function cli(cwd: string, ...args: string[]): Promise<Outcome> {
  const env = gitEnvironment();
  for (const key of [
    AGENT_ROLE_ENV,
    "SPECDOJO_OWNER",
    "SPECDOJO_PROJECT",
    "SPECDOJO_SCHEDULE_PATH",
    "SPECDOJO_EXECUTION_PATH",
    "SPECDOJO_LOCAL_CONFIG",
  ])
    delete env[key];
  return new Promise((done, reject) => {
    const child = spawn(process.execPath, ["--import", loader, entry, ...args], {
      cwd,
      env,
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 45000,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
    child.once("error", reject);
    child.once("close", (code) => done({ code, stdout, stderr }));
  });
}

function passed(outcome: Outcome): void {
  expect(outcome.code, `${outcome.stdout}\n${outcome.stderr}`).toBe(0);
}

describe("two developers using independent clones and split sync branches", () => {
  let temp: string;
  let remote: string;
  let a: string;
  let b: string;

  beforeEach(() => {
    temp = mkdtempSync(join(tmpdir(), "specdojo-multi-developer-"));
    remote = join(temp, "remote.git");
    const seed = join(temp, "seed");
    a = join(temp, "a");
    b = join(temp, "b");
    mkdirSync(seed);
    git(temp, "init", "--bare", remote);
    git(seed, "init", "-b", DEVELOP);
    write(
      join(seed, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: PROJECT,
        projects: {
          [PROJECT]: {
            base_path: "docs/sample",
            project_register_path: "controls/project-register",
            schedule_path: "schedule",
            execution_path: "execution",
            members_path: "pm-members.yaml",
            sync: { enabled: true },
            run: { worktree_base: join(temp, "worktrees") },
          },
        },
      }),
    );
    cpSync(resolve("docs/ja/specdojo/templates"), join(seed, "docs/ja/specdojo/templates"), {
      recursive: true,
    });
    cpSync(
      resolve("docs/ja/specdojo/exec-templates"),
      join(seed, "docs/ja/specdojo/exec-templates"),
      { recursive: true },
    );
    write(join(seed, ".gitignore"), "**/generated/\n**/exec/.locks/\n");
    write(join(seed, "product.txt"), "base\n");
    write(
      join(seed, "docs/sample/pm-members.yaml"),
      `id: sample:pm-members
type: project
status: draft
title: Test members
rulebook: specdojo:pm-members-rulebook
version: 1
project_id: sample
members:
  - nickname: collab-a
    display_name: Collaborator
    type: human
    roles: [BA]
  - nickname: indie
    display_name: Indie
    type: human
    roles: [BA, DEV, UX]
`,
    );
    write(
      join(seed, "docs/sample/schedule/sch-track-team.yaml"),
      `kind: track
id: sample:sch-track-team
type: project
status: draft
version: 1
project_id: sample
track: team
tasks:
${[
  ["dev", "DEV"],
  ["ba", "BA"],
  ["ux", "UX"],
]
  .map(
    ([id, owner]) => `  - local_id: ${id}
    phase_suffix: "010"
    name: ${owner} task
    duration_days: 1
    depends_on: []
    owner: ${owner}
`,
  )
  .join("")}`,
    );
    git(seed, "add", ".");
    git(seed, "commit", "-m", "test: shared project");
    // All remotes in this suite are disposable local directories, never GitHub.
    git(seed, "remote", "add", "origin", remote);
    git(seed, "branch", REGISTER_BRANCH);
    git(seed, "branch", EVENTS_BRANCH);
    git(seed, "push", "origin", DEVELOP, REGISTER_BRANCH, EVENTS_BRANCH);
    for (const clone of [a, b]) git(temp, "clone", "--branch", DEVELOP, remote, clone);
  });

  afterEach(() => {
    if (temp) rmSync(temp, { recursive: true, force: true });
  });

  function paths(branch: string, directory: string): string[] {
    return git(remote, "ls-tree", "-r", "--name-only", branch, "--", directory)
      .split("\n")
      .filter(Boolean);
  }

  function events(): ExecEventV1[] {
    return paths(EVENTS_BRANCH, EVENTS).map(
      (path) => JSON.parse(git(remote, "show", `${EVENTS_BRANCH}:${path}`)) as ExecEventV1,
    );
  }

  function add(clone: string, topic: string): Promise<Outcome> {
    return cli(
      clone,
      "register",
      "add",
      "--project",
      PROJECT,
      "--type",
      "todo",
      "--title",
      topic,
      "--topic",
      topic,
      "--owner",
      "DEV",
      "--by",
      "collab-a",
      "--commit",
    );
  }

  // Both mutations commit on the same remote base. A then publishes before B's first push.
  // Waiting in post-commit (before Git advertises push refs) avoids receive-pack lock races.
  function overlap(phase: string, branch: string): string {
    const base = git(remote, "rev-parse", branch);
    const barrier = join(temp, `${phase}.mjs`);
    write(
      barrier,
      `
import { existsSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { setTimeout } from "node:timers/promises";
const [side, root, remote, branch, base] = process.argv.slice(2);
const marker = root + "/" + side;
if (!existsSync(marker)) {
  const env = { ...process.env };
  for (const key of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR", "GIT_PREFIX"])
    delete env[key];
  const git = (cwd, ...args) => execFileSync("git", args, { cwd, env, encoding: "utf8" }).trim();
  writeFileSync(marker, git(process.cwd(), "rev-parse", "HEAD"));
  const deadline = Date.now() + 20000;
  while (!existsSync(root + "/a") || !existsSync(root + "/b") ||
    (side === "b" && git(remote, "rev-parse", branch) === base)) {
    if (Date.now() > deadline) throw new Error("Timed out waiting for peer commit/push");
    await setTimeout(20);
  }
}
`,
    );
    const root = join(temp, phase);
    mkdirSync(root);
    const quote = (value: string): string => `'${value.replaceAll("'", "'\\''")}'`;
    for (const [side, clone] of [
      ["a", a],
      ["b", b],
    ]) {
      const hook = join(clone!, ".git/hooks/post-commit");
      write(
        hook,
        `#!/bin/sh\nexec ${[process.execPath, barrier, side!, root, remote, branch, base].map(quote).join(" ")}\n`,
      );
      chmodSync(hook, 0o755);
    }
    return root;
  }

  function assertRebased(root: string, branch: string): void {
    const originalA = readFileSync(join(root, "a"), "utf8");
    const originalB = readFileSync(join(root, "b"), "utf8");
    expect(git(remote, "rev-parse", branch)).not.toBe(originalB);
    expect(git(remote, "rev-parse", `${branch}^`)).toBe(originalA);
    expect(git(b, "rev-parse", branch)).toBe(git(remote, "rev-parse", branch));
  }

  it("retains both auto-numbered tickets and concurrent lifecycle events after rebasing", async () => {
    const creation = overlap("creation", REGISTER_BRANCH);
    const added = await Promise.all([add(a, "item-a"), add(b, "item-b")]);
    added.forEach(passed);
    assertRebased(creation, REGISTER_BRANCH);
    const ids = added.map((outcome) => /\(added (PJR-[A-Z0-9]+)\)/u.exec(outcome.stdout)?.[1]);
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(2);
    const tickets = paths(REGISTER_BRANCH, REGISTER).filter((path) => path.endsWith(".md"));
    expect(tickets).toHaveLength(2);

    const transition = overlap("transition", REGISTER_BRANCH);
    const started = await Promise.all(
      [a, b].map((clone, index) =>
        cli(
          clone,
          "register",
          "start",
          "--project",
          PROJECT,
          "--id",
          ids[index]!,
          "--by",
          index === 0 ? "collab-a" : "indie",
          "--commit",
        ),
      ),
    );
    started.forEach(passed);
    assertRebased(transition, REGISTER_BRANCH);
    for (const path of tickets) {
      expect(git(remote, "show", `${REGISTER_BRANCH}:${path}`)).toContain(
        "item_status: in-progress",
      );
    }
    for (const [index, id] of ids.entries()) {
      const history = load(
        git(remote, "show", `${REGISTER_BRANCH}:${REGISTER}/events/${id!.toLowerCase()}.yaml`),
      ) as RegisterEventV1[];
      expect(history.map((event) => event.action)).toEqual(["add", "start"]);
      expect(history[1]?.actor).toBe(index === 0 ? "collab-a" : "indie");
    }
    for (const clone of [a, b]) {
      passed(await cli(clone, "register", "branch-merge", "--project", PROJECT));
      for (const path of tickets)
        expect(readFileSync(join(clone, path), "utf8")).toContain("item_status: in-progress");
    }
  }, 120000);

  it("recovers a rejected register publication with the suggested branch-push without repeating add", async () => {
    const hook = join(remote, "hooks/pre-receive");
    write(hook, "#!/bin/sh\necho 'test: temporary rejection' >&2\nexit 1\n");
    chmodSync(hook, 0o755);
    const rejected = await add(b, "retained-item");
    expect(rejected.code).toBe(1);
    expect(rejected.stderr).toContain("Register bookkeeping is preserved locally");
    expect(rejected.stderr).toContain(
      `specdojo register branch-push --project ${PROJECT} --sync register`,
    );
    expect(rejected.stderr).toContain("Do not repeat add");
    expect(paths(REGISTER_BRANCH, REGISTER)).toEqual([]);
    rmSync(hook);
    passed(await add(a, "peer-item"));
    passed(await cli(b, "register", "branch-push", "--project", PROJECT, "--sync", "register"));
    const tickets = paths(REGISTER_BRANCH, REGISTER).filter((path) => path.endsWith(".md"));
    expect(tickets).toHaveLength(2);
    expect(tickets.filter((path) => path.endsWith("-retained-item.md"))).toHaveLength(1);
  }, 90000);

  it("refuses the later concurrent claim through exec-events and keeps the winner remotely", async () => {
    const root = overlap("claim", EVENTS_BRANCH);
    const outcomes = await Promise.all([
      cli(a, "exec", "claim", "--project", PROJECT, "--task", task("ba"), "--by", "collab-a"),
      cli(b, "exec", "claim", "--project", PROJECT, "--task", task("ba"), "--by", "indie"),
    ]);
    passed(outcomes[0]!);
    expect(outcomes[1]!.code).toBe(1);
    expect(outcomes[1]!.stdout).toContain(
      `Cannot publish claim for ${task("ba")}: exec-events branch state is doing`,
    );
    expect(outcomes[1]!.stdout).toContain("Register bookkeeping is preserved locally");
    expect(git(remote, "rev-parse", EVENTS_BRANCH)).toBe(readFileSync(join(root, "a"), "utf8"));
    expect(events()).toMatchObject([
      { type: "claim", task_id: task("ba"), by: "collab-a", meta: { claim_owner: "BA" } },
    ]);
    expect(events()).toHaveLength(1);
    // The losing clone retains its unpublished claim for inspection, never sends a second claim.
    expect(
      git(b, "ls-tree", "-r", "--name-only", EVENTS_BRANCH, "--", EVENTS).split("\n"),
    ).toHaveLength(2);
  }, 90000);

  it.each(["claim", "scheduler"])(
    "filters single-role %s and preserves multi-role owner matching",
    async (command) => {
      const before = git(remote, "rev-parse", EVENTS_BRANCH);
      const mismatch = await cli(
        a,
        "exec",
        "claim",
        "--project",
        PROJECT,
        "--task",
        task("dev"),
        "--by",
        "collab-a",
      );
      expect(mismatch.code).toBe(1);
      expect(mismatch.stdout).toContain("owner");
      expect(git(remote, "rev-parse", EVENTS_BRANCH)).toBe(before);
      const selected = await cli(
        a,
        "exec",
        "scheduler",
        "--project",
        PROJECT,
        "--by",
        "collab-a",
        "--dry-run",
      );
      passed(selected);
      expect(selected.stdout.trim()).toBe(task("ba"));
      passed(
        await cli(
          a,
          "exec",
          command,
          "--project",
          PROJECT,
          "--by",
          "collab-a",
          ...(command === "claim" ? ["--task", task("ba")] : []),
        ),
      );
      expect(events()).toMatchObject([
        { by: "collab-a", meta: { claim_owner: "BA", planned_owner: "BA" } },
      ]);
      passed(
        await cli(
          a,
          "exec",
          "complete",
          "--project",
          PROJECT,
          "--task",
          task("ba"),
          "--by",
          "collab-a",
        ),
      );
      const none = await cli(a, "exec", "scheduler", "--project", PROJECT, "--by", "collab-a");
      passed(none);
      expect(none.stdout).toContain("No ready task assigned to owner BA");
      passed(
        await cli(b, "exec", "claim", "--project", PROJECT, "--task", task("dev"), "--by", "indie"),
      );
      passed(
        await cli(
          b,
          "exec",
          "scheduler",
          "--project",
          PROJECT,
          "--by",
          "indie",
          "--allow-multiple-doing",
        ),
      );
      const claims = events().filter((event) => event.type === "claim");
      expect(claims.filter((event) => event.by === "collab-a")).toHaveLength(1);
      for (const claim of claims.filter((event) => event.by === "collab-a")) {
        expect(claim).toMatchObject({
          task_id: task("ba"),
          meta: { claim_owner: "BA", planned_owner: "BA" },
        });
      }
      expect(claims.filter((event) => event.by === "indie")).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            task_id: task("dev"),
            meta: expect.objectContaining({ claim_owner: "DEV" }),
          }),
          expect.objectContaining({
            task_id: task("ux"),
            meta: expect.objectContaining({ claim_owner: "UX" }),
          }),
        ]),
      );
    },
    120000,
  );

  it("stops the later develop push as non-fast-forward and succeeds after rebase", async () => {
    for (const [clone, file] of [
      [a, "a.txt"],
      [b, "b.txt"],
    ]) {
      write(join(clone!, file!), `${file}\n`);
      git(clone!, "add", file!);
      git(clone!, "commit", "-m", `test: ${file}`);
    }
    const tipA = git(a, "rev-parse", "HEAD");
    const tipB = git(b, "rev-parse", "HEAD");
    passed(await cli(a, "guarded-push", "--project", PROJECT, "--dry-run"));
    passed(await cli(a, "guarded-push", "--project", PROJECT, "--expect", tipA));
    const rejected = await cli(b, "guarded-push", "--project", PROJECT);
    expect(rejected.code).toBe(1);
    expect(rejected.stderr).toContain("non-fast-forward");
    expect(git(remote, "rev-parse", DEVELOP)).toBe(tipA);
    expect(git(b, "rev-parse", "HEAD")).toBe(tipB);
    git(b, "pull", "--rebase", "origin", DEVELOP);
    passed(await cli(b, "guarded-push", "--project", PROJECT, "--dry-run"));
    passed(
      await cli(b, "guarded-push", "--project", PROJECT, "--expect", git(b, "rev-parse", "HEAD")),
    );
    expect(git(remote, "show", `${DEVELOP}:a.txt`)).toBe("a.txt");
    expect(git(remote, "show", `${DEVELOP}:b.txt`)).toBe("b.txt");
    expect(git(remote, "rev-parse", DEVELOP)).toBe(git(b, "rev-parse", "HEAD"));
  }, 90000);
});
