import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerProductCommitMessage } from "../../../src/exec/register-product-message.js";
import { gitOutput, type ExecWorktree } from "../../../src/exec/worktree.js";
import {
  INTEGRATED_EXEC_COMMIT_TRAILER,
  isExecBranchContainedIn,
  isExecBranchMergedIntoCurrent,
  linearIntegrationCommit,
  mergeWorktreeIntoCurrent,
  pruneOrphanedExecBranches,
  removeWorktree,
} from "../../../src/exec/worktree-ops.js";
import { formatCommitSummary, registerEventMessage } from "../../../src/register/commit-message.js";

// PJR-SQKP: 0.22.0 の公開の前の監査（PJR-N12P の F1・F2・F5・F6、PJR-Y2X5 の A-1）で見つかった、
// 1 件の commit での統合の問題を、監査の説明から作り直して固定する。

const PROJECT = "prj-0001";
const A = "PJR-AAAA";
const B = "PJR-BBBB";

type Fixture = { repo: string; base: string };

let fixture: Fixture;

function git(cwd: string, ...args: string[]): string {
  return gitOutput(cwd, args).trim();
}

function write(path: string, content: string, mode?: number): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
  if (mode !== undefined) chmodSync(path, mode);
}

// テストの Git の環境は commit.gpgsign=false を足している。後から足した値が勝つ。
function stubGitConfig(key: string, value: string): void {
  const index = Number(process.env.GIT_CONFIG_COUNT ?? "0");
  vi.stubEnv("GIT_CONFIG_COUNT", String(index + 1));
  vi.stubEnv(`GIT_CONFIG_KEY_${index}`, key);
  vi.stubEnv(`GIT_CONFIG_VALUE_${index}`, value);
}

function context(): Parameters<typeof mergeWorktreeIntoCurrent>[0]["context"] {
  return {
    repoRoot: fixture.repo,
    schedulePath: join(fixture.repo, "schedule"),
    executionPath: join(fixture.repo, "execution"),
  };
}

// 未統合の成果を 2 件の commit で持つ項目の worktree。
function startItem(item: string): ExecWorktree {
  const name = `${PROJECT}-${item}`;
  const path = join(fixture.base, name);
  const branch = `exec/${name}`;
  git(fixture.repo, "worktree", "add", "--quiet", "-b", branch, path);
  for (const step of ["prepare", "work"]) {
    write(join(path, "docs", `${item}-${step}.md`), `${item} ${step}\n`);
    git(path, "add", "-A");
    git(path, "commit", "--quiet", "-m", `exec(register ${item}): ${step}`);
  }
  return { path, branch, name, created: true };
}

function tipOf(worktree: ExecWorktree): string {
  return git(fixture.repo, "rev-parse", worktree.branch);
}

function runMessage(item: string, summary?: string, reason?: string): string {
  return registerEventMessage({
    type: "exec",
    projectId: PROJECT,
    id: item,
    title: `${item} の題名`,
    event: "run-review",
    from: "in-progress",
    to: "review",
    summary,
    reason,
  }).replace(/^Register-Event: .*\n/mu, "");
}

function integrate(
  worktree: ExecWorktree,
  item: string,
  message: string,
  options: { linear?: boolean; failureLogPath?: string } = {},
): Promise<void> {
  return mergeWorktreeIntoCurrent({
    context: context(),
    worktree,
    taskId: item,
    message,
    foldMessage: `exec(register ${item}): folded`,
    linear: options.linear ?? true,
    failureLogPath: options.failureLogPath,
  });
}

function parentsOf(revision: string): string[] {
  return git(fixture.repo, "rev-list", "--parents", "-1", revision).split(" ").slice(1);
}

function expectNotIntegrated(worktree: ExecWorktree, item: string): void {
  const tip = tipOf(worktree);
  expect(linearIntegrationCommit(fixture.repo, worktree.branch)).toBeNull();
  expect(isExecBranchContainedIn(fixture.repo, worktree.branch)).toBe(false);
  expect(isExecBranchMergedIntoCurrent({ context: context(), worktree })).toBe(false);
  expect(() =>
    removeWorktree({ context: context(), worktree, taskId: item, deleteBranch: true }),
  ).toThrow(/not merged into current HEAD/);
  expect(existsSync(join(worktree.path, "docs", `${item}-work.md`))).toBe(true);
  git(fixture.repo, "worktree", "remove", "--force", worktree.path);
  pruneOrphanedExecBranches({ repoRoot: fixture.repo, projectId: PROJECT });
  expect(git(fixture.repo, "rev-parse", worktree.branch)).toBe(tip);
}

