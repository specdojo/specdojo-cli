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

export type WorktreeBaseProblem = { cause: string; fix: string };

export type WorktreeBaseCheckOptions = {
  /** Directory to be made under the base. Omitted means the base itself. */
  target?: string;
  locale?: OutputLocale;
  probe?: WorktreeBaseProbe;
};

/**
 * Why no worktree can be made under `base`, and the command that fixes it (PJR-T7VV). Docker makes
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
  const chown = (path: string): string => `sudo chown "$(id -u):$(id -g)" ${shellQuote(path)}`;
  // Never suggest taking over a directory above the worktree base, such as /srv.
  if (!isInside(root, directory)) {
    return {
      cause: t("worktreeBase.parentNotWritable", { path: directory, base: root }),
      fix: `sudo mkdir -p ${shellQuote(root)} && ${chown(root)}`,
    };
  }
  const owner = probe.ownerId(directory);
  if (owner === probe.userId) {
    return {
      cause: t("worktreeBase.notWritable", { path: directory }),
      fix: `chmod u+rwx ${shellQuote(directory)}`,
    };
  }
  const cause =
    owner === 0
      ? t("worktreeBase.ownedByRoot", { path: directory })
      : t("worktreeBase.ownedByOther", { path: directory, owner: String(owner) });
  return { cause, fix: chown(directory) };
}

/** Stops with the cause and the fixing command before a worktree is made in an unwritable place. */
export function assertWorktreeBaseWritable(
  base: string,
  options: WorktreeBaseCheckOptions = {},
): void {
  const problem = worktreeBaseProblem(base, options);
  if (problem) throw new Error(sharedTranslator(options.locale)("worktreeBase.stopped", problem));
}
