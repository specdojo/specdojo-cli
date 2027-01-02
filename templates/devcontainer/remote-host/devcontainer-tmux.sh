#!/usr/bin/env bash
#
# devcontainer-tmux.sh
#
# The SpecDojo script that attaches from the host to the tmux session in the Dev Container.
# It is written to .specdojo/host/devcontainer-tmux.sh of the workspace and called by the wrapper
# on the host.
#
# Supported systems:
#   - macOS
#   - Linux
#   - Windows WSL2
#
# It must run with bash 3.2 and the standard tools of macOS.
#
# Host port of the docs site: when this script creates the container and devcontainer.json leaves the
# port open, it passes SPECDOJO_DOCS_PORT, or the first free port from 5173 when that is not set.
#
set -euo pipefail

if [ $# -lt 1 ] || [ -z "${1:-}" ]; then
  echo "Usage: $0 <workspace-path>" >&2
  exit 1
fi

workspace_dir_input="$1"
if [ ! -d "$workspace_dir_input" ]; then
  echo "Workspace directory not found: $workspace_dir_input" >&2
  exit 1
fi

workspace_dir="$(cd "$workspace_dir_input" && pwd -P)"

devcontainer_json="$workspace_dir/.devcontainer/devcontainer.json"
if [ ! -f "$devcontainer_json" ]; then
  if [ -f "$workspace_dir/.devcontainer.json" ]; then
    devcontainer_json="$workspace_dir/.devcontainer.json"
  else
    echo "devcontainer.json was not found in $workspace_dir" >&2
    exit 1
  fi
fi

remote_user="$(sed -E -e 's,//.*$,,' -e 's,/\*.*\*/,,' "$devcontainer_json" | grep -E '"remoteUser"[[:space:]]*:' | head -n 1 | sed -E 's/.*"remoteUser"[[:space:]]*:[[:space:]]*"([^"]+)".*/\1/' || true)"

if [ -z "$remote_user" ]; then
  echo "remoteUser is not defined in $devcontainer_json" >&2
  exit 1
fi

# Find docker before its first use. Do not depend only on the PATH of the SSH session.
docker_dir=""
docker_search_path="$PATH"
docker_login_shell="${SHELL:-/bin/bash}"
docker_candidates=(
  /usr/local/bin
  /opt/homebrew/bin
  "${HOME:-}/.docker/bin"
  /Applications/Docker.app/Contents/Resources/bin
  /snap/bin
  /usr/bin
)

select_docker() {
  local candidate="$1" candidate_dir
  # Reject the alias and function descriptions that command -v can return.
  case "$candidate" in
    */docker) ;;
    *) return 1 ;;
  esac
  [ -f "$candidate" ] && [ -x "$candidate" ] || return 1
  candidate_dir="${candidate%/*}"
  candidate_dir="$(cd "${candidate_dir:-/}" && pwd -P)" || return 1
  docker_dir="$candidate_dir"
}

docker_hint() {
  local failure="$1" host_os kernel
  host_os="$(uname -s 2>/dev/null || true)"
  kernel="$(uname -r 2>/dev/null || true)"
  case "$host_os" in
    Darwin)
      if [ "$failure" = missing ]; then
        echo "macOS: Install Docker Desktop." >&2
      else
        echo "macOS: Start Docker Desktop and check the Docker context." >&2
      fi
      ;;
    Linux)
      if printf '%s\n' "$kernel" | grep -qi microsoft || grep -qi microsoft /proc/version 2>/dev/null; then
        echo "WSL2: Start Docker Desktop and enable WSL integration for this distribution." >&2
      elif [ "$failure" = missing ]; then
        echo "Linux: Install Docker Engine." >&2
      else
        echo "Linux: Start the docker service and check membership in the docker group (then log in again)." >&2
      fi
      ;;
    *) echo "Install and start Docker, and check the Docker context and access permissions." >&2 ;;
  esac
}

if [ -n "${SPECDOJO_DOCKER_BIN:-}" ]; then
  # This is a directory. Report a wrong value below instead of hiding it with another Docker.
  select_docker "$SPECDOJO_DOCKER_BIN/docker" || true
