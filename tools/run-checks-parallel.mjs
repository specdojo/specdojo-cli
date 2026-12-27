#!/usr/bin/env node
// `npm run check` の静的な検査（型・lint・schema・カタログ・履歴のリンク）を並べて流し、
// 指定があればそのあとに `npm test` を流す（PJR-5RAY）。
// 検査どうしは読み取りだけで、互いの生成物に依存しないため並べてよい。
// `npm run check` そのものは変えず、CI と exec の親の検証が見つける不具合は変えない。
import { spawn } from "node:child_process";
import { availableParallelism } from "node:os";
import { pathToFileURL } from "node:url";

/** `npm run check` の `npm test` より前の段と同じ並び（表示の順に使う）。 */
export const STATIC_CHECKS = [
  "typecheck",
  "lint:ts",
  "check:src-imports",
  "lint:md",
  "lint:fm",
  "lint:mermaid",
  "lint:d2",
  "validate:schema",
  "validate:history-links",
  "docs-site:typecheck",
];

/**
 * `npm run <name>` では引けない検査の引数（PJR-SVKR）。
 * docs-site の型検査はルートの package.json に script が無いため、パッケージ側の script を呼ぶ。
 * このリポジトリに履歴ファイル（docs/ja/projects/）は無いため、0 件を許す（PJR-ZSH6）。
 */
const CUSTOM_NPM_ARGS = {
  "validate:history-links": ["run", "--silent", "validate:history-links", "--", "--allow-empty"],
  "docs-site:typecheck": ["--prefix", "packages/docs-site", "run", "--silent", "typecheck"],
};

function npmArguments(script) {
  return CUSTOM_NPM_ARGS[script] ?? ["run", "--silent", script];
}

/**
 * リリースの前だけ流す検査（PJR-0SQJ）。原文より古い翻訳が 1 件でもあると失敗する。
 * 日々の `check:fast` では流さない。原文を直した run と翻訳の run が分かれ、途中の commit では古い翻訳が残るためである。
 */
export const RELEASE_CHECKS = ["stale-translations"];

/** npm script を持たない検査のコマンド。`tsx src/specdojo.ts` と同じ起動を、npm を挟まずに行う。 */
const CUSTOM_COMMANDS = {
  "stale-translations": [
    process.execPath,
    ["--import", "tsx", "src/specdojo.ts", "index", "stale-translations", "--strict"],
  ],
};

/** `package.json` の script 名。この script から起動したときは、`--release` が無くてもリリースの検査を流す。 */
const RELEASE_SCRIPT = "check:release";

/** 流す静的な検査の一覧を返す。 */
export function selectChecks(options, env = process.env) {
  const release = options.release || env.npm_lifecycle_event === RELEASE_SCRIPT;
  return release ? [...STATIC_CHECKS, ...RELEASE_CHECKS] : STATIC_CHECKS;
}

const USAGE = `Usage: node tools/run-checks-parallel.mjs [--test] [--release] [--max-workers <n>] [--concurrency <n>]

  --test             Run "npm test" after all static checks pass
  --release          Also run the release-only checks (stale translations).
                     Implied when started from "npm run check:release"
  --max-workers <n>  With --test: set VITEST_MAX_WORKERS for "npm test" (positive integer)
  --concurrency <n>  Run at most <n> static checks at a time (default: all)`;

function parsePositiveInteger(value, name) {
  if (value === undefined || !/^[1-9][0-9]*$/.test(value)) {
    throw new Error(`${name} must be a positive integer: ${value ?? "(missing)"}`);
  }
  return Number(value);
}

/** 引数を解釈する。不正な指定は理由を添えて例外にする。 */
export function parseArguments(argv) {
  const options = {
    test: false,
    release: false,
    maxWorkers: undefined,
    concurrency: STATIC_CHECKS.length + RELEASE_CHECKS.length,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--test") {
      options.test = true;
    } else if (arg === "--release") {
      options.release = true;
    } else if (arg === "--max-workers") {
      options.maxWorkers = parsePositiveInteger(argv[index + 1], "--max-workers");
      index += 1;
    } else if (arg === "--concurrency") {
      options.concurrency = parsePositiveInteger(argv[index + 1], "--concurrency");
      index += 1;
    } else if (arg === "-h" || arg === "--help") {
      options.help = true;
    } else {
      throw new Error(`Unknown option: ${arg}\n${USAGE}`);
    }
  }
  if (options.maxWorkers !== undefined && !options.test) {
    throw new Error("--max-workers requires --test");
  }
  return options;
}

