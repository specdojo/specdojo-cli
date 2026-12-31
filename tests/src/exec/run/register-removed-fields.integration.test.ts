import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { syncTaskWorktreesWithIntegrationTargets } from "../../../../src/exec/repo-integration-sync.js";
import { registerResumeConflictPaths } from "../../../../src/exec/run/register-resume.js";
import {
  mergeRegisterTicketEdits,
  restorePreservedRegisterTicket,
} from "../../../../src/exec/run/register-state.js";
import { gitEnvironment } from "../../../../src/exec/worktree.js";
import { rebuildRegisterTicketFromEvents } from "../../../../src/register/event-merge.js";
import type { StoredRegisterEventV1 } from "../../../../src/register/events.js";
import { readSpecdojoFields, REGISTER_ITEM_FIELD_KEYS } from "../../../../src/register/item.js";
import { mergeRegisterTicketResponse } from "../../../../src/register/ticket-response.js";
import { dump, load } from "../../../../src/shared/yaml.js";

// 止まっている間に統合先で外した欄・変えた欄が、再開と統合の後に worktree の古い個票の値へ戻らない
// ことを、省ける欄のすべてで確かめる。欄の一覧は schema から取るため、欄を足すと値の追加を求めて落ちる。

const TICKET_REL = "docs/ja/projects/test/controls/project-register/pjr-ab12-sample.md";
const RESPONSE = "- executor の対応結果。";

/** 文書の欄。登録項目の欄ではなく、本文と同じく executor の側を残す。 */
const DOCUMENT_FIELDS = ["id", "type", "status", "rulebook", "part_of", "based_on"];

type ItemSchema = {
  properties: {
    specdojo: { allOf: { required?: string[]; properties?: Record<string, unknown> }[] };
  };
};
const schema = load(
  readFileSync(
    fileURLToPath(
      new URL(
        "../../../../docs/specdojo/schemas/v1/register-item-frontmatter.schema.yaml",
        import.meta.url,
      ),
    ),
    "utf8",
  ),
) as ItemSchema;
const itemSchema = schema.properties.specdojo.allOf.find((entry) => entry.properties?.item_type)!;
const schemaItemFields = Object.keys(itemSchema.properties!).filter(
  (field) => !DOCUMENT_FIELDS.includes(field),
);
const optionalFields = schemaItemFields.filter((field) => !itemSchema.required!.includes(field));

/** 省ける欄ごとの、worktree の古い値と、統合先で変えた値。変えられない欄は同じ値にする。 */
const VALUES: Record<string, [stale: unknown, changed: unknown]> = {
  track: ["old-track", "new-track"],
  domains: [["old-domain"], ["new-domain"]],
  difficulty: ["easy", "hard"],
  owner: ["DEV", "QA"],
  registered_at: ["2026-11-16T00:00:00Z", "2026-11-17T00:00:00Z"],
  start_on: ["2026-11-18", "2026-11-19"],
  due_on: ["2026-12-01", null],
  completed_at: ["2026-11-20T00:00:00Z", "2026-11-21T00:00:00Z"],
  block_reason: ["old reason", "new reason"],
  conclusion: ["old conclusion", "new conclusion"],
  derived_from: [["PJR-AA11"], ["PJR-BB22"]],
  depends_on: [["PJR-CC33"], ["PJR-DD44", "other:PJR-EE55"]],
  autopilot: ["approved", "approved"],
  commit_type: ["feat", "fix"],
  commit_scope: ["old-scope", "new-scope"],
  read_only: [true, true],
  approach: ["freeform", "fully-guided"],
  targets: [["old-target"], ["new-target"]],
  target_path: ["docs/old.md", "docs/new.md"],
  target_rulebook: ["old-rulebook", "new-rulebook"],
  sources: [["docs/old-source.md"], ["docs/new-source.md"]],
};
const staleFields = Object.fromEntries(
  Object.entries(VALUES).map(([field, [stale]]) => [field, stale]),
);

function ticket(status: string, fields: Record<string, unknown>, response = "-"): string {
  const specdojo = {
    id: "test:pjr-ab12-sample",
    type: "project",
    status: "draft",
    item_type: "issue",
    item_status: status,
    priority: "medium",
    ...fields,
  };
  return `---\n${dump({ specdojo }, { lineWidth: -1 })}---\n\n# PJR-AB12 sample\n\n## 1. 対応結果\n\n${response}\n`;
}

/** 欄が無いことと null を区別して比べるため、欄の有無ごと取り出す。 */
function pick(content: string, field: string): Record<string, unknown> {
  const fields = readSpecdojoFields(content);
  return Object.hasOwn(fields, field) ? { [field]: fields[field] } : {};
}

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(`${result.stdout}${result.stderr}`);
  return result.stdout.trim();
}

function put(root: string, content: string): void {
  mkdirSync(dirname(join(root, TICKET_REL)), { recursive: true });
  writeFileSync(join(root, TICKET_REL), content, "utf8");
}

