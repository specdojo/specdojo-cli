// CBT 向けの派生レポートの照合と診断（PJR-6FRM の段 3）。収集一覧のテストを、契約一覧・道筋の表・
// 要求（母集団を含む）と照合する。実行レポートとの結合と結果は results.ts、出力は report.ts で行う。
// ファイルは読まない。リポジトリから分かる事実は match-context.ts が集める。

import path from "node:path";
import { codeSpans } from "../markdown.js";
import { testDocsTranslator, type TestDocsTranslator } from "../messages/index.js";
import { matchesTestPath } from "../paths.js";
import { DEFAULT_ITEM_PATTERN, indexRequirementDocuments } from "../requirements.js";
import { parseRequirementTag, requirementKey } from "../tags.js";
import type { RequirementDocument } from "../types.js";
import { missingPopulationMessage } from "./contracts.js";
import { asInputError, cbtFail } from "./errors.js";
import type { CbtMatchContext } from "./match-context.js";
import { isManualRow, topDescribe } from "./placement.js";
import { isStage, sameStage, stageLabel } from "./stage.js";
import { locationText } from "./table.js";
import {
  CBT_FINDING_KINDS,
  type CbtFinding,
  type CbtFindingKind,
  type CbtReportConfig,
  type CbtSuite,
  type ContractRow,
  type ContractsDocument,
  type FindingLocation,
  type InventoryTest,
  type JourneyRow,
  type PopulationRow,
  type SmokeDocument,
  type TestInventory,
} from "./types.js";

// 行の状態。`no_suite`・`out_of_scope`・`external` の行は合格に数えない。
// 設計の 4 つ（decided・undecided・out_of_scope・external）に、suites に結べない `no_suite` を足した。
export type CbtRowState = "decided" | "undecided" | "out_of_scope" | "external" | "no_suite";

export interface CbtRowBinding {
  // 結んだ suites の名前。結べなければ null。
  suite: string | null;
  state: CbtRowState;
  // テストの結果を、この行に示すか。人が行うテストの記録の行は、記録の有無だけを示す。
  // 正本が未確定の行は、結果を示すが `all_passed` には数えない（results.ts）。
  counted: boolean;
}

export interface ContractMatch extends CbtRowBinding {
  row: ContractRow;
  // 置き場と最上位の `describe` が合い、ほかの行に当たらないテスト（ファイル・行・名前の順）。
  tests: InventoryTest[];
  // 正本の箇所のうち、要求文書にあることを確かめた項目 ID。ほかの箇所は調べていない。
  checkedItems: string[];
  // 人が行うテストの記録（K-01）。記録で確かめる行でなければ null。
  record: { path: string; exists: boolean } | null;
}

export interface JourneyMatch extends CbtRowBinding {
  row: JourneyRow;
  tests: InventoryTest[];
}

// 母集団の要求の項目ごとの、シナリオの契約の行と、その要求の tag を持つシナリオの契約のテスト。
export interface RequirementMatch {
  // 要求文書の `specdojo.id`（母集団の表と正本に書く形）と、tag に書く短縮 ID。
  document: string;
  docId: string;
  itemId: string;
  summary: string;
  rows: ContractRow[];
  tests: InventoryTest[];
}

export interface CbtMatchInput {
  config: CbtReportConfig;
  contracts: ContractsDocument;
  smoke: SmokeDocument | null;
  requirements: RequirementDocument[];
  inventories: TestInventory[];
  context: CbtMatchContext;
  // 省略時は日本語。
  t?: TestDocsTranslator;
}

export interface CbtMatchResult {
  // 契約と道筋は文書の順。
  contracts: ContractMatch[];
  journeys: JourneyMatch[];
  // 設定の要求文書の順、その中は文書の項目の順。
  requirements: RequirementMatch[];
  // 表の読み手の診断を含む。直す入力のパス・行・種別の順。
  findings: CbtFinding[];
}

const REQUIREMENT_TAG_LIKE = /^@req(?:$|[:\s])/;

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function testName(test: Pick<InventoryTest, "titlePath">): string {
  return test.titlePath.join(" > ");
}

