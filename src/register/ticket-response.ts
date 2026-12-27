import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { gitResult } from "../shared/git.js";
import {
  applyRegisterItemFields,
  CELL_NONE,
  readRegisterItemContent,
  registerItemFieldsFromItem,
} from "./item.js";

// PJR-797D: `exec run --register` の executor が個票に書いた対応結果（応答）を、review への遷移と
// 同じ commit で登録簿の専用ブランチへ載せるための受け渡し。runner は応答を task worktree の
// git の管理領域のファイルへ退避し、`register review --response-file` がそれを読んで個票へ合わせる。

/** An executor's ticket edit waiting to be published: the ticket path, its base, and the edit. */
export type RegisterTicketResponse = {
  /** Repository-relative path of the ticket. */
  path: string;
  /** Ticket content the executor started from (the exec branch HEAD). */
  base: string;
  /** Ticket content the executor left in the task worktree. */
  edited: string;
};

export function writeRegisterTicketResponse(file: string, response: RegisterTicketResponse): void {
  writeFileSync(file, `${JSON.stringify(response)}\n`, "utf8");
}

/** Read a pending response; undefined when the file does not exist. Throws when it is malformed. */
export function readRegisterTicketResponse(file: string): RegisterTicketResponse | undefined {
  if (!existsSync(file)) return undefined;
  const value: unknown = JSON.parse(readFileSync(file, "utf8"));
  const record = value as Partial<RegisterTicketResponse> | null;
  if (
    !record ||
    typeof record.path !== "string" ||
    typeof record.base !== "string" ||
    typeof record.edited !== "string"
  ) {
    throw new Error(`Invalid register ticket response file: ${file}`);
  }
  return { path: record.path, base: record.base, edited: record.edited };
}

/** Keep lifecycle fields authoritative while merging the executor's edits against its base. */
function withLifecycle(content: string, lifecycle: string, path: string): string {
  const parsed = readRegisterItemContent(lifecycle, basename(path));
  if (!parsed) throw new Error(`Could not parse register ticket: ${path}`);
  return applyRegisterItemFields(content, {
    ...registerItemFieldsFromItem(parsed.item),
    block_reason: parsed.blockReason === CELL_NONE ? null : parsed.blockReason,
  });
}

/**
 * Three-way merge of the executor's ticket edit into the current ticket of the register branch.
 * The lifecycle fields of all three sides are aligned to the current ticket first, so only the
 * body is merged. Applying the same response twice returns `current` unchanged.
 */
export function mergeRegisterTicketResponse(
  cwd: string,
  current: string,
  response: RegisterTicketResponse,
): string {
  const scratch = mkdtempSync(join(tmpdir(), "specdojo-ticket-merge-"));
  try {
    const files = ["current", "base", "edited"].map((name) => join(scratch, name));
    [current, response.base, response.edited].forEach((content, index) =>
      writeFileSync(files[index]!, withLifecycle(content, current, response.path), "utf8"),
    );
    const result = gitResult(cwd, ["merge-file", "-p", ...files]);
    if (result.status !== 0) {
      throw new Error(
        `Concurrent register ticket edits conflict: ${response.path}; resolve and resume`,
      );
    }
    return String(result.stdout);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
