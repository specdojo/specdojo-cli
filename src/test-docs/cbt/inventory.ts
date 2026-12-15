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
