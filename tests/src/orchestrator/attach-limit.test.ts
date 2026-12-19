import { describe, expect, it } from "vitest";
import {
  IDLE_SCREEN_PATTERNS,
  InputTracker,
  classifyScreen,
  type DetectorView,
} from "../../../src/orchestrator/attach-idle.js";
import {
  DEFAULT_LIMIT_RESUME,
  LIMIT_SCREEN_READERS,
  LimitResumer,
  RESUME_MESSAGE,
  readClaudeLimitScreen,
  type LimitResumeOptions,
} from "../../../src/orchestrator/attach-limit.js";

const RULE = "─".repeat(40);
const FOOTER = "  ? · shift+tab to cycle";
/** 会話の行と、入力欄の下の行から画面の末尾を作る。 */
const screenOf = (conversation: string[], below: string[] = [FOOTER]): string =>
  [...conversation, RULE, "❯ ", RULE, ...below].join("\n");

const LIMIT = "  ⎿  You've hit your 5-hour limit · resets 3:40pm (Asia/Tokyo)";
const HINT = "     /upgrade to increase your usage limit.";
const limited = (line = LIMIT): string => screenOf(["● 続けます。", line, HINT]);
const IDLE = screenOf(["● 終わりました。"]);
const BUSY = screenOf(["● 続けます。"], ["  shift+tab to cycle · esc to interrupt"]);
const WAITING = screenOf(
  ["● 続けます。", LIMIT],
  [
    "  Usage limit reached · limit resets 3:40pm",
    "  Continuing automatically at 3:40pm · esc to cancel",
  ],
);
const MENU = ["What do you want to do?", "❯ 1. Stop and wait", "  Enter to confirm"].join("\n");

const at = (text: string): number => Date.parse(`${text}+09:00`);
const HIT = at("2026-12-17T14:12:00");
const RESET = at("2026-12-17T15:40:00");
const MARGIN = DEFAULT_LIMIT_RESUME.marginMs;

/** 画面の列を 1 秒ごとに確かめる。時刻は引数で渡し、実際には待たない。 */
function driver(options: Partial<LimitResumeOptions> = {}) {
  const limits = new LimitResumer(readClaudeLimitScreen, { ...DEFAULT_LIMIT_RESUME, ...options });
  let keys = 0;
  let submits = 0;
  const show = (screen: string, now: number): void => {
    const view: DetectorView = {
      screen,
      state: classifyScreen(IDLE_SCREEN_PATTERNS.claude!, screen),
      keys,
      submits,
    };
    for (let i = 3; i >= 0; i -= 1) limits.observe(view, now - i * 1000);
  };
  /** スリープとみなされない間隔で、`from` から `to` まで同じ画面を見せ続ける。 */
  const keep = (screen: string, from: number, to: number): void => {
    for (let now = from; now < to; now += 20_000) show(screen, now);
    show(screen, to);
  };
  return {
    limits,
    show,
    keep,
    type: () => void (keys += 1),
    submit: () => {
      keys += 1;
      submits += 1;
    },
  };
}

describe("readClaudeLimitScreen", () => {
  it.each([
    ["You've hit your 5-hour limit · resets 3:40pm (Asia/Tokyo)", "3:40pm"],
    ["You've hit your session limit · resets 3:45pm", "3:45pm"],
    ["You’ve hit your weekly limit · resets Mon 12:00am", "Mon 12:00am"],
    ["You've hit your Opus limit · resets 3:45pm", "3:45pm"],
  ])("reads %s right above the prompt", (text, key) => {
    expect(readClaudeLimitScreen(limited(`  ⎿  ${text}`))).toMatchObject({ key, cancelled: false });
  });

  it("reads the lines of the built-in wait under the prompt", () => {
    const screen = screenOf(
      ["● 続けます。"],
      ["  Usage limit reached · limit resets 3:45pm", "  Continuing shortly · esc to cancel"],
    );
    expect(readClaudeLimitScreen(screen)).toMatchObject({ key: "3:45pm" });
    expect(classifyScreen(IDLE_SCREEN_PATTERNS.claude!, screen)).toBe("confirm");
  });

  it("does not take the same words in the conversation for a limit", () => {
    const text = "You've hit your 5-hour limit · resets 3:40pm (Asia/Tokyo)";
    for (const conversation of [
      ["● 説明します。", `● ${text}`],
      ["● 表示は次のとおりです。", `  ${text}`],
      ["● 表示は次のとおりです。", `  > ${text}`],
      ["● 表示は次のとおりです。", `  「${text}」`],
      ["● 確かめます。", `❯ ${text}`],
      ["● 続けます。", "● Bash(cat log.txt)", `  ⎿  ${text}`],
      ["● 続けます。", `  ⎿  ${text}`, "● ログにこの行がありました。"],
      ["● 表示は次のとおりです。", "  Usage limit reached · limit resets 3:45pm"],
      ["● 残りの枠です。", "  ⎿  You've used 85% of your session limit · resets 3:45pm"],
    ]) {
      expect(readClaudeLimitScreen(screenOf(conversation)), conversation.join("\n")).toBeNull();
    }
  });

  it("cannot read a screen without the prompt", () => {
    expect(readClaudeLimitScreen(MENU)).toBeUndefined();
    expect(readClaudeLimitScreen("")).toBeUndefined();
  });

  it("covers only the provider whose TUI wording is known", () => {
    expect(Object.keys(LIMIT_SCREEN_READERS)).toEqual(["claude"]);
  });
});

