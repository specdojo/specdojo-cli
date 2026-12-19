// `specdojo-update` の入口。引数を読み、利用リポジトリを探して更新の手順を流す。

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { findDeclaredDependency, SPECDOJO_PACKAGE } from "./package-manager.js";
import { EXIT_FAILED, runUpdate } from "./run.js";
import {
  makeTempDir,
  materializePackage,
  readTarballVersion,
  removeDir,
  resolveRegistryVersion,
  runCommand,
} from "./system.js";

export const USAGE = `Usage: specdojo-update [options]

Updates specdojo in the repository: shows the plan built from the migration notices of the
target version, then runs it after confirmation.

Options:
  --to <spec>      Target version, dist-tag, or tarball path (default: latest)
  --dry-run        Show the plan only; run nothing and change no files
  --yes, -y        Run the plan without asking (steps done by hand still stop it)
  --done <id>      Confirm a step done by hand (repeatable), e.g. prj-0001:some-notice#1
  --help, -h       Show this help
  --version        Show the version of @specdojo/update

Exit codes: 0 done (or dry run), 1 failed or cannot run, 2 stopped (a step done by hand, or no
confirmation).
`;

/**
 * 今のディレクトリから上へ、specdojo を依存に書いた package.json のあるディレクトリを探す。
 * @param {string} startDir
 */
export function findRepoRoot(startDir) {
  let dir = path.resolve(startDir);
  for (;;) {
    const manifest = path.join(dir, "package.json");
    if (existsSync(manifest)) {
      try {
        if (findDeclaredDependency(JSON.parse(readFileSync(manifest, "utf8")), SPECDOJO_PACKAGE)) {
          return dir;
        }
      } catch {
        // 読めない package.json は飛ばして上を探す。
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      throw new Error(
        `No package.json that declares ${SPECDOJO_PACKAGE} was found from ${startDir} upward.`,
      );
    }
    dir = parent;
  }
}

function ownVersion() {
  const manifest = new URL("../package.json", import.meta.url);
  return JSON.parse(readFileSync(manifest, "utf8")).version;
}

/**
 * @param {string[]} argv
 * @returns {Promise<number>}
 */
export async function main(argv) {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        to: { type: "string" },
        "dry-run": { type: "boolean", default: false },
        yes: { type: "boolean", short: "y", default: false },
        done: { type: "string", multiple: true, default: [] },
        help: { type: "boolean", short: "h", default: false },
        version: { type: "boolean", default: false },
      },
      strict: true,
      allowPositionals: false,
    }));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`);
    return EXIT_FAILED;
  }
  if (values.help) {
    process.stdout.write(USAGE);
    return 0;
  }
  if (values.version) {
    process.stdout.write(`${ownVersion()}\n`);
    return 0;
  }
  const interactive = !!process.stdin.isTTY && !values["dry-run"];
  const readline = interactive
    ? createInterface({ input: process.stdin, output: process.stdout })
    : undefined;
  try {
    const outcome = await runUpdate(
      {
        repoRoot: findRepoRoot(process.cwd()),
        cwd: process.cwd(),
        to: values.to,
        dryRun: !!values["dry-run"],
        yes: !!values.yes,
        done: values.done ?? [],
      },
      {
        write: (text) => process.stdout.write(text),
        ask: (question) => (readline ? readline.question(question) : Promise.resolve("")),
        interactive: readline !== undefined,
        resolveRegistryVersion,
        readTarballVersion,
        materializePackage,
        makeTempDir,
        removeDir,
        runCommand,
      },
    );
    return outcome.exitCode;
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    return EXIT_FAILED;
  } finally {
    readline?.close();
  }
}
