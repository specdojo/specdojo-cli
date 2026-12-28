import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { readSpecdojoFields } from "../../../src/register/item.js";
import {
  enableProductRepositories,
  ENV_KEYS,
  execWorktreePath,
  FAKE_PIPELINE_AGENT_SCRIPT,
  git,
  REAL_REPO_ROOT,
  REGISTER_REL,
  runExec,
  runRegister,
  useRegisterPipelineE2eHooks,
  withRepo,
  type ProductFixture,
} from "./register-pipeline-e2e-fixture.js";

// PJR-65DF: 調べるだけと宣言した項目（個票の `read_only: true`）の run の E2E 検証。

useRegisterPipelineE2eHooks();

const TICKET_REL = `${REGISTER_REL}/pjr-ab12-pipeline-test.md`;
const RESPONSE = "調べた結果、原因は設定の読み落としだった。";

type Behaviour = {
  /** executor が個票の対応結果を書く。 */
  response?: boolean;
  /** executor が書く、プロジェクトのファイル。 */
  project?: string[];
  /** executor が app1 に書くファイル。 */
  product?: string[];
  /** executor が再開のときに報告する対象。個票と changed は変えた、ほかは変えなかったと報告する。 */
  coverage?: string[];
  changed?: string[];
  /** reporter が書く、プロジェクトのファイル。 */
  reporter?: string[];
};

type Context = {
  root: string;
  products: ProductFixture;
  output: string[];
  behave: (behaviour: Behaviour) => void;
  prompt: () => string;
  run: (...options: string[]) => Promise<void>;
  ticket: () => string;
};

/** 個票が `app1:src/index.ts` を挙げる項目を作り、fake agent の動きを差し替えて流せるようにする。 */
async function withItem(
  options: { readOnly: boolean; worktree?: boolean },
  fn: (context: Context) => Promise<void>,
): Promise<void> {
  await withRepo(async ({ root, worktreeBase }) => {
    const output: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    const products = enableProductRepositories(root);
    const records = `${root}-records`;
    mkdirSync(records);
    const agent = `
const behaviour = JSON.parse(readFileSync(${JSON.stringify(join(records, "behaviour.json"))}, "utf8"));
const put = (path) => {
  mkdirSync(path.slice(0, path.lastIndexOf("/")), { recursive: true });
  writeFileSync(path, "changed by the agent\\n", "utf8");
};
if (role === "reporter") for (const path of behaviour.reporter ?? []) put(path);
if (role === "executor") {
  writeFileSync(${JSON.stringify(join(records, "prompt.md"))}, prompt, "utf8");
  if (behaviour.response) {
    const ticket = ${JSON.stringify(TICKET_REL)};
    writeFileSync(ticket, readFileSync(ticket, "utf8").replace(
      "対応結果\\n\\n-\\n", "対応結果\\n\\n" + ${JSON.stringify(RESPONSE)} + "\\n"), "utf8");
  }
  for (const path of behaviour.project ?? []) put(path);
  for (const path of behaviour.product ?? []) put(process.env.SPECDOJO_REPO_APP1 + "/" + path);
  process.stdout.write("<specdojo_executor_evidence>" + JSON.stringify({
    completion_status: "complete",
    final_message: "調べて個票に書いた。",
    target_coverage: (behaviour.coverage ?? []).map((target) => (
      target === ${JSON.stringify(TICKET_REL)} || (behaviour.changed ?? []).includes(target)
        ? { target, status: "changed", path: target, reason: "" }
        : { target, status: "unchanged", path: target, reason: "調べるだけの項目のため元に戻した。" })),
    validations: [],
  }) + "</specdojo_executor_evidence>\\n");
  process.exit(0);
}
`;
    writeFileSync(
      join(root, "fake-agent.mjs"),
      FAKE_PIPELINE_AGENT_SCRIPT.replace(
        "// PJR-QQRH: exec-no-product は",
        () => `${agent}\n// PJR-QQRH: exec-no-product は`,
      ),
      "utf8",
    );
    const ticketPath = join(root, TICKET_REL);
    writeFileSync(
      ticketPath,
      readFileSync(ticketPath, "utf8")
        .replace("  owner: ARC\n", `  owner: ARC\n${options.readOnly ? "  read_only: true\n" : ""}`)
        .replace(
          "## 2. 完了条件",
          "## 2. 入力\n\n- `app1:src/index.ts` の作りを調べる\n\n## 3. 完了条件",
        ),
      "utf8",
    );
    git(root, "commit", "--quiet", "-a", "-m", "prepare the item");
    try {
      await fn({
        root,
        products,
        output,
        behave: (behaviour) =>
          writeFileSync(join(records, "behaviour.json"), JSON.stringify(behaviour), "utf8"),
        prompt: () => readFileSync(join(records, "prompt.md"), "utf8"),
        run: (...extra) =>
          runExec([
            "run",
            "--project",
            "test",
            "--register",
            "PJR-AB12",
            "--executor-by",
            "exec-1",
            "--reporter-by",
            "report-1",
            ...(options.worktree === false ? [] : ["--worktree", "--worktree-base", worktreeBase]),
            ...extra,
          ]),
        ticket: () => readFileSync(ticketPath, "utf8"),
      });
    } finally {
      for (const path of [products.app1, products.app2, records])
        rmSync(path, { recursive: true, force: true });
    }
  });
}

