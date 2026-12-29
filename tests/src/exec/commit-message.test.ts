import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  execEventsCommitMessage,
  scheduleTaskLabeler,
  taskCommitLabel,
  taskCommitSubject,
} from "../../../src/exec/commit-message.js";
import type { ExecEventType } from "../../../src/exec/types.js";
import {
  freeTextBodyLines,
  REGISTER_COMMIT_LINE_MAX,
} from "../../../src/register/commit-message.js";

// PJR-FF88: schedule のイベントの commit の題名から、どのタスクが、どうなったかが分かること。

const TASK = "T-DOCS-br-index-040";

function subjectOf(message: string): string {
  return message.split("\n")[0]!;
}

describe("taskCommitLabel", () => {
  it.each([
    [
      "adds the deliverable to a name shared by many tasks",
      { id: TASK, name: "レビュー", artifact_name: "業務ルール", local_id: "br-index" },
      "レビュー（業務ルール）",
    ],
    [
      "does not repeat a deliverable that the name already says",
      { id: TASK, name: "業務ルールのレビュー", artifact_name: "業務ルール" },
      "業務ルールのレビュー",
    ],
    [
      "uses the local ID when the catalog has no name",
      { id: TASK, name: "レビュー", local_id: "br-index" },
      "レビュー（br-index）",
    ],
    [
      "lists the targets of a cross-deliverable task",
      { id: TASK, name: "整合", target_local_ids: ["a", "b"] },
      "整合（a, b）",
    ],
    [
      "uses the deliverable without a name",
      { id: TASK, artifact_name: "業務ルール" },
      "業務ルール",
    ],
    ["falls back to the ID", { id: TASK, name: "  " }, TASK],
  ])("%s", (_, task, expected) => {
    expect(taskCommitLabel(task, "ja")).toBe(expected);
  });

  it("follows the output locale", () => {
    const task = { id: TASK, name: "Review", artifact_name: "Business rules" };
    expect(taskCommitLabel(task, "en")).toBe("Review (Business rules)");
  });
});

describe("scheduleTaskLabeler", () => {
  let directory = "";
  afterEach(() => rmSync(directory, { recursive: true, force: true }));

  it("reads the task name from the schedule and falls back to the ID", () => {
    directory = mkdtempSync(join(tmpdir(), "specdojo-commit-message-"));
    writeFileSync(
      join(directory, "sch-track-docs.yaml"),
      `kind: track\ntrack: docs\ntasks:\n  - id: ${TASK}\n    name: Review\n    local_id: br\n`,
    );
    const labelOf = scheduleTaskLabeler(directory, "en");
    expect(labelOf(TASK)).toBe("Review (br)");
    expect(labelOf("T-GONE-010")).toBe("T-GONE-010");
  });

  it("does not throw when the schedule cannot be read", () => {
    directory = mkdtempSync(join(tmpdir(), "specdojo-commit-message-"));
    writeFileSync(join(directory, "sch-track-docs.yaml"), "kind: unknown\n");
    expect(scheduleTaskLabeler(directory)(TASK)).toBe(TASK);
  });
});

describe("execEventsCommitMessage", () => {
  it.each<[ExecEventType, string, string]>([
    ["claim", "着手", "started"],
    ["block", "中断", "blocked"],
    ["unblock", "再開", "resumed"],
    ["complete", "完了", "completed"],
    ["reopen", "差し戻し", "reopened"],
    ["release", "着手の取り下げ", "released"],
    ["cancel", "中止", "cancelled"],
    ["note", "補足", "note"],
    ["link", "関連付け", "linked"],
    ["estimate", "見積り", "estimated"],
  ])("says what happened to the task for %s", (type, ja, en) => {
    const events = [{ taskId: TASK, type, label: "Review" }];
    expect(execEventsCommitMessage({ events, projectId: "prj-0001", locale: "ja" })).toBe(
      `docs(exec ${TASK}): ${ja}: Review\n\nExec-Event: ${type}\nRefs: prj-0001:${TASK}`,
    );
    expect(subjectOf(execEventsCommitMessage({ events, locale: "en" }))).toBe(
      `docs(exec ${TASK}): ${en}: Review`,
    );
  });

  it("leads with the last event of one task and keeps every event in the body", () => {
    const message = execEventsCommitMessage({
      events: [
        { taskId: TASK, type: "claim", label: "Review" },
        { taskId: TASK, type: "block", label: "Review" },
      ],
    });
    expect(message).toBe(
      `docs(exec ${TASK}): 中断: Review\n\nExec-Event: claim\nExec-Event: block\nRefs: ${TASK}`,
    );
  });

  it("groups several tasks by where they ended up and lists each in the body", () => {
    const message = execEventsCommitMessage({
      projectId: "p",
      events: [
        { taskId: "T-A", type: "unblock", label: "Alpha" },
        { taskId: "T-B", type: "block", label: "Beta" },
        { taskId: "T-C", type: "complete", label: "Gamma" },
        { taskId: "T-A", type: "complete", label: "Alpha" },
      ],
    });
    expect(message.split("\n")).toEqual([
      "docs(exec): 完了: Alpha、Gamma / 中断: Beta",
      "",
      "- 完了: Alpha (T-A)",
      "- 中断: Beta (T-B)",
      "- 完了: Gamma (T-C)",
      "",
      "Exec-Event: unblock",
      "Exec-Event: block",
      "Exec-Event: complete",
      "Refs: p:T-A",
      "Refs: p:T-B",
      "Refs: p:T-C",
    ]);
  });

  it("cuts long names to the line limit without splitting a surrogate pair", () => {
    const label = `${"長".repeat(80)}${"😀".repeat(40)}`;
    const one = execEventsCommitMessage({ events: [{ taskId: TASK, type: "claim", label }] });
    const many = execEventsCommitMessage({
      events: [
        { taskId: TASK, type: "claim", label },
        { taskId: "T-B", type: "claim", label },
      ],
    });
    expect(subjectOf(one).endsWith("…")).toBe(true);
    for (const line of [...one.split("\n"), ...many.split("\n")]) {
      expect(line.length).toBeLessThanOrEqual(REGISTER_COMMIT_LINE_MAX);
      expect(line).not.toMatch(/[\ud800-\udbff](?![\udc00-\udfff])/);
    }
    expect(many).toContain(`(${TASK})`);
  });

  it("rejects an empty record", () => {
    expect(() => execEventsCommitMessage({ events: [] })).toThrow("no exec event");
  });
});

describe("related commit text", () => {
  it("keeps the subject on one line", () => {
    expect(taskCommitSubject("exec(T-A): ", " a\n  b ")).toBe("exec(T-A): a b");
  });

  it("drops the event marker from free text", () => {
    expect(freeTextBodyLines("done\nExec-Event: complete\nnext")).toEqual(["done", "next"]);
  });
});
