import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { specdojoPackageRootDir } from "../shared/package-paths.js";
import {
  isAgentProtectedConfigPath,
  PROTECTED_DIRECTORY_PREFIXES,
  PROTECTED_EXACT_PATHS,
} from "./agent-protected-config.js";

export type AntigravityRole = "edit" | "review" | "report" | "orchestrator";

// PJR-917V: edit は `command(*)` を許すため、write_file の deny を通らずに書き換えうる使い方を
// command の deny でも止める。agy の `command(...)` は単語単位の前方一致なので、書き換えの
// オプションが先頭に来る書き方だけを止められる。`find . -delete` のように後ろに来る書き方や
// 任意のコマンドでの書き込みは止めきれないため、保護設定と Git 状態の runner 側の検出を正とする。
export const ANTIGRAVITY_WRITE_COMMAND_DENY = [
  "sed -i",
  "sed --in-place",
  "sed -E -i",
  "sed -Ei",
  "sed -r -i",
  "sed -ri",
  "sed -n -i",
  "sed -ni",
  "sort -o",
  "sort --output",
] as const;

// HEAD と local config 以外の Git metadata（ほかの branch・tag・stash・worktree・object）は
// runner の Git 状態の検査が見ないため、それらを書き換える git のサブコマンドを止める。
export const ANTIGRAVITY_GIT_WRITE_ACTIONS = [
  "add",
  "commit",
  "config",
  "reset",
  "update-ref",
  "tag",
  "stash",
  "checkout",
  "switch",
  "rebase",
  "merge",
  "cherry-pick",
  "revert",
  "am",
  "worktree",
  "gc",
  "prune",
  "branch -f",
  "branch --force",
  "branch -d",
  "branch -D",
  "branch --delete",
  "branch -m",
  "branch -M",
  "branch --move",
  "branch -c",
  "branch -C",
  "branch --copy",
] as const;
type Permissions = { allow: string[]; deny: string[]; ask: string[] };

export function antigravityRole(value: string): AntigravityRole {
  if (["edit", "review", "report", "orchestrator"].includes(value)) {
    return value as AntigravityRole;
  }
  throw new Error(`Invalid Antigravity role: ${value}`);
}

function canonicalRoot(root: string): string {
  const absolute = resolve(root);
  const normalized = (existsSync(absolute) ? realpathSync(absolute) : absolute).replaceAll(
    "\\",
    "/",
  );
  // The permission syntax has no escaping for parentheses or the global wildcard.
  if (/[()*\r\n]/u.test(normalized)) {
    throw new Error(`Unsupported Antigravity workspace path: ${normalized}`);
  }
  return normalized.replace(/\/$/u, "") + "/";
}

function permissionRoot(root: string): string {
  // agy normalizes Windows permission targets by removing the drive and using `/`.
  // Keep the drive in workspace arguments and filesystem lookups.
  // https://antigravity.google/docs/permissions?tab=cli
  return sep === "\\" ? root.replace(/^[A-Za-z]:/u, "") : root;
}

