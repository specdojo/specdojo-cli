// `exec records audit`: finds records that were rewritten or deleted without the CLI, and changes
// that no event records, by comparing the working tree with Git since a base commit such as the
// previous release. Read-only; nothing is fetched.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import type { Command } from "commander";
import { resolveRegisterPaths } from "../register/core.js";
import { refExists } from "../register/ref-snapshot.js";
import { repoRelative } from "../shared/git.js";
import { resolveSyncBranchTargets } from "../shared/register-branch.js";
import { runRecordsDirectory } from "../shared/run-records.js";
import { specdojoRootDir } from "../shared/specdojo-config.js";
import { addProjectOptions } from "./core.js";
import { isExecEventV1 } from "./events.js";
import { resolveProjectPaths } from "./project.js";
import { auditExecEvents, auditRuns } from "./records-audit-events.js";
import {
  readFilesAt,
  readVersionsSince,
  resolveCommit,
  type FileVersion,
} from "./records-audit-history.js";
import { auditRegister, registerFileIdentity } from "./records-audit-register.js";
import type { AuditCount, AuditViolation } from "./records-audit-types.js";
import type { ExecEventV1 } from "./types.js";

export type RecordsAuditReport = {
  project: string;
  base: { ref: string; commit: string };
  /** Files at the base, so that a base without records is not taken for a clean result. */
  base_files: { register: number; exec_events: number };
  register: AuditCount;
  tasks: AuditCount;
  violations: AuditViolation[];
  limits: string[];
};

const LIMITS = [
  "A task change made without a run (such as release, reopen or a claim by hand) whose event was never written leaves nothing to compare with and is not found.",
  "An event written and then changed or deleted before it was committed is not found.",
];

const isEventFile = (path: string): boolean => path.toLowerCase().endsWith(".json");
const isRunStateFile = (path: string): boolean =>
  ["result.md", "pipeline-state.json"].includes(basename(path));

function readWorkingFiles(
  repoRoot: string,
  directory: string,
  select: (path: string) => boolean,
): FileVersion[] {
  const walk = (absolute: string): FileVersion[] =>
    existsSync(absolute)
      ? readdirSync(absolute, { withFileTypes: true })
          .sort((a, b) => (a.name < b.name ? -1 : 1))
          .flatMap((entry) => {
            const path = join(absolute, entry.name);
            if (entry.isDirectory()) return walk(path);
            const relativePath = repoRelative(repoRoot, path);
            return entry.isFile() && select(relativePath)
              ? [{ path: relativePath, content: readFileSync(path, "utf8") }]
              : [];
          })
      : [];
  return walk(join(repoRoot, directory));
}

/** Events that are published on the sync branch but not taken in to this checkout yet. */
function eventsOnSyncBranch(
  repoRoot: string,
  projectId: string,
  eventsPath: string,
  current: readonly FileVersion[],
): ExecEventV1[] {
  const target = resolveSyncBranchTargets(projectId, repoRoot).find(
    (candidate) => candidate.kind === "exec-events",
  );
  if (!target) return [];
  const present = new Set(current.map((file) => file.path));
  const events = new Map<string, ExecEventV1>();
  for (const ref of [
    `refs/heads/${target.branch}`,
    `refs/remotes/${target.remote}/${target.branch}`,
  ]) {
    if (!refExists(repoRoot, ref)) continue;
    const select = (path: string): boolean =>
      isEventFile(path) && !present.has(path) && !events.has(path);
    for (const { path, content } of readFilesAt(repoRoot, ref, eventsPath, select)) {
      try {
        const event: unknown = JSON.parse(content);
        if (isExecEventV1(event, path)) events.set(path, event);
      } catch {
        // It is judged when it is taken in.
      }
    }
  }
  return [...events.values()];
}

