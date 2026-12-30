import { relative, sep } from "node:path";
import { gitOutput, gitResult } from "../shared/git.js";
import { registerSyncBranchName } from "../shared/register-branch.js";
import { loadConfig, specdojoRootDir } from "../shared/specdojo-config.js";
import type { RegisterPaths } from "./command-types.js";
import { withRegisterFiles } from "./file-reader.js";
import { readRegisterFilesFromRef, refExists } from "./ref-snapshot.js";

/** Preview against committed sync data without fetching, checking out, or writing files. */
export function withRegisterDryRun<T>(paths: RegisterPaths, operation: () => T): T {
  const root = specdojoRootDir();
  const project = loadConfig(root).config?.projects[paths.projectId];
  const sync = project && registerSyncBranchName(paths.projectId, project);
  if (!sync) return operation();
  const refs = [`refs/heads/${sync.branch}`, `refs/remotes/${sync.remote}/${sync.branch}`].filter(
    (ref) => refExists(root, ref),
  );
  if (refs.length === 0) return operation();
  let ref = refs[0]!;
  if (refs.length === 2) {
    const remote = refs[1]!;
    if (gitResult(root, ["merge-base", "--is-ancestor", remote, ref]).status !== 0) {
      if (gitResult(root, ["merge-base", "--is-ancestor", ref, remote]).status === 0) {
        ref = remote;
      } else {
        throw new Error(
          `Cannot preview register changes: ${sync.branch} and ${sync.remote}/${sync.branch} ` +
            `have diverged. Run register branch-push --project ${paths.projectId}, then retry.`,
        );
      }
    }
  }
  // 固定した commit のファイルだけを読む。途中で別の記帳が ref を進めても混ざらない。
  const commit = gitOutput(root, ["rev-parse", "--verify", `${ref}^{commit}`]).trim();
  const registerPath = relative(root, paths.projectRegisterPath).split(sep).join("/");
  const files = readRegisterFilesFromRef(root, commit, registerPath);
  process.stdout.write(`Read register dry-run from ${ref} (${commit})\n`);
  return withRegisterFiles(paths.projectRegisterPath, files, operation);
}
