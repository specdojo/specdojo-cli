import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { type Command } from "commander";
import { resolve } from "node:path";
import { specdojoRootDir } from "../shared/specdojo-config.js";
import {
  assertControlGeneratedIndexes,
  buildDocIndex,
  collectDocIndexEntries,
  lookupDocIndex,
  readDocIndexEntries,
  replaceDocIndexRefs,
  type DocIndexMissingMode,
  type DocIndexReplaceFormat,
} from "./doc-index.js";
import { brokenRefsFailed, findBrokenRefs, formatBrokenRefs } from "./broken-refs.js";
import { resolveDocIdPath } from "./repo-doc-ids.js";
import { repoResolverContextForProject } from "../shared/repo-resolver.js";
import { collectDocHistory, formatDocHistory } from "./doc-history.js";
import {
  DELIVERABLES_REFERENCE_PATH,
  syncDeliverablesReference,
} from "./deliverables-reference-kata.js";
import { checkTranslationStaleness, formatTranslationStaleness } from "./translation-staleness.js";
import {
  createFileKataMaturityLookup,
  findImmatureKata,
  formatKataMaturityWarning,
} from "./kata-maturity.js";

// 型の列の書き込みは index build の段に含まれるため、--check なしの実行は非推奨として案内する。
export const KATA_COLUMN_WRITE_DEPRECATION =
  "Deprecated: `specdojo index kata-column` without --check. `specdojo build --only index` (index build) updates the same kata column; keep `index kata-column --check` for the freshness check.";

export function kataColumnDeprecationWarning(check: boolean): string | undefined {
  return check ? undefined : KATA_COLUMN_WRITE_DEPRECATION;
}

function printCommandError(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  process.stdout.write(message + "\n");
  process.exitCode = 1;
}

