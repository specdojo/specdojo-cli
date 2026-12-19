import type { ConfigOperation, Notice, NoticeProject } from "./notices.js";
import type { Command } from "./package-manager.js";

export interface PlanInput {
  notices: readonly Notice[];
  projects: readonly NoticeProject[];
  currentVersion: string;
  targetVersion: string;
  /** Commands that install the target version. Empty when the version does not change. */
  installCommands: Command[];
  applies?: (notice: Notice, project: NoticeProject) => boolean;
}

export interface PlanStep {
  /** `<project>:<notice>#<n>` for notice steps, `install` and `distributed-files` otherwise. */
  id: string;
  phase: "before_install" | "config" | "install" | "after_install";
  kind: "run" | "edit_config" | "manual" | "install" | "files";
  projectId?: string;
  noticeId?: string;
  description?: string;
  args?: string[];
  operations?: ConfigOperation[];
  text?: string;
  commands?: Command[];
}

export interface Plan {
  currentVersion: string;
  targetVersion: string;
  updating: boolean;
  notices: {
    projectId: string;
    noticeId: string;
    title: string;
    summary: string;
    verification: string[];
  }[];
  blocked: string[];
  steps: PlanStep[];
}

export const FILES_CHECK_ARGS: readonly string[];
export function buildPlan(input: PlanInput): Plan;
export function describeStep(step: PlanStep): string;
export function formatPlan(plan: Plan): string;
