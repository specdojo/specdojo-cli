import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { docsSiteUrl } from "./docs-site.js";
import { writeMarkdownlintConfigs } from "./markdownlint-scaffold.js";
import { DEFAULT_SCAFFOLD_LOCALE, sharedTranslator } from "./messages/index.js";
import type { OutputLocale } from "./output-locale.js";

// Keep ordinary kata Markdown on the standard parser. Existing decks with other
// names can be added to the displayed overrides and ignore patterns by the user.
export const SLIDEV_KATA_PATTERNS = [
  "docs/ja/specdojo/samples/**/*-slidev-sample.md",
  "docs/ja/specdojo/templates/**/*-slidev-template.md",
] as const;

const DEV_DEPENDENCIES = {
  "@slidev/cli": "^53.0.0",
  "prettier-plugin-slidev": "^1.0.5",
  prettier: "^3.8.4",
};
export const SLIDEV_DEPENDENCY_NAMES: readonly string[] = Object.keys(DEV_DEPENDENCIES);

const PRETTIER_CONFIG = {
  overrides: [
    {
      files: SLIDEV_KATA_PATTERNS,
      options: { parser: "slidev", plugins: ["prettier-plugin-slidev"] },
    },
  ],
};

const PRETTIER_CONFIG_FILES = [
  ".prettierrc",
  ...["json", "json5", "yml", "yaml", "js", "ts", "mjs", "mts", "cjs", "cts", "toml"].map(
    (extension) => `.prettierrc.${extension}`,
  ),
  ...["js", "ts", "mjs", "mts", "cjs", "cts"].map((extension) => `prettier.config.${extension}`),
];

type JsonObject = Record<string, unknown>;

function isRecord(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function runSlidevScaffold(opts: {
  repoRoot: string;
  dryRun: boolean;
  locale?: OutputLocale;
}): Promise<void> {
  const packagePath = path.join(opts.repoRoot, "package.json");
  const packageContent = existsSync(packagePath) ? await readFile(packagePath, "utf8") : undefined;
  const parsed: unknown = packageContent === undefined ? {} : JSON.parse(packageContent);
  if (!isRecord(parsed)) throw new Error(`Invalid ${packagePath}: expected an object`);
  for (const field of ["dependencies", "devDependencies"]) {
    if (parsed[field] !== undefined && !isRecord(parsed[field])) {
      throw new Error(`Invalid ${packagePath}: ${field} must be an object`);
    }
  }
  const dependencies = isRecord(parsed.dependencies) ? parsed.dependencies : {};
  const devDependencies = isRecord(parsed.devDependencies) ? parsed.devDependencies : {};
  const additions = Object.fromEntries(
    Object.entries(DEV_DEPENDENCIES).filter(
      ([name]) => !Object.hasOwn(dependencies, name) && !Object.hasOwn(devDependencies, name),
    ),
  );
  const locale = opts.locale ?? DEFAULT_SCAFFOLD_LOCALE;
  const t = sharedTranslator(locale);
  const print = (line: string): boolean => process.stdout.write(`${line}\n`);
  const guideUrl = docsSiteUrl("guides/kata-guide", locale);
  process.stderr.write(`${t("slidev.deprecated", { url: guideUrl })}\n`);
  print(t("slidev.plannedPackage"));
  print(JSON.stringify({ devDependencies: additions }, null, 2));
  for (const name of Object.keys(DEV_DEPENDENCIES)) {
    if (Object.hasOwn(dependencies, name) || Object.hasOwn(devDependencies, name)) {
      print(t("scaffold.dependencyExists", { name }));
    }
  }
  if (packageContent === undefined) print(t("slidev.packageMissing"));

  const prettierConfig = Object.hasOwn(parsed, "prettier")
    ? "package.json#prettier"
    : PRETTIER_CONFIG_FILES.find((file) => existsSync(path.join(opts.repoRoot, file)));
  const prettierContent = `${JSON.stringify(PRETTIER_CONFIG, null, 2)}\n`;
  process.stdout.write(`${t("slidev.plannedPrettier")}\n${prettierContent}`);
  if (prettierConfig) print(t("slidev.prettierKept", { file: prettierConfig }));
  const ignorePath = path.join(opts.repoRoot, ".markdownlintignore");
  const ignoreExists = existsSync(ignorePath);
  const ignoreContent = `${SLIDEV_KATA_PATTERNS.join("\n")}\n`;
  process.stdout.write(`${t("slidev.plannedIgnore")}\n${ignoreContent}`);
  if (ignoreExists) print(t("slidev.ignoreKept"));
  print(t("slidev.prettierOrder"));
  await writeMarkdownlintConfigs({ ...opts, slidevKataPatterns: SLIDEV_KATA_PATTERNS });

  // Preview all additions before the first write, including on a normal run.
  if (opts.dryRun) {
    if (packageContent !== undefined && Object.keys(additions).length > 0) {
      print(t("scaffold.wouldUpdate", { path: "package.json" }));
    }
    if (!prettierConfig) print(t("scaffold.wouldWrite", { path: ".prettierrc" }));
    if (!ignoreExists) print(t("scaffold.wouldWrite", { path: ".markdownlintignore" }));
    return;
  }
  if (packageContent !== undefined && Object.keys(additions).length > 0) {
    parsed.devDependencies = { ...devDependencies, ...additions };
    const indent = packageContent.match(/^([\t ]+)\S/m)?.[1] ?? "  ";
    await writeFile(packagePath, `${JSON.stringify(parsed, null, indent)}\n`, "utf8");
    print(t("scaffold.updated", { path: "package.json" }));
  }
  if (!prettierConfig) {
    await writeFile(path.join(opts.repoRoot, ".prettierrc"), prettierContent, "utf8");
    print(t("scaffold.written", { path: ".prettierrc" }));
  }
  if (!ignoreExists) {
    await writeFile(ignorePath, ignoreContent, "utf8");
    print(t("scaffold.written", { path: ".markdownlintignore" }));
  }
  print(t("slidev.nextSteps", { url: guideUrl }));
}