/** 並んで動くはずの agent が、もう 1 件の開始を待つ上限。混んだ機械の遅れより十分に長くする。 */
const MEET_LIMIT_MS = 90_000;

/**
 * 同じ場所を読む項目を 2 件、実際の CLI のプロセスで起票し、`--parallel 2` で流す。agent は start と
 * end を記録する。`meet` の agent は、もう 1 件の start を見てから end へ進む。上限まで待っても
 * 来なければ alone を記録して先へ進む。ほかの agent は、重なれば記録に出るように 3 秒待つ。
 */
async function runPair(
  { addOptions, meet }: { addOptions: readonly string[]; meet: boolean },
  fn: (result: { log: string[]; output: string; ticket: (id: string) => string }) => void,
): Promise<void> {
  await withRepo(({ root, worktreeBase }) => {
    const { app1, app2 } = enableProductRepositories(root);
    const records = `${root}-records`;
    mkdirSync(records);
    const logPath = join(records, "log.txt");
    const env: NodeJS.ProcessEnv = { ...process.env };
    for (const key of ENV_KEYS) delete env[key];
    const cli = (...args: string[]): string => {
      const result = spawnSync(
        join(REAL_REPO_ROOT, "node_modules", ".bin", "tsx"),
        [join(REAL_REPO_ROOT, "src", "specdojo.ts"), ...args],
        { cwd: root, encoding: "utf8", env },
      );
      return `${result.stdout}${result.stderr}`;
    };
    const ids = ["PJR-CC22", "PJR-DD33"];
    // 論点はプロダクトの作業ブランチの名前にもなるため、項目ごとに変える。
    const topic = (id: string): string => `read-for-${id.slice("PJR-".length).toLowerCase()}`;
    const ticketPath = (id: string): string =>
      join(REGISTER_REL, `${id.toLowerCase()}-${topic(id)}.md`);
    const agent = `
if (role === "executor") {
  const { appendFileSync } = await import("node:fs");
  const id = /PJR-(?:CC22|DD33)/u.exec(process.cwd())[0];
  const log = (event) => appendFileSync(${JSON.stringify(logPath)}, id + " " + event + "\\n");
  log("start");
  const pause = (ms) => new Promise((done) => setTimeout(done, ms));
  if (${meet}) {
    const other = ${JSON.stringify(ids)}.find((candidate) => candidate !== id);
    const met = () => readFileSync(${JSON.stringify(logPath)}, "utf8").includes(other + " start\\n");
    const deadline = Date.now() + ${MEET_LIMIT_MS};
    while (!met() && Date.now() < deadline) await pause(50);
    if (!met()) log("alone");
  } else await pause(3000);
  const ticket = ${JSON.stringify(Object.fromEntries(ids.map((id) => [id, ticketPath(id)])))}[id];
  writeFileSync(ticket, readFileSync(ticket, "utf8").replace(
    /(対応結果\\n\\n)_TODO_[^\\n]*/u, "$1" + ${JSON.stringify(RESPONSE)}), "utf8");
  log("end");
  process.stdout.write("<specdojo_executor_evidence>" + JSON.stringify({
    completion_status: "complete", final_message: "調べて個票に書いた。", validations: [],
  }) + "</specdojo_executor_evidence>\\n");
  process.exit(0);
}
`;
    try {
      writeFileSync(
        join(root, "fake-agent.mjs"),
        FAKE_PIPELINE_AGENT_SCRIPT.replace(
          "// PJR-QQRH: exec-no-product は",
          () => `${agent}\n// PJR-QQRH: exec-no-product は`,
        ),
        "utf8",
      );
      // fixture の個票は id がファイル名と合わず、起票のときの登録簿の検査を通らない。
      rmSync(join(root, TICKET_REL));
      let output = "";
      for (const id of ids) {
        output += cli(
          ...["register", "add", "--type", "todo", "--id", id, "--title", "同じ場所を読む"],
          ...["--topic", topic(id), "--input", "`app1:src/index.ts` を読む"],
          ...addOptions,
        );
        expect(existsSync(join(root, ticketPath(id))), output).toBe(true);
      }
      git(root, "add", "-A");
      git(root, "commit", "--quiet", "-m", "file the items");
      output += cli(
        ...["exec", "run", "--project", "test", "--register", ...ids, "--parallel", "2"],
        ...["--executor-by", "exec-1", "--reporter-by", "report-1"],
        ...["--worktree", "--worktree-base", worktreeBase],
      );
      fn({
        log: existsSync(logPath) ? readFileSync(logPath, "utf8").trim().split("\n") : [],
        output,
        ticket: (id) => readFileSync(join(root, ticketPath(id)), "utf8"),
      });
    } finally {
      for (const path of [app1, app2, records]) rmSync(path, { recursive: true, force: true });
    }
  });
}