// テストはファイル・行・名前の順に固定する。行のないテストはファイルの最後に置く。
export function compareTests(left: InventoryTest, right: InventoryTest): number {
  return (
    compareText(left.file, right.file) ||
    (left.line ?? Number.MAX_SAFE_INTEGER) - (right.line ?? Number.MAX_SAFE_INTEGER) ||
    compareText(testName(left), testName(right)) ||
    compareText(left.project ?? "", right.project ?? "")
  );
}

export function compareFindings(left: CbtFinding, right: CbtFinding): number {
  return (
    compareText(left.at.path, right.at.path) ||
    (left.at.line ?? 0) - (right.at.line ?? 0) ||
    CBT_FINDING_KINDS.indexOf(left.kind) - CBT_FINDING_KINDS.indexOf(right.kind) ||
    compareText(left.message, right.message)
  );
}

export function testAt(test: InventoryTest): FindingLocation {
  return { path: test.file, line: test.line };
}

export function testLabel(test: Pick<InventoryTest, "titlePath" | "project">): string {
  const project = test.project === null ? "" : ` [${test.project}]`;
  return `test "${testName(test)}"${project}`;
}

interface RequirementIndex {
  // tag の短縮 ID（`docId`）で引く。
  byDocId: Map<string, RequirementDocument>;
  // 母集団の表と正本の文書 ID（`specdojo.id` の全体、`fullId`）で引く。
  byFullId: Map<string, RequirementDocument>;
  itemPatterns: Map<RequirementDocument, RegExp>;
  // 母集団の項目（`docId:itemId`）と、それを挙げた母集団の表の行。
  population: Map<string, PopulationRow>;
  excluded: Set<string>;
}

function indexRequirements(input: CbtMatchInput, t: TestDocsTranslator): RequirementIndex {
  const { config, contracts, requirements } = input;
  const byDocId = asInputError(() =>
    indexRequirementDocuments(
      requirements,
      `set a different id in requirements of ${config.configPath}`,
    ),
  );
  const byFullId = new Map<string, RequirementDocument>();
  const itemPatterns = new Map<RequirementDocument, RegExp>();
  for (const document of requirements) {
    const other = byFullId.get(document.fullId);
    if (other !== undefined) {
      cbtFail(
        document.path,
        `requirement document ${document.fullId} is also ${other.path}; the population table cannot tell them apart`,
      );
    }
    byFullId.set(document.fullId, document);
    const source = config.requirements.find((entry) => entry.path === document.path);
    itemPatterns.set(document, new RegExp(`^(?:${source?.itemPattern ?? DEFAULT_ITEM_PATTERN})$`));
  }
  const population = new Map<string, PopulationRow>();
  const excluded = new Set<string>();
  if (requirements.length > 0 && contracts.population === null) {
    cbtFail(contracts.path, missingPopulationMessage(t));
  }
  for (const row of contracts.population ?? []) {
    const context = locationText(row.at);
    const document = byFullId.get(row.document);
    if (document === undefined) {
      cbtFail(
        context,
        `${t("column.requirementDocument")} ${row.document} is not a requirement document in ${config.configPath}; add its path to requirements (the population table uses the whole specdojo.id)`,
      );
    }
    const itemIds = row.items ?? document.items.map((item) => item.itemId);
    for (const itemId of itemIds) {
      if (!document.items.some((item) => item.itemId === itemId)) {
        cbtFail(context, `${t("column.item")} ${itemId} is not in ${document.path}`);
      }
      const key = requirementKey({ docId: document.docId, itemId });
      if (row.treatment === "population") population.set(key, row);
      else excluded.add(key);
    }
  }
  return { byDocId, byFullId, itemPatterns, population, excluded };
}

function findSuite(
  suites: readonly CbtSuite[],
  stage: string,
  frequency: string | null,
): CbtSuite | null {
  return (
    suites.find((suite) => sameStage(suite.stage, stage) && suite.frequency === frequency) ?? null
  );
}

function bindSuite(suite: CbtSuite | null, undecided: boolean, manual: boolean): CbtRowBinding {
  if (suite === null) return { suite: null, state: "no_suite", counted: false };
  const state: CbtRowState =
    suite.evidence === "external"
      ? "external"
      : !suite.inScope
        ? "out_of_scope"
        : undecided
          ? "undecided"
          : "decided";
  return {
    suite: suite.name,
    state,
    counted: (state === "decided" || state === "undecided") && !manual,
  };
}

