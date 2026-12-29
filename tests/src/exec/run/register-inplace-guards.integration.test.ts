import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assertInPlaceRegisterCommitGuards,
  InPlaceCommitGuardError,
  readyDocsBeforeAgent,
} from "../../../../src/exec/run/register-inplace-guards.js";
import { worktreeStatusPaths } from "../../../../src/exec/worktree-ops.js";
import { gitEnvironment } from "../../../../src/shared/git-environment.js";

const TASK_ID = "PJR-AB12";
const RUN_DIR = `execution/runs/register/${TASK_ID}/20261229T000000Z-aabbccdd`;
const RESULT_REL = `${RUN_DIR}/result.md`;
const PLAN_REL = `${RUN_DIR}/plan.md`;
const TICKET_REL = "docs/register/pjr-ab12-sample.md";
const VIEW_REL = "docs/register/generated/pjr-index.md";

const roots: string[] = [];

afterEach(() => {
  vi.restoreAllMocks();
  while (roots.length > 0) rmSync(roots.pop()!, { recursive: true, force: true });
});

function markdown(status: string, body = "body"): string {
  return `---\nspecdojo:\n  id: sample\n  status: ${status}\n---\n\n# Sample\n\n${body}\n`;
}

function write(root: string, relPath: string, content: string): void {
  mkdirSync(dirname(join(root, relPath)), { recursive: true });
  writeFileSync(join(root, relPath), content, "utf8");
}

// A repository as it is before an in-place register run: tracked drafts and a draft ticket.
function setupRepository(): string {
  const root = mkdtempSync(join(tmpdir(), "specdojo-inplace-guards-"));
  roots.push(root);
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, env: gitEnvironment(), stdio: "pipe" });
  git("init", "--quiet");
  write(root, "docs/a.md", markdown("draft"));
  write(root, "docs/b.md", markdown("draft"));
  write(root, TICKET_REL, markdown("draft"));
  write(root, "execution/README.md", "# execution\n");
  write(root, "README.md", "# root\n");
  git("add", "-A");
  git("commit", "--quiet", "-m", "init");
  return root;
}

// What the runner writes for the run before and after the agent: the plan and the result.
function writeRunRecords(root: string): void {
  write(root, PLAN_REL, "# Plan\n");
  write(root, RESULT_REL, "# Result\n");
}

function runGuards(
  root: string,
  options: { preexisting?: string[]; readyBefore?: Set<string>; managed?: string[] } = {},
): void {
  assertInPlaceRegisterCommitGuards({
    repoRoot: root,
    executionPath: join(root, "execution"),
    resultPath: join(root, RESULT_REL),
    taskId: TASK_ID,
    targets: [],
    ticketPath: join(root, TICKET_REL),
    preexisting: options.preexisting ?? [],
    readyBefore: options.readyBefore ?? new Set(),
    currentPaths: worktreeStatusPaths(root),
    runnerManaged: [PLAN_REL, RESULT_REL, TICKET_REL, ...(options.managed ?? [])],
  });
}

function stderrText(spy: { mock: { calls: unknown[][] } }): string {
  return spy.mock.calls.map(([message]) => String(message)).join("");
}

describe("guards before the commit of an in-place register run", () => {
  it("lets the changes a register task may commit through", () => {
    const root = setupRepository();
    writeRunRecords(root);
    write(root, "docs/a.md", markdown("draft", "edited by the agent"));
    write(root, "docs/new.md", markdown("draft"));
    write(root, "NOTE.md", "# new file at the top level\n");
    write(root, "tmp/scratch.js", "// scratch\n");
    write(root, `${RUN_DIR}/evidence.json`, "{}\n");
    // A derived view is generated as `ready`; the runner manages it and the agent does not write it.
    write(root, VIEW_REL, markdown("ready"));

    expect(() => runGuards(root, { managed: [VIEW_REL] })).not.toThrow();
  });

  it("stops on a new file outside the places a register task may add files to", () => {
    const root = setupRepository();
    writeRunRecords(root);
    write(root, "scratch/notes.py", "print('scratch')\n");
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    expect(() => runGuards(root)).toThrow(InPlaceCommitGuardError);
    expect(() => runGuards(root)).toThrow(
      /^commit-scope: commit blocked; paths=scratch\/notes\.py; 1 non-target changes/,
    );

    // The same mechanism name leads the line on standard error and is kept in the handoff.
    expect(stderrText(stderr)).toMatch(/^commit-scope: commit blocked; paths=scratch\/notes\.py;/m);
    const result = readFileSync(join(root, RESULT_REL), "utf8");
    expect(result).toContain("`commit-scope`");
    expect(result).toContain("`scratch/notes.py`");
  });

  it("stops on a record of another run", () => {
    const root = setupRepository();
    writeRunRecords(root);
    const otherPlan = "execution/runs/register/PJR-ZZ99/20261229T000000Z-11223344/plan.md";
    write(root, otherPlan, "# other plan edited by the agent\n");
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    expect(() => runGuards(root)).toThrow(/^commit-scope: commit blocked; paths=.*PJR-ZZ99/);
  });

  it('stops when the agent promotes a document to "ready"', () => {
    const root = setupRepository();
    writeRunRecords(root);
    write(root, "docs/a.md", markdown("ready"));
    write(root, "docs/created.md", markdown("ready"));
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    expect(() => runGuards(root)).toThrow(
      /^ready-promotion: .*; paths=docs\/a\.md, docs\/created\.md; promotion to "ready" is human-only/,
    );

    expect(stderrText(stderr)).toMatch(/^blocked: ready-promotion: /m);
    const result = readFileSync(join(root, RESULT_REL), "utf8");
    expect(result).toContain("`ready-promotion`");
    expect(result).toContain("`docs/a.md`");
    expect(result).toContain("`docs/created.md`");
  });

  it('stops when the agent promotes the ticket, which the runner manages, to "ready"', () => {
    const root = setupRepository();
    writeRunRecords(root);
    write(root, TICKET_REL, markdown("ready"));
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    expect(() => runGuards(root)).toThrow(/^ready-promotion: .*paths=docs\/register\/pjr-ab12/);
  });

  it("does not stop on changes that were in the working tree before the agent started", () => {
    const root = setupRepository();
    // The person promoted a document and the ticket, and left a file of their own, before the run.
    write(root, "docs/b.md", markdown("ready"));
    write(root, TICKET_REL, markdown("ready"));
    write(root, "scratch/mine.py", "print('mine')\n");
    const preexisting = worktreeStatusPaths(root);
    const readyBefore = readyDocsBeforeAgent(root, preexisting);
    expect([...readyBefore].sort()).toEqual(["docs/b.md", TICKET_REL]);

    writeRunRecords(root);
    write(root, "docs/a.md", markdown("draft", "edited by the agent"));
    write(root, TICKET_REL, markdown("ready", "response written by the agent"));

    expect(() => runGuards(root, { preexisting, readyBefore })).not.toThrow();
    expect(readFileSync(join(root, RESULT_REL), "utf8")).toBe("# Result\n");
  });

  it("still stops on a promotion the agent made in a file that was dirty before", () => {
    const root = setupRepository();
    write(root, TICKET_REL, markdown("draft", "edited by the person"));
    const preexisting = worktreeStatusPaths(root);
    const readyBefore = readyDocsBeforeAgent(root, preexisting);
    expect(readyBefore.size).toBe(0);

    writeRunRecords(root);
    write(root, TICKET_REL, markdown("ready", "edited by the person"));
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    expect(() => runGuards(root, { preexisting, readyBefore })).toThrow(/^ready-promotion: /);
  });
});
