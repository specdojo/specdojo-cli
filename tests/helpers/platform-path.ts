import { existsSync, realpathSync } from "node:fs";
import { join, resolve, sep } from "node:path";

/**
 * The absolute path a POSIX-style fixture path resolves to, with `/` separators.
 * On POSIX it returns the path unchanged; on Windows `/work/app` becomes `D:/work/app`
 * (the drive of the current directory), as the product resolves it.
 */
export function resolvedSlashPath(path: string): string {
  return resolve(path).replaceAll("\\", "/");
}

/** Absolute file permission target using agy's documented Windows normalization. */
export function antigravityPermissionPath(root: string, ...parts: string[]): string {
  const absolute = resolve(root);
  const canonical = existsSync(absolute) ? realpathSync(absolute) : absolute;
  const target = join(canonical, ...parts).replaceAll("\\", "/");
  return sep === "\\" ? target.replace(/^[A-Za-z]:/u, "") : target;
}