type TestSide = "contract" | "journey" | "internal";

interface TestPlacementResult {
  side: TestSide;
  contract: ContractRow | null;
  journey: JourneyRow | null;
}

class FindingList {
  readonly items: CbtFinding[] = [];

  add(kind: CbtFindingKind, message: string, at: FindingLocation): void {
    this.items.push({ kind, message, at });
  }
}

// 置き場と最上位の `describe` で、表の 1 行に結ぶ。結べなければ診断を足して null を返す。
function bindToTable<
  Row extends { placement: { path: string }; at: { path: string; line: number } },
>(
  test: InventoryTest,
  rows: readonly Row[],
  nameOf: (row: Row) => string | null,
  table: string,
  findings: FindingList,
): Row | null {
  const describe = topDescribe(test);
  if (describe === null) {
    findings.add("unlisted-test", `${testLabel(test)} is outside any describe`, testAt(test));
    return null;
  }
  const named = rows.filter((row) => nameOf(row) === describe);
  if (named.length === 0) {
    findings.add(
      "unlisted-test",
      `${testLabel(test)}: describe ${describe} is not in the ${table}`,
      testAt(test),
    );
    return null;
  }
  const placed = named.filter((row) => matchesTestPath(test.file, row.placement.path));
  if (placed.length === 0) {
    const places = named.map((row) => `${row.placement.path} (${locationText(row.at)})`);
    findings.add(
      "misplaced-test",
      `${testLabel(test)}: describe ${describe} belongs to ${places.join(", ")}`,
      testAt(test),
    );
    return null;
  }
  if (placed.length > 1) {
    findings.add(
      "ambiguous-contract",
      `${testLabel(test)} matches more than one row: ${placed.map((row) => locationText(row.at)).join(", ")}`,
      testAt(test),
    );
    return null;
  }
  return placed[0];
}