describe("LimitResumer", () => {
  it("has a one-line message that only says the limit reset and to continue approved work", () => {
    expect(RESUME_MESSAGE).toBe(
      "[specdojo] 利用上限がリセットされました。承認済みの範囲の作業を続けてください。",
    );
  });

  it("holds until the reset and the margin have passed, then is due once", () => {
    const { limits, show, keep } = driver();
    show(BUSY, HIT - 60_000);
    expect(limits.holding()).toBe(false);
    keep(limited(), HIT, RESET + MARGIN - 1000);
    expect(limits.holding()).toBe(true);
    expect(limits.due(RESET + MARGIN - 1000)).toBeUndefined();
    show(limited(), RESET + MARGIN);
    expect(limits.due(RESET + MARGIN)).toBe(RESUME_MESSAGE);
    limits.markResumed(RESET + MARGIN);
    // 動き出すまでは、変化の通知を続けて入れない。
    expect(limits.holding()).toBe(true);
    // 同じ表示が残っていても、翌日の同じ時刻の上限とは読まない。
    keep(limited(), RESET + MARGIN, RESET + 3_600_000);
    expect(limits.holding()).toBe(false);
    expect(limits.due(RESET + 3_600_000)).toBeUndefined();
  });

  it("does nothing when the session already continued by itself", () => {
    const { limits, show, keep } = driver();
    show(BUSY, HIT - 60_000);
    keep(WAITING, HIT, RESET);
    expect(limits.holding()).toBe(true);
    show(BUSY, RESET + 5000);
    expect(limits.holding()).toBe(false);
    keep(IDLE, RESET + 10_000, RESET + MARGIN + 60_000);
    expect(limits.due(RESET + MARGIN + 60_000)).toBeUndefined();
  });

  it("lets go when the notice is gone after the reset, but not before it", () => {
    const { limits, show, keep } = driver();
    show(BUSY, HIT - 60_000);
    show(limited(), HIT);
    keep(IDLE, HIT + 20_000, RESET);
    expect(limits.holding()).toBe(true);
    keep(IDLE, RESET, RESET + MARGIN);
    expect(limits.holding()).toBe(false);
  });

  it("finds the same limit again when a prompt before the reset hits it", () => {
    const { limits, show, keep } = driver();
    show(BUSY, HIT - 60_000);
    show(limited(), HIT);
    show(BUSY, HIT + 60_000);
    expect(limits.holding()).toBe(false);
    keep(limited(), HIT + 80_000, RESET + MARGIN);
    expect(limits.due(RESET + MARGIN)).toBe(RESUME_MESSAGE);
  });

  it("stops after the cap of consecutive limits, and counts again after the user types", () => {
    const { limits, show, keep, type } = driver({ maxResumes: 2 });
    const hitUntil = (hour: number): string | undefined => {
      const reset = at(`2026-12-17T${hour}:00:00`);
      show(BUSY, reset - 3_600_000 + MARGIN + 30_000);
      const line = `  ⎿  You've hit your session limit · resets ${hour - 12}pm (Asia/Tokyo)`;
      keep(limited(line), reset - 600_000, reset + MARGIN);
      const due = limits.due(reset + MARGIN);
      if (due) limits.markResumed(reset + MARGIN);
      return due;
    };
    expect([13, 14, 15].map(hitUntil)).toEqual([RESUME_MESSAGE, RESUME_MESSAGE, undefined]);
    expect(limits.holding()).toBe(false);
    type();
    expect(hitUntil(16)).toBe(RESUME_MESSAGE);
  });

  it("handles a weekly limit that resets days later", () => {
    const { limits, show, keep } = driver();
    const weekly = limited("  ⎿  You've hit your weekly limit · resets Mon 12:00am (Asia/Tokyo)");
    const reset = at("2026-12-21T00:00:00");
    show(BUSY, HIT - 60_000);
    show(weekly, HIT);
    show(weekly, HIT + 48 * 3_600_000);
    expect(limits.holding()).toBe(true);
    expect(limits.due(HIT + 48 * 3_600_000)).toBeUndefined();
    keep(weekly, reset, reset + MARGIN);
    expect(limits.due(reset + MARGIN)).toBe(RESUME_MESSAGE);
  });

  it("never resumes when the reset time cannot be read", () => {
    const { limits, show, keep, type } = driver();
    const unreadable = limited("  ⎿  You've hit your weekly limit · resets tomorrow");
    show(BUSY, HIT - 60_000);
    keep(unreadable, HIT, HIT + 3_600_000);
    expect(limits.holding()).toBe(true);
    show(unreadable, HIT + 48 * 3_600_000);
    expect(limits.due(HIT + 48 * 3_600_000)).toBeUndefined();
    type();
    show(unreadable, HIT + 48 * 3_600_000 + 5000);
    expect(limits.holding()).toBe(false);
  });

  it("waits for the margin again after the computer slept through the reset", () => {
    const { limits, show } = driver();
    const woke = RESET + 3_600_000;
    show(BUSY, HIT - 60_000);
    show(limited(), HIT);
    show(limited(), woke);
    expect(limits.due(woke)).toBeUndefined();
    for (let now = woke; now <= woke + MARGIN; now += 20_000) show(limited(), now);
    expect(limits.due(woke + MARGIN)).toBe(RESUME_MESSAGE);
  });

  it("does not resume when turned off or when the user cancelled the built-in wait", () => {
    const off = driver({ resume: false });
    off.show(BUSY, HIT - 60_000);
    off.keep(limited(), HIT, RESET);
    expect(off.limits.holding()).toBe(true);
    off.keep(limited(), RESET, RESET + MARGIN);
    expect(off.limits.due(RESET + MARGIN)).toBeUndefined();
    expect(off.limits.holding()).toBe(false);

    const cancelled = driver();
    cancelled.show(BUSY, HIT - 60_000);
    const screen = screenOf(["● 続けます。", LIMIT, "  ⎿  Automatic continue cancelled"]);
    cancelled.keep(screen, HIT, RESET + MARGIN);
    expect(cancelled.limits.due(RESET + MARGIN)).toBeUndefined();
    expect(cancelled.limits.holding()).toBe(false);
  });

  it("ignores an old notice of a resumed conversation until a prompt hits the limit", () => {
    const { limits, show, submit } = driver();
    show(limited(), HIT);
    expect(limits.holding()).toBe(false);
    submit();
    show(limited(), HIT + 5000);
    expect(limits.holding()).toBe(false);
    show(BUSY, HIT + 10_000);
    show(limited(), HIT + 15_000);
    expect(limits.holding()).toBe(true);
  });

  it("stays quiet while a menu hides the prompt", () => {
    const { limits, show, keep } = driver();
    show(BUSY, HIT - 60_000);
    show(limited(), HIT);
    keep(MENU, HIT + 20_000, RESET + MARGIN);
    expect(limits.due(RESET + MARGIN)).toBeUndefined();
    expect(limits.holding()).toBe(true);
  });
});

describe("InputTracker counts for the resume", () => {
  it("counts keys and sent drafts, but not terminal replies", () => {
    const input = new InputTracker();
    input.push("\x1b]11;rgb:0000/0000/0000\x1b\\\x1b[?1;2;4c\x1b[I\x1b[A", 0);
    expect([input.keyCount(), input.submitCount()]).toEqual([0, 0]);
    input.push("\r", 0);
    expect([input.keyCount(), input.submitCount()]).toEqual([1, 0]);
    input.push("ok\r", 0);
    expect([input.keyCount(), input.submitCount()]).toEqual([4, 1]);
    input.push("ok\x1b[13u", 0);
    expect([input.keyCount(), input.submitCount()]).toEqual([7, 2]);
  });
});
