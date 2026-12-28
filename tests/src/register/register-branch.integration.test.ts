import { spawn, spawnSync } from "node:child_process";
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
import { dirname, join, relative, resolve } from "node:path";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { readAllEventFiles, writeEventFile } from "../../../src/exec/events.js";
import type { ExecEventV1 } from "../../../src/exec/types.js";
import { transitionWithRegisterTicketResponse } from "../../../src/exec/run/register-sync.js";
import { mergeRegisterBranch } from "../../../src/shared/register-merge.js";
import { gitEnvironment } from "../../../src/shared/git.js";
import {
  inRegisterBranch,
  inRegisterBranchSync,
  pushRegisterBranch,
  resolveRegisterBranchTarget,
} from "../../../src/shared/register-branch.js";

const PROJECT = "sample";
const BRANCH = "project/sample/sync/register";
const EVENTS_BRANCH = "project/sample/sync/exec-events";
const REGISTER = "docs/sample/controls/project-register";
const EVENTS = "docs/sample/execution/exec/events";

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(`${args.join(" ")}: ${result.stdout}\n${result.stderr}`);
  return result.stdout.trimEnd();
}

async function register(...args: string[]): Promise<void> {
  const program = new Command().exitOverride();
  registerRegisterCommands(program);
  await program.parseAsync(["register", ...args], { from: "user" });
}

async function add(id: string, topic: string, project = PROJECT, commit = true): Promise<void> {
  await register(
    "add",
    "--project",
    project,
    "--id",
    id,
    "--type",
    "todo",
    "--title",
    topic,
    "--topic",
    topic,
    "--registered",
    "2026-11-23T00:00:00Z",
    ...(commit ? ["--commit"] : []),
  );
}

function write(path: string, value: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, value);
}

function event(type: ExecEventV1["type"], actor = "agent-1"): ExecEventV1 {
  return {
    v: 1,
    ts: type === "claim" ? "2026-11-23T00:00:00Z" : "2026-11-23T00:01:00Z",
    type,
    task_id: "T-001",
    by: actor,
    msg: type,
  };
}

