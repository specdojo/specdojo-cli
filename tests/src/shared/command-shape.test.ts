/**
 * CLI のコマンドの形（オプション・位置引数・別名）のスナップショットのテスト（PJR-YD67）。
 *
 * スナップショット `command-shape.snapshot.json` は commander の木から作る。説明などの
 * 人向けの表示は約束しないため持たない。区分だけの変更では作り直さない。
 *
 * 更新の手順: コマンドやオプションを足した・experimental のコマンドを変えたときは
 * 「matches the snapshot」が落ちる。次のコマンド 1 つで作り直し、差分を確かめて commit する。
 *
 *   npx vitest run --config vitest.unit.config.ts tests/src/shared/command-shape.test.ts -u
 *
 * stable のコマンド（`src/shared/command-stability.ts` の `commandStability` と
 * `optionStability` で決まる）でオプション・位置引数・別名の削除・改名・引数の変更
 * （必須の位置引数・必須のオプションを足すことを含む）があると、「keeps stable commands
 * compatible」が落ち、-u でも作り直さない。落ちたときは次のどれかで直す。
 *
 * 1. 古い形を残す: 古いオプション・コマンドを hidden の別名として残し、使われたら
 *    `warnDeprecated`（`src/shared/deprecation.ts`）で移行先を示し、移行のお知らせ（notice）を付ける。
 * 2. 区分を見直す: 互換を約束しないと決めたら（decision を経て）区分の表を experimental に
 *    変え、command-reference の表も合わせる。
 * 3. 移行の期間を終えて古い形を消すと決めたとき（decision を経たときだけ）は、
 *    環境変数 `SPECDOJO_ALLOW_BREAKING_COMMAND_SHAPE=1` を付けて上の -u のコマンドで作り直す。
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { Command } from "commander";
import * as prettier from "prettier";
import { describe, expect, it, vi } from "vitest";
import { createProgram } from "../../../src/commands/cli-program.js";
import {
  collectCommandShapes,
  findBreakingChanges,
  type CommandShapeSnapshot,
} from "../../helpers/command-shape.js";

const snapshotPath = path.join(
  process.cwd(),
  "tests",
  "src",
  "shared",
  "command-shape.snapshot.json",
);
const allowBreaking = process.env.SPECDOJO_ALLOW_BREAKING_COMMAND_SHAPE === "1";

function readSnapshot(): CommandShapeSnapshot {
  return JSON.parse(readFileSync(snapshotPath, "utf8")) as CommandShapeSnapshot;
}

/** commit の hook の prettier と同じ形に整え、hook が書き換えても差分にならないようにする。 */
async function formatSnapshot(snapshot: CommandShapeSnapshot): Promise<string> {
  const options = (await prettier.resolveConfig(snapshotPath)) ?? {};
  return prettier.format(JSON.stringify(snapshot), {
    ...options,
    filepath: snapshotPath,
  });
}

/** 今日の日付を既定値にするオプション（`routine publish --date` など）があるため、時刻を固定して作る。 */
function currentShapes(): CommandShapeSnapshot {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2000-01-01T12:00:00Z") });
  try {
    return collectCommandShapes(createProgram());
  } finally {
    vi.useRealTimers();
  }
}

/** 区分の記録は、正本から経路が消えたときの互換判定用。形の比較では既存の記録を保つ。 */
function withRecordedStability(
  current: CommandShapeSnapshot,
  baseline: CommandShapeSnapshot,
): CommandShapeSnapshot {
  const recorded = new Map(baseline.commands.map((command) => [command.path, command]));
  return {
    commands: current.commands.map((command) => {
      const before = recorded.get(command.path);
      return before ? { ...command, stability: before.stability } : command;
    }),
  };
}

