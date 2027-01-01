import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  recordExecutorEvidence,
  recordParentValidationFailureOutput,
  recordReporterFailureOutput,
} from "../../../src/exec/evidence.js";
import { runParentValidationBatch } from "../../../src/exec/parent-validation.js";
import { assertNoPrivateRepoContent } from "../../../src/exec/private-repo-gate.js";
import { sanitizeRegisterConclusion } from "../../../src/exec/register.js";
import { updateResultStatus } from "../../../src/exec/results.js";
import { extractBlockReason } from "../../../src/exec/run/agent.js";
import { resolveProductRepos } from "../../../src/exec/task-repos.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";
import { appendGitFailureLog } from "../../../src/shared/git.js";
import {
  maskPrivateRepoText,
  PRIVATE_CONTENT_NOTICE,
  privateContentLines,
  refreshPrivateRepoContent,
  resetPrivateRepos,
  uncheckedPrivateFiles,
} from "../../../src/shared/private-repos.js";
import { recordJson, resetRecordPathRoots } from "../../../src/shared/record-paths.js";
import {
  validateProjectRepos,
  type SpecDojoProjectConfig,
} from "../../../src/shared/specdojo-config.js";

// 架空の非公開リポジトリ。実在するリポジトリの中身は使わない。
const DRAFT_JA = "月面の喫茶店で働くロボットの看板を、水彩の柔らかい色で描く。";
const DRAFT_EN = "Paint a teapot-shaped rocket landing beside the crystal lighthouse.";
const REMOVED = "The abandoned idea was a clockwork whale crossing the desert at night.";
const SHORT = "seed: 77";
const EXECUTION = "docs/ja/projects/prj-0001/execution";
const TICKET = "docs/ja/projects/prj-0001/controls/project-register/pjr-aaaa-poster.md";
const SECRETS = [DRAFT_JA, DRAFT_EN, REMOVED, SHORT];

let parent: string;
let project: string;
let studio: string;

function git(cwd: string, ...args: string[]): void {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(result.stderr);
}

function write(root: string, path: string, content: string | Buffer): string {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
  return file;
}

function commitAll(root: string): void {
  git(root, "add", "-A");
  git(
    root,
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.com",
    "commit",
    "-q",
    "-m",
    "init",
  );
}

function declare(isPrivate: boolean | undefined): void {
  resolveProductRepos(project, {
    base_path: "docs/ja/projects/prj-0001",
    repos: [
      {
        name: "studio",
        path: "../studio",
        ...(isPrivate === undefined ? {} : { private: isPrivate }),
      },
    ],
  } as SpecDojoProjectConfig);
}

function record(input: { stdout?: string; stderr?: string; exitCode?: number }) {
  const recorded = recordExecutorEvidence({
    repoRoot: project,
    worktreePath: project,
    executionPath: join(project, EXECUTION),
    taskId: "PJR-AAAA",
    runId: "run-1",
    actor: "agent",
    status: (input.exitCode ?? 0) === 0 ? "succeeded" : "failed",
    startedAt: "2026-01-01T00:00:00.000Z",
    completedAt: "2026-01-01T00:01:00.000Z",
    exitCode: input.exitCode ?? 0,
    attempts: 1,
    stdout: input.stdout ?? "",
    stderr: input.stderr ?? "",
    productWorktrees: [{ name: "studio", path: studio }],
  });
  const log = readFileSync(join(project, recorded.evidence.log_refs[0].path), "utf8");
  return { ...recorded, log, json: readFileSync(recorded.evidencePath, "utf8") };
}

function report(value: Record<string, unknown>): string {
  return `<specdojo_executor_evidence>\n${JSON.stringify(value)}\n</specdojo_executor_evidence>`;
}

function expectNoSecrets(text: string): void {
  for (const secret of SECRETS) expect(text).not.toContain(secret);
}

