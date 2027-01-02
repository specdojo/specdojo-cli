import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  appendMessage,
  isReadEntry,
  markMessageRead,
  MessageInboxError,
  parseMessageId,
  readThread,
  startThread,
  type MessageDraft,
} from "../../../src/orchestrator/message-inbox.js";

// hard link の使えない場所を再現するため、linkSync だけを差し替えられるようにする。
vi.mock("node:fs", async (importOriginal) => {
  const original = await importOriginal<typeof fs>();
  return { ...original, linkSync: vi.fn(original.linkSync) };
});

const ASK: MessageDraft = {
  kind: "ask",
  from: "prj-0001",
  to: "coordinator",
  expires_at: "2027-01-02T01:00:00Z",
  body: "どちらにしますか",
};

function codeOf(run: () => unknown): string | undefined {
  try {
    run();
  } catch (error) {
    return error instanceof MessageInboxError ? error.code : String(error);
  }
  return undefined;
}

describe("message inbox (PJR-8WQ9)", () => {
  let parent: string;
  let inbox: string;

  beforeEach(() => {
    parent = fs.mkdtempSync(join(tmpdir(), "specdojo-message-inbox-"));
    inbox = join(parent, "specdojo/messages/v1/prj-0000");
  });

  afterEach(() => {
    vi.mocked(fs.linkSync).mockReset();
    fs.rmSync(parent, { recursive: true, force: true });
  });

  it("rejects ids that could leave the inbox", () => {
    for (const id of ["../../x-0001", "msg-7k2m9x4p", "msg-7k2m9x4p-0000", "msg-7k2m9x4p-00001"]) {
      expect(
        codeOf(() => parseMessageId(id)),
        id,
      ).toBe("invalid-id");
    }
    expect(codeOf(() => readThread(inbox, "../seen"))).toBe("invalid-id");
    expect(parseMessageId("msg-7k2m9x4p-0012")).toEqual({ threadId: "msg-7k2m9x4p", seq: 12 });
  });

  it("writes nothing for a message whose shape is wrong", () => {
    const wrong: MessageDraft[] = [
      { ...ASK, to: "prj-0002" },
      { ...ASK, from: "coordinator" },
      { ...ASK, expires_at: undefined },
      { ...ASK, expires_at: "2027-01-02T10:00:00+09:00" },
      { ...ASK, outcome: "answered" },
      { ...ASK, kind: "reply", reply_to: "msg-7k2m9x4p-0001", outcome: "answered" },
    ];
    for (const draft of wrong) {
      expect(
        codeOf(() => startThread(inbox, draft)),
        JSON.stringify(draft),
      ).toBe("invalid-message");
    }
    expect(fs.existsSync(inbox)).toBe(false);
  });

  it("keeps only the defined fields, so paths and process ids do not enter a message", () => {
    const extra = { ...ASK, pid: 42, cwd: "/workspaces/x" };
    const message = startThread(inbox, extra, new Date("2027-01-02T00:30:00Z"));
    const file = join(inbox, "threads", message.thread_id, "0001.json");
    expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual({
      v: 1,
      id: `${message.thread_id}-0001`,
      thread_id: message.thread_id,
      seq: 1,
      ...ASK,
      sent_at: "2027-01-02T00:30:00.000Z",
    });
  });

  it("falls back to exclusive creation without hard links and keeps the first message", () => {
    vi.mocked(fs.linkSync).mockImplementation(() => {
      throw Object.assign(new Error("not supported"), { code: "EPERM" });
    });
    const first = startThread(inbox, ASK);
    let builds = 0;
    const late = appendMessage(inbox, first.thread_id, () => {
      builds += 1;
      if (builds === 1) appendMessage(inbox, first.thread_id, () => ({ ...ASK, body: "先" }));
      return { ...ASK, body: "後" };
    });
    expect(builds).toBe(2);
    expect(late.seq).toBe(3);
    const thread = readThread(inbox, first.thread_id)!;
    expect(
      thread.entries.map(({ message }) => message.state === "ok" && message.value.body),
    ).toEqual([ASK.body, "先", "後"]);
    const directory = join(inbox, "threads", first.thread_id);
    expect(fs.readdirSync(directory).sort()).toEqual(["0001.json", "0002.json", "0003.json"]);
    if (process.platform !== "win32") {
      expect(fs.statSync(join(directory, "0003.json")).mode & 0o777).toBe(0o600);
    }
  });

  it("replaces a read mark that was left half written", () => {
    const first = startThread(inbox, ASK);
    const mark = join(inbox, "threads", first.thread_id, "0001.read.json");
    fs.writeFileSync(mark, '{"v":1,');
    expect(isReadEntry(readThread(inbox, first.thread_id)!.entries[0])).toBe(false);
    expect(markMessageRead(inbox, first.id)).toBe(true);
    expect(isReadEntry(readThread(inbox, first.thread_id)!.entries[0])).toBe(true);
    expect(markMessageRead(inbox, first.id)).toBe(false);
  });
});
