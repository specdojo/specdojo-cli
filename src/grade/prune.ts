import { existsSync, readFileSync, statSync, unlinkSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { isGradeDocument } from "../shared/document-metadata.js";
import { isTrashedPath } from "../shared/catalog-paths.js";
import { comparableRealPath } from "../shared/comparable-path.js";
import { listFilesRecursive } from "../shared/fs.js";
import { gitProbe } from "../shared/git.js";
import { getProjectExecutionPath, resolveRepoRoot } from "../shared/specdojo-config.js";
import { specdojoRootDir } from "../shared/specdojo-config.js";
import { load } from "../shared/yaml.js";
import { isRecord, parseGradeDocument } from "./core.js";
import { gradeDocumentId } from "./result.js";
import { locateRecordedDocument, repoRelativePath, resolveProject } from "./targets.js";

// 廃止・改名した文書の採点の記録を片付ける。消してよいと確かめられた記録だけを対象にし、
// 確かめられないもの（手元にないリポジトリ、ほかのブランチや作業ツリーの文書）は残す。

/** Why a record can be removed. */
export type PruneReason = "missing" | "deprecated";

/** Why a record whose document is not at the recorded path is left alone. */
export type KeepReason = "moved" | "other-checkout" | "repository-not-found" | "unreadable";

/** A grade record that does not match a current document at its recorded path. */
export type PruneEntry = {
  /** Record file, relative to the project repository. */
  record: string;
  /** Document path the record holds, when the record is readable. */
  document?: string;
} & ({ action: "remove"; reason: PruneReason } | { action: "keep"; reason: KeepReason });

type RecordKind = "results" | "criteria" | "pipeline";
type RecordFields = { documentId?: string; path: string };

const RECORD_FILES: Record<RecordKind, string> = {
  results: ".yaml",
  criteria: "-done-criteria.yaml",
  pipeline: ".json",
};

function readRecord(file: string, kind: RecordKind): RecordFields | undefined {
  try {
    const content = readFileSync(file, "utf8");
    const parsed: unknown = kind === "pipeline" ? JSON.parse(content) : load(content);
    if (!isRecord(parsed)) return undefined;
    // A pipeline state names the document path `document`; the other records name its id so.
    const path = kind === "pipeline" ? parsed.document : parsed.path;
    const documentId = kind === "pipeline" ? parsed.document_id : parsed.document;
    if (typeof path !== "string" || !path) return undefined;
    if (kind !== "pipeline" && typeof documentId !== "string") return undefined;
    return { path, ...(typeof documentId === "string" ? { documentId } : {}) };
  } catch {
    return undefined;
  }
}

function isInside(base: string, path: string): boolean {
  const rel = relative(base, path);
  return rel !== ".." && !rel.startsWith(`..${sep}`) && resolve(rel) !== rel;
}

function toPosix(path: string): string {
  return path.split(sep).join("/");
}

function readDocument(path: string): { id?: string; isDeprecated: boolean } {
  let id: string | undefined;
  let isDeprecated = false;
  try {
    const content = readFileSync(path, "utf8");
    id = gradeDocumentId(content, path);
    const metadata = parseGradeDocument(content, path).data.specdojo;
    isDeprecated = isRecord(metadata) && metadata.status === "deprecated";
  } catch {
    // A file without readable metadata identifies no document.
  }
  return { id, isDeprecated };
}

function gitText(cwd: string, args: string[]): string | undefined {
  const result = gitProbe(cwd, args);
  return result.status === 0 ? result.stdout : undefined;
}

function hasGitMetadata(directory: string): boolean {
  for (let current = resolve(directory); ; current = dirname(current)) {
    if (existsSync(join(current, ".git"))) return true;
    if (current === dirname(current)) return false;
  }
}

type Checkout = { commit: string; has: (path: string) => boolean };

/** One repository (the project repository or a declared one) as seen by the pruning. */
class Repository {
  private documents?: Map<string, { path: string; isDeprecated: boolean }[]>;
  private checkouts?: Checkout[] | null;
  private prefix = "";

  constructor(readonly root: string) {}

  /** Documents of the current checkout that carry the id, by repository-relative path. */
  documentsWithId(id: string): { path: string; isDeprecated: boolean }[] {
    if (!this.documents) {
      this.documents = new Map();
      const listed = gitText(this.root, ["ls-files", "-z", "-co", "--exclude-standard"]);
      const files =
        listed === undefined
          ? listFilesRecursive(this.root, {
              exclude: (path) => /[\\/](node_modules|\.git)$/.test(path),
            }).map((path) => toPosix(relative(this.root, path)))
          : listed.split("\0").filter(Boolean);
      for (const path of files) {
        const segments = path.split("/");
        if (segments.includes("generated") || segments.includes("node_modules")) continue;
        const absolute = join(this.root, path);
        if (!isGradeDocument(absolute) || !existsSync(absolute)) continue;
        const document = readDocument(absolute);
        if (document.id === undefined) continue;
        const entries = this.documents.get(document.id) ?? [];
        entries.push({ path, isDeprecated: document.isDeprecated });
        this.documents.set(document.id, entries);
      }
    }
    return this.documents.get(id) ?? [];
  }

  /**
   * Whether another branch or work tree holds the path for a reason other than being behind the
   * current one. Unverifiable repositories count as holding it, so their records are kept.
   */
  isHeldElsewhere(path: string): boolean {
    const checkouts = this.otherCheckouts();
    if (checkouts === null) return true;
    const inRepository = `${this.prefix}${path}`;
    // The last commit of the current branch that touched a path which is gone now removed it.
    const removal = gitText(this.root, ["log", "-1", "--format=%H", "HEAD", "--", path])?.trim();
    return checkouts.some(
      (checkout) =>
        checkout.has(inRepository) &&
        (!removal ||
          gitProbe(this.root, ["merge-base", "--is-ancestor", removal, checkout.commit]).status ===
            0),
    );
  }

  /** Whether the history of the current branch had this id in the file at the path. */
  hadId(path: string, id: string): boolean {
    return !!gitText(this.root, [
      "log",
      "-1",
      "--format=%H",
      `-S${id}`,
      "HEAD",
      "--",
      path,
    ])?.trim();
  }

  private otherCheckouts(): Checkout[] | null {
    if (this.checkouts !== undefined) return this.checkouts;
    const top = gitText(this.root, ["rev-parse", "--show-toplevel"])?.trim();
    // Without Git there is no other branch; a repository Git cannot read is not verifiable.
    if (!top) return (this.checkouts = hasGitMetadata(this.root) ? null : []);
    this.prefix = gitText(this.root, ["rev-parse", "--show-prefix"])?.trim() ?? "";
    const worktrees = gitText(this.root, ["worktree", "list", "--porcelain"]);
    const refs = gitText(this.root, [
      "for-each-ref",
      "--format=%(objectname)",
      "refs/heads",
      "refs/remotes",
    ]);
    if (worktrees === undefined || refs === undefined) return (this.checkouts = null);

    const checkouts: Checkout[] = [];
    for (const block of worktrees.split(/\n\n+/)) {
      const directory = /^worktree (.+)$/m.exec(block)?.[1];
      const commit = /^HEAD ([0-9a-f]+)$/m.exec(block)?.[1];
      if (!directory || !commit || !existsSync(directory)) continue;
      if (comparableRealPath(directory) === comparableRealPath(top)) continue;
      checkouts.push({ commit, has: (path) => existsSync(join(directory, path)) });
    }
    for (const commit of new Set(refs.split("\n").filter(Boolean))) {
      let files: Set<string> | undefined;
      checkouts.push({
        commit,
        has: (path) => {
          files ??= new Set(
            gitText(this.root, [
              "ls-tree",
              "-r",
              "-z",
              "--name-only",
              "--full-tree",
              commit,
            ])?.split("\0"),
          );
          return files.has(path);
        },
      });
    }
    return (this.checkouts = checkouts);
  }
}

const localeOf = (path: string): string | undefined => /(?:^|\/)docs\/([a-z]{2})\//.exec(path)?.[1];

type Judgement =
  { action: "remove"; reason: PruneReason } | { action: "keep"; reason: KeepReason } | undefined;

function createJudge(projectOption: string | undefined, root: string) {
  const { project } = resolveProject(projectOption, root);
  const repositories = [
    new Repository(root),
    ...(project.repos ?? []).map((repo) => new Repository(resolveRepoRoot(root, repo))),
  ];
  // The deepest root wins: a declared repository may sit inside the project repository.
  const byDepth = [...repositories].sort((a, b) => b.root.length - a.root.length);
  const available = () => repositories.filter((repository) => existsSync(repository.root));

  return (record: RecordFields): Judgement => {
    const location = locateRecordedDocument(record.path, projectOption, root);
    const repository = byDepth.find((candidate) => isInside(candidate.root, location.path));
    if (location.isRepositoryMissing || !repository || !existsSync(repository.root))
      return { action: "keep", reason: "repository-not-found" };
    const path = toPosix(relative(repository.root, location.path));
    const exists = existsSync(location.path) && statSync(location.path).isFile();
    const { documentId } = record;

    if (exists) {
      const document = readDocument(location.path);
      const isSame = documentId === undefined || document.id === documentId;
      if (isSame) {
        return document.isDeprecated || isTrashedPath(path)
          ? { action: "remove", reason: "deprecated" }
          : undefined;
      }
    }

    if (documentId !== undefined) {
      // A translation shares the id but is another document.
      const found = available().flatMap((candidate) =>
        candidate
          .documentsWithId(documentId)
          .filter((entry) => {
            const locale = localeOf(entry.path);
            return !locale || !localeOf(path) || locale === localeOf(path);
          })
          .map((entry) => ({ ...entry, isTrashed: isTrashedPath(entry.path) })),
      );
      if (found.some((entry) => !entry.isDeprecated && !entry.isTrashed))
        return { action: "keep", reason: "moved" };
      if (found.length > 0) return { action: "remove", reason: "deprecated" };
    }

    // The file is there under another id: the record may come from a branch that renamed it.
    if (exists) {
      return repository.hadId(path, documentId!)
        ? { action: "remove", reason: "missing" }
        : { action: "keep", reason: "other-checkout" };
    }
    if (repository.isHeldElsewhere(path)) return { action: "keep", reason: "other-checkout" };
    return { action: "remove", reason: isTrashedPath(path) ? "deprecated" : "missing" };
  };
}

/** Grade records of the project whose document is gone, deprecated, or not where they say. */
export function planGradePrune(
  projectOption?: string,
  root: string = specdojoRootDir(),
): PruneEntry[] {
  const { project } = resolveProject(projectOption, root);
  const gradeDirectory = resolve(root, getProjectExecutionPath(project), "grade");
  const declared = new Set((project.repos ?? []).map((repo) => repo.name));
  const judge = createJudge(projectOption, root);
  const entries: PruneEntry[] = [];

  for (const kind of Object.keys(RECORD_FILES) as RecordKind[]) {
    const directory = join(gradeDirectory, kind);
    for (const file of listFilesRecursive(directory).sort()) {
      if (!file.endsWith(RECORD_FILES[kind])) continue;
      const record = repoRelativePath(file, root);
      const fields = readRecord(file, kind);
      if (!fields) {
        entries.push({ record, action: "keep", reason: "unreadable" });
        continue;
      }
      const namespace = toPosix(relative(directory, dirname(file)));
      const judgement: Judgement =
        kind === "results" && namespace && !declared.has(namespace)
          ? { action: "keep", reason: "repository-not-found" }
          : judge(fields);
      if (judgement) entries.push({ record, document: fields.path, ...judgement });
    }
  }
  return entries;
}

/** Delete the records the plan marks for removal and return how many were deleted. */
export function applyGradePrune(
  entries: readonly PruneEntry[],
  root: string = specdojoRootDir(),
): number {
  const removable = entries.filter((entry) => entry.action === "remove");
  for (const entry of removable) unlinkSync(resolve(root, entry.record));
  return removable.length;
}