function npmCommand() {
  return process.platform === "win32" ? "npm.cmd" : "npm";
}

/** `npm run <script>`（または検査ごとのコマンド）を流し、出力をまとめて結果を返す。 */
function runNpmScript(script, env) {
  const startedAt = Date.now();
  const custom = CUSTOM_COMMANDS[script];
  return new Promise((resolve) => {
    const child = spawn(custom?.[0] ?? npmCommand(), custom?.[1] ?? npmArguments(script), {
      env,
      // node の実行ファイルは、パスに空白があっても渡せるように shell を挟まずに起動する。
      shell: !custom && process.platform === "win32",
      stdio: ["ignore", "pipe", "pipe"],
    });
    const chunks = [];
    child.stdout.on("data", (chunk) => chunks.push(chunk));
    child.stderr.on("data", (chunk) => chunks.push(chunk));
    child.on("error", (error) => {
      chunks.push(Buffer.from(`${error.message}\n`));
    });
    child.on("close", (code, signal) => {
      resolve({
        script,
        status: code ?? (signal ? 1 : 0),
        seconds: (Date.now() - startedAt) / 1000,
        output: Buffer.concat(chunks).toString("utf8"),
      });
    });
  });
}

/** 静的な検査を最大 `concurrency` 本ずつ流し、終わった順に結果を集める。 */
export async function runStaticChecks(
  checks,
  { concurrency, run = runNpmScript, env = process.env, report = () => {} },
) {
  const results = [];
  let next = 0;
  async function worker() {
    while (next < checks.length) {
      const script = checks[next];
      next += 1;
      const result = await run(script, env);
      results.push(result);
      report(result);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, checks.length) }, () => worker());
  await Promise.all(workers);
  return checks.map((script) => results.find((result) => result.script === script));
}

function formatSeconds(seconds) {
  return `${seconds.toFixed(1)}s`;
}

function reportResult(result) {
  const mark = result.status === 0 ? "ok" : "FAILED";
  process.stdout.write(`[check] ${mark} ${result.script} (${formatSeconds(result.seconds)})\n`);
  if (result.status !== 0 && result.output.trim()) {
    process.stdout.write(`${result.output.trimEnd()}\n`);
  }
}

export async function main(argv = process.argv.slice(2)) {
  let options;
  try {
    options = parseArguments(argv);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    return 2;
  }
  if (options.help) {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }
  const startedAt = Date.now();
  const concurrency = Math.min(options.concurrency, Math.max(1, availableParallelism()));
  const checks = selectChecks(options);
  process.stdout.write(
    `[check] running ${checks.length} static checks (concurrency ${concurrency})\n`,
  );
  const results = await runStaticChecks(checks, { concurrency, report: reportResult });
  const failed = results.filter((result) => result.status !== 0).map((result) => result.script);
  process.stdout.write(
    `[check] static checks: ${results.length - failed.length} passed, ${failed.length} failed (${formatSeconds((Date.now() - startedAt) / 1000)})\n`,
  );
  if (failed.length > 0) {
    process.stderr.write(`[check] failed: ${failed.join(", ")}\n`);
    return 1;
  }
  if (!options.test) return 0;

  const env = { ...process.env };
  if (options.maxWorkers !== undefined) env.VITEST_MAX_WORKERS = String(options.maxWorkers);
  process.stdout.write(
    `[check] npm test${options.maxWorkers === undefined ? "" : ` (VITEST_MAX_WORKERS=${options.maxWorkers})`}\n`,
  );
  const testStartedAt = Date.now();
  const status = await new Promise((resolve) => {
    const child = spawn(npmCommand(), ["test"], {
      env,
      shell: process.platform === "win32",
      stdio: "inherit",
    });
    child.on("error", (error) => {
      process.stderr.write(`${error.message}\n`);
      resolve(1);
    });
    child.on("close", (code, signal) => resolve(code ?? (signal ? 1 : 0)));
  });
  process.stdout.write(
    `[check] npm test: ${status === 0 ? "ok" : "FAILED"} (${formatSeconds((Date.now() - testStartedAt) / 1000)})\n`,
  );
  return status;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exitCode = await main();
}
