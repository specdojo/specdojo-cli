// 配った写しの記録（PJR-YZEV）。
//
// init・config scaffold・devcontainer scaffold・update が利用リポジトリへ配ったファイルの、配った
// ときの中身のハッシュを `.specdojo/distributed-files.json` に残す。update と doctor は、今の中身が
// 記録のハッシュと同じなら「手を加えていない写し」、違えば「手を加えた写し」として見分ける。版を
// 上げない確かめ（同じ版）でも見分けられるようにするためで、記録の無いファイルは今までどおり
// 前の版の原本との比較（版を上げるとき）か、由来の分からない写し（`unknown`）として扱う。
//
// 記録はリポジトリに commit する（別の clone でも同じ判定になるように）。書式:
//
//   {
//     "version": 1,
//     "files": {
//       ".agents/skills/specdojo-onboarding/SKILL.md": {
//         "sha256": "<64 桁の小文字の 16 進>",
//         "specdojo_version": "0.19.0"
//       }
//     }
//   }

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export const DISTRIBUTED_FILES_PATH = ".specdojo/distributed-files.json";

export interface DistributedFileRecord {
  sha256: string;
  /** 配った specdojo の版。 */
  specdojo_version: string;
}

export interface RetainedFileRecord {
  local_sha256: string | null;
  source_sha256: string;
  specdojo_version: string;
  reason: string;
}

export interface DistributedFiles {
  version: 1;
  files: Record<string, DistributedFileRecord>;
  retained?: Record<string, RetainedFileRecord>;
}

/** 配った写しの由来。記録が無ければ undefined。 */
export type RecordedOrigin = "unmodified" | "modified";

export function hashContent(content: string | Buffer): string {
  return createHash("sha256").update(content).digest("hex");
}

function toBuffer(content: string | Buffer): Buffer {
  return typeof content === "string" ? Buffer.from(content, "utf8") : content;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validHash(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/u.test(value);
}

function emptyRecord(): DistributedFiles {
  return { version: 1, files: {} };
}

/** 記録を読む。無い・壊れているときは空の記録を返す（判定は記録の無い扱いになる）。 */
export function readDistributedFiles(repoRoot: string): DistributedFiles {
  const filePath = path.join(repoRoot, ...DISTRIBUTED_FILES_PATH.split("/"));
  if (!existsSync(filePath)) return emptyRecord();
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(filePath, "utf8"));
  } catch {
    return emptyRecord();
  }
  if (!isRecord(parsed) || parsed.version !== 1 || !isRecord(parsed.files)) return emptyRecord();
  const files: Record<string, DistributedFileRecord> = {};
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
  const retained: Record<string, RetainedFileRecord> = {};
  if (isRecord(parsed.retained)) {
    for (const [relPath, value] of Object.entries(parsed.retained)) {
      if (
        isRecord(value) &&
        (value.local_sha256 === null || validHash(value.local_sha256)) &&
        validHash(value.source_sha256) &&
        typeof value.specdojo_version === "string" &&
        typeof value.reason === "string" &&
        value.reason.trim() !== ""
      ) {
        retained[relPath] = {
          local_sha256: value.local_sha256 as string | null,
          source_sha256: value.source_sha256 as string,
          specdojo_version: value.specdojo_version,
          reason: value.reason,
        };
      }
    }
  }
  return { version: 1, files, ...(Object.keys(retained).length ? { retained } : {}) };
}

/** 今の中身が、記録した配ったときの中身のままか。記録が無ければ undefined。 */
export function recordedOrigin(
  record: DistributedFiles,
  relPath: string,
  currentContent: string | Buffer,
): RecordedOrigin | undefined {
  const entry = record.files[relPath];
  if (!entry) return undefined;
  return entry.sha256 === hashContent(currentContent) ? "unmodified" : "modified";
}

/** パッケージのルートの package.json から版を読む。読めなければ "unknown"。 */
export function packageVersionAt(packageRoot: string): string {
  try {
    const parsed: unknown = JSON.parse(
      readFileSync(path.join(packageRoot, "package.json"), "utf8"),
    );
    if (isRecord(parsed) && typeof parsed.version === "string" && parsed.version !== "") {
      return parsed.version;
    }
  } catch {
    // 読めない版は unknown として記録する。
  }
  return "unknown";
}

function serialize(record: DistributedFiles): string {
  const files: Record<string, DistributedFileRecord> = {};
  for (const relPath of Object.keys(record.files).sort()) {
    const entry = record.files[relPath] as DistributedFileRecord;
    files[relPath] = { sha256: entry.sha256, specdojo_version: entry.specdojo_version };
  }
  const retained = Object.fromEntries(
    Object.entries(record.retained ?? {}).sort(([a], [b]) => a.localeCompare(b)),
  );
  return `${JSON.stringify({ version: 1, files, ...(Object.keys(retained).length ? { retained } : {}) }, null, 2)}\n`;
}