else
  if ! select_docker "$(command -v docker || true)"; then
    # Ignore login messages and take only the executable on the marked line.
    # shellcheck disable=SC2016
    login_output="$("$docker_login_shell" -lc 'printf "\n__SPECDOJO_DOCKER__"; command -v docker' 2>/dev/null)" || login_output=""
    while IFS= read -r line; do
      case "$line" in
        __SPECDOJO_DOCKER__*)
          if select_docker "${line#__SPECDOJO_DOCKER__}"; then
            break
          fi
          ;;
      esac
    done <<< "$login_output"
    if [ -z "$docker_dir" ]; then
      for candidate_dir in "${docker_candidates[@]}"; do
        if select_docker "$candidate_dir/docker"; then
          break
        fi
      done
    fi
  fi
fi

if [ -z "$docker_dir" ]; then
  echo "Docker executable not found." >&2
  if [ -n "${SPECDOJO_DOCKER_BIN:-}" ]; then
    echo "Searched SPECDOJO_DOCKER_BIN: $SPECDOJO_DOCKER_BIN/docker (must be an executable file)." >&2
  else
    echo "Searched PATH: $docker_search_path" >&2
    echo "Queried login shell: $docker_login_shell -lc 'command -v docker'" >&2
    printf 'Searched directory: %s\n' "${docker_candidates[@]}" >&2
  fi
  docker_hint missing
  exit 1
fi

export PATH="$docker_dir:$PATH"
if ! docker info >/dev/null 2>&1; then
  echo "Docker is not usable: $docker_dir/docker (docker info failed)." >&2
  docker_hint unavailable
  exit 1
fi

docs_container_port=5173
last_docs_port=5199
given_docs_port="${SPECDOJO_DOCS_PORT:-}"
newline=$'\n'

# True when appPort takes the host port of the docs site from SPECDOJO_DOCS_PORT. A fixed port, or a
# container that does not publish the docs site, needs no choice.
docs_port_is_open() {
  sed -E -e 's,(^|[^:])//.*$,\1,' -e 's,^[[:space:]]*/\*.*\*/,,' "$devcontainer_json" |
    grep -E '"[^"]*\$\{localEnv:SPECDOJO_DOCS_PORT(:[0-9]*)?\}:5173(/tcp)?"' >/dev/null
}

# Print the TCP ports that are listened on, one per line. Fail when no tool can list them.
listening_ports() {
  local listing="" kind local_address rest port
  # ss is the usual tool on Linux, and netstat comes with macOS. Unlike lsof, both also show the
  # ports of other users without the rights of root.
  listing="$(ss -ltn 2>/dev/null)" || listing=""
  if [ -z "$listing" ]; then
    listing="$(netstat -an 2>/dev/null)" || listing=""
  fi
  if [ -z "$listing" ] && [ -x /usr/sbin/netstat ]; then
    listing="$(/usr/sbin/netstat -an 2>/dev/null)" || listing=""
  fi
  [ -n "$listing" ] || return 1
  # ss:      LISTEN 0 128 127.0.0.1:5173 0.0.0.0:*
  # netstat: tcp4   0 0   127.0.0.1.5173 *.*       LISTEN
  while read -r kind _ _ local_address rest; do
    case "$kind $rest" in
      "LISTEN "* | tcp*LISTEN*)
        port="${local_address##*[.:]}"
        case "$port" in
          "" | *[!0-9]*) ;;
          *) printf '%s\n' "$port" ;;
        esac
        ;;
    esac
  done <<< "$listing"
}

# Print the host ports that containers are assigned to, one per line. Stopped containers count too,
# because they take the port again when they start.
container_ports() {
  local ids
  ids="$(docker ps -a -q)" || return 1
  [ -n "$ids" ] || return 0
  # shellcheck disable=SC2086
  docker inspect --format '{{range .HostConfig.PortBindings}}{{range .}}{{println .HostPort}}{{end}}{{end}}' $ids
}

