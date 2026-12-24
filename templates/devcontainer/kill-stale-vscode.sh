#!/usr/bin/env bash
# Lists and stops stale VS Code Server processes left in the Dev Container.
#
# By default it cleans up old servers, their known hosts, and orphaned VS Code processes.
# Old servers with busy terminals, ptyHost and its descendants, and agent CLIs are protected.
# Orphaned processes such as language servers are stopped.
# Trees with connections are left alone, as is everything when connections cannot be inspected.
# Just before a signal, the start time confirms that the process is still the same one, and
# connections are checked again before SIGTERM.
#
# Usage:
#   kill-stale-vscode.sh                      stop the stale processes that are safe to stop
#   kill-stale-vscode.sh --include-terminals  also stop terminals and CLIs
#   kill-stale-vscode.sh --dry-run            only show what would be stopped or protected
#   kill-stale-vscode.sh --list               show all vscode-server processes
# --include-terminals can be combined with --dry-run.
set -euo pipefail

agent_names=(claude codex agy copilot opencode)

mode="kill"
include_terminals=false
for arg in "$@"; do
  case "$arg" in
  --dry-run|--list)
    if [ "$mode" != "kill" ]; then
      echo "--dry-run and --list cannot be combined or repeated" >&2
      exit 2
    fi
    mode="${arg#--}"
    ;;
  --include-terminals) include_terminals=true ;;
  *)
    echo "usage: $0 [--dry-run|--list] [--include-terminals]" >&2
    exit 2
    ;;
  esac
done

# Store the start time (field 22 of /proc/<pid>/stat) of each given process directory in the named map.
# A process that cannot be read is left out, so callers must treat a missing entry as unknown.
read_start_times() {
  local -n start_times="$1"
  shift
  local line
  local -a fields
  start_times=()
  while IFS= read -r line; do
    # The command name may contain spaces and parentheses; the fields follow the last ")".
    read -r -a fields <<<"${line##*) }"
    if [[ "${line%% *}" =~ ^[0-9]+$ ]] && [ "${#fields[@]}" -gt 19 ]; then
      # shellcheck disable=SC2034 # start_times is a nameref; the caller reads the map.
      start_times["${line%% *}"]="${fields[19]}"
    fi
  done < <(cat "${@/%//stat}" 2>/dev/null)
}

list_processes() {
  ps -ww -u "$(id -u)" -o pid=,ppid=,etimes=,rss=,args= --no-headers
}

# Read start times before listing: a PID reused in between then fails the later comparison.
declare -A listed_starts=()
if [ "$mode" = "kill" ]; then read_start_times listed_starts /proc/[0-9]*; fi

# One line per process: pid ppid etimes rss args
snapshot="$(list_processes)"

is_vscode() {
  case "$1" in
  *vscode-server* | *vscode-remote-containers*) return 0 ;;
  *) return 1 ;;
  esac
}

print_row() {
  # $1=pid $2=ppid $3=etimes $4=rss(kB) $5=args
  local args
  args="$(printf '%s' "$5" | sed -E 's#/vscode/vscode-server/bin/linux-[a-z0-9]+/[0-9a-f]{40}[^/]*/#VS/#g; s#/home/node/\.vscode-server/#~VS/#g')"
  printf '%7s %7s %6dm %6dMB  %s\n' "$1" "$2" "$(($3 / 60))" "$(($4 / 1024))" "$args"
}

if [ "$mode" = "list" ]; then
  printf '%7s %7s %7s %8s  %s\n' PID PPID AGE RSS COMMAND
  while read -r pid ppid etimes rss args; do
    [ -z "${pid:-}" ] && continue
    is_vscode "$args" && print_row "$pid" "$ppid" "$etimes" "$rss" "$args"
  done <<<"$snapshot" | sort -k4 -n -r
  exit 0
fi

# Find the latest server-main.js (the one that started last).
latest_commit=""
latest_etimes=""
declare -A server_commit=()
while read -r pid ppid etimes rss args; do
  [ -z "${pid:-}" ] && continue
  case "$args" in
  *server-main.js*)
    commit="$(printf '%s' "$args" | sed -nE 's#.*/bin/(linux-[a-z0-9]+/)?([0-9a-f]{40}[^/]*)/.*#\2#p')"
    [ -z "$commit" ] && continue
    server_commit["$pid"]="$commit"
    if [ -z "$latest_etimes" ] || [ "$etimes" -lt "$latest_etimes" ]; then
      latest_etimes="$etimes"
      latest_commit="$commit"
    fi
    ;;
  esac
done <<<"$snapshot"

