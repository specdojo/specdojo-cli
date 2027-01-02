// 統括の返事の根拠の検査（PJR-92JY）。項目は決定済みか完了、文書は commit 済みで実在することを、作業ツリー
// ではなく Git から確かめる。根拠が本当にその判断を支えるかは、読む側が確かめる。
import { posix } from "node:path";
import { readCoordinatorItem, type CoordinatorLocation } from "../coordinator/approval.js";
import { refExists } from "../register/ref-snapshot.js";
import { gitProbe } from "../shared/git.js";
import { resolveProjectIntegrationBranch } from "../shared/project-selection.js";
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

function checkDocument(location: CoordinatorLocation, path: string, value: string): string {
  const normalized = posix.normalize(path.replaceAll("\\", "/"));
  if (
    path === "" ||
    /[\p{Cc}:]/u.test(path) ||
    posix.isAbsolute(normalized) ||
    normalized === "." ||
    normalized === ".." ||
    normalized.startsWith("../")
  ) {
    throw new Error(
      `Invalid --basis: "${value}". Use PJR-XXXX, <project>:PJR-XXXX, or the path of a document ` +
        `from the repository root, optionally as <project>:<path>`,
    );
  }
  const project = location.config.projects[location.projectId] ?? {};
  const branch = `refs/heads/${resolveProjectIntegrationBranch(location.projectId, project)}`;
  const ref = refExists(location.repoRoot, branch) ? branch : "HEAD";
  if (gitProbe(location.repoRoot, ["cat-file", "-t", `${ref}:${normalized}`]).stdout !== "blob") {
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
