import { describe, expect, it } from "vitest";
import {
  MESSAGE_COALESCE_MS,
  MESSAGE_REMIND_MS,
  MessageNoticeScheduler,
  type MessageSnapshot,
} from "../../../src/orchestrator/attach-messages.js";

const snapshot = (unread: string[], expired: string[] = [], needsReply = 0): MessageSnapshot => ({
  unread: unread.map((id, index) => ({ id, needsReply: index < needsReply })),
  expired,
});

/** 知らせるものがあれば注入したことにし、文を返す。 */
function inject(scheduler: MessageNoticeScheduler, now: number): string | undefined {
  const notice = scheduler.due(now);
  notice?.markSent(now);
  return notice?.text;
}

describe("MessageNoticeScheduler (PJR-K1J6)", () => {
  it("writes one fixed line with the counts and the command only", () => {
    const scheduler = new MessageNoticeScheduler("prj-0001");
    scheduler.observe(snapshot(["a", "b"], [], 1), 0);
    expect(scheduler.due(MESSAGE_COALESCE_MS - 1)).toBeUndefined();
    expect(inject(scheduler, MESSAGE_COALESCE_MS)).toBe(
      "[specdojo] 伝言 2 件（返事の要るもの 1）。読む: specdojo orchestrator message read --project prj-0001",
    );
    scheduler.observe(snapshot([], ["q"]), 10_000);
    expect(inject(scheduler, 10_000)).toBe(
      "[specdojo] 返事が無いまま期限の切れた伝言 1 件。確かめる: specdojo orchestrator message list --project prj-0001",
    );

    const english = new MessageNoticeScheduler("prj-0001", "en");
    english.observe(snapshot(["a"], [], 1), 0);
    expect(inject(english, MESSAGE_COALESCE_MS)).toBe(
      "[specdojo] 1 message (1 to answer). To read: specdojo orchestrator message read --project prj-0001",
    );
  });

  it("notifies each message once, and once more when it stays unread for 30 minutes", () => {
    const scheduler = new MessageNoticeScheduler("prj-0001");
    scheduler.observe(snapshot(["a"]), 0);
    expect(inject(scheduler, 5_000)).toContain("伝言 1 件");
    expect(inject(scheduler, 6_000)).toBeUndefined();

    // 後から届いた伝言の知らせに、知らせた伝言を数え直さない。
    scheduler.observe(snapshot(["a", "b"]), 600_000);
    expect(inject(scheduler, 605_000)).toContain("伝言 1 件");

    expect(inject(scheduler, 5_000 + MESSAGE_REMIND_MS - 1)).toBeUndefined();
    expect(inject(scheduler, 5_000 + MESSAGE_REMIND_MS)).toContain("伝言 1 件");
    expect(inject(scheduler, 605_000 + MESSAGE_REMIND_MS)).toContain("伝言 1 件");
    expect(inject(scheduler, 100 * MESSAGE_REMIND_MS)).toBeUndefined();
  });

  it("drops a message that was read before the notice, and a reminder of a read message", () => {
    const scheduler = new MessageNoticeScheduler("prj-0001");
    scheduler.observe(snapshot(["a"]), 0);
    scheduler.observe(snapshot([]), 5_000);
    expect(scheduler.due(60_000)).toBeUndefined();
    scheduler.observe(snapshot(["b"]), 60_000);
    expect(inject(scheduler, 65_000)).toContain("伝言 1 件");
    scheduler.observe(snapshot([]), 70_000);
    expect(scheduler.due(65_000 + MESSAGE_REMIND_MS)).toBeUndefined();
  });

  it("notifies an expired question once, but not the ones that expired before the start", () => {
    const scheduler = new MessageNoticeScheduler("prj-0001");
    scheduler.observe(snapshot([], ["old"]), 0);
    expect(scheduler.due(60_000)).toBeUndefined();
    scheduler.observe(snapshot([], ["old", "new"]), 60_000);
    expect(inject(scheduler, 60_000)).toContain("期限の切れた伝言 1 件");
    expect(scheduler.due(100 * MESSAGE_REMIND_MS)).toBeUndefined();
  });
});
