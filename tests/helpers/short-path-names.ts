// Windows の短い名前（8.3 形式）は Windows でしか作れないため、短い名前を長い名前へ直す所を
// 差し替えて、同じ場所を 2 通りに表したパスをほかの OS で再現する（PJR-3XEB）。
import type * as ComparablePath from "../../src/shared/comparable-path.js";

/** Short name → long name, replaced in every path handed to the stand-in. */
export type ShortNamePairs = Array<[short: string, long: string]>;

/**
 * The module with Windows behavior: a path that contains a short name of `pairs` is rewritten to
 * the long name, as `realpathSync.native` does on Windows.
 */
export function withWindowsShortNames(
  actual: typeof ComparablePath,
  pairs: ShortNamePairs,
): typeof ComparablePath {
  const expansion: ComparablePath.ShortNameExpansion = {
    platform: "win32",
    native: (path) => pairs.reduce((value, [short, long]) => value.replaceAll(short, long), path),
  };
  return {
    ...actual,
    expandShortPathNames: (path) => actual.expandShortPathNames(path, expansion),
    comparableRealPath: (path) => actual.comparableRealPath(path, expansion),
    isSamePlace: (left, right) => actual.isSamePlace(left, right, expansion),
  };
}
