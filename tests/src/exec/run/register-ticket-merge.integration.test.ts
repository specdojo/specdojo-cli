import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mergeRegisterTicketEdits } from "../../../../src/exec/run/register-state.js";

// PJR-XQHG: 再開の前の同期で、worktree の未 commit の個票を取り込み後の個票と合わせる。
// git merge-file を起動するため統合テストに置く。

const TICKET_REL = "docs/ja/projects/test/controls/project-register/pjr-ab12-sample.md";

function ticket(status: string, blockReason: string | null, input: string, result: string): string {
  return [
    "---",
    "specdojo:",
    "  id: test:pjr-ab12-sample",
    "  type: project",
    "  status: draft",
    "  item_type: issue",
    `  item_status: ${status}`,
    "  priority: medium",
    "  owner: DEV",
    '  registered_at: "2026-11-16T00:00:00Z"',
    "  due_on: null",
    ...(blockReason ? [`  block_reason: ${blockReason}`] : []),
    "---",
    "",
    "# PJR-AB12 sample",
    "",
    "## 1. 入力",
    "",
    input,
    "",
    "## 2. 完了条件",
    "",
    "- 条件 1。",
    "- 条件 2。",
    "- 条件 3。",
    "",
    "## 3. 対応結果",
    "",
    result,
    "",
  ].join("\n");
}

describe("mergeRegisterTicketEdits", () => {
  let cwd: string;

  beforeEach(() => {
    cwd = mkdtempSync(path.join(tmpdir(), "specdojo-ticket-merge-"));
  });

  afterEach(() => {
    rmSync(cwd, { recursive: true, force: true });
  });

  it("keeps the executor response and the target note with the target lifecycle", () => {
    const actual = mergeRegisterTicketEdits({
      cwd,
      ticketRelPath: TICKET_REL,
      base: ticket("open", null, "- 入力 1。", "-"),
      head: ticket("waiting", "reporter failed", "- 入力 1。\n- 再開の注意。", "-"),
      worktree: ticket("in-progress", null, "- 入力 1。", "- executor の対応結果。"),
    });

    expect(actual).toBe(
      ticket("waiting", "reporter failed", "- 入力 1。\n- 再開の注意。", "- executor の対応結果。"),
    );
  });

  it("throws with the ticket and the next action when both sides changed the same lines", () => {
    expect(() =>
      mergeRegisterTicketEdits({
        cwd,
        ticketRelPath: TICKET_REL,
        base: ticket("open", null, "- 入力 1。", "-"),
        head: ticket("waiting", "reporter failed", "- 入力 1。", "- 登録簿へ移した記録。"),
        worktree: ticket("in-progress", null, "- 入力 1。", "- executor の対応結果。"),
      }),
    ).toThrow(
      `register ticket edits in the worktree conflict with the integration target: ${TICKET_REL}; ` +
        "merge the ticket by hand in the worktree and resume again",
    );
  });

  it("takes the worktree body with the target lifecycle when the original HEAD has no ticket", () => {
    const actual = mergeRegisterTicketEdits({
      cwd,
      ticketRelPath: TICKET_REL,
      base: undefined,
      head: ticket("waiting", "reporter failed", "- 入力 1。", "-"),
      worktree: ticket("in-progress", null, "- 入力 1。", "- executor の対応結果。"),
    });

    expect(actual).toBe(
      ticket("waiting", "reporter failed", "- 入力 1。", "- executor の対応結果。"),
    );
  });
});
