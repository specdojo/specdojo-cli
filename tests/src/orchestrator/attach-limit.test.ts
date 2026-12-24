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
  resumeMessage,
  readClaudeLimitScreen,
  type LimitResumeOptions,
} from "../../../src/orchestrator/attach-limit.js";
import {
  MAX_LINE_LENGTH,
  MAX_SCREEN_LINES,
  MAX_UNREAD_SCREENS,
} from "../../../src/orchestrator/attach-limit-record.js";
import {
  AttachStatusRecorder,
  type AttachStatusFile,
} from "../../../src/orchestrator/attach-status.js";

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

const RESUME_MESSAGE = resumeMessage();

describe("LimitResumer", () => {
  it("has a one-line message that only says the limit reset and to continue approved work", () => {
    expect(RESUME_MESSAGE).toBe(
      "[specdojo] 利用上限がリセットされました。承認済みの範囲の作業を続けてください。",
    );
    expect(resumeMessage("en")).toBe(
      "[specdojo] The usage limit has reset. Continue the work that is already approved.",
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

describe("limit record in the status file (PJR-F1WQ)", () => {
  const iso = (ms: number): string => new Date(ms).toISOString();
  /** 記録を状態のファイルに書いた中身。 */
  const written = (limits: LimitResumer, now: number): AttachStatusFile => {
    let content = "";
    const recorder = new AttachStatusRecorder(
      "/s.json",
      { pid: 1, provider: "claude", patternVerifiedVersion: undefined },
      now,
      undefined,
      { write: (_path, text) => void (content = text), remove: () => undefined },
      0,
    );
    recorder.setLimits(limits.record());
    recorder.observe(now, undefined);
    return JSON.parse(content) as AttachStatusFile;
  };

  it("writes the limit, its reset time, the reasons, and the resume, and keeps them afterwards", () => {
    const { limits, show, keep } = driver();
    show(BUSY, HIT - 60_000);
    show(limited(), HIT);
    expect(written(limits, HIT)).toMatchObject({
      usage_limit: {
        line: LIMIT.trim(),
        detected_at: iso(HIT - 3000),
        reset_at: iso(RESET),
        not_resumed: [{ reason: "before-reset", first_at: iso(HIT - 3000), last_at: iso(HIT) }],
        resumed_at: null,
        ended_at: null,
        ended_by: null,
      },
      unread_limit_screens: [],
    });
    const due = RESET + MARGIN;
    keep(limited(), HIT + 20_000, due);
    limits.markBlocked("unknown", due);
    limits.markBlocked("typing", due + 1000);
    limits.markResumed(due + 2000);
    show(BUSY, due + 10_000);
    show(IDLE, due + 60_000);
    const { usage_limit: limit } = written(limits, due + 60_000);
    expect(limit).toMatchObject({
      resumed_at: iso(due + 2000),
      ended_at: iso(due + 2000),
      ended_by: "resumed",
    });
    expect(limit!.not_resumed.map(({ reason }) => reason)).toEqual([
      "before-reset",
      "unknown",
      "typing",
    ]);
  });

  it("writes that the reset time could not be read, and keeps the reason after the user types", () => {
    const { limits, show, type } = driver();
    const unreadable = limited("  ⎿  You've hit your weekly limit · resets tomorrow");
    show(BUSY, HIT - 60_000);
    show(unreadable, HIT);
    type();
    show(unreadable, HIT + 60_000);
    expect(written(limits, HIT + 60_000).usage_limit).toMatchObject({
      line: "⎿  You've hit your weekly limit · resets tomorrow",
      reset_at: null,
      not_resumed: [{ reason: "reset-unreadable" }],
      ended_by: "user-input",
    });
  });

  it("writes that the reset is more than 24 hours away, also after work continued by hand", () => {
    const { limits, show } = driver();
    show(BUSY, HIT - 60_000);
    show(limited("  ⎿  You've hit your weekly limit · resets Mon 12:00am (Asia/Tokyo)"), HIT);
    show(BUSY, HIT + 60_000);
    expect(written(limits, HIT + 60_000).usage_limit).toMatchObject({
      reset_at: iso(at("2026-12-21T00:00:00")),
      not_resumed: [{ reason: "reset-beyond-24h" }],
      resumed_at: null,
      ended_by: "running",
    });
  });

  it("keeps the screen when the words look like a limit but the pattern does not match", () => {
    const { limits, show } = driver();
    show(BUSY, HIT - 60_000);
    const text = "  You've hit your 5-hour limit · resets 3:40pm (Asia/Tokyo)";
    const screen = screenOf(["● 続けます。", text]).replace("❯ ", "❯ recalled draft");
    show(screen, HIT);
    show(screen, HIT + 60_000);
    const status = written(limits, HIT + 60_000);
    expect(status.usage_limit).toBeNull();
    expect(status.unread_limit_screens).toEqual([
      {
        first_seen_at: iso(HIT - 2000),
        last_seen_at: iso(HIT + 60_000),
        screen: ["● 続けます。", text, RULE, "❯", RULE, FOOTER],
      },
    ]);
  });

  it("bounds the kept screens, and keeps none without the words or with an unsent draft", () => {
    const { limits, show } = driver();
    show(IDLE, HIT);
    const view = { state: "idle", keys: 1, submits: 0, drafting: true } as const;
    for (let i = 0; i < 3; i += 1) {
      limits.observe({ ...view, screen: screenOf(["● usage"]) }, HIT + 1000 * i);
    }
    expect(limits.record().unread_limit_screens).toEqual([]);
    for (let i = 0; i < MAX_UNREAD_SCREENS + 3; i += 1) {
      const lines = Array.from({ length: 20 }, () => "x".repeat(1000));
      show(screenOf([...lines, `● limit ${i}`]), HIT + 10_000 * (i + 1));
    }
    const { unread_limit_screens: kept } = limits.record();
    expect(kept).toHaveLength(MAX_UNREAD_SCREENS);
    expect(kept.at(-1)!.screen).toContain(`● limit ${MAX_UNREAD_SCREENS + 2}`);
    for (const { screen } of kept) {
      expect(screen).toHaveLength(MAX_SCREEN_LINES);
      expect(Math.max(...screen.map((line) => line.length))).toBe(MAX_LINE_LENGTH + 1);
    }
  });

  it.each<[string, string, Partial<LimitResumeOptions>, string]>([
    ["the built-in wait", WAITING, {}, "auto-continue"],
    [
      "a cancelled wait",
      screenOf(["● 続けます。", LIMIT, "  ⎿  Automatic continue cancelled"]),
      {},
      "cancelled",
    ],
    ["a turned-off resume", limited(), { resume: false }, "disabled"],
    ["the cap", limited(), { maxResumes: 0 }, "max-resumes"],
  ])("writes the reason for %s", (_name, screen, options, reason) => {
    const { limits, show } = driver(options);
    show(BUSY, HIT - 60_000);
    show(screen, HIT);
    expect(limits.record().usage_limit?.not_resumed).toMatchObject([{ reason }]);
  });

  it("writes an old notice of a resumed conversation and a menu that hides the prompt", () => {
    const old = driver();
    old.show(limited(), HIT);
    expect(old.limits.record().usage_limit?.not_resumed).toMatchObject([{ reason: "old-notice" }]);

    const menu = driver();
    menu.show(BUSY, HIT - 60_000);
    menu.show(limited(), HIT);
    menu.keep(MENU, HIT + 20_000, RESET + MARGIN);
    expect(menu.limits.record().usage_limit?.not_resumed.at(-1)?.reason).toBe("prompt-hidden");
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
