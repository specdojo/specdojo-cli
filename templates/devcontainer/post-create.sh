#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "${SCRIPT_DIR}/prepare-agent-dirs.sh"

# Some installers place binaries under ~/.local/bin.
mkdir -p "${HOME}/.local/bin"
export PATH="${HOME}/.local/bin:${PATH}"

# The repository is the parent of .devcontainer/. Do not depend on the current directory.
WORKSPACE_DIR="$(dirname "$SCRIPT_DIR")"
WORKSPACE_PARENT="$(dirname "$WORKSPACE_DIR")"
SAFE_DIRECTORY_SCOPE="${WORKSPACE_PARENT}/*"

# Trust repositories and worktrees under the mounted workspace parent. Keep entries unique to avoid
# unbounded growth across rebuilds.
SAFE_DIRS="$(git config --global --get-all safe.directory 2>/dev/null || true)"
if [ -n "$SAFE_DIRS" ]; then
  git config --global --unset-all safe.directory || true
  while IFS= read -r dir; do
    [ -n "$dir" ] || continue
    git config --global --add safe.directory "$dir"
  done < <(printf '%s\n%s\n%s\n' "$SAFE_DIRS" "$WORKSPACE_DIR" "$SAFE_DIRECTORY_SCOPE" | awk '!seen[$0]++')
else
  git config --global --add safe.directory "$WORKSPACE_DIR"
  git config --global --add safe.directory "$SAFE_DIRECTORY_SCOPE"
fi

git config --global core.quotepath false
git config --global core.autocrlf input

# The documentation site converts the D2 diagrams of the bundled kata with the D2 CLI. The script
# shows how to install it by hand when it fails, and the creation of the container continues.
bash "${SCRIPT_DIR}/install-d2.sh" || true

# Workspace volumes and dependencies.
# devcontainer.json puts the exec worktrees (worktree_base, including the sync branch worktrees
# under .sync/) and node_modules on named volumes, because the shared folder is slow. Docker
# creates their mount points as root, so hand only the mount points (not their contents) to the
# container user. WORKTREE_DIR is the target of the worktree volume in devcontainer.json; edit both
# together when worktree_base is changed. It is empty when worktree_base is not on a volume.
WORKTREE_DIR="__SPECDOJO_WORKTREE_DIR__"
for dir in ${WORKTREE_DIR:+"$WORKTREE_DIR"} "${WORKSPACE_DIR}/node_modules"; do
  sudo mkdir -p "$dir"
  sudo chown "$(id -u):$(id -g)" "$dir"
done

# The worktrees on the volume are invisible from the host, which shares .git. Keep a git gc run on
# the host from pruning their registrations.
if git -C "$WORKSPACE_DIR" rev-parse --git-dir >/dev/null 2>&1; then
  git -C "$WORKSPACE_DIR" config --local gc.worktreePruneExpire never
fi

# Install the dependencies into an empty node_modules volume (the first creation, or after the
# volume was removed). A rebuild keeps the volume, so run npm ci by hand to update dependencies.
if [ -f "${WORKSPACE_DIR}/package-lock.json" ]; then
  if [ ! -f "${WORKSPACE_DIR}/node_modules/.package-lock.json" ]; then
    (cd "$WORKSPACE_DIR" && npm ci --no-audit --no-fund)
  fi
elif [ -f "${WORKSPACE_DIR}/package.json" ]; then
  (cd "$WORKSPACE_DIR" && npm install --no-audit --no-fund)
fi
