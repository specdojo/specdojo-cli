import { describe, expect, it } from "vitest";
import {
  defaultRegisterCommitMessage,
  registerCommitMessageFromParagraphs,
} from "../../../src/register/register.js";
import { formatProductCommitBody } from "../../../src/exec/register-product-message.js";
import {
  formatCommitSummary,
  hasRegisterEventTrailer,
  registerEventMessage,
  registerEventSubject,
} from "../../../src/register/commit-message.js";

describe("defaultRegisterCommitMessage", () => {
  it("keeps the command subject for commands that are not transitions", () => {
    expect(defaultRegisterCommitMessage("rename", [{ id: "PJR-AAAA", title: "題名  A" }])).toBe(
      "docs(register PJR-AAAA): rename 題名 A",
    );
    // 変わった名前が分からない update も同じ形にする。
    expect(defaultRegisterCommitMessage("update", [{ id: "PJR-AAAA", title: "題名 A" }])).toBe(
      "docs(register PJR-AAAA): update 題名 A",
    );
  });

  it.each([
    ["ja", "docs(register PJR-AAAA): 完了条件・作業内容を更新: 題名 A"],
    ["en", "docs(register PJR-AAAA): updated 完了条件, 作業内容: 題名 A"],
  ] as const)("names what an update changed before the item title in %s", (locale, subject) => {
    const results = [{ id: "PJR-AAAA", title: "題名  A", changed: ["完了条件", "作業内容"] }];

    expect(defaultRegisterCommitMessage("update", results, { locale })).toBe(subject);
  });

  it("cuts a long item title and keeps what an update changed", () => {
    const subject = defaultRegisterCommitMessage("update", [
      { id: "PJR-AAAA", title: "長い題名".repeat(40), changed: ["完了条件", "優先度"] },
    ]);

    expect(subject).toHaveLength(100);
    expect(subject.startsWith("docs(register PJR-AAAA): 完了条件・優先度を更新: 長い題名")).toBe(
      true,
    );
    expect(subject.endsWith("…")).toBe(true);
  });

  it.each([
    ["ja", /: 章0・.+ほか\d+件を更新: 長い題名/],
    ["en", /: updated 章0, .+ and \d+ more: 長い題名/],
  ] as const)("counts the names that do not fit in %s", (locale, pattern) => {
    const changed = Array.from({ length: 30 }, (_, index) => `章${index}`);
    const subject = defaultRegisterCommitMessage(
      "update",
      [{ id: "PJR-AAAA", title: "長い題名".repeat(40), changed }],
      { locale },
    );

    expect(subject.length).toBeLessThanOrEqual(100);
    expect(subject).toMatch(pattern);
  });

  it.each([
    [["長".repeat(120)], /: 長+…を更新: 題名 A$/],
    [["長".repeat(120), "担当"], /: 長+…ほか1件を更新: 題名 A$/],
  ])("cuts a name that does not fit by itself", (changed, pattern) => {
    const subject = defaultRegisterCommitMessage("update", [
      { id: "PJR-AAAA", title: "題名 A", changed },
    ]);

    expect(subject.length).toBeLessThanOrEqual(100);
    expect(subject).toMatch(pattern);
  });

  it("names every change of a batch once and keeps at least two IDs", () => {
    const changed = Array.from({ length: 30 }, (_, index) => `章${index}`);
    const results = Array.from({ length: 12 }, (_, index) => ({
      id: `PJR-${String(index).padStart(4, "0")}`,
      title: "題名",
      changed,
    }));

    const [subject] = defaultRegisterCommitMessage("update", results).split("\n");
    const [short] = defaultRegisterCommitMessage("update", [
      { id: "PJR-AAAA", title: "A", changed: ["担当"] },
      { id: "PJR-BBBB", title: "B", changed: ["担当", "期限"] },
    ]).split("\n");

    expect(subject!.length).toBeLessThanOrEqual(100);
    expect(subject).toContain("件を更新: PJR-0000, PJR-0001");
    expect(short).toBe("docs(register): 担当・期限を更新: PJR-AAAA, PJR-BBBB");
  });

  // PJR-797D: 遷移の題名は起きたことを書き、本文に状態の変化・理由・Refs を入れる。
  it("states what happened in the subject of a transition and explains it in the body", () => {
    const actual = defaultRegisterCommitMessage(
      "close",
      [
        {
          id: "PJR-AAAA",
          title: "題名  A",
          transition: { from: "review", to: "done", reason: "完了条件を確かめた" },
        },
      ],
      { projectId: "prj-0001" },
    );

    expect(actual).toBe(
      [
        "docs(register PJR-AAAA): 完了: 題名 A",
        "",
        "Status: review → done",
        "Reason: 完了条件を確かめた",
        "Register-Event: close",
        "Refs: prj-0001:PJR-AAAA",
      ].join("\n"),
    );
  });

  it.each([
    ["start", "in-progress", "ja", "docs(register PJR-AAAA): 着手: 題名 A"],
    ["review", "review", "ja", "docs(register PJR-AAAA): 確認待ち: 題名 A"],
    ["wait", "waiting", "ja", "docs(register PJR-AAAA): 待ち: 題名 A"],
    ["close", "done", "ja", "docs(register PJR-AAAA): 完了: 題名 A"],
    ["close", "decided", "ja", "docs(register PJR-AAAA): 決定: 題名 A"],
    ["reject", "rejected", "ja", "docs(register PJR-AAAA): 却下: 題名 A"],
    ["defer", "deferred", "ja", "docs(register PJR-AAAA): 見送り: 題名 A"],
    ["reopen", "open", "ja", "docs(register PJR-AAAA): 再開: 題名 A"],
    ["start", "in-progress", "en", "docs(register PJR-AAAA): started: 題名 A"],
    ["review", "review", "en", "docs(register PJR-AAAA): ready for review: 題名 A"],
    ["wait", "waiting", "en", "docs(register PJR-AAAA): on hold: 題名 A"],
    ["close", "done", "en", "docs(register PJR-AAAA): closed: 題名 A"],
    ["close", "decided", "en", "docs(register PJR-AAAA): decided: 題名 A"],
    ["reject", "rejected", "en", "docs(register PJR-AAAA): rejected: 題名 A"],
    ["defer", "deferred", "en", "docs(register PJR-AAAA): deferred: 題名 A"],
    ["reopen", "open", "en", "docs(register PJR-AAAA): reopened: 題名 A"],
  ] as const)("writes the %s subject (to %s) in %s", (command, to, locale, subject) => {
    const actual = defaultRegisterCommitMessage(
      command,
      [{ id: "PJR-AAAA", title: "題名 A", transition: { from: "open", to } }],
      { projectId: "prj-0001", locale },
    );

    expect(actual.split("\n")[0]).toBe(subject);
    // close as decided も、記録する出来事は close のままにする。
    expect(actual).toContain(`Register-Event: ${command}`);
    expect(actual.endsWith("Refs: prj-0001:PJR-AAAA")).toBe(true);
  });

  it("lists every ID in the subject and one ID and title per body line for a batch", () => {
    const actual = defaultRegisterCommitMessage(
      "close",
      [
        { id: "PJR-AAAA", title: "題名 A" },
        { id: "PJR-BBBB", title: "題名 B" },
      ],
      { projectId: "prj-0001" },
    );

    expect(actual).toBe(
      [
        "docs(register): close PJR-AAAA, PJR-BBBB",
        "",
        "- PJR-AAAA: 題名 A",
        "- PJR-BBBB: 題名 B",
        "",
        "Register-Event: close",
        "Refs: prj-0001:PJR-AAAA",
        "Refs: prj-0001:PJR-BBBB",
      ].join("\n"),
    );
  });

  it("truncates the subject and each body line to 100 characters", () => {
    const results = Array.from({ length: 12 }, (_, index) => ({
      id: `PJR-${String(index).padStart(4, "0")}`,
      title: "x".repeat(120),
    }));

    const lines = defaultRegisterCommitMessage("update", results).split("\n");

    expect(lines.every((line) => line.length <= 100)).toBe(true);
    expect(lines[0]!.endsWith("…")).toBe(true);
    expect(lines).toHaveLength(14);
  });
});

