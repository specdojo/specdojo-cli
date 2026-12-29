// agent の許可設定にある「読み取りの拒否」を読み、agent が読めないファイル名を前もって見つける
// （PJR-7F1M）。個票のファイル名は topic から作るため、`*secret*` のような拒否に当たると
// executor が完了条件を知らないまま作業して止まる。設定は読むだけで、変えも広げもしない。
//
// 読み取りを拒める仕組みがあるのは claude・opencode・antigravity だけである。codex の sandbox と
// copilot の `--deny-tool` は読み取りを拒まない。利用者のホーム（`~/.claude` など）の設定は対象外。
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { load as loadYaml } from "./yaml.js";

export type ReadDenyProvider = "claude" | "opencode" | "antigravity";

export type ReadDeny = {
  provider: ReadDenyProvider;
  /** 拒否を書いた設定ファイル（repo 相対）。 */
  source: string;
  pattern: string;
};

const CLAUDE_SETTINGS = [
  ".claude/settings.json",
  ".claude/settings.local.json",
  ".specdojo/claude/settings.edit.json",
  ".specdojo/claude/settings.review.json",
  ".specdojo/claude/settings.report.json",
];
const OPENCODE_CONFIG = "opencode.json";
const OPENCODE_AGENTS = ["opencode-executor", "opencode-review-executor", "opencode-reporter"].map(
  (name) => `.opencode/agents/${name}.md`,
);
const ANTIGRAVITY_SETTINGS = ["edit", "review", "report"].map(
  (role) => `.specdojo/antigravity/settings.${role}.json`,
);

// 読めない・壊れた設定は判定に使わない。壊れた設定の扱いは、それを使う agent の起動に任せる。
function readText(repoRoot: string, path: string): string | undefined {
  const file = join(repoRoot, path);
  if (!existsSync(file)) return undefined;
  try {
    return readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function readJson(repoRoot: string, path: string): Record<string, unknown> | undefined {
  const text = readText(repoRoot, path);
  if (text === undefined) return undefined;
  try {
    return asRecord(JSON.parse(text));
  } catch {
    return undefined;
  }
}

function denyEntries(settings: Record<string, unknown> | undefined, tool: string): string[] {
  const deny = asRecord(settings?.permissions)?.deny;
  if (!Array.isArray(deny)) return [];
  return deny.flatMap((rule) => {
    if (typeof rule !== "string" || !rule.startsWith(`${tool}(`) || !rule.endsWith(")")) return [];
    return [rule.slice(tool.length + 1, -1)];
  });
}

function globSource(glob: string, anyDepth: string, segment: string): string {
  let source = "";
  for (let index = 0; index < glob.length; index += 1) {
    if (glob.startsWith("**/", index)) {
      source += "(?:.*/)?";
      index += 2;
    } else if (glob.startsWith("**", index)) {
      source += anyDepth;
      index += 1;
    } else if (glob[index] === "*") source += segment;
    else if (glob[index] === "?") source += segment === ".*" ? "." : "[^/]";
    else source += glob[index]!.replace(/[.+^${}()|[\]\\]/gu, "\\$&");
  }
  return source;
}

// claude の Read の規則は gitignore の書き方である。`/` を含まない型はどの階層にも当たり、
// ディレクトリに当たった型はその下のすべてを拒む。`//` は絶対パス。
function claudeMatches(pattern: string, repoRoot: string, path: string): boolean {
  if (pattern.startsWith("~")) return false;
  const absolute = pattern.startsWith("//");
  const directoryOnly = pattern.endsWith("/");
  let body = pattern.replace(/\/+$/u, "");
  body = absolute ? body.slice(1) : body.replace(/^(?:\.?\/)+/u, "");
  const anchored = absolute || pattern.startsWith("/") || body.includes("/");
  const target = absolute ? `${repoRoot.replace(/\\/gu, "/")}/${path}` : path;
  const matcher = new RegExp(
    `${anchored ? "^" : "(?:^|/)"}${globSource(body, ".*", "[^/]*")}${directoryOnly ? "/" : "(?:/|$)"}`,
    "u",
  );
  return matcher.test(target);
}

// opencode の `*` は `/` もまたぎ、型は全体に一致する。同じ map では後ろの規則が勝つ。
function opencodeMatches(pattern: string, path: string): boolean {
  return new RegExp(`^${globSource(pattern, ".*", ".*")}$`, "u").test(path);
}

function opencodeReadMap(config: Record<string, unknown> | undefined): [string, unknown][] {
  return Object.entries(asRecord(asRecord(config?.permission)?.read) ?? {});
}

function opencodeAgentConfig(repoRoot: string, path: string): Record<string, unknown> | undefined {
  const frontmatter = readText(repoRoot, path)?.match(/^---\r?\n([\s\S]*?)\r?\n---/u)?.[1];
  if (frontmatter === undefined) return undefined;
  try {
    return asRecord(loadYaml(frontmatter));
  } catch {
    return undefined;
  }
}

function claudeDenial(repoRoot: string, path: string): ReadDeny | undefined {
  for (const source of CLAUDE_SETTINGS) {
    const pattern = denyEntries(readJson(repoRoot, source), "Read").find((rule) =>
      claudeMatches(rule, repoRoot, path),
    );
    if (pattern !== undefined) return { provider: "claude", source, pattern };
  }
  return undefined;
}

function opencodeDenial(repoRoot: string, path: string): ReadDeny | undefined {
  const global = opencodeReadMap(readJson(repoRoot, OPENCODE_CONFIG)).map(([pattern, action]) => ({
    source: OPENCODE_CONFIG,
    pattern,
    action,
  }));
  const agents = OPENCODE_AGENTS.map((source) =>
    opencodeReadMap(opencodeAgentConfig(repoRoot, source)).map(([pattern, action]) => ({
      source,
      pattern,
      action,
    })),
  );
  for (const rules of agents) {
    const matched = [...global, ...rules].filter((rule) => opencodeMatches(rule.pattern, path));
    const last = matched.at(-1);
    if (last?.action === "deny") {
      return { provider: "opencode", source: last.source, pattern: last.pattern };
    }
  }
  return undefined;
}

// antigravity の規則は glob を書けず、ファイルかディレクトリの前方一致になる。
function antigravityDenial(repoRoot: string, path: string): ReadDeny | undefined {
  for (const source of ANTIGRAVITY_SETTINGS) {
    const pattern = denyEntries(readJson(repoRoot, source), "read_file").find((rule) => {
      const prefix = rule.replace(/\/+$/u, "");
      return path === prefix || path.startsWith(`${prefix}/`);
    });
    if (pattern !== undefined) return { provider: "antigravity", source, pattern };
  }
  return undefined;
}

const DENIALS: Record<ReadDenyProvider, (root: string, path: string) => ReadDeny | undefined> = {
  claude: claudeDenial,
  opencode: opencodeDenial,
  antigravity: antigravityDenial,
};

/**
 * `path`（repo 相対、`/` 区切り）の読み取りを拒む規則を返す。`providers` を渡すと、その provider の
 * 設定だけを調べる。渡さなければ、設定のあるすべての provider を調べる。
 */
export function findAgentReadDeny(
  repoRoot: string,
  path: string,
  providers?: ReadonlySet<string>,
): ReadDeny | undefined {
  for (const [provider, denial] of Object.entries(DENIALS)) {
    if (providers && !providers.has(provider)) continue;
    const found = denial(repoRoot, path);
    if (found) return found;
  }
  return undefined;
}

export function describeReadDeny(deny: ReadDeny): string {
  return `${deny.provider} denies reading it by the rule "${deny.pattern}" in ${deny.source}`;
}