describe("register fields removed or changed on the integration target", () => {
  let scratch: string;

  beforeEach(() => {
    scratch = mkdtempSync(join(tmpdir(), "specdojo-removed-fields-"));
  });

  afterEach(() => {
    rmSync(scratch, { recursive: true, force: true });
  });

  it("covers every register item field of the schema", () => {
    expect([...REGISTER_ITEM_FIELD_KEYS].sort()).toEqual([...schemaItemFields].sort());
    expect(Object.keys(VALUES).sort()).toEqual([...optionalFields].sort());
  });

  const cases = optionalFields.flatMap((field) => [
    { field, change: "removed", target: {} as Record<string, unknown> },
    { field, change: "changed", target: { [field]: VALUES[field]?.[1] } },
  ]);

  describe.each(cases)("$field $change", ({ field, target }) => {
    const stale = (): string => ticket("in-progress", staleFields, RESPONSE);

    it("keeps the target value when the wait commit is synced to the exec branch", () => {
      const root = join(scratch, "root");
      const worktree = join(scratch, "worktree");
      put(root, ticket("waiting", target));
      restorePreservedRegisterTicket(worktree, root, {
        path: join(root, TICKET_REL),
        content: stale(),
      });
      const actual = readFileSync(join(worktree, TICKET_REL), "utf8");
      expect(pick(actual, field)).toEqual(target);
      expect(actual).toContain(RESPONSE);
    });

    it("keeps the target value when the resume resolves a ticket conflict", () => {
      const resolver = registerResumeConflictPaths(
        scratch,
        [],
        TICKET_REL,
      ).projectResolvedPaths.get(TICKET_REL)!;
      const actual = resolver(stale(), ticket("waiting", target));
      expect(pick(actual, field)).toEqual(target);
      expect(actual).toContain(RESPONSE);
    });

    it("keeps the target value when the worktree edit has no base", () => {
      const actual = mergeRegisterTicketEdits({
        cwd: scratch,
        ticketRelPath: TICKET_REL,
        base: undefined,
        head: ticket("waiting", target),
        worktree: stale(),
      });
      expect(pick(actual, field)).toEqual(target);
      expect(actual).toContain(RESPONSE);
    });

    it("keeps the current value when the response is published to the register branch", () => {
      const actual = mergeRegisterTicketResponse(scratch, ticket("in-progress", target), {
        path: TICKET_REL,
        base: ticket("in-progress", target),
        edited: stale(),
      });
      expect(pick(actual, field)).toEqual(target);
      expect(actual).toContain(RESPONSE);
    });
  });

  // 状態の遷移が書く欄は、統合先だけの記帳からは写さない（遷移は exec branch の側が新しい）。
  const transitionFields = ["registered_at", "completed_at", "block_reason", "conclusion"];
  it.each(cases.filter(({ field }) => !transitionFields.includes(field)))(
    "replays $field $change from a merge-target event",
    ({ field, target }) => {
      const text = (value: unknown): string =>
        value === undefined || value === null
          ? "-"
          : Array.isArray(value)
            ? JSON.stringify(value)
            : String(value);
      const removedValue = field === "due_on" ? "_TODO_" : "-";
      const event: StoredRegisterEventV1 = {
        v: 1,
        id: `reg_${"1".padStart(32, "0")}`,
        ts: "2026-11-22T00:00:00Z",
        action: "update",
        actor: "tester",
        from_status: "waiting",
        to_status: "waiting",
        reason: "test",
        changes: [
          {
            field: field === "due_on" ? "due" : field,
            from: text(VALUES[field]?.[0]),
            to: Object.hasOwn(target, field) ? text(target[field]) : removedValue,
          },
        ],
      };
      const rebuilt = rebuildRegisterTicketFromEvents(
        ticket("review", staleFields, RESPONSE),
        [event],
        new Set([event.id]),
      );
      expect(pick(rebuilt.content, field)).toEqual(target);
      expect(rebuilt.content).toContain(RESPONSE);
    },
  );

  it("does not bring the fields back through a conflicting resume sync and the integration", () => {
    const root = join(scratch, "root");
    const worktree = join(scratch, "worktree");
    mkdirSync(root);
    git(root, "init", "--quiet", "-b", "develop");
    put(root, ticket("open", staleFields));
    git(root, "add", "-A");
    git(root, "commit", "--quiet", "-m", "add the item");
    git(root, "worktree", "add", "--quiet", "-b", "exec/test", worktree);
    // wait の後の同期が止まり、exec branch に着手の状態と対応結果だけがある。
    put(worktree, ticket("in-progress", staleFields, RESPONSE));
    git(worktree, "commit", "--quiet", "-a", "-m", "exec");
    put(root, ticket("waiting", { owner: "QA" }));
    git(root, "commit", "--quiet", "-a", "-m", "wait and remove the fields");

    syncTaskWorktreesWithIntegrationTargets({
      worktree: { name: "test", path: worktree, branch: "exec/test", created: false },
      projectTarget: "develop",
      message: "merge integration target before resume",
      ...registerResumeConflictPaths(root, [join(root, TICKET_REL)], TICKET_REL),
    });
    git(root, "merge", "--quiet", "--no-ff", "-m", "integrate", "exec/test");

    expect(readFileSync(join(root, TICKET_REL), "utf8")).toBe(
      ticket("waiting", { owner: "QA" }, RESPONSE),
    );
  });
});
