import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRegisterChangesMonitor } from "../../../src/orchestrator/attach.js";
import { formatRegisterRequestNotice } from "../../../src/orchestrator/attach-notify.js";
import { registerChangesCursorPath } from "../../../src/register/changes-cursor.js";
import { runRegisterChanges } from "../../../src/register/changes-command.js";
import type { RegisterRequestsResult } from "../../../src/register/requests.js";
import {
  AS_ME,
  AS_OTHER,
  commitAll,
  event,
  git,
  MY_EMAIL,
  OTHER_EMAIL,
  OTHER_NAME,
  PROJECT,
  REGISTER,
  writeItem,
  writeProjectConfig,
} from "../../helpers/register-requests-fixture.js";

// PJR-B9YG: `--only requests` は、受信箱に新しく載った項目と、ほかの人が起票した項目だけを一覧にする。
describe("register requests (PJR-B9YG)", () => {
  const originalCwd = process.cwd();
  let parent: string;
  let repo: string;
  const first = event("add");

  beforeEach(() => {
    parent = mkdtempSync(join(tmpdir(), "specdojo-register-requests-"));
    // 実行する人の global の `user.email` を読まない。
    const globalConfig = join(parent, "gitconfig");
    writeFileSync(globalConfig, "");
    vi.stubEnv("GIT_CONFIG_GLOBAL", globalConfig);
    vi.stubEnv("GIT_CONFIG_NOSYSTEM", "1");
    repo = join(parent, "hub");
    mkdirSync(repo);
    git(repo, ["init", "-q", "-b", "main"]);
    git(repo, ["config", "user.email", MY_EMAIL]);
    writeProjectConfig(repo);
    writeItem(repo, "PJR-AAA1", [first]);
    commitAll(repo, AS_ME);
    process.chdir(repo);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    rmSync(parent, { recursive: true, force: true });
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  function run(options: { format?: string; only?: string; ack?: boolean } = {}) {
    const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    stdout.mockClear();
    stderr.mockClear();
    const code = runRegisterChanges({ project: PROJECT, ...options });
    return {
      code,
      stdout: stdout.mock.calls.map(([chunk]) => String(chunk)).join(""),
      stderr: stderr.mock.calls.map(([chunk]) => String(chunk)).join(""),
    };
  }

  function requests(ack = true): RegisterRequestsResult {
    return JSON.parse(
      run({ format: "json", only: "requests", ack }).stdout,
    ) as RegisterRequestsResult;
  }

  /** 依頼 3 件（受信箱・ほかの人・両方）と、自分の起票・自分の agent の遷移・ほかの人の遷移。 */
  function changeRegister(): void {
    const started = event("start", { to_status: "in-progress" });
    writeItem(repo, "PJR-NB01", [event("add", { origin_project: "prj-0009" })]);
    commitAll(repo, AS_ME);
    writeItem(repo, "PJR-PE01", [event("add")]);
    commitAll(repo, AS_OTHER);
    writeItem(repo, "PJR-BT01", [event("add", { origin_project: "prj-0009" })]);
    commitAll(repo, AS_OTHER);
    writeItem(repo, "PJR-ME01", [event("add")]);
    commitAll(repo, AS_ME);
    writeItem(repo, "PJR-AAA1", [first, started], { status: "in-progress" });
    commitAll(repo, AS_ME);
    writeItem(
      repo,
      "PJR-AAA1",
      [first, started, event("close", { from_status: "in-progress", to_status: "done" })],
      { status: "done" },
    );
    commitAll(repo, AS_OTHER);
  }

  const cursorText = (): string => readFileSync(registerChangesCursorPath(repo, PROJECT), "utf8");

  it("lists only inbox items and items added by other people, and counts the rest", () => {
    expect(requests().initialized).toBe(true);
    const before = cursorText();
    changeRegister();

    const result = requests(false);
    expect(result.counts).toEqual({ total: 3, inbox: 2, other_author: 1 });
    expect(result.other_changes).toEqual({ total: 3, new: 1, transition: 2 });
    expect(
      Object.fromEntries(
        result.requests.map((entry) => [entry.ref, [entry.sources, entry.origins]]),
      ),
    ).toEqual({
      "prj-0001:PJR-NB01": [["inbox"], ["prj-0009"]],
      "prj-0001:PJR-PE01": [["other-author"], []],
      "prj-0001:PJR-BT01": [["inbox", "other-author"], ["prj-0009"]],
    });
    expect(result.projects[0]).toMatchObject({ label: PROJECT, author_check: true });
    // --no-ack はカーソルを進めない。
    expect(result.acked).toBe(false);
    expect(cursorText()).toBe(before);

    const table = run({ only: "requests", ack: false });
    expect(table.code).toBe(0);
    expect(table.stdout).toContain(
      "Register requests for prj-0001: 3 (inbox 2, other author 1)\n" +
        "Other changes not listed: 3 (new 1, transition 2)\n",
    );
    expect(table.stdout).toMatch(/PJR-NB01 +hub +inbox from prj-0009 +open/);
    expect(table.stdout).toMatch(/PJR-PE01 +hub +other author +open/);
    expect(table.stdout).not.toContain("PJR-ME01");

    // 省いたときは今までの出力のまま。
    const all = JSON.parse(run({ format: "json", ack: false }).stdout) as Record<string, unknown>;
    expect(Object.keys(all)).toEqual([
      "project",
      "checked_at",
      "initialized",
      "acked",
      "counts",
      "projects",
      "changes",
    ]);
    expect(all.counts).toEqual({ total: 8, new: 4, transition: 2, inbox: 2 });

    // 読んだら、依頼ではない変化も含めてカーソルが進む。
    expect(requests().acked).toBe(true);
    expect(requests().counts.total).toBe(0);
    expect(run().stdout).toContain("Register changes for prj-0001: 0 ");

    const outputs = [JSON.stringify(result), table.stdout, table.stderr, cursorText()].join("\n");
    for (const secret of [OTHER_EMAIL, OTHER_NAME, MY_EMAIL, AS_ME.GIT_AUTHOR_NAME]) {
      expect(outputs).not.toContain(secret);
    }
  });

  it("looks at who added the item, not at who renamed its ticket later", () => {
    requests();
    writeItem(repo, "PJR-ME01", [event("add")]);
    commitAll(repo, AS_ME);
    rmSync(join(repo, REGISTER, "pjr-me01-topic.md"));
    writeItem(repo, "PJR-ME01", [event("add")], { topic: "renamed" });
    commitAll(repo, AS_OTHER);
    expect(requests(false).counts.total).toBe(0);
  });

  it("finds an item that another person added on a merged branch", () => {
    requests();
    git(repo, ["checkout", "-q", "-b", "side"]);
    writeItem(repo, "PJR-PE01", [event("add")]);
    commitAll(repo, AS_OTHER);
    git(repo, ["checkout", "-q", "main"]);
    writeItem(repo, "PJR-ME01", [event("add")]);
    commitAll(repo, AS_ME);
    git(repo, ["merge", "-q", "--no-ff", "--no-edit", "side"], AS_ME);
    expect(requests(false).requests.map((entry) => entry.id)).toEqual(["PJR-PE01"]);
  });

  it("counts only inbox items, with one line, when user.email is not set", () => {
    requests();
    changeRegister();
    git(repo, ["config", "--unset", "user.email"]);
    const { code, stdout, stderr } = run({ format: "json", only: "requests", ack: false });
    const result = JSON.parse(stdout) as RegisterRequestsResult;
    expect(code).toBe(0);
    expect(result.counts).toEqual({ total: 2, inbox: 2, other_author: 0 });
    expect(result.projects[0].author_check).toBe(false);
    expect(stderr.trimEnd().split("\n")).toEqual([
      expect.stringContaining("user.email is not set for prj-0001"),
    ]);
    // 見分ける必要のない、すべての変化の一覧では案内しない。
    expect(run({ ack: false }).stderr).toBe("");
  });

  it("rejects an unknown --only before reading anything", () => {
    expect(() => run({ only: "inbox" })).toThrow("Invalid --only: inbox");
  });

  it("gives the attach monitor requests or all changes, and a notice without item text", async () => {
    const monitor = createRegisterChangesMonitor(PROJECT, "requests");
    expect(await monitor.check()).toMatchObject({ only: "requests", initialized: true });
    const before = cursorText();
    changeRegister();

    const result = (await monitor.check()) as RegisterRequestsResult;
    expect(result.counts).toEqual({ total: 3, inbox: 2, other_author: 1 });
    // 監視はカーソルを進めず、もう一度読んでも同じ結果になる。
    expect(((await monitor.check()) as RegisterRequestsResult).requests).toEqual(result.requests);
    expect(cursorText()).toBe(before);
    expect(formatRegisterRequestNotice(result)).toBe(
      "[specdojo] register に依頼 3 件（受信箱 2・ほかの人の起票 1、prj-0001 3）。読み取りだけ: specdojo register changes --project prj-0001 --only requests",
    );
    expect(await createRegisterChangesMonitor(PROJECT, "all").check()).toMatchObject({
      counts: { total: 8 },
    });
  });
});