/**
 * 配ったファイル（repo ルート相対の POSIX のパス）の今の中身を記録する。無いファイルは飛ばす。
 * 記録の中身が変わったときだけ書き、書いたかを返す。
 */
export async function recordDistributedFiles(
  repoRoot: string,
  relPaths: readonly string[],
  specdojoVersion: string,
): Promise<boolean> {
  if (relPaths.length === 0) return false;
  const record = readDistributedFiles(repoRoot);
  const before = serialize(record);
  for (const relPath of relPaths) {
    const filePath = path.join(repoRoot, ...relPath.split("/"));
    if (!existsSync(filePath)) continue;
    const sha256 = hashContent(await readFile(filePath));
    if (record.retained) delete record.retained[relPath];
    const current = record.files[relPath];
    // 中身が同じなら、最初に配った版の記録を残す（同じ中身を書き直すたびに変えない）。
    if (current?.sha256 === sha256) continue;
    record.files[relPath] = { sha256, specdojo_version: specdojoVersion };
  }
  const after = serialize(record);
  if (after === before) return false;
  const filePath = path.join(repoRoot, ...DISTRIBUTED_FILES_PATH.split("/"));
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, after, "utf8");
  return true;
}

/**
 * 配る中身（原本のパスか、生成した中身）と同じ中身のファイルだけを記録する。違うファイルは、
 * 手を加えたかが分からないため記録しない。記録を書いたかを返す。
 */
export async function recordMatchingDistributedFiles(
  repoRoot: string,
  expected: readonly { relPath: string; sourcePath?: string; content?: string }[],
  specdojoVersion: string,
): Promise<boolean> {
  const matching: string[] = [];
  const record = readDistributedFiles(repoRoot);
  for (const item of expected) {
    if (record.retained?.[item.relPath]) continue;
    const filePath = path.join(repoRoot, ...item.relPath.split("/"));
    if (!existsSync(filePath)) continue;
    const distributed =
      item.sourcePath !== undefined
        ? existsSync(item.sourcePath)
          ? await readFile(item.sourcePath)
          : undefined
        : item.content;
    if (distributed === undefined) continue;
    if (toBuffer(distributed).equals(toBuffer(await readFile(filePath)))) {
      matching.push(item.relPath);
    }
  }
  return recordDistributedFiles(repoRoot, matching, specdojoVersion);
}

/**
 * 意図した差分は配布時の hash と分ける。古い CLI は追加キーを無視できる。
 * sourceContent には、作業フォルダの名前や場所で変わらない原本の中身を渡す（PJR-B8M4）。
 */
export async function retainDistributedFile(
  repoRoot: string,
  relPath: string,
  localContent: string | undefined,
  sourceContent: string,
  specdojoVersion: string,
  reason: string,
): Promise<boolean> {
  if (!reason.trim()) throw new Error("A reason is required to retain a distributed file");
  const record = readDistributedFiles(repoRoot);
  const before = serialize(record);
  record.retained ??= {};
  record.retained[relPath] = {
    local_sha256: localContent === undefined ? null : hashContent(localContent),
    source_sha256: hashContent(sourceContent),
    specdojo_version: specdojoVersion,
    reason: reason.trim(),
  };
  const after = serialize(record);
  if (before === after) return false;
  const filePath = path.join(repoRoot, DISTRIBUTED_FILES_PATH);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, after, "utf8");
  return true;
}

/**
 * undefined: 判断なし、空文字: 判断が有効、それ以外: 見直す理由。
 * stableSource は、作業フォルダの名前や場所で変わらない原本の中身（省略時は source と同じ）。
 * source のハッシュも有効とするのは、stableSource を使う前の版の記録を記録し直させないため。
 */
export function retainedReview(
  record: DistributedFiles | undefined,
  relPath: string,
  current: string | undefined,
  source: string,
  stableSource: string = source,
): string | undefined {
  const entry = record?.retained?.[relPath];
  if (!entry) return undefined;
  const sourceChanged =
    entry.source_sha256 !== hashContent(stableSource) &&
    entry.source_sha256 !== hashContent(source);
  const localChanged = entry.local_sha256 !== (current === undefined ? null : hashContent(current));
  if (!sourceChanged && !localChanged) return "";
  return `retained decision needs review (${[sourceChanged ? "source changed" : "", localChanged ? "local file changed" : ""].filter(Boolean).join(", ")}); reason: ${entry.reason}; review with npx specdojo update --files-only (y: apply, k: retain with a reason)`;
}