// 収集一覧のテストを、契約一覧・道筋の表・要求と照合し、診断を返す。
// 入力の誤り（母集団の表の文書が要求にない、短縮 ID の衝突など）は検査不能（CbtInputError）とする。
export function matchCbt(input: CbtMatchInput): CbtMatchResult {
  const { config, contracts, smoke, context } = input;
  const t = input.t ?? testDocsTranslator();
  const findings = new FindingList();
  const requirements = indexRequirements(input, t);
  const journeyRows = smoke?.rows ?? [];
  const tests = input.inventories.flatMap((inventory) => inventory.tests).sort(compareTests);

  // 1. テストを、導通テストの置き場なら道筋の表だけ、それ以外は契約一覧だけと結ぶ。
  const placements = new Map<InventoryTest, TestPlacementResult>();
  for (const test of tests) {
    if (config.internalTests !== null && matchesTestPath(test.file, config.internalTests)) {
      placements.set(test, { side: "internal", contract: null, journey: null });
    } else if (journeyRows.some((row) => matchesTestPath(test.file, row.placement.path))) {
      const journey = bindToTable(
        test,
        journeyRows,
        (row) => row.describe,
        `smoke table ${smoke!.path}`,
        findings,
      );
      placements.set(test, { side: "journey", contract: null, journey });
    } else {
      const contract = bindToTable(
        test,
        contracts.rows,
        (row) => row.contractKey,
        `contracts ${contracts.path}`,
        findings,
      );
      placements.set(test, { side: "contract", contract, journey: null });
    }
  }

  // 2. 契約の行の正本と要求の項目。
  const knownDocuments = new Set([...context.documentIds, ...requirements.byFullId.keys()]);
  const documentFiles = new Set(context.documentFiles);
  const documentNames = new Set(context.documentFiles.map((file) => path.posix.basename(file)));
  const rowItems = new Map<ContractRow, { document: RequirementDocument; itemIds: string[] }>();
  for (const row of contracts.rows) {
    const { document } = row.source;
    if (document === null) continue;
    const requirement = requirements.byFullId.get(document);
    // 未確定の正本は、文書がまだなくてもよい（`undecided-source` だけを示す）。
    if (
      !row.source.undecided &&
      requirement === undefined &&
      !knownDocuments.has(document) &&
      !documentFiles.has(document) &&
      !documentNames.has(document)
    ) {
      findings.add(
        "unknown-source",
        `contract ${row.contractKey}: ${t("column.source")} ${document} is not a document in documents of ${config.configPath}`,
        row.at,
      );
    }
    if (requirement === undefined) continue;
    const pattern = requirements.itemPatterns.get(requirement)!;
    const itemIds: string[] = [];
    for (const span of codeSpans(row.source.location).filter((text) => pattern.test(text))) {
      if (requirement.items.some((item) => item.itemId === span)) itemIds.push(span);
      else {
        findings.add(
          "unknown-id",
          `contract ${row.contractKey}: ${t("column.source")} ${document} has no item ${span}`,
          row.at,
        );
      }
    }
    rowItems.set(row, { document: requirement, itemIds });
  }

  // 3. 要求の tag。
  const taggedTests = new Map<string, InventoryTest[]>();
  for (const test of tests) {
    const placement = placements.get(test)!;
    const tags = test.tags.filter((tag) => REQUIREMENT_TAG_LIKE.test(tag));
    for (const tag of tags) {
      const ref = parseRequirementTag(tag);
      const document = ref === null ? undefined : requirements.byDocId.get(ref.docId);
      if (ref === null) {
        findings.add(
          "unknown-id",
          `${testLabel(test)}: tag ${tag} is not @req:<document>:<item>`,
          testAt(test),
        );
      } else if (document === undefined) {
        findings.add(
          "unknown-id",
          `${testLabel(test)}: tag ${tag} refers to an unknown requirement document ${ref.docId}`,
          testAt(test),
        );
      } else if (!document.items.some((item) => item.itemId === ref.itemId)) {
        findings.add(
          "unknown-id",
          `${testLabel(test)}: tag ${tag} refers to an unknown item ${ref.itemId} of ${document.fullId}`,
          testAt(test),
        );
      } else if (!requirements.population.has(requirementKey(ref))) {
        findings.add(
          "out-of-population",
          `${testLabel(test)}: tag ${tag} refers to a requirement outside the population of ${contracts.path}`,
          testAt(test),
        );
      }
      const contract = placement.contract;
      const scenario = contract !== null && isStage(contract.stage, "stage.scenario");
      // 契約の側で結べなかったテストは、段が分からないため置き場の誤りを示さない（別の診断で止まる）。
      if (!scenario && (placement.side !== "contract" || contract !== null)) {
        findings.add(
          "req-tag-misplaced",
          `${testLabel(test)}: tag ${tag} is only for tests of ${t("stage.scenario")}`,
          testAt(test),
        );
        continue;
      }
      if (!scenario || document === undefined || ref === null) continue;
      if (!document.items.some((item) => item.itemId === ref.itemId)) continue;
      const key = requirementKey(ref);
      const tagged = taggedTests.get(key) ?? [];
      if (requirements.population.has(key) && !tagged.includes(test)) {
        taggedTests.set(key, [...tagged, test]);
      }
      if (contract.source.document === null) continue;
      const source = rowItems.get(contract);
      if (
        source === undefined ||
        source.document !== document ||
        (source.itemIds.length > 0 && !source.itemIds.includes(ref.itemId))
      ) {
        findings.add(
          "req-tag-mismatch",
          `${testLabel(test)}: tag ${tag} differs from ${t("column.source")} of contract ${contract.contractKey} (${locationText(contract.at)})`,
          testAt(test),
        );
      }
    }
  }

  // 4. 契約の行。
  const manualRecordFiles = new Set(context.manualRecordFiles);
  const contractMatches = contracts.rows.map((row): ContractMatch => {
    const suite = findSuite(config.suites, row.stage, row.frequency);
    if (suite === null) {
      findings.add(
        "no-suite",
        `contract ${row.contractKey}: ${t("column.stage")} ${stageLabel(row.stage, row.frequency, t)} has no suite in ${config.configPath}`,
        row.at,
      );
    }
    const manual = isManualRow(row, config.manualRecords);
    const record = manual
      ? { path: row.placement.path, exists: manualRecordFiles.has(row.placement.path) }
      : null;
    const bound = tests.filter((test) => placements.get(test)!.contract === row);
    const checked = !row.source.undecided && suite?.evidence !== "external";
    if (checked && bound.length === 0 && record?.exists !== true) {
      const what = record === null ? "no collected test" : `no record ${record.path}`;
      findings.add(
        "contract-untested",
        `contract ${row.contractKey} has ${what} at ${row.placement.path}`,
        row.at,
      );
    }
    return {
      row,
      ...bindSuite(suite, row.source.undecided, manual),
      tests: bound,
      checkedItems: rowItems.get(row)?.itemIds ?? [],
      record,
    };
  });
  const recordedPaths = new Set(
    contractMatches.flatMap((match) => (match.record === null ? [] : [match.record.path])),
  );
  for (const file of context.manualRecordFiles) {
    if (!recordedPaths.has(file)) {
      findings.add(
        "unlisted-test",
        `record ${file} is not the ${t("column.testLocation")} of any contract in ${contracts.path}`,
        { path: file, line: null },
      );
    }
  }

  // 5. 道筋の行。
  const smokeSuite = findSuite(config.suites, t("stage.smoke"), null);
  const journeyMatches = journeyRows.map((row): JourneyMatch => {
    if (smokeSuite === null) {
      findings.add(
        "no-suite",
        `journey: ${t("column.stage")} ${t("stage.smoke")} has no suite in ${config.configPath}`,
        row.at,
      );
    }
    const bound = tests.filter((test) => placements.get(test)!.journey === row);
    if (row.describe !== null && bound.length === 0 && smokeSuite?.evidence !== "external") {
      findings.add(
        "journey-untested",
        `journey ${row.describe} has no collected test at ${row.placement.path}`,
        row.at,
      );
    }
    return { row, ...bindSuite(smokeSuite, false, false), tests: bound };
  });

  // 6. 収集一覧そのもの。
  const seen = new Map<string, InventoryTest>();
  for (const test of tests) {
    const key = [test.file, test.project ?? "", ...test.titlePath].join("\u0000");
    const first = seen.get(key);
    if (first === undefined) seen.set(key, test);
    else {
      findings.add(
        "duplicate-test",
        `${testLabel(test)} has the same name as line ${first.line ?? "-"} in ${test.file}`,
        testAt(test),
      );
    }
  }
  const collectedFiles = new Set(tests.map((test) => test.file));
  for (const file of context.testFiles) {
    if (!collectedFiles.has(file)) {
      findings.add(
        "uncollected-file",
        `${file} matches test_files of ${config.configPath} but has no test in the inventories`,
        { path: file, line: null },
      );
    }
  }

  // 7. 要求の母集団。
  const requirementMatches: RequirementMatch[] = [];
  for (const document of input.requirements) {
    for (const item of document.items) {
      const key = requirementKey(item);
      const populationRow = requirements.population.get(key);
      if (populationRow === undefined) {
        if (!requirements.excluded.has(key)) {
          const first = contracts.population?.find((row) => row.document === document.fullId);
          findings.add(
            "requirement-unlisted",
            `${document.fullId} ${item.itemId} is neither ${t("treatment.population")} nor ${t("treatment.excluded")} in the population table`,
            { path: contracts.path, line: first?.at.line ?? null },
          );
        }
        continue;
      }
      const rows = contracts.rows.filter((row) => {
        const source = rowItems.get(row);
        return (
          isStage(row.stage, "stage.scenario") &&
          source?.document === document &&
          source.itemIds.includes(item.itemId)
        );
      });
      const covered = taggedTests.get(key) ?? [];
      if (rows.length === 0 && covered.length === 0) {
        findings.add(
          "requirement-untested",
          `${document.fullId} ${item.itemId} has no ${t("stage.scenario")} row or tagged test`,
          populationRow.at,
        );
      }
      requirementMatches.push({
        document: document.fullId,
        docId: document.docId,
        itemId: item.itemId,
        summary: item.summary,
        rows,
        tests: covered,
      });
    }
  }

  return {
    contracts: contractMatches,
    journeys: journeyMatches,
    requirements: requirementMatches,
    findings: [...contracts.findings, ...(smoke?.findings ?? []), ...findings.items].sort(
      compareFindings,
    ),
  };
}