# Set SPECDOJO_DOCS_PORT for devcontainer up.
choose_docs_port() {
  local used reserved port busy=""
  if [ -n "$given_docs_port" ]; then
    case "$given_docs_port" in
      *[!0-9]* | 0* | ??????*) port=0 ;;
      *) port="$given_docs_port" ;;
    esac
    if [ "$port" -lt 1 ] || [ "$port" -gt 65535 ]; then
      echo "Invalid SPECDOJO_DOCS_PORT: $given_docs_port. Use a port from 1 to 65535." >&2
      exit 1
    fi
    export SPECDOJO_DOCS_PORT="$port"
    echo "Host port of the docs site: $port (from SPECDOJO_DOCS_PORT)" >&2
    return 0
  fi
  if ! used="$(listening_ports)"; then
    export SPECDOJO_DOCS_PORT="$docs_container_port"
    echo "Warning: could not check which host ports are in use (neither ss nor netstat works)." >&2
    echo "Host port of the docs site: $docs_container_port (the default). If it is taken, set SPECDOJO_DOCS_PORT to a free port." >&2
    return 0
  fi
  if ! reserved="$(container_ports 2>/dev/null)"; then
    echo "Warning: could not check the ports of all containers." >&2
  fi
  used=" ${used//$newline/ } ${reserved//$newline/ } "
  port="$docs_container_port"
  while [ "$port" -le "$last_docs_port" ]; do
    case "$used" in
      *" $port "*) busy="$busy${busy:+, }$port" ;;
      *)
        export SPECDOJO_DOCS_PORT="$port"
        echo "Host port of the docs site: $port${busy:+ (in use: $busy)}" >&2
        return 0
        ;;
    esac
    port=$((port + 1))
  done
  echo "No host port from $docs_container_port to $last_docs_port is free for the docs site. Set SPECDOJO_DOCS_PORT to a free port and run this again." >&2
  exit 1
}

shell_quote() {
  printf '%s\n' "$1" | sed -e "s/'/'\\\\''/g" -e "s/^/'/" -e "s/\$/'/"
}

# Show how to recreate a container whose port is taken. Nothing is removed here, because files that
# exist only inside the container would be lost.
recreate_hint() {
  echo "Stop what uses the port and run this again, or recreate the container on this host:" >&2
  if ! docs_port_is_open; then
    echo "  (first change the host port in appPort of $devcontainer_json)" >&2
  elif [ -n "$given_docs_port" ]; then
    echo "  (first set SPECDOJO_DOCS_PORT to a free port, or unset it; it is $given_docs_port)" >&2
  fi
  echo "  $(shell_quote "$docker_dir/docker") rm $1" >&2
  echo "  bash $(shell_quote "$0") $(shell_quote "$workspace_dir")" >&2
  echo "Files only inside the container are lost. The workspace and the named volumes are kept." >&2
}

# Show the address that Docker really publishes, which can differ from the configured one.
show_docs_url() {
  local bindings address host port
  bindings="$(docker port "$1" "$docs_container_port/tcp" 2>/dev/null)" || return 0
  address="${bindings%%"$newline"*}"
  port="${address##*:}"
  host="${address%:*}"
  case "$port" in
    "" | *[!0-9]*) return 0 ;;
  esac
  case "$host" in
    127.* | 0.0.0.0 | "[::]" | "[::1]" | "::") host=localhost ;;
  esac
  echo "Docs site (when it is running in the container): http://$host:$port" >&2
  if [ -n "${SSH_CONNECTION:-}" ]; then
    [ "$host" != localhost ] || host=127.0.0.1
    echo "To open http://localhost:$port on the SSH client, add this line to the Host entry in its ~/.ssh/config and connect again:" >&2
    echo "  LocalForward $port $host:$port" >&2
  fi
}

# 1. Find a running container
container_id="$(docker ps -q --filter "label=devcontainer.local_folder=$workspace_dir" | head -n 1)"

