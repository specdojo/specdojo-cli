import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DeferredSyncIntake, registerItemIntakeNeeds } from "../../../src/exec/run/sync-intake.js";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { gitEnvironment } from "../../../src/shared/git.js";
import {
  mergeRegisterBranch,
  pendingSyncIntakeWarnings,
} from "../../../src/shared/register-merge.js";

const PROJECT = "sample";
const DEVELOP = "project/sample/develop";
const BRANCH = "project/sample/sync/register";
const EVENTS_BRANCH = "project/sample/sync/exec-events";
const REGISTER = "docs/sample/controls/project-register";
const EVENTS = "docs/sample/execution/exec/events";

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(`${args.join(" ")}: ${result.stdout}\n${result.stderr}`);
  return result.stdout.trimEnd();
}

function write(path: string, value: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, value, "utf8");
}

describe("register branch one-way merge into develop", () => {
  const originalCwd = process.cwd();
  let parent: string;
  let repo: string;
  let peer: string;
  let stderr: string[];
  let stdout: string[];

  function fixture(sync: unknown = { enabled: true }): void {
    parent = mkdtempSync(join(tmpdir(), "specdojo-register-merge-"));
    repo = join(parent, "repo");
    peer = join(parent, "peer");
    const remote = join(parent, "remote.git");
    mkdirSync(repo);
    git(parent, "init", "--bare", remote);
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
            schedule_path: "schedule",
            execution_path: "execution",
            sync,
          },
        },
      }),
    );
    write(join(repo, `${REGISTER}/pjr-0001-base.md`), "base\n");
    write(join(repo, "product.txt"), "base\n");
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: initial repository");
    git(repo, "remote", "add", "origin", remote);
    git(repo, "branch", BRANCH);
    git(repo, "branch", EVENTS_BRANCH);
    git(repo, "push", "origin", DEVELOP, BRANCH, EVENTS_BRANCH);
    git(parent, "clone", "--branch", BRANCH, remote, peer);
    process.chdir(repo);
    stdout = [];
    stderr = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      stdout.push(String(chunk));
      return true;
    });
    vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
      stderr.push(String(chunk));
      return true;
    });
  }

  function peerCommit(path: string, value: string, branch = BRANCH): void {
    git(peer, "fetch", "origin", branch);
    git(peer, "checkout", "-q", "-B", branch, "FETCH_HEAD");
    write(join(peer, path), value);
    git(peer, "add", "--", path);
    git(peer, "commit", "-m", `docs(register): ${path}`);
    git(peer, "push", "origin", `HEAD:refs/heads/${branch}`);
  }

  function developCommit(path: string, value: string): void {
    write(join(repo, path), value);
    git(repo, "add", "--", path);
    git(repo, "commit", "-m", `feat: ${path}`);
  }

  async function register(...args: string[]): Promise<void> {
    const program = new Command().exitOverride();
    registerRegisterCommands(program);
    await program.parseAsync(["register", ...args, "--project", PROJECT], { from: "user" });
  }

  afterEach(() => {
    process.chdir(originalCwd);
    if (parent) rmSync(parent, { recursive: true, force: true });
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  it("merges register commits into develop repeatedly without conflicts", async () => {
    fixture();
    const base = git(repo, "rev-parse", "HEAD");
    peerCommit(`${REGISTER}/pjr-0002-first.md`, "first\n");
    peerCommit(`${EVENTS}/2026/claim-1.json`, "{}\n", EVENTS_BRANCH);
    developCommit("product.txt", "develop edit\n");

    await register("branch-merge");
    expect(process.exitCode).toBeUndefined();
    expect(git(repo, "log", "-1", "--format=%P").split(" ")).toHaveLength(2);
    expect(existsSync(join(repo, `${REGISTER}/pjr-0002-first.md`))).toBe(true);
    expect(existsSync(join(repo, `${EVENTS}/2026/claim-1.json`))).toBe(true);

    peerCommit(`${REGISTER}/pjr-0001-base.md`, "updated on register\n");
    developCommit("product.txt", "second develop edit\n");
    await register("branch-merge");
    await register("branch-merge");

    expect(process.exitCode).toBeUndefined();
    expect(stdout.join("")).toContain("Register branch is already merged.");
    expect(git(repo, "show", `HEAD:${REGISTER}/pjr-0001-base.md`)).toBe("updated on register");
    expect(git(repo, "status", "--porcelain")).toBe("");

    await register("branch-guard", "--range", `${base}..HEAD`);
    expect(process.exitCode).toBeUndefined();
    expect(stdout.join("")).toContain("No direct register file changes found.");
  });

  it("accepts register content that reaches a feature branch through develop", async () => {
    fixture();
    const base = git(repo, "rev-parse", "HEAD");
    git(repo, "switch", "-c", "feature/x");
    developCommit("product.txt", "feature edit\n");
    git(repo, "switch", DEVELOP);
    peerCommit(`${REGISTER}/pjr-0002-first.md`, "first\n");
    await register("branch-merge");
    git(repo, "switch", "feature/x");
    git(repo, "merge", "--no-ff", "-m", "merge develop", DEVELOP);

    await register("branch-guard", "--range", `${base}..HEAD`);

    expect(process.exitCode).toBeUndefined();
  });

  it("reports staged and committed direct edits of register files on develop", async () => {
    fixture();
    const base = git(repo, "rev-parse", "HEAD");
    write(join(repo, `${REGISTER}/pjr-0001-base.md`), "edited on develop\n");
    git(repo, "add", "--", REGISTER);

    await register("branch-guard", "--staged");
    expect(process.exitCode).toBe(1);
    expect(stderr.join("")).toContain(`staged: ${REGISTER}/pjr-0001-base.md`);

    process.exitCode = undefined;
    git(repo, "commit", "-m", "feat: direct edit");
    await register("branch-guard", "--range", `${base}..HEAD`);
    expect(process.exitCode).toBe(1);
    expect(stderr.join("")).toMatch(
      /[0-9a-f]{12}: docs\/sample\/controls\/project-register\/pjr-0001-base\.md/,
    );
  });

  it("aborts a conflicting merge caused by a direct develop edit and keeps develop intact", async () => {
    fixture();
    developCommit(`${REGISTER}/pjr-0001-base.md`, "edited on develop\n");
    const head = git(repo, "rev-parse", "HEAD");
    peerCommit(`${REGISTER}/pjr-0001-base.md`, "edited on register\n");

    await register("branch-merge");

    expect(process.exitCode).toBe(1);
    expect(stderr.join("")).toContain("failed and was aborted");
    expect(git(repo, "rev-parse", "HEAD")).toBe(head);
    expect(existsSync(join(repo, ".git/MERGE_HEAD"))).toBe(false);
    expect(git(repo, "status", "--porcelain")).toBe("");
  });

  it("refuses a register branch that carries changes outside bookkeeping", async () => {
    fixture();
    peerCommit("product.txt", "smuggled\n");

    await register("branch-merge");

    expect(process.exitCode).toBe(1);
    expect(stderr.join("")).toContain("outside bookkeeping; refusing to merge: product.txt");
    expect(git(repo, "show", "HEAD:product.txt")).toBe("base");
  });

  // PJR-CRMQ
  const intakes = (): string[] =>
    git(repo, "log", "--first-parent", "--format=%s")
      .split("\n")
      .filter((subject) => subject.startsWith("chore(register): merge "));

  it("names the items of the bookkeeping in the intake subject", async () => {
    fixture();
    peerCommit(`${REGISTER}/pjr-0002-first.md`, "first\n");
    peerCommit(`${REGISTER}/events/pjr-0002.yaml`, "events: []\n");
    peerCommit(`${EVENTS}/T-DOC-010/claim-1.json`, "{}\n", EVENTS_BRANCH);

    await register("branch-merge");

    expect(intakes()).toEqual([
      `chore(register): merge ${EVENTS_BRANCH} into ${DEVELOP} (T-DOC-010)`,
      `chore(register): merge ${BRANCH} into ${DEVELOP} (PJR-0002)`,
    ]);

    for (const id of ["0003", "0004", "0005", "0006", "0007"]) {
      peerCommit(`${REGISTER}/pjr-${id}-more.md`, `${id}\n`);
    }
    await register("branch-merge");

    expect(intakes()[0]).toBe(
      `chore(register): merge ${BRANCH} into ${DEVELOP} (PJR-0003, PJR-0004, PJR-0005 +2)`,
    );
  });

  it("makes no merge commit when the sync branch brings no file change", async () => {
    fixture();
    const base = git(repo, "rev-parse", "HEAD");
    peerCommit(`${REGISTER}/pjr-0002-first.md`, "first\n");
    await register("branch-merge");
    developCommit("product.txt", "develop edit\n");
    git(repo, "push", "origin", DEVELOP);
    // As `register branch-refresh` does: the sync branch takes the integration branch in.
    git(peer, "fetch", "origin", DEVELOP);
    git(
      peer,
      "merge",
      "--no-ff",
      "-m",
      `chore(register): merge ${DEVELOP} into ${BRANCH}`,
      "FETCH_HEAD",
    );
    git(peer, "push", "origin", `HEAD:refs/heads/${BRANCH}`);
    const head = git(repo, "rev-parse", "HEAD");

    await register("branch-merge");

    expect(process.exitCode).toBeUndefined();
    expect(git(repo, "rev-parse", "HEAD")).toBe(head);
    expect(stdout.join("")).toContain(`no merge commit made. [${BRANCH}]`);

    // Later bookkeeping on top of that merge is still taken in, and the guard accepts it.
    peerCommit(`${REGISTER}/pjr-0003-later.md`, "later\n");
    await register("branch-merge");
    expect(intakes()[0]).toBe(`chore(register): merge ${BRANCH} into ${DEVELOP} (PJR-0003)`);
    expect(git(repo, "merge-base", "--is-ancestor", git(peer, "rev-parse", "HEAD"), "HEAD")).toBe(
      "",
    );
    await register("branch-guard", "--range", `${base}..HEAD`);
    expect(process.exitCode).toBeUndefined();
  });

  it("leaves bookkeeping of other items for a later intake before one item starts", () => {
    fixture();
    for (const id of ["0002", "0003"]) peerCommit(`${REGISTER}/pjr-${id}-item.md`, "open\n");
    mergeRegisterBranch(PROJECT);
    const head = git(repo, "rev-parse", "HEAD");
    const needs = registerItemIntakeNeeds({ id: "PJR-0002", dependsOn: ["sample:PJR-0003"] });

    // Another item starts, and exec events arrive: neither is read by PJR-0002.
    peerCommit(`${REGISTER}/events/pjr-0001.yaml`, "action: start\n");
    peerCommit(`${EVENTS}/T-DOC-010/claim-1.json`, "{}\n", EVENTS_BRANCH);
    const postponed = mergeRegisterBranch(PROJECT, { needs });
    expect(postponed).toMatchObject({
      branches: [
        { status: "postponed", paths: [`${REGISTER}/events/pjr-0001.yaml`] },
        { status: "postponed" },
        { status: "absent" },
      ],
    });
    expect(git(repo, "rev-parse", "HEAD")).toBe(head);

    // The item it depends on changes: its state decides whether PJR-0002 may start.
    peerCommit(`${REGISTER}/pjr-0003-item.md`, "done\n");
    expect(mergeRegisterBranch(PROJECT, { needs })).toMatchObject({
      branches: [{ status: "merged" }, { status: "postponed" }, { status: "absent" }],
    });
    expect(git(repo, "show", `HEAD:${REGISTER}/pjr-0003-item.md`)).toBe("done");
    // What was left before came in with it.
    expect(existsSync(join(repo, `${REGISTER}/events/pjr-0001.yaml`))).toBe(true);

    // A file that names no item counts as needed.
    peerCommit(`${REGISTER}/notes.md`, "note\n");
    expect(mergeRegisterBranch(PROJECT, { needs })).toMatchObject({
      branches: [{ status: "merged" }, { status: "postponed" }, { status: "absent" }],
    });
  });

  // Three items run in parallel until they are closed. The steps are the intakes of
  // `exec run --register A B C --worktree --parallel 3` and the bookkeeping each step publishes.
  // `item`: an item's start takes in only what it reads (PJR-CRMQ). `run`: the intakes after the
  // integrations are also made once, at the end of the run (PJR-KCDX).
  it.each([
    { name: "before (every difference is taken in at every step)", mode: "all", expected: 7 },
    { name: "an item's start takes in only what it reads", mode: "item", expected: 5 },
    { name: "the integrations share one intake at the end of the run", mode: "run", expected: 3 },
  ] as const)("counts the intake merges of a parallel run: $name", async ({ mode, expected }) => {
    fixture();
    const base = git(repo, "rev-parse", "HEAD");
    const ids = ["0002", "0003", "0004"];
    const ticket = (id: string): string => `${REGISTER}/pjr-${id}-item.md`;
    const event = (id: string): string => `${REGISTER}/events/pjr-${id}.yaml`;
    const deferred = new DeferredSyncIntake(PROJECT);
    expect(deferred.applies).toBe(true);
    // register add --commit
    for (const id of ids) peerCommit(ticket(id), "open\n");
    // exec run: the intake at the start of the run
    mergeRegisterBranch(PROJECT);
    // each item's setup: the intake, then `register start`
    for (const id of ids) {
      mergeRegisterBranch(
        PROJECT,
        mode === "all" ? {} : { needs: registerItemIntakeNeeds({ id: `PJR-${id}` }) },
      );
      // The worktree is made from develop here: the item's own ticket is the published one.
      expect(git(repo, "show", `HEAD:${ticket(id)}`)).toBe(git(peer, "show", `HEAD:${ticket(id)}`));
      peerCommit(event(id), "action: start\n");
    }
    // each item's integration: the result, `register review`, then the intake
    for (const id of ids) {
      developCommit(`product-${id}.txt`, "result\n");
      peerCommit(ticket(id), "review\n");
      if (mode === "run") {
        deferred.postpone(`PJR-${id}`);
        expect(git(repo, "show", `HEAD:${ticket(id)}`)).toBe("open");
      } else {
        mergeRegisterBranch(PROJECT);
        expect(git(repo, "show", `HEAD:${ticket(id)}`)).toBe("review");
      }
    }
    if (mode === "run") {
      // A reader of the integration branch is told that the bookkeeping is behind, as before.
      git(repo, "fetch", "origin", `${BRANCH}:${BRANCH}`);
      expect(pendingSyncIntakeWarnings(PROJECT)).toEqual([
        expect.stringContaining("holds bookkeeping that is not taken in yet (6 file(s): "),
      ]);
    }
    // the end of the run: one intake for every integration that left its own
    expect(deferred.flush()).toEqual(mode === "run" ? ids.map((id) => `PJR-${id}`) : []);
    for (const id of ids) expect(git(repo, "show", `HEAD:${ticket(id)}`)).toBe("review");
    expect(pendingSyncIntakeWarnings(PROJECT)).toEqual([]);
    // A second flush has nothing left to take in.
    expect(deferred.flush()).toEqual([]);
    // register close --commit, then the next intake (the next run or `register branch-merge`)
    for (const id of ids) peerCommit(ticket(id), "done\n");
    mergeRegisterBranch(PROJECT);

    expect(intakes()).toHaveLength(expected);
    if (mode === "run") {
      const subject = (items: string): string =>
        `chore(register): merge ${BRANCH} into ${DEVELOP} (${items})`;
      expect(intakes().reverse()).toEqual([
        subject("PJR-0002, PJR-0003, PJR-0004"),
        subject("PJR-0002, PJR-0003, PJR-0004"),
        subject("PJR-0002, PJR-0003, PJR-0004"),
      ]);
    }
    for (const id of ids) expect(git(repo, "show", `HEAD:${ticket(id)}`)).toBe("done");
    expect(git(repo, "merge-base", "--is-ancestor", git(peer, "rev-parse", "HEAD"), "HEAD")).toBe(
      "",
    );
    await register("branch-guard", "--range", `${base}..HEAD`);
    expect(process.exitCode).toBeUndefined();
  });

  it("takes postponed bookkeeping in early when the next item depends on it", () => {
    fixture();
    const ticket = (id: string): string => `${REGISTER}/pjr-${id}-item.md`;
    peerCommit(ticket("0002"), "open\n");
    peerCommit(ticket("0003"), "open\n");
    mergeRegisterBranch(PROJECT);
    const deferred = new DeferredSyncIntake(PROJECT);
    // PJR-0002 is integrated; its review waits for the end of the run.
    peerCommit(ticket("0002"), "review\n");
    deferred.postpone("PJR-0002");

    // An unrelated item starts without an intake; one that depends on PJR-0002 reads its state.
    mergeRegisterBranch(PROJECT, { needs: registerItemIntakeNeeds({ id: "PJR-0009" }) });
    expect(git(repo, "show", `HEAD:${ticket("0002")}`)).toBe("open");
    mergeRegisterBranch(PROJECT, {
      needs: registerItemIntakeNeeds({ id: "PJR-0003", dependsOn: ["sample:PJR-0002"] }),
    });
    expect(git(repo, "show", `HEAD:${ticket("0002")}`)).toBe("review");

    // The end of the run finds nothing left and makes no second merge.
    expect(deferred.flush()).toEqual(["PJR-0002"]);
    expect(intakes()).toHaveLength(2);
  });

  it("keeps the published bookkeeping and names the recovery when the last intake fails", () => {
    fixture();
    const path = `${REGISTER}/pjr-0002-item.md`;
    peerCommit(path, "review\n");
    const published = git(peer, "rev-parse", "HEAD");
    const deferred = new DeferredSyncIntake(PROJECT);
    deferred.postpone("PJR-0002");
    // A register file edited directly on the integration branch stops the intake.
    write(join(repo, `${REGISTER}/pjr-0001-base.md`), "edited on develop\n");
    const head = git(repo, "rev-parse", "HEAD");

    expect(() => deferred.flush()).toThrow(
      /sync branch intake after the run failed[\s\S]*PJR-0002[\s\S]*register branch-merge --project sample/u,
    );
    expect(git(repo, "rev-parse", "HEAD")).toBe(head);
    expect(git(repo, "ls-remote", "origin", `refs/heads/${BRANCH}`)).toContain(published);

    // Once the cause is fixed, the manual intake brings the same bookkeeping in.
    git(repo, "checkout", "--", `${REGISTER}/pjr-0001-base.md`);
    mergeRegisterBranch(PROJECT);
    expect(git(repo, "show", `HEAD:${path}`)).toBe("review");
  });

  it("does not put the intake off without sync", () => {
    fixture({ enabled: false });
    expect(new DeferredSyncIntake(PROJECT).applies).toBe(false);
  });

  it("tells bookkeeping that is not taken in yet when the views are rebuilt", () => {
    fixture();
    expect(pendingSyncIntakeWarnings(PROJECT)).toEqual([]);
    peerCommit(`${REGISTER}/pjr-0002-first.md`, "first\n");
    // A local writer (a register command or the runner) moves the local sync branch.
    git(repo, "fetch", "origin", `${BRANCH}:${BRANCH}`);

    expect(pendingSyncIntakeWarnings(PROJECT)).toEqual([
      `${BRANCH} holds bookkeeping that is not taken in yet (1 file(s): PJR-0002); take it in ` +
        `with "specdojo register branch-merge --project ${PROJECT}"`,
    ]);
    // Only the integration branch is expected to carry the latest bookkeeping.
    expect(pendingSyncIntakeWarnings(PROJECT, { branch: "feature/sample/x" })).toEqual([]);

    mergeRegisterBranch(PROJECT);
    expect(pendingSyncIntakeWarnings(PROJECT)).toEqual([]);
  });

  it("does nothing without sync", async () => {
    fixture({ enabled: false });
    write(join(repo, `${REGISTER}/pjr-0001-base.md`), "edited on develop\n");
    git(repo, "add", "--", REGISTER);

    await register("branch-merge");
    await register("branch-guard", "--staged");

    expect(process.exitCode).toBeUndefined();
    expect(stdout.join("")).toContain("sync is not enabled for sample; nothing to merge.");
    expect(stdout.join("")).toContain("sync is not enabled for sample; skipped.");
  });
});