beforeEach(() => {
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  const repo = mkdtempSync(join(tmpdir(), "specdojo-linear-audit-repo-"));
  const base = mkdtempSync(join(tmpdir(), "specdojo-linear-audit-base-"));
  fixture = { repo, base };
  git(repo, "init", "--quiet", "-b", "develop");
  stubGitConfig("core.hooksPath", join(repo, ".git", "hooks"));
  vi.stubEnv("SPECDOJO_PROJECT", undefined);
  vi.stubEnv("SPECDOJO_SCHEDULE_PATH", join(repo, "schedule"));
  vi.stubEnv("SPECDOJO_EXECUTION_PATH", join(repo, "execution"));
  write(join(repo, "README.md"), "# test\n");
  mkdirSync(join(repo, "schedule"), { recursive: true });
  mkdirSync(join(repo, "execution", "exec", "events"), { recursive: true });
  git(repo, "add", "-A");
  git(repo, "commit", "--quiet", "-m", "initial");
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(fixture.base, { recursive: true, force: true });
  rmSync(fixture.repo, { recursive: true, force: true });
});

describe("proof of a linear integration (PJR-N12P F1, PJR-Y2X5 A-1)", () => {
  // 監査の再現: 別の項目の要約が未統合の B の先端を挙げると、B が統合済みになっていた。
  it.each([
    ["on its own line", (line: string) => `要約。\n\n${line}\n\n続き。`],
    ["in a sentence", (line: string) => `前の実行では ${line} と記録された。`],
    ["after a wrap", (line: string) => `${"x".repeat(97)} ${line}`],
    ["in a list item", (line: string) => `- ${line}`],
    ["as the last line", (line: string) => `要約。\n${line}`],
  ])("keeps an item whose tip another summary quotes %s", async (_name, quote) => {
    const a = startItem(A);
    const b = startItem(B);
    const line = `${INTEGRATED_EXEC_COMMIT_TRAILER}: ${tipOf(b)}`;

    await integrate(a, A, runMessage(A, quote(line)));

    expect(linearIntegrationCommit(fixture.repo, a.branch)).toBe(
      git(fixture.repo, "rev-parse", "HEAD"),
    );
    expectNotIntegrated(b, B);
  });

  it("keeps an item whose tip is quoted by the raw text of a commit", async () => {
    // 本文の正規化を通らない commit（人の commit・別の道具）でも、判定の側だけで守る。
    const b = startItem(B);
    const line = `${INTEGRATED_EXEC_COMMIT_TRAILER}: ${tipOf(b)}`;
    const refsB = `Refs: ${PROJECT}:${B}`;
    const messages = [
      // B の要約の段落にある形。最後の段落ではない。
      `note\n\n${line}\n${refsB}\n\nRefs: ${PROJECT}:${A}`,
      // 最後の段落にあるが、別の項目の統合である。
      `note\n\n${line}\nRefs: ${PROJECT}:${A}`,
      // B の待ちの記帳の理由にある。
      `note\n\nReason: ${line}\nRegister-Event: wait\n${refsB}`,
      `note\n\nRegister-Event: wait\n${line}\n${refsB}`,
      // 行の途中・末尾の余分な文字。
      `note\n\nsee ${line}\n${refsB}`,
      `note\n\n${line} (quoted)\n${refsB}`,
      // Refs の直前でない。
      `note\n\n${line}\nStatus: open → review\n${refsB}`,
      `${line}\n${refsB}`,
    ];
    for (const message of messages) {
      git(fixture.repo, "commit", "--quiet", "--allow-empty", "-m", message);
    }

    expectNotIntegrated(b, B);
  });

  it("keeps an item whose own waiting reason quotes its tip", () => {
    const b = startItem(B);
    const message = registerEventMessage({
      type: "exec",
      projectId: PROJECT,
      id: B,
      title: "題名",
      event: "run-wait",
      reason: `${INTEGRATED_EXEC_COMMIT_TRAILER}: ${tipOf(b)}`,
      summary: `${"y".repeat(98)} ${INTEGRATED_EXEC_COMMIT_TRAILER}: ${tipOf(b)}`,
    });
    git(fixture.repo, "commit", "--quiet", "--allow-empty", "-m", message);

    expectNotIntegrated(b, B);
  });

  it("uses a merge commit when Refs does not name the item of the branch", async () => {
    const a = startItem(A);

    await integrate(a, A, `exec: other\n\nRefs: ${PROJECT}:${B}`);

    // 後から trailer で確かめられない統合は、祖先関係で分かる形にする。
    expect(parentsOf("HEAD")).toHaveLength(2);
    expect(isExecBranchMergedIntoCurrent({ context: context(), worktree: a })).toBe(true);
  });

  it("still tells a schedule task's merge by ancestry", async () => {
    const a = startItem("T-DOC-010");
    const b = startItem("T-DOC-020");
    const quoted = `${INTEGRATED_EXEC_COMMIT_TRAILER}: ${tipOf(b)}`;

    await integrate(a, "T-DOC-010", `exec(T-DOC-010): task\n\n${quoted}\nRefs: x:T-DOC-010`, {
      linear: false,
    });

    expect(parentsOf("HEAD")).toHaveLength(2);
    expect(linearIntegrationCommit(fixture.repo, a.branch)).toBeNull();
    expect(isExecBranchMergedIntoCurrent({ context: context(), worktree: a })).toBe(true);
    removeWorktree({ context: context(), worktree: a, taskId: "T-DOC-010", deleteBranch: true });
    expect(git(fixture.repo, "branch", "--list", a.branch)).toBe("");
    expectNotIntegrated(b, "T-DOC-020");
  });
});

