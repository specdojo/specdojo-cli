import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  CommitRollback,
  CommitRolledBackError,
  hookFindings,
  rollBackFailedCommit,
} from "../../../src/shared/commit-rollback.js";
import { gitOutput } from "../../../src/shared/git.js";

describe("hookFindings", () => {
  it("lefthook の枠と色を外し、ファイル・行・規則の行を選ぶ", () => {
    expect(
      hookFindings(
        "┃  markdown ❯\n\n\u001b[31mdocs/a.md:12:5 error MD034/no-bare-urls Bare URL used\u001b[0m\nexit status 1\n",
      ),
    ).toEqual(["docs/a.md:12:5 error MD034/no-bare-urls Bare URL used"]);
  });

  it("指摘が多いときは件数で切り詰め、印の無い出力は末尾を返す", () => {
    const many = Array.from({ length: 25 }, (_, index) => `a.md:${index + 1} MD034`).join("\n");
    expect(hookFindings(many)).toHaveLength(21);
    expect(hookFindings(many).at(-1)).toBe("... and 5 more");
    expect(hookFindings("rejected by policy\n")).toEqual(["rejected by policy"]);
  });
});

describe("CommitRollback", () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "specdojo-commit-rollback-"));
    gitOutput(root, ["init"]);
    writeFileSync(join(root, "ticket.md"), "before\n");
    gitOutput(root, ["add", "."]);
    gitOutput(root, ["commit", "-m", "test: initial"]);
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("後から別の commit が積まれたら何も戻さず、ファイルと直し方を示す", () => {
    const rollback = new CommitRollback(root);
    rollback.capture(["ticket.md"]);
    writeFileSync(join(root, "ticket.md"), "after\n");
    rollback.beforeCommit();
    gitOutput(root, ["commit", "-am", "test: ours"]);
    rollback.afterCommit();
    gitOutput(root, ["commit", "--allow-empty", "-m", "test: theirs"]);
    const head = gitOutput(root, ["rev-parse", "HEAD"]);

    const error = rollBackFailedCommit(rollback, "Register commit failed", new Error("boom"));

    expect(error).not.toBeInstanceOf(CommitRolledBackError);
    expect(error.message).toContain("could not be rolled back");
    expect(error.message).toContain("ticket.md");
    expect(error.message).toContain("git restore --staged --worktree");
    expect(gitOutput(root, ["rev-parse", "HEAD"])).toBe(head);
    expect(readFileSync(join(root, "ticket.md"), "utf8")).toBe("after\n");
  });
});