# 2. Start a stopped container with docker start
if [ -z "$container_id" ]; then
  stopped_id="$(docker ps -a -q --filter "label=devcontainer.local_folder=$workspace_dir" | head -n 1)"
  if [ -n "$stopped_id" ]; then
    if ! start_error="$(docker start "$stopped_id" 2>&1 >/dev/null)"; then
      echo "Could not start the stopped container $stopped_id for $workspace_dir:" >&2
      printf '%s\n' "$start_error" >&2
      if printf '%s\n' "$start_error" | grep -Ei 'port is already allocated|ports are not available|address already in use|failed to bind host port' >/dev/null; then
        echo "Another process or container uses a host port of this container." >&2
        recreate_hint "$stopped_id"
      fi
      exit 1
    fi
    container_id="$stopped_id"
  fi
fi

# 3. Run devcontainer up only when there is no container
if [ -z "$container_id" ]; then
  echo "Starting devcontainer for $workspace_dir..." >&2
  if docs_port_is_open; then
    choose_docs_port
  fi
  up_status=0
  if [ -n "${SPECDOJO_NODE_BIN:-}" ]; then
    PATH="$docker_dir:$SPECDOJO_NODE_BIN:$PATH" devcontainer up --workspace-folder "$workspace_dir" >&2 || up_status=$?
  else
    # shellcheck disable=SC2016
    "${SHELL:-/bin/bash}" -lic 'export PATH="$1:$PATH"; exec devcontainer up --workspace-folder "$2"' devcontainer-launcher "$docker_dir" "$workspace_dir" >&2 || up_status=$?
  fi
  if [ "$up_status" -ne 0 ]; then
    echo "devcontainer up failed for $workspace_dir. See the messages above." >&2
    # Docker leaves the container behind when it cannot publish the port.
    left_id="$(docker ps -a -q --filter "label=devcontainer.local_folder=$workspace_dir" --filter status=created --filter status=exited | head -n 1)"
    if [ -n "$left_id" ]; then
      echo "If they say that a host port is in use, the container $left_id was created but cannot start." >&2
      recreate_hint "$left_id"
    fi
    exit "$up_status"
  fi
  container_id="$(docker ps -q --filter "label=devcontainer.local_folder=$workspace_dir" | head -n 1)"
fi

if [ -z "$container_id" ]; then
  echo "Failed to start or find devcontainer for $workspace_dir" >&2
  exit 1
fi

# 4. Find the working directory in the container from the mounts
mounts_info="$(docker inspect --format '{{range .Mounts}}{{printf "%s\t%s\t%s\n" .Type .Source .Destination}}{{end}}' "$container_id")"
best_match_src=""
best_match_dst=""

while IFS=$'\t' read -r m_type m_src m_dst; do
  [ "$m_type" != "bind" ] && continue
  [ -z "$m_src" ] && continue

  norm_src="$m_src"
  if [ -d "$m_src" ]; then
    norm_src="$(cd "$m_src" && pwd -P)"
  fi

  if [ "$workspace_dir" = "$norm_src" ]; then
    best_match_src="$norm_src"
    best_match_dst="$m_dst"
    break
  elif [ "${workspace_dir#"$norm_src"/}" != "$workspace_dir" ]; then
    if [ ${#norm_src} -gt ${#best_match_src} ]; then
      best_match_src="$norm_src"
      best_match_dst="$m_dst"
    fi
  fi
done <<< "$mounts_info"

if [ -z "$best_match_src" ]; then
  echo "Could not determine container workspace directory from mounts for: $workspace_dir" >&2
  exit 1
fi

if [ "$workspace_dir" = "$best_match_src" ]; then
  container_workspace_dir="$best_match_dst"
else
  rel_path="${workspace_dir#"$best_match_src"/}"
  container_workspace_dir="${best_match_dst%/}/$rel_path"
fi

if ! docker exec "$container_id" test -d "$container_workspace_dir"; then
  echo "Workspace directory '$container_workspace_dir' does not exist in container '$container_id'." >&2
  exit 1
fi

# 5. Show the address of the docs site, and attach to the tmux session
show_docs_url "$container_id"
session_name="${SPECDOJO_TMUX_SESSION:-specdojo}"
exec docker exec -it --detach-keys="ctrl-]" -u "$remote_user" -w "$container_workspace_dir" "$container_id" tmux new-session -A -s "$session_name"
