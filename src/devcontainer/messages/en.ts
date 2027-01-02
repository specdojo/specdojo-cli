import type { TranslatedMessages } from "../../shared/messages.js";
import type { ja } from "./ja.js";

export const en = {
  "sshConfig.title": "Sample settings for ~/.ssh/config on the client",
  "sshConfig.placeholders":
    "Replace placeholders such as <host> and <user> with the values of your environment.",
  "sshConfig.host": "Regular connection to the always-on host",
  "sshConfig.tmux": "Connection that enters the tmux session in the devcontainer directly",
  "sshConfig.path":
    "RemoteCommand runs in a non-interactive shell, so PATH settings in files such as ~/.zshrc on the host are not loaded.",
  "sshConfig.dockerOnly":
    "A regular connection (container running or stopped) does not need Node.js (only docker is used).",
  "sshConfig.cliStart":
    "The Dev Container CLI is started automatically only when the container does not exist yet.",
  "sshConfig.checkCli":
    "Run \"ssh <host> 'command -v devcontainer'\" on the client to check that the Dev Container CLI is found.",
  "sshConfig.cliMissing":
    "If it is not found, set the SPECDOJO_NODE_BIN environment variable on the host, or check PATH in the login shell.",
  "sshConfig.addForward":
    "Add LocalForward lines to match the published ports (appPort / forwardPorts) in devcontainer.json.",
  "sshConfig.docsPortOpen":
    "The host port of the docs site is decided when the container is created. Add the LocalForward line that the host script shows here.",
  "sshConfig.forwardExample": "Example: LocalForward 5173 127.0.0.1:5173",

  "warning.configUnreadable":
    "Warning: could not read worktree_base from {path} ({reason}); using {fallback}.",
  "warning.worktreeOutside":
    "Warning: worktree_base {base} is not under the workspace parent mounted at {root}; the exec worktrees are not put on a named volume.",
  "warning.extensionsUnmergeable":
    'Warning: {path} was left unchanged because it cannot be read as a JSON object whose "recommendations" is an array. Add these recommendations by hand:{extensions}',
  "warning.unknownEditor": 'Warning: unknown editor "{name}"',
  "warning.unknownProvider": 'Warning: unknown provider "{name}"',
  "hostPort.specified": "Host port of the docs site: {port} (as specified)",
  "hostPort.specifiedInUse":
    "Warning: the specified host port {port} of the docs site is in use. The container would fail to start, so run `devcontainer scaffold --force` with another `--host-port` (add the options such as --preset that you used before).",
  "hostPort.existing":
    "Host port of the docs site: {port} (the fixed port of the current devcontainer.json is kept). To pick a free port when the container is created, change the `appPort` value to `{entry}`.",
  "hostPort.open":
    "Host port of the docs site: decided when the container is created. The host script (`.specdojo/host/devcontainer-tmux.sh`; write it with `devcontainer host-script` if it is missing) picks the first free port from 5173 and shows the URL. When you create the container directly with VS Code or `devcontainer up`, it is the SPECDOJO_DOCS_PORT environment variable, or 5173.",

  nextSteps:
    "Next steps:\n  1. Commit the scaffolded files.\n  2. Open this directory in a Dev Container (VS Code or compatible editor).\n  3. Remote host: copy .devcontainer/remote-host/specdojo-tmux.sh.sample to the host (e.g. ~/bin/) and merge ssh-config.sample into ~/.ssh/config on your client.",
} as const satisfies TranslatedMessages<typeof ja>;
