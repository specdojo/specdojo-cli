// 版の比較と CHANGELOG の範囲の切り出し。本体の src/update/version.ts と同じ規則で、本体のコードは
// 読み込まない（道具は単体で動く）。

const VERSION_PATTERN = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/u;

/** @param {string} value */
export function parseVersion(value) {
  const match = VERSION_PATTERN.exec(value.trim());
  if (!match) return undefined;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split(".") : [],
  };
}

/** @param {string} left @param {string} right */
function comparePrereleaseIdentifier(left, right) {
  const leftNumeric = /^\d+$/u.test(left);
  const rightNumeric = /^\d+$/u.test(right);
  if (leftNumeric && rightNumeric) return Number(left) - Number(right);
  if (leftNumeric) return -1;
  if (rightNumeric) return 1;
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * semver の優先順位で比べる。負なら left が古く、正なら left が新しい。
 * @param {string} left
 * @param {string} right
 */
export function compareVersions(left, right) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  if (!a || !b) throw new Error(`Cannot compare versions: ${left} and ${right}`);
  for (const key of /** @type {const} */ (["major", "minor", "patch"])) {
    if (a[key] !== b[key]) return a[key] - b[key];
  }
  if (a.prerelease.length === 0 || b.prerelease.length === 0) {
    return b.prerelease.length - a.prerelease.length;
  }
  const length = Math.max(a.prerelease.length, b.prerelease.length);
  for (let index = 0; index < length; index += 1) {
    const leftPart = a.prerelease[index];
    const rightPart = b.prerelease[index];
    if (leftPart === undefined) return -1;
    if (rightPart === undefined) return 1;
    const diff = comparePrereleaseIdentifier(leftPart, rightPart);
    if (diff !== 0) return diff;
  }
  return 0;
}

const SECTION_HEADING = /^## \[([^\]]+)\]/u;

/**
 * CHANGELOG.md のうち、from より新しく to 以下の `## [版]` の節を古い版から順に返す。
 * @param {string} changelog
 * @param {string} fromVersion
 * @param {string} toVersion
 * @returns {{ version: string; body: string }[]}
 */
export function changelogSectionsBetween(changelog, fromVersion, toVersion) {
  /** @type {{ version: string; body: string }[]} */
  const sections = [];
  /** @type {{ version: string; lines: string[] } | undefined} */
  let current;
  const flush = () => {
    if (current && parseVersion(current.version)) {
      sections.push({ version: current.version, body: current.lines.join("\n").trimEnd() });
    }
  };
  for (const line of changelog.split(/\r?\n/u)) {
    const heading = SECTION_HEADING.exec(line);
    if (heading) {
      flush();
      current = { version: heading[1] ?? "", lines: [line] };
      continue;
    }
    if (line.startsWith("# ")) {
      flush();
      current = undefined;
      continue;
    }
    current?.lines.push(line);
  }
  flush();
  return sections
    .filter(
      (section) =>
        compareVersions(section.version, fromVersion) > 0 &&
        compareVersions(section.version, toVersion) <= 0,
    )
    .sort((a, b) => compareVersions(a.version, b.version));
}
