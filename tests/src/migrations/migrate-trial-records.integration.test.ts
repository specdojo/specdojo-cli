import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { resolveComparisonPath } from "../../../src/exec/trial.js";
import {
  applyTrialMigration,
  planTrialMigration,
} from "../../../src/migrations/migrate-trial-records.js";
import { gitEnvironment } from "../../../src/shared/git.js";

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
  const git = (...args: string[]) => {
    const result = spawnSync("git", args, { cwd: root, encoding: "utf8", env: gitEnvironment() });
    if (result.status !== 0) throw new Error(result.stderr);
    return result.stdout;
  };
  git("init", "-q");
  return { root, execution: join(root, "execution"), write, git };
}

const legacyId = "PJR-0FCT-2026-08-27T13_24_27.677Z-07ab8891";
const old = `execution/exec/trials/${legacyId}`;
const target = "execution/exec/trials/PJR-0FCT/20260827T132427Z-07ab8891";

function writeLegacy(f: ReturnType<typeof fixture>): void {
  f.write(
    `${old}/comparison.json`,
    `${JSON.stringify(
      {
        schema_version: 1,
        comparison_id: legacyId,
        task_id: "PJR-0FCT",
        created_at: "2026-08-27T13:24:27.800Z",
        trials: [{ executor: { evidence_ref: `${old}/trials/qwen/evidence.json` } }],
      },
      null,
      2,
    )}\n`,
  );
  f.write(`${old}/trials/qwen/evidence.json`, "{}\n");
  f.git("add", "-A");
  f.git("commit", "-q", "-m", "legacy trials");
}

describe("trial record migration", () => {
  it("moves and stages the records without committing, and keeps the legacy id readable", () => {
    const f = fixture();
    writeLegacy(f);
    const head = f.git("rev-parse", "HEAD");

    applyTrialMigration(f.root, planTrialMigration(f.root, f.execution));

    expect(f.git("rev-parse", "HEAD")).toBe(head);
    expect(f.git("diff", "--name-only")).toBe("");
    expect(f.git("ls-files").split("\n").filter(Boolean).sort()).toEqual([
      `${target}/comparison.json`,
      `${target}/qwen/evidence.json`,
    ]);
    expect(existsSync(join(f.root, old))).toBe(false);
    const recordPath = join(f.root, target, "comparison.json");
    const record = JSON.parse(readFileSync(recordPath, "utf8")) as Record<string, unknown>;
    expect(record.comparison_id).toBe("20260827T132427Z-07ab8891");
    expect(JSON.stringify(record.trials)).toContain(`${target}/qwen/evidence.json`);
    const legacyIdOf = (path: string) =>
      (JSON.parse(readFileSync(path, "utf8")) as { legacy_comparison_id?: string })
        .legacy_comparison_id;
    expect(resolveComparisonPath(f.execution, legacyId, legacyIdOf)).toBe(recordPath);
  });

  it("refuses to move an untracked legacy record", () => {
    const f = fixture();
    f.write(
      `${old}/comparison.json`,
      `${JSON.stringify({ comparison_id: legacyId, task_id: "PJR-0FCT", created_at: "2026-08-27T13:24:27.800Z" })}\n`,
    );

    expect(() => applyTrialMigration(f.root, planTrialMigration(f.root, f.execution))).toThrow(
      /Migration source is not tracked/,
    );
    expect(existsSync(join(f.root, old, "comparison.json"))).toBe(true);
  });
});
