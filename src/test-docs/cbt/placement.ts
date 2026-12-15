import { matchesTestPath } from "../paths.js";
import { nameKey } from "./table.js";
import type { ContractRow, InventoryTest, JourneyRow, TestPlacement } from "./types.js";

type LocatedTest = Pick<InventoryTest, "file" | "titlePath">;

// 同じ置き場の同じ名前の行を見つけるための組。`tests/a` と `tests/a/` は同じ置き場とみなす。
export function rowKey(placement: TestPlacement, name: string): string {
  return `${placement.path.replace(/\/+$/, "")}\u0000${name}`;
}

// 最上位の `describe`（照合に使う形）。`describe` の外のテストは null。
export function topDescribe(test: Pick<InventoryTest, "titlePath">): string | null {
  return test.titlePath.length > 1 ? nameKey(test.titlePath[0]) : null;
}

// 置き場と最上位の `describe` の両方が合う契約の行を返す。
export function contractsForTest(rows: readonly ContractRow[], test: LocatedTest): ContractRow[] {
  const describe = topDescribe(test);
  return rows.filter(
    (row) => row.contractKey === describe && matchesTestPath(test.file, row.placement.path),
  );
}

// 置き場と最上位の `describe` の両方が合う道筋の行を返す。
export function journeysForTest(rows: readonly JourneyRow[], test: LocatedTest): JourneyRow[] {
  const describe = topDescribe(test);
  if (describe === null) return [];
  return rows.filter(
    (row) => row.describe === describe && matchesTestPath(test.file, row.placement.path),
  );
}

// 人が行うテストの記録のファイルを、対応するテストとする行か（K-01）。
export function isManualRow(
  row: Pick<ContractRow, "placement">,
  manualRecords: string | null,
): boolean {
  return manualRecords !== null && matchesTestPath(row.placement.path, manualRecords);
}
