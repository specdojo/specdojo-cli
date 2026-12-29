import { spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import { execLifecyclePoolPath } from "../../../src/exec/run/lock.js";
import { CrossProcessMutex } from "../../../src/exec/slot-lock.js";
import { gitEnvironment } from "../../../src/exec/worktree.js";
import { registerRegisterCommands } from "../../../src/register/register.js";

const REGISTER_REL = "docs/ja/projects/prj-0001/controls/project-register";
const EXECUTION_REL = "docs/ja/projects/prj-0001/execution";
const tsxLoader = createRequire(import.meta.url).resolve("tsx");
const registerModule = new URL("../../../src/register/register.ts", import.meta.url).href;
const commanderModule = import.meta.resolve("commander");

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
  const sourceRoot = process.cwd();
  const root = mkdtempSync(join(tmpdir(), "specdojo-register-lifecycle-"));
  mkdirSync(join(root, ".specdojo"), { recursive: true });
  writeFileSync(
    join(root, ".specdojo/specdojo.config.json"),
    `${JSON.stringify(
      {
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
      },
      null,
      2,
    )}\n`,
    "utf8",
  );
  cpSync(join(sourceRoot, "docs/ja/specdojo/templates"), join(root, "docs/ja/specdojo/templates"), {
    recursive: true,
  });
  mkdirSync(join(root, REGISTER_REL), { recursive: true });
  writeFileSync(join(root, ".gitignore"), "**/generated/\n.specdojo/doc-index.json\n", "utf8");
  writeFileSync(join(root, "notes.md"), "clean\n", "utf8");
  git(root, "init");

  process.chdir(root);
  await runRegister([
    "add",
    "--project",
    "prj-0001",
    "--type",
    "todo",
    "--title",
    "ライフサイクル枠を確認する",
    "--description",
    "記帳 commit の統合テスト。",
    "--topic",
    "lifecycle-commit",
    "--id",
    "PJR-AB12",
    "--registered",
    "2026-09-29T00:00:00Z",
  ]);
  git(root, "add", ".");
  git(root, "commit", "-m", "test: initial register");
  return root;
}