describe("two items that read the same place (E2E with the CLI process)", () => {
  it("run side by side when they are read-only", { timeout: 240_000 }, async () => {
    await runPair({ addOptions: ["--read-only"], meet: true }, ({ log, output, ticket }) => {
      expect(
        log.filter((line) => line.endsWith(" alone")),
        `the other item did not start within ${MEET_LIMIT_MS / 1000}s, so the two did not run ` +
          `side by side\nlog: ${log.join(", ")}\n${output}`,
      ).toEqual([]);
      expect(
        log.map((line) => line.split(" ")[1]),
        output,
      ).toEqual(["start", "start", "end", "end"]);
      expect(output).not.toContain("[scope] waiting");
      for (const id of ["PJR-CC22", "PJR-DD33"]) {
        expect(ticket(id)).toContain("read_only: true");
        expect(ticket(id)).toContain("item_status: review");
        expect(ticket(id)).toContain(RESPONSE);
      }
    });
  });

  it("wait for each other when they are not declared", { timeout: 240_000 }, async () => {
    await runPair({ addOptions: [], meet: false }, ({ log, output, ticket }) => {
      expect(
        log.slice(0, 2).map((line) => line.split(" ")[1]),
        output,
      ).toEqual(["start", "end"]);
      expect(output).toContain("[scope] waiting");
      expect(output).toContain("app1:src/index.ts");
      expect(readSpecdojoFields(ticket(log[0]!.split(" ")[0]!)).block_reason).toMatch(
        /^no product changes in app1/u,
      );
    });
  });
});