beforeEach(() => {
  parent = mkdtempSync(join(tmpdir(), "specdojo-private-"));
  project = join(parent, "project");
  studio = join(parent, "studio");
  write(project, "README.md", "# Public project\n");
  write(project, TICKET, "# PJR-AAAA\n\n## 5. Response\n\n_TODO_\n");
  write(studio, "prompts/poster.md", `# Poster\n\n${DRAFT_JA}\n${SHORT}\n\n${DRAFT_EN}\n`);
  write(studio, "prompts/old.md", `${REMOVED}\n`);
  for (const root of [project, studio]) {
    git(root, "init", "-q");
    commitAll(root);
  }
  // 未 commit の変更で消えた行は、差分の出力に写る。
  rmSync(join(studio, "prompts/old.md"));
  vi.spyOn(process.stdout, "write").mockReturnValue(true);
});

afterEach(() => {
  vi.restoreAllMocks();
  resetPrivateRepos();
  resetRecordPathRoots();
  rmSync(parent, { recursive: true, force: true });
});

describe("repos[].private", () => {
  it("accepts a boolean and rejects other values", () => {
    const check = (value: unknown) =>
      validateProjectRepos(
        "prj-0001",
        { repos: [{ name: "studio", path: "../studio", private: value }] } as never,
        ["prj-0001"],
        project,
      );
    expect(check(true)).toEqual([]);
    expect(check(false)).toEqual([]);
    expect(check("yes")).toEqual(["projects.prj-0001.repos[0].private must be a boolean"]);
  });
});

describe("matching", () => {
  beforeEach(() => declare(true));

  it.each([
    ["a plain read", `${DRAFT_JA}\n${SHORT}`],
    ["a numbered read", `     3\t${DRAFT_JA}\n     4\t${SHORT}`],
    ["a search result", `prompts/poster.md:3:${DRAFT_JA}\nprompts/poster.md:4:${SHORT}`],
    ["an added line of a diff", `+${DRAFT_JA}\n+${SHORT}`],
    ["a removed line of a diff", `-${REMOVED}`],
    ["an escaped JSON string", JSON.stringify({ content: `x\n${DRAFT_JA}\n${DRAFT_EN}` })],
    ["a line quoted in a sentence", `error near "${DRAFT_EN}" (1:3)`],
  ])("omits %s and says why", (_name, text) => {
    const masked = maskPrivateRepoText(`before\n${text}\nafter`);
    expectNoSecrets(masked);
    expect(masked).toBe(`before\n${PRIVATE_CONTENT_NOTICE}\nafter`);
  });

  it("keeps other lines, and a short line that does not follow a quote", () => {
    const text = `${SHORT}\nTests  12 passed (12)\n| --- | --- |`;
    expect(maskPrivateRepoText(text)).toBe(text);
  });

  it("finds content that the executor adds, including ignored files", () => {
    const added = "A velvet submarine should sing over the marble harbour.";
    expect(privateContentLines(added)).toEqual([]);
    write(studio, ".gitignore", "drafts/\n");
    write(studio, "drafts/next.txt", added);
    refreshPrivateRepoContent();
    expect(privateContentLines(added)).toEqual([1]);
  });

  it("lists text files that are too large to match", () => {
    write(studio, "big.txt", Buffer.alloc(6 * 1024 * 1024, "a"));
    refreshPrivateRepoContent();
    expect(uncheckedPrivateFiles()).toEqual(["studio:big.txt"]);
  });
});

