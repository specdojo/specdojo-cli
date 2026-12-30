// 開発サーバを外部へ公開する起動を、脆弱な Vite のままでは止める（GHSA-p4f5-76q4-ffq7）。
// bin が tsx なしで読み込むため JavaScript で書く。
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { BlockList, isIP } from "node:net";

export const ADVISORY_URL = "https://github.com/advisories/GHSA-p4f5-76q4-ffq7";

// [影響を受ける最初の版, 修正版]。8.1.7 以降の 8.1 系のように、間の版は修正済み。
const VULNERABLE_RANGES = [
  ["4.0.0", "6.4.6"],
  ["7.0.0", "7.3.8"],
  ["8.0.0", "8.1.7"],
  ["8.2.0", "8.2.5"],
  ["8.3.0", "8.3.7"],
];

const loopback = new BlockList();
loopback.addSubnet("127.0.0.0", 8, "ipv4");
loopback.addAddress("::1", "ipv6");

function parseVersion(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/.exec(version);
  if (!match) return undefined;
  return { numbers: match.slice(1, 4).map(Number), prerelease: match[4] !== undefined };
}

function compare(version, base) {
  const { numbers } = parseVersion(base);
  for (let index = 0; index < 3; index += 1) {
    if (version.numbers[index] !== numbers[index]) return version.numbers[index] - numbers[index];
  }
  // プレリリースは同じ番号の正式版より前とする。
  return version.prerelease ? -1 : 0;
}

/** 版が読み取れないときは undefined。 */
export function isVulnerableVite(version) {
  const parsed = typeof version === "string" ? parseVersion(version) : undefined;
  if (!parsed) return undefined;
  return VULNERABLE_RANGES.some(
    ([from, fixed]) => compare(parsed, from) >= 0 && compare(parsed, fixed) < 0,
  );
}

// VitePress は引数を minimist で読み、host をそのまま Vite の server.host に渡す。同じ読み方をする。
function hostValues(args) {
  const values = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") break;
    if (arg.startsWith("--host=")) {
      values.push(arg.slice("--host=".length));
    } else if (arg === "--no-host") {
      values.push(false);
    } else if (arg === "--host") {
      const next = args[index + 1];
      if (next !== undefined && next !== "--" && !/^(-|--)[^-]/.test(next)) {
        values.push(next);
        index += 1;
      } else {
        values.push(true);
      }
    }
  }
  return values;
}

function isLoopbackHost(host) {
  const name = host.toLowerCase().replace(/^\[(.*)\]$/, "$1");
  if (name === "localhost") return true;
  const family = isIP(name);
  return family !== 0 && loopback.check(name, family === 4 ? "ipv4" : "ipv6");
}

/** VitePress の開発サーバの引数が、自分の端末の外からの接続を受け付ける指定か。 */
export function acceptsExternalConnections(args) {
  const values = hostValues(args);
  if (values.length === 0) return false;
  // 複数回の指定は配列になり、Node が host を無視して全アドレスで待ち受けることがある。
  // boolean の後の指定は上書きになる。
  let host = values[0];
  for (const value of values.slice(1)) {
    if (typeof host !== "boolean") return true;
    host = value;
  }
  if (typeof host === "boolean") return host;
  return !isLoopbackHost(host);
}

/** VitePress が読み込む Vite の版。分からないときは undefined。 */
export function resolveViteVersion(vitepressPackagePath) {
  try {
    const vitePackagePath = createRequire(vitepressPackagePath).resolve("vite/package.json");
    const { name, version } = JSON.parse(readFileSync(vitePackagePath, "utf8"));
    // 別名で差し替えた別の package は、版の体系が違うため判定しない。
    return name === "vite" && typeof version === "string" ? version : undefined;
  } catch {
    return undefined;
  }
}

/** 起動を止めるときは利用者へ示す文、起動してよいときは undefined。 */
export function devExposureError(args, vitepressPackagePath) {
  if (!acceptsExternalConnections(args)) return undefined;
  const version = resolveViteVersion(vitepressPackagePath);
  const vulnerable = isVulnerableVite(version);
  if (vulnerable === false) return undefined;
  const found =
    vulnerable === undefined
      ? "The Vite version used by VitePress could not be determined, so it is treated as vulnerable."
      : `VitePress is using Vite ${version}, which is vulnerable.`;
  return `specdojo-docs-site: refusing to start a dev server that accepts external connections.
${found}
An exposed Vite dev server can run arbitrary code without authentication:
${ADVISORY_URL}

To expose the server, add this to the package.json of your repository (the root one;
overrides inside @specdojo/docs-site have no effect), then run "npm install":

  "overrides": {
    "vitepress": {
      "vite": "^6.4.6"
    }
  }

Check the result with "npm ls vite". If the old version remains, recreate node_modules and
package-lock.json.

To use the server from this machine only, start it without --host (or with --host 127.0.0.1):

  npx specdojo-docs-site dev .`;
}
