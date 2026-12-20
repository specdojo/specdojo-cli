#!/usr/bin/env bash
# Restore configuration volumes after creation and on every container start.
set -euo pipefail

for parent in "${HOME}/.local" "${HOME}/.local/share" "${HOME}/.config"; do
  sudo mkdir -p "$parent"
  sudo chown "$(id -u):$(id -g)" "$parent"
  chmod 755 "$parent"
done

# Generated from the configuration volume mounts selected by scaffold.
DIRS=(
__SPECDOJO_AGENT_DIRS__
)
for dir in "${DIRS[@]}"; do
  sudo mkdir -p "$dir"
  sudo chown -R "$(id -u):$(id -g)" "$dir"
  chmod 700 "$dir"
done

GIT_CONFIG_FILE="${GIT_CONFIG_GLOBAL:-${HOME}/.config/git/config}"
sudo touch "$GIT_CONFIG_FILE"
sudo chown "$(id -u):$(id -g)" "$GIT_CONFIG_FILE"
chmod 600 "$GIT_CONFIG_FILE"
HOST_GIT_CONFIG="${HOME}/.gitconfig"
if [ "$GIT_CONFIG_FILE" != "$HOST_GIT_CONFIG" ]; then
  include_paths="$(git config --file "$GIT_CONFIG_FILE" --get-all include.path || true)"
  if ! printf '%s\n' "$include_paths" | grep -qxF "$HOST_GIT_CONFIG"; then
    tmp="$(mktemp "${GIT_CONFIG_FILE}.XXXXXX")"
    { printf '[include]\n\tpath = %s\n' "$HOST_GIT_CONFIG"; cat "$GIT_CONFIG_FILE"; } >"$tmp"
    chmod 600 "$tmp"
    mv "$tmp" "$GIT_CONFIG_FILE"
  fi
fi