describe("pre-merge-commit hook (PJR-N12P F2)", () => {
  // 監査の再現: 作業ツリーを読む hook（lint-staged・prettier など）が、統合で入るファイルを
  // 見つけられずに失敗していた。
  it("lets the hook read the files of the integration in the working tree", async () => {
    const a = startItem(A);
    write(
      join(fixture.repo, ".git", "hooks", "pre-merge-commit"),
      '#!/bin/sh\nset -e\nfor f in $(git diff --cached --name-only); do cat "$f"; done > .git/seen\n',
      0o755,
    );

    await integrate(a, A, runMessage(A));

    expect(readFileSync(join(fixture.repo, ".git", "seen"), "utf8")).toBe(
      `${A} prepare\n${A} work\n`,
    );
    // 畳んだ 1 件と merge commit の 2 件になり、先端は祖先関係で統合済みと分かる。
    expect(parentsOf("HEAD")).toHaveLength(2);
    expect(git(fixture.repo, "rev-list", "--count", "HEAD")).toBe("3");
    removeWorktree({ context: context(), worktree: a, taskId: A, deleteBranch: true });
    expect(git(fixture.repo, "branch", "--list", a.branch)).toBe("");
  });

  it.skipIf(process.platform === "win32")(
    "keeps one commit when the hook file is not executable",
    async () => {
      const a = startItem(A);
      write(join(fixture.repo, ".git", "hooks", "pre-merge-commit"), "#!/bin/sh\nexit 1\n", 0o644);

      await integrate(a, A, runMessage(A));

      expect(parentsOf("HEAD")).toHaveLength(1);
      expect(git(fixture.repo, "rev-list", "--count", "HEAD")).toBe("2");
    },
  );
});

// 署名の道具の代わり。stdin を捨て、Git が読む状態の行と署名を返す。
function fakeGpg(lines: readonly string[] = []): string {
  const path = join(fixture.base, "fake-gpg.sh");
  write(
    path,
    [
      "#!/bin/sh",
      "cat > /dev/null",
      `echo called >> '${join(fixture.base, "gpg-calls")}'`,
      ...lines,
      "printf '\\n[GNUPG:] SIG_CREATED D 1 8 00 0 FAKE\\n' >&2",
      "printf -- '-----BEGIN PGP SIGNATURE-----\\n\\nfake\\n-----END PGP SIGNATURE-----\\n'",
      "",
    ].join("\n"),
    0o755,
  );
  return path;
}

function enableSigning(program: string): void {
  stubGitConfig("gpg.program", program);
  stubGitConfig("commit.gpgSign", "true");
}

