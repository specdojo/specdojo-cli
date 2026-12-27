import { existsSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { repoResolverContextForProject, resolveRepoPathValue } from "../shared/repo-resolver.js";
import { runRecordsDirectory } from "../shared/run-records.js";
import { resolveAgentMember, type MemberRoster } from "../shared/specdojo-config.js";

// PJR-K609 (decision PJR-FC8T): before grading, compare the grader with the agent that wrote the
// document. The same subject is the same roster agent, also when either is named by an alias. The
// model is not compared. A document written by a person, or whose writer is unknown, is not checked.

/** The last recorded exec run whose executor changed the document. */
export type DocumentEditor = {
  /** Executor as recorded in the evidence (a nickname, or an alias in older records). */
  actor: string;
  /** Run id of that exec run. */
  runId: string;
  completedAt: string;
};

/** Recorded in the grade result when the grader is the agent that wrote the document. */
export type GradeEditorMatch = {
  /** Roster nickname of the agent that wrote the document; equal to `graded_by`. */
  editor: string;
  /** Exec run in which that agent last changed the document; omitted when the record has none. */
  run_id?: string;
};

const EVIDENCE_FILE = "evidence.json";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function evidenceFilesBelow(directory: string): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const child = join(directory, entry.name);
    if (entry.isDirectory()) return evidenceFilesBelow(child);
    return entry.isFile() && entry.name === EVIDENCE_FILE ? [child] : [];
  });
}

function comparablePath(path: string): string {
  const absolute = resolve(path);
  return existsSync(absolute) ? realpathSync(absolute) : absolute;
}

type EvidenceChange = { path: string; status: string };

function evidenceChanges(value: unknown): EvidenceChange[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (change): change is EvidenceChange =>
      isRecord(change) && typeof change.path === "string" && typeof change.status === "string",
  );
}

/**
 * The last recorded writer of each document, read from the executor evidence of the exec runs
 * under `<execution_path>/runs/`. Only a succeeded executor stage counts, by the files it changed
 * itself. A document that no run record names has no entry: its writer is unknown.
 *
 * Keys are the given document paths. An evidence path is `<repo>:<path>` for a declared repository
 * and a project-repository path otherwise, as exec records them.
 */
export function findDocumentEditors(opts: {
  documentPaths: readonly string[];
  executionPath: string;
  projectId: string;
  rootDir: string;
}): Map<string, DocumentEditor> {
  const editors = new Map<string, DocumentEditor>();
  if (opts.documentPaths.length === 0) return editors;
  const documentsByRealPath = new Map(
    opts.documentPaths.map((path) => [comparablePath(resolve(opts.rootDir, path)), path] as const),
  );
  const names = new Set(opts.documentPaths.map((path) => basename(path)));
  const context = repoResolverContextForProject(opts.rootDir, opts.projectId);
  const runs = runRecordsDirectory(resolve(opts.rootDir, opts.executionPath));
  for (const file of evidenceFilesBelow(runs)) {
    let text: string;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    // Most run records do not name the documents; skip them without parsing.
    if (![...names].some((name) => text.includes(name))) continue;
    let evidence: unknown;
    try {
      evidence = JSON.parse(text);
    } catch {
      continue;
    }
    if (!isRecord(evidence) || !isRecord(evidence.stage)) continue;
    const { role, actor, status, completed_at: completedAt } = evidence.stage;
    if (role !== "executor" || status !== "succeeded") continue;
    if (typeof actor !== "string" || !actor.trim() || typeof completedAt !== "string") continue;
    const runId = typeof evidence.run_id === "string" ? evidence.run_id : "";
    // `changes` also lists what was already changed in an in-place working tree.
    const changes = evidenceChanges(evidence.attempt_changes ?? evidence.changes);
    for (const change of changes) {
      if (change.status.trim().startsWith("D")) continue;
      // A rename is recorded as "old -> new"; the writer wrote the new path.
      const recorded = change.path.split(" -> ").at(-1)?.trim();
      if (!recorded || !names.has(basename(recorded))) continue;
      let absolute: string;
      try {
        absolute = resolveRepoPathValue(context, recorded).absolutePath;
      } catch {
        // An undeclared repository or a path outside it names no document of this checkout.
        continue;
      }
      const document = documentsByRealPath.get(comparablePath(absolute));
      if (document === undefined) continue;
      const known = editors.get(document);
      if (known && known.completedAt >= completedAt) continue;
      editors.set(document, { actor: actor.trim(), runId, completedAt });
    }
  }
  return editors;
}

/**
 * Whether the grader is the agent that wrote the document. Both names are resolved through the
 * roster, so an alias matches its agent. A writer that is not a roster agent (a person, a runner
 * component, an agent no longer in the roster) is not compared.
 */
export function matchGraderWithEditor(opts: {
  grader: string;
  editor: DocumentEditor | undefined;
  roster: MemberRoster | null;
}): GradeEditorMatch | undefined {
  if (!opts.editor) return undefined;
  const editor = resolveAgentMember(opts.roster, opts.editor.actor);
  if (!editor) return undefined;
  const grader = resolveAgentMember(opts.roster, opts.grader);
  if (!grader || grader.nickname !== editor.nickname) return undefined;
  return {
    editor: editor.nickname,
    ...(opts.editor.runId ? { run_id: opts.editor.runId } : {}),
  };
}

/** `written by <agent> in exec run <id>`, for the warning and the stop reason. */
export function describeEditorMatch(match: GradeEditorMatch): string {
  return `written by ${match.editor}${match.run_id ? ` in exec run ${match.run_id}` : ""}`;
}
