#!/usr/bin/env bash
#
# local-tmux.sh
#
# Creates the tmux session for this workspace on this machine (macOS, WSL, or Linux), or attaches
# to it when it already exists. `specdojo init` writes it to .specdojo/host/local-tmux.sh when you
# choose tmux without a Dev Container.
# The orchestrator and exec runs started in the session continue after you close the terminal.
#
# Usage:
#   bash .specdojo/host/local-tmux.sh            # attach to the session of this workspace
#   bash .specdojo/host/local-tmux.sh <name>     # use another session name
#
# Detach with Ctrl-b d (the session stays). Run the same command to attach again.
#
set -euo pipefail

if ! command -v tmux >/dev/null 2>&1; then
  echo "tmux was not found. Install it, for example with 'brew install tmux' on macOS or 'sudo apt install tmux' on WSL and Linux." >&2
  exit 1
fi

workspace_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
default_name="specdojo-$(basename "$workspace_dir" | tr -c 'A-Za-z0-9_-' '-' | sed 's/-*$//')"
session_name="${1:-$default_name}"

# "=" makes tmux match the exact name. Without it, "app" also matches a session named "app-two".
if ! tmux has-session -t "=$session_name" 2>/dev/null; then
  tmux new-session -d -s "$session_name" -c "$workspace_dir"
fi

if [ -n "${TMUX:-}" ]; then
  exec tmux switch-client -t "=$session_name"
fi
exec tmux attach-session -t "=$session_name"
