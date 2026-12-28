import { chmodSync, unlinkSync } from "node:fs";
import { readFileState, type FileState } from "../shared/commit-rollback.js";
import { atomicWriteFile } from "./core.js";

export type RegisterFileChanges = {
  writes: readonly { path: string; content: string }[];
  removals: readonly string[];
};

// テストで途中の失敗を起こすための差し替え口。root で動く環境では chmod で書き込みを失敗させられない。
export type RegisterFileOperations = {
  write: (path: string, content: string | Buffer) => void;
  remove: (path: string) => void;
};

const FILE_OPERATIONS: RegisterFileOperations = { write: atomicWriteFile, remove: unlinkSync };

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

type RestoreFailure = { path: string; existed: boolean; detail: string };

function restoreFile(
  path: string,
  before: FileState,
  operations: RegisterFileOperations,
): RestoreFailure | undefined {
  try {
    const current = readFileState(path);
    if (!before) {
      if (current) operations.remove(path);
    } else {
      if (!current?.content.equals(before.content)) operations.write(path, before.content);
      if (readFileState(path)?.mode !== before.mode) chmodSync(path, before.mode);
    }
    return undefined;
  } catch (error) {
    return { path, existed: before !== undefined, detail: errorMessage(error) };
  }
}

// 触れたファイルだけを戻す。元からあったファイルを先に戻し、1 つでも戻せなければ新しいファイルは
// 消さない。改名前の個票を戻せないまま改名後の個票を消すと、未 commit の内容が失われるため。
function restoreFiles(
  touched: ReadonlyMap<string, FileState>,
  operations: RegisterFileOperations,
): RestoreFailure[] {
  const entries = [...touched].reverse();
  const restore = (existed: boolean): RestoreFailure[] =>
    entries
      .filter(([, before]) => (before !== undefined) === existed)
      .flatMap(([path, before]) => restoreFile(path, before, operations) ?? []);
  const failures = restore(true);
  if (failures.length === 0) return restore(false);
  const kept = entries
    .filter(([path, before]) => !before && readFileState(path))
    .map(([path]) => ({
      path,
      existed: false,
      detail: "kept because an original file could not be put back",
    }));
  return [...failures, ...kept];
}

function rollbackError(subject: string, error: unknown, failures: RestoreFailure[]): Error {
  const reason = `${subject}: ${errorMessage(error)}`;
  if (failures.length === 0) {
    return new Error(
      `${reason}\nThe files were put back as they were before the command. ` +
        `Fix the cause above and run the command again.`,
      { cause: error },
    );
  }
  const files = failures.map(
    ({ path, existed, detail }) =>
      `  ${path} (${existed ? "put back the previous content" : "delete this new file"}): ${detail}`,
  );
  return new Error(
    `${reason}\nSome files could not be put back:\n${files.join("\n")}\n` +
      `Fix the cause above, then put back the previous content first (for example ` +
      `git restore -- <file>, which also discards uncommitted edits in that file; the new files ` +
      `keep the current content) and delete the new files after that. ` +
      `Then run the command again.`,
    { cause: error },
  );
}

/**
 * Applies all writes and removals, then runs `afterApply`. If any step fails, puts every touched
 * file back and throws an error that names the files that could not be put back.
 */
export function applyRegisterFileChanges<T>(
  subject: string,
  changes: RegisterFileChanges,
  afterApply: () => T,
  operations: RegisterFileOperations = FILE_OPERATIONS,
): T {
  const touched = new Map<string, FileState>();
  const touch = (path: string): void => {
    if (!touched.has(path)) touched.set(path, readFileState(path));
  };
  try {
    for (const { path, content } of changes.writes) {
      touch(path);
      operations.write(path, content);
    }
    for (const path of changes.removals) {
      touch(path);
      operations.remove(path);
    }
    return afterApply();
  } catch (error) {
    throw rollbackError(subject, error, restoreFiles(touched, operations));
  }
}
