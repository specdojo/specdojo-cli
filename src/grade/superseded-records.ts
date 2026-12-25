import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { comparableRealPath } from "../shared/comparable-path.js";
import { load } from "../shared/yaml.js";
import { isRecord } from "./core.js";
import { gradeDocumentId, gradeResultFileName } from "./result.js";
import { locateRecordedDocument, repoRelativePath, resolveSafeRepositoryPath } from "./targets.js";

// 文書の場所が変わると、パスから名前を決める記録は別のファイルになり、前の場所の記録が残る。
// 完了条件の詳細は ID が重なって表示ページの組み立てを止めるため、採点のときに片付ける（PJR-93C8）。

/** The graded document as records identify it: by its document id, not by its path. */
export type GradedDocumentRef = { id: string; absolutePath: string; project?: string };

/** Whether the document at the recorded path is another one that carries the same id. */
export function isRecordOfOtherDocument(
  recordedPath: string,
  document: GradedDocumentRef,
): boolean {
  const recorded = locateRecordedDocument(recordedPath, document.project);
  // Unknown counts as another document: a record is removed only when its place was checked.
  if (recorded.isRepositoryMissing) return true;
  if (!existsSync(recorded.path)) return false;
  if (comparableRealPath(recorded.path) === comparableRealPath(document.absolutePath)) return false;
  try {
    return gradeDocumentId(readFileSync(recorded.path, "utf8"), recorded.path) === document.id;
  } catch {
    return false;
  }
}

type RecordIdentity = { document: string; path: string };

function readRecordIdentity(path: string, documentId?: string): RecordIdentity | undefined {
  const content = readFileSync(path, "utf8");
  // Parsing every record of the project for each graded document would be slow.
  if (documentId !== undefined && !content.includes(documentId)) return undefined;
  let parsed: unknown;
  try {
    parsed = load(content);
  } catch {
    return undefined;
  }
  return isRecord(parsed) && typeof parsed.document === "string" && typeof parsed.path === "string"
    ? { document: parsed.document, path: parsed.path }
    : undefined;
}

function recordsOf(
  paths: string[],
  document: GradedDocumentRef,
): { path: string; isOther: boolean }[] {
  return paths.flatMap((path) => {
    const identity = readRecordIdentity(path, document.id);
    if (identity?.document !== document.id) return [];
    return [{ path, isOther: isRecordOfOtherDocument(identity.path, document) }];
  });
}

const DETAIL_SUFFIX = "-done-criteria.yaml";

/**
 * File and id of the done_criteria detail of a document, and the details of the same document that
 * it replaces. The detail of another document is never overwritten or removed:
 * - when one occupies the path-based name, this detail takes a name that also covers the id;
 * - when a document elsewhere has the same id (a declared repository, another language), this
 *   detail takes a path-based id, because the display pages refuse two files with one id.
 */
export function resolveDoneCriteriaDetail(
  criteriaDirectory: string,
  defaultPath: string,
  document: GradedDocumentRef,
): { path: string; id: string; superseded: string[] } {
  const directory = resolveSafeRepositoryPath(criteriaDirectory, "criteria directory");
  const relativePath = repoRelativePath(document.absolutePath);
  const occupant = existsSync(defaultPath) ? readRecordIdentity(defaultPath) : undefined;
  const stem = basename(defaultPath, DETAIL_SUFFIX).replace(/-[a-f0-9]{10}$/, "");
  const path =
    occupant && occupant.document !== document.id
      ? join(directory, `${stem}-${shortDigest(`${relativePath}\n${document.id}`)}${DETAIL_SUFFIX}`)
      : defaultPath;
  const files = existsSync(directory)
    ? readdirSync(directory)
        .filter((name) => name.endsWith(DETAIL_SUFFIX))
        .sort()
        .map((name) => join(directory, name))
        .filter((file) => file !== path)
    : [];
  const records = recordsOf(files, document);
  return {
    path,
    id: records.some((record) => record.isOther)
      ? pathBasedDetailId(relativePath)
      : `${document.id}-grade-criteria`,
    superseded: records.filter((record) => !record.isOther).map((record) => record.path),
  };
}

function shortDigest(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 10);
}

export function pathBasedDetailId(relativePath: string): string {
  return `grade-criteria-${shortDigest(relativePath)}`;
}

/**
 * Results of the same document left in the namespace of another repository. The name comes from the
 * document id, so a move inside one repository overwrites its result and leaves nothing behind.
 */
export function supersededGradeResultPaths(
  resultsDirectory: string,
  resultPath: string,
  document: GradedDocumentRef,
): string[] {
  const root = resolveSafeRepositoryPath(resultsDirectory, "results directory");
  if (!existsSync(root)) return [];
  const name = gradeResultFileName(document.id);
  const namespaces = readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(root, entry.name));
  const files = [root, ...namespaces]
    .map((directory) => join(directory, name))
    .filter((file) => file !== resolve(resultPath) && existsSync(file));
  return recordsOf(files, document)
    .filter((record) => !record.isOther)
    .map((record) => record.path);
}