# Build the process tree before deciding which old servers are idle.
declare -A targets=()
# Collect the descendants of each root.
declare -A children=()
declare -A commands=()
while read -r pid ppid etimes rss args; do
  [ -z "${pid:-}" ] && continue
  children["$ppid"]+="$pid "
  commands["$pid"]="$args"
done <<<"$snapshot"

collect_descendants() {
  local root="$1"
  for child in ${children[$root]:-}; do
    [ -n "${targets[$child]:-}" ] && continue
    targets["$child"]="child-of-$root"
    collect_descendants "$child"
  done
}
# Match the executable (or node entrypoint), not arbitrary path arguments.
command_name() {
  local -a words
  read -r -a words <<<"$1"
  local name="${words[0]##*/}" word skip=false
  if [ "$name" = node ] || [ "$name" = nodejs ]; then
    name=""
    for word in "${words[@]:1}"; do
      if "$skip"; then skip=false; continue; fi
      case "$word" in
      -r|--require|--import|--loader) skip=true; continue ;;
      -e|--eval|-p|--print) break ;;
      --) continue ;;
      -*) continue ;;
      esac
      name="${word##*/}"
      name="${name%.js}"
      name="${name%.cjs}"
      name="${name%.mjs}"
      break
    done
  fi
  printf '%s' "$name"
}

is_agent() {
  local name agent
  name="$(command_name "$1")"
  for agent in "${agent_names[@]}"; do
    [ "$name" = "$agent" ] && return 0
  done
  return 1
}

# Closing a ptyHost can signal its shells, so protect the host too.
declare -A protected=()
declare -A busy_ptys=()
while read -r pid ppid etimes rss args; do
  [ -z "${pid:-}" ] && continue
  if [[ "$args" == *--type=ptyHost* ]] || is_agent "$args"; then
    targets=()
    targets["$pid"]="protected"
    collect_descendants "$pid"
    for target in "${!targets[@]}"; do protected["$target"]=1; done
  fi
  if [[ "$args" == *--type=ptyHost* ]]; then
    for shell in ${children[$pid]:-}; do
      for job in ${children[$shell]:-}; do
        if [ "$(command_name "${commands[$job]}")" != tmux ]; then
          busy_ptys["$pid"]=1
        fi
      done
    done
  fi
done <<<"$snapshot"

is_server_process() {
  is_vscode "$1" || return 1
  # Allow only VS Code's own entrypoints, never arbitrary descendants.
  local entry='(^|[[:space:]])[^[:space:]]*/out/server-main\.js([[:space:]]|$)'
  local fork='(^|[[:space:]])[^[:space:]]*/out/bootstrap-fork([[:space:]]|$)'
  local role='(^|[[:space:]])--type=(extensionHost|fileWatcher)([[:space:]]|$)'
  [[ "$1" =~ $entry ]] || { [[ "$1" =~ $fork ]] && [[ "$1" =~ $role ]]; }
}

# Keep old servers with established client connections, including connections owned by descendants.
# If socket inspection is unavailable, leave old servers alone.
declare -A approved=()
declare -A orphan_targets=()
declare -A trees=()
sockets=""
read_sockets() {
  local unix_sockets
  command -v ss >/dev/null 2>&1 || return 1
  sockets="$(ss -Hntp state established 2>/dev/null)" || return 1
  unix_sockets="$(ss -Hxnp state established 2>/dev/null)" || return 1
  sockets+="$unix_sockets"
}
can_check_sockets=false
if read_sockets; then can_check_sockets=true; fi
while read -r pid ppid etimes rss args; do
  [ -z "${pid:-}" ] && continue
  [ "$pid" = "$$" ] && continue
  targets=()
  if [ -n "${server_commit[$pid]:-}" ] && [ "${server_commit[$pid]}" != "$latest_commit" ]; then
    "$can_check_sockets" || continue
    # Allow a newly started server time to accept its first client.
    [ "$etimes" -ge 300 ] || continue
    targets["$pid"]="stale-server(${server_commit[$pid]:0:8})"
  elif [ "$ppid" = "1" ] && is_vscode "$args"; then
    "$can_check_sockets" || continue
    case "$args" in
    *server-main.js* | *bin/code-server*) continue ;;
    *) targets["$pid"]="orphan" ;;
    esac
  else
    continue
  fi
  collect_descendants "$pid"
  active=false
  for target in "${!targets[@]}"; do
    if [ "$target" = "$$" ] || [[ "$sockets" == *"pid=${target},"* ]]; then
      active=true
    fi
  done
  if ! "$active"; then
    trees["$pid"]="${!targets[*]}"
    if ! "$include_terminals" && [ -n "${server_commit[$pid]:-}" ]; then
      for target in "${!targets[@]}"; do
        if [ -n "${busy_ptys[$target]:-}" ]; then protected["$pid"]=1; fi
      done
    fi
    orphan=false
    [ "${targets[$pid]}" = orphan ] && orphan=true
    for target in "${!targets[@]}"; do
      approved["$target"]="${targets[$target]}"
      if "$orphan"; then orphan_targets["$target"]=1; fi
    done
  fi
