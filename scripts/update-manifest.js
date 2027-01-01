// 產生線上更新清單 update/web.json（每次改 renderer 畫面檔、升版本號後執行，跟著推上 GitHub）
// 底層（main.js、lib、preload）有改時，要先把 package.json 的 deskNative 加一
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const R = path.join(__dirname, '..'), D = path.join(R, 'renderer');
const files = {};
(function walk(d, base) {
  for (const n of fs.readdirSync(d).sort()) {
    const f = path.join(d, n);
    if (fs.statSync(f).isDirectory()) walk(f, base + n + '/'); else files[base + n] = crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  }
})(D, '');
const pkg = JSON.parse(fs.readFileSync(path.join(R, 'package.json'), 'utf8'));
fs.mkdirSync(path.join(R, 'update'), { recursive: true });
fs.writeFileSync(path.join(R, 'update/web.json'), JSON.stringify({ native: pkg.deskNative, version: pkg.version, files }, null, 1) + '\n');
console.log(pkg.version, 'native', pkg.deskNative, Object.keys(files).length, '個檔案');
