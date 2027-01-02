// 打包前修正 electron-builder 的安裝檔範本：第一次安裝時它會多讀一段不屬於自己的記憶體，安裝程式偶爾直接當掉。
// 那一段讀到的結果本來就沒有用到，整段拿掉後安裝位置不變（%LOCALAPPDATA%\Programs）。
'use strict';
const fs = require('fs'), path = require('path');
const f = path.join(__dirname, '../node_modules/app-builder-lib/templates/nsis/multiUser.nsh');
const s = fs.readFileSync(f, 'utf8'), re = /\n[ \t]*System::Store S\r?\n(?:(?!System::Store)[\s\S])*?SHGetKnownFolderPath(?:(?!System::Store)[\s\S])*?System::Store L(?=\r?\n)/;
if (re.test(s)) { fs.writeFileSync(f, s.replace(re, '')); console.log('安裝檔範本已修正'); } else if (s.includes('SHGetKnownFolderPath(g "${FOLDERID_UserProgramFiles}"')) throw new Error('安裝檔範本跟預期不同，請檢查 scripts/fix-nsis.js');
