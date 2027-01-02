// 統括の宣言（PJR-QYGZ）。統括の project の `coordinator.manages` と、管理される側の
// `coordinated_by.project` の形と参照先を設定の読み込みで確かめる。値が同じ
// `(project_id, repository)` に解決されるかは、リポジトリを解決する `coordinator collect` が確かめる。

/** `projects.<id>.coordinator`。統括の project だけが持つ。 */
export type SpecDojoCoordinatorConfig = {
  /** 管理する project。同じリポジトリの project ID か、`external_projects` の別名。 */
  manages: string[];
  /** 統括の上限（PJR-4H83）。無ければ既定の値を使う。 */
  limits?: SpecDojoCoordinatorLimitsConfig;
  /** 管理する project との伝言（PJR-8WQ9）。試験的な機能で、無ければ使わない。 */
  messages?: SpecDojoCoordinatorMessagesConfig;
};

/** `projects.<id>.coordinator.messages`。 */
export type SpecDojoCoordinatorMessagesConfig = {
  /** 伝言を使うか。既定は false。 */
  enabled?: boolean;
};

/** 統括と個別の伝言を使うか。`coordinator.messages.enabled` が true のときだけ使う。 */
export function areCoordinatorMessagesEnabled(
  coordinator: SpecDojoCoordinatorConfig | undefined,
): boolean {
  return coordinator?.messages?.enabled === true;
}

/** `projects.<id>.coordinator.limits`。 */
export type SpecDojoCoordinatorLimitsConfig = {
  /** 1 日に統括が autopilot を付けてよい項目の数。計画の項目の数の上限も兼ねる。 */
  daily_autopilot?: number;
};

/** `coordinator.limits.daily_autopilot` の既定（PJR-M9H2 の 1 日 10 件）。 */
export const DEFAULT_DAILY_AUTOPILOT_LIMIT = 10;

/** 統括の上限を既定で埋めて返す。 */
export function resolveCoordinatorLimits(
  coordinator: SpecDojoCoordinatorConfig | undefined,
): Required<SpecDojoCoordinatorLimitsConfig> {
  return {
    daily_autopilot: coordinator?.limits?.daily_autopilot ?? DEFAULT_DAILY_AUTOPILOT_LIMIT,
  };
}

/** `projects.<id>.coordinated_by`。管理される側が統括を指す。 */
export type SpecDojoCoordinatedByConfig = {
  /** 統括の project。同じリポジトリの project ID か、`external_projects` の別名。 */
  project: string;
};

const COORDINATOR_KEYS = new Set(["manages", "limits", "messages"]);
const COORDINATOR_LIMIT_KEYS = new Set(["daily_autopilot"]);
const COORDINATOR_MESSAGE_KEYS = new Set(["enabled"]);
const COORDINATED_BY_KEYS = new Set(["project"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type DeclarationScope = {
  projectIds: readonly string[];
  externalAliases: readonly string[];
};

function referenceError(at: string, value: string, scope: DeclarationScope): string | undefined {
  if (scope.projectIds.includes(value) || scope.externalAliases.includes(value)) return undefined;
  return (
    `${at} "${value}" is neither a project id in projects nor an alias in external_projects` +
    ` (projects: ${scope.projectIds.join(", ") || "none"};` +
    ` external_projects: ${scope.externalAliases.join(", ") || "none"})`
  );
}

/**
 * `projects.<projectId>.coordinator` と `projects.<projectId>.coordinated_by` の誤りを返す。
 * 値は同じリポジトリの project ID か `external_projects` の別名でなければならず、自分自身は指せない。
 */
export function validateCoordinatorDeclarations(
  projectId: string,
  project: Record<string, unknown>,
  scope: DeclarationScope,
): string[] {
  const errors: string[] = [];
  const coordinator = project.coordinator;
  if (coordinator !== undefined) {
    const at = `projects.${projectId}.coordinator`;
    if (!isRecord(coordinator)) {
      errors.push(`${at} must be an object with manages`);
    } else {
      for (const key of Object.keys(coordinator).sort()) {
        if (!COORDINATOR_KEYS.has(key)) errors.push(`${at}: unknown key "${key}"`);
      }
      const manages = coordinator.manages;
      if (
        !Array.isArray(manages) ||
        manages.length === 0 ||
        !manages.every((value) => typeof value === "string" && value.trim() === value && value)
      ) {
        errors.push(
          `${at}.manages must be a non-empty array of project ids or external_projects aliases`,
        );
      } else {
        const seen = new Set<string>();
        for (const value of manages as string[]) {
          if (seen.has(value)) {
            errors.push(`${at}.manages lists "${value}" more than once`);
            continue;
          }
          seen.add(value);
          if (value === projectId) {
            errors.push(`${at}.manages must not list the coordinator project itself ("${value}")`);
            continue;
          }
          const error = referenceError(`${at}.manages`, value, scope);
          if (error) errors.push(error);
        }
      }
      const limits = coordinator.limits;
      if (limits !== undefined) {
        if (!isRecord(limits)) {
          errors.push(`${at}.limits must be an object`);
        } else {
          for (const key of Object.keys(limits).sort()) {
            if (!COORDINATOR_LIMIT_KEYS.has(key)) errors.push(`${at}.limits: unknown key "${key}"`);
          }
          const daily = limits.daily_autopilot;
          if (daily !== undefined && (!Number.isInteger(daily) || (daily as number) < 1)) {
            errors.push(`${at}.limits.daily_autopilot must be a positive integer`);
          }
        }
      }
      const messages = coordinator.messages;
      if (messages !== undefined) {
        if (!isRecord(messages)) {
          errors.push(`${at}.messages must be an object`);
        } else {
          for (const key of Object.keys(messages).sort()) {
            if (!COORDINATOR_MESSAGE_KEYS.has(key)) {
              errors.push(`${at}.messages: unknown key "${key}"`);
            }
          }
          if (messages.enabled !== undefined && typeof messages.enabled !== "boolean") {
            errors.push(`${at}.messages.enabled must be true or false`);
          }
        }
      }
    }
  }

  const coordinatedBy = project.coordinated_by;
  if (coordinatedBy !== undefined) {
    const at = `projects.${projectId}.coordinated_by`;
    if (!isRecord(coordinatedBy)) {
      errors.push(`${at} must be an object with project`);
    } else {
      for (const key of Object.keys(coordinatedBy).sort()) {
        if (!COORDINATED_BY_KEYS.has(key)) errors.push(`${at}: unknown key "${key}"`);
      }
      const value = coordinatedBy.project;
      if (typeof value !== "string" || !value || value.trim() !== value) {
        errors.push(`${at}.project must be a project id or an external_projects alias`);
      } else if (value === projectId) {
        errors.push(`${at}.project must not be the project itself ("${value}")`);
      } else {
        const error = referenceError(`${at}.project`, value, scope);
        if (error) errors.push(error);
      }
    }
  }
  return errors;
}