describe("register event messages (PJR-797D)", () => {
  it.each([
    ["ja", "docs(register PJR-AAAA): 実行して確認待ち: 長い題名"],
    ["en", "docs(register PJR-AAAA): ran, ready for review: 長い題名"],
  ] as const)("leads with what happened and cuts a long title at its end in %s", (locale, head) => {
    const subject = registerEventSubject({
      id: "PJR-AAAA",
      title: "長い題名".repeat(40),
      event: "run-review",
      locale,
    });

    expect(subject).toHaveLength(100);
    expect(subject.startsWith(head)).toBe(true);
    expect(subject.endsWith("…")).toBe(true);
  });

  it("names the item by its ID when the title is empty", () => {
    expect(registerEventSubject({ id: "PJR-AAAA", title: " ", event: "start" })).toBe(
      "docs(register PJR-AAAA): 着手: PJR-AAAA",
    );
  });

  it("puts a summary before the status, the event, and Refs in the run message", () => {
    const message = registerEventMessage({
      type: "exec",
      projectId: "prj-0001",
      id: "PJR-AAAA",
      title: "題名 A",
      event: "run-wait",
      reason: "integrate failed:\n  hook rejected",
      summary: `要約 1 行目\n\n${"word ".repeat(40)}\nRefs: prj-9999:PJR-ZZZZ`,
    });
    const lines = message.split("\n");

    expect(lines[0]).toBe("exec(register PJR-AAAA): 実行が停止: 題名 A");
    expect(lines.every((line) => line.length <= 100)).toBe(true);
    expect(message).toContain("要約 1 行目");
    expect(message).not.toContain("PJR-ZZZZ");
    expect(lines.slice(-3)).toEqual([
      "Reason: integrate failed: hook rejected",
      "Register-Event: wait",
      "Refs: prj-0001:PJR-AAAA",
    ]);
  });

  it("caps a long summary so the body stays a summary", () => {
    const summary = formatCommitSummary(
      Array.from({ length: 80 }, () => "行".repeat(60)).join("\n"),
    );

    expect(summary.length).toBeLessThanOrEqual(1200);
    expect(summary.endsWith("…")).toBe(true);
    expect(formatCommitSummary(undefined)).toBe("");
  });

  it("recognizes a bookkeeping commit by its body marker", () => {
    expect(hasRegisterEventTrailer("Status: open → review\nRegister-Event: review\n")).toBe(true);
    expect(hasRegisterEventTrailer("Transition: start → review\nRefs: prj-0001:PJR-A")).toBe(false);
  });
});