describe("command shape snapshot", () => {
  it("keeps stable commands compatible with the snapshot", () => {
    const breaking = findBreakingChanges(readSnapshot(), currentShapes());

    if (!allowBreaking) expect(breaking).toEqual([]);
  });

  it("matches the snapshot of every command", async () => {
    const current = currentShapes();
    const baseline = readSnapshot();

    // stable の互換を壊す形では、-u でもスナップショットを書き換えない。
    if (!allowBreaking) expect(findBreakingChanges(baseline, current)).toEqual([]);
    await expect(
      await formatSnapshot(withRecordedStability(current, baseline)),
    ).toMatchFileSnapshot(snapshotPath);
  });
});

describe("withRecordedStability", () => {
  it("ignores classification changes while preserving shape changes and new commands", () => {
    const baseline: CommandShapeSnapshot = {
      commands: [
        { path: "tool", stability: "experimental", aliases: [], arguments: [], options: [] },
      ],
    };
    const current: CommandShapeSnapshot = {
      commands: [
        { ...baseline.commands[0]!, stability: "stable", aliases: ["t"] },
        { path: "new", stability: "stable", aliases: [], arguments: [], options: [] },
      ],
    };

    expect(withRecordedStability(current, baseline).commands).toEqual([
      { ...baseline.commands[0]!, aliases: ["t"] },
      current.commands[1],
    ]);
    expect(current.commands[0]!.stability).toBe("stable");
    // 互換判定は記録した区分によらず、今の正本で昇格した経路にも適用する。
    expect(findBreakingChanges(baseline, { commands: [] }, { tool: "stable" }, {})).toEqual([
      "`tool`: command removed or renamed",
    ]);
  });
});

describe("findBreakingChanges", () => {
  const table = { tool: "stable", lab: "experimental" } as const;

  function program(configure: (tool: Command, lab: Command) => void): CommandShapeSnapshot {
    const root = new Command();
    const tool = root.command("tool").argument("<target>").option("-f, --force", "Force");
    tool.option("--mode <mode>", "Mode", "fast");
    const lab = root.command("lab").option("--try", "Try");
    configure(tool, lab);
    return collectCommandShapes(root);
  }

  function shapesOf(root: Command): CommandShapeSnapshot {
    return collectCommandShapes(root);
  }

  const baseline = program(() => {});

  it("accepts additions to stable commands and any change to experimental ones", () => {
    const root = new Command();
    const tool = root.command("tool").alias("t").argument("<target>").argument("[extra]");
    tool.option("-f, --force", "Force").option("--mode <mode>", "Mode", "fast");
    tool.option("--new", "New");
    root.command("lab").option("--other", "Other");

    expect(findBreakingChanges(baseline, shapesOf(root), table, {})).toEqual([]);
  });

  it("reports removal, rename and argument changes in stable commands", () => {
    const root = new Command();
    const tool = root.command("tool").argument("<target...>").option("--forced", "Force");
    tool.option("--mode [mode]", "Mode", "slow").requiredOption("--must <value>", "Must");
    root.command("lab");

    expect(findBreakingChanges(baseline, shapesOf(root), table, {})).toEqual([
      "`tool`: argument #1 variadic changed from false to true",
      "`tool`: option --force removed or renamed",
      '`tool`: option --mode value changed from "required" to "optional"',
      '`tool`: option --mode default changed from "fast" to "slow"',
      "`tool`: mandatory option --must added",
    ]);
  });

  it("reports a removed stable command unless it is reclassified", () => {
    const root = new Command();
    root.command("lab");

    expect(findBreakingChanges(baseline, shapesOf(root), table, {})).toEqual([
      "`tool`: command removed or renamed",
    ]);
    expect(findBreakingChanges(baseline, shapesOf(root), { tool: "experimental" }, {})).toEqual([]);
  });

  it("skips options marked experimental in a stable command", () => {
    const root = new Command();
    root.command("tool").argument("<target>").option("--mode <mode>", "Mode", "fast");
    root.command("lab");

    expect(
      findBreakingChanges(baseline, shapesOf(root), table, { "tool -f, --force": "experimental" }),
    ).toEqual([]);
  });
});
