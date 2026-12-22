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
  "sshConfig.forwardExample": "Example: LocalForward 5173 127.0.0.1:5173",
} as const satisfies TranslatedMessages<typeof ja>;