export function registerIndexCommands(program: Command): void {
  const idx = program.command("index").description("Document ID index commands");

  idx
    .command("build", { hidden: true })
    .description("Internal compatibility entry for build --only index")
    .option("--root <path>", "Root directory to scan", "docs")
    .option("--output <path>", "Output path", ".specdojo/doc-index.json")
    .action((opts) => {
      try {
        const repoRoot = specdojoRootDir();
        const rootDir = resolve(repoRoot, opts.root as string);
        const outputPath = resolve(repoRoot, opts.output as string);
        assertControlGeneratedIndexes(rootDir, repoRoot);
        const { count } = buildDocIndex(rootDir, outputPath, repoRoot);
        process.stdout.write(`Built index: ${count} entries → ${opts.output}\n`);
        // 成果物リファレンスの「型」列は rulebook の frontmatter から生成するため、index の段で更新する。
        const reference = syncDeliverablesReference(
          repoRoot,
          collectDocIndexEntries(rootDir, repoRoot),
          { write: true },
        );
        if (reference.changed) process.stdout.write(`Updated ${reference.path}\n`);
      } catch (error) {
        printCommandError(error);
      }
    });

  idx
    .command("kata-column")
    .description(
      "Check the kata column of the deliverables reference with --check (writing without --check is deprecated; use build --only index)",
    )
    .option("--check", "Exit with code 1 when the column is stale instead of writing", false)
    .option("--root <path>", "Root directory to scan", "docs")
    .action((opts: { check: boolean; root: string }) => {
      try {
        const warning = kataColumnDeprecationWarning(opts.check);
        if (warning) process.stderr.write(`${warning}\n`);
        const repoRoot = specdojoRootDir();
        const entries = collectDocIndexEntries(resolve(repoRoot, opts.root), repoRoot);
        const result = syncDeliverablesReference(repoRoot, entries, { write: !opts.check });
        // ready の rulebook が ready でない型を引く組は、知らせるだけで終了コードを変えない（PJR-7W4A）。
        for (const warning of findImmatureKata(createFileKataMaturityLookup(repoRoot, entries))) {
          process.stderr.write(`${formatKataMaturityWarning(warning)}\n`);
        }
        if (result.missing) {
          process.stdout.write(`Not found (skipped): ${result.path}\n`);
        } else if (opts.check && result.changed) {
          process.stdout.write(
            `Stale: ${DELIVERABLES_REFERENCE_PATH} (run \`specdojo build --only index\`)\n`,
          );
          process.exitCode = 1;
        } else {
          process.stdout.write(
            result.changed ? `Updated ${result.path}\n` : `Up to date: ${result.path}\n`,
          );
        }
      } catch (error) {
        printCommandError(error);
      }
    });

  idx
    .command("lookup <id>")
    .description("Look up a document path by ID")
    .option("--index <path>", "Index file path", ".specdojo/doc-index.json")
    .option("--project <id>", "Project whose declared repositories are searched")
    .action((id: string, opts) => {
      try {
        const repoRoot = specdojoRootDir();
        const indexPath = resolve(repoRoot, opts.index as string);
        // Ids absent from the project index resolve in the declared repositories as `<repo>:<path>`.
        const path =
          lookupDocIndex(id, indexPath) ??
          resolveDocIdPath(
            id,
            readDocIndexEntries(indexPath),
            repoResolverContextForProject(repoRoot, opts.project as string | undefined),
          );
        if (path) {
          process.stdout.write(path + "\n");
        } else {
          process.stdout.write(`ID not found: ${id}\n`);
          process.exitCode = 1;
        }
      } catch (error) {
        printCommandError(error);
      }
    });

  idx
    .command("replace <file>")
    .description("Replace [[id]] references using .specdojo/doc-index.json")
    .option("--index <path>", "Index file path", ".specdojo/doc-index.json")
    .option("--build", "Rebuild the index before replacing references", false)
    .option("--root <path>", "Root directory to scan when using --build", "docs")
    .option("--format <type>", "Replacement format: markdown|path", "markdown")
    .option("--missing <mode>", "Missing ID handling: keep|marker", "keep")
    .option(
      "--lang <locale>",
      "Resolve same-language variants for this locale (auto-detected from path if omitted)",
    )
    .option("--write", "Rewrite the input file instead of printing to stdout", false)
    .action((file: string, opts) => {
      try {
        const repoRoot = specdojoRootDir();
        const format = opts.format as DocIndexReplaceFormat;
        const missing = opts.missing as DocIndexMissingMode;
        if (format !== "markdown" && format !== "path") {
          throw new Error('--format must be "markdown" or "path"');
        }
        if (missing !== "keep" && missing !== "marker") {
          throw new Error('--missing must be "keep" or "marker"');
        }

        const filePath = resolve(repoRoot, file);
        if (!existsSync(filePath)) throw new Error(`File not found: ${file}`);

        const indexPath = resolve(repoRoot, opts.index as string);
        if (opts.build) {
          const rootDir = resolve(repoRoot, opts.root as string);
          assertControlGeneratedIndexes(rootDir, repoRoot);
          const { count } = buildDocIndex(rootDir, indexPath, repoRoot);
          process.stderr.write(`Built index: ${count} entries → ${opts.index}\n`);
        }

        // 参照元の言語は --lang 優先、無ければ docs/<locale>/ のパスから推定する。
        const detectedLang = /(?:^|\/)docs\/([^/]+)\//.exec(filePath.replace(/\\/g, "/"))?.[1];
        const lang = (opts.lang as string | undefined) ?? detectedLang;

        const input = readFileSync(filePath, "utf8");
        const result = replaceDocIndexRefs(input, indexPath, { format, missing, lang });

        if (result.missingIds.length > 0) {
          process.stderr.write(`Unresolved ID reference(s): ${result.missingIds.join(", ")}\n`);
        }

        if (opts.write) {
          writeFileSync(filePath, result.content, "utf8");
        } else {
          process.stdout.write(result.content);
        }
      } catch (error) {
        printCommandError(error);
      }
    });

  idx
    .command("history <id>")
    .description("Show the change history of a document by ID (follows renames)")
    .option("--index <path>", "Index file path", ".specdojo/doc-index.json")
    .option("--include-register", "Include register bookkeeping commits", false)
    .option("--limit <n>", "Maximum number of commits to show")
    .option("--json", "Print JSON instead of text", false)
    .action((id: string, opts) => {
      try {
        const repoRoot = specdojoRootDir();
        const docPath = lookupDocIndex(id, resolve(repoRoot, opts.index as string));
        if (!docPath) {
          process.stdout.write(`ID not found: ${id}\n`);
          process.exitCode = 1;
          return;
        }
        const limit = opts.limit === undefined ? undefined : Number(opts.limit);
        if (limit !== undefined && (!Number.isInteger(limit) || limit < 1)) {
          throw new Error("--limit must be a positive integer");
        }
        const entries = collectDocHistory(repoRoot, docPath.replace(/^\//, ""), {
          includeRegister: Boolean(opts.includeRegister),
          limit,
        });
        process.stdout.write(
          opts.json
            ? JSON.stringify({ id, path: docPath, history: entries }, null, 2) + "\n"
            : formatDocHistory(id, docPath, entries),
        );
      } catch (error) {
        printCommandError(error);
      }
    });

  idx
    .command("broken-refs")
    .description(
      "List references to documents that do not exist, in the product and project documents (exit code 1 when any)",
    )
    .option("--project <id>", "Project whose documents and declared repositories are checked")
    .option("--json", "Print JSON instead of text", false)
    .action((opts: { project?: string; json: boolean }) => {
      try {
        const report = findBrokenRefs(specdojoRootDir(), opts.project);
        process.stdout.write(
          opts.json ? JSON.stringify(report, null, 2) + "\n" : formatBrokenRefs(report),
        );
        if (brokenRefsFailed(report)) process.exitCode = 1;
      } catch (error) {
        printCommandError(error);
      }
    });

  idx
    .command("stale-translations")
    .description("List translations older than their source (translated_from.source_hash)")
    .option("--strict", "Exit with code 1 when any translation is not fresh", false)
    .action((opts: { strict: boolean }) => {
      try {
        const rows = checkTranslationStaleness(specdojoRootDir());
        process.stdout.write(formatTranslationStaleness(rows));
        if (opts.strict && rows.some((row) => row.status !== "fresh")) process.exitCode = 1;
      } catch (error) {
        printCommandError(error);
      }
    });
}
