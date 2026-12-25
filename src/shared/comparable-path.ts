import { existsSync, realpathSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

// Windows は同じ場所を短い名前（8.3 形式、`RUNNER~1`）と長い名前の 2 通りで表せる。Git と
// `realpathSync.native` は長い名前を返し、`resolve` と `realpathSync` は書かれた綴りを残すため、
// 両者をそのまま比べると同じ場所を別の場所とみなす（PJR-WR0Y・PJR-3XEB）。
// 短い名前らしい部分（`~` と数字）を含むパスだけを直し、ほかのパスと Windows 以外の動きは変えない。
const SHORT_NAME = /~\d/;

/** Replaced in tests, where a short name cannot be made on the file system. */
export type ShortNameExpansion = { platform: string; native: (path: string) => string };

const system: ShortNameExpansion = {
  platform: process.platform,
  native: (path) => realpathSync.native(path),
};

/**
 * `path` with its Windows short names written in full. A part that does not exist yet (a worktree
 * to be created) is kept as written. Returns `path` unchanged on other platforms.
 */
export function expandShortPathNames(path: string, expansion: ShortNameExpansion = system): string {
  if (expansion.platform !== "win32" || !SHORT_NAME.test(path)) return path;
  const missing: string[] = [];
  let existing = path;
  while (!existsSync(existing)) {
    const parent = dirname(existing);
    if (parent === existing) return path;
    missing.unshift(basename(existing));
    existing = parent;
  }
  try {
    return join(expansion.native(existing), ...missing);
  } catch {
    return path;
  }
}

/** `realpathSync` whose result can be compared with a path reported by Git. */
export function comparableRealPath(path: string, expansion: ShortNameExpansion = system): string {
  return expandShortPathNames(realpathSync(path), expansion);
}

/** Whether two paths are written the same, apart from Windows short names. Symlinks are kept. */
export function isSamePlace(
  left: string,
  right: string,
  expansion: ShortNameExpansion = system,
): boolean {
  return (
    expandShortPathNames(resolve(left), expansion) ===
    expandShortPathNames(resolve(right), expansion)
  );
}
