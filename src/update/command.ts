import { createInterface } from "node:readline/promises";
import { specdojoRootDir } from "../shared/specdojo-config.js";
import { describeBeforeUpdateNotices, evaluateRepositoryNotices } from "../notice/command.js";
import { formatPendingNotices } from "../notice/notice.js";
import { runUpdate } from "./run.js";
import {
  materializePackage,
  readTarballVersion,
  resolveRegistryVersion,
  runCommand,
} from "./system.js";

/** `specdojo update` に渡されたオプション。 */
export interface UpdateCommandOptions {
  to?: string;
  dryRun?: boolean;
  interactive?: boolean;
  filesOnly?: boolean;
  applyUnmodified?: boolean;
}

/** `specdojo update` の本体。端末で対話できるときだけ質問し、更新の手順を流す。 */
export async function runUpdateCommand(opts: UpdateCommandOptions): Promise<void> {
  const isInteractiveTerminal = !!process.stdin.isTTY;
  const readline =
    isInteractiveTerminal && opts.interactive !== false && !opts.dryRun
      ? createInterface({ input: process.stdin, output: process.stdout })
      : undefined;
  try {
    const repoRoot = specdojoRootDir();
    await runUpdate(
      {
        repoRoot,
        to: opts.to,
        dryRun: !!opts.dryRun,
        interactive: opts.interactive !== false,
        cwd: process.cwd(),
        filesOnly: !!opts.filesOnly,
        applyUnmodified: !!opts.applyUnmodified,
      },
      {
        write: (text) => process.stdout.write(text),
        resolveRegistryVersion,
        readTarballVersion,
        materializePackage,
        runCommand,
        ask: (question) => (readline ? readline.question(question) : Promise.resolve("")),
        isInteractiveTerminal: readline !== undefined,
        reportNotices: (packageRoot, version) =>
          formatPendingNotices(evaluateRepositoryNotices(repoRoot, { packageRoot, version })),
        checkBeforeUpdate: (packageRoot, currentVersion, targetVersion) =>
          describeBeforeUpdateNotices(repoRoot, packageRoot, currentVersion, targetVersion),
      },
    );
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  } finally {
    readline?.close();
  }
}