export function auditRecords(params: {
  repoRoot: string;
  projectId: string;
  executionPath: string;
  /** Absolute register directory and time zone, when the project has a register. */
  register?: { path: string; timeZone: string };
  base: string;
}): RecordsAuditReport {
  const { repoRoot, projectId, executionPath } = params;
  const commit = resolveCommit(repoRoot, params.base);
  const violations: AuditViolation[] = [];

  let register: AuditCount = { changes: 0, missing: 0 };
  let registerFiles = 0;
  if (params.register) {
    const registerPath = repoRelative(repoRoot, params.register.path);
    const select = (path: string): boolean =>
      registerFileIdentity(path, registerPath) !== undefined;
    const base = readFilesAt(repoRoot, commit, registerPath, select);
    registerFiles = base.length;
    const audit = auditRegister({
      registerPath,
      timeZone: params.register.timeZone,
      base,
      versions: readVersionsSince(repoRoot, commit, registerPath, select),
      current: readWorkingFiles(repoRoot, registerPath, select),
    });
    register = audit.count;
    violations.push(...audit.violations);
  }

  const eventsPath = repoRelative(repoRoot, join(executionPath, "exec", "events"));
  const currentEvents = readWorkingFiles(repoRoot, eventsPath, isEventFile);
  const baseEvents = readFilesAt(repoRoot, commit, eventsPath, isEventFile);
  const events = auditExecEvents({
    eventsPath,
    base: baseEvents,
    versions: readVersionsSince(repoRoot, commit, eventsPath, isEventFile),
    current: currentEvents,
  });
  violations.push(...events.violations);

  const runsPath = repoRelative(repoRoot, join(runRecordsDirectory(executionPath), "schedule"));
  const runs = auditRuns({
    base: readFilesAt(repoRoot, commit, runsPath, isRunStateFile),
    current: readWorkingFiles(repoRoot, runsPath, isRunStateFile),
    events: [
      ...events.events,
      ...eventsOnSyncBranch(repoRoot, projectId, eventsPath, currentEvents),
    ],
  });
  violations.push(...runs.violations);

  return {
    project: projectId,
    base: { ref: params.base, commit },
    base_files: { register: registerFiles, exec_events: baseEvents.length },
    register,
    tasks: {
      changes: events.count.changes + runs.count.changes,
      missing: events.count.missing + runs.count.missing,
    },
    violations,
    limits: params.register
      ? LIMITS
      : ["The project register was not checked: the project has no register.", ...LIMITS],
  };
}

function formatCount(label: string, { changes, missing }: AuditCount): string {
  const rate = changes === 0 ? "no changes" : `${((missing / changes) * 100).toFixed(2)}%`;
  return `${label}: ${missing} of ${changes} change(s) without a complete event (${rate})`;
}

export function formatRecordsAudit(report: RecordsAuditReport): string {
  const lines = report.violations.map(
    ({ kind, id, file, detail, commit }) =>
      `${kind}: ${id}: ${file}: ${detail}${commit ? ` [${commit.slice(0, 12)}]` : ""}`,
  );
  lines.push(
    `Base: ${report.base.ref} (${report.base.commit.slice(0, 12)}), ${report.base_files.register} register file(s) and ${report.base_files.exec_events} exec event(s)`,
    formatCount("Register", report.register),
    formatCount("Tasks", report.tasks),
    `Violations: ${report.violations.length}`,
    ...report.limits.map((limit) => `Not covered: ${limit}`),
  );
  return `${lines.join("\n")}\n`;
}

export function registerRecordsAuditCommand(records: Command): void {
  const audit = records
    .command("audit")
    .description(
      "Compare the register tickets and events, the exec events and the runs with Git since a base commit, and show what was rewritten or deleted and what no event records. Read-only; exits with 1 when it finds a violation",
    )
    .requiredOption("--base <ref>", "Commit, tag or branch to compare with (the previous release)");
  addProjectOptions(audit);
  audit.option("--json", "Print the report as JSON", false);
  audit.action((opts: { project?: string; base: string; json?: boolean }) => {
    try {
      const { projectId, executionPath } = resolveProjectPaths(opts);
      if (!projectId)
        throw new Error("the project is unknown; select it with --project <project-id>");
      let register: { path: string; timeZone: string } | undefined;
      try {
        const paths = resolveRegisterPaths({ project: projectId });
        register = { path: paths.projectRegisterPath, timeZone: paths.registerDateTimeZone };
      } catch (error) {
        // A project may have no register. Any other problem must not look like a clean result.
        if (!(error instanceof Error && error.message.startsWith("project_register_path not set")))
          throw error;
      }
      const report = auditRecords({
        repoRoot: resolve(specdojoRootDir()),
        projectId,
        executionPath,
        register,
        base: opts.base,
      });
      process.stdout.write(
        opts.json ? `${JSON.stringify(report, null, 2)}\n` : formatRecordsAudit(report),
      );
      if (report.violations.length > 0) process.exitCode = 1;
    } catch (error) {
      process.stderr.write(
        `blocked: ${error instanceof Error ? error.message : String(error)}; need=resolve the cause and run exec records audit again; ref=${opts.project ?? "current project"}\n`,
      );
      process.exitCode = 1;
    }
  });
}
