const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const source = path.join(root, 'extension');
const dist = path.join(root, 'dist/gmail-id-for-ai');
const sizes = [16, 32, 48, 128];
const icons = Object.fromEntries(sizes.map((size) => [String(size), `icons/icon${size}.png`]));

function pngSize(file) {
  const png = fs.readFileSync(file);
  assert.ok(png.length >= 33, `${file}: PNGが短すぎます。`);
  assert.deepEqual(png.subarray(0, 8), Buffer.from('89504e470d0a1a0a', 'hex'), `${file}: PNGではありません。`);
  assert.equal(png.readUInt32BE(8), 13, `${file}: IHDRの長さが違います。`);
  assert.equal(png.toString('ascii', 12, 16), 'IHDR', `${file}: IHDRがありません。`);
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

test('manifestのアイコン参照先が存在する', () => {
  for (const directory of [source, dist]) {
    const manifest = JSON.parse(fs.readFileSync(path.join(directory, 'manifest.json'), 'utf8'));
    assert.deepEqual(manifest.icons, icons, `${directory}: iconsの設定が違います。`);
    assert.deepEqual(manifest.action.default_icon, icons, `${directory}: default_iconの設定が違います。`);
    for (const file of Object.values(icons)) {
      assert.ok(fs.statSync(path.join(directory, file)).isFile(), `${file}: ファイルがありません。`);
    }
  }
});

test('ソースと配布物のPNGが指定した4サイズである', () => {
  for (const directory of [source, dist]) {
    const files = fs.readdirSync(path.join(directory, 'icons')).filter((file) => file.endsWith('.png')).sort();
    assert.deepEqual(files, sizes.map((size) => `icon${size}.png`).sort(), `${directory}: PNGの一覧が違います。`);
    for (const size of sizes) {
      assert.deepEqual(pngSize(path.join(directory, icons[size])), { width: size, height: size });
    }
  }
});

test('配布物のアイコンがソースとバイト単位で一致する', () => {
  for (const file of Object.values(icons)) {
    assert.deepEqual(fs.readFileSync(path.join(dist, file)), fs.readFileSync(path.join(source, file)),
      `${file}: ソースと配布物が違います。`);
  }
});
