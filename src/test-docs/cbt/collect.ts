import { realpathSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { gitOutput, worktreeStatusPaths } from "../../shared/git.js";
import { collectPlaywrightTests } from "./collect-playwright.js";
import { collectVitestTests } from "./collect-vitest.js";
import type { CollectedTests } from "./collected.js";
import { cbtFail, CbtInputError } from "./errors.js";
import { formatTestInventory, parseTestInventory } from "./inventory.js";
import type { InventoryTest, TestInventory } from "./types.js";

export const COLLECT_TOOLS = ["vitest", "playwright"] as const;
export type CollectTool = (typeof COLLECT_TOOLS)[number];

export interface CollectOptions {
  cwd: string;
  tool: CollectTool;
  // Playwright の `--list` の JSON。
  input: string | null;
  vitestConfig: string | null;
  output: string;
}

export interface CollectOutcome {
  inventory: TestInventory;
  // commit していない変更のあるファイル（`dirty` の理由）。
  uncommitted: string[];
}

interface RepositoryState {
  root: string;
  commit: string;
  uncommitted: string[];
}

function readRepositoryState(cwd: string): RepositoryState {
  try {
    const root = realpathSync(gitOutput(cwd, ["rev-parse", "--show-toplevel"]).trim());
    const commit = gitOutput(root, ["rev-parse", "--verify", "HEAD^{commit}"]).trim();
    return { root, commit, uncommitted: worktreeStatusPaths(root) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new CbtInputError(`cannot read the commit of ${cwd}: ${message}`, { cause: error });
  }
}

async function collectPlaywright(
  cwd: string,
  input: string,
  repositoryRoot: string,
): Promise<CollectedTests> {
  let text: string;
  try {
    text = await readFile(path.resolve(cwd, input), "utf8");
  } catch (error) {
    throw new CbtInputError(`${input}: cannot read the Playwright list`, { cause: error });
  }
  return collectPlaywrightTests(text, input, repositoryRoot);
}

// ファイルと project の順に並べる。同じファイルの中は、道具が示す順（書いた順）を保つ。
function compareTests(left: InventoryTest, right: InventoryTest): number {
  const keys = (test: InventoryTest): string[] => [test.file, test.project ?? ""];
  const [leftFile, leftProject] = keys(left);
  const [rightFile, rightProject] = keys(right);
  if (leftFile !== rightFile) return leftFile < rightFile ? -1 : 1;
  if (leftProject !== rightProject) return leftProject < rightProject ? -1 : 1;
  return 0;
}

// テストの一覧を集めて書く。1 件でも集められないテストがあれば、書かずに止める。
export async function collectTestInventory(options: CollectOptions): Promise<CollectOutcome> {
  const { cwd, tool, input, vitestConfig, output } = options;
  if (tool === "playwright" && vitestConfig !== null) {
    cbtFail("--vitest-config", "is only for --tool vitest");
  }
  if (tool === "vitest" && input !== null) cbtFail("--input", "is only for --tool playwright");

  // 収集の途中で作られるファイルを数えないように、先に版を読む。
  const repository = readRepositoryState(cwd);
  let collected: CollectedTests;
  if (tool === "vitest") {
    collected = await collectVitestTests(cwd, vitestConfig, repository.root);
  } else {
    if (input === null) cbtFail("--input", "is required for --tool playwright");
    collected = await collectPlaywright(cwd, input, repository.root);
  }
  if (collected.tests.length === 0) cbtFail(tool, "no test was collected");

  const text = formatTestInventory({
    tool: collected.tool,
    commit: repository.commit,
    dirty: repository.uncommitted.length > 0,
    tests: [...collected.tests].sort(compareTests),
  });
  // 読み手と同じ schema の検査を通ったものだけを書く。
  const inventory = parseTestInventory(text, output);
  const target = path.resolve(cwd, output);
  try {
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, text, "utf8");
  } catch (error) {
    throw new CbtInputError(`${output}: cannot write the test inventory`, { cause: error });
  }
  return { inventory, uncommitted: repository.uncommitted };
}
