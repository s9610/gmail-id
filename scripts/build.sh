#!/bin/sh
# Chromeの「パッケージ化されていない拡張機能を読み込む」でそのまま選べるフォルダを dist/ に作る。
# 出力先はいつも同じ名前にする（Chromeが読み込み先を覚えているため、更新後は再読み込みボタンだけで済む）。
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
SRC="$ROOT/extension"
OUT="$ROOT/dist/gmail-id-for-ai"

if [ ! -f "$SRC/manifest.json" ]; then
  echo "extension/manifest.json が見つかりません: $SRC" >&2
  exit 1
fi

# extension/ と同じ中身にそろえる（出力先にだけある古いファイルは消す）。macOSの .DS_Store は含めない。
rm -rf "$OUT"
mkdir -p "$OUT"
cp -R "$SRC/." "$OUT/"
find "$OUT" -name '.DS_Store' -type f -delete
# SVGは編集用。Chromeが使うPNGだけを配布する。
find "$OUT/icons" -name '*.svg' -type f -delete

VERSION=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' "$SRC/manifest.json")
echo "作成しました: dist/gmail-id-for-ai（バージョン $VERSION）"
echo "chrome://extensions で、このフォルダを読み込むか、読み込み済みなら再読み込みしてください。"