describe("run records with a private repository", () => {
  beforeEach(() => declare(true));

  it("omits the whole agent output, in any encoding", () => {
    const encoded = Buffer.from(DRAFT_JA).toString("base64");
    const { log, json, evidence } = record({
      stdout: `cat prompts/poster.md\n${DRAFT_JA}\n${encoded}\n${report({
        final_message: `Drew the poster.\n${DRAFT_EN}`,
        completion_status: "complete",
        handoff: [`Prompt used: ${DRAFT_JA}`, "Check the colours."],
        validations: [{ command: "npm run lint", status: "passed", summary: DRAFT_EN }],
      })}`,
      stderr: `-${REMOVED}\n${SHORT}`,
    });
    expectNoSecrets(log + json);
    expect(log).not.toContain(encoded);
    expect(log).toContain('declared "private"');
    expect(evidence.final_message).toBe(`Drew the poster.\n${PRIVATE_CONTENT_NOTICE}`);
    expect(evidence.handoff).toEqual([PRIVATE_CONTENT_NOTICE, "Check the colours."]);
    expect(evidence.validations[0].command).toBe("npm run lint");
    expect(evidence.changes).toContainEqual({ path: "studio:prompts/old.md", status: "D" });
  });

  it("does not use agent output as the final message or the block reason", () => {
    const { json, evidence } = record({ stdout: SHORT, stderr: `x\n${SHORT}`, exitCode: 1 });
    expectNoSecrets(json);
    expect(evidence.final_message).toBe(PRIVATE_CONTENT_NOTICE);
    expect(evidence.block_reason).toBe("agent exited with non-zero code");
    expect(extractBlockReason(`x\n${SHORT}`)).toBe("agent exited with non-zero code");
    expect(extractBlockReason("blocked: missing input; need=file")).toContain("missing input");
  });

  it("omits the output of validations of the private repository and keeps the outcome", async () => {
    const batch = await runParentValidationBatch(
      [{ id: "typecheck", repo: "studio" }, "typecheck"],
      { project, repos: { studio } },
      (_definition, cwd) =>
        Promise.resolve({
          exitCode: 2,
          stdout: `${SHORT}\nplain tail\n`,
          stderr: cwd === studio ? "" : `quoted: ${DRAFT_EN}`,
        }),
    );
    const { evidence, evidencePath } = record({ stdout: "ok" });
    const updated = recordParentValidationFailureOutput({
      worktreePath: project,
      evidencePath,
      evidence: { ...evidence, validations: batch.validations },
      failureOutputs: batch.failureOutputs,
    });
    const logs = updated.log_refs
      .filter((ref) => ref.kind === "parent-validation-output")
      .map((ref) => readFileSync(join(project, ref.path), "utf8"));
    const [inStudio, inProject] = batch.validations;
    expect(inStudio.status).toBe("failed");
    expect(inStudio.summary).toMatch(/^exit 2: \(omitted: this output/u);
    expect(logs[0]).toContain("exit code: 2");
    expect(JSON.stringify(inStudio) + logs[0]).not.toMatch(/plain tail|seed: 77/u);
    // 公開のリポジトリの検査は、引用した行だけを省く。
    expect(inProject.summary).toContain("plain tail");
    expect(JSON.stringify(inProject) + logs[1]).not.toContain(DRAFT_EN);
    expectNoSecrets(readFileSync(evidencePath, "utf8").replaceAll(SHORT, ""));
  });

  it("omits quotes from reporter logs, Git logs, events and the register conclusion", () => {
    const { evidence, evidencePath } = record({ stdout: "ok" });
    const updated = recordReporterFailureOutput({
      worktreePath: project,
      evidencePath,
      evidence,
      invocationOutputs: [{ stdout: DRAFT_JA, stderr: SHORT }],
    });
    for (const ref of updated.log_refs)
      expectNoSecrets(readFileSync(join(project, ref.path), "utf8"));

    const log = join(project, "integrate.log");
    appendGitFailureLog(log, ["--- stdout ---", `+${DRAFT_EN}`, `-${REMOVED}`]);
    expect(readFileSync(log, "utf8")).toBe(`--- stdout ---\n${PRIVATE_CONTENT_NOTICE}\n`);

    expect(JSON.parse(recordJson({ msg: `wait: ${DRAFT_JA}`, by: "agent" }))).toEqual({
      msg: PRIVATE_CONTENT_NOTICE,
      by: "agent",
    });
    expect(sanitizeRegisterConclusion(`integrate failed: ${DRAFT_EN}`)).toBe(
      `integrate failed: ${PRIVATE_CONTENT_NOTICE}`,
    );
  });

  it("omits quotes from a result the agent wrote and keeps its structure", async () => {
    const result = write(
      project,
      `${EXECUTION}/result.md`,
      `---\nspecdojo:\n  id: prj-0001:xer-a\n  type: exec-result\n  mode: edit\n---\n\n# Edit Result\n\n## 1. Done\n\n- ${DRAFT_JA}\n\n| File | Note |\n| --- | --- |\n| poster | ${DRAFT_EN} |\n`,
    );
    await updateResultStatus(result, "blocked", "2026-01-01T00:00:00Z", `stopped: ${DRAFT_EN}`);
    const content = readFileSync(result, "utf8");
    expectNoSecrets(content);
    expect(content).toContain(`- ${PRIVATE_CONTENT_NOTICE}`);
    expect(content).toMatch(/\| \(omitted: [^|]+\| \(omitted: [^|]+\|/u);
    expect(content).toContain("## 1. Done");
    expect(content).toContain("stopped: (omitted");
  });
});

describe("assertNoPrivateRepoContent", () => {
  const check = (integrationRoot = project): void =>
    assertNoPrivateRepoContent({
      worktreePath: project,
      integrationRoot,
      executionRel: EXECUTION,
      logPath: join(project, "tmp/integrate.log"),
    });

  it("stops when a ticket or a record quotes the repository, without repeating the quote", () => {
    declare(true);
    write(project, TICKET, `# PJR-AAAA\n\n## 5. Response\n\nUsed: ${DRAFT_JA}\n`);
    write(project, `${EXECUTION}/runs/a/evidence.json`, JSON.stringify({ note: DRAFT_EN }));
    let message = "";
    try {
      check();
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain(`${TICKET}:5`);
    expect(message).toContain(`${EXECUTION}/runs/a/evidence.json`);
    expectNoSecrets(message);
  });

  it("only warns about a deliverable, and always tells what is not detected", () => {
    declare(true);
    write(project, "docs/poster.md", `${DRAFT_EN}\n`);
    expect(() => check()).not.toThrow();
    const log = readFileSync(join(project, "tmp/integrate.log"), "utf8");
    expect(log).toContain("docs/poster.md:1");
    expect(log).toContain("images, summaries and rewordings are not detected");
    expectNoSecrets(log);
  });

  it("does nothing without a private repository", () => {
    declare(undefined);
    write(project, TICKET, `${DRAFT_JA}\n`);
    const output = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    expect(() => check()).not.toThrow();
    expect(output).not.toHaveBeenCalled();
  });

  describe("with words that the public files already have", () => {
    // 架空の製品の名前（空白を除いて 14 字）。
    const NAME = "ほしぞら温度計 自動記録モード";
    const PLAN = `${NAME}を冬の展示の目玉にする`;
    // 索引に入る 12 字ごとの断片のうち、2 つ目が名前の中に収まる。
    const LONG = `来年の冬の催しでは、${NAME}を入口の高い壁に映して客を迎える`;

    beforeEach(() => {
      write(studio, "prompts/plan.md", `${PLAN}\n\n${LONG}\n`);
      write(project, "docs/product.md", `この製品には ${NAME} がある。\n`);
      commitAll(project);
      declare(true);
    });

    const stop = (line: string, integrationRoot?: string): string => {
      write(project, TICKET, `# PJR-AAAA\n\n${line}\n`);
      try {
        check(integrationRoot);
      } catch (error) {
        return (error as Error).message;
      }
      return "";
    };

    it("does not stop for a name in the public files, in a ticket or a record", () => {
      write(project, `${EXECUTION}/runs/a/evidence.json`, JSON.stringify({ note: `${NAME}の件` }));
      expect(privateContentLines(NAME)).toEqual([1]);
      expect(stop(`調べたもの: ${NAME}を試した`)).toBe("");
      expect(readFileSync(join(project, "tmp/integrate.log"), "utf8")).not.toContain("blocked");
    });

    it("stops for the name when only the run added it to the public files", () => {
      write(project, "docs/product.md", "この製品の名前は未定。\n");
      commitAll(project);
      write(project, "docs/new.md", `${NAME}\n`);
      expect(stop(NAME)).toContain(`${TICKET}:3`);
    });

    it("does not read the commits of the run as public files", () => {
      const main = join(parent, "main");
      git(project, "worktree", "add", "-q", "-b", "target", main);
      write(project, "docs/deliverable.md", `${DRAFT_JA}\n`);
      commitAll(project);
      expect(stop(`引用: ${DRAFT_JA}`, main)).toContain(`${TICKET}:3`);
      expect(stop(`調べたもの: ${NAME}`, main)).toBe("");
    });

    it.each([
      ["a name and a separate quote", `${NAME}と、${DRAFT_JA}`],
      ["a whole private line that holds the name", PLAN],
      ["a quote of two windows that matches the index at the name only", LONG.slice(10, 35)],
    ])("stops for %s", (_name, line) => {
      expect(stop(line)).toContain(`${TICKET}:3`);
    });

    it("stops when the public files cannot be read", () => {
      expect(stop(NAME, join(parent, "missing"))).toContain(`${TICKET}:3`);
    });
  });

  it("shows the matched words only in an interactive terminal, and never records them", () => {
    declare(true);
    write(project, TICKET, `# PJR-AAAA\n\nUsed: ${DRAFT_EN}\n`);
    const words = DRAFT_EN.replaceAll(" ", "");
    const run = (isTTY: boolean): { output: string; message: string } => {
      const output = vi.spyOn(process.stdout, "write").mockReturnValue(true);
      output.mockClear();
      const original = Object.getOwnPropertyDescriptor(process.stdout, "isTTY");
      Object.defineProperty(process.stdout, "isTTY", { value: isTTY, configurable: true });
      let message = "";
      try {
        check();
      } catch (error) {
        message = (error as Error).message;
      } finally {
        if (original) Object.defineProperty(process.stdout, "isTTY", original);
        else Reflect.deleteProperty(process.stdout, "isTTY");
      }
      return { output: output.mock.calls.map(([text]) => String(text)).join(""), message };
    };
    const terminal = run(true);
    expect(terminal.output).toContain(`${TICKET}:3: "${words}"`);
    const piped = run(false);
    const log = readFileSync(join(project, "tmp/integrate.log"), "utf8");
    for (const text of [terminal.message, piped.message, piped.output, log]) {
      expect(text).toContain(`${TICKET}:3`);
      expect(text).not.toContain(words);
      expectNoSecrets(text);
    }
  });
});

describe("run records without the declaration", () => {
  it.each([undefined, false])("stay as they were (private: %s)", async (value) => {
    declare(value);
    const { log, evidence } = record({ stdout: DRAFT_JA, stderr: `x\n${SHORT}`, exitCode: 1 });
    expect(log).toBe(`${DRAFT_JA}\nx\n${SHORT}`);
    expect(evidence.final_message).toBe(DRAFT_JA);
    expect(evidence.block_reason).toBe(`agent exited with non-zero code: ${SHORT}`);
    const batch = await runParentValidationBatch(
      [{ id: "typecheck", repo: "studio" }],
      { project, repos: { studio } },
      () => Promise.resolve({ exitCode: 1, stdout: DRAFT_EN, stderr: "" }),
    );
    expect(batch.validations[0].summary).toBe(`exit 1: ${DRAFT_EN}`);
    expect(batch.failureOutputs[0].stdout).toBe(DRAFT_EN);
  });
});
