#!/usr/bin/env bash
# Start cron on attach if it is installed and not already running.
set -euo pipefail

if ! command -v cron >/dev/null 2>&1; then
  echo "ensure-cron: cron is not installed"
  exit 0
fi
if sudo service cron status >/dev/null 2>&1; then
  echo "ensure-cron: cron is running"
else
  echo "ensure-cron: cron was not running; starting"
  sudo service cron start
fi
