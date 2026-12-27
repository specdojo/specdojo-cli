import dotenv from "dotenv";

// `.env` is ignored by Git and sits in the working tree, so an agent can write one in a task
// worktree without any check seeing it. The `specdojo` that the runner, a commit hook or a parent
// validation starts there loads the file into its own environment, and every child process
// inherits it. Names that choose which program Git, Node, npm, the shell or a hook manager starts
// (or which config file they read) are therefore not taken from the file. Credentials and
// `SPECDOJO_` settings, which is what the file is for, are loaded as before.

/** Names starting with one of these are not loaded (compared in upper case). */
const REFUSED_NAME_PREFIXES = [
  // Config from the environment (`GIT_CONFIG_COUNT`), `GIT_SSH_COMMAND`, `GIT_EXTERNAL_DIFF`, ...
  "GIT_",
  // `npm_config_script_shell`, `npm_config_node_options`, `npm_config_userconfig`, ...
  "NPM_CONFIG_",
  // Dynamic loader: `LD_PRELOAD`, `LD_LIBRARY_PATH`, `DYLD_INSERT_LIBRARIES`, ...
  "LD_",
  "DYLD_",
  // Functions exported to bash.
  "BASH_FUNC_",
  // `LEFTHOOK_CONFIG`, `LEFTHOOK_BIN`: which hook commands a commit runs.
  "LEFTHOOK",
] as const;

/** Names not loaded as a whole (compared in upper case). */
const REFUSED_NAMES: ReadonlySet<string> = new Set([
  // Code that Node loads at start-up, and where it resolves modules.
  "NODE_OPTIONS",
  "NODE_PATH",
  // Which programs a bare command name starts.
  "PATH",
  "PATHEXT",
  // Programs npm starts for scripts.
  "NPM_EXECPATH",
  "NPM_NODE_EXECPATH",
  // Files a shell reads at start-up, and how it parses and traces commands.
  "BASH_ENV",
  "ENV",
  "SHELL",
  "COMSPEC",
  "SHELLOPTS",
  "BASHOPTS",
  "PS4",
  "IFS",
  // Where Git, npm and the agent CLIs look for the user's config.
  "HOME",
  "USERPROFILE",
  "XDG_CONFIG_HOME",
  // Programs Git and other tools start on request.
  "EDITOR",
  "VISUAL",
  "PAGER",
  "SSH_ASKPASS",
]);

/** Whether a name written in `.env` is left out of the process environment. */
export function isRefusedEnvFileName(name: string): boolean {
  const upper = name.toUpperCase();
  return (
    REFUSED_NAMES.has(upper) || REFUSED_NAME_PREFIXES.some((prefix) => upper.startsWith(prefix))
  );
}

// One warning per file and process: a command loads the same file several times.
const warnedPaths = new Set<string>();

/**
 * Load `path` into `process.env` like `dotenv.config`: a missing file is no error and a variable
 * the environment already has keeps its value. Names for which `isRefusedEnvFileName` holds are
 * left out. The warning gives their number only; neither a name nor a value of the file is printed.
 */
export function loadEnvFile(path: string): void {
  const loaded: Record<string, string> = {};
  dotenv.config({ path, quiet: true, processEnv: loaded });
  let refused = 0;
  for (const [name, value] of Object.entries(loaded)) {
    if (isRefusedEnvFileName(name)) {
      refused += 1;
    } else if (!(name in process.env)) {
      process.env[name] = value;
    }
  }
  if (refused === 0 || warnedPaths.has(path)) return;
  warnedPaths.add(path);
  process.stderr.write(
    `warning: ${refused} variable(s) in ${path} were not loaded: .env cannot set names that ` +
      "choose the programs or config files Git, Node, npm, the shell or lefthook use " +
      "(GIT_*, NODE_OPTIONS, NODE_PATH, npm_config_*, PATH, HOME, XDG_CONFIG_HOME, LD_*, " +
      "LEFTHOOK* and the like). Set them in the environment that starts specdojo.\n",
  );
}
