import { statSync } from "node:fs";

function isDirectory(path: string): boolean {
  return statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;
}

function isSystemDirectory(path: string, environment: NodeJS.ProcessEnv): boolean {
  const systemRoot = environment.SystemRoot ?? environment.windir;
  if (!systemRoot) return false;
  const normalized = (value: string): string => value.replaceAll("/", "\\").toLowerCase();
  return normalized(path) === normalized(`${systemRoot}\\system32`);
}

/**
 * The home directory Git for Windows uses. Follows `setup_windows_environment()` in Git's
 * `compat/mingw.c`: `HOME`; else `HOMEDRIVE` and `HOMEPATH` joined, unless that is not a directory
 * (a disconnected network share) or is the system directory (services and secondary logons); else
 * `USERPROFILE`. `os.homedir()` looks only at the last one.
 *
 * Pass `process.env` itself on Windows: a copy of it no longer ignores the case of the names.
 */
export function windowsGitHome(environment: NodeJS.ProcessEnv): string | undefined {
  const { HOME, HOMEDRIVE, HOMEPATH, USERPROFILE } = environment;
  if (HOME !== undefined) return HOME;
  if (HOMEDRIVE !== undefined && HOMEPATH !== undefined) {
    const share = `${HOMEDRIVE}${HOMEPATH}`;
    if (!isSystemDirectory(share, environment) && isDirectory(share)) return share;
  }
  return USERPROFILE;
}
