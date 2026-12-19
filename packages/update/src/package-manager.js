// package manager の判定と、版の指定の形（`^`・`~`・固定）を保つ導入のコマンドの組み立て。
// 本体の src/update/package-manager.ts と同じ規則。

import { existsSync } from "node:fs";
import path from "node:path";

export const SPECDOJO_PACKAGE = "specdojo";
/** 入っているときだけ specdojo と同じ回で上げる同梱パッケージ。 */
export const COMPANION_PACKAGES = ["@specdojo/docs-lint", "@specdojo/docs-site"];

const LOCKFILES = [
  { file: "pnpm-lock.yaml", manager: "pnpm" },
  { file: "yarn.lock", manager: "yarn" },
  { file: "package-lock.json", manager: "npm" },
  { file: "npm-shrinkwrap.json", manager: "npm" },
];

/**
 * lockfile から package manager を決める。lockfile が無いときは npm とする。
 * @param {string} repoRoot
 * @returns {{ manager: "npm" | "pnpm" | "yarn"; lockfile: string | undefined }}
 */
export function detectPackageManager(repoRoot) {
  for (const { file, manager } of LOCKFILES) {
    if (existsSync(path.join(repoRoot, file))) {
      return { manager: /** @type {"npm" | "pnpm" | "yarn"} */ (manager), lockfile: file };
    }
  }
  return { manager: "npm", lockfile: undefined };
}

/** @param {string} spec */
function specForm(spec) {
  const trimmed = spec.trim();
  if (/^\^\d/u.test(trimmed)) return "caret";
  if (/^~\d/u.test(trimmed)) return "tilde";
  if (/^=?\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.+-]+)?$/u.test(trimmed)) return "exact";
  return "other";
}

/**
 * package.json の devDependencies・dependencies から、名前の一致する依存を返す。
 * @param {unknown} packageJson
 * @param {string} name
 */
export function findDeclaredDependency(packageJson, name) {
  if (typeof packageJson !== "object" || packageJson === null) return undefined;
  for (const section of /** @type {const} */ (["devDependencies", "dependencies"])) {
    const deps = /** @type {Record<string, unknown>} */ (packageJson)[section];
    if (typeof deps !== "object" || deps === null) continue;
    const spec = /** @type {Record<string, unknown>} */ (deps)[name];
    if (typeof spec === "string") return { name, section, spec, form: specForm(spec) };
  }
  return undefined;
}

/**
 * @param {import("./package-manager.d.ts").InstallTarget} target
 */
function installArgument(target) {
  if (target.tarballPath) return target.tarballPath;
  const { name, form } = target.dependency;
  if (form === "caret") return `${name}@^${target.version}`;
  if (form === "tilde") return `${name}@~${target.version}`;
  return `${name}@${target.version}`;
}

/**
 * 依存の区分と固定の指定かどうかで束ね、package manager ごとの追加のコマンドにする。
 * @param {"npm" | "pnpm" | "yarn"} manager
 * @param {readonly import("./package-manager.d.ts").InstallTarget[]} targets
 * @returns {import("./package-manager.d.ts").Command[]}
 */
export function buildInstallCommands(manager, targets) {
  /** @type {Map<string, { section: string; exact: boolean; args: string[] }>} */
  const groups = new Map();
  for (const target of targets) {
    const exact = target.dependency.form === "exact" && !target.tarballPath;
    const key = `${target.dependency.section}:${exact ? "exact" : "range"}`;
    const group = groups.get(key) ?? { section: target.dependency.section, exact, args: [] };
    group.args.push(installArgument(target));
    groups.set(key, group);
  }
  return [...groups.keys()].sort().map((key) => {
    const group = /** @type {{ section: string; exact: boolean; args: string[] }} */ (
      groups.get(key)
    );
    const args = manager === "npm" ? ["install"] : ["add"];
    if (group.section === "devDependencies") {
      args.push(manager === "yarn" ? "--dev" : manager === "pnpm" ? "-D" : "--save-dev");
    }
    if (group.exact) args.push(manager === "yarn" ? "--exact" : "--save-exact");
    return { command: manager, args: [...args, ...group.args] };
  });
}

/** @param {{ command: string; args: readonly string[] }} command */
export function formatCommand(command) {
  return [command.command, ...command.args]
    .map((part) => (/^[\w@^~./:=-]+$/u.test(part) ? part : `'${part.replaceAll("'", `'\\''`)}'`))
    .join(" ");
}
