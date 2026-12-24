import { readFile } from "node:fs/promises";
import path from "node:path";
import { type Command, Option } from "commander";
import { getOutputLocale, loadConfig } from "../shared/specdojo-config.js";
import { COLLECT_TOOLS, type CollectTool, collectTestInventory } from "./cbt/collect.js";
import { PLAYWRIGHT_LIST_COMMAND } from "./cbt/collect-playwright.js";
import { CBT_INPUT_ERROR_EXIT_CODE } from "./cbt/errors.js";
import { generateCbtReport } from "./cbt/generate.js";
import { REPORT_RESULTS } from "./cbt/report.js";
import { RUN_REPORT_FORMATS, stampTestRun } from "./cbt/stamp.js";
import {
  CBT_DEFAULT_FAIL_ON,
  CBT_FINDING_KINDS,
  CBT_NON_FAILING_KINDS,
  type RunReportFormat,
} from "./cbt/types.js";
import { detectConfigKind, type TestDocsConfigKind } from "./config-kind.js";
import { DEFAULT_FAIL_ON, FINDING_KINDS, generateTestDocs } from "./generate.js";

// 設定の種類ごとに、使える種別と既定が違う。省いたときは既定を返す。
function parseFailOn<Kind extends string>(
  value: string | undefined,
  allowed: readonly Kind[],
  defaults: readonly Kind[],
): readonly Kind[] {
  if (value === undefined) return defaults;
  if (value.trim() === "none") return [];
  return value
    .split(",")
    .map((kind) => kind.trim())
    .filter((kind) => kind.length > 0)
    .map(
      (kind) =>
        allowed.find((entry) => entry === kind) ??
        fail(`--fail-on: unknown kind ${kind} (use ${allowed.join(", ")} or none)`),
    );
}

function fail(message: string): never {
  throw new Error(message);
}

// 設定の種類を決める。設定を読めないときは旧形式に任せ、今と同じ誤りを出させる。
async function readConfigKind(root: string, configPath: string): Promise<TestDocsConfigKind> {
  let text: string;
  try {
    text = await readFile(path.resolve(root, configPath), "utf8");
  } catch {
    return "legacy";
  }
  return detectConfigKind(text, configPath);
}

interface GenerateCommandOptions {
  config: string;
  check: boolean;
  failOn?: string;
  commit?: string;
}

// 旧形式の設定の非推奨の案内（PJR-6FRM の D1）。0.19.0 から出し、外すのは 2 つ以上後のマイナー版とする。
const LEGACY_CONFIG_NOTICE =
  "WARN: a test-docs generate config without kind is deprecated and will be removed in 0.21.0 or later. Write a config with kind: cbt-report (command reference, test-docs). Manual cases in the generated documents are not moved or deleted; move them yourself.\n";

// 旧形式の設定（`kind` なし）。
async function runLegacyGenerate(root: string, opts: GenerateCommandOptions): Promise<void> {
  if (opts.commit !== undefined) {
    throw new Error("--commit is only for a config with kind: cbt-report");
  }
  const outcome = await generateTestDocs({
    root,
    configPath: opts.config,
    check: opts.check,
    failOn: parseFailOn(opts.failOn, FINDING_KINDS, DEFAULT_FAIL_ON),
    locale: getOutputLocale(loadConfig().config),
  });
  process.stderr.write(LEGACY_CONFIG_NOTICE);
  for (const file of outcome.files) {
    const status = !file.changed ? "unchanged" : opts.check ? "outdated" : "wrote";
    process.stdout.write(`${status}: ${file.path}\n`);
  }
  for (const finding of outcome.findings) {
    const marker = outcome.failing.includes(finding) ? "error" : "warning";
    process.stdout.write(`${marker} [${finding.kind}] ${finding.message} (${finding.location})\n`);
  }
  const outdated = opts.check && outcome.files.some((file) => file.changed);
  if (outcome.failing.length > 0 || outdated) process.exitCode = 1;
}

