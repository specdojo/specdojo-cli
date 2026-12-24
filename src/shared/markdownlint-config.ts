import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { dump } from "js-yaml";
import { DEFAULT_SCAFFOLD_LOCALE, sharedTranslator } from "./messages/index.js";
import type { OutputLocale } from "./output-locale.js";

// Keep the fallback result check and every scaffold on the same document rules.
export const DEFAULT_MARKDOWNLINT_CONFIG = {
  MD013: false,
  MD024: false,
  MD033: false,
  MD036: false,
  MD041: false,
  MD060: false,
};

/** init と config init が `.markdownlint.yaml` に書く中身。 */
export const INIT_MARKDOWNLINT_YAML = dump(DEFAULT_MARKDOWNLINT_CONFIG);

// These are the project files read by markdownlint-cli (CLI2 uses a separate config).
export function hasMarkdownlintConfig(repoRoot: string): boolean {
  if (
    ["jsonc", "json", "yaml", "yml"].some((ext) =>
      existsSync(join(repoRoot, `.markdownlint.${ext}`)),
    )
  )
    return true;
  // markdownlint-cli also discovers .markdownlintrc in parent directories.
  // ただし一時ディレクトリのルート（/tmp など）や Git リポジトリ境界を越えて親を辿らない。
  const systemTmp = resolve(tmpdir());
  for (let dir = resolve(repoRoot); ; dir = dirname(dir)) {
    if (existsSync(join(dir, ".markdownlintrc"))) return true;
    if (dirname(dir) === dir || dir === systemTmp) return false;
    if (existsSync(join(dir, ".git"))) return false;
  }
}

export function ensureMarkdownlintConfig(
  repoRoot: string,
  dryRun: boolean,
  locale: OutputLocale = DEFAULT_SCAFFOLD_LOCALE,
): void {
  const t = sharedTranslator(locale);
  const path = ".markdownlint.yaml";
  const hasExistingConfig = readdirSync(repoRoot).some(
    (file) => file.startsWith(".markdownlint.") || file.startsWith(".markdownlint-cli2."),
  );
  if (hasMarkdownlintConfig(repoRoot) || hasExistingConfig) {
    process.stdout.write(`${t("markdownlint.kept")}\n`);
    return;
  }
  const content = INIT_MARKDOWNLINT_YAML;
  if (dryRun) {
    process.stdout.write(`${t("scaffold.wouldWrite", { path })}\n${content}`);
    return;
  }
  writeFileSync(join(repoRoot, path), content, { encoding: "utf8", flag: "wx" });
  process.stdout.write(`${t("scaffold.written", { path })}\n`);
}
