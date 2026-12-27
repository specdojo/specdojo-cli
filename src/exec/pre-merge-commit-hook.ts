import { accessSync, constants, existsSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { gitResult } from "../shared/git.js";

const HOOK = "pre-merge-commit";

// lefthook と husky は hook の入口のファイルを置き、中身は別のファイルで決める。入口だけがあり、
// この hook の中身が無い場合は、何も流れないので hook が無いものとして扱う。
const LEFTHOOK_ENTRY = /^\s*call_lefthook\s+run\s+["']?pre-merge-commit\b/mu;
const HUSKY_ENTRY = /^\s*(?:\.|source)\s+"\$\(dirname (?:-- )?"\$0"\)\/h"\s*$/mu;

const LEFTHOOK_CONFIGS = ["lefthook", ".lefthook", ".config/lefthook"].flatMap((name) =>
  [name, `${name}-local`].flatMap((stem) =>
    ["yml", "yaml", "json", "jsonc", "toml"].map((extension) => `${stem}.${extension}`),
  ),
);

// lefthook の設定を文字列で調べる。別のファイルを取り込む設定（extends・remotes）と、設定が
// 見つからない場合は中身を確かめられないため、hook があるものとして扱う。
function lefthookMayRunHook(repoRoot: string): boolean {
  if (process.env.LEFTHOOK_CONFIG) return true;
  const configs = LEFTHOOK_CONFIGS.map((name) => join(repoRoot, name)).filter((path) =>
    existsSync(path),
  );
  if (configs.length === 0) return true;
  return configs.some((path) =>
    /\bpre-merge-commit\b|^\s*\[*["']?(?:extends|remotes?)\b/mu.test(readFileSync(path, "utf8")),
  );
}

/**
 * Whether `git merge` in `repoRoot` would run a `pre-merge-commit` hook that does something. The
 * hook is looked up where Git looks (`core.hooksPath` included). When in doubt the answer is true:
 * the caller then uses a merge commit, which runs the hook as Git does.
 */
export function runsPreMergeCommitHook(repoRoot: string): boolean {
  const located = gitResult(repoRoot, ["rev-parse", "--git-path", `hooks/${HOOK}`]);
  if (located.status !== 0) return true;
  const entry = resolve(repoRoot, String(located.stdout).trim());
  if (!statSync(entry, { throwIfNoEntry: false })?.isFile()) return false;
  if (process.platform !== "win32") {
    try {
      accessSync(entry, constants.X_OK);
    } catch {
      // Git は実行できない hook を流さない。
      return false;
    }
  }
  const script = readFileSync(entry, "utf8");
  if (LEFTHOOK_ENTRY.test(script)) return lefthookMayRunHook(repoRoot);
  if (HUSKY_ENTRY.test(script) && basename(dirname(entry)) === "_") {
    return existsSync(join(dirname(dirname(entry)), HOOK));
  }
  return true;
}
