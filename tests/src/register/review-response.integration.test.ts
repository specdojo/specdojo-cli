import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import { gitEnvironment } from "../../../src/exec/worktree.js";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { writeRegisterTicketResponse } from "../../../src/register/ticket-response.js";

// PJR-797D: `exec run --register` は、executor の対応結果の転記と review への遷移を 1 件の commit に
// まとめる。commit の後で止まった run の再開が同じ記帳をもう一度流しても、遷移も対応結果も二重に
// 記録しないことを、コマンドの単位で確かめる。

const TEMPLATES = fileURLToPath(new URL("../../../docs/ja/specdojo/templates", import.meta.url));
const REGISTER_REL = "docs/ja/projects/prj-0001/controls/project-register";
const TICKET = `${REGISTER_REL}/pjr-ab12-review-response.md`;
const EVENTS = `${REGISTER_REL}/events/pjr-ab12.yaml`;
const TITLE = "対応結果と遷移をまとめる";
const RESPONSE = "executor が書いた対応結果。";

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

async function createRepository(): Promise<string> {
  const root = mkdtempSync(join(tmpdir(), "specdojo-register-review-response-"));
  mkdirSync(join(root, ".specdojo"), { recursive: true });
  writeFileSync(
    join(root, ".specdojo/specdojo.config.json"),
    `${JSON.stringify({
      version: 1,
      current_project: "prj-0001",
      projects: {
        "prj-0001": {
          base_path: "docs/ja/projects/prj-0001",
          project_register_path: "controls/project-register",
          execution_path: "execution",
          run: { register_date_timezone: "UTC" },
        },
      },
    })}\n`,
    "utf8",
  );
  cpSync(TEMPLATES, join(root, "docs/ja/specdojo/templates"), { recursive: true });
  mkdirSync(join(root, REGISTER_REL), { recursive: true });
  writeFileSync(join(root, ".gitignore"), "**/generated/\n.specdojo/doc-index.json\n", "utf8");
  git(root, "init");

  process.chdir(root);
  await runRegister([
    "add",
    "--project",
    "prj-0001",
    "--type",
    "todo",
    "--title",
    TITLE,
    "--description",
    "記帳をまとめる統合テスト。",
    "--topic",
    "review-response",
    "--id",
    "PJR-AB12",
    "--registered",
    "2026-09-29T00:00:00Z",
  ]);
  git(root, "add", ".");
  git(root, "commit", "-m", "test: initial register");
  return root;
}

function occurrences(text: string, needle: string): number {
  return text.split(needle).length - 1;
}

describe("register review --response-file --skip-if-review (PJR-797D)", () => {
  const originalCwd = process.cwd();
  let root: string | undefined;

  afterEach(() => {
    process.chdir(originalCwd);
    if (root) rmSync(root, { recursive: true, force: true });
    root = undefined;
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  it("対応結果の転記と review への遷移を 1 件の commit にし、再実行で二重に記録しない", async () => {
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    vi.spyOn(process.stderr, "write").mockReturnValue(true);
    root = await createRepository();

    // start の既定の題名は起きたことを書き、本文に状態の変化と追跡キーが入る。
    await runRegister(["start", "--id", "PJR-AB12", "--commit"]);
    expect(git(root, "log", "-1", "--format=%s")).toBe(`docs(register PJR-AB12): 着手: ${TITLE}`);
    const startBody = git(root, "log", "-1", "--format=%b");
    expect(startBody).toContain("Status: open → in-progress");
    expect(startBody).toContain("Register-Event: start");
    expect(startBody).toContain("Refs: prj-0001:PJR-AB12");

    // executor が個票の末尾へ対応結果を書き、runner がそれを取り置いた状態を作る。
    const base = readFileSync(join(root, TICKET), "utf8");
    const responseFile = join(root, ".git", "specdojo-ticket-response.json");
    writeRegisterTicketResponse(responseFile, {
      path: TICKET,
      base,
      edited: `${base}\n${RESPONSE}\n`,
    });
    const review = [
      "review",
      "--id",
      "PJR-AB12",
      "--response-file",
      responseFile,
      "--skip-if-review",
      "--commit",
      "-m",
      `docs(register PJR-AB12): 実行して確認待ち: ${TITLE}`,
      "-m",
      "Status: in-progress → review\nRegister-Event: review\nRefs: prj-0001:PJR-AB12",
    ];
    const before = Number(git(root, "rev-list", "--count", "HEAD"));

    await runRegister(review);

    expect(process.exitCode).toBeUndefined();
    expect(Number(git(root, "rev-list", "--count", "HEAD"))).toBe(before + 1);
    expect(git(root, "show", "--format=", "--name-only", "HEAD").split("\n").sort()).toEqual(
      [EVENTS, TICKET].sort(),
    );
    expect(git(root, "log", "-1", "--format=%s")).toBe(
      `docs(register PJR-AB12): 実行して確認待ち: ${TITLE}`,
    );
    const ticket = readFileSync(join(root, TICKET), "utf8");
    expect(ticket).toContain("item_status: review");
    expect(occurrences(ticket, RESPONSE)).toBe(1);
    expect(occurrences(readFileSync(join(root, EVENTS), "utf8"), "action: review")).toBe(1);

    // commit の後で run が止まり、再開が同じ記帳をもう一度流す。
    const head = git(root, "rev-parse", "HEAD");
    await runRegister(review);

    expect(process.exitCode).toBeUndefined();
    expect(git(root, "rev-parse", "HEAD")).toBe(head);
    expect(git(root, "status", "--porcelain", "--", REGISTER_REL)).toBe("");
    expect(occurrences(readFileSync(join(root, TICKET), "utf8"), RESPONSE)).toBe(1);
    expect(occurrences(readFileSync(join(root, EVENTS), "utf8"), "action: review")).toBe(1);
  });
});
