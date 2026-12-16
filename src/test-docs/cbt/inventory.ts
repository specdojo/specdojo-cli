import { parseJsonInput } from "./json-input.js";
import type { InventoryMode, TestInventory } from "./types.js";

export const TEST_INVENTORY_SCHEMA = "test-inventory.schema.yaml";

interface InventoryJson {
  tool: { name: string; version: string };
  commit: string;
  dirty: boolean;
  tests: Array<{
    file: string;
    title_path: string[];
    project: string | null;
    line: number | null;
    mode: InventoryMode;
    retry: number;
    tags: string[];
  }>;
}

// 収集一覧を JSON にする（`parseTestInventory` の逆）。
export function formatTestInventory(inventory: Omit<TestInventory, "path">): string {
  const json: InventoryJson & { format: string; version: number } = {
    format: "specdojo-test-inventory",
    version: 1,
    tool: inventory.tool,
    commit: inventory.commit,
    dirty: inventory.dirty,
    tests: inventory.tests.map((test) => ({
      file: test.file,
      title_path: test.titlePath,
      project: test.project,
      line: test.line,
      mode: test.mode,
      retry: test.retry,
      tags: test.tags,
    })),
  };
  return `${JSON.stringify(json, null, 2)}\n`;
}

// テストの収集一覧（`specdojo-test-inventory` の版 1）を読む。
export function parseTestInventory(text: string, path: string): TestInventory {
  const parsed = parseJsonInput(text, path, TEST_INVENTORY_SCHEMA) as InventoryJson;
  return {
    path,
    tool: parsed.tool,
    commit: parsed.commit,
    dirty: parsed.dirty,
    tests: parsed.tests.map(({ title_path: titlePath, ...test }) => ({ ...test, titlePath })),
  };
}
