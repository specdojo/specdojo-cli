// 統括の返事の根拠（PJR-92JY、PJR-AA4E）。送るときは、項目は決定済みか完了、文書は commit 済みで実在する
// ことを、作業ツリーではなく Git から確かめる。読むときは、根拠の要点を同じ Git から引き直す。根拠が本当に
// その判断を支えるかは、読む側が確かめる。
import { posix } from "node:path";
import { readCoordinatorItem, type CoordinatorLocation } from "../coordinator/approval.js";
import { parseRegisterItemRef } from "../register/derivation.js";
import { isPlaceholderCell, readRegisterItemContent } from "../register/item.js";
import { refExists, type RegisterSnapshotItem } from "../register/ref-snapshot.js";
import { gitOutput, gitProbe } from "../shared/git.js";
import { resolveProjectIntegrationBranch } from "../shared/project-selection.js";
import { errorSummary, unescapeMarkdownCell } from "../shared/text.js";
import { canonicalItemRef, participantLocation, type MessageSelf } from "./message-address.js";

const BASIS_STATUSES: readonly string[] = ["decided", "done"];

function checkItem(location: CoordinatorLocation, ref: string): void {
  const id = ref.slice(ref.indexOf(":") + 1);
  const found = readCoordinatorItem(location, id);
  if (!found) throw new Error(`--basis ${ref} is not in the register of that project`);
  if (!BASIS_STATUSES.includes(found.item.status)) {
    throw new Error(`--basis ${ref} is ${found.item.status}; use a decided or done item`);
  }
}

/** リポジトリのルートからのパスにそろえる。リポジトリの外を指す値と、パスでない値は undefined。 */
function normalizeDocumentPath(path: string): string | undefined {
  const normalized = posix.normalize(path.replaceAll("\\", "/"));
  const invalid =
    path === "" ||
    /[\p{Cc}:]/u.test(path) ||
    posix.isAbsolute(normalized) ||
    normalized === "." ||
    normalized === ".." ||
    normalized.startsWith("../");
  return invalid ? undefined : normalized;
}

/** 文書を読む ref。統合ブランチが無ければ HEAD。 */
function documentRef(location: CoordinatorLocation): string {
  const project = location.config.projects[location.projectId] ?? {};
  const branch = `refs/heads/${resolveProjectIntegrationBranch(location.projectId, project)}`;
  return refExists(location.repoRoot, branch) ? branch : "HEAD";
}

function isCommittedFile(location: CoordinatorLocation, ref: string, path: string): boolean {
  return gitProbe(location.repoRoot, ["cat-file", "-t", `${ref}:${path}`]).stdout === "blob";
}

function checkDocument(location: CoordinatorLocation, path: string, value: string): string {
  const normalized = normalizeDocumentPath(path);
  if (normalized === undefined) {
    throw new Error(
      `Invalid --basis: "${value}". Use PJR-XXXX, <project>:PJR-XXXX, or the path of a document ` +
        `from the repository root, optionally as <project>:<path>`,
    );
  }
  const ref = documentRef(location);
  if (!isCommittedFile(location, ref, normalized)) {
    throw new Error(`--basis ${value} does not exist as a committed file (looked in ${ref})`);
  }
  return normalized;
}

/** 根拠を確かめ、統括から見た `<project>:<項目の ID か文書のパス>` にそろえて返す。 */
export function resolveBasis(self: MessageSelf, value: string): string {
  const text = value.trim();
  const item = canonicalItemRef(self, text);
  if (item !== undefined) {
    checkItem(participantLocation(self, item.slice(0, item.indexOf(":")))!, item);
    return item;
  }
  const separator = text.indexOf(":");
  const project = separator > 0 ? text.slice(0, separator) : self.coordinator.projectId;
  const location = participantLocation(self, project);
  if (!location) throw new Error(`--basis ${value} names an unknown project: "${project}"`);
  return `${project}:${checkDocument(location, text.slice(separator + 1), value)}`;
}

/** 読む時点の根拠の要点。`ref` だけが伝言にある値で、ほかは根拠のリポジトリの Git から取る。 */
export type BasisRecord = { ref: string } & (
  | {
      kind: "item";
      title: string;
      status: string;
      conclusion?: string;
      /** 送った後に状態が変わったときだけ持つ、送った時点から今までの状態の並び。 */
      statusPath?: string[];
    }
  | { kind: "document"; path: string; title?: string }
  | { kind: "unreadable"; reason: string }
);

/** 送った後の状態の移り。event が無くても、今の状態が送るときの検査に合わなければ変わったとみなす。 */
function statusPathSince(found: RegisterSnapshotItem, sentAt: number): string[] | undefined {
  const { status } = found.item;
  const moves = found.events.filter(
    (event) => event.from_status !== event.to_status && Date.parse(event.ts) > sentAt,
  );
  const first = moves[0]?.from_status;
  if (first) return [first, ...moves.map((event) => event.to_status)];
  return BASIS_STATUSES.includes(status) ? undefined : [BASIS_STATUSES.join("/"), status];
}

/** Markdown の H1。frontmatter とコードブロックの中の `#` は見ない。 */
function documentTitle(path: string, content: string): string | undefined {
  if (!/\.(?:md|mdx|markdown)$/iu.test(path)) return undefined;
  const body = content.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/u, "");
  let inFence = false;
  for (const line of body.split(/\r?\n/u)) {
    if (/^\s*(?:```|~~~)/u.test(line)) inFence = !inFence;
    else if (!inFence && /^#\s+\S/u.test(line)) return line.replace(/^#\s+/u, "");
  }
  return undefined;
}

/**
 * 伝言に残る根拠の名前から、今の要点を引く。伝言の本文は根拠が無くても読めるようにするため、読めない
 * 理由は投げずに返す。
 */
export function readBasis(self: MessageSelf, ref: string, sentAt: string): BasisRecord {
  try {
    const separator = ref.indexOf(":");
    const project = ref.slice(0, Math.max(separator, 0));
    const location = participantLocation(self, project);
    if (!location) throw new Error(`unknown project: "${project}"`);
    const item = parseRegisterItemRef(ref, "");
    if (item) {
      const found = readCoordinatorItem(location, item.itemId);
      if (!found) throw new Error("the item is not in the register of that project");
      if (readRegisterItemContent(found.content, posix.basename(found.file))?.isUnreadable) {
        throw new Error("the frontmatter of the item is broken");
      }
      const { title, status, conclusion } = found.item;
      const statusPath = statusPathSince(found, Date.parse(sentAt));
      return {
        ref,
        kind: "item",
        title: unescapeMarkdownCell(title),
        status,
        ...(isPlaceholderCell(conclusion) ? {} : { conclusion }),
        ...(statusPath ? { statusPath } : {}),
      };
    }
    const path = normalizeDocumentPath(ref.slice(separator + 1));
    if (path === undefined) throw new Error("the path of the document is invalid");
    const source = documentRef(location);
    if (!isCommittedFile(location, source, path)) {
      throw new Error(`the document is not a committed file (looked in ${source})`);
    }
    const title = documentTitle(
      path,
      gitOutput(location.repoRoot, ["cat-file", "blob", `${source}:${path}`]),
    );
    return { ref, kind: "document", path, ...(title === undefined ? {} : { title }) };
  } catch (error) {
    return { ref, kind: "unreadable", reason: errorSummary(error) };
  }
}