describe("register branch synchronization", () => {
  const originalCwd = process.cwd();
  const sourceRoot = resolve(originalCwd);
  let parent: string;
  let repo: string;
  let remote: string;
  let peer: string;

  function fixture(sync: unknown = { enabled: true }, repos?: unknown): void {
    parent = mkdtempSync(join(tmpdir(), "specdojo-register-sync-"));
    repo = join(parent, "repo");
    peer = join(parent, "peer");
    remote = join(parent, "remote.git");
    mkdirSync(repo);
    git(parent, "init", "--bare", remote);
    git(repo, "init", "-b", "project/sample/develop");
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
            members_path: "pm-members.yaml",
            sync,
            ...(repos === undefined ? {} : { repos }),
          },
        },
      }),
    );
    cpSync(
      join(sourceRoot, "docs/ja/specdojo/templates"),
      join(repo, "docs/ja/specdojo/templates"),
      { recursive: true },
    );
    write(join(repo, ".gitignore"), "**/generated/\n**/exec/.locks/\nnode_modules/\n");
    write(
      join(repo, "docs/sample/pm-members.yaml"),
      [
        "id: sample:pm-members",
        "type: project",
        "status: ready",
        "title: Test members",
        "rulebook: specdojo:pm-members-rulebook",
        "version: 1",
        "project_id: sample",
        "members:",
        "  - { nickname: alice, display_name: Alice, roles: [PO], type: human }",
        "  - { nickname: bob, display_name: Bob, roles: [DEV], type: human }",
        "",
      ].join("\n"),
    );
    write(join(repo, "product.txt"), "base\n");
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: initial repository");
    git(repo, "remote", "add", "origin", remote);
    git(repo, "branch", BRANCH);
    git(repo, "branch", EVENTS_BRANCH);
    git(repo, "push", "origin", "project/sample/develop", BRANCH, EVENTS_BRANCH);
    git(parent, "clone", "--branch", BRANCH, remote, peer);
    process.chdir(repo);
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
  }

  function ticket(id: string, topic: string): string {
    return `${REGISTER}/${id.toLowerCase()}-${topic}.md`;
  }

  afterEach(() => {
    process.chdir(originalCwd);
    if (parent) rmSync(parent, { recursive: true, force: true });
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  function start(id: string): Promise<void> {
    return register("start", "--project", PROJECT, "--id", id, "--commit");
  }

  // PJR-KCDX: the runner publishes an executor's ticket response in the same commit as the review
  // transition. Rejects with what the transition wrote to stderr when it fails.
  async function publishWithReview(source: string, path: string, id = "PJR-AB12"): Promise<void> {
    const messages: string[] = [];
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
      messages.push(String(chunk));
      return true;
    });
    try {
      const reviewed = await transitionWithRegisterTicketResponse(
        PROJECT,
        source,
        join(source, path),
        async (responseArgs) => {
          await register(
            "review",
            ...["--project", PROJECT, "--id", id, "--skip-if-review"],
            ...responseArgs,
            "--commit",
          );
          const succeeded = process.exitCode === undefined;
          process.exitCode = undefined;
          return succeeded;
        },
      );
      if (!reviewed) throw new Error(messages.join(""));
    } finally {
      stderr.mockRestore();
    }
  }

  it("commits and pushes add/update/transitions in another worktree and preserves source changes", async () => {
    fixture();
    const head = git(repo, "rev-parse", "HEAD");
    write(join(repo, "product.txt"), "staged product edit\n");
    git(repo, "add", "product.txt");
    await add("PJR-AB12", "first-item");
    await register(
      "update",
      "--project",
      PROJECT,
      "--id",
      "PJR-AB12",
      "--priority",
      "high",
      "--commit",
    );
    for (const command of ["defer", "reopen", "reject", "reopen"]) {
      await register(command, "--project", PROJECT, "--id", "PJR-AB12", "--commit");
    }
    for (const command of ["start", "wait", "start", "review"]) {
      await register(command, "--project", PROJECT, "--id", "PJR-AB12", "--commit");
    }
    const completionFile = join(parent, "completed-work.md");
    write(
      completionFile,
      "| No | 作業 | 担当 | 状態 | メモ |\n| --- | --- | --- | --- | --- |\n| 1 | 実装 | DEV | done | 完了 |\n",
    );
    await register(
      "update",
      "--project",
      PROJECT,
      "--id",
      "PJR-AB12",
      "--section",
      "作業内容",
      "--section-file",
      completionFile,
      "--commit",
    );
    await register(
      "close",
      "--project",
      PROJECT,
      "--id",
      "PJR-AB12",
      "--conclusion",
      "completed",
      "--commit",
    );
    expect(process.exitCode).toBeUndefined();
    expect(git(remote, "show", `${BRANCH}:${ticket("PJR-AB12", "first-item")}`)).toContain(
      "priority: high",
    );
    expect(git(remote, "show", `${BRANCH}:${REGISTER}/events/pjr-ab12.yaml`)).toContain(
      "action: reject",
    );
    expect(git(remote, "show", `${BRANCH}:${ticket("PJR-AB12", "first-item")}`)).toContain(
      "item_status: done",
    );
    expect(git(repo, "rev-parse", "HEAD")).toBe(head);
    expect(readFileSync(join(repo, "product.txt"), "utf8")).toBe("staged product edit\n");
    expect(git(repo, "diff", "--cached", "--name-only")).toBe("product.txt");
    expect(existsSync(join(repo, ticket("PJR-AB12", "first-item")))).toBe(false);
    expect(
      git(remote, "diff", "--name-only", `${head}..${BRANCH}`)
        .split("\n")
        .every((path) => path.startsWith(`${REGISTER}/`)),
    ).toBe(true);
  });

  it("warns about the owner's role once and still pushes the decision (PJR-S3ZM)", async () => {
    fixture();
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    await register(
      ...["add", "--project", PROJECT, "--id", "PJR-QA12", "--type", "question"],
      ...["--title", "question", "--topic", "question", "--owner", "PO", "--commit"],
    );
    stderr.mockClear();
    await register(
      ...["close", "--project", PROJECT, "--id", "PJR-QA12", "--by", "bob", "--commit"],
    );

    const warnings = stderr.mock.calls.flat().join("");
    expect(process.exitCode, warnings).toBeUndefined();
    expect(warnings.match(/WARN: PJR-QA12 の担当のロールは PO/g)).toHaveLength(1);
    expect(git(remote, "show", `${BRANCH}:${ticket("PJR-QA12", "question")}`)).toContain(
      "item_status: decided",
    );
  });

  it("reads relative --section-file paths from the caller's cwd when committing to the register branch", async () => {
    fixture();
    write(join(repo, "tmp/add-work.md"), "- 起票時の作業内容\n");
    write(join(repo, "tmp/update-work.md"), "- 更新時の作業内容\n");
    await register(
      "add",
      "--project",
      PROJECT,
      "--id",
      "PJR-AB12",
      "--type",
      "todo",
      "--title",
      "relative-section",
      "--topic",
      "relative-section",
      "--registered",
      "2026-11-23T00:00:00Z",
      "--section",
      "作業内容",
      "--section-file",
      "tmp/add-work.md",
      "--commit",
    );
    expect(process.exitCode).toBeUndefined();
    expect(git(remote, "show", `${BRANCH}:${ticket("PJR-AB12", "relative-section")}`)).toContain(
      "- 起票時の作業内容",
    );

    await register(
      "update",
      "--project",
      PROJECT,
      "--id",
      "PJR-AB12",
      "--section",
      "作業内容",
      "--section-file",
      "tmp/update-work.md",
      "--commit",
    );
    expect(process.exitCode).toBeUndefined();
    const updated = git(remote, "show", `${BRANCH}:${ticket("PJR-AB12", "relative-section")}`);
    expect(updated).toContain("- 更新時の作業内容");
    expect(updated).not.toContain("- 起票時の作業内容");
  });

  it("keeps the current-branch commit when sync is disabled", async () => {
    fixture({ enabled: false });
    const remoteHead = git(remote, "rev-parse", BRANCH);
    await add("PJR-AB12", "local-item");
    expect(process.exitCode).toBeUndefined();
    expect(existsSync(join(repo, ticket("PJR-AB12", "local-item")))).toBe(true);
    expect(git(remote, "rev-parse", BRANCH)).toBe(remoteHead);
    expect(git(repo, "status", "--porcelain")).toBe("");
  });

  it("publishes concurrent runner responses under the shared lock without editing the exec tree", async () => {
    fixture();
    await add("PJR-AB12", "first-item");
    await add("PJR-CD34", "second-item");
    mergeRegisterBranch(PROJECT);
    const head = git(repo, "rev-parse", "HEAD");
    const paths = [ticket("PJR-AB12", "first-item"), ticket("PJR-CD34", "second-item")];
    const sources = paths.map((path, index) => {
      const source = join(parent, `exec-${index}`);
      git(repo, "worktree", "add", "-b", `exec/response-${index}`, source, "HEAD");
      write(join(source, path), readFileSync(join(source, path), "utf8") + `\nResponse ${index}\n`);
      return source;
    });
    await start("PJR-AB12");
    await start("PJR-CD34");
    const before = Number(git(remote, "rev-list", "--count", BRANCH));
    await Promise.all(
      paths.map((path, index) =>
        publishWithReview(sources[index]!, path, index === 0 ? "PJR-AB12" : "PJR-CD34"),
      ),
    );
    // One commit per item carries both the response and the transition.
    expect(Number(git(remote, "rev-list", "--count", BRANCH))).toBe(before + 2);
    expect(git(remote, "log", "--format=%s", BRANCH)).not.toContain("publish response");
    paths.forEach((path, index) => {
      expect(git(remote, "show", `${BRANCH}:${path}`)).toContain(`Response ${index}`);
      expect(readFileSync(join(sources[index]!, path), "utf8")).not.toContain(`Response ${index}`);
      expect(git(sources[index]!, "status", "--porcelain")).toBe("");
    });
    expect(git(remote, "show", `${BRANCH}:${paths[0]}`)).toContain("item_status: review");
    expect(git(repo, "rev-parse", "HEAD")).toBe(head);
    expect(git(repo, "status", "--porcelain")).toBe("");
  });

  it("merges an independent remote edit and refuses conflicting responses without losing source edits", async () => {
    fixture();
    await add("PJR-AB12", "first-item");
    await start("PJR-AB12");
    mergeRegisterBranch(PROJECT);
    const path = ticket("PJR-AB12", "first-item");
    const original = readFileSync(join(repo, path), "utf8");
    git(peer, "pull", "--rebase", "origin", BRANCH);
    write(join(peer, path), original.replace("## 1. 概要", "## 1. 概要\n\nRemote input"));
    git(peer, "add", path);
    git(peer, "commit", "-m", "test: independent remote input");
    git(peer, "push", "origin", BRANCH);
    write(join(repo, path), original + "\nExecutor response\n");
    await publishWithReview(repo, path);
    const published = git(remote, "show", `${BRANCH}:${path}`);
    expect(published).toContain("Remote input");
    expect(published).toContain("Executor response");
    // The source still has its old HEAD; a divergent edit to the same response must stop.
    write(join(repo, path), original + "\nConflicting response\n");
    await expect(publishWithReview(repo, path)).rejects.toThrow("conflict");
    expect(readFileSync(join(repo, path), "utf8")).toContain("Conflicting response");
    expect(git(remote, "show", `${BRANCH}:${path}`)).toBe(published);
  });

  it("retains executor responses when push is rejected", async () => {
    fixture();
    await add("PJR-AB12", "first-item");
    await start("PJR-AB12");
    mergeRegisterBranch(PROJECT);
    const path = ticket("PJR-AB12", "first-item");
    const response = readFileSync(join(repo, path), "utf8") + "\nRetained response\n";
    write(join(repo, path), response);
    write(join(remote, "hooks/pre-receive"), "#!/bin/sh\nexit 1\n");
    const { chmodSync } = await import("node:fs");
    chmodSync(join(remote, "hooks/pre-receive"), 0o755);
    await expect(publishWithReview(repo, path)).rejects.toThrow("Register push failed");
    // Neither half is published alone: the remote has no response and no review transition, and
    // the response is back in the source ticket.
    expect(readFileSync(join(repo, path), "utf8")).toBe(response);
    expect(git(repo, "show", `${BRANCH}:${path}`)).toContain("Retained response");
    expect(git(remote, "show", `${BRANCH}:${path}`)).not.toContain("Retained response");
    expect(git(remote, "show", `${BRANCH}:${path}`)).toContain("item_status: in-progress");
  });

  it("puts a response left for another ticket back and loses neither response", async () => {
    fixture();
    await add("PJR-AB12", "first-item");
    await add("PJR-CD34", "second-item");
    await start("PJR-AB12");
    await start("PJR-CD34");
    mergeRegisterBranch(PROJECT);
    const [first, second] = [ticket("PJR-AB12", "first-item"), ticket("PJR-CD34", "second-item")];
    const remoteHead = git(remote, "rev-parse", BRANCH);
    // An in-place run of PJR-AB12 died between setting its response aside and the transition.
    const base = readFileSync(join(repo, first), "utf8");
    write(
      join(repo, ".git/specdojo-ticket-response.json"),
      `${JSON.stringify({ path: first, base, edited: `${base}\nLeft response\n` })}\n`,
    );
    write(join(repo, second), readFileSync(join(repo, second), "utf8") + "\nSecond response\n");

    await expect(publishWithReview(repo, second, "PJR-CD34")).rejects.toThrow(
      `Register edits cannot enter an exec commit: ${first}`,
    );

    // Both responses are back in their tickets, and nothing was published.
    expect(readFileSync(join(repo, first), "utf8")).toContain("Left response");
    expect(readFileSync(join(repo, second), "utf8")).toContain("Second response");
    expect(existsSync(join(repo, ".git/specdojo-ticket-response.json"))).toBe(false);
    expect(git(remote, "rev-parse", BRANCH)).toBe(remoteHead);
  });

  it("rebases a runner response after another clone pushes between its pull and push", async () => {
    fixture();
    await add("PJR-AB12", "first-item");
    await start("PJR-AB12");
    mergeRegisterBranch(PROJECT);
    git(peer, "pull", "--rebase", "origin", BRANCH);
    const path = ticket("PJR-AB12", "first-item");
    write(join(repo, path), readFileSync(join(repo, path), "utf8") + "\nRunner response\n");
    const peerNote = `${REGISTER}/peer-note.md`;
    write(join(peer, peerNote), "Peer response\n");
    const hook = join(repo, ".git/hooks/post-commit");
    write(
      hook,
      `#!/bin/sh
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_COMMON_DIR GIT_PREFIX
if ! test -e '${join(parent, "peer-pushed")}'; then
  git -C '${peer}' add -- '${peerNote}'
  git -C '${peer}' commit -m 'test: parallel peer response'
  git -C '${peer}' push origin '${BRANCH}'
  touch '${join(parent, "peer-pushed")}'
fi
`,
    );
    const { chmodSync } = await import("node:fs");
    chmodSync(hook, 0o755);
    await publishWithReview(repo, path);
    expect(git(remote, "show", `${BRANCH}:${path}`)).toContain("Runner response");
    expect(git(remote, "show", `${BRANCH}:${path}`)).toContain("item_status: review");
    expect(git(remote, "show", `${BRANCH}:${peerNote}`)).toBe("Peer response");
    expect(git(repo, "status", "--porcelain")).toBe("");
  });

  function syncWorktree(): string {
    let path: string | undefined;
    for (const line of git(repo, "worktree", "list", "--porcelain").split("\n")) {
      if (line.startsWith("worktree ")) path = line.slice(9);
      if (line === `branch refs/heads/${BRANCH}`) return path!;
    }
    throw new Error(`No worktree for ${BRANCH}`);
  }

  function captureStderr(): string[] {
    const messages: string[] = [];
    vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
      messages.push(String(chunk));
      return true;
    });
    return messages;
  }

  function updatePriority(priority: string): Promise<void> {
    return register(
      "update",
      "--project",
      PROJECT,
      "--id",
      "PJR-AB12",
      "--priority",
      priority,
      "--commit",
    );
  }

  it("scans the whole sync worktree only before the rebase and before the push of one update", async () => {
    fixture();
    await add("PJR-AB12", "first-item");
    const trace = join(parent, "trace2.json");
    vi.stubEnv("GIT_TRACE2_EVENT", trace);
    try {
      await updatePriority("high");
    } finally {
      vi.unstubAllEnvs();
    }
    expect(process.exitCode).toBeUndefined();
    const statuses = readFileSync(trace, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as { event?: string; argv?: string[] })
      .filter((entry) => entry.event === "start" && entry.argv?.includes("status"))
      .map((entry) => entry.argv!);
    const whole = statuses.filter((argv) => !argv.includes("--"));
    const limited = statuses.filter((argv) => argv.includes("--"));
    expect(whole).toHaveLength(2);
    // Commit candidates and the post-hook check inspect only the ticket and its event file.
    expect(limited).toHaveLength(2);
    for (const argv of limited) {
      expect(argv.slice(argv.indexOf("--") + 1).every((path) => path.startsWith(REGISTER))).toBe(
        true,
      );
    }
    expect(git(remote, "show", `${BRANCH}:${ticket("PJR-AB12", "first-item")}`)).toContain(
      "priority: high",
    );
  });

  it("refuses to commit when the sync worktree has an untracked file outside the register", async () => {
    fixture();
    await add("PJR-AB12", "first-item");
    const remoteHead = git(remote, "rev-parse", BRANCH);
    write(join(syncWorktree(), "stray.txt"), "left behind\n");
    const stderr = captureStderr();
    await updatePriority("high");
    expect(process.exitCode).toBe(1);
    expect(stderr.join("")).toContain("Register worktree has uncommitted changes: stray.txt");
    expect(git(remote, "rev-parse", BRANCH)).toBe(remoteHead);
  });

  it("refuses to commit when a register file in the sync worktree is already modified", async () => {
    fixture();
    await add("PJR-AB12", "first-item");
    const remoteHead = git(remote, "rev-parse", BRANCH);
    const path = ticket("PJR-AB12", "first-item");
    const worktree = syncWorktree();
    write(join(worktree, path), readFileSync(join(worktree, path), "utf8") + "\nUnsaved note\n");
    const stderr = captureStderr();
    await updatePriority("high");
    expect(process.exitCode).toBe(1);
    expect(stderr.join("")).toContain(`Register worktree has uncommitted changes: ${path}`);
    expect(readFileSync(join(worktree, path), "utf8")).toContain("Unsaved note");
    expect(git(remote, "rev-parse", BRANCH)).toBe(remoteHead);
  });

  it("refuses to push when a commit hook leaves a change outside the commit targets", async () => {
    fixture();
    await add("PJR-AB12", "first-item");
    const remoteHead = git(remote, "rev-parse", BRANCH);
    const hook = join(repo, ".git/hooks/pre-commit");
    write(hook, "#!/bin/sh\necho hook > hook-output.txt\n");
    const { chmodSync } = await import("node:fs");
    chmodSync(hook, 0o755);
    const stderr = captureStderr();
    await updatePriority("high");
    expect(process.exitCode).toBe(1);
    expect(stderr.join("")).toContain("Register worktree has uncommitted changes: hook-output.txt");
    expect(git(remote, "rev-parse", BRANCH)).toBe(remoteHead);
    expect(git(syncWorktree(), "show", `HEAD:${ticket("PJR-AB12", "first-item")}`)).toContain(
      "priority: high",
    );
  });

  // Rejects a ticket with a bare URL and reports it on stdout, as markdownlint (MD034) does.
  async function rejectBareUrls(): Promise<void> {
    const hook = join(repo, ".git/hooks/pre-commit");
    write(
      hook,
      `#!/bin/sh
found="$(git grep --cached -n 'https://' -- '${REGISTER}/*.md')" || exit 0
echo "$found" | cut -d: -f1,2 | sed 's|$|:3 error MD034/no-bare-urls Bare URL used|'
exit 1
`,
    );
    const { chmodSync } = await import("node:fs");
    chmodSync(hook, 0o755);
  }

  it("leaves no change in the sync worktree when a hook rejects the commit, so other writers go on", async () => {
    fixture();
    await add("PJR-AB12", "first-item");
    await add("PJR-CD34", "second-item");
    const worktree = syncWorktree();
    // Bookkeeping that is committed but not pushed yet must survive the rollback.
    write(join(worktree, REGISTER, "waiting.md"), "waiting for a push\n");
    git(worktree, "add", REGISTER);
    git(worktree, "commit", "-m", "test: unpublished bookkeeping");
    const head = git(worktree, "rev-parse", "HEAD");
    const path = ticket("PJR-AB12", "first-item");
    const before = readFileSync(join(worktree, path), "utf8");
    await rejectBareUrls();
    const updateDescription = (description: string): Promise<void> =>
      register(
        "update",
        "--project",
        PROJECT,
        "--id",
        "PJR-AB12",
        "--description",
        description,
        "--commit",
      );

    const stderr = captureStderr();
    await updateDescription("See https://example.com/a");
    expect(process.exitCode).toBe(1);
    expect(stderr.join("")).toMatch(/pjr-ab12-first-item\.md:\d+:3 error MD034\/no-bare-urls/);
    expect(stderr.join("")).toContain("rolled back; nothing was committed");
    expect(stderr.join("")).not.toContain("ローカルに残っています");
    expect(git(worktree, "status", "--porcelain")).toBe("");
    expect(git(worktree, "rev-parse", "HEAD")).toBe(head);
    expect(readFileSync(join(worktree, path), "utf8")).toBe(before);

    // A rejected add leaves neither its ticket nor its event file.
    process.exitCode = undefined;
    await register(
      "add",
      "--project",
      PROJECT,
      "--id",
      "PJR-GH78",
      "--type",
      "todo",
      "--title",
      "bare",
      "--topic",
      "bare",
      "--description",
      "https://example.com/b",
      "--commit",
    );
    expect(process.exitCode).toBe(1);
    expect(git(worktree, "status", "--porcelain")).toBe("");
    expect(existsSync(join(worktree, ticket("PJR-GH78", "bare")))).toBe(false);

    // The first bookkeeping of exec run for another item: the same child CLI process and arguments
    // as spawnRegisterTransition, which cannot re-run itself from a test worker.
    const started = spawnSync(
      process.execPath,
      [
        "--import",
        join(sourceRoot, "node_modules/tsx/dist/loader.mjs"),
        join(sourceRoot, "src/specdojo.ts"),
        ...["register", "start", "--id", "PJR-CD34", "--by", "SpecDojo"],
        ...["--project", PROJECT, "--commit"],
      ],
      { cwd: repo, encoding: "utf8", env: gitEnvironment() },
    );
    expect(started.status, started.stderr).toBe(0);
    expect(git(remote, "show", `${BRANCH}:${ticket("PJR-CD34", "second-item")}`)).toContain(
      "item_status: in-progress",
    );
    expect(git(remote, "show", `${BRANCH}:${REGISTER}/waiting.md`)).toBe("waiting for a push");

    // The same command passes once its cause is fixed.
    process.exitCode = undefined;
    await updateDescription("See the design");
    expect(process.exitCode).toBeUndefined();
    expect(git(remote, "show", `${BRANCH}:${path}`)).toContain("See the design");
  });

  it("undoes a rejected runner response in the sync worktree and keeps the source edit", async () => {
    fixture();
    await add("PJR-AB12", "first-item");
    await start("PJR-AB12");
    mergeRegisterBranch(PROJECT);
    await rejectBareUrls();
    const path = ticket("PJR-AB12", "first-item");
    const response = readFileSync(join(repo, path), "utf8") + "\nhttps://example.com/a\n";
    write(join(repo, path), response);
    await expect(publishWithReview(repo, path)).rejects.toThrow(
      /MD034[\s\S]*rolled back; nothing was committed/,
    );
    expect(readFileSync(join(repo, path), "utf8")).toBe(response);
    expect(git(syncWorktree(), "status", "--porcelain")).toBe("");
    await updatePriority("high");
    expect(process.exitCode).toBeUndefined();
  });

  it("writes locally without --commit even when synchronization is enabled", async () => {
    fixture();
    const head = git(remote, "rev-parse", BRANCH);
    await add("PJR-AB12", "uncommitted-item", PROJECT, false);
    expect(process.exitCode).toBeUndefined();
    expect(existsSync(join(repo, ticket("PJR-AB12", "uncommitted-item")))).toBe(true);
    expect(git(remote, "rev-parse", BRANCH)).toBe(head);
  });

  it("honors a custom branch and named remote, creating a local branch from the remote", async () => {
    fixture({
      enabled: true,
      remote: "team",
      branches: { register: { branch: "bookkeeping/sample" } },
    });
    git(repo, "remote", "rename", "origin", "team");
    git(repo, "push", "team", "HEAD:refs/heads/bookkeeping/sample");
    await add("PJR-AB12", "custom-target");
    expect(process.exitCode).toBeUndefined();
    expect(
      git(remote, "show", `bookkeeping/sample:${ticket("PJR-AB12", "custom-target")}`),
    ).toContain("custom-target");
  });

  it("routes cross-project add to register without requiring a local integration branch", async () => {
    fixture();
    const configPath = join(repo, ".specdojo/specdojo.config.json");
    const config = JSON.parse(readFileSync(configPath, "utf8"));
    config.projects.caller = {};
    config.projects.sample.integration_branch = "project/missing/develop";
    write(configPath, JSON.stringify(config));
    git(repo, "add", ".specdojo/specdojo.config.json");
    git(repo, "commit", "-m", "test: caller project");
    git(repo, "switch", "-c", "project/caller/develop");
    const head = git(repo, "rev-parse", "HEAD");
    await add("PJR-AB12", "cross-project-item");
    expect(process.exitCode).toBeUndefined();
    expect(git(repo, "rev-parse", "HEAD")).toBe(head);
    expect(git(remote, "show", `${BRANCH}:${ticket("PJR-AB12", "cross-project-item")}`)).toContain(
      "cross-project-item",
    );
  });

  it("stops with initialization guidance before writing if the remote branch is absent", async () => {
    fixture({ enabled: true, branches: { register: { branch: "bookkeeping/missing" } } });
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    await add("PJR-AB12", "missing-branch");
    expect(process.exitCode).toBe(1);
    expect(stderr.mock.calls.flat().join("")).toContain(
      "プロジェクトの develop ブランチから作ってください",
    );
    expect(existsSync(join(repo, ticket("PJR-AB12", "missing-branch")))).toBe(false);
  });

  it("commits bookkeeping in the sync worktree when repos paths exist only relative to the main worktree", async () => {
    fixture({ enabled: true }, [{ name: "product", path: "../product-repo" }]);
    mkdirSync(join(parent, "product-repo"));
    await add("PJR-AB12", "repos-path");
    expect(process.exitCode).toBeUndefined();
    expect(git(remote, "show", `${BRANCH}:${ticket("PJR-AB12", "repos-path")}`)).toContain(
      "repos-path",
    );
  });

  it("does not claim bookkeeping is preserved when nothing was left behind", async () => {
    fixture();
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const target = resolveRegisterBranchTarget(PROJECT)!;
    await expect(
      inRegisterBranch(target, async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow(/commit も push もしていません/);
    expect(stderr).not.toHaveBeenCalledWith(expect.stringContaining("ローカルに残っています"));
  });

  it("does not create a worktree, fetch or push on dry-run", async () => {
    fixture();
    const head = git(remote, "rev-parse", BRANCH);
    git(repo, "remote", "remove", "origin");
    await register(
      "add",
      "--project",
      PROJECT,
      "--id",
      "PJR-AB12",
      "--type",
      "todo",
      "--title",
      "preview",
      "--topic",
      "preview",
      "--commit",
      "--dry-run",
    );
    expect(process.exitCode).toBeUndefined();
    expect(git(repo, "worktree", "list", "--porcelain")).not.toContain(
      `branch refs/heads/${BRANCH}`,
    );
    expect(git(remote, "rev-parse", BRANCH)).toBe(head);
  });

  it("pushes schedule claim/complete events and reads state from the exec-events branch", () => {
    fixture();
    const head = git(repo, "rev-parse", "HEAD");
    const schedule = join(repo, "docs/sample/schedule");
    const claim = writeEventFile(schedule, event("claim"));
    const complete = writeEventFile(schedule, event("complete"));
    expect(claim).not.toContain(join(repo, EVENTS));
    expect(readAllEventFiles(schedule).map((item) => item.event.type)).toEqual([
      "claim",
      "complete",
    ]);
    const published = git(remote, "ls-tree", "-r", "--name-only", EVENTS_BRANCH, EVENTS).split(
      "\n",
    );
    expect(published).toHaveLength(2);
    // PJR-G2CC: events live in the task directory without `by` and `type` in the name.
    expect(
      published.every((path) => /^[^\n]*\/T-001\/20261123T\d{6}Z-[0-9a-f]{8}\.json$/.test(path)),
    ).toBe(true);
    expect(
      git(remote, "show", `${EVENTS_BRANCH}:${EVENTS}/T-001/${complete.split("/").at(-1)}`),
    ).toContain('"type": "complete"');
    // PJR-FF88: schedule から名前を読めないタスクは、ID を名前の代わりにする。
    expect(git(remote, "log", "-1", "--pretty=%B", EVENTS_BRANCH)).toBe(
      `docs(exec T-001): 完了: T-001\n\nExec-Event: complete\nRefs: ${PROJECT}:T-001`,
    );
    expect(git(repo, "rev-parse", "HEAD")).toBe(head);
    expect(existsSync(join(repo, EVENTS))).toBe(false);
  });

  it("waits for another process to release the branch lock before writing an event", async () => {
    fixture();
    const commonDir = resolve(repo, git(repo, "rev-parse", "--git-common-dir"));
    const slot = join(commonDir, "specdojo/register/lock/slot-1");
    // Another process holds the slot, as `register ... --commit` does, and releases it later.
    write(
      join(slot, "owner.json"),
      JSON.stringify({ actor: "holder", pid: 2_147_483_646, token: "t" }),
    );
    const releaser = spawn(
      process.execPath,
      [
        "-e",
        "setTimeout(() => require('node:fs').rmSync(process.argv[1], { recursive: true }), 1500)",
        slot,
      ],
      { stdio: "ignore" },
    );
    const startedAt = Date.now();

    writeEventFile(join(repo, "docs/sample/schedule"), event("claim"));

    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(1_000);
    expect(existsSync(slot)).toBe(false);
    expect(
      git(remote, "ls-tree", "-r", "--name-only", EVENTS_BRANCH, EVENTS).split("\n"),
    ).toHaveLength(1);
    await new Promise((resolveExit) => {
      if (releaser.exitCode !== null) resolveExit(undefined);
      else releaser.once("exit", resolveExit);
    });
  });

  it("stops with the branch and the waited time once the wait limit passes", () => {
    fixture();
    const target = resolveRegisterBranchTarget(PROJECT)!;
    const commonDir = resolve(repo, git(repo, "rev-parse", "--git-common-dir"));
    const slot = join(commonDir, "specdojo/register/lock/slot-1");
    write(
      join(slot, "owner.json"),
      JSON.stringify({ actor: "holder", pid: 2_147_483_646, token: "t" }),
    );
    const operation = vi.fn();

    expect(() => inRegisterBranchSync(target, operation, { timeoutMs: 300, pollMs: 50 })).toThrow(
      /Register branch project\/sample\/sync\/register is still busy after waiting 0\.[3-9]s \(limit 0\.3s\)/,
    );
    expect(operation).not.toHaveBeenCalled();
  });

  it("rejects a claim when a different clone has already claimed the task", () => {
    fixture();
    process.chdir(peer);
    writeEventFile(join(peer, "docs/sample/schedule"), event("claim", "agent-2"));
    process.chdir(repo);
    expect(() => writeEventFile(join(repo, "docs/sample/schedule"), event("claim"))).toThrow(
      "state is doing",
    );
  });

  it("rebases and retries an actual non-fast-forward rejection without losing either writer", async () => {
    fixture();
    const target = resolveRegisterBranchTarget(PROJECT)!;
    await inRegisterBranch(target, async (worktree) => {
      // Both clones start at the same remote commit; peer pushes after our pull, before our push.
      write(join(worktree, REGISTER, "local.md"), "local\n");
      git(worktree, "add", REGISTER);
      git(worktree, "commit", "-m", "test: local record");
      write(join(peer, REGISTER, "peer.md"), "peer\n");
      git(peer, "add", REGISTER);
      git(peer, "commit", "-m", "test: peer record");
      git(peer, "push", "origin", BRANCH);
      pushRegisterBranch(target, worktree);
      expect(git(worktree, "status", "--porcelain")).toBe("");
    });
    const files = git(remote, "ls-tree", "-r", "--name-only", BRANCH, REGISTER);
    expect(files).toContain("local.md");
    expect(files).toContain("peer.md");
    expect(git(repo, "rev-parse", BRANCH)).toBe(git(remote, "rev-parse", BRANCH));
  });

  it("preserves local commits and reports recovery steps when the server rejects a push", async () => {
    fixture();
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    write(
      join(remote, "hooks/pre-receive"),
      "#!/bin/sh\necho 'permission denied by test server' >&2\nexit 1\n",
    );
    const { chmodSync } = await import("node:fs");
    chmodSync(join(remote, "hooks/pre-receive"), 0o755);
    const remoteHead = git(remote, "rev-parse", BRANCH);
    await add("PJR-AB12", "preserved-item");
    expect(process.exitCode).toBe(1);
    expect(git(repo, "show", `${BRANCH}:${ticket("PJR-AB12", "preserved-item")}`)).toContain(
      "preserved-item",
    );
    expect(git(remote, "rev-parse", BRANCH)).toBe(remoteHead);
    expect(stderr.mock.calls.flat().join("")).toContain("permission denied by test server");
    expect(stderr.mock.calls.flat().join("")).toContain("add を繰り返さないでください");
    // Do not let another command silently publish unresolved bookkeeping.
    process.exitCode = undefined;
    stderr.mockClear();
    await add("PJR-CD34", "later-item");
    expect(process.exitCode).toBe(1);
    expect(stderr.mock.calls.flat().join("")).toContain("previous register sync failed");
  });

  it("leaves a rebase conflict and the local record available for manual recovery", async () => {
    fixture();
    const target = resolveRegisterBranchTarget(PROJECT)!;
    let retained = "";
    await expect(
      inRegisterBranch(target, async (worktree) => {
        retained = worktree;
        write(join(worktree, REGISTER, "conflict.md"), "local\n");
        git(worktree, "add", REGISTER);
        git(worktree, "commit", "-m", "test: local conflicting record");
        write(join(peer, REGISTER, "conflict.md"), "remote\n");
        git(peer, "add", REGISTER);
        git(peer, "commit", "-m", "test: remote conflicting record");
        git(peer, "push", "origin", BRANCH);
        pushRegisterBranch(target, worktree);
      }),
    ).rejects.toThrow("git rebase --continue");
    expect(readFileSync(join(retained, REGISTER, "conflict.md"), "utf8")).toContain("local");
    expect(git(retained, "show", `ORIG_HEAD:${REGISTER}/conflict.md`)).toBe("local");
    expect(git(remote, "show", `${BRANCH}:${REGISTER}/conflict.md`)).toBe("remote");
  });

  it("uses an external project's configured register branch via its CLI", async () => {
    fixture();
    // A real target CLI runs the current sources. This avoids a dependency on a prebuilt dist.
    const entrypoint = join(repo, "node_modules/.bin/specdojo");
    const loader = join(sourceRoot, "node_modules/tsx/dist/loader.mjs");
    write(
      entrypoint,
      `#!/usr/bin/env node\nif(process.argv.includes('--version')) { console.log('0.10.0'); } else {\n` +
        `const {spawnSync}=require('node:child_process');\n` +
        `const r=spawnSync(process.execPath,['--import',${JSON.stringify(loader)},${JSON.stringify(join(sourceRoot, "src/specdojo.ts"))},...process.argv.slice(2)],{stdio:'inherit'});process.exit(r.status??1);}\n`,
    );
    const { chmodSync } = await import("node:fs");
    chmodSync(entrypoint, 0o755);
    const caller = join(parent, "caller");
    write(
      join(caller, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: "caller",
        projects: { caller: {} },
        external_projects: { upstream: { path: relative(caller, repo), project_id: PROJECT } },
      }),
    );
    process.chdir(caller);
    await add("PJR-AB12", "external-item", "upstream");
    expect(process.exitCode).toBeUndefined();
    expect(git(remote, "show", `${BRANCH}:${ticket("PJR-AB12", "external-item")}`)).toContain(
      "external-item",
    );
    expect(existsSync(join(repo, ticket("PJR-AB12", "external-item")))).toBe(false);
  });
});
