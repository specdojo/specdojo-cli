/**
 * Oldest git that can integrate product repositories (`repos`): the pre-integration check uses
 * `git merge-tree --write-tree`, added in 2.38.
 */
export const PRODUCT_INTEGRATION_MIN_GIT = "2.38";

/** `2.39.5` of `git version 2.39.5 (Apple Git-154)`; undefined when the text has no version. */
export function gitVersionNumber(versionText: string): string | undefined {
  return /\b\d+\.\d+(?:\.\d+)*/u.exec(versionText)?.[0];
}

/**
 * The version when it is older than `required` (`<major>.<minor>`), else undefined. A version that
 * cannot be read is not reported: stopping a run needs a version known to be too old.
 */
export function gitVersionBelow(versionText: string, required: string): string | undefined {
  const version = gitVersionNumber(versionText);
  if (!version) return undefined;
  const [major = 0, minor = 0] = version.split(".").map(Number);
  const [requiredMajor = 0, requiredMinor = 0] = required.split(".").map(Number);
  const older = major < requiredMajor || (major === requiredMajor && minor < requiredMinor);
  return older ? version : undefined;
}