describe("exec run --register of a read-only item (E2E)", () => {
  it(
    "reaches review without product changes and tells the agent not to change anything",
    { timeout: 120_000 },
    async () => {
      await withItem({ readOnly: true }, async (context) => {
        const app1Before = git(context.products.app1, "rev-parse", "HEAD");
        context.behave({ response: true });
        await context.run();

        expect(process.exitCode ?? 0).toBe(0);
        expect(context.ticket()).toContain("item_status: review");
        expect(context.ticket()).toContain(RESPONSE);
        expect(git(context.products.app1, "rev-parse", "HEAD")).toBe(app1Before);
        expect(execWorktreePath(context.root)).toBeNull();
        // plan の本文（日本語の案内）と、agent への案内の節の両方に出る。
        expect(context.prompt()).toContain("この項目は調べるだけと宣言されている");
        expect(context.prompt()).toContain("# Read-only item");
        expect(context.prompt()).not.toContain("# Product commit bodies");
        // 段の指示も、作業用のファイルを `tmp/` ではなくリポジトリの外へ置かせる。
        expect(context.prompt()).not.toContain("Files under `tmp/` are excluded from commits");
        expect(context.prompt()).toContain("not in `tmp/` either");
      });
    },
  );

  it("waits when the ticket results are not written", { timeout: 120_000 }, async () => {
    await withItem({ readOnly: true }, async (context) => {
      context.behave({});
      await context.run();
      expect(process.exitCode).toBe(1);
      expect(context.ticket()).toContain("item_status: waiting");
      expect(readSpecdojoFields(context.ticket()).block_reason).toMatch(
        /^read-only item did not write the results in its ticket/u,
      );
    });
  });

  it(
    "stops before integration, lists the changed files, and resumes after they are restored",
    { timeout: 240_000 },
    async () => {
      await withItem({ readOnly: true }, async (context) => {
        const app1Before = git(context.products.app1, "rev-parse", "HEAD");
        context.behave({
          response: true,
          project: ["docs/extra.md", "fake-agent.mjs.bak/note.md"],
          product: ["src/index.ts", "src/new.ts"],
        });
        await context.run();

        expect(process.exitCode).toBe(1);
        expect(context.ticket()).toContain("item_status: waiting");
        const reason = String(readSpecdojoFields(context.ticket()).block_reason);
        expect(reason).toMatch(
          /^read-only item changed files outside its ticket and run records: /u,
        );
        for (const path of [
          "docs/extra.md",
          "fake-agent.mjs.bak/note.md",
          "app1:src/index.ts",
          "app1:src/new.ts",
        ])
          expect(reason).toContain(path);
        expect(reason).not.toContain("pjr-ab12-pipeline-test.md");
        expect(reason).not.toContain("/runs/");
        expect(existsSync(join(context.root, "docs/extra.md"))).toBe(false);
        expect(git(context.products.app1, "rev-parse", "HEAD")).toBe(app1Before);

        const worktree = execWorktreePath(context.root)!;
        const product = join(worktree, "..", "app1");
        rmSync(join(worktree, "docs/extra.md"));
        rmSync(join(worktree, "fake-agent.mjs.bak"), { recursive: true });
        rmSync(join(product, "src/new.ts"));
        git(product, "checkout", "--", "src/index.ts");
        context.behave({ response: true, coverage: [TICKET_REL, "app1:src/index.ts"] });
        context.output.length = 0;
        await context.run("--resume", "--resume-from", "executor");
        expect(context.output.join("")).toMatch(/PJR-AB12 +success/u);
        expect(process.exitCode ?? 0).toBe(0);
        expect(context.ticket()).toContain("item_status: review");
        expect(git(context.products.app1, "rev-parse", "HEAD")).toBe(app1Before);
      });
    },
  );

  it(
    "integrates the changes when the declaration is removed before the run resumes",
    { timeout: 240_000 },
    async () => {
      await withItem({ readOnly: true }, async (context) => {
        context.behave({ response: true, product: ["src/index.ts"] });
        await context.run();
        expect(context.ticket()).toContain("item_status: waiting");

        await runRegister([
          ...["update", "--project", "test", "--id", "PJR-AB12", "--no-read-only"],
          ...["--reason", "needs a fix"],
        ]);
        expect(context.ticket()).not.toContain("read_only");
        git(context.root, "commit", "--quiet", "-a", "-m", "remove the declaration");
        context.behave({
          response: true,
          coverage: [TICKET_REL, "app1:src/index.ts"],
          changed: ["app1:src/index.ts"],
        });
        context.output.length = 0;
        await context.run("--resume", "--resume-from", "executor");
        expect(process.exitCode ?? 0, context.output.join("")).toBe(0);
        expect(context.ticket()).toContain("item_status: review");
        expect(context.ticket()).not.toContain("read_only");
        expect(context.prompt()).toContain("# Read-only declaration removed");
        expect(context.prompt()).not.toContain("# Read-only item");
        expect(git(context.products.app1, "show", "HEAD:src/index.ts")).toBe(
          "changed by the agent",
        );
      });
    },
  );

  it(
    "stops before integration when the reporter changes a file",
    { timeout: 120_000 },
    async () => {
      await withItem({ readOnly: true }, async (context) => {
        context.behave({ response: true, reporter: ["docs/by-reporter.md"] });
        await context.run();
        expect(process.exitCode).toBe(1);
        expect(context.ticket()).toContain("item_status: waiting");
        expect(readSpecdojoFields(context.ticket()).block_reason).toContain("docs/by-reporter.md");
        expect(existsSync(join(context.root, "docs/by-reporter.md"))).toBe(false);
      });
    },
  );

  it("keeps requiring product changes for an undeclared item", { timeout: 120_000 }, async () => {
    await withItem({ readOnly: false }, async (context) => {
      context.behave({ response: true });
      await context.run();
      expect(process.exitCode).toBe(1);
      expect(readSpecdojoFields(context.ticket()).block_reason).toMatch(
        /^no product changes in app1/u,
      );
      expect(context.prompt()).not.toContain("# Read-only item");
      expect(context.prompt()).not.toContain("調べるだけと宣言");
      expect(context.prompt()).toContain("# Product commit bodies");
      expect(context.prompt()).toContain("Files under `tmp/` are excluded from commits");
    });
  });

  it("blames only the agent for changes of an in-place run", { timeout: 240_000 }, async () => {
    await withItem({ readOnly: true, worktree: false }, async (context) => {
      writeFileSync(join(context.root, "docs/mine.md"), "my own change\n", "utf8");
      context.behave({ response: true });
      await context.run("--in-place");
      expect(context.ticket()).toContain("item_status: review");
      expect(process.exitCode ?? 0).toBe(0);
    });
    await withItem({ readOnly: true, worktree: false }, async (context) => {
      writeFileSync(join(context.root, "docs/mine.md"), "my own change\n", "utf8");
      writeFileSync(join(context.root, "docs/shared.md"), "my own change\n", "utf8");
      context.behave({ response: true, project: ["docs/extra.md", "docs/shared.md"] });
      await context.run("--in-place");
      expect(process.exitCode).toBe(1);
      const reason = String(readSpecdojoFields(context.ticket()).block_reason);
      expect(reason).toContain("docs/extra.md, docs/shared.md;");
      expect(reason).not.toContain("docs/mine.md");
    });
  });
});
