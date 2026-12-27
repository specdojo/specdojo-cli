import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sharedTranslator } from "../shared/messages/index.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { npmExecutable, spawnInvocation } from "../shared/platform-spawn.js";
import { initTranslator } from "./messages/index.js";

// `init` が package.json に足した依存を package-lock.json にも足す（PJR-KYX0）。Dev Container の
// post-create.sh は lock があると `npm ci` を流し、package.json と合わない lock では失敗するため。
// lock は利用者が管理するファイルなので、既存の項目が変わる更新は元に戻し、手順の案内だけにする。

const LOCKFILE = "package-lock.json";
const NPM_TIMEOUT_MS = 5 * 60 * 1000;
const MAX_LISTED_ENTRIES = 5;
const MAX_ERROR_LINES = 3;

/** `--ignore-scripts`: lock だけを更新するときも、npm は root の prepare などを流すため。 */
export const LOCKFILE_SYNC_ARGS: readonly string[] = [
  "install",
  "--package-lock-only",
  "--ignore-scripts",
  "--no-audit",
  "--no-fund",
  "--fetch-retries=1",
];

export type LockfileNpmResult = { ok: true } | { ok: false; reason: string };
export type LockfileNpmRunner = (repoRoot: string) => LockfileNpmResult;

/** `manual`: lock は元のまま。利用者が `npm install` を流すまで `npm ci` は失敗する。 */
export type LockfileSyncOutcome = "unneeded" | "updated" | "manual";

type JsonObject = Record<string, unknown>;

function record(value: unknown): JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as JsonObject)
    : {};
}

function parseRecord(content: string): JsonObject {
  try {
    return record(JSON.parse(content));
  } catch {
    return {};
  }
}

function declaredSpec(manifest: JsonObject, name: string): unknown {
  return record(manifest.dependencies)[name] ?? record(manifest.devDependencies)[name];
}

/** package.json の指定と lock の記録が合わない依存。`packages` の無い旧形式の lock は名前だけを見る。 */
function unlockedDependencies(
  manifest: JsonObject,
  lock: JsonObject,
  names: readonly string[],
): string[] {
  if (lock.packages === undefined) {
    return names.filter((name) => !Object.hasOwn(record(lock.dependencies), name));
  }
  const root = record(record(lock.packages)[""]);
  return names.filter((name) => {
    const locked = declaredSpec(root, name);
    return locked === undefined || locked !== (declaredSpec(manifest, name) ?? locked);
  });
}

/** 更新で消えたか、入る版や取得元が変わった既存の項目。 */
function changedEntries(before: JsonObject, after: JsonObject): string[] {
  return Object.entries(before)
    .filter(([key, value]) => {
      if (key === "") return false;
      if (!Object.hasOwn(after, key)) return true;
      const updated = record(after[key]);
      return ["version", "resolved", "integrity", "link"].some((field) => {
        const original = record(value)[field];
        return original !== undefined && original !== updated[field];
      });
    })
    .map(([key]) => key);
}

function runNpm(repoRoot: string): LockfileNpmResult {
  const invocation = spawnInvocation(npmExecutable(), LOCKFILE_SYNC_ARGS);
  const result = spawnSync(invocation.command, invocation.args, {
    cwd: repoRoot,
    encoding: "utf8",
    stdio: ["ignore", "ignore", "pipe"],
    timeout: NPM_TIMEOUT_MS,
    ...invocation.options,
  });
  if (result.error) return { ok: false, reason: result.error.message };
  if (result.status === 0) return { ok: true };
  const errors = result.stderr
    .split(/\r?\n/u)
    .filter((line) => /^npm (?:error|ERR!)/u.test(line))
    .map((line) => line.replace(/^npm (?:error|ERR!)\s*/u, ""))
    .filter((line) => line !== "")
    .slice(0, MAX_ERROR_LINES);
  return { ok: false, reason: errors.join(" / ") || `npm exit ${result.status ?? "unknown"}` };
}

export function syncLockfile(opts: {
  repoRoot: string;
  /** `init` が package.json に足す依存の名前。 */
  names: readonly string[];
  dryRun: boolean;
  locale: OutputLocale;
  runNpm?: LockfileNpmRunner;
}): LockfileSyncOutcome {
  const { repoRoot, names } = opts;
  const packagePath = join(repoRoot, "package.json");
  const lockPath = join(repoRoot, LOCKFILE);
  if (names.length === 0 || !existsSync(packagePath) || !existsSync(lockPath)) return "unneeded";

  const t = initTranslator(opts.locale);
  const print = (line: string): boolean => process.stdout.write(`${line}\n`);
  const manual = (reason: string): LockfileSyncOutcome => {
    print(t("lockfile.kept", { path: LOCKFILE, reason }));
    return "manual";
  };

  const packageContent = readFileSync(packagePath, "utf8");
  const lockContent = readFileSync(lockPath, "utf8");
  const manifest = parseRecord(packageContent);
  const lock = parseRecord(lockContent);
  if (unlockedDependencies(manifest, lock, names).length === 0) return "unneeded";
  // `packages` の無い lock は npm が全体を新しい形式へ書き直すため、利用者に任せる。
  if (lock.packages === undefined) return manual(t("lockfile.oldFormat"));
  if (opts.dryRun) {
    print(sharedTranslator(opts.locale)("scaffold.wouldUpdate", { path: LOCKFILE }));
    return "unneeded";
  }

  print(t("lockfile.updating", { path: LOCKFILE, command: `npm ${LOCKFILE_SYNC_ARGS.join(" ")}` }));
  const result = (opts.runNpm ?? runNpm)(repoRoot);
  if (readFileSync(packagePath, "utf8") !== packageContent) {
    writeFileSync(packagePath, packageContent, "utf8");
  }
  const restore = (reason: string): LockfileSyncOutcome => {
    writeFileSync(lockPath, lockContent, "utf8");
    return manual(reason);
  };
  if (!result.ok) return restore(result.reason);

  const updated = existsSync(lockPath) ? parseRecord(readFileSync(lockPath, "utf8")) : {};
  const before = record(lock.packages);
  const after = record(updated.packages);
  const changed = changedEntries(before, after);
  if (changed.length > 0) {
    const listed = changed.slice(0, MAX_LISTED_ENTRIES).join(", ");
    const entries = changed.length > MAX_LISTED_ENTRIES ? `${listed}, ...` : listed;
    return restore(t("lockfile.wouldChange", { count: changed.length, entries }));
  }
  const missing = unlockedDependencies(manifest, updated, names);
  if (missing.length > 0) return restore(t("lockfile.notAdded", { names: missing.join(", ") }));

  const count = Object.keys(after).filter((key) => !Object.hasOwn(before, key)).length;
  print(t("lockfile.updated", { path: LOCKFILE, count }));
  return "updated";
}
