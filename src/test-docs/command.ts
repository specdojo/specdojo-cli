import { type Command } from "commander";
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
        process.exitCode = 1;
      }
    });
}
