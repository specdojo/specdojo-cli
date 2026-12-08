import type { JobRepository } from "./repository.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function getPath(source: Record<string, unknown>, path: string): unknown {
  let current: unknown = source;
  for (const part of path.split(".")) {
    if (!isRecord(current) || !Object.hasOwn(current, part)) return undefined;
    current = current[part];
  }
  return current;
}

function templateValue(value: unknown): string {
  return Array.isArray(value) ? value.join(",") : String(value ?? "");
}

export function renderJobTemplate(
  template: string,
  context: {
    job_id: string;
    job_run_id?: string;
    project_id: string;
    specdojo: string;
    scheduled_at: string;
    inputs: Record<string, unknown>;
    checkpoint: Record<string, unknown>;
    repo?: JobRepository;
  },
): string {
  return template.replace(/\{\{\s*([a-z_][a-z0-9_.]*)\s*\}\}/gi, (_match, path: string) => {
    if (path === "job_id") return context.job_id;
    if (path === "job_run_id") {
      if (!context.job_run_id) {
        throw new Error("Job template value job_run_id is unavailable before Run identity exists");
      }
      return context.job_run_id;
    }
    if (path === "project_id") return context.project_id;
    if (path === "specdojo") return context.specdojo;
    if (path === "scheduled_at") return context.scheduled_at;
    if (path === "repo" || path === "repo_root") {
      if (!context.repo)
        throw new Error(`Job template value ${path} requires the Job to declare repo`);
      return path === "repo" ? context.repo.name : context.repo.root;
    }
    if (path.startsWith("inputs.")) return templateValue(getPath(context.inputs, path.slice(7)));
    if (path.startsWith("checkpoint."))
      return templateValue(getPath(context.checkpoint, path.slice(11)));
    throw new Error(`Unknown job template value: ${path}`);
  });
}
