import { readFile } from "node:fs/promises";
import path from "node:path";
import { type Command } from "commander";
import { CBT_INPUT_ERROR_EXIT_CODE, CbtInputError } from "./cbt/errors.js";
import { loadCbtInputs } from "./cbt/load.js";
import { detectConfigKind, type TestDocsConfigKind } from "./config-kind.js";
import { DEFAULT_FAIL_ON, FINDING_KINDS, generateTestDocs } from "./generate.js";
import type { FindingKind } from "./types.js";

function parseFailOn(value: string): FindingKind[] {
  if (value.trim() === "none") return [];
  const kinds = value
    .split(",")
    .map((kind) => kind.trim())
    .filter((kind) => kind.length > 0);
  for (const kind of kinds) {
    if (!(FINDING_KINDS as readonly string[]).includes(kind)) {
      throw new Error(`--fail-on: unknown kind ${kind} (use ${FINDING_KINDS.join(", ")} or none)`);
    }
  }
  return kinds as FindingKind[];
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

// CBT 向けの設定は、入力の検査までを行う。照合と出力ができるまで、合格と読み違えないように止める
// （PJR-6FRM の段 1。段 5 で出力に置き換える）。
async function generateCbtReport(root: string, configPath: string): Promise<never> {
  await loadCbtInputs(root, configPath);
  throw new CbtInputError(
    `${configPath}: the inputs are readable, but this version cannot generate the CBT report yet (nothing was written)`,
  );
}

export function registerTestDocsCommands(program: Command): void {
  const group = program
    .command("test-docs")
    .description("Generate test catalog documents and traceability from test reports and tags");

  group
    .command("generate")
    .description(
      "Generate <level>-<term> test documents and the requirements-to-tests trace from JUnit XML / Playwright JSON reports",
    )
    .requiredOption("--config <path>", "Generator config (YAML), relative to the current directory")
    .option("--check", "Do not write; exit 1 when a generated document is out of date", false)
    .option(
      "--fail-on <kinds>",
      `Comma-separated finding kinds that exit 1 (${FINDING_KINDS.join(", ")}, or none)`,
      DEFAULT_FAIL_ON.join(","),
    )
    .action(async (opts: { config: string; check: boolean; failOn: string }) => {
      try {
        if ((await readConfigKind(process.cwd(), opts.config)) === "cbt-report") {
          await generateCbtReport(process.cwd(), opts.config);
        }
        const outcome = await generateTestDocs({
          root: process.cwd(),
          configPath: opts.config,
          check: opts.check,
          failOn: parseFailOn(opts.failOn),
        });
        for (const file of outcome.files) {
          const status = !file.changed ? "unchanged" : opts.check ? "outdated" : "wrote";
          process.stdout.write(`${status}: ${file.path}\n`);
        }
        for (const finding of outcome.findings) {
          const marker = outcome.failing.includes(finding) ? "error" : "warning";
          process.stdout.write(
            `${marker} [${finding.kind}] ${finding.message} (${finding.location})\n`,
          );
        }
        const outdated = opts.check && outcome.files.some((file) => file.changed);
        if (outcome.failing.length > 0 || outdated) process.exitCode = 1;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        process.stderr.write(`test-docs generate: ${message}\n`);
        // 検査不能は、CBT 向けの設定だけ終了コード 2 に分ける（旧形式は 1 のまま）。
        process.exitCode = error instanceof CbtInputError ? CBT_INPUT_ERROR_EXIT_CODE : 1;
      }
    });
}
