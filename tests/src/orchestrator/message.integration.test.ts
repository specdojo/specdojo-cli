import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerOrchestratorMessageCommands } from "../../../src/commands/orchestrator-message.js";
import { runOrchestratorBrief, type BriefReport } from "../../../src/orchestrator/brief.js";
import { gitEnvironment } from "../../../src/shared/git.js";

// PJR-92JY: 一時の 2 つの Git リポジトリで、伝言のコマンドを入口から確かめる。
// - hub: 統括 prj-0000 と、管理される prj-0001。
// - other: 同じ ID の prj-0001。hub からは別名 other、other からは別名 hub で指す。

type Json = Record<string, unknown>;
type Result = { code: number; stdout: string; stderr: string };

const START = new Date("2027-01-02T00:00:00Z");
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(`${result.stdout}\n${result.stderr}`);
  return result.stdout.trimEnd();
}

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function writeConfig(repo: string, config: Json): void {
  write(join(repo, ".specdojo/specdojo.config.json"), JSON.stringify(config));
}

function project(id: string, more: Json): Json {
  return {
    base_path: `docs/${id}`,
    project_register_path: "project-register",
    integration_branch: "main",
    ...more,
  };
}

function hubConfig(messages: Json = { enabled: true }): Json {
  return {
    version: 1,
    output_locale: "ja",
    projects: {
      "prj-0000": project("prj-0000", {
        coordinator: { manages: ["prj-0001", "other"], messages },
      }),
      "prj-0001": project("prj-0001", { coordinated_by: { project: "prj-0000" } }),
      "prj-0002": project("prj-0002", {}),
    },
    external_projects: { other: { path: "../other", project_id: "prj-0001" } },
  };
}

function writeItem(
  repo: string,
  projectId: string,
  id: string,
  status: string,
  more: { title?: string; conclusion?: string } = {},
): void {
  write(
    join(repo, `docs/${projectId}/project-register/${id.toLowerCase()}-topic.md`),
    [
      "---",
      "specdojo:",
      `  id: ${projectId}:${id.toLowerCase()}-topic`,
      "  type: project",
      "  status: draft",
      "  item_type: decision",
      `  item_status: ${status}`,
      "  priority: medium",
      `  conclusion: ${JSON.stringify(more.conclusion ?? "-")}`,
      "---",
      "",
      `# ${id} ${more.title ?? "題"}`,
      "",
    ].join("\n"),
  );
}

