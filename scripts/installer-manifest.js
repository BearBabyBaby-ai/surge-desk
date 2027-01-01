// 產生新版安裝檔清單 update/installer.json（簽章好的安裝檔放進 download 後執行，跟著推上 GitHub）
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const R = path.join(__dirname, '..');
const { version } = JSON.parse(fs.readFileSync(path.join(R, 'package.json'), 'utf8'));
const file = `Surge桌面_電腦版_${version}.exe`;
const b = fs.readFileSync(path.join(R, 'download', file));
fs.mkdirSync(path.join(R, 'update'), { recursive: true });
fs.writeFileSync(path.join(R, 'update/installer.json'), JSON.stringify({ version, file, sha256: crypto.createHash('sha256').update(b).digest('hex'), size: b.length }, null, 1) + '\n');
console.log(file, b.length);
