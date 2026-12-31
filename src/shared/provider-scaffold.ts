import { existsSync } from "node:fs";
import { copyFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DISTRIBUTED_FILES_PATH,
  packageVersionAt,
  recordMatchingDistributedFiles,
} from "./distributed-files.js";
import {
  DEFAULT_SCAFFOLD_LOCALE,
  sharedTranslator,
  type SharedTranslator,
} from "./messages/index.js";
import type { OutputLocale } from "./output-locale.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export { specdojoPackageRootDir } from "./package-paths.js";

// npm は Windows で script を cmd.exe で流す。`$(cat ...)` や一重引用符など、POSIX の shell だけで
// 動く書き方を使わない（PJR-GPHK）。
export const ORCHESTRATOR_NPM_SCRIPTS: Record<string, Record<string, string>> = {
  claude: {
    "orch:opus":
      "specdojo orchestrator launch --provider claude -- --agent specdojo-orchestrator --model opus --settings .specdojo/claude/settings.orchestrator.json",
    "orch:sonnet":
      "specdojo orchestrator launch --provider claude -- --agent specdojo-orchestrator --model sonnet --settings .specdojo/claude/settings.orchestrator.json",
    "orch:opus:attach":
      "specdojo orchestrator attach --provider claude -- --agent specdojo-orchestrator --model opus --settings .specdojo/claude/settings.orchestrator.json",
    "orch:sonnet:attach":
      "specdojo orchestrator attach --provider claude -- --agent specdojo-orchestrator --model sonnet --settings .specdojo/claude/settings.orchestrator.json",
  },
  codex: {
    "orch:sol":
      "specdojo orchestrator launch --provider codex --prompt-file .specdojo/codex/orchestrator.md -- -m gpt-6.1-sol",
    "orch:luna":
      "specdojo orchestrator launch --provider codex --prompt-file .specdojo/codex/orchestrator.md -- -m gpt-6-luna",
  },
  antigravity: {
    "orch:agy":
      "specdojo orchestrator launch --provider antigravity --prompt-file .specdojo/antigravity/orchestrator.md -- --model gemini-pro-orchestrator",
    "orch:agy-neon":
      "specdojo orchestrator launch --provider antigravity --prompt-file .specdojo/antigravity/orchestrator.md -- --model gemini-pro-orchestrator-neon",
  },
  opencode: {
    "orch:opencode":
      "specdojo orchestrator launch --provider opencode -- --agent specdojo-orchestrator",
  },
  copilot: {
    "orch:copilot":
      "specdojo orchestrator launch --provider copilot -- --agent specdojo-orchestrator",
  },
};

// config scaffold --provider <name> の実体。
// npm package 内の templates/<provider>/ を配布原本として、利用リポジトリへコピーする。
// repository 内の配置規則は provider 名から機械的に決まる。
//   templates/<provider>/agents/**        -> .<provider>/agents/**   （--agent の自動発見位置）
//   templates/<provider>/rules/**         -> .<provider>/rules/**    （command rule の自動発見位置）
//   templates/<provider>/skills/**        -> .<provider>/skills/**   （.agents/skills を読まない provider の skill ラッパー）
//   templates/<provider>/README.md        -> コピーしない（配布原本の説明書）
//   templates/opencode/opencode.json      -> opencode.json           （リポジトリ直下の接続・モデル設定）
//   templates/<provider>/ 配下のその他    -> .specdojo/<provider>/** （--settings 等で明示参照）
//   templates/agent-skills/**             -> .agents/skills/**       （skill の正本。SKILL_PROVIDERS のすべてに配る）
// Copilot の orchestrator だけは native の探索先 .github/agents/ に同梱 wrapper を配置する。

// provider ではない、全 provider が共有する skill 正本の置き場。
export const SHARED_SKILL_TEMPLATE_DIR = "agent-skills";

export const GLOBAL_SCAFFOLD_UNSUPPORTED_MESSAGE =
  "--global is not supported: user-level settings generation is not supported for any provider. " +
  "To generate repository settings, run: specdojo config scaffold --provider <name> (without --global).";

