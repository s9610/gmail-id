#!/bin/sh
# 専用画面で拡張機能を動かす。証拠は残し、一時データだけを消す。
set -eu
VERIFY_ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$VERIFY_ROOT"
export TZ=Asia/Tokyo
export PLAYWRIGHT_BROWSERS_PATH="$VERIFY_ROOT/.cache/ms-playwright"
export npm_config_cache="$VERIFY_ROOT/.cache/npm"
mkdir -p "$VERIFY_ROOT/test-output/e2e"
VERIFY_OUT=$(mktemp -d "$VERIFY_ROOT/test-output/e2e/$(date +%Y%m%d-%H%M%S)-XXXXXX")
VERIFY_TEMP=$(mktemp -d "$VERIFY_ROOT/test-output/tmp-XXXXXX")
# Chromiumのソケット名が長さ制限を超えないよう、一時パスを短くする。
export TMPDIR="$VERIFY_TEMP"
export XDG_CONFIG_HOME="$VERIFY_OUT/runtime/config"
export XDG_CACHE_HOME="$VERIFY_OUT/runtime/cache"
mkdir -p "$TMPDIR" "$XDG_CONFIG_HOME" "$XDG_CACHE_HOME"
VERIFY_PID=
cleanup() {
  VERIFY_STATUS=$?
  trap - EXIT INT TERM
  if [ -n "$VERIFY_PID" ]; then
    # setsid で作った、この実行のプロセス群だけを終了する。
    kill -TERM "-$VERIFY_PID" 2>/dev/null || true
    wait "$VERIFY_PID" 2>/dev/null || true
  fi
  rm -rf "$VERIFY_OUT/runtime"
  rm -rf "$VERIFY_TEMP"
  printf '証拠を保存しました。\n%s\n' "$VERIFY_OUT"
  exit "$VERIFY_STATUS"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

for VERIFY_COMMAND in node npm xvfb-run Xvfb xauth setsid python3; do
  if ! command -v "$VERIFY_COMMAND" >/dev/null 2>&1; then
    printf '%s が必要です。自動では導入しません。\n' "$VERIFY_COMMAND" >&2
    exit 1
  fi
done
node -e 'if (Number(process.versions.node.split(".")[0]) < 20) { console.error("Node.js 20以降が必要です。"); process.exit(1); }'
if ! python3 -c 'from PIL import ImageGrab' >"$VERIFY_OUT/setup.log" 2>&1; then
  printf '専用画面の撮影にPythonのPillowが必要です。\n' >&2
  exit 1
fi
sh scripts/build.sh

if ! cmp -s tests/e2e/package-lock.json tests/e2e/node_modules/.verify-package-lock ||
   ! (cd tests/e2e && node -e 'require("playwright")') >>"$VERIFY_OUT/setup.log" 2>&1; then
  printf '検証用パッケージを導入します。\n'
  if ! npm ci --prefix tests/e2e --ignore-scripts --no-audit --no-fund >>"$VERIFY_OUT/setup.log" 2>&1; then
    printf 'パッケージの導入に失敗しました。setup.logを確認してください。\n' >&2
    exit 1
  fi
  cp tests/e2e/package-lock.json tests/e2e/node_modules/.verify-package-lock
fi
if ! (cd tests/e2e && node -e 'process.exit(require("node:fs").existsSync(require("playwright").chromium.executablePath()) ? 0 : 1)'); then
  printf '検証用Chromiumをリポジトリ内に導入します。\n'
  if ! node tests/e2e/node_modules/playwright/cli.js install chromium --no-shell >>"$VERIFY_OUT/setup.log" 2>&1; then
    printf 'Chromiumの導入に失敗しました。setup.logを確認してください。\n' >&2
    exit 1
  fi
fi

printf '専用画面で検証を始めます。\n'
setsid xvfb-run -a -e "$VERIFY_OUT/xvfb.log" -s '-screen 0 1360x1100x24 -nolisten tcp' \
  env GMAIL_VERIFY_PRIVATE_DISPLAY=1 node tests/e2e/verify.cjs "$VERIFY_OUT" &
VERIFY_PID=$!
wait "$VERIFY_PID"