// CBT 向けの設定。診断の後に「出力の差分」「検査」「テストの結果」を 1 行ずつ示す。
async function runCbtGenerate(root: string, opts: GenerateCommandOptions): Promise<void> {
  const { report, files } = await generateCbtReport({
    root,
    configPath: opts.config,
    commit: opts.commit ?? null,
    check: opts.check,
    failOn: parseFailOn(opts.failOn, CBT_FINDING_KINDS, CBT_DEFAULT_FAIL_ON),
    locale: getOutputLocale(loadConfig().config),
  });
  const { findings, status } = report.check;
  for (const { kind, failing, message, at } of findings) {
    const place = at.line === null ? at.path : `${at.path}:${at.line}`;
    process.stdout.write(`${failing ? "error" : "warning"} [${kind}] ${message} (${place})\n`);
  }
  const changed = files.filter((file) => file.changed);
  const shown = (changed.length > 0 ? changed : files).map((file) => file.path).join(", ");
  const output = changed.length === 0 ? "unchanged" : opts.check ? "outdated" : "wrote";
  const errors = findings.filter((finding) => finding.failing).length;
  const results = REPORT_RESULTS.map((result) => `${result} ${report.results[result]}`).join(", ");
  process.stdout.write(
    `output: ${output} (${shown})\n` +
      `check: ${status} (errors ${errors}, warnings ${findings.length - errors})\n` +
      `results: ${results}\n`,
  );
  if (errors > 0 || (opts.check && changed.length > 0)) process.exitCode = 1;
}

const GENERATE_HELP = `
With kind: cbt-report, the command matches the contracts and smoke journeys with the test
inventories (collect) and run records (stamp), and writes cbt-report.json and cbt-report.md
to out_dir.

Exit codes with kind: cbt-report:
  0  the check passed; failed tests are shown in the results, but do not change the exit code
  1  a finding of --fail-on, or an outdated output with --check
  2  the check could not run; nothing was written`;

export function registerTestDocsCommands(program: Command): void {
  const group = program
    .command("test-docs")
    .description("Match contracts with collected tests and their results, and write the CI report");

  group
    .command("generate")
    .description(
      "Generate the CBT report (config with kind: cbt-report), or the deprecated test documents and requirements-to-tests trace (config without kind)",
    )
    .requiredOption("--config <path>", "Generator config (YAML), relative to the current directory")
    .option("--check", "Do not write; exit 1 when the output is out of date", false)
    .option(
      "--fail-on <kinds>",
      `Comma-separated finding kinds that exit 1, or none. With kind: cbt-report: ${CBT_FINDING_KINDS.join(", ")} (default: all but ${CBT_NON_FAILING_KINDS.join(", ")}). Without kind: ${FINDING_KINDS.join(", ")} (default: ${DEFAULT_FAIL_ON.join(", ")})`,
    )
    .option(
      "--commit <sha>",
      "Full commit ID that every inventory and run record must have (kind: cbt-report only)",
    )
    .addHelpText("after", GENERATE_HELP)
    .action(async (opts: GenerateCommandOptions) => {
      const root = process.cwd();
      try {
        if ((await readConfigKind(root, opts.config)) === "cbt-report") {
          await runCbtGenerate(root, opts);
          return;
        }
      } catch (error) {
        // 読めない `kind` と、CBT 向けの設定の検査不能（旧形式の誤りは 1 のまま）。
        reportCbtFailure("generate", error);
        return;
      }
      try {
        await runLegacyGenerate(root, opts);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        process.stderr.write(`test-docs generate: ${message}\n`);
        process.exitCode = 1;
      }
    });

  registerCollectCommand(group);
  registerStampCommand(group);
}

const COLLECT_HELP = `
Run it in the repository under test, at the commit whose test results you will report.
Every test must be listed: filters, shards, and .only stop the command with exit code 2,
and nothing is written.

Examples:
  specdojo test-docs collect --tool vitest --output reports/inventory/vitest.json
  npx ${PLAYWRIGHT_LIST_COMMAND} > reports/playwright-list.json
  specdojo test-docs collect --tool playwright --input reports/playwright-list.json \\
    --output reports/inventory/playwright.json

vitest loads the test files, setup files, and global setup, but does not run the tests.
Keep the output out of Git (.gitignore): an uncommitted file marks the inventory as dirty.`;

const MAX_SHOWN_UNCOMMITTED = 5;

function warnUncommitted(uncommitted: readonly string[]): void {
  if (uncommitted.length === 0) return;
  const shown = uncommitted.slice(0, MAX_SHOWN_UNCOMMITTED).join(", ");
  const rest = uncommitted.length - MAX_SHOWN_UNCOMMITTED;
  process.stderr.write(
    `warning: dirty is true because of uncommitted files: ${shown}${rest > 0 ? `, and ${rest} more` : ""}\n`,
  );
}

function reportCbtFailure(command: string, error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`test-docs ${command}: ${message}\n`);
  process.exitCode = CBT_INPUT_ERROR_EXIT_CODE;
}

interface CollectCommandOptions {
  tool: CollectTool;
  input?: string;
  vitestConfig?: string;
  output: string;
}