// PJR-SQKP（PJR-N12P の F4、PJR-Y2X5 の A-2）: 自由な文から runner の行を作れない。記帳の要約と
// プロダクトの commit の本文は、同じ関数を通す。
describe("free text cannot form runner lines (PJR-SQKP)", () => {
  const KEYS = [
    "Refs",
    "Register-Event",
    "Integrated-Exec-Commit",
    "Folded-Exec-Commits",
    "Transition",
    "Status",
    "Reason",
    "Executor",
    "Reporter",
  ];
  const RUNNER_LINE = new RegExp(`^\\s*(?:${KEYS.join("|")})\\s*:`, "iu");
  const formatters = [
    ["register summary", (text: string) => formatCommitSummary(text)],
    ["product body", (text: string) => formatProductCommitBody(text)],
  ] as const;
  const squeezed = (text: string): string => text.replace(/\s+/gu, "");

  it.each(formatters.flatMap(([name, format]) => KEYS.map((key) => [name, key, format] as const)))(
    "%s: wrapping never starts a line with %s",
    (_name, key, format) => {
      // 監査の再現: 折り返しの位置が語の直前に来ると、続きの行が runner の行になっていた。
      for (let width = 90; width <= 101; width += 1) {
        for (const prefix of ["", "- ", "1. "]) {
          const text = `${prefix}${"x".repeat(width - prefix.length)} ${key}: value-1234`;
          const lines = format(text).split("\n");
          expect(lines.filter((line) => RUNNER_LINE.test(line))).toEqual([]);
          expect(lines.every((line) => line.length <= 100)).toBe(true);
          // 文の途中の語は消さない。
          expect(squeezed(lines.join("\n"))).toBe(squeezed(text));
        }
      }
      const japanese = `${"あ".repeat(100)}${key}: 値`;
      expect(
        format(japanese)
          .split("\n")
          .some((line) => RUNNER_LINE.test(line)),
      ).toBe(false);
    },
  );

  it.each(formatters)("%s: drops machine-read lines and lists the labels", (_name, format) => {
    const text = [
      "要約。",
      "Refs: other:PJR-ZZZZ",
      "  refs : other:PJR-ZZZZ",
      "Register-Event: close",
      "Integrated-Exec-Commit: 0123",
      "Folded-Exec-Commits: x",
      "Reason: 遅かったため。",
      "status: done",
      "See Refs: in the guide.",
    ].join("\n");

    expect(format(text).split("\n")).toEqual([
      "要約。",
      "- Reason: 遅かったため。",
      "- status: done",
      "See Refs: in the guide.",
    ]);
  });

  it("does not turn a quoted event into a bookkeeping commit", () => {
    const message = `feat: x\n\n${formatProductCommitBody(`${"x".repeat(99)} Register-Event: close`)}`;

    expect(hasRegisterEventTrailer(message)).toBe(false);
  });
});

describe("registerCommitMessageFromParagraphs", () => {
  it("joins repeated -m values as paragraphs like git commit -m", () => {
    const actual = registerCommitMessageFromParagraphs([
      "docs(register PJR-AAAA): close",
      "本文\n\nCo-Authored-By: A <a@example.com>",
    ]);

    expect(actual).toBe(
      "docs(register PJR-AAAA): close\n\n本文\n\nCo-Authored-By: A <a@example.com>",
    );
  });

  it("returns undefined when every value is blank so the default message is used", () => {
    expect(registerCommitMessageFromParagraphs(["  ", ""])).toBeUndefined();
    expect(registerCommitMessageFromParagraphs(undefined)).toBeUndefined();
  });

  it("replaces {id} with the actual item ID in every paragraph", () => {
    const actual = registerCommitMessageFromParagraphs(
      ["docs(register {id}): add", "Refs: {id}"],
      "PJR-RBET",
    );

    expect(actual).toBe("docs(register PJR-RBET): add\n\nRefs: PJR-RBET");
  });

  it("keeps {id} untouched when no actual ID is given", () => {
    expect(registerCommitMessageFromParagraphs(["Refs: {id}"])).toBe("Refs: {id}");
  });
});
