import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { specdojoRootDir } from "../shared/specdojo-config.js";
import { evaluateRepositoryNotices } from "../notice/command.js";
import { formatPendingNotices } from "../notice/notice.js";
import { formatCommand } from "./package-manager.js";
import { runUpdate } from "./run.js";
import { runCommand } from "./system.js";

/** 版の更新は最新の道具へ渡し、配った写しだけを本体で確かめる。 */
export async function runUpdateCommand(argv: string[]): Promise<void> {
  if (!argv.includes("--files-only")) {
    const command = { command: "npx", args: ["--yes", "@specdojo/update@latest", ...argv] };
    try {
      const code = await runCommand(command, process.cwd());
      process.exitCode = code;
      if (code === 1) {
        process.stderr.write(
          `@specdojo/update failed or could not be fetched. Check the output above and your network connection.\nRun manually: ${formatCommand(command)}\n`,
        );
      }
    } catch (error) {
      process.stderr.write(
        `Cannot fetch or start @specdojo/update: ${error instanceof Error ? error.message : String(error)}\nRun manually: ${formatCommand(command)}\n`,
      );
      process.exitCode = 1;
    }
    return;
  }

  let readline: ReturnType<typeof createInterface> | undefined;
  try {
    const { values: opts } = parseArgs({
      args: argv,
      options: {
        "files-only": { type: "boolean" },
        to: { type: "string" },
        "dry-run": { type: "boolean" },
        "no-interactive": { type: "boolean" },
        "apply-unmodified": { type: "boolean" },
      },
    });
    if (process.stdin.isTTY && !opts["no-interactive"] && !opts["dry-run"]) {
      readline = createInterface({ input: process.stdin, output: process.stdout });
    }
    const repoRoot = specdojoRootDir();
    await runUpdate(
      {
        repoRoot,
        to: opts.to,
        dryRun: !!opts["dry-run"],
        interactive: !opts["no-interactive"],
        filesOnly: true,
        applyUnmodified: !!opts["apply-unmodified"],
      },
      {
        write: (text) => process.stdout.write(text),
        ask: (question) => (readline ? readline.question(question) : Promise.resolve("")),
        isInteractiveTerminal: readline !== undefined,
        reportNotices: (packageRoot, version) =>
          formatPendingNotices(evaluateRepositoryNotices(repoRoot, { packageRoot, version })),
      },
    );
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  } finally {
    readline?.close();
  }
}
