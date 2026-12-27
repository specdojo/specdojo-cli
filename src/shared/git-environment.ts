import { gitLockEnvironment } from "./cross-process-lock.js";

export const GIT_LOCAL_ENV_VARS = [
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_COMMON_DIR",
  "GIT_DIR",
  "GIT_GRAFT_FILE",
  "GIT_IMPLICIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_NO_REPLACE_OBJECTS",
  "GIT_OBJECT_DIRECTORY",
  "GIT_PREFIX",
  "GIT_REPLACE_REF_BASE",
  "GIT_SHALLOW_FILE",
  "GIT_WORK_TREE",
] as const;

export function removeGitLocalEnvironment(environment: NodeJS.ProcessEnv): void {
  for (const name of GIT_LOCAL_ENV_VARS) delete environment[name];
}

// `core.fsmonitor` names a command that Git runs whenever it refreshes the index (`git status`,
// `git diff`). The local config is shared by every worktree, so an agent that writes the key there
// would have its command run by the Git the runner starts next, including the commands that record
// why the run was stopped. Config from the environment outranks the config files, so the key is
// switched off for every Git started with `gitEnvironment()`. Only the speed-up of a file system
// monitor is lost. Other keys that name commands (`diff.external`, filters, hooks) are not covered.
const GIT_CONFIG_OVERRIDES: ReadonlyArray<readonly [key: string, value: string]> = [
  ["core.fsmonitor", "false"],
];

/**
 * Append `GIT_CONFIG_OVERRIDES` to the `GIT_CONFIG_COUNT` list of `environment`, after the entries
 * it already has, so that they win. A list that already ends with them (a `specdojo` started by
 * another one) is left alone, and so is a count Git itself would reject.
 */
export function addGitConfigOverrides(environment: NodeJS.ProcessEnv): void {
  const current = environment.GIT_CONFIG_COUNT ?? "0";
  if (!/^\d+$/u.test(current)) return;
  const count = Number(current);
  const first = count - GIT_CONFIG_OVERRIDES.length;
  const present =
    first >= 0 &&
    GIT_CONFIG_OVERRIDES.every(
      ([key, value], index) =>
        environment[`GIT_CONFIG_KEY_${first + index}`] === key &&
        environment[`GIT_CONFIG_VALUE_${first + index}`] === value,
    );
  if (present) return;
  GIT_CONFIG_OVERRIDES.forEach(([key, value], index) => {
    environment[`GIT_CONFIG_KEY_${count + index}`] = key;
    environment[`GIT_CONFIG_VALUE_${count + index}`] = value;
  });
  environment.GIT_CONFIG_COUNT = String(count + GIT_CONFIG_OVERRIDES.length);
}

export function gitEnvironment(): NodeJS.ProcessEnv {
  const environment = { ...process.env, ...gitLockEnvironment() };
  removeGitLocalEnvironment(environment);
  addGitConfigOverrides(environment);
  return environment;
}