done <<<"$snapshot"
targets=()
declare -A display_only=()
while read -r pid ppid etimes rss args; do
  [ -z "${pid:-}" ] && continue
  [ -n "${approved[$pid]:-}" ] || continue
  if "$include_terminals" || { [ -z "${protected[$pid]:-}" ] && { is_server_process "$args" || [ -n "${orphan_targets[$pid]:-}" ]; }; }; then
    targets["$pid"]="${approved[$pid]}"
  else
    display_only["$pid"]="protected"
  fi
done <<<"$snapshot"

if [ "${#display_only[@]}" -gt 0 ]; then
  echo "kill-stale-vscode: protected processes (display only; use --include-terminals to stop)"
  while read -r pid ppid etimes rss args; do
    [ -z "${pid:-}" ] && continue
    [ -n "${display_only[$pid]:-}" ] || continue
    print_row "$pid" "$ppid" "$etimes" "$rss" "[protected] $args"
  done <<<"$snapshot"
fi

if [ "${#targets[@]}" -eq 0 ]; then
  echo "kill-stale-vscode: no stale processes (latest server: ${latest_commit:0:8})"
  exit 0
fi

total_kb=0
while read -r pid ppid etimes rss args; do
  [ -z "${pid:-}" ] && continue
  [ -z "${targets[$pid]:-}" ] && continue
  total_kb=$((total_kb + rss))
done <<<"$snapshot"
printf '%7s %7s %7s %8s  %s\n' PID PPID AGE RSS COMMAND
while read -r pid ppid etimes rss args; do
  [ -z "${pid:-}" ] && continue
  [ -z "${targets[$pid]:-}" ] && continue
  print_row "$pid" "$ppid" "$etimes" "$rss" "[${targets[$pid]}] $args"
done <<<"$snapshot" | sort -k4 -n -r
echo "kill-stale-vscode: ${#targets[@]} process(es), $((total_kb / 1024))MB (latest server: ${latest_commit:0:8})"

[ "$mode" = "dry-run" ] && exit 0

# Drop every tree that gained a connection after listing, including through new descendants.
# If the processes or sockets cannot be inspected again, stop nothing.
listed_targets=("${!targets[@]}")
selected=" ${listed_targets[*]} "
if fresh_snapshot="$(list_processes)" && read_sockets; then
  children=()
  while read -r pid ppid etimes rss args; do
    [ -z "${pid:-}" ] && continue
    children["$ppid"]+="$pid "
  done <<<"$fresh_snapshot"
  for root in "${!trees[@]}"; do
    targets=()
    for pid in ${trees[$root]}; do targets["$pid"]=1; done
    for pid in ${trees[$root]}; do collect_descendants "$pid"; done
    for pid in "${!targets[@]}"; do
      [[ "$sockets" == *"pid=${pid},"* ]] || continue
      for member in ${trees[$root]}; do selected="${selected// $member / }"; done
      break
    done
  done
else
  selected=" "
fi

# Set same_processes to the given PIDs that are still the processes that were listed.
same_processes=()
keep_same_processes() {
  local pid
  local -A current_starts=()
  same_processes=()
  [ "$#" -gt 0 ] || return 0
  read_start_times current_starts "${@/#//proc/}"
  for pid in "$@"; do
    if [ -n "${listed_starts[$pid]:-}" ] && [ "${current_starts[$pid]:-}" = "${listed_starts[$pid]}" ]; then
      same_processes+=("$pid")
    fi
  done
}

read -r -a confirmed <<<"$selected"
keep_same_processes "${confirmed[@]}"
confirmed=("${same_processes[@]}")
skipped=$((${#listed_targets[@]} - ${#confirmed[@]}))
if [ "$skipped" -gt 0 ]; then
  echo "kill-stale-vscode: skipped $skipped process(es) that exited, were replaced, became connected, or could not be rechecked"
fi
if [ "${#confirmed[@]}" -gt 0 ]; then
  kill -TERM "${confirmed[@]}" 2>/dev/null || true
  sleep 3
  keep_same_processes "${confirmed[@]}"
  if [ "${#same_processes[@]}" -gt 0 ]; then
    kill -KILL "${same_processes[@]}" 2>/dev/null || true
    echo "kill-stale-vscode: sent SIGKILL to ${#same_processes[@]} process(es) that ignored SIGTERM"
  fi
fi
echo "kill-stale-vscode: done"
