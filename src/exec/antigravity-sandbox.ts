import { readFileSync } from "node:fs";

/**
 * PJR-NE6A: agy の `--sandbox` は Linux では kernel namespace（nsjail）で端末のコマンドを隔離し、
 * その中で `/proc` を mount し直す。Docker などのコンテナは `/proc/kcore` などを bind mount で
 * 覆っており、kernel はそうした `/proc` を持つ環境で権限のない procfs の mount を拒む。その環境では
 * `sbox: mount proc: operation not permitted` となり、agy 1.5.25 では端末のコマンドがすべて
 * `connecting to sandbox server` で失敗する。agy を呼ばずにこの前提をファイルの読み取りだけで判定する。
 */
export type AntigravitySandboxProbe = { usable: true } | { usable: false; reason: string };

export const ANTIGRAVITY_SANDBOX_FALLBACK_ENV = "SPECDOJO_AGY_SANDBOX_FALLBACK";

type ReadText = (path: string) => string | undefined;

function readTextOrUndefined(path: string): string | undefined {
  try {
    return readFileSync(path, "utf8");
  } catch {
    // 読めない値は判定に使わない（呼び出し側で「判定できない」として扱う）。
    return undefined;
  }
}

function unescapeMountPath(value: string): string {
  return value.replace(/\\([0-7]{3})/gu, (_, octal: string) =>
    String.fromCharCode(Number.parseInt(octal, 8)),
  );
}

/** `/proc` の下を覆う mount（binfmt_misc を除く）の mount point を返す。 */
export function overmountedProcPaths(mountinfo: string): string[] {
  const paths: string[] = [];
  for (const line of mountinfo.split("\n")) {
    const separator = line.indexOf(" - ");
    if (separator < 0) continue;
    const fields = line.slice(0, separator).split(" ");
    const fsType = line.slice(separator + 3).split(" ")[0];
    const mountPoint = fields[4] === undefined ? undefined : unescapeMountPath(fields[4]);
    if (!mountPoint?.startsWith("/proc/") || fsType === "binfmt_misc") continue;
    paths.push(mountPoint);
  }
  return [...new Set(paths)].sort();
}

/**
 * Linux 以外は agy 自身の仕組み（macOS の Seatbelt など）に任せ、使えるとみなす。
 * mountinfo が読めないときは判定できないため、今の守りのまま `--sandbox` を残す。
 */
export function probeAntigravitySandbox(
  options: { platform?: NodeJS.Platform; readText?: ReadText } = {},
): AntigravitySandboxProbe {
  if ((options.platform ?? process.platform) !== "linux") return { usable: true };
  const readText = options.readText ?? readTextOrUndefined;
  const limits: Array<[string, string]> = [
    ["/proc/sys/user/max_user_namespaces", "0"],
    ["/proc/sys/kernel/unprivileged_userns_clone", "0"],
    ["/proc/sys/kernel/apparmor_restrict_unprivileged_userns", "1"],
  ];
  for (const [path, blocked] of limits) {
    if (readText(path)?.trim() === blocked) {
      return { usable: false, reason: `user namespaces are unavailable (${path}=${blocked})` };
    }
  }
  const mountinfo = readText("/proc/self/mountinfo");
  if (mountinfo === undefined) return { usable: true };
  const covered = overmountedProcPaths(mountinfo);
  if (covered.length > 0) {
    const shown = covered.slice(0, 3).join(", ") + (covered.length > 3 ? ", ..." : "");
    return {
      usable: false,
      reason: `/proc has overmounted paths (${shown}), so the sandbox cannot mount proc`,
    };
  }
  return { usable: true };
}

function isSandboxFlag(arg: string): boolean {
  return arg === "--sandbox" || arg === "-sandbox";
}

/**
 * `--sandbox` が渡され、sandbox が動かない環境では外して起動する。
 * `SPECDOJO_AGY_SANDBOX_FALLBACK=fail` のときは外さずに止める。
 * 許可ルール（`--settings`）は `--sandbox` と独立して渡すため、外しても deny はそのまま効く。
 */
export function resolveAntigravitySandboxArguments(
  providerArgs: readonly string[],
  options: { env: NodeJS.ProcessEnv; probe: () => AntigravitySandboxProbe },
): { args: string[]; notice?: string } {
  if (!providerArgs.some(isSandboxFlag)) return { args: [...providerArgs] };
  const result = options.probe();
  if (result.usable) return { args: [...providerArgs] };
  const policy = options.env[ANTIGRAVITY_SANDBOX_FALLBACK_ENV]?.trim() || "drop";
  if (policy === "fail") {
    throw new Error(
      `agy terminal sandbox is unusable: ${result.reason}; ` +
        `unset ${ANTIGRAVITY_SANDBOX_FALLBACK_ENV} to launch without --sandbox`,
    );
  }
  if (policy !== "drop") {
    throw new Error(
      `Invalid ${ANTIGRAVITY_SANDBOX_FALLBACK_ENV}: ${policy} (expected drop or fail)`,
    );
  }
  return {
    args: providerArgs.filter((arg) => !isSandboxFlag(arg)),
    notice:
      `specdojo agent launch: dropped --sandbox because the agy terminal sandbox is unusable: ` +
      `${result.reason}. Session permission rules still apply.`,
  };
}
