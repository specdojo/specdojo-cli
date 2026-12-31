// 今ある `.devcontainer/` に、後から選んだ provider の設定が無いことを知らせる。設定は書き換えない。
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { DEFAULT_SCAFFOLD_LOCALE, sharedTranslator } from "./messages/index.js";
import type { OutputLocale } from "./output-locale.js";
import { escapeRegExp } from "./text.js";

/** provider を見分ける mount の target。scaffold は、選んだ provider ごとに必ず mount を足す。 */
export const PROVIDER_MOUNT_TARGETS: Readonly<Record<string, string>> = {
  claude: "/home/node/.claude",
  codex: "/home/node/.codex",
  opencode: "/home/node/.config/opencode",
  antigravity: "/home/node/.config/antigravity",
  copilot: "/home/node/.copilot",
};

function mountsTarget(content: string, target: string): boolean {
  // 文字列の mount（target=...）と object の mount（"target": "..."）の両方を見る。
  return new RegExp(`target"?\\s*[=:]\\s*"?${escapeRegExp(target)}[,"]`, "u").test(content);
}

/**
 * `.devcontainer/` があり、その `devcontainer.json` に選んだ provider の mount が無ければ、コンテナの
 * 設定を変えていないことと反映する手順を画面に出す。手で作った設定もあるため、文字列だけで見分ける。
 */
export async function reportProvidersMissingFromContainer(
  repoRoot: string,
  providers: readonly string[],
  locale?: OutputLocale,
): Promise<void> {
  const devcontainerDir = join(repoRoot, ".devcontainer");
  const selected = providers.filter((name) => Object.hasOwn(PROVIDER_MOUNT_TARGETS, name));
  if (selected.length === 0 || !existsSync(devcontainerDir)) return;
  const file = join(devcontainerDir, "devcontainer.json");
  const content = existsSync(file) ? await readFile(file, "utf8") : "";
  const mounted = Object.keys(PROVIDER_MOUNT_TARGETS).filter((name) =>
    mountsTarget(content, PROVIDER_MOUNT_TARGETS[name]),
  );
  const missing = selected.filter((name) => !mounted.includes(name));
  if (missing.length === 0) return;
  const text = sharedTranslator(locale ?? DEFAULT_SCAFFOLD_LOCALE)("scaffold.containerProviders", {
    providers: missing.join(", "),
    command: `npx specdojo devcontainer scaffold --force --provider ${[...new Set([...mounted, ...missing])].join(",")}`,
  });
  process.stdout.write(`${text}\n`);
}