function registerCollectCommand(group: Command): void {
  group
    .command("collect")
    .description("List every test of vitest or Playwright in one tool-independent JSON inventory")
    .addOption(
      new Option("--tool <tool>", "Test tool").choices(COLLECT_TOOLS).makeOptionMandatory(),
    )
    .requiredOption("--output <path>", "Inventory (JSON) to write")
    .option("--input <path>", `Output of: ${PLAYWRIGHT_LIST_COMMAND} (playwright only)`)
    .option("--vitest-config <path>", "Vitest config, when it is not the default one (vitest only)")
    .addHelpText("after", COLLECT_HELP)
    .action(async (opts: CollectCommandOptions) => {
      try {
        const { inventory, uncommitted } = await collectTestInventory({
          cwd: process.cwd(),
          tool: opts.tool,
          input: opts.input ?? null,
          vitestConfig: opts.vitestConfig ?? null,
          output: opts.output,
        });
        process.stderr.write(`wrote: ${opts.output} (${inventory.tests.length} tests)\n`);
        warnUncommitted(uncommitted);
      } catch (error) {
        reportCbtFailure("collect", error);
      }
    });
}

const STAMP_HELP = `
Run it right after the tests, in the directory where they ran, once for each report.
Wrong or missing values stop the command with exit code 2, and nothing is written.

Examples:
  started=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  npx vitest run --reporter=junit --outputFile=reports/scenario/junit.xml
  specdojo test-docs stamp --suite scenario --environment ci \\
    --report reports/scenario/junit.xml --format junit --started-at "$started" \\
    --run-id "$GITHUB_RUN_ID" --attempt "$GITHUB_RUN_ATTEMPT" \\
    --output "reports/scenario/run-$GITHUB_RUN_ATTEMPT.json"
  specdojo test-docs stamp --suite smoke --environment store \\
    --report reports/smoke/playwright.json --format playwright --deployed-version v1.2.0 \\
    --run-id "$GITHUB_RUN_ID" --attempt "$GITHUB_RUN_ATTEMPT" \\
    --output "reports/smoke/run-$GITHUB_RUN_ATTEMPT.json"

Run stamp even when tests fail, and keep the record and report of every attempt: a test that
failed in an earlier attempt is reported as flaky, not passed. When the tests are sharded,
each attempt needs all shards.
Move the record together with its report: the report path is relative to the record.
Keep both out of Git (.gitignore): an uncommitted file marks the record as dirty.`;

interface StampCommandOptions {
  suite: string;
  environment: string;
  report: string;
  format: RunReportFormat;
  output: string;
  runId: string;
  attempt: string;
  shard?: string;
  startedAt?: string;
  deployedVersion?: string;
  commit?: string;
  pathPrefix?: string;
}

function registerStampCommand(group: Command): void {
  group
    .command("stamp")
    .description("Record what was run for one test report: suite, environment, commit, and CI run")
    .requiredOption("--suite <name>", "Suite name in the report config")
    .requiredOption("--environment <name>", "Environment name in the suite")
    .requiredOption("--report <path>", "Report of the run")
    .addOption(
      new Option("--format <format>", "Report format: JUnit XML or Playwright JSON")
        .choices(RUN_REPORT_FORMATS)
        .makeOptionMandatory(),
    )
    .requiredOption("--run-id <id>", "CI run ID")
    .requiredOption("--attempt <number>", "Attempt number of the CI run, starting at 1")
    .requiredOption("--output <path>", "Run record (JSON) to write; it must not exist yet")
    .option("--shard <index/total>", "Shard of this report, when the tests are split (2/4)")
    .option(
      "--started-at <date-time>",
      "Start time with a time zone (required for junit; default for playwright: the report)",
    )
    .option("--deployed-version <version>", "Deployed version, such as a tag (smoke tests only)")
    .option(
      "--commit <sha>",
      "Full commit ID the deployed version points to; must be the checked out commit (required when the version is not a Git tag)",
    )
    .option(
      "--path-prefix <path>",
      "Prefix that makes test file paths in the report relative to the repository root (default: the current directory for junit, rootDir of the report for playwright)",
    )
    .addHelpText("after", STAMP_HELP)
    .action(async (opts: StampCommandOptions) => {
      try {
        const { uncommitted } = await stampTestRun({
          cwd: process.cwd(),
          suite: opts.suite,
          environment: opts.environment,
          report: opts.report,
          format: opts.format,
          output: opts.output,
          runId: opts.runId,
          attempt: opts.attempt,
          shard: opts.shard ?? null,
          startedAt: opts.startedAt ?? null,
          deployedVersion: opts.deployedVersion ?? null,
          commit: opts.commit ?? null,
          pathPrefix: opts.pathPrefix ?? null,
        });
        process.stderr.write(`wrote: ${opts.output}\n`);
        warnUncommitted(uncommitted);
      } catch (error) {
        reportCbtFailure("stamp", error);
      }
    });
}
