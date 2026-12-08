import { readSpecdojoNamespace } from "../shared/frontmatter-namespace.js";
import { codeSpans } from "../test-docs/markdown.js";
import { parseRequirementTag, requirementKey } from "../test-docs/tags.js";
import type { RequirementDocument, RequirementItem } from "../test-docs/types.js";
import type {
  SpecDocument,
  SpecFinding,
  SpecTraceRow,
  SpecTraceView,
  UnmappedSpec,
} from "./specs-types.js";

const OPEN_MARKER = /_(?:UNDECIDED|TODO)_/g;

function localId(id: string): string {
  return id.slice(id.lastIndexOf(":") + 1);
}

function stripFrontmatter(content: string): string {
  const match = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/.exec(content);
  return match ? content.slice(match[0].length) : content;
}

function withoutFencedCode(body: string): string {
  let inFence = false;
  return body
    .split(/\r?\n/)
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) {
        inFence = !inFence;
        return "";
      }
      return inFence ? "" : line;
    })
    .join("\n");
}

function readSatisfies(namespace: Record<string, unknown>): string[] {
  const relations = namespace.relations;
  if (typeof relations !== "object" || relations === null || Array.isArray(relations)) return [];
  const satisfies = (relations as Record<string, unknown>).satisfies;
  if (!Array.isArray(satisfies)) return [];
  return satisfies.filter((entry): entry is string => typeof entry === "string");
}

// 仕様の文書を読む。frontmatter に specdojo.id の無いファイルは仕様として扱わず null を返す。
export function readSpecDocument(content: string, filePath: string): SpecDocument | null {
  const namespace = readSpecdojoNamespace(content);
  if (typeof namespace.id !== "string" || namespace.id.length === 0) return null;
  const body = withoutFencedCode(stripFrontmatter(content));
  const seen = new Set<string>();
  const itemRefs: SpecDocument["itemRefs"] = [];
  for (const span of codeSpans(body)) {
    if (!span.startsWith("@req:")) continue;
    const ref = parseRequirementTag(span);
    const key = ref === null ? span : requirementKey(ref);
    if (seen.has(key)) continue;
    seen.add(key);
    // 書式に合わない `@req:` は項目 ID を空にして、存在しない ID として検出させる。
    itemRefs.push(ref ?? { docId: span.slice("@req:".length), itemId: "" });
  }
  return {
    fullId: namespace.id,
    docId: localId(namespace.id),
    path: filePath,
    status: typeof namespace.status === "string" ? namespace.status : "draft",
    satisfies: readSatisfies(namespace),
    itemRefs,
    openMarkers: [...body.matchAll(OPEN_MARKER)].length,
  };
}

interface RequirementLookup {
  documentOf(id: string): RequirementDocument | undefined;
  itemOf(id: string): RequirementItem | undefined;
}

function buildLookup(documents: RequirementDocument[]): RequirementLookup {
  const byDocument = new Map<string, RequirementDocument>();
  const byItem = new Map<string, RequirementItem>();
  for (const document of documents) {
    byDocument.set(document.docId, document);
    byDocument.set(document.fullId, document);
    byDocument.set(localId(document.fullId), document);
    for (const item of document.items) {
      if (!byItem.has(item.itemId)) byItem.set(item.itemId, item);
    }
  }
  return {
    documentOf: (id) => byDocument.get(id) ?? byDocument.get(localId(id)),
    itemOf: (id) => byItem.get(id) ?? byItem.get(localId(id)),
  };
}

function code(text: string): string {
  return `\`${text}\``;
}

function itemLabel(item: RequirementItem): string {
  return code(`${item.docId} ${item.itemId}`);
}

interface SpecMapping {
  items: RequirementItem[];
  documentOnly: RequirementDocument[];
}