describe("register --commit", () => {
  const originalCwd = process.cwd();
  let root: string | undefined;

  afterEach(() => {
    process.chdir(originalCwd);
    if (root) rmSync(root, { recursive: true, force: true });
    root = undefined;
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  it.each([false, true])(
    "記帳中に別タスクの block event が増えても stage・commit しない（hook 拒否: %s）",
    async (rejectCommit) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      vi.spyOn(process.stderr, "write").mockReturnValue(true);
      root = await createRepository();
      const event = `${EXECUTION_REL}/exec/events/concurrent-block.json`;
      mkdirSync(join(root, EXECUTION_REL, "exec/events"), { recursive: true });
      vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
        if (String(chunk).startsWith("Updated:")) {
          writeFileSync(join(root!, event), '{"type":"block"}\n');
        }
        return true;
      });
      // The hook observes the actual commit index, including Git's --only temporary index.
      const hookPath = join(root, ".git/hooks/pre-commit");
      const observed = join(root, ".git/observed-index");
      writeFileSync(
        hookPath,
        `#!/bin/sh\ngit diff --cached --name-only > '${observed}'\nexit ${rejectCommit ? 1 : 0}\n`,
      );
      chmodSync(hookPath, 0o755);

      await runRegister(["update", "--id", "PJR-AB12", "--owner", "DEV", "--commit"]);

      expect(process.exitCode).toBe(rejectCommit ? 1 : undefined);
      expect(readFileSync(observed, "utf8")).not.toContain(event);
      expect(git(root, "status", "--porcelain", "--", event)).toBe(`?? ${event}`);
      expect(git(root, "diff", "--cached", "--name-only")).toBe("");
      if (!rejectCommit)
        expect(git(root, "show", "--name-only", "--format=", "HEAD")).not.toContain(event);
    },
  );

  it.each(["SIGINT", "SIGTERM", "SIGHUP"])(
    "%s で中断しても自分の新規ファイルを消し、既存の index と利用者の変更を残す",
    async (signal) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      root = await createRepository();
      writeFileSync(join(root, "notes.md"), "staged by user\n");
      git(root, "add", "notes.md");
      writeFileSync(join(root, "notes.md"), "unstaged by user\n");
      const stagedBefore = git(root, "diff", "--cached", "--binary");
      const headBefore = git(root, "rev-parse", "HEAD");
      const hook = join(root, ".git/hooks/pre-commit");
      writeFileSync(hook, `#!/bin/sh\nkill -${signal.slice(3)} "$REGISTER_TEST_PID"\nexit 1\n`);
      chmodSync(hook, 0o755);
      const result = spawnSync(
        process.execPath,
        [
          "--import",
          tsxLoader,
          "--input-type=module",
          "--eval",
          `import { Command } from ${JSON.stringify(commanderModule)};
import { registerRegisterCommands } from ${JSON.stringify(registerModule)};
process.env.REGISTER_TEST_PID = String(process.pid);
const program = new Command();
registerRegisterCommands(program);
await program.parseAsync(["register", "add", "--type", "todo", "--title", "Interrupted", "--description", "Test interruption", "--topic", "interrupt", "--id", "PJR-CD34", "--commit"], { from: "user" });`,
        ],
        { cwd: root, env: gitEnvironment(), encoding: "utf8", timeout: 20_000 },
      );

      expect(result.error).toBeUndefined();
      expect(result.status).toBe(1);
      expect(git(root, "rev-parse", "HEAD")).toBe(headBefore);
      expect(git(root, "diff", "--cached", "--binary")).toBe(stagedBefore);
      expect(readFileSync(join(root, "notes.md"), "utf8")).toBe("unstaged by user\n");
      for (const path of [
        `${REGISTER_REL}/pjr-cd34-interrupt.md`,
        `${REGISTER_REL}/events/pjr-cd34.yaml`,
      ]) {
        expect(existsSync(join(root, path))).toBe(false);
      }
    },
  );

  it.each(["topic", "renumber"])(
    "%s の移動元・移動先・参照文書も対象パスとして commit する",
    async (operation) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      root = await createRepository();
      const reference = "docs/ja/reference.md";
      writeFileSync(join(root, reference), "[[prj-0001:pjr-ab12-lifecycle-commit|参照]]\n");
      git(root, "add", reference);
      git(root, "commit", "-m", "test: add reference");

      await runRegister(
        operation === "topic"
          ? ["update", "--id", "PJR-AB12", "--topic", "renamed", "--commit"]
          : ["renumber", "--id", "PJR-AB12", "--to", "PJR-CD34", "--commit"],
      );

      expect(process.exitCode).toBeUndefined();
      const nextId = operation === "topic" ? "ab12-renamed" : "cd34-lifecycle-commit";
      expect(git(root, "show", `HEAD:${reference}`)).toContain(`prj-0001:pjr-${nextId}`);
      expect(git(root, "ls-files", `${REGISTER_REL}/pjr-ab12-lifecycle-commit.md`)).toBe("");
      expect(git(root, "ls-files", `${REGISTER_REL}/pjr-${nextId}.md`)).not.toBe("");
      expect(git(root, "status", "--porcelain")).toBe("");
    },
  );

  it.each([
    [["--section", "概要", "--append", "追記"], "概要を更新"],
    [["--priority", "low", "--due", "2026-12-31"], "優先度・期限を更新"],
    [["--topic", "renamed"], "トピックを更新"],
  ])("update %j の題名に変えた章と欄の名前を書く", async (args, changes) => {
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    root = await createRepository();

    await runRegister(["update", "--id", "PJR-AB12", ...args, "--commit"]);

    expect(process.exitCode).toBeUndefined();
    expect(git(root, "log", "-1", "--format=%s")).toBe(
      `docs(register PJR-AB12): ${changes}: ライフサイクル枠を確認する`,
    );
  });

  it.each(["unstaged", "staged", "partially-staged"])(
    "コマンドが変更した個票と event だけを commit し、開始前の %s 変更を残す",
    async (state) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      root = await createRepository();
      writeFileSync(join(root, "notes.md"), "user change\n", "utf8");
      if (state !== "unstaged") git(root, "add", "notes.md");
      if (state === "partially-staged") {
        writeFileSync(join(root, "notes.md"), "later user change\n", "utf8");
      }
      // 失敗した checkpoint の event が root の index に残った事象を再現する。
      const event = `${EXECUTION_REL}/exec/events/leftover.json`;
      mkdirSync(join(root, EXECUTION_REL, "exec/events"), { recursive: true });
      writeFileSync(join(root, event), '{"type":"claim"}\n', "utf8");
      git(root, "add", event);
      const stagedBefore = git(root, "diff", "--cached", "--binary");
      const statusBefore = git(root, "status", "--porcelain");

      await runRegister([
        "update",
        "--project",
        "prj-0001",
        "--id",
        "PJR-AB12",
        "--owner",
        "DEV",
        "--commit",
      ]);

      expect(git(root, "log", "-1", "--format=%s")).toBe(
        "docs(register PJR-AB12): 担当を更新: ライフサイクル枠を確認する",
      );
      expect(git(root, "show", "--name-only", "--format=", "HEAD").split("\n").sort()).toEqual([
        `${REGISTER_REL}/events/pjr-ab12.yaml`,
        `${REGISTER_REL}/pjr-ab12-lifecycle-commit.md`,
      ]);
      expect(git(root, "status", "--porcelain")).toBe(statusBefore);
      expect(git(root, "diff", "--cached", "--binary")).toBe(stagedBefore);
    },
  );

  it.each(["pre-commit", "commit-msg"])(
    "%s が失敗したらコマンドの変更だけを戻し、利用者の先の編集と index を残す",
    async (hook) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
      root = await createRepository();
      writeFileSync(join(root, "notes.md"), "staged by user\n", "utf8");
      git(root, "add", "notes.md");
      writeFileSync(join(root, "notes.md"), "unstaged by user\n", "utf8");
      const stagedBefore = git(root, "diff", "--cached", "--binary");
      const headBefore = git(root, "rev-parse", "HEAD");
      const hookPath = join(root, ".git/hooks", hook);
      writeFileSync(hookPath, "#!/bin/sh\necho 'intentional hook failure' >&2\nexit 1\n", "utf8");
      chmodSync(hookPath, 0o755);

      await runRegister(["update", "--id", "PJR-AB12", "--owner", "DEV", "--commit"]);

      expect(process.exitCode).toBe(1);
      expect(stderr.mock.calls.flat().join("")).toContain("intentional hook failure");
      expect(stderr.mock.calls.flat().join("")).toContain(
        "The register changes were rolled back; nothing was committed.",
      );
      expect(git(root, "rev-parse", "HEAD")).toBe(headBefore);
      expect(git(root, "diff", "--cached", "--binary")).toBe(stagedBefore);
      expect(readFileSync(join(root, "notes.md"), "utf8")).toBe("unstaged by user\n");
      expect(
        readFileSync(join(root, REGISTER_REL, "pjr-ab12-lifecycle-commit.md"), "utf8"),
      ).not.toContain("owner: DEV");
      expect(git(root, "status", "--porcelain", "--", REGISTER_REL)).toBe("");
      // 原因を直せば、同じコマンドがそのまま通る。
      rmSync(hookPath);
      process.exitCode = undefined;
      await runRegister(["update", "--id", "PJR-AB12", "--owner", "DEV", "--commit"]);
      expect(process.exitCode).toBeUndefined();
      expect(git(root, "show", `HEAD:${REGISTER_REL}/pjr-ab12-lifecycle-commit.md`)).toContain(
        "owner: DEV",
      );
      expect(git(root, "diff", "--cached", "--binary")).toBe(stagedBefore);
    },
  );

  it("commit-msg が stdout に理由を出しても失敗原因をエラーへ含める（PJR-QTZ7）", async () => {
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    root = await createRepository();
    writeFileSync(join(root, "notes.md"), "staged by user\n", "utf8");
    git(root, "add", "notes.md");
    writeFileSync(join(root, "notes.md"), "unstaged by user\n", "utf8");
    const stagedBefore = git(root, "diff", "--cached", "--binary");
    const headBefore = git(root, "rev-parse", "HEAD");
    // commitlint の body-max-line-length 等と同じく、失敗理由を stdout（stderr には出さず）へ出す hook。
    const hookPath = join(root, ".git/hooks/commit-msg");
    writeFileSync(hookPath, "#!/bin/sh\necho 'body-max-line-length: found 0'\nexit 1\n", "utf8");
    chmodSync(hookPath, 0o755);

    await runRegister(["update", "--id", "PJR-AB12", "--owner", "DEV", "--commit"]);

    expect(process.exitCode).toBe(1);
    // stdout 由来の失敗理由がエラー（stderr 出力）に含まれること。
    expect(stderr.mock.calls.flat().join("")).toContain("body-max-line-length");
    expect(stderr.mock.calls.flat().join("")).toContain(
      "The register changes were rolled back; nothing was committed.",
    );
    // 元の stage と作業ツリーは壊れないこと。
    expect(git(root, "rev-parse", "HEAD")).toBe(headBefore);
    expect(git(root, "diff", "--cached", "--binary")).toBe(stagedBefore);
    expect(readFileSync(join(root, "notes.md"), "utf8")).toBe("unstaged by user\n");
  });

  it.each([false, true])(
    "hook 整形後の amend で無関係な stage を保持する（amend 拒否: %s）",
    async (rejectAmend) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      vi.spyOn(process.stderr, "write").mockReturnValue(true);
      root = await createRepository();
      writeFileSync(join(root, "notes.md"), "staged by user\n", "utf8");
      git(root, "add", "notes.md");
      const stagedBefore = git(root, "diff", "--cached", "--binary");
      // 初回 commit 後に整形差分を作り、収束の amend を実際に通す。
      const postCommit = join(root, ".git/hooks/post-commit");
      writeFileSync(
        postCommit,
        [
          "#!/bin/sh",
          'marker="$(git rev-parse --git-path formatted-once)"',
          'if [ ! -f "$marker" ]; then',
          '  touch "$marker"',
          `  printf '\\nHook formatted.\\n' >> '${REGISTER_REL}/pjr-ab12-lifecycle-commit.md'`,
          "fi",
          "",
        ].join("\n"),
        "utf8",
      );
      chmodSync(postCommit, 0o755);
      if (rejectAmend) {
        const preCommit = join(root, ".git/hooks/pre-commit");
        writeFileSync(
          preCommit,
          '#!/bin/sh\nif [ -f "$(git rev-parse --git-path formatted-once)" ]; then\n  echo "amend rejected" >&2\n  exit 1\nfi\n',
          "utf8",
        );
        chmodSync(preCommit, 0o755);
      }

      await runRegister(["update", "--id", "PJR-AB12", "--owner", "DEV", "--commit"]);

      expect(process.exitCode).toBe(rejectAmend ? 1 : undefined);
      if (rejectAmend) {
        // 途中の commit も取り消し、記帳の前の状態へ戻す（PJR-HPF7）。
        expect(git(root, "rev-list", "--count", "HEAD")).toBe("1");
        expect(git(root, "status", "--porcelain", "--", REGISTER_REL)).toBe("");
        expect(git(root, "diff", "--cached", "--binary")).toBe(stagedBefore);
        return;
      }
      expect(git(root, "rev-list", "--count", "HEAD")).toBe("2");
      expect(git(root, "show", "--name-only", "--format=", "HEAD").split("\n").sort()).toEqual([
        `${REGISTER_REL}/events/pjr-ab12.yaml`,
        `${REGISTER_REL}/pjr-ab12-lifecycle-commit.md`,
      ]);
      expect(git(root, "diff", "--cached", "--binary")).toBe(stagedBefore);
      expect(git(root, "show", `HEAD:${REGISTER_REL}/pjr-ab12-lifecycle-commit.md`)).toContain(
        "Hook formatted.",
      );
      expect(
        readFileSync(join(root, REGISTER_REL, "pjr-ab12-lifecycle-commit.md"), "utf8"),
      ).toContain("Hook formatted.");
    },
  );

  it("対象の個票に利用者の編集があるときは、ファイルと直し方を示して書かずに止まる", async () => {
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    root = await createRepository();
    const ticket = `${REGISTER_REL}/pjr-ab12-lifecycle-commit.md`;
    const edited = `${readFileSync(join(root, ticket), "utf8")}\n利用者の編集\n`;
    writeFileSync(join(root, ticket), edited, "utf8");

    await runRegister(["update", "--id", "PJR-AB12", "--owner", "DEV", "--commit"]);

    expect(process.exitCode).toBe(1);
    expect(stderr.mock.calls.flat().join("")).toContain(ticket);
    expect(stderr.mock.calls.flat().join("")).toContain("Commit or discard these changes");
    expect(readFileSync(join(root, ticket), "utf8")).toBe(edited);
  });

  it("-m を 2 つ付けると件名と複数行の本文を段落にして、個票と event だけを commit する", async () => {
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    vi.spyOn(process.stderr, "write").mockReturnValue(true);
    root = await createRepository();
    // commitlint と同じく、件名が type で始まらない message を拒否する。
    const commitMsg = join(root, ".git/hooks/commit-msg");
    writeFileSync(
      commitMsg,
      "#!/bin/sh\nhead -n 1 \"$1\" | grep -q '^docs(register ' || { echo 'subject rejected' >&2; exit 1; }\n",
      "utf8",
    );
    chmodSync(commitMsg, 0o755);
    const body =
      "本文の 1 行目。\n本文の 2 行目。\n\nCo-Authored-By: Example <noreply@example.com>";

    await runRegister([
      "update",
      "--id",
      "PJR-AB12",
      "--owner",
      "DEV",
      "--commit",
      "-m",
      "docs(register PJR-AB12): owner を DEV にする",
      "-m",
      body,
    ]);

    expect(process.exitCode).toBeUndefined();
    expect(git(root, "rev-list", "--count", "HEAD")).toBe("2");
    expect(git(root, "log", "-1", "--format=%B")).toBe(
      `docs(register PJR-AB12): owner を DEV にする\n\n${body}`,
    );
    expect(git(root, "show", "--name-only", "--format=", "HEAD").split("\n").sort()).toEqual([
      `${REGISTER_REL}/events/pjr-ab12.yaml`,
      `${REGISTER_REL}/pjr-ab12-lifecycle-commit.md`,
    ]);
    expect(git(root, "status", "--porcelain")).toBe("");
  });

  it("pre-commit が整形して stage したファイルを、commit の後の index に残さない", async () => {
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    root = await createRepository();
    const event = `${REGISTER_REL}/events/pjr-ab12.yaml`;
    // lefthook の stage_fixed と同じく、整形したファイルを hook の中で git add する。
    const preCommit = join(root, ".git/hooks/pre-commit");
    writeFileSync(
      preCommit,
      [
        "#!/bin/sh",
        `if ! grep -q '^# formatted' '${event}'; then`,
        `  printf '# formatted\\n' >> '${event}'`,
        `  git add '${event}'`,
        "fi",
        "",
      ].join("\n"),
      "utf8",
    );
    chmodSync(preCommit, 0o755);

    await runRegister(["update", "--id", "PJR-AB12", "--owner", "DEV", "--commit"]);

    expect(process.exitCode).toBeUndefined();
    expect(git(root, "show", `HEAD:${event}`)).toContain("# formatted");
    expect(git(root, "diff", "--cached", "--name-only")).toBe("");
    expect(git(root, "status", "--porcelain")).toBe("");
  });

  it("exec と同じ register lifecycle 枠が空くまで待ってから記帳・build・commit する", async () => {
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    root = await createRepository();

    let releaseHolder!: () => void;
    let holderAcquired!: () => void;
    const acquired = new Promise<void>((resolve) => {
      holderAcquired = resolve;
    });
    const holder = new CrossProcessMutex(execLifecyclePoolPath(join(root, EXECUTION_REL)), {
      actor: "exec-run",
      label: "PJR-OTHER",
    });
    const holding = holder.runExclusive(async () => {
      holderAcquired();
      await new Promise<void>((resolve) => {
        releaseHolder = resolve;
      });
    });
    await acquired;

    let finished = false;
    const recording = runRegister([
      "start",
      "--project",
      "prj-0001",
      "--id",
      "PJR-AB12",
      "--commit",
      "-m",
      "docs(register PJR-AB12): start under lifecycle lock",
    ]).then(() => {
      finished = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(finished).toBe(false);
    expect(git(root, "rev-list", "--count", "HEAD")).toBe("1");

    releaseHolder();
    await holding;
    await recording;

    expect(finished).toBe(true);
    expect(git(root, "rev-list", "--count", "HEAD")).toBe("2");
    expect(git(root, "log", "-1", "--format=%s")).toBe(
      "docs(register PJR-AB12): start under lifecycle lock",
    );
    expect(
      readFileSync(join(root, REGISTER_REL, "pjr-ab12-lifecycle-commit.md"), "utf8"),
    ).toContain("item_status: in-progress");
  });
});