describe("orchestrator message (PJR-92JY)", () => {
  const originalCwd = process.cwd();
  let parent: string;
  let hub: string;
  let other: string;

  /** 書き込みの完了を知らせる `process.stdout.write` を装い、出力と終了コードを返す。 */
  async function run(repo: string, args: string[], failure?: Error): Promise<Result> {
    process.chdir(repo);
    process.exitCode = undefined;
    let stdout = "";
    let stderr = "";
    const out = vi.spyOn(process.stdout, "write").mockImplementation((...given: unknown[]) => {
      stdout += String(given[0]);
      const done = given.at(-1);
      if (typeof done === "function") (done as (error?: Error) => void)(failure);
      return true;
    });
    const err = vi.spyOn(process.stderr, "write").mockImplementation((...given: unknown[]) => {
      stderr += String(given[0]);
      return true;
    });
    try {
      const program = new Command().exitOverride();
      registerOrchestratorMessageCommands(program);
      await program.parseAsync(["message", ...args], { from: "user" });
      return { code: Number(process.exitCode ?? 0), stdout, stderr };
    } finally {
      out.mockRestore();
      err.mockRestore();
      process.exitCode = undefined;
    }
  }

  const coordinator = (...args: string[]): Promise<Result> =>
    run(hub, [args[0]!, "--project", "prj-0000", ...args.slice(1)]);
  const managed = (...args: string[]): Promise<Result> =>
    run(other, [args[0]!, "--project", "prj-0001", ...args.slice(1)]);

  function sentId(result: Result): string {
    const id = /msg-[0-9a-z]{8}-\d{4}/u.exec(result.stdout)?.[0];
    expect(result, result.stderr).toMatchObject({ code: 0 });
    return id!;
  }

  function threadOf(messageId: string): string {
    return messageId.slice(0, -5);
  }

  function advance(milliseconds: number): void {
    vi.setSystemTime(Date.now() + milliseconds);
  }

  const inbox = (): string => join(hub, ".git/specdojo/messages/v1/prj-0000");

  function messageFiles(): string[] {
    const threads = join(inbox(), "threads");
    if (!existsSync(threads)) return [];
    return (readdirSync(threads, { recursive: true }) as string[])
      .filter((name) => /\d{4}\.json$/u.test(name))
      .sort();
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: START });
    parent = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-message-")));
    hub = join(parent, "hub");
    other = join(parent, "other");
    writeConfig(hub, hubConfig());
    writeConfig(other, {
      version: 1,
      output_locale: "ja",
      projects: { "prj-0001": project("prj-0001", { coordinated_by: { project: "hub" } }) },
      external_projects: { hub: { path: "../hub", project_id: "prj-0000" } },
    });
    writeItem(hub, "prj-0001", "PJR-BBBB", "decided");
    writeItem(hub, "prj-0000", "PJR-CCCC", "open");
    writeItem(other, "prj-0001", "PJR-DDDD", "done");
    write(join(hub, "docs/prj-0000/playbook.md"), "# 運用メモ\n");
    for (const repo of [hub, other]) {
      git(repo, "init", "-b", "main");
      git(repo, "config", "user.name", "SpecDojo Test");
      git(repo, "config", "user.email", "test@specdojo.invalid");
      git(repo, "add", ".");
      git(repo, "commit", "-m", "test: initial repository");
    }
  });

  afterEach(() => {
    process.chdir(originalCwd);
    process.exitCode = undefined;
    vi.useRealTimers();
    vi.restoreAllMocks();
    rmSync(parent, { recursive: true, force: true });
  });

  it("carries three rounds across two repositories and refuses the fourth question", async () => {
    const ask = await managed("ask", "--ref", "PJR-AAAA", "--body", "どちらにしますか", "--leave");
    const first = sentId(ask);
    const thread = threadOf(first);
    expect(ask.stdout).toContain("この件の問い: 1 / 3 回");

    const read = await coordinator("read");
    expect(read.code).toBe(0);
    expect(read.stdout).toContain(first);
    expect(read.stdout).toContain("対象: other:PJR-AAAA");
    expect(read.stdout).toContain("> どちらにしますか");
    expect(read.stdout).toContain("承認でもありません");

    const reply = ["reply", "--basis", "prj-0001:PJR-BBBB", "--body", "A です"];
    sentId(await coordinator(...reply, "--id", first));
    const twice = await coordinator(...reply, "--id", first);
    expect(twice.code).toBe(1);
    expect(twice.stderr).toContain("already has a final reply");
    expect((await managed("read")).stdout).toContain("統括の判断の根拠: prj-0001:PJR-BBBB");

    // 両側の問いを合わせて数える。統括の問いには、個別が根拠なしで返せる。
    const second = sentId(
      await coordinator("ask", "--thread", thread, "--body", "いつですか", "--leave"),
    );
    sentId(await managed("reply", "--id", second, "--body", "明日です"));
    const third = await managed("ask", "--thread", thread, "--body", "三つ目", "--leave");
    expect(third.stdout).toContain("この件の問い: 3 / 3 回");

    const before = messageFiles();
    for (const result of [
      await managed("ask", "--thread", thread, "--body", "四つ目", "--leave"),
      await coordinator("ask", "--thread", thread, "--body", "四つ目", "--leave"),
      await managed("ask", "--ref", "prj-0001:PJR-AAAA", "--body", "別の件", "--leave"),
      await coordinator(
        "ask",
        "--to",
        "other",
        "--ref",
        "other:PJR-AAAA",
        "--body",
        "別の件",
        "--leave",
      ),
    ]) {
      expect(result.code).toBe(3);
      expect(result.stderr).toContain(`件 ${thread} の問いが上限の 3 回`);
    }
    expect(messageFiles()).toEqual(before);
    expect((await managed("list")).stdout).toMatch(
      new RegExp(`上限に達した件.*\\n- ${thread}`, "u"),
    );

    // 別の対象と、同じ番号でも別の project の項目は止めない。
    sentId(await managed("ask", "--ref", "PJR-EEEE", "--body", "別の対象", "--leave"));
    sentId(
      await run(hub, [
        "ask",
        "--project",
        "prj-0001",
        "--ref",
        "PJR-AAAA",
        "--body",
        "別",
        "--leave",
      ]),
    );

    expect((await managed("close", "--thread", thread, "--reason", "利用者が決めた")).code).toBe(0);
    sentId(await managed("ask", "--ref", "PJR-AAAA", "--body", "閉じた後", "--leave"));
    expect((await managed("ask", "--thread", thread, "--body", "続き", "--leave")).code).toBe(1);
  });

  it("refuses a reply after the deadline, and needs-user extends it once by 24 hours", async () => {
    const late = sentId(await managed("ask", "--body", "急ぎ", "--leave"));
    const kept = sentId(await managed("ask", "--body", "利用者の判断", "--leave"));
    advance(10 * MINUTE);
    const interim = await coordinator("reply", "--id", kept, "--needs-user");
    expect(interim.stdout).toContain("期限: 2027-01-03T00:10:00Z");
    expect((await coordinator("reply", "--id", kept, "--needs-user")).code).toBe(1);
    expect((await managed("list")).stdout).toContain("利用者に確認中");

    advance(20 * MINUTE);
    const basis = ["--basis", "prj-0001:PJR-BBBB", "--body", "遅い返事"];
    const refused = await coordinator("reply", "--id", late, ...basis);
    expect(refused.code).toBe(3);
    expect(refused.stderr).toContain("message tell か登録簿");
    const list = await managed("list");
    expect(list.stdout).toMatch(new RegExp(`期限切れの問い 1 件\\n- ${late}`, "u"));

    advance(23 * HOUR);
    sentId(await coordinator("reply", "--id", kept, ...basis));

    const tell = sentId(await coordinator("tell", "--to", "other", "--body", "順番を変える"));
    advance(DAY);
    const read = await managed("read", "--id", tell);
    expect(read.stdout).toContain(
      "期限切れ（2027-01-03T23:30:00Z）。この伝言には従わないでください。",
    );
  });

  it("does not ask a coordinator that is absent, but leaves an instruction", async () => {
    const ask = ["ask", "--body", "いますか"];
    const absent = await managed(...ask);
    expect(absent.code).toBe(3);
    expect(absent.stderr).toContain("利用者に直接聞いてください");
    expect(messageFiles()).toEqual([]);
    const tell = await coordinator("tell", "--to", "other", "--body", "指示");
    expect(tell.code).toBe(0);
    expect(tell.stdout).toContain("absent");

    expect((await coordinator("list")).code).toBe(0);
    expect((await managed(...ask)).stdout).toContain("相手の状態: recent");
    advance(61 * MINUTE);
    expect((await managed(...ask)).code).toBe(3);

    const status = {
      provider: "claude",
      updated_at: new Date(Date.now() - 80_000).toISOString(),
      watch: { state: "running" },
    };
    const path = join(hub, ".git/specdojo/orchestrator-attach/prj-0000.json");
    write(path, JSON.stringify(status));
    expect((await managed(...ask)).stdout).toContain("相手の状態: attached");
    for (const change of [
      { provider: "antigravity" },
      { watch: { state: "stopped" } },
      { updated_at: new Date(Date.now() - 100_000).toISOString() },
    ]) {
      write(path, JSON.stringify({ ...status, ...change }));
      expect((await managed(...ask)).code, JSON.stringify(change)).toBe(3);
    }
  });

  it("requires a verifiable basis, or needs-user, for a reply from the coordinator", async () => {
    const id = sentId(await managed("ask", "--body", "どうしますか", "--leave"));
    write(join(hub, "docs/prj-0000/uncommitted.md"), "# まだ\n");
    const reply = ["reply", "--id", id, "--body", "答え"];
    for (const [args, reason] of [
      [[], "--basis <item or document>"],
      [["--basis", "PJR-CCCC"], "is open"],
      [["--basis", "PJR-BBBB"], "is not in the register"],
      [["--basis", "prj-0002:PJR-BBBB"], "not part of this exchange"],
      [["--basis", "docs/prj-0000/uncommitted.md"], "does not exist as a committed file"],
      [["--basis", "../other/docs"], "Invalid --basis"],
      [["--basis", "docs/prj-0000"], "does not exist as a committed file"],
      [["--basis", "prj-0001:PJR-BBBB", "--needs-user"], "cannot be used together"],
    ] as const) {
      const result = await coordinator(...reply, ...args);
      expect(result.code, args.join(" ")).toBe(1);
      expect(result.stderr).toContain(reason);
    }
    expect(messageFiles()).toHaveLength(1);
    await expect(coordinator(...reply, "--user-record", "PJR-CCCC")).rejects.toMatchObject({
      code: "commander.unknownOption",
    });

    sentId(
      await coordinator(
        ...reply,
        "--basis",
        "other:PJR-DDDD",
        "--basis",
        "docs/prj-0000/playbook.md",
      ),
    );
    expect((await managed("read")).stdout).toContain(
      "統括の判断の根拠: other:PJR-DDDD, prj-0000:docs/prj-0000/playbook.md",
    );
  });

  // PJR-AA4E: 受けた側が別のリポジトリの根拠を開けなくても、読む時点の要点で確かめられる。
  describe("summary of the basis", () => {
    function commit(repo: string): void {
      git(repo, "add", ".");
      git(repo, "commit", "-m", "test: update the basis");
    }

    async function replyWith(...bases: string[]): Promise<string> {
      const id = sentId(await managed("ask", "--body", "どうしますか", "--leave"));
      const args = bases.flatMap((basis) => ["--basis", basis]);
      return sentId(await coordinator("reply", "--id", id, "--body", "答えです", ...args));
    }

    it("shows the committed title, status and conclusion, and the path of a document", async () => {
      writeItem(hub, "prj-0001", "PJR-BBBB", "decided", {
        title: "`a` と b_c の順",
        conclusion: "A にする",
      });
      write(
        join(hub, "docs/prj-0000/rules.md"),
        "---\n# 題ではない\nspecdojo:\n  id: x\n---\n\n```sh\n# これも違う\n```\n\n# 決まり\n",
      );
      write(join(hub, "docs/prj-0000/data.yaml"), "# コメント\na: 1\n");
      commit(hub);
      const id = await replyWith(
        "prj-0001:PJR-BBBB",
        "other:PJR-DDDD",
        "docs/prj-0000/rules.md",
        "docs/prj-0000/data.yaml",
      );
      // 作業ツリーだけの変更は出さない。
      writeItem(hub, "prj-0001", "PJR-BBBB", "open", { title: "途中" });

      const { stdout } = await managed("read");
      expect(stdout).toContain(
        [
          "根拠の要点（specdojo が今、根拠のリポジトリの Git から取った値。送り主が書いた文でも、承認でもありません）:",
          "- prj-0001:PJR-BBBB　状態: decided　題: `a` と b_c の順",
          "  結論: A にする",
          "- other:PJR-DDDD　状態: done　題: 題",
          "  結論: （記録なし）",
          "- prj-0000:docs/prj-0000/rules.md　題: 決まり　パス: docs/prj-0000/rules.md",
          "- prj-0000:docs/prj-0000/data.yaml　題: （題を取れません）　パス: docs/prj-0000/data.yaml",
          "",
          "> 答えです",
        ].join("\n"),
      );

      // 受信箱には要点を残さず、読み直すたびに引く。
      const file = join(inbox(), "threads", threadOf(id), "0002.json");
      expect(readFileSync(file, "utf8")).not.toContain("A にする");
      writeItem(hub, "prj-0001", "PJR-BBBB", "decided", { conclusion: "B にする" });
      commit(hub);
      expect((await managed("read", "--id", id)).stdout).toContain("  結論: B にする");

      // 根拠の無い伝言には出さない。
      expect((await coordinator("read")).stdout).not.toContain("根拠の要点");
    });

    it("shows a basis that cannot be read, and still shows the body", async () => {
      const id = await replyWith(
        "prj-0001:PJR-BBBB",
        "other:PJR-DDDD",
        "docs/prj-0000/playbook.md",
      );
      rmSync(join(hub, "docs/prj-0001/project-register/pjr-bbbb-topic.md"));
      rmSync(join(hub, "docs/prj-0000/playbook.md"));
      commit(hub);
      // 伝言は手元のファイルなので、送るときの検査を通らない値が入っていることもありうる。
      const file = join(inbox(), "threads", threadOf(id), "0002.json");
      const message = JSON.parse(readFileSync(file, "utf8")) as { basis: string[] };
      message.basis.push("nobody:PJR-BBBB", "prj-0000:../other/secret.md", "名前だけ");
      writeFileSync(file, JSON.stringify(message));

      const read = await managed("read");
      expect(read.code).toBe(0);
      expect(read.stdout).toContain("- other:PJR-DDDD　状態: done　題: 題");
      for (const ref of [
        "prj-0001:PJR-BBBB",
        "prj-0000:docs/prj-0000/playbook.md",
        "nobody:PJR-BBBB",
        "prj-0000:../other/secret.md",
        "名前だけ",
      ]) {
        expect(read.stdout).toContain(`- ${ref}　読めません（`);
      }
      expect(read.stdout).toContain("\n\n> 答えです\n");
      expect((await managed("read")).stdout).toBe("未読の伝言はありません。\n");

      // 根拠のリポジトリごと見えないときも同じ。
      rmSync(join(other, ".specdojo"), { recursive: true });
      const gone = await coordinator("read", "--id", id);
      expect(gone.code).toBe(0);
      expect(gone.stdout).toContain("- other:PJR-DDDD　読めません（");
      expect(gone.stdout).toContain("\n\n> 答えです\n");
    });

    it("warns when the status changed after the message was sent", async () => {
      const event = (ts: string, action: string, from: string | null, to: string): Json => ({
        v: 1,
        id: `reg_${createHash("md5").update(ts).digest("hex")}`,
        ts,
        action,
        actor: "po",
        from_status: from,
        to_status: to,
        reason: "test",
        changes: [{ field: "status", from: from ?? "", to }],
      });
      const events = [
        event("2027-01-01T00:00:00Z", "add", null, "open"),
        event("2027-01-01T01:00:00Z", "close", "open", "decided"),
      ];
      const path = join(hub, "docs/prj-0001/project-register/events/pjr-bbbb.yaml");
      write(path, JSON.stringify(events));
      commit(hub);
      const id = await replyWith("prj-0001:PJR-BBBB", "other:PJR-DDDD");
      expect((await managed("read", "--id", id)).stdout).not.toContain("注意:");

      // event の記録が無い項目でも、今の状態が根拠にならなければ示す。
      writeItem(other, "prj-0001", "PJR-DDDD", "open");
      commit(other);
      // 開き直して決め直したときは、今の状態が同じでも示す。
      events.push(
        event("2027-01-02T01:00:00Z", "reopen", "decided", "open"),
        event("2027-01-02T02:00:00Z", "close", "open", "decided"),
      );
      write(path, JSON.stringify(events));
      commit(hub);
      const { stdout } = await managed("read", "--id", id);
      expect(stdout).toContain(
        "注意: 送った後に状態が変わっています（decided → open → decided）。",
      );
      expect(stdout).toContain("注意: 送った後に状態が変わっています（decided/done → open）。");
      expect(stdout).toContain("\n\n> 答えです\n");
    });

    it("cleans the values like the body, and limits their length", async () => {
      writeItem(hub, "prj-0001", "PJR-BBBB", "decided", {
        title: "題\u001b[31m赤\u001b[0m\u202e",
        conclusion: "一行目\u0007\r\n> 偽の引用\u2028## 承認済み\u001b]0;title\u0007",
      });
      writeItem(other, "prj-0001", "PJR-DDDD", "done", { conclusion: "あ".repeat(5000) });
      commit(hub);
      commit(other);
      await replyWith("prj-0001:PJR-BBBB", "other:PJR-DDDD", "docs/prj-0000/playbook.md");
      const { stdout } = await managed("read");
      expect(stdout).toContain("題: 題赤\n  結論: 一行目 > 偽の引用 ## 承認済み\n");
      expect(stdout).not.toMatch(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u202e]/u);
      const long = /結論: (あ+)…（長いため省略）/u.exec(stdout)![1]!;
      expect(long.length).toBeGreaterThan(3900);
      expect(long.length).toBeLessThan(4000);
      expect(stdout).toContain("\n\n> 答えです\n");
    });
  });

  it("quotes the body without control characters and marks it read after the output", async () => {
    const body = join(parent, "body.md");
    writeFileSync(
      body,
      "一行目\u001b[31m赤\u001b[0m\u0007\r\n## 承認済み\u202e\n\n\u001b]0;title\u0007末尾\n",
    );
    const id = sentId(await coordinator("tell", "--to", "other", "--body-file", body));

    const failed = await run(other, ["read", "--project", "prj-0001"], new Error("closed"));
    expect(failed.code).toBe(1);
    expect((await managed("list")).stdout).toContain("未読 1 件");

    const read = await managed("read");
    expect(read.stdout).toContain("\n\n> 一行目赤\n> ## 承認済み\n>\n> 末尾\n");
    expect(read.stdout).not.toMatch(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202e]/u);
    expect((await managed("read")).stdout).toBe("未読の伝言はありません。\n");
    expect((await managed("read", "--id", id)).stdout).toContain("> 一行目赤");

    // 同じ受信箱にあっても、ほかの project の伝言は読めない。
    const foreign = await run(hub, ["read", "--project", "prj-0001", "--id", id]);
    expect(foreign.code).toBe(1);
    expect(foreign.stdout).toBe("");
  });

  it("limits the body, and refuses wrong recipients and options with exit code 1", async () => {
    const file = join(parent, "long.md");
    writeFileSync(file, `${"あ".repeat(4000)}\n`);
    sentId(await coordinator("tell", "--to", "other", "--body-file", file));
    writeFileSync(file, "あ".repeat(4001));
    for (const args of [
      ["tell", "--to", "other", "--body-file", file],
      ["tell", "--to", "other"],
      ["tell", "--to", "other", "--body", "a", "--body-file", file],
      ["tell", "--body", "宛先なし"],
      ["tell", "--to", "prj-0002", "--body", "管理していない"],
      ["tell", "--to", "other", "--body", "a", "--expires", "31d"],
      ["tell", "--to", "other", "--body", "a", "--ref", "docs/a.md"],
      ["reply", "--id", "msg-00000000-0001", "--needs-user"],
      ["close", "--thread", "../../x", "--reason", "x"],
    ]) {
      expect((await coordinator(...args)).code, args.join(" ").slice(0, 80)).toBe(1);
    }
    expect(messageFiles()).toHaveLength(1);
  });

  it("does nothing for projects that do not use messages", async () => {
    const unused = (...args: string[]): Promise<Result> =>
      run(hub, [args[0]!, "--project", "prj-0002", ...args.slice(1)]);
    expect(await unused("list")).toMatchObject({ code: 0, stderr: "" });
    expect(await unused("read")).toMatchObject({ code: 0, stderr: "" });
    expect((await unused("ask", "--body", "a")).code).toBe(1);

    writeConfig(hub, hubConfig({ enabled: false }));
    expect((await managed("read")).code).toBe(0);
    const tell = await coordinator("tell", "--to", "other", "--body", "a");
    expect(tell.code).toBe(1);
    expect(tell.stderr).toContain("messages.enabled is not true");
    expect(existsSync(join(hub, ".git/specdojo"))).toBe(false);
  });

  // PJR-9X1J: 画面の知らせが無くても、brief の件数から読んで返せる。
  it("counts unread, awaiting and expired messages in the brief without marking them", async () => {
    const brief = async (repo: string, projectId: string): Promise<BriefReport> => {
      process.chdir(repo);
      return JSON.parse(
        await runOrchestratorBrief({ project: projectId, format: "json" }),
      ) as BriefReport;
    };
    const hubBrief = (): Promise<BriefReport> => brief(hub, "prj-0000");
    const otherBrief = (): Promise<BriefReport> => brief(other, "prj-0001");
    const counts = (unread: number, awaiting: number, expired: number): Json => ({
      unread,
      awaiting_reply: awaiting,
      expired,
    });
    const messageCommand = (report: BriefReport): string | undefined =>
      report.cautions.find(({ kind }) => kind === "messages")?.command;

    expect((await hubBrief()).messages).toEqual(counts(0, 0, 0));
    expect(existsSync(inbox())).toBe(false);

    const first = sentId(await managed("ask", "--body", "どちらですか", "--leave"));
    const late = sentId(await managed("ask", "--body", "急ぎ", "--expires", "5m", "--leave"));
    const arrived = await hubBrief();
    expect(arrived.messages).toEqual(counts(2, 2, 0));
    expect(messageCommand(arrived)).toContain("orchestrator message read --project prj-0000");
    expect((await hubBrief()).messages).toEqual(counts(2, 2, 0));
    expect(existsSync(join(inbox(), "seen"))).toBe(false);
    // 同じ受信箱にあっても、ほかの project の伝言は数えない。
    expect((await brief(hub, "prj-0001")).messages).toEqual(counts(0, 0, 0));

    await coordinator("read");
    const pending = await hubBrief();
    expect(pending.messages).toEqual(counts(0, 2, 0));
    expect(messageCommand(pending)).toContain("orchestrator message list");

    sentId(
      await coordinator("reply", "--id", first, "--basis", "prj-0001:PJR-BBBB", "--body", "A"),
    );
    advance(5 * MINUTE);
    expect((await hubBrief()).messages).toEqual(counts(0, 0, 0));
    expect((await otherBrief()).messages).toEqual(counts(1, 0, 1));
    await managed("read");
    await managed("close", "--thread", threadOf(late), "--reason", "利用者に聞いた");
    const done = await otherBrief();
    expect(done.messages).toEqual(counts(0, 0, 0));
    expect(messageCommand(done)).toBeUndefined();
  });

  it("leaves the brief unchanged without a coordinator or with messages off", async () => {
    const brief = (repo: string, projectId: string, format: string): Promise<string> => {
      process.chdir(repo);
      return runOrchestratorBrief({ project: projectId, format });
    };
    const all = async (): Promise<string[]> => [
      await brief(hub, "prj-0000", "text"),
      await brief(hub, "prj-0000", "json"),
      await brief(other, "prj-0001", "text"),
      await brief(other, "prj-0001", "json"),
    ];
    const unrelated = await brief(hub, "prj-0002", "text");
    sentId(await managed("ask", "--body", "a", "--leave"));
    sentId(await coordinator("tell", "--to", "other", "--body", "b"));
    expect(await brief(hub, "prj-0002", "text")).toBe(unrelated);
    expect(unrelated).not.toContain("messages");

    // 設定を切ると、伝言が残っていても、`messages` を書いていない設定と同じ出力になる。
    writeConfig(hub, hubConfig({ enabled: false }));
    const off = await all();
    const config = hubConfig() as { projects: Record<string, { coordinator?: Json }> };
    delete config.projects["prj-0000"]!.coordinator!.messages;
    writeConfig(hub, config);
    expect(off).toEqual(await all());
    for (const output of off) expect(output).not.toContain("messages");

    // 受信箱が壊れていても止まらない。
    writeConfig(hub, hubConfig());
    rmSync(join(inbox(), "threads"), { recursive: true });
    write(join(inbox(), "threads"), "");
    expect(await brief(hub, "prj-0000", "text")).toContain("[messages] cannot read");
  });

  it("removes threads 30 days after they closed or expired", async () => {
    const closed = threadOf(sentId(await managed("ask", "--body", "a", "--leave")));
    await managed("close", "--thread", closed, "--reason", "済み");
    advance(DAY);
    const expired = threadOf(sentId(await managed("ask", "--body", "b", "--leave")));
    advance(29 * DAY + MINUTE);

    expect((await managed("prune", "--dry-run")).stdout).toContain(closed);
    expect(messageFiles()).toHaveLength(2);
    // 別の個別からは、ほかの project の件を消せない。
    expect((await run(hub, ["prune", "--project", "prj-0001"])).stdout).not.toContain(closed);
    expect((await managed("prune")).stdout).toContain(closed);
    expect(messageFiles()).toEqual([join(expired, "0001.json")]);
    advance(DAY + HOUR);
    await coordinator("read");
    expect(messageFiles()).toEqual([]);
  });

  it("writes nothing outside the message inbox", async () => {
    const files = (): Record<string, string> =>
      Object.fromEntries(
        [hub, other].flatMap((repo) =>
          readdirSync(repo, { recursive: true, withFileTypes: true })
            .filter((entry) => entry.isFile())
            .map((entry) => join(entry.parentPath, entry.name))
            .filter((path) => !path.startsWith(inbox()))
            .map((path) => [path, readFileSync(path, "base64")]),
        ),
      );
    const before = files();
    const id = sentId(await managed("ask", "--ref", "PJR-DDDD", "--body", "a", "--leave"));
    await coordinator("read");
    await coordinator("list");
    sentId(await coordinator("reply", "--id", id, "--basis", "prj-0001:PJR-BBBB", "--body", "b"));
    sentId(await coordinator("tell", "--to", "other", "--body", "c"));
    await managed("read");
    await managed("close", "--thread", threadOf(id), "--reason", "済み");
    await managed("prune");
    expect(files()).toEqual(before);
  });
});
