import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  migratedComparisonId,
  planTrialMigration,
} from "../../../src/migrations/migrate-trial-records.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "specdojo-trial-migration-"));
  roots.push(root);
  const write = (path: string, content: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content, "utf8");
  };
  return { root, execution: join(root, "execution"), write };
}

describe("migratedComparisonId", () => {
  it("keeps the random part of a generated legacy id and uses the record time", () => {
    expect(
      migratedComparisonId(
        "PJR-0FCT-2026-08-27T13_24_27.677Z-07ab8891",
        "2026-08-27T13:24:27.800Z",
      ),
    ).toBe("20260827T132427Z-07ab8891");
  });

  it("derives a stable part from a hand-written legacy id", () => {
    const first = migratedComparisonId("wje6-gemma31", "2026-10-18T04:44:17.288Z");

    expect(first).toMatch(/^20261018T044417Z-[0-9a-f]{8}$/);
    expect(migratedComparisonId("wje6-gemma31", "2026-10-18T04:44:17.288Z")).toBe(first);
  });
});

describe("planTrialMigration", () => {
  it("moves pairs out of the nested trials directory and rewrites recorded paths", () => {
    const f = fixture();
    const old = "execution/exec/trials/me20-zgj4";
    f.write(
      `${old}/comparison.json`,
      `${JSON.stringify(
        {
          schema_version: 1,
          comparison_id: "me20-zgj4",
          task_id: "PJR-ZGJ4",
          created_at: "2026-10-10T11:46:22.152Z",
          trials: [{ executor: { evidence_ref: `${old}/trials/codex/evidence.json` } }],
        },
        null,
        2,
      )}\n`,
    );
    f.write(
      `${old}/trials/codex/evidence.json`,
      `${JSON.stringify({ log_refs: [{ path: `${old}/trials/codex/executor.log` }], changes: [{ path: "CHANGELOG.md" }] }, null, 2)}\n`,
    );
    f.write(`${old}/trials/codex/executor.log`, "log\n");

    const plan = planTrialMigration(f.root, f.execution);

    const target = `execution/exec/trials/PJR-ZGJ4/${migratedComparisonId("me20-zgj4", "2026-10-10T11:46:22.152Z")}`;
    expect(plan.skipped).toEqual([]);
    expect(plan.moves).toEqual([
      { from: `${old}/comparison.json`, to: `${target}/comparison.json` },
      { from: `${old}/trials/codex/evidence.json`, to: `${target}/codex/evidence.json` },
      { from: `${old}/trials/codex/executor.log`, to: `${target}/codex/executor.log` },
    ]);
    const record = JSON.parse(
      plan.updates.find(({ path }) => path === `${target}/comparison.json`)!.content,
    ) as Record<string, unknown>;
    expect(record.comparison_id).toBe(target.split("/").at(-1));
    expect(record.legacy_comparison_id).toBe("me20-zgj4");
    expect(JSON.stringify(record.trials)).toContain(`${target}/codex/evidence.json`);
    const evidence = plan.updates.find(({ path }) => path === `${target}/codex/evidence.json`)!;
    expect(evidence.content).toContain(`${target}/codex/executor.log`);
    expect(evidence.content).toContain('"path": "CHANGELOG.md"');
  });

  it("leaves comparisons already in the new layout untouched", () => {
    const f = fixture();
    f.write(
      "execution/exec/trials/PJR-ZGJ4/20261010T114622Z-1a2b3c4d/comparison.json",
      `${JSON.stringify({ comparison_id: "20261010T114622Z-1a2b3c4d", task_id: "PJR-ZGJ4" })}\n`,
    );

    expect(planTrialMigration(f.root, f.execution)).toEqual({
      comparisons: [],
      moves: [],
      updates: [],
      skipped: [],
    });
  });

  it("skips a legacy comparison without task_id and reports why", () => {
    const f = fixture();
    f.write(
      "execution/exec/trials/broken/comparison.json",
      `${JSON.stringify({ comparison_id: "broken", created_at: "2026-10-10T11:46:22.152Z" })}\n`,
    );

    const plan = planTrialMigration(f.root, f.execution);

    expect(plan.moves).toEqual([]);
    expect(plan.skipped).toEqual([
      {
        path: "execution/exec/trials/broken",
        reason: "Missing task_id: execution/exec/trials/broken/comparison.json",
      },
    ]);
  });
});
