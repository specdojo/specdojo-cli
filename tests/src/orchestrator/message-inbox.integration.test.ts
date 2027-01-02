import { spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  MessageAddressError,
  resolveMessageRecipient,
  resolveMessageSelf,
  type MessageSelf,
} from "../../../src/orchestrator/message-address.js";
import {
  appendMessage,
  closeThread,
  isReadEntry,
  markMessageRead,
  messageInboxDirectory,
  MessageInboxError,
  readInbox,
  readInboxSeen,
  readThread,
  recordInboxSeen,
  startThread,
  type MessageDraft,
} from "../../../src/orchestrator/message-inbox.js";
import { gitEnvironment } from "../../../src/shared/git.js";
import { loadConfig } from "../../../src/shared/specdojo-config.js";

// PJR-8WQ9: 一時の 2 つの Git リポジトリと 2 つの作業ツリーで、受信箱と宛先を確かめる。
// - hub: 統括 prj-0000 と、管理される prj-0001。作業ツリーは hub と hub-coord の 2 つ。
// - other: 同じ ID の prj-0001。hub からは別名 other、other からは別名 hub で指す。

const CLI_ROOT = process.cwd();

type Json = Record<string, unknown>;

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(`${result.stdout}\n${result.stderr}`);
  return result.stdout.trimEnd();
}

function writeConfig(repo: string, config: Json): void {
  mkdirSync(join(repo, ".specdojo"), { recursive: true });
  writeFileSync(join(repo, ".specdojo/specdojo.config.json"), JSON.stringify(config));
}

function hubConfig(overrides: { coordinator?: Json; managed?: Json; more?: Json } = {}): Json {
  return {
    version: 1,
    projects: {
      "prj-0000": {
        coordinator: {
          manages: ["prj-0001", "other"],
          messages: { enabled: true },
          ...overrides.coordinator,
        },
      },
      "prj-0001": overrides.managed ?? { coordinated_by: { project: "prj-0000" } },
      ...overrides.more,
    },
    external_projects: { other: { path: "../other", project_id: "prj-0001" } },
  };
}

function otherConfig(project: Json = { coordinated_by: { project: "hub" } }): Json {
  return {
    version: 1,
    projects: { "prj-0001": project },
    external_projects: { hub: { path: "../hub", project_id: "prj-0000" } },
  };
}

function self(repo: string, projectId: string): MessageSelf {
  return resolveMessageSelf(repo, loadConfig(repo).config!, projectId);
}

function codeOf(run: () => unknown): string | undefined {
  try {
    run();
  } catch (error) {
    if (error instanceof MessageAddressError || error instanceof MessageInboxError) {
      return error.code;
    }
    throw error;
  }
  return undefined;
}

const ASK: MessageDraft = {
  kind: "ask",
  from: "prj-0001",
  to: "coordinator",
  refs: ["PJR-AAAA"],
  expires_at: "2027-01-02T01:00:00Z",
  body: "どちらにしますか",
};

