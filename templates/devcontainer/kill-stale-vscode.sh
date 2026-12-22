#!/usr/bin/env bash
# devcontainer 内に残った VS Code Server の残骸プロセスを一覧・停止する。
#
# 既定では旧 server・既知のホストと、親を失った VS Code 系プロセスを整理する。
# 実行中のターミナルを持つ旧 server、ptyHost とその子孫、agent CLI は保護する。
# 親を失った言語サーバーなどは停止する。
# 接続中のツリーと、接続状態を調べられない場合は停止を見送る。
#
# 使い方:
#   kill-stale-vscode.sh                      安全な範囲の残骸を停止する
#   kill-stale-vscode.sh --include-terminals  ターミナル・CLI も含めて停止する
#   kill-stale-vscode.sh --dry-run            停止対象・保護対象を表示するだけ
#   kill-stale-vscode.sh --list               vscode-server 系の全体を表示する
# --include-terminals は --dry-run と併用できる。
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

# pid ppid etimes rss args を 1 行ずつ読み込む
snapshot="$(ps -ww -u "$(id -u)" -o pid=,ppid=,etimes=,rss=,args= --no-headers)"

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

# 1. 最新の server-main.js を特定する（起動が最も新しいものを正とする）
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
# 3. 根の子孫を集める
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
sockets=""
can_check_sockets=false
if command -v ss >/dev/null 2>&1 && sockets="$(ss -Hntp state established 2>/dev/null)" && unix_sockets="$(ss -Hxnp state established 2>/dev/null)"; then
  sockets+="$unix_sockets"
  can_check_sockets=true
fi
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

kill -TERM "${!targets[@]}" 2>/dev/null || true
sleep 3
remaining=()
for pid in "${!targets[@]}"; do
  kill -0 "$pid" 2>/dev/null && remaining+=("$pid")
done
if [ "${#remaining[@]}" -gt 0 ]; then
  kill -KILL "${remaining[@]}" 2>/dev/null || true
  echo "kill-stale-vscode: sent SIGKILL to ${#remaining[@]} process(es) that ignored SIGTERM"
fi
echo "kill-stale-vscode: done"
