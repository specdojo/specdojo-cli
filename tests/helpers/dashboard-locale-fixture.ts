import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { dump } from "js-yaml";
import { gradeContentHash } from "../../src/shared/grade-result.js";

// 言語の切り替えの比較に使う project（PJR-W0V1）。データはすべて ASCII にし、英語の設定で作った
// 文書に残る日本語が CLI の固定の文だけになるようにする。

export const DASHBOARD_FIXTURE_NOW = new Date("2026-09-20T03:00:00Z");
export const DASHBOARD_FIXTURE_PROJECT = "test";
export const DASHBOARD_FIXTURE_OUTPUT = "execution/generated";

type FixtureOptions = {
  /** 設定の最上位へ足すキー（`output_locale` など）。 */
  config?: Record<string, unknown>;
  /** 項目が 1 つもない project にする。 */
  empty?: boolean;
};

export function writeDashboardFixture(root: string, options: FixtureOptions = {}): void {
  const write = (path: string, text: string): void => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text, "utf8");
  };
  const ticket = (id: string, title: string, fields: Record<string, unknown>): void => {
    const specdojo = {
      id: `test:pjr-${id}-topic`,
      priority: "medium",
      registered_at: "2026-09-01T00:00:00Z",
      ...fields,
    };
    write(
      `register/pjr-${id}-topic.md`,
      `---\n${dump({ specdojo })}---\n\n# PJR-${id.toUpperCase()} ${title}\n`,
    );
  };

  write(
    ".specdojo/specdojo.config.json",
    JSON.stringify({
      version: 1,
      ...options.config,
      projects: {
        [DASHBOARD_FIXTURE_PROJECT]: {
          schedule_path: "schedule",
          execution_path: "execution",
          catalog_path: "catalog",
          project_register_path: "register",
          routines_path: "routines",
        },
      },
    }),
  );
  mkdirSync(join(root, "register"), { recursive: true });
  if (options.empty) return;

  // 人の対応が要るもの
  ticket("rev1", "Check the cart", { item_type: "todo", item_status: "review" });
  ticket("dec1", "Choose a store", { item_type: "decision", item_status: "open" });
  ticket("qst1", "Ask the owner", { item_type: "question", item_status: "open" });
  ticket("wat1", "Wait with a reason", { item_type: "todo", item_status: "waiting" });
  ticket("wat2", "Wait without a reason", { item_type: "todo", item_status: "waiting" });
  write(
    "register/events/pjr-wat1.yaml",
    dump([
      {
        v: 1,
        id: "reg_11111111111111111111111111111111",
        ts: "2026-09-18T00:00:00Z",
        action: "wait",
        actor: "tester",
        from_status: "open",
        to_status: "waiting",
        reason: "needs | access",
        changes: [{ field: "status", from: "open", to: "waiting" }],
      },
    ]),
  );

  // おすすめの登録項目（期日の 3 通りと、単数・複数）
  ticket("day1", "Overdue by one day", {
    item_type: "todo",
    item_status: "open",
    due_on: "2026-09-19",
  });
  ticket("day2", "Overdue by three days", {
    item_type: "todo",
    item_status: "open",
    due_on: "2026-09-17",
  });
  ticket("day3", "Due in five days", {
    item_type: "todo",
    item_status: "open",
    priority: "high",
    due_on: "2026-09-25",
  });
  ticket("day4", "No due date", { item_type: "todo", item_status: "open" });

  // epic
  ticket("ep01", "Active epic", {
    item_type: "epic",
    item_status: "in-progress",
    track: "demo",
    domains: ["cart", "missing"],
    start_on: "2026-09-14",
    due_on: "2026-09-18",
  });
  ticket("ep02", "Epic without a schedule", {
    item_type: "epic",
    item_status: "open",
    track: "later",
    domains: ["missing-too"],
  });
  ticket("ep03", "Epic with closed children", {
    item_type: "epic",
    item_status: "open",
    track: "closed-children",
    domains: ["cart"],
  });
  ticket("ep04", "Finished epic", {
    item_type: "epic",
    item_status: "done",
    track: "finished",
    domains: ["cart"],
    start_on: "2026-09-07",
    completed_at: "2026-09-11T00:00:00Z",
  });
  ticket("ep05", "Finished epic without dates", {
    item_type: "epic",
    item_status: "rejected",
    track: "unknown-dates",
    domains: ["cart"],
    completed_at: "2026-09-12T00:00:00Z",
  });
  ticket("ch01", "Open child", {
    item_type: "todo",
    item_status: "in-progress",
    derived_from: ["PJR-EP01"],
  });
  ticket("ch02", "Closed child", {
    item_type: "todo",
    item_status: "done",
    derived_from: ["PJR-EP01"],
  });
  ticket("ch03", "Only child", {
    item_type: "todo",
    item_status: "done",
    derived_from: ["PJR-EP03"],
  });

  // schedule と実行状態
  write(
    "schedule/sch-track-demo.yaml",
    dump({
      kind: "track",
      track: "demo",
      tasks: [
        { local_id: "cart", phase_suffix: "010", name: "Draft" },
        { local_id: "total", phase_suffix: "010", name: "Draft" },
        { local_id: "stock", phase_suffix: "020" },
      ],
    }),
  );
  const readyTask = (id: string, extra: Record<string, unknown>): Record<string, unknown> => ({
    id,
    fifo_rank: 1,
    critical_first_rank: 1,
    schedule_file: "sch-track-demo.yaml",
    ...extra,
  });
  write(
    "execution/generated/ready.json",
    JSON.stringify({
      schedule_path: "",
      execution_path: "",
      generated_dir: "",
      ready_count: 2,
      default_strategy: "critical-first",
      strategies: {
        "critical-first": { next_task_id: null, ordered_task_ids: [] },
        fifo: { next_task_id: null, ordered_task_ids: [] },
      },
      tasks: [
        readyTask("T-DEMO-total-010", { local_id: "total", name: "Draft", execution: "human" }),
        readyTask("T-DEMO-stock-020", { local_id: "stock", execution: "human" }),
      ],
    }),
  );
  write(
    "execution/generated/state.json",
    JSON.stringify({
      tasks: {
        "T-DEMO-cart-010": { state: "done" },
        "T-DEMO-pay-010": { state: "doing" },
        "T-DEMO-ship-010": { state: "blocked", last_msg: "no | address" },
      },
    }),
  );

  // routine
  write(
    "routines/rtn-nightly.yaml",
    dump({
      id: "rtn-nightly",
      name: "Nightly check",
      enabled: true,
      trigger: { cron: "0 23 * * *", timezone: "Asia/Tokyo" },
      action: { kind: "job", job: "job-nightly" },
    }),
  );
  write(
    "routines/generated/routine-runs.jsonl",
    `${JSON.stringify({
      version: 1,
      routine_id: "rtn-nightly",
      scheduled_for: "2026-09-19T14:00:00.000Z",
      started_at: "2026-09-19T14:00:01Z",
      completed_at: "2026-09-19T14:00:02Z",
      result: "failure",
      job_run_ids: ["JBR-1"],
    })}\n`,
  );

  // 成果物カタログ（根拠の記録がない文書）と grade の結果
  write(
    "catalog/dct-cart.yaml",
    dump({
      id: "test:dct-cart",
      type: "project",
      status: "draft",
      project_id: "test",
      domain: "cart",
      groups: [
        {
          name: "group",
          deliverables: [
            {
              local_id: "cart",
              name: "cart",
              kind: "work",
              overview: "cart",
              path: "docs/cart.md",
              done_criteria: [{ text: "Covers totals", roles: ["QE"], viewpoint: "vp-content" }],
              evidence_refs: [{ kind: "implementation", path: "src/cart.ts", purpose: "Totals" }],
            },
          ],
        },
      ],
    }),
  );
  const cartDocument =
    "---\nspecdojo:\n  id: test:cart\n  type: project\n  status: draft\n  rulebook: none\n---\n\n# cart\n";
  write("docs/cart.md", cartDocument);
  write("src/cart.ts", "export const tax = 0.1;\n");
  write(
    "execution/grade/results/cart.yaml",
    dump({
      version: 1,
      document: "test:cart",
      path: "docs/cart.md",
      target: "deliverable",
      rubric: "grade-rubric-v1",
      verdict: "pass",
      score: 95,
      graded_at: "2026-09-20T00:00:00.000Z",
      graded_by: "executor",
      content_hash: gradeContentHash(cartDocument),
      categories: { quality: { score: 95 } },
      viewpoints: { "vp-test": { level: 4, score: 95 } },
      finding_counts: { blocker: 0, major: 0, minor: 0, note: 0 },
      findings: [],
    }),
  );

  // 実行記録
  write(
    "execution/runs/register/PJR-CH02/20260919T000000Z-a/plan.md",
    "---\nspecdojo:\n  task_id: PJR-CH02\n  mode: edit\n---\n",
  );
  write(
    "execution/runs/register/PJR-CH02/20260919T000000Z-a/result.md",
    '---\nspecdojo:\n  task_id: PJR-CH02\n  mode: edit\n  status: complete\n  started_at: "2026-09-19T00:00:00Z"\n---\n',
  );
}
