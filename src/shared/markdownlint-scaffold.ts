import { existsSync } from "node:fs";
import { readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { dump } from "js-yaml";
import { docsSiteUrl } from "./docs-site.js";
import { DEFAULT_MARKDOWNLINT_CONFIG, INIT_MARKDOWNLINT_YAML } from "./markdownlint-config.js";
import { DEFAULT_SCAFFOLD_LOCALE, sharedTranslator } from "./messages/index.js";
import type { OutputLocale } from "./output-locale.js";

// Slide boundaries and per-slide frontmatter interrupt normal Markdown blocks.
// Each slide may start with its own H1 or use a heading level chosen for its layout.
const SLIDEV_CONFIG = {
  MD001: false,
  MD022: false,
  MD025: false,
  MD031: false,
  MD032: false,
};

const INIT_YAML_FILE = ".markdownlint.yaml";

/** CRLF の checkout でも同じ中身とみなす。利用者が 1 字でも変えたファイルは対象にしない。 */
async function isUneditedInitYaml(filePath: string): Promise<boolean> {
  return (await readFile(filePath, "utf8")).replaceAll("\r\n", "\n") === INIT_MARKDOWNLINT_YAML;
}

export async function writeMarkdownlintConfigs(opts: {
  repoRoot: string;
  dryRun: boolean;
  slidevKataPatterns?: readonly string[];
  locale?: OutputLocale;
}): Promise<void> {
  const files = await readdir(opts.repoRoot);
  const oldConfigs = files.filter((file) => file.startsWith(".markdownlint."));
  const cli2Configs = files.filter((file) => file.startsWith(".markdownlint-cli2."));
  const hasRc = existsSync(path.join(opts.repoRoot, ".markdownlintrc"));
  // init が作ったままの .markdownlint.yaml だけなら、同じ規則の .markdownlintrc へ置き換えられる。
  // ほかの設定もあるときは、効いている規則が変わるおそれがあるため、今までどおり手での移行を案内する。
  const replacesInitYaml =
    !hasRc &&
    cli2Configs.length === 0 &&
    oldConfigs.length === 1 &&
    oldConfigs[0] === INIT_YAML_FILE &&
    (await isUneditedInitYaml(path.join(opts.repoRoot, INIT_YAML_FILE)));
  const legacyConfigs = replacesInitYaml ? [] : oldConfigs;
  const rcContent = `${JSON.stringify(DEFAULT_MARKDOWNLINT_CONFIG, null, 2)}\n`;
  const cli2Content = dump({
    config: { extends: ".markdownlintrc" },
    ...(opts.slidevKataPatterns?.length
      ? {
          overrides: [{ filter: opts.slidevKataPatterns, combine: "merge", config: SLIDEV_CONFIG }],
        }
      : {}),
  });

  const locale = opts.locale ?? DEFAULT_SCAFFOLD_LOCALE;
  const t = sharedTranslator(locale);
  const print = (line: string): boolean => process.stdout.write(`${line}\n`);
  process.stdout.write(
    `${t("markdownlint.plannedBase")}\n${rcContent}${t("markdownlint.plannedCli2")}\n${cli2Content}`,
  );
  if (opts.slidevKataPatterns?.length) print(t("markdownlint.slidevOrder"));
  if (legacyConfigs.length > 0) {
    print(
      t("markdownlint.migrate", {
        files: legacyConfigs.join(", "),
        url: docsSiteUrl("references/command-reference-setup", locale),
      }),
    );
  }

  // Do not introduce competing settings or an extends pointing to a missing rc.
  // Existing CLI2 configurations may have their own base; show additions for manual review.
  const canCreateRc = legacyConfigs.length === 0 && cli2Configs.length === 0;
  const canCreateCli2 = legacyConfigs.length === 0 && (hasRc || canCreateRc);
  for (const [filename, content, canCreate] of [
    [".markdownlintrc", rcContent, canCreateRc],
    [".markdownlint-cli2.yaml", cli2Content, canCreateCli2],
  ] as const) {
    const existing = filename === ".markdownlintrc" ? hasRc : cli2Configs.length > 0;
    if (existing || !canCreate) {
      print(t("markdownlint.mergeManually", { file: filename }));
    } else if (opts.dryRun) {
      print(t("scaffold.wouldWrite", { path: filename }));
    } else {
      await writeFile(path.join(opts.repoRoot, filename), content, "utf8");
      print(t("scaffold.written", { path: filename }));
    }
  }
  // 新しい設定を書き終えてから消し、途中で止まっても規則が無くならないようにする。
  if (replacesInitYaml) {
    if (!opts.dryRun) await rm(path.join(opts.repoRoot, INIT_YAML_FILE));
    print(
      t(opts.dryRun ? "markdownlint.wouldReplaceInit" : "markdownlint.replacedInit", {
        file: INIT_YAML_FILE,
      }),
    );
  }
}
