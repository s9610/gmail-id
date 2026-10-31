#!/bin/sh
# 導入済みのChromiumでアイコンを作る。通信は行わない。
set -eu
ICON_ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ICON_ROOT"
export PLAYWRIGHT_BROWSERS_PATH="$ICON_ROOT/.cache/ms-playwright"
mkdir -p "$ICON_ROOT/.cache"
ICON_TEMP=$(mktemp -d "$ICON_ROOT/.cache/icons-XXXXXX")
export TMPDIR="$ICON_TEMP"
export XDG_CONFIG_HOME="$ICON_TEMP/config"
export XDG_CACHE_HOME="$ICON_TEMP/cache"
mkdir -p "$XDG_CONFIG_HOME" "$XDG_CACHE_HOME"
trap 'rm -rf "$ICON_TEMP"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
node scripts/build-icons.cjs "$@"
