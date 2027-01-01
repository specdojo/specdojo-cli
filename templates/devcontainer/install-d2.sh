#!/usr/bin/env bash
# Install the D2 CLI that the documentation site (@specdojo/docs-site) needs into ~/.local/bin.
# post-create.sh runs it. You can also run it by hand: bash .devcontainer/install-d2.sh
set -euo pipefail

# The version must match D2_VERSION of @specdojo/docs-site. Update the digests together with it:
# https://github.com/d2lang/d2/releases/expanded_assets/v0.9.0
D2_VERSION="0.9.0"
D2_SHA256_AMD64="5669ddc46b99e942cc96078f4a4e36d5e62103348f4c05179ede27802fdd87a9"
D2_SHA256_ARM64="ac2c028697199479acb321db1e3d68caee9f2ba492ed73caa3cd13f3829bf913"
DESTINATION="${HOME}/.local/bin"
TEMPORARY=""

finish() {
  local status=$?
  if [ -n "$TEMPORARY" ]; then rm -rf "$TEMPORARY"; fi
  if [ "$status" -ne 0 ]; then
    cat >&2 <<EOF
Warning: D2 CLI v${D2_VERSION} was not installed. specdojo-docs-site build fails without it, and dev shows placeholders instead of D2 diagrams.
Retry with: bash .devcontainer/install-d2.sh
Or get d2 v${D2_VERSION} from https://github.com/d2lang/d2/releases/tag/v${D2_VERSION} and put it in ${DESTINATION}.
EOF
  fi
}
trap finish EXIT

d2_version() {
  local version
  version="$("$1" version 2>/dev/null || true)"
  printf '%s' "${version#v}"
}

if [ "$(d2_version d2)" = "$D2_VERSION" ]; then
  echo "D2 CLI v${D2_VERSION} is already installed."
  exit 0
fi

case "$(uname -s)/$(uname -m)" in
  Linux/x86_64)
    ARCHITECTURE="amd64"
    DIGEST="$D2_SHA256_AMD64"
    ;;
  Linux/aarch64 | Linux/arm64)
    ARCHITECTURE="arm64"
    DIGEST="$D2_SHA256_ARM64"
    ;;
  *)
    echo "Unsupported platform for the D2 CLI: $(uname -s)/$(uname -m)" >&2
    exit 1
    ;;
esac

TEMPORARY="$(mktemp -d)"
curl -fsSL --retry 3 --connect-timeout 20 --max-time 300 \
  "https://github.com/d2lang/d2/releases/download/v${D2_VERSION}/d2-v${D2_VERSION}-linux-${ARCHITECTURE}.tar.gz" \
  -o "${TEMPORARY}/d2.tar.gz"
echo "${DIGEST}  ${TEMPORARY}/d2.tar.gz" | sha256sum -c - >/dev/null
tar -xzf "${TEMPORARY}/d2.tar.gz" -C "$TEMPORARY"

BINARY="${TEMPORARY}/d2-v${D2_VERSION}/bin/d2"
ACTUAL="$(d2_version "$BINARY")"
if [ "$ACTUAL" != "$D2_VERSION" ]; then
  echo "Unexpected version of the downloaded D2 CLI: ${ACTUAL:-unknown}" >&2
  exit 1
fi
mkdir -p "$DESTINATION"
install -m 0755 "$BINARY" "${DESTINATION}/d2"
echo "Installed D2 CLI v${D2_VERSION}: ${DESTINATION}/d2"
