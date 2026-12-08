import type { Command } from "commander";
import {
  runWatchControlCommand,
  runWatchScanCommand,
  runWatchStatusCommand,
  WATCH_CONTROL_DEFAULT_ACTOR,
  type WatchControlOptions,
  type WatchScanOptions,
} from "../orchestrator/watch-scan.js";

function collectId(value: string, previous: string[] = []): string[] {
  return [...previous, ...value.split(",").map((id) => id.trim())];
}

export function registerWatchScanCommand(orchestrator: Command): void {
  orchestrator
    .command("watch-scan")
    .description(
      "Find and classify stalls, write the watch log and morning report, and launch configured remedies or read-only diagnosis agents (both disabled by default; exclude targets a person or orchestrator is working on)",
    )
    .option("--project <projectId>", "Project id in specdojo.config.json")
    .option(
      "--stale-after <duration>",
      "Treat doing / in-progress / running without a live exec lock as interrupted after this long",
      "2h",
    )
    .option(
      "--if-busy <policy>",
      "When another exec run holds the run lock: scan (read and record anyway) or skip (do nothing until the next round)",
      "scan",
    )
    .option(
      "--exec-defaults <path>",
      "Path to exec-defaults.yaml (default: .specdojo/exec-defaults.yaml)",
    )
    .option(
      "--no-remedy",
      "Launch no remedy even when configured (diagnosis is controlled separately)",
    )
    .option(
      "--no-diagnosis",
      "Launch no diagnosis agent even when watch.diagnosis.by is configured",
    )
    .option("--dry-run", "Print what would be recorded and launched without writing", false)
    .action((opts: WatchScanOptions) => runWatchScanCommand(opts));

  for (const kind of ["pause", "resume"] as const) {
    orchestrator
      .command(`watch-${kind}`)
      .description(
        kind === "pause"
          ? "Pause the watch for the whole project, or mark targets (--id) as excluded from the watch and its remedies"
          : "Resume the watch for the whole project, or for the targets given with --id",
      )
      .option("--project <projectId>", "Project id in specdojo.config.json")
      .option(
        "--id <ids>",
        "Task, register item, or queue id (repeatable or comma-separated); omit for the whole watch",
        collectId,
      )
      .option(
        "--by <actor>",
        "Who pauses or resumes (recorded in the watch log)",
        WATCH_CONTROL_DEFAULT_ACTOR,
      )
      .option("--reason <text>", "Why (recorded in the watch control and log)")
      .action((opts: WatchControlOptions) => runWatchControlCommand(kind, opts));
  }

  orchestrator
    .command("watch-status")
    .description("Show whether the watch is paused and which targets are excluded")
    .option("--project <projectId>", "Project id in specdojo.config.json")
    .action((opts: { project?: string }) => runWatchStatusCommand(opts));
}
