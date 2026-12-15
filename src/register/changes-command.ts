// `specdojo register changes`（PJR-R9MT）。カーソルより後の register の変化を読み、
// `--no-ack` でなければカーソルを進める。終了コード: 0 はすべて読めた（変化の有無によらない）、
// 2 は読めない project があった、1 は宣言・引数の誤り。
import { type Command } from "commander";
import { loadConfig, specdojoRootDir } from "../shared/specdojo-config.js";
import { checkRegisterChanges, formatRegisterChangesTable } from "./changes.js";
import {
  readRegisterChangesCursor,
  REGISTER_CHANGES_ACK_LIMIT,
  registerChangesCursorPath,
  writeRegisterChangesCursor,
  type RegisterChangesCursor,
} from "./changes-cursor.js";

export type RegisterChangesOptions = {
  project: string;
  format?: string;
  /** commander の `--no-ack` は `ack: false` になる。 */
  ack?: boolean;
};

export function runRegisterChanges(opts: RegisterChangesOptions): number {
  const format = opts.format ?? "table";
  if (format !== "table" && format !== "json") {
    throw new Error(`Invalid --format: ${format}. Use table or json`);
  }
  const rootDir = specdojoRootDir();
  const { config, configPath } = loadConfig(rootDir);
  if (!config) throw new Error(`register changes requires ${configPath}`);
  if (!config.projects[opts.project]) {
    throw new Error(`Unknown project: ${opts.project} is not in projects`);
  }
  const cursorPath = registerChangesCursorPath(rootDir, opts.project);
  let cursor: RegisterChangesCursor | null = null;
  try {
    cursor = readRegisterChangesCursor(cursorPath);
  } catch (error) {
    // 壊れたカーソルは初回として読み直す（次の書き込みで置き換わる）。
    process.stderr.write(
      `WARN: ${error instanceof Error ? error.message : String(error)}; starting from the current position\n`,
    );
  }
  const {
    result,
    cursor: next,
    consumedAckIds,
  } = checkRegisterChanges({
    rootDir,
    config,
    projectId: opts.project,
    cursor,
  });
  const ack = opts.ack !== false;
  if (ack) {
    // 読んでいる間に `register` のコマンドが足した既読の記録を落とさないよう、書く直前に読み直す。
    let latest = next.acked_event_ids;
    try {
      const fresh = readRegisterChangesCursor(cursorPath);
      if (fresh) {
        const consumed = new Set(consumedAckIds);
        latest = fresh.acked_event_ids.filter((id) => !consumed.has(id));
      }
    } catch {
      // 壊れたカーソルは読み比べた結果で置き換える。
    }
    writeRegisterChangesCursor(cursorPath, {
      ...next,
      acked_event_ids: latest.slice(-REGISTER_CHANGES_ACK_LIMIT),
    });
    result.acked = true;
  }
  process.stdout.write(
    format === "json" ? `${JSON.stringify(result, null, 2)}\n` : formatRegisterChangesTable(result),
  );
  const unreadable = result.projects.filter((project) => project.status === "unreadable");
  for (const project of unreadable) {
    process.stderr.write(
      `WARN: ${project.label} (${project.repository}) is unreadable: ${project.reason}\n`,
    );
  }
  return unreadable.length > 0 ? 2 : 0;
}

export function registerChangesCommand(reg: Command): void {
  reg
    .command("changes")
    .description(
      "Count register changes (new items, transitions, inbox) since the last read, from Git refs",
    )
    .requiredOption(
      "--project <projectId>",
      "Project to watch (a coordinator project watches every managed project)",
    )
    .option("--format <format>", "Output format: table or json", "table")
    .option("--no-ack", "Show the changes without advancing the cursor")
    .action((opts: RegisterChangesOptions) => {
      try {
        process.exitCode = runRegisterChanges(opts);
      } catch (error) {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
        process.exitCode = 1;
      }
    });
}