// 1 件の仕様から、`relations.satisfies` で宣言した要求文書と本文の項目 ID を突き合わせ、対応する要求項目を返す。
function mapSpec(
  spec: SpecDocument,
  lookup: RequirementLookup,
  findings: SpecFinding[],
): SpecMapping {
  const declaredDocuments = new Set<RequirementDocument>();
  const counted = new Map<string, RequirementItem>();
  for (const entry of spec.satisfies) {
    const document = lookup.documentOf(entry);
    if (document !== undefined) {
      declaredDocuments.add(document);
      continue;
    }
    const item = lookup.itemOf(entry);
    if (item !== undefined) {
      counted.set(requirementKey(item), item);
      continue;
    }
    findings.push({
      kind: "unknown-id",
      message: `${code(spec.docId)} の \`relations.satisfies\` が存在しない要求 ${code(entry)} を指す`,
      location: spec.path,
    });
  }
  const referencedDocuments = new Set<RequirementDocument>();
  for (const ref of spec.itemRefs) {
    const label = code(`@req:${ref.docId}:${ref.itemId}`);
    const document = lookup.documentOf(ref.docId);
    const item = document?.items.find((entry) => entry.itemId === ref.itemId);
    if (document === undefined || item === undefined) {
      findings.push({
        kind: "unknown-id",
        message: `${code(spec.docId)} の本文の ${label} が存在しない要求を指す`,
        location: spec.path,
      });
      continue;
    }
    if (!declaredDocuments.has(document)) {
      findings.push({
        kind: "undeclared-relation",
        message: `${code(spec.docId)} の本文の ${label} の要求文書 ${code(document.docId)} が \`relations.satisfies\` にない（対応に数えない）`,
        location: spec.path,
      });
      continue;
    }
    referencedDocuments.add(document);
    counted.set(requirementKey(item), item);
  }
  const documentOnly = [...declaredDocuments].filter(
    (document) => !referencedDocuments.has(document),
  );
  for (const document of documentOnly) {
    findings.push({
      kind: "document-only",
      message: `${code(spec.docId)} は要求文書 ${code(document.docId)} を宣言したが、本文に項目 ID（${code(`@req:${document.docId}:<項目ID>`)}）を書いていない`,
      location: spec.path,
    });
  }
  const items: RequirementItem[] = [];
  for (const item of counted.values()) {
    if (item.population) {
      items.push(item);
    } else {
      findings.push({
        kind: "out-of-population",
        message: `${code(spec.docId)} が母集団外の要求 ${itemLabel(item)} を指す`,
        location: spec.path,
      });
    }
  }
  return { items, documentOnly };
}

function unmappedGap(spec: SpecDocument, mapping: SpecMapping): string {
  if (spec.satisfies.length === 0) return "`relations.satisfies` が空で、どの要求を充足するか不明";
  if (mapping.documentOnly.length > 0) {
    return `本文に充足する要求の項目 ID を書いていない（${mapping.documentOnly.map((document) => code(document.docId)).join("、")}）`;
  }
  return "宣言した要求が母集団の要求項目に対応しない";
}

function rowOf(item: RequirementItem, specs: SpecDocument[]): SpecTraceRow {
  const gaps: string[] = [];
  if (specs.length === 0) gaps.push("対応する仕様がない");
  for (const spec of specs) {
    if (spec.openMarkers > 0) {
      gaps.push(`${code(spec.docId)} に未決事項が ${spec.openMarkers} 件残る`);
    }
  }
  const status =
    specs.length === 0
      ? "未着手"
      : specs.every((spec) => spec.status === "ready") && gaps.length === 0
        ? "充足"
        : "一部充足";
  return { item, specs, status, gaps };
}

// 要求文書の母集団と仕様の文書から、トレースマトリクス・要求に対応しない仕様・検査の結果を作る。
export function analyzeSpecTrace(
  documents: RequirementDocument[],
  specs: SpecDocument[],
): SpecTraceView {
  const lookup = buildLookup(documents);
  const findings: SpecFinding[] = [];
  const ordered = [...specs].sort((left, right) => left.docId.localeCompare(right.docId));
  const specsByItem = new Map<string, SpecDocument[]>();
  const unmapped: UnmappedSpec[] = [];
  for (const spec of ordered) {
    const mapping = mapSpec(spec, lookup, findings);
    for (const item of mapping.items) {
      const key = requirementKey(item);
      specsByItem.set(key, [...(specsByItem.get(key) ?? []), spec]);
    }
    if (mapping.items.length === 0) {
      unmapped.push({
        spec,
        declaration:
          spec.satisfies.length === 0
            ? "空"
            : spec.satisfies.map((entry) => code(entry)).join(", "),
        gap: unmappedGap(spec, mapping),
      });
      findings.push({
        kind: "unmapped-spec",
        message: `${code(spec.docId)} がどの母集団の要求項目にも対応しない`,
        location: spec.path,
      });
    }
  }
  const rows = documents
    .flatMap((document) => document.items.filter((item) => item.population))
    .map((item) => rowOf(item, specsByItem.get(requirementKey(item)) ?? []));
  for (const row of rows) {
    if (row.specs.length === 0) {
      findings.push({
        kind: "unsatisfied",
        message: `要求 ${itemLabel(row.item)} に対応する仕様がない`,
        location: documents.find((document) => document.docId === row.item.docId)?.path ?? "",
      });
    }
  }
  return { rows, unmapped, findings };
}
