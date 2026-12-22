#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import { createProgram } from "./commands/cli-program.js";
import { evaluateDistFreshness, inspectDistEntryFreshness } from "./shared/dist-freshness.js";
import { getOutputLocale, readConfigUnvalidated } from "./shared/specdojo-config.js";

/**
 * bin は dist/specdojo.js を指すため、開発チェックアウトで `npm run build` を忘れると
 * 古い挙動のまま実行される。src が dist より新しい場合は警告し、exec 系は中断する。
 * 配布パッケージには src が無いため、この検査は no-op になる。
 */
function guardDistFreshness(): boolean {
  const decision = evaluateDistFreshness(
    inspectDistEntryFreshness(fileURLToPath(import.meta.url)),
    process.argv,
    process.env,
    getOutputLocale(readConfigUnvalidated()),
  );
  if (decision.action === "none") return true;
  process.stderr.write(`${decision.message}\n`);
  return decision.action !== "block";
}

async function main(): Promise<void> {
  if (!guardDistFreshness()) {
    process.exitCode = 1;
    return;
  }

  const program = createProgram();

  await program.parseAsync(process.argv);
}

void main();
