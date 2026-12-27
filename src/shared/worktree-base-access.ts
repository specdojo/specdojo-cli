import { accessSync, constants, existsSync, statSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { sharedTranslator } from "./messages/index.js";
import type { OutputLocale } from "./output-locale.js";

/** File system access that tests replace to stand for a directory owned by another user. */
export type WorktreeBaseProbe = {
  exists(path: string): boolean;
  writable(path: string): boolean;
  ownerId(path: string): number;
  /** Undefined on Windows, where the owner is not a number. */
  userId: number | undefined;
};

const DEFAULT_PROBE: WorktreeBaseProbe = {
  exists: existsSync,
  writable: (path) => {
    try {
      accessSync(path, constants.W_OK | constants.X_OK);
      return true;
    } catch {
      return false;
    }
  },
  ownerId: (path) => statSync(path).uid,
  userId: process.getuid?.(),
};

function shellQuote(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

function isInside(base: string, path: string): boolean {
  const fromBase = relative(base, path);
  return !/^\.\.(?:[/\\]|$)/u.test(fromBase) && !isAbsolute(fromBase);
}

export type WorktreeBaseProblem = {
  cause: string;
  /** Command that fixes it. Undefined where the user has no uid (Windows). */
  fix?: string;
  /** Sentence that tells what to do, with the command when there is one. */
  hint: string;
};

export type WorktreeBaseCheckOptions = {
  /** Directory to be made under the base. Omitted means the base itself. */
  target?: string;
  locale?: OutputLocale;
  probe?: WorktreeBaseProbe;
};

/**
 * Why no worktree can be made under `base`, and how to fix it (PJR-T7VV). Docker makes
 * the mount point of the worktree volume as root on the host, so a run on the host after a Dev
 * Container meets a directory it cannot write. Undefined when the nearest existing directory is
 * writable.
 */
export function worktreeBaseProblem(
  base: string,
  options: WorktreeBaseCheckOptions = {},
): WorktreeBaseProblem | undefined {
  const probe = options.probe ?? DEFAULT_PROBE;
  const root = resolve(base);
  let directory = resolve(options.target ?? root);
  while (!probe.exists(directory) && dirname(directory) !== directory) {
    directory = dirname(directory);
  }
  if (probe.writable(directory)) return undefined;

  const t = sharedTranslator(options.locale);
  const aboveBase = !isInside(root, directory);
  const notWritable = aboveBase
    ? t("worktreeBase.parentNotWritable", { path: directory, base: root })
    : t("worktreeBase.notWritable", { path: directory });
  // Windows reports uid 0 for every file, and the POSIX commands below do not apply there.
  if (probe.userId === undefined) {
    return { cause: notWritable, hint: t("worktreeBase.checkPermission", { path: directory }) };
  }
  const withFix = (cause: string, fix: string): WorktreeBaseProblem => ({
    cause,
    fix,
    hint: t("worktreeBase.fix", { fix }),
  });
  const chown = (path: string): string => `sudo chown "$(id -u):$(id -g)" ${shellQuote(path)}`;
  // Never suggest taking over a directory above the worktree base, such as /srv.
  if (aboveBase) {
    return withFix(notWritable, `sudo mkdir -p ${shellQuote(root)} && ${chown(root)}`);
  }
  const owner = probe.ownerId(directory);
  if (owner === probe.userId) {
    return withFix(notWritable, `chmod u+rwx ${shellQuote(directory)}`);
  }
  const cause =
    owner === 0
      ? t("worktreeBase.ownedByRoot", { path: directory })
      : t("worktreeBase.ownedByOther", { path: directory, owner: String(owner) });
  return withFix(cause, chown(directory));
}

/** Stops with the cause and how to fix it before a worktree is made in an unwritable place. */
export function assertWorktreeBaseWritable(
  base: string,
  options: WorktreeBaseCheckOptions = {},
): void {
  const problem = worktreeBaseProblem(base, options);
  if (!problem) return;
  const { cause, fix, hint } = problem;
  throw new Error(
    fix === undefined
      ? `${cause} ${hint}`
      : sharedTranslator(options.locale)("worktreeBase.stopped", { cause, fix }),
  );
}
