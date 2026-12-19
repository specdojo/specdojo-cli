// 配った写しの記録（`.specdojo/distributed-files.json`、PJR-YZEV）を、本体と同じ形で読み書きする。
// 本体の src/shared/distributed-files.ts と同じ書式（version 1、パスの順に並べた files）で書く。
//
//   { "version": 1, "files": { "<repo 相対のパス>": { "sha256": "<64 桁>", "specdojo_version": "x.y.z" } } }

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export const DISTRIBUTED_FILES_PATH = ".specdojo/distributed-files.json";

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** @param {string | Buffer} content */
export function hashContent(content) {
  return createHash("sha256").update(content).digest("hex");
}

/** @param {string} repoRoot */
function recordPath(repoRoot) {
  return path.join(repoRoot, ...DISTRIBUTED_FILES_PATH.split("/"));
}

/**
 * 記録を読む。無い・壊れているときは空の記録を返す。形の合わない項目は読み飛ばす。
 * @param {string} repoRoot
 * @returns {import("./distributed-files.d.ts").DistributedFiles}
 */
export function readDistributedFiles(repoRoot) {
  const filePath = recordPath(repoRoot);
  /** @type {import("./distributed-files.d.ts").DistributedFiles} */
  const empty = { version: 1, files: {} };
  if (!existsSync(filePath)) return empty;
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(filePath, "utf8"));
  } catch {
    return empty;
  }
  if (!isRecord(parsed) || parsed.version !== 1 || !isRecord(parsed.files)) return empty;
  /** @type {Record<string, { sha256: string; specdojo_version: string }>} */
  const files = {};
  for (const [relPath, value] of Object.entries(parsed.files)) {
    if (
      isRecord(value) &&
      typeof value.sha256 === "string" &&
      /^[0-9a-f]{64}$/u.test(value.sha256) &&
      typeof value.specdojo_version === "string"
    ) {
      files[relPath] = { sha256: value.sha256, specdojo_version: value.specdojo_version };
    }
  }
  return { version: 1, files };
}

/**
 * 本体と同じ書式の文字列にする（パスの順、2 つの空白の字下げ、末尾の改行）。
 * @param {import("./distributed-files.d.ts").DistributedFiles} record
 */
export function serializeDistributedFiles(record) {
  /** @type {Record<string, { sha256: string; specdojo_version: string }>} */
  const files = {};
  for (const relPath of Object.keys(record.files).sort()) {
    const entry = /** @type {{ sha256: string; specdojo_version: string }} */ (
      record.files[relPath]
    );
    files[relPath] = { sha256: entry.sha256, specdojo_version: entry.specdojo_version };
  }
  return `${JSON.stringify({ version: 1, files }, null, 2)}\n`;
}

/**
 * 配ったファイル（repo 相対の POSIX のパス）の今の中身を記録する。無いファイルは飛ばし、
 * 中身が記録と同じなら最初に配った版の記録を残す。記録が変わったときだけ書き、書いたかを返す。
 * @param {string} repoRoot
 * @param {readonly string[]} relPaths
 * @param {string} specdojoVersion
 */
export async function recordDistributedFiles(repoRoot, relPaths, specdojoVersion) {
  if (relPaths.length === 0) return false;
  const record = readDistributedFiles(repoRoot);
  const before = serializeDistributedFiles(record);
  for (const relPath of relPaths) {
    const filePath = path.join(repoRoot, ...relPath.split("/"));
    if (!existsSync(filePath)) continue;
    const sha256 = hashContent(await readFile(filePath));
    if (record.files[relPath]?.sha256 === sha256) continue;
    record.files[relPath] = { sha256, specdojo_version: specdojoVersion };
  }
  const after = serializeDistributedFiles(record);
  if (after === before) return false;
  await mkdir(path.dirname(recordPath(repoRoot)), { recursive: true });
  await writeFile(recordPath(repoRoot), after, "utf8");
  return true;
}
