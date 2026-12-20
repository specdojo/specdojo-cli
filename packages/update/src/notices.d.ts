export type ConfigOperation =
  | { move: { from: string; to: string } }
  | { copy: { from: string; to: string } }
  | { delete: string }
  | { require_missing: { key: string; message: string } };

export interface NormalizedStep {
  when: "before_install" | "after_install";
  version?: "installed" | "target";
  description?: string;
  run?: string[];
  edit_config?: ConfigOperation[];
  manual?: string;
}

export type NoticeCondition = {
  path_exists?: string;
  path_missing?: string;
  dir_has_files?: string;
  dir_has_direct_files?: string;
  files_match?: string;
  files_contain?: { glob: string; pattern: string };
  config_key_present?: string;
  config_key_missing?: string;
};

export type ConditionGroup = {
  all?: NoticeCondition[];
  any?: NoticeCondition[];
};

export interface RawNotice {
  id: string;
  title: string;
  versions: { min: string; below?: string };
  before_update?: boolean;
  applies_when: ConditionGroup;
  summary: string;
  steps: (string | NormalizedStep)[];
  verification: string[];
}

export interface Notice extends Omit<RawNotice, "steps"> {
  steps: NormalizedStep[];
}

export interface NoticeProject {
  repoRoot: string;
  projectId: string;
  project: Record<string, unknown>;
}

export const NOTICES_DIRECTORY: string;
export const CONFIG_PATH: string;
export function noticeProblems(data: unknown): string[];
export function normalizeSteps(notice: RawNotice): NormalizedStep[];
export function loadNotices(packageRoot: string): Notice[];
export function noticeVersionApplies(
  notice: { versions: { min: string; below?: string } },
  version: string,
): boolean;
export function readRawConfig(repoRoot: string): Record<string, unknown> | undefined;
export function configProjects(
  repoRoot: string,
  config: Record<string, unknown> | undefined,
): NoticeProject[];
export function expandNoticeText(text: string, project: NoticeProject): string | undefined;
export function getConfigValue(object: unknown, key: string): unknown;
export function evaluateCondition(condition: NoticeCondition, project: NoticeProject): boolean;
export function noticeConditionsApply(notice: Notice, project: NoticeProject): boolean;
