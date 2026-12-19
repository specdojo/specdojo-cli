export interface ParsedVersion {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

export function parseVersion(value: string): ParsedVersion | undefined;
export function compareVersions(left: string, right: string): number;
export function changelogSectionsBetween(
  changelog: string,
  fromVersion: string,
  toVersion: string,
): { version: string; body: string }[];
