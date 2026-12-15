// 登録簿を Git の refs から読む（PJR-QYGZ）。作業ツリーは読まないため、途中の変更や別の run の
// worktree の状態に左右されない。`externalItemIds`（derived_from の検査）と `coordinator collect`
// が同じ refs の選び方を使う。
import { spawnSync } from "node:child_process";
import { posix } from "node:path";
import { gitEnvironment, gitOutput, gitResult, GIT_OUTPUT_MAX_BUFFER } from "../shared/git.js";
import { registerSyncBranchName } from "../shared/register-branch.js";
import type { SpecDojoProjectConfig } from "../shared/specdojo-config.js";
import { resolveProjectIntegrationBranch } from "./cross-project.js";
import {
  displayIdFromRegisterEventFilename,
  readRegisterEventsFromContent,
  REGISTER_EVENTS_DIRNAME,
  type RegisterEventV1,
} from "./events.js";
import {
  compareRegisterItemIds,
  displayIdFromTicketFilename,
  readRegisterItemContent,
} from "./item.js";
import type { PjrItem } from "./item.js";

/**
 * Refs that carry the project's register, in reading order: the integration branch (items already
 * taken in) and, when `sync` / `register_sync` is enabled, the register sync branch (local and
 * remote-tracking), where items are published before intake.
 */
export function registerRefCandidates(
  projectId: string,
  project: Pick<SpecDojoProjectConfig, "integration_branch" | "sync" | "register_sync">,
): string[] {
  const candidates = [`refs/heads/${resolveProjectIntegrationBranch(projectId, project)}`];
  const sync = registerSyncBranchName(projectId, project);
  if (sync) {
    candidates.push(`refs/heads/${sync.branch}`, `refs/remotes/${sync.remote}/${sync.branch}`);
  }
  return candidates;
}

export function refExists(repoRoot: string, ref: string): boolean {
  return gitResult(repoRoot, ["show-ref", "--verify", "--quiet", ref]).status === 0;
}

/** Existing refs among `registerRefCandidates`, or a reason when none exists. */
export function existingRegisterRefs(
  repoRoot: string,
  projectId: string,
  project: Pick<SpecDojoProjectConfig, "integration_branch" | "sync" | "register_sync">,
): { refs: string[] } | { unreadable: string } {
  const candidates = registerRefCandidates(projectId, project);
  const refs = candidates.filter((ref) => refExists(repoRoot, ref));
  return refs.length > 0
    ? { refs }
    : { unreadable: `none of ${candidates.join(", ")} exists in ${repoRoot}` };
}

export type RegisterSnapshotItem = {
  id: string;
  item: PjrItem;
  events: RegisterEventV1[];
  /** Ref whose ticket and event log were used. */
  ref: string;
  /** Ticket Markdown at that ref (the plan digest is recomputed from it). */
  content: string;
};

export type RegisterSnapshot = {
  /** Commit each ref pointed to when it was read. */
  commits: { ref: string; commit: string }[];
  items: RegisterSnapshotItem[];
};

/** Read blobs `<rev>:<path>` in one `git cat-file --batch`. Missing objects are skipped. */
function readBlobs(repoRoot: string, specs: readonly string[]): Map<string, string> {
  const blobs = new Map<string, string>();
  if (specs.length === 0) return blobs;
  const result = spawnSync("git", ["-C", repoRoot, "cat-file", "--batch"], {
    cwd: repoRoot,
    env: gitEnvironment(),
    input: `${specs.join("\n")}\n`,
    maxBuffer: GIT_OUTPUT_MAX_BUFFER,
  });
  if (result.status !== 0 || result.error) {
    const stderr = result.stderr ? result.stderr.toString("utf8").trim() : "";
    throw new Error(
      `git cat-file --batch failed in ${repoRoot}: ${result.error?.message ?? stderr}`,
    );
  }
  const output = result.stdout;
  let offset = 0;
  for (const spec of specs) {
    const headerEnd = output.indexOf(0x0a, offset);
    if (headerEnd < 0) break;
    const header = output.subarray(offset, headerEnd).toString("utf8");
    offset = headerEnd + 1;
    const match = /^[0-9a-f]+ (\w+) (\d+)$/.exec(header);
    if (!match) continue; // `<spec> missing`
    const size = Number(match[2]);
    if (match[1] === "blob")
      blobs.set(spec, output.subarray(offset, offset + size).toString("utf8"));
    offset += size + 1;
  }
  return blobs;
}

/**
 * Read the tickets and event logs under `registerPath` from each of `refs`. An item found in
 * several refs is taken from the ref with the longest event log (logs only grow, so it is the
 * newest); a tie keeps the earlier ref. Items are returned in display ID order.
 */
export function readRegisterSnapshotFromRefs(
  repoRoot: string,
  refs: readonly string[],
  registerPath: string,
): RegisterSnapshot {
  const register = posix.normalize(registerPath.replaceAll("\\", "/")).replace(/\/$/, "");
  const eventsDir = `${register}/${REGISTER_EVENTS_DIRNAME}`;
  const commits: RegisterSnapshot["commits"] = [];
  const chosen = new Map<string, RegisterSnapshotItem>();
  for (const ref of refs) {
    const commit = gitOutput(repoRoot, ["rev-parse", "--verify", `${ref}^{commit}`]).trim();
    commits.push({ ref, commit });
    const files = gitOutput(repoRoot, ["ls-tree", "-r", "--name-only", commit, "--", register])
      .split(/\r?\n/)
      .filter(Boolean);
    const tickets = new Map<string, string>();
    const eventFiles = new Map<string, string>();
    for (const file of files) {
      const dir = posix.dirname(file);
      const name = posix.basename(file);
      if (dir === register) {
        const id = displayIdFromTicketFilename(name);
        if (id) tickets.set(id, file);
      } else if (dir === eventsDir) {
        const id = displayIdFromRegisterEventFilename(name);
        if (id) eventFiles.set(id, file);
      }
    }
    const specs = [...tickets.values(), ...eventFiles.values()].map((file) => `${commit}:${file}`);
    const blobs = readBlobs(repoRoot, specs);
    for (const [id, file] of tickets) {
      const content = blobs.get(`${commit}:${file}`);
      if (content === undefined) continue;
      const parsed = readRegisterItemContent(content, posix.basename(file));
      if (!parsed) continue;
      const eventFile = eventFiles.get(id);
      const eventContent = eventFile ? blobs.get(`${commit}:${eventFile}`) : undefined;
      const events =
        eventFile && eventContent !== undefined
          ? readRegisterEventsFromContent(eventContent, `${ref}:${eventFile}`)
          : [];
      const previous = chosen.get(id);
      if (!previous || events.length > previous.events.length) {
        chosen.set(id, { id, item: parsed.item, events, ref, content });
      }
    }
  }
  return {
    commits,
    items: [...chosen.values()].sort((a, b) => compareRegisterItemIds(a.id, b.id)),
  };
}