// 設定を配る provider のすべて。どれにも skill の正本 .agents/skills/** を配る。Codex・opencode・
// Copilot は .agents/skills をそのまま読む。Claude Code は .claude/skills しか読まないため、templates/claude/skills の
// ラッパーを併せて配る。
export const SKILL_PROVIDERS: ReadonlySet<string> = new Set([
  "claude",
  "codex",
  "copilot",
  "opencode",
  "antigravity",
]);

export interface ProviderScaffoldEntry {
  sourcePath: string;
  destinationPath: string;
  // repo ルート相対の表示用パス（POSIX 区切り）
  destinationRelPath: string;
}

export interface ProviderScaffoldPlan {
  provider: string;
  entries: ProviderScaffoldEntry[];
}

export interface ProviderScaffoldOutcome {
  entry: ProviderScaffoldEntry;
  written: boolean;
}

export interface RunProviderScaffoldOptions {
  packageRoot: string;
  repoRoot: string;
  force: boolean;
  dryRun: boolean;
  global?: boolean;
  /** Composite commands such as `specdojo init` print one consolidated handoff. */
  showNextSteps?: boolean;
  /** Add the orchestrator launch scripts to package.json (default). False only places the files. */
  npmScripts?: boolean;
  /** Paths already handled in this run, shared by the providers so common skills appear once. */
  placed?: Set<string>;
  /** Language of the screen text; omitted means English. */
  locale?: OutputLocale;
}

/** `templates/` には provider でない置き場（host・lefthook・notices など）もあるため、名前で選ぶ。 */
export async function listProviderTemplates(packageRoot: string): Promise<string[]> {
  const templatesDir = path.join(packageRoot, "templates");
  if (!existsSync(templatesDir)) return [];
  const entries = await readdir(templatesDir, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory() && SKILL_PROVIDERS.has(entry.name))
    .map((entry) => entry.name)
    .sort();
}