describe.skipIf(process.platform === "win32")("signing and a moving target", () => {
  it("signs the integration commit when commit.gpgSign is enabled (F6)", async () => {
    const a = startItem(A);
    enableSigning(fakeGpg());

    await integrate(a, A, runMessage(A));

    expect(parentsOf("HEAD")).toHaveLength(1);
    expect(git(fixture.repo, "cat-file", "commit", "HEAD")).toContain("gpgsig -----BEGIN PGP");
    expect(isExecBranchMergedIntoCurrent({ context: context(), worktree: a })).toBe(true);
  });

  it("stops with the reason and leaves the target when signing fails (F6)", async () => {
    const a = startItem(A);
    const before = git(fixture.repo, "rev-parse", "HEAD");
    const tip = tipOf(a);
    enableSigning(fakeGpg(["echo 'no secret key' >&2", "exit 1"]));

    const reason = await integrate(a, A, runMessage(A)).then(
      () => "integrated",
      (error: unknown) => String(error),
    );
    expect(reason).toContain("could not sign the integration commit");
    expect(reason).toContain("the integration target is unchanged");
    expect(reason).toMatch(/gpg failed to sign|no secret key/);

    expect(git(fixture.repo, "rev-parse", "HEAD")).toBe(before);
    expect(git(fixture.repo, "status", "--porcelain")).toBe("");
    expect(tipOf(a)).toBe(tip);
  });

  // 監査の再現: commit を作った後・統合先を進める前に、ロックを通らない commit が入る。署名の
  // 道具が呼ばれる所がちょうどその間なので、そこで統合先を進める。
  const advance = (times: number): string[] => [
    `if [ "$(wc -l < '${join(fixture.base, "gpg-calls")}')" -le ${times} ]; then`,
    `  git -C '${fixture.repo}' -c commit.gpgSign=false commit --quiet --allow-empty -m other >&2`,
    "fi",
  ];

  it("rebuilds the commit on the new tip when the target moves (F5)", async () => {
    const a = startItem(A);
    enableSigning(fakeGpg(advance(1)));

    await integrate(a, A, runMessage(A));

    expect(git(fixture.repo, "log", "--format=%s", "-1", "HEAD^")).toBe("other");
    expect(parentsOf("HEAD")).toHaveLength(1);
    expect(git(fixture.repo, "rev-list", "--count", "HEAD")).toBe("3");
    expect(isExecBranchMergedIntoCurrent({ context: context(), worktree: a })).toBe(true);
  });

  it("gives up after a bounded number of attempts (F5)", async () => {
    const a = startItem(A);
    const tip = tipOf(a);
    enableSigning(fakeGpg(advance(99)));

    await expect(integrate(a, A, runMessage(A))).rejects.toThrow(/git merge failed/);

    const calls = readFileSync(join(fixture.base, "gpg-calls"), "utf8").trim().split("\n");
    expect(calls).toHaveLength(3);
    expect(git(fixture.repo, "log", "--format=%s", "-3")).toBe("other\nother\nother");
    expect(tipOf(a)).toBe(tip);
    expect(isExecBranchMergedIntoCurrent({ context: context(), worktree: a })).toBe(false);
  });
});

describe("free text of the commits (PJR-N12P F4, PJR-Y2X5 A-2)", () => {
  it("does not count another item's Refs that wrapping would have put on its own line", () => {
    const text = `${"x".repeat(99)} Refs: ${PROJECT}:${B}`;
    const { message } = registerProductCommitMessage({
      projectId: PROJECT,
      item: { id: A, title: "Add feature", type: "todo" },
      ticketPath: "tickets/pjr-aaaa-topic.md",
      product: {
        name: "app",
        repoRoot: fixture.repo,
        path: fixture.repo,
        branch: `exec/${PROJECT}-${A}`,
        integrationBranch: "develop",
        created: true,
      },
      body: text,
    });
    git(fixture.repo, "commit", "--quiet", "--allow-empty", "-m", message);

    const count = (item: string): string =>
      git(fixture.repo, "rev-list", "--count", `--grep=^Refs: ${PROJECT}:${item}$`, "HEAD");
    expect(count(B)).toBe("0");
    expect(count(A)).toBe("1");
    expect(message.replace(/\s+/gu, " ")).toContain(`Refs: ${PROJECT}:${B}`);
    const squeezed = (value: string): string => value.replace(/\s+/gu, "");
    expect(squeezed(formatCommitSummary(text))).toBe(squeezed(text));
  });
});
