import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const sourceRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

/**
 * Run the start of an integration in another process and kill it there: the staged work is already
 * out of the index, and with `mergeBranch` the merge is left unfinished as well.
 */
export function crashDuringIntegration(checkout: string, mergeBranch?: string): void {
  const moduleUrl = (path: string) => JSON.stringify(pathToFileURL(resolve(sourceRoot, path)).href);
  const script = `
    const { suspendStagedChanges } = await import(${moduleUrl("src/exec/merge-staged-changes.ts")});
    const { gitOutput } = await import(${moduleUrl("src/shared/git.ts")});
    const checkout = ${JSON.stringify(checkout)};
    const branch = ${JSON.stringify(mergeBranch ?? null)};
    suspendStagedChanges(checkout);
    if (branch) gitOutput(checkout, ["merge", "--no-ff", "--no-commit", branch]);
    process.kill(process.pid, "SIGKILL");
  `;
  const child = spawnSync(
    process.execPath,
    ["--import", "tsx", "--input-type=module", "-e", script],
    { cwd: sourceRoot, encoding: "utf8" },
  );
  if (child.signal !== "SIGKILL") {
    throw new Error(`the integration did not crash as intended: ${child.stderr}`);
  }
}
