import { relative } from "node:path";
import { type Command } from "commander";
import { getOutputLocale, loadConfig, specdojoRootDir } from "../shared/specdojo-config.js";
import { DEFAULT_SPEC_FAIL_ON, SPEC_FINDING_KINDS, generateSpecTrace } from "./specs-generate.js";
import { HandwrittenSectionsError } from "./specs-handwritten.js";
import type { SpecFindingKind } from "./specs-types.js";
import { formatTraceStaleReport, selectProjectId, traceConfirm, traceStale } from "./stale.js";
import { writeTraceStaleReport } from "./stale-report.js";
import { formatTraceTouchedReport, traceTouched } from "./touched.js";

function parseFailOn(value: string): SpecFindingKind[] {
  if (value.trim() === "none") return [];
  const kinds = value
    .split(",")
    .map((kind) => kind.trim())
    .filter((kind) => kind.length > 0);
  for (const kind of kinds) {
    if (!(SPEC_FINDING_KINDS as readonly string[]).includes(kind)) {
      throw new Error(
        `--fail-on: unknown kind ${kind} (use ${SPEC_FINDING_KINDS.join(", ")} or none)`,
      );
    }
  }
  return kinds as SpecFindingKind[];
}

export function registerTraceCommands(program: Command): void {
  const group = program
    .command("trace")
    .description("Generate traceability views from typed relations in deliverables");

  group
    .command("specs")
    .description(
      "Generate the requirements-to-specs trace from relations.satisfies and @req item references in spec documents (exit 2 without writing when the output still has handwritten sections)",
    )
    .requiredOption("--config <path>", "Generator config (YAML), relative to the current directory")
    .option("--check", "Do not write; exit 1 when the generated document is out of date", false)
    .option(
      "--fail-on <kinds>",
      `Comma-separated finding kinds that exit 1 (${SPEC_FINDING_KINDS.join(", ")}, or none)`,
      DEFAULT_SPEC_FAIL_ON.join(","),
    )
    .action(async (opts: { config: string; check: boolean; failOn: string }) => {
      try {
        const outcome = await generateSpecTrace({
          root: process.cwd(),
          configPath: opts.config,
          check: opts.check,
          failOn: parseFailOn(opts.failOn),
          locale: getOutputLocale(loadConfig().config),
        });
        const status = !outcome.changed ? "unchanged" : opts.check ? "outdated" : "wrote";
        process.stdout.write(`${status}: ${outcome.path}\n`);
        for (const finding of outcome.view.findings) {
          const marker = outcome.failing.includes(finding) ? "error" : "warning";
          process.stdout.write(
            `${marker} [${finding.kind}] ${finding.message} (${finding.location})\n`,
          );
        }
        if (outcome.failing.length > 0 || (opts.check && outcome.changed)) process.exitCode = 1;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        process.stderr.write(`trace specs: ${message}\n`);
        process.exitCode = error instanceof HandwrittenSectionsError ? 2 : 1;
      }
    });

  group
    .command("stale")
    .description(
      "List deliverables whose evidence_refs changed since the document was last checked (grade pass or trace confirm)",
    )
    .option(
      "--project <id>",
      "Project ID (defaults to SPECDOJO_PROJECT, the branch, then current_project)",
    )
    .option("--json", "Print the report as JSON", false)
    .option("--verbose", "Also list documents without a baseline", false)
    .option("--fail-on-stale", "Exit 1 when a stale document is found", false)
    .option(
      "--report",
      "Also write a morning report under <execution>/reports/trace-stale/ (nightly routine)",
      false,
    )
    .action(
      (opts: {
        project?: string;
        json: boolean;
        verbose: boolean;
        failOnStale: boolean;
        report: boolean;
      }) => {
        try {
          const rootDir = specdojoRootDir();
          const locale = getOutputLocale(loadConfig(rootDir).config);
          const report = traceStale({ rootDir, project: opts.project });
          process.stdout.write(
            opts.json
              ? `${JSON.stringify(report, null, 2)}\n`
              : formatTraceStaleReport(report, opts.verbose, locale),
          );
          if (opts.report) {
            const projectId = selectProjectId(rootDir, opts.project);
            const path = writeTraceStaleReport({ rootDir, projectId, report, locale });
            process.stderr.write(`[trace-stale] morning report: ${relative(rootDir, path)}\n`);
          }
          if (report.skippedCatalogs.length > 0) process.exitCode = 1;
          if (opts.failOnStale && report.stale.length > 0) process.exitCode = 1;
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          process.stderr.write(`trace stale: ${message}\n`);
          process.exitCode = 1;
        }
      },
    );

  group
    .command("touched")
    .description(
      "Warn when a change touches the evidence_refs of a ready deliverable (commit hook: --staged, CI: --base <rev>); exits 0 even when it warns, and 1 when a catalog cannot be read or the command fails",
    )
    .option(
      "--project <id>",
      "Project ID (defaults to SPECDOJO_PROJECT, the branch, then current_project)",
    )
    .option("--staged", "Check the staged change against HEAD (pre-commit hook)", false)
    .option("--base <rev>", "Check the change from the merge base of <rev> to HEAD (CI)")
    .option("--format <format>", "text, or github for GitHub Actions annotations", "text")
    .option("--json", "Print the report as JSON", false)
    .action(
      (opts: {
        project?: string;
        staged: boolean;
        base?: string;
        format: string;
        json: boolean;
      }) => {
        try {
          if (opts.staged === Boolean(opts.base)) {
            throw new Error("give exactly one of --staged or --base <rev>");
          }
          if (opts.format !== "text" && opts.format !== "github") {
            throw new Error(`--format: unknown format ${opts.format} (use text or github)`);
          }
          const rootDir = specdojoRootDir();
          const report = traceTouched({
            rootDir,
            project: opts.project,
            range: opts.base ? { base: opts.base } : { staged: true },
          });
          process.stdout.write(
            opts.json
              ? `${JSON.stringify(report, null, 2)}\n`
              : formatTraceTouchedReport(
                  report,
                  opts.format,
                  getOutputLocale(loadConfig(rootDir).config),
                ),
          );
          if (report.skippedCatalogs.length > 0) process.exitCode = 1;
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          process.stderr.write(`trace touched: ${message}\n`);
          process.exitCode = 1;
        }
      },
    );

  group
    .command("confirm")
    .description(
      "Record that a document needs no change for its current evidence_refs (updates the evidence baseline in its grade result)",
    )
    .argument(
      "<path>",
      "Deliverable path as in the catalog (<repo>:<path> for a declared repository)",
    )
    .requiredOption("--reason <text>", "Why the document needs no change")
    .requiredOption("--by <name>", "Person who confirmed")
    .option(
      "--project <id>",
      "Project ID (defaults to SPECDOJO_PROJECT, the branch, then current_project)",
    )
    .action(async (path: string, opts: { reason: string; by: string; project?: string }) => {
      try {
        const { resultPath, baseline } = await traceConfirm({
          rootDir: specdojoRootDir(),
          path,
          reason: opts.reason,
          by: opts.by,
          project: opts.project,
        });
        process.stdout.write(
          `confirmed: ${path} refs=${baseline.refs.length} recorded_at=${baseline.recorded_at}\nupdated: ${resultPath}\n`,
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        process.stderr.write(`trace confirm: ${message}\n`);
        process.exitCode = 1;
      }
    });
}