async function collectFilesRecursively(rootDir: string, relDir = ""): Promise<string[]> {
  const entries = await readdir(path.join(rootDir, relDir), { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const relPath = relDir ? path.join(relDir, entry.name) : entry.name;
    if (entry.isDirectory()) {
      files.push(...(await collectFilesRecursively(rootDir, relPath)));
    } else if (entry.isFile()) {
      files.push(relPath);
    }
  }
  return files;
}

function toPosix(relPath: string): string {
  return relPath.split(path.sep).join("/");
}

export async function buildProviderScaffoldPlan(opts: {
  packageRoot: string;
  repoRoot: string;
  provider: string;
}): Promise<ProviderScaffoldPlan> {
  const { packageRoot, repoRoot, provider } = opts;

  const templateDir = path.join(packageRoot, "templates", provider);
  if (!SKILL_PROVIDERS.has(provider) || !existsSync(templateDir)) {
    const available = await listProviderTemplates(packageRoot);
    const availableLabel = available.length > 0 ? available.join(", ") : "(none)";
    throw new Error(
      `Unknown provider template: ${provider}. Available: ${availableLabel} (looked in ${path.join(packageRoot, "templates")})`,
    );
  }

  const relFiles = (await collectFilesRecursively(templateDir)).map(toPosix).sort();
  const entries: ProviderScaffoldEntry[] = [];
  for (const relFile of relFiles) {
    // 配布原本の説明書は repository 内へコピーしない。
    if (relFile === "README.md") continue;

    const destinationRelPath =
      provider === "opencode" && relFile === "opencode.json"
        ? "opencode.json"
        : relFile.startsWith("agents/") ||
            relFile.startsWith("rules/") ||
            relFile.startsWith("skills/")
          ? `.${provider}/${relFile}`
          : `.specdojo/${provider}/${relFile}`;
    entries.push({
      sourcePath: path.join(templateDir, ...relFile.split("/")),
      destinationPath: path.join(repoRoot, ...destinationRelPath.split("/")),
      destinationRelPath,
    });
  }

  const sharedSkillDir = path.join(packageRoot, "templates", SHARED_SKILL_TEMPLATE_DIR);
  if (SKILL_PROVIDERS.has(provider) && existsSync(sharedSkillDir)) {
    const skillFiles = (await collectFilesRecursively(sharedSkillDir)).map(toPosix).sort();
    for (const relFile of skillFiles) {
      const destinationRelPath = `.agents/skills/${relFile}`;
      entries.push({
        sourcePath: path.join(sharedSkillDir, ...relFile.split("/")),
        destinationPath: path.join(repoRoot, ...destinationRelPath.split("/")),
        destinationRelPath,
      });
    }
  }

  // GitHub Copilot CLI discovers custom agents under .github/agents rather than
  // .copilot/agents. The canonical wrapper is shipped directly from that native location.
  if (provider === "copilot") {
    const sourcePath = path.join(packageRoot, ".github", "agents", "specdojo-orchestrator.md");
    if (existsSync(sourcePath)) {
      entries.push({
        sourcePath,
        destinationPath: path.join(repoRoot, ".github", "agents", "specdojo-orchestrator.md"),
        destinationRelPath: ".github/agents/specdojo-orchestrator.md",
      });
    }
  }

  return {
    provider,
    entries: entries.sort((a, b) => a.destinationRelPath.localeCompare(b.destinationRelPath)),
  };
}

export async function applyProviderScaffoldPlan(
  plan: ProviderScaffoldPlan,
  opts: { force: boolean },
): Promise<ProviderScaffoldOutcome[]> {
  const outcomes: ProviderScaffoldOutcome[] = [];
  for (const entry of plan.entries) {
    if (
      path.resolve(entry.sourcePath) === path.resolve(entry.destinationPath) ||
      (existsSync(entry.destinationPath) && !opts.force)
    ) {
      outcomes.push({ entry, written: false });
      continue;
    }
    await mkdir(path.dirname(entry.destinationPath), { recursive: true });
    await copyFile(entry.sourcePath, entry.destinationPath);
    outcomes.push({ entry, written: true });
  }
  return outcomes;
}

/**
 * 配ったファイルと、配る原本と同じ中身の既存のファイルを `.specdojo/distributed-files.json` に
 * 記録する（PJR-YZEV）。原本と違う既存のファイルは、手を加えたかが分からないため記録しない。
 */
async function recordProviderScaffold(
  plan: ProviderScaffoldPlan,
  opts: Pick<RunProviderScaffoldOptions, "packageRoot" | "repoRoot">,
  t: SharedTranslator,
): Promise<void> {
  const expected = plan.entries
    .filter((entry) => path.resolve(entry.sourcePath) !== path.resolve(entry.destinationPath))
    .map((entry) => ({ relPath: entry.destinationRelPath, sourcePath: entry.sourcePath }));
  if (
    await recordMatchingDistributedFiles(
      opts.repoRoot,
      expected,
      packageVersionAt(opts.packageRoot),
    )
  ) {
    process.stdout.write(`${t("scaffold.recorded", { path: DISTRIBUTED_FILES_PATH })}\n`);
  }
}

/**
 * config scaffold の provider 設定の配置処理。
 * package root と利用リポジトリ root は呼び出し側で解決し、このモジュールはコピーと
 * 利用者向け出力だけを担う。
 */
export async function runProviderScaffold(
  provider: string,
  opts: RunProviderScaffoldOptions,
): Promise<void> {
  // --global merged Antigravity's user-level settings, the only provider that defined them.
  // Keep user-level settings generation unsupported, including for Antigravity.
  if (opts.global) {
    throw new Error(GLOBAL_SCAFFOLD_UNSUPPORTED_MESSAGE);
  }
  const plan = await buildProviderScaffoldPlan({
    packageRoot: opts.packageRoot,
    repoRoot: opts.repoRoot,
    provider,
  });

  const { placed } = opts;
  if (placed) {
    plan.entries = plan.entries.filter((entry) => !placed.has(entry.destinationRelPath));
    for (const entry of plan.entries) placed.add(entry.destinationRelPath);
  }

  const t = sharedTranslator(opts.locale ?? DEFAULT_SCAFFOLD_LOCALE);
  if (opts.dryRun) {
    for (const entry of plan.entries) {
      const kept =
        path.resolve(entry.sourcePath) === path.resolve(entry.destinationPath) ||
        (existsSync(entry.destinationPath) && !opts.force);
      process.stdout.write(
        `${t(kept ? "scaffold.skipped" : "scaffold.wouldWrite", { path: entry.destinationRelPath })}\n`,
      );
    }
  } else {
    const outcomes = await applyProviderScaffoldPlan(plan, { force: opts.force });
    for (const { entry, written } of outcomes) {
      process.stdout.write(
        `${t(written ? "scaffold.written" : "scaffold.skipped", { path: entry.destinationRelPath })}\n`,
      );
    }
    await recordProviderScaffold(plan, opts, t);
  }

  const scriptsToAdd = opts.npmScripts === false ? undefined : ORCHESTRATOR_NPM_SCRIPTS[provider];
  if (scriptsToAdd) {
    await addOrchestratorNpmScripts(path.join(opts.repoRoot, "package.json"), scriptsToAdd, {
      dryRun: !!opts.dryRun,
      t,
    });
  }

  if (opts.dryRun) {
    return;
  }

  if (opts.showNextSteps !== false) {
    process.stdout.write(`${t("provider.nextSteps", { provider })}\n`);
  }
}

/** package.json の中身と、その `scripts`。形が違えば投げる。 */
export function readPackageJsonScripts(content: string): {
  parsed: Record<string, unknown>;
  scripts: Record<string, unknown>;
} {
  const parsed: unknown = JSON.parse(content);
  if (!isRecord(parsed)) {
    throw new Error("top-level value is not an object");
  }
  if (parsed.scripts !== undefined && !isRecord(parsed.scripts)) {
    throw new Error('"scripts" is not an object');
  }
  return { parsed, scripts: isRecord(parsed.scripts) ? parsed.scripts : {} };
}

/**
 * provider のオーケストレーター起動スクリプトを package.json へ加える。
 * 利用者が書き換えたスクリプトを壊さないよう、既存のキーは --force でも上書きしない。
 * package.json の読み書きに失敗した場合は、成功扱いにしないため終了コードを 1 にする。
 */
export async function addOrchestratorNpmScripts(
  packageJsonPath: string,
  scriptsToAdd: Record<string, string>,
  opts: { dryRun: boolean; t: SharedTranslator },
): Promise<void> {
  const { t } = opts;
  if (!existsSync(packageJsonPath)) {
    process.stdout.write(`${t("scaffold.packageMissing")}\n`);
    return;
  }
  try {
    const content = await readFile(packageJsonPath, "utf8");
    const { parsed, scripts } = readPackageJsonScripts(content);

    let modified = false;
    for (const [scriptName, scriptCommand] of Object.entries(scriptsToAdd)) {
      if (Object.hasOwn(scripts, scriptName)) {
        process.stdout.write(`${t("scaffold.scriptExists", { name: scriptName })}\n`);
        continue;
      }
      if (opts.dryRun) {
        process.stdout.write(
          `${t("scaffold.scriptPlanned", { name: scriptName, command: scriptCommand })}\n`,
        );
        continue;
      }
      scripts[scriptName] = scriptCommand;
      process.stdout.write(`${t("scaffold.scriptAdded", { name: scriptName })}\n`);
      modified = true;
    }

    if (modified) {
      parsed.scripts = scripts;
      await writeFile(
        packageJsonPath,
        JSON.stringify(parsed, null, detectIndent(content)) + "\n",
        "utf8",
      );
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(
      `${t("scaffold.packageFailed", { path: packageJsonPath, error: message })}\n`,
    );
    process.exitCode = 1;
  }
}

/** 既存の package.json の字下げ（空白の数またはタブ）を保つ。判別できなければ 2 とする。 */
function detectIndent(content: string): string | number {
  const match = content.match(/^[{[]\r?\n([ \t]+)\S/u);
  if (!match) return 2;
  return match[1].includes("\t") ? "\t" : match[1].length;
}