describe("messages between orchestrators (PJR-8WQ9)", () => {
  let parent: string;
  let hub: string;
  let coord: string;
  let other: string;

  beforeEach(() => {
    parent = mkdtempSync(join(tmpdir(), "specdojo-messages-"));
    hub = join(parent, "hub");
    coord = join(parent, "hub-coord");
    other = join(parent, "other");
    writeConfig(hub, hubConfig());
    writeConfig(other, otherConfig());
    for (const repo of [hub, other]) {
      git(repo, "init", "-b", "main");
      git(repo, "config", "user.name", "SpecDojo Test");
      git(repo, "config", "user.email", "test@specdojo.invalid");
      git(repo, "add", ".");
      git(repo, "commit", "-m", "test: initial repository");
    }
    git(hub, "worktree", "add", coord, "-b", "project/prj-0000/develop");
  });

  afterEach(() => {
    rmSync(parent, { recursive: true, force: true });
  });

  describe("inbox", () => {
    it("is one place for two worktrees and two repositories, outside the commits", () => {
      const inbox = self(coord, "prj-0000").inbox;
      expect(inbox).toBe(join(realpathSync(hub), ".git/specdojo/messages/v1/prj-0000"));
      for (const [repo, project] of [
        [hub, "prj-0000"],
        [hub, "prj-0001"],
        [coord, "prj-0001"],
        [other, "prj-0001"],
      ]) {
        expect(resolve(self(repo, project).inbox), `${repo} ${project}`).toSatisfy(
          (path: string) => path === inbox || realpathOfExistingParent(path) === inbox,
        );
      }

      const sent = startThread(self(other, "prj-0001").inbox, { ...ASK, from: "other" });
      const threads = readInbox(self(coord, "prj-0000").inbox);
      expect(threads).toHaveLength(1);
      expect(threads[0].entries[0].message).toEqual({ state: "ok", value: sent });

      const reply = appendMessage(self(coord, "prj-0000").inbox, sent.thread_id, () => ({
        kind: "reply",
        from: "coordinator",
        to: "other",
        reply_to: sent.id,
        outcome: "answered",
        basis: ["prj-0001:PJR-BBBB"],
        body: "A です",
      }));
      const back = readThread(self(other, "prj-0001").inbox, sent.thread_id)!;
      expect(back.entries.map(({ id }) => id)).toEqual([sent.id, reply.id]);
      expect(git(hub, "status", "--porcelain")).toBe("");
      expect(git(coord, "status", "--porcelain")).toBe("");
    });

    it("limits directories to 0700 and files to 0600, and leaves other state alone", () => {
      if (process.platform === "win32") return;
      const shared = join(hub, ".git/specdojo");
      mkdirSync(join(shared, "messages"), { recursive: true });
      chmodSync(shared, 0o755);
      chmodSync(join(shared, "messages"), 0o755);
      const inbox = messageInboxDirectory(hub, "prj-0000");
      const sent = startThread(inbox, ASK);
      markMessageRead(inbox, sent.id);
      closeThread(inbox, sent.thread_id, { closedBy: "coordinator", reason: "済み" });
      recordInboxSeen(inbox, "prj-0001");

      const mode = (path: string): number => statSync(path).mode & 0o777;
      expect(mode(shared)).toBe(0o755);
      const messages = join(shared, "messages");
      expect(mode(messages)).toBe(0o700);
      const entries = readdirSync(messages, { recursive: true }) as string[];
      expect(entries.filter((name) => name.endsWith(".json"))).toHaveLength(4);
      for (const name of entries) {
        const path = join(messages, name);
        expect(mode(path), name).toBe(statSync(path).isDirectory() ? 0o700 : 0o600);
      }
    });

    it("keeps the first message when two sides take the same number, and checks again", () => {
      const inbox = messageInboxDirectory(hub, "prj-0000");
      const ask = startThread(inbox, ASK);
      const reply = (body: string): MessageDraft => ({
        kind: "reply",
        from: "coordinator",
        to: "prj-0001",
        reply_to: ask.id,
        outcome: "answered",
        body,
      });
      const seen: number[] = [];
      // 検査の間に、別の作業ツリーの側が先に返す。負けた側は件を読み直し、返事が済んだことに気づく。
      expect(() =>
        appendMessage(inbox, ask.thread_id, (thread) => {
          seen.push(thread.entries.length);
          if (thread.entries.length > 1) throw new Error("already answered");
          appendMessage(messageInboxDirectory(coord, "prj-0000"), ask.thread_id, () => reply("先"));
          return reply("後");
        }),
      ).toThrow("already answered");
      expect(seen).toEqual([1, 2]);
      const thread = readThread(inbox, ask.thread_id)!;
      expect(thread.entries).toHaveLength(2);
      expect(thread.entries[1].message).toMatchObject({ state: "ok", value: { body: "先" } });
    });

    it("loses no message when two processes append at the same time", async () => {
      const inbox = messageInboxDirectory(hub, "prj-0000");
      const first = startThread(inbox, ASK);
      const script = join(parent, "append.mts");
      const source = pathToFileURL(join(CLI_ROOT, "src/orchestrator/message-inbox.ts")).href;
      writeFileSync(
        script,
        [
          'import { existsSync, writeFileSync } from "node:fs";',
          `import { appendMessage, messageInboxDirectory } from ${JSON.stringify(source)};`,
          "const [repo, thread, name, peer, draft] = process.argv.slice(2);",
          'const inbox = messageInboxDirectory(repo, "prj-0000");',
          // 起動の速さの差で順番に書き終わらないよう、両方がそろってから書き始める。
          'writeFileSync(name, "");',
          "while (!existsSync(peer)) await new Promise((done) => setTimeout(done, 1));",
          "for (let index = 0; index < 20; index += 1) {",
          "  appendMessage(inbox, thread, () => ({ ...JSON.parse(draft), body: `${name} ${index}` }));",
          "}",
        ].join("\n"),
      );
      const names = [join(parent, "ready-a"), join(parent, "ready-b")];
      const loader = pathToFileURL(join(CLI_ROOT, "node_modules/tsx/dist/loader.mjs")).href;
      const run = (repo: string, name: string, peer: string): Promise<string> =>
        new Promise((done, fail) => {
          const child = spawn(
            process.execPath,
            ["--import", loader, script, repo, first.thread_id, name, peer, JSON.stringify(ASK)],
            { env: gitEnvironment(), stdio: ["ignore", "ignore", "pipe"] },
          );
          let stderr = "";
          child.stderr.on("data", (chunk) => (stderr += String(chunk)));
          child.on("error", fail);
          child.on("close", (code) => done(`${code} ${stderr}`.trim()));
        });
      expect(
        await Promise.all([run(hub, names[0], names[1]), run(coord, names[1], names[0])]),
      ).toEqual(["0", "0"]);

      const thread = readThread(inbox, first.thread_id)!;
      expect(thread.entries.map(({ seq }) => seq)).toEqual(
        Array.from({ length: 41 }, (_, index) => index + 1),
      );
      const bodies = thread.entries.map(({ message }) =>
        message.state === "ok" ? message.value.body : message.state,
      );
      for (const name of names) {
        expect(bodies.filter((body) => body.startsWith(`${name} `))).toEqual(
          Array.from({ length: 20 }, (_, index) => `${name} ${index}`),
        );
      }
    });

    it("leaves a half-written message for later and appends nothing after it", () => {
      const inbox = messageInboxDirectory(hub, "prj-0000");
      const first = startThread(inbox, ASK);
      const path = join(inbox, "threads", first.thread_id, "0002.json");
      const complete = JSON.stringify({ ...first, id: `${first.thread_id}-0002`, seq: 2 });
      writeFileSync(path, complete.slice(0, 40));

      expect(readThread(inbox, first.thread_id)!.entries[1].message).toEqual({
        state: "unreadable",
      });
      expect(codeOf(() => markMessageRead(inbox, `${first.thread_id}-0002`))).toBe("incomplete");
      expect(codeOf(() => appendMessage(inbox, first.thread_id, () => ASK))).toBe("incomplete");
      expect(readdirSync(join(inbox, "threads", first.thread_id)).sort()).toEqual([
        "0001.json",
        "0002.json",
      ]);

      writeFileSync(path, complete);
      expect(markMessageRead(inbox, `${first.thread_id}-0002`)).toBe(true);
      expect(appendMessage(inbox, first.thread_id, () => ASK).seq).toBe(3);
    });

    it("does not mark a message of an unknown version as read, nor append after it", () => {
      const inbox = messageInboxDirectory(hub, "prj-0000");
      const first = startThread(inbox, ASK);
      const directory = join(inbox, "threads", first.thread_id);
      writeFileSync(join(directory, "0002.json"), JSON.stringify({ v: 2, text: "new" }));

      const entry = readThread(inbox, first.thread_id)!.entries[1];
      expect(entry.message).toEqual({ state: "unknown-version", version: 2 });
      expect(codeOf(() => markMessageRead(inbox, entry.id))).toBe("unknown-version");
      expect(existsSync(join(directory, "0002.read.json"))).toBe(false);
      expect(isReadEntry(readThread(inbox, first.thread_id)!.entries[1])).toBe(false);
      expect(codeOf(() => appendMessage(inbox, first.thread_id, () => ASK))).toBe(
        "unknown-version",
      );
    });

    it("keeps the message file unchanged by reading and closing, and the first closure", () => {
      const inbox = messageInboxDirectory(hub, "prj-0000");
      expect(readInbox(inbox)).toEqual([]);
      const first = startThread(inbox, ASK);
      const path = join(inbox, "threads", first.thread_id, "0001.json");
      const before = readFileSync(path, "utf8");
      expect(markMessageRead(inbox, first.id)).toBe(true);
      const close = (reason: string): boolean =>
        closeThread(inbox, first.thread_id, { closedBy: "prj-0001", reason });
      expect(close("直接聞いた")).toBe(true);
      expect(close("別の理由")).toBe(false);
      expect(readThread(inbox, first.thread_id)!.closed).toMatchObject({
        state: "ok",
        value: { closed_by: "prj-0001", reason: "直接聞いた" },
      });
      expect(codeOf(() => appendMessage(inbox, first.thread_id, () => ASK))).toBe("thread-closed");
      expect(readFileSync(path, "utf8")).toBe(before);

      const other = startThread(inbox, ASK);
      expect(
        codeOf(() => appendMessage(inbox, other.thread_id, () => ({ ...ASK, from: "other" }))),
      ).toBe("invalid-message");
    });

    it("remembers when each orchestrator last looked", () => {
      const inbox = messageInboxDirectory(hub, "prj-0000");
      expect(readInboxSeen(inbox, "coordinator")).toEqual({ state: "missing" });
      recordInboxSeen(inbox, "coordinator", new Date("2027-01-02T00:00:00Z"));
      recordInboxSeen(inbox, "coordinator", new Date("2027-01-02T00:10:00Z"));
      expect(readInboxSeen(messageInboxDirectory(coord, "prj-0000"), "coordinator")).toMatchObject({
        state: "ok",
        value: { seen_at: "2027-01-02T00:10:00.000Z" },
      });
    });
  });

  describe("address", () => {
    it("tells projects with the same id in two repositories apart", () => {
      expect(self(hub, "prj-0001")).toMatchObject({ role: "managed", label: "prj-0001" });
      expect(self(coord, "prj-0001")).toMatchObject({ role: "managed", label: "prj-0001" });
      expect(self(other, "prj-0001")).toMatchObject({ role: "managed", label: "other" });

      // 同じ ID の別のリポジトリだけを管理しているとき、hub の prj-0001 は宛先にならない。
      writeConfig(hub, hubConfig({ coordinator: { manages: ["other"] } }));
      expect(codeOf(() => self(hub, "prj-0001"))).toBe("not-mutual");
      expect(self(other, "prj-0001").label).toBe("other");
    });

    it("lets the coordinator name only the projects it manages", () => {
      const coordinator = self(coord, "prj-0000");
      expect(coordinator).toMatchObject({ role: "coordinator", label: "coordinator" });
      expect(resolveMessageRecipient(coordinator, "prj-0001")).toBe("prj-0001");
      expect(resolveMessageRecipient(coordinator, "other")).toBe("other");
      expect(codeOf(() => resolveMessageRecipient(coordinator))).toBe("recipient-required");
      expect(codeOf(() => resolveMessageRecipient(coordinator, "prj-0002"))).toBe(
        "recipient-not-allowed",
      );
    });

    it("lets a managed project send only to its coordinator", () => {
      const managed = self(other, "prj-0001");
      expect(resolveMessageRecipient(managed)).toBe("coordinator");
      expect(resolveMessageRecipient(managed, "hub")).toBe("coordinator");
      expect(codeOf(() => resolveMessageRecipient(managed, "prj-0001"))).toBe(
        "recipient-not-allowed",
      );
      expect(codeOf(() => resolveMessageRecipient(self(hub, "prj-0001"), "other"))).toBe(
        "recipient-not-allowed",
      );
    });

    it("needs both declarations", () => {
      writeConfig(hub, hubConfig({ managed: {} }));
      writeConfig(other, otherConfig({}));
      const coordinator = self(hub, "prj-0000");
      for (const label of ["prj-0001", "other"]) {
        expect(
          codeOf(() => resolveMessageRecipient(coordinator, label)),
          label,
        ).toBe("not-mutual");
      }
      expect(codeOf(() => self(hub, "prj-0001"))).toBe("not-declared");
      expect(codeOf(() => self(other, "prj-0001"))).toBe("not-declared");

      // other が、同じ ID の別の統括（自分のリポジトリの prj-0000）を指している。
      writeConfig(other, {
        version: 1,
        projects: {
          "prj-0000": { coordinator: { manages: ["prj-0001"], messages: { enabled: true } } },
          "prj-0001": { coordinated_by: { project: "prj-0000" } },
        },
      });
      expect(codeOf(() => resolveMessageRecipient(coordinator, "other"))).toBe("not-mutual");
    });

    it("stays off until the coordinator enables it", () => {
      for (const messages of [undefined, {}, { enabled: false }]) {
        writeConfig(hub, hubConfig({ coordinator: { messages } }));
        for (const [repo, project] of [
          [hub, "prj-0000"],
          [hub, "prj-0001"],
          [other, "prj-0001"],
        ]) {
          expect(codeOf(() => self(repo, project))).toBe("disabled");
        }
      }
      expect(existsSync(join(hub, ".git/specdojo"))).toBe(false);
    });

    it("refuses declarations that do not give one role or one name", () => {
      writeConfig(
        hub,
        hubConfig({
          managed: {
            coordinated_by: { project: "prj-0000" },
            coordinator: { manages: ["prj-0002"], messages: { enabled: true } },
          },
          more: { "prj-0002": {} },
        }),
      );
      expect(codeOf(() => self(hub, "prj-0001"))).toBe("ambiguous");
      expect(codeOf(() => resolveMessageRecipient(self(hub, "prj-0000"), "prj-0001"))).toBe(
        "ambiguous",
      );

      writeConfig(
        hub,
        hubConfig({ coordinator: { manages: ["coordinator"] }, more: { coordinator: {} } }),
      );
      expect(codeOf(() => self(hub, "prj-0000"))).toBe("ambiguous");
    });

    it("reports a repository that is not visible from here", () => {
      const coordinator = self(hub, "prj-0000");
      rmSync(other, { recursive: true, force: true });
      expect(codeOf(() => resolveMessageRecipient(coordinator, "other"))).toBe("unreachable");

      const moved = join(parent, "elsewhere", "repo");
      writeConfig(moved, otherConfig());
      git(moved, "init", "-b", "main");
      expect(codeOf(() => self(moved, "prj-0001"))).toBe("unreachable");
    });
  });
});

/** まだ無い受信箱のパスを、実在する `.git` までの実パスで書き直す（一時ディレクトリの symlink 対策）。 */
function realpathOfExistingParent(path: string): string {
  const marker = "/.git/";
  const normalized = path.replaceAll("\\", "/");
  const index = normalized.indexOf(marker);
  return join(realpathSync(normalized.slice(0, index)), ".git", normalized.slice(index + 6));
}