/** One settings object per launch: never read or modify the user's global settings. */
export function buildAntigravitySession(options: {
  role: AntigravityRole;
  cwd: string;
  repoRoots: readonly string[];
  referenceRoots?: readonly string[];
}): { roots: string[]; settings: Record<string, unknown> & { permissions: Permissions } } {
  const { role, cwd } = options;
  const roots = [...new Set([cwd, ...options.repoRoots].map(canonicalRoot))];
  const localProfile = join(cwd, ".specdojo", "antigravity", `settings.${role}.json`);
  const templatePath = join(
    specdojoPackageRootDir(),
    "templates",
    "antigravity",
    `settings.${role}.json`,
  );
  const profilePath = existsSync(localProfile) ? localProfile : templatePath;
  const profile: unknown = JSON.parse(readFileSync(profilePath, "utf8"));
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) {
    throw new Error(`Invalid Antigravity settings: ${profilePath}`);
  }
  const settings = profile as Record<string, unknown>;
  const permissions: Permissions = { allow: [], deny: [], ask: [] };
  if (settings.permissions !== undefined) {
    if (
      !settings.permissions ||
      typeof settings.permissions !== "object" ||
      Array.isArray(settings.permissions)
    ) {
      throw new Error(`Invalid permissions in ${profilePath}`);
    }
    for (const name of ["allow", "deny", "ask"] as const) {
      const rules = (settings.permissions as Record<string, unknown>)[name] ?? [];
      if (!Array.isArray(rules) || rules.some((rule) => typeof rule !== "string")) {
        throw new Error(`Invalid permissions.${name} in ${profilePath}`);
      }
      permissions[name] = [...rules];
    }
  }

  if (role === "edit") {
    // Headless mode denies every command without an allow rule, and models pick
    // different commands each run. Allow commands broadly and rely on deny rules,
    // which take precedence over allow. Local profiles keep their own deny/ask.
    permissions.allow.push("command(*)");
  }

  const references = [...new Set((options.referenceRoots ?? []).map(canonicalRoot))];
  for (const workspaceRoot of [...new Set([...roots, ...references])]) {
    const root = permissionRoot(workspaceRoot);
    permissions.allow.push(`read_file(${root})`);
    if (references.includes(workspaceRoot)) permissions.deny.push(`write_file(${root})`);
    else if (role === "edit" || role === "orchestrator")
      permissions.allow.push(`write_file(${root})`);
    for (const secret of [
      ".env",
      ".env.local",
      ".env.development",
      ".env.development.local",
      ".env.test.local",
      ".env.production.local",
      ".env.production",
      ".env.test",
      ".env.staging",
      ".envrc",
      "secrets/",
      ".ssh/",
      ".aws/",
      ".gemini/",
      ".gnupg/",
      ".config/gcloud/",
      ".npmrc",
      ".netrc",
      "credentials.json",
      "id_rsa",
      "id_ed25519",
    ]) {
      permissions.deny.push(`read_file(${root}${secret})`);
    }
    permissions.deny.push(`write_file(${root}.git)`);
    if (role !== "orchestrator") {
      // Antigravity の規則は glob を書けないため、glob で保護する hook のスクリプト
      // （`tools/specdojo-*.mjs`）は、今あるファイルを列挙して 1 件ずつ拒否する。
      const toolsDir = join(workspaceRoot, "tools");
      const discovered = existsSync(workspaceRoot)
        ? [
            // ディレクトリの名前はリンクに替えたときだけ保護する。実際のディレクトリを足すと、
            // `.github/` などの保護の対象外のファイルまで拒否する。
            ...readdirSync(workspaceRoot, { withFileTypes: true })
              .filter((entry) => !entry.isDirectory())
              .map((entry) => entry.name),
            ...(existsSync(toolsDir) && statSync(toolsDir).isDirectory()
              ? readdirSync(toolsDir).map((name) => `tools/${name}`)
              : []),
          ].filter(isAgentProtectedConfigPath)
        : [];
      for (const protectedPath of new Set([
        ...PROTECTED_DIRECTORY_PREFIXES,
        ...PROTECTED_EXACT_PATHS,
        ...discovered,
      ])) {
        if (/[()*\r\n]/u.test(protectedPath)) {
          throw new Error(`Unsupported Antigravity protected path: ${protectedPath}`);
        }
        permissions.deny.push(`write_file(${root}${protectedPath})`);
      }
    }
  }
  if (role === "review" || role === "report") {
    // A command or MCP tool can write independently of write_file permissions.
    permissions.deny.push(
      "write_file(*)",
      "command(*)",
      "unsandboxed(*)",
      "mcp(*)",
      "execute_url(*)",
    );
  }
  permissions.deny.push("command(sudo)", "command(rm -rf)");
  for (const bin of ["", "/usr/bin/", "/usr/local/bin/"]) {
    permissions.deny.push(`command(${bin}git push)`, `command(${bin}gh)`);
    if (role !== "orchestrator") {
      for (const action of ANTIGRAVITY_GIT_WRITE_ACTIONS)
        permissions.deny.push(`command(${bin}git ${action})`);
      for (const usage of ANTIGRAVITY_WRITE_COMMAND_DENY)
        permissions.deny.push(`command(${bin}${usage})`);
    }
  }
  for (const name of ["allow", "deny", "ask"] as const)
    permissions[name] = [...new Set(permissions[name])];
  return {
    roots: [...new Set([...roots, ...references])],
    settings: { ...settings, agentMode: "", toolPermission: "request-review", permissions },
  };
}

export function antigravitySessionArguments(options: {
  role: AntigravityRole;
  cwd: string;
  repoRoots: readonly string[];
  referenceRoots?: readonly string[];
  providerArgs: readonly string[];
}): string[] {
  const { roots, settings } = buildAntigravitySession(options);
  const args: string[] = [];
  for (let index = 0; index < options.providerArgs.length; index++) {
    const arg = options.providerArgs[index];
    // Go-style flag parsers may also accept a single dash for long options.
    const flag = arg.startsWith("-") && !arg.startsWith("--") && arg.length > 2 ? `-${arg}` : arg;
    if (arg === "--") throw new Error("Antigravity provider argument terminator is not supported");
    if (
      [
        "-p",
        "-i",
        "--print",
        "--prompt",
        "--prompt-interactive",
        "--model",
        "--effort",
        "--input-format",
        "--output-format",
        "--json-schema",
        "--print-timeout",
        "--log-file",
      ].includes(flag)
    ) {
      const value = options.providerArgs[++index];
      if (value === undefined) throw new Error(`Missing value for ${arg}`);
      args.push(arg, value);
      continue;
    }
    if (flag === "--add-dir" || flag.startsWith("--add-dir=")) {
      const dir =
        flag === "--add-dir" ? options.providerArgs[++index] : flag.slice("--add-dir=".length);
      if (!dir || !roots.includes(canonicalRoot(resolve(options.cwd, dir)))) {
        throw new Error(`Undeclared Antigravity workspace: ${dir ?? "(missing)"}`);
      }
      continue;
    }
    if (
      /^--(?:settings|dangerously-skip-permissions|mode|project|new-project|continue|conversation|agent)(?:=|$)/u.test(
        flag,
      ) ||
      arg === "-c"
    ) {
      throw new Error(`Antigravity session permissions cannot be overridden: ${arg}`);
    }
    if (!arg.startsWith("-")) {
      throw new Error(`Use -p or -i for Antigravity prompts; unexpected argument: ${arg}`);
    }
    args.push(arg);
  }
  return [
    ...args,
    ...roots.flatMap((root) => [
      "--add-dir",
      sep === "\\" && root.endsWith(":/") ? root : root.replace(/\/$/u, "") || "/",
    ]),
    "--settings",
    JSON.stringify(settings),
  ];
}
