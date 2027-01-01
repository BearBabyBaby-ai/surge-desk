// 圖片文字辨識：交給獨立程序（lib/ocrproc.js）跑 tesseract.js，繁中＋英文語言檔隨安裝檔附上，完全離線
'use strict';
const path = require('path');

let proc = null, langDir = null, seq = 0;
const waiting = new Map();

function init(dir) { langDir = dir; }

function getProc() {
  if (proc) return proc;
  const { utilityProcess } = require('electron');
  proc = utilityProcess.fork(path.join(__dirname, 'ocrproc.js'), [], { serviceName: 'Surge 桌面 文字辨識' });
  proc.on('message', (m) => { const r = waiting.get(m.id); if (r) { waiting.delete(m.id); r(m.error ? null : tidy(m.text)); } });
  proc.on('exit', () => { proc = null; for (const r of waiting.values()) r(null); waiting.clear(); });
  return proc;
}

function tidy(s) {
  // 中文字之間辨識出的空白拿掉，保留換行
  return s.split('\n').map((l) => l.replace(/(?<=[\u3400-\u9fff\uff00-\uffef])\s+(?=[\u3400-\u9fff\uff00-\uffef])/g, '').trim())
    .filter((l, i, a) => l || (i > 0 && a[i - 1])).join('\n').trim();
}

function recognize(file) {
  return new Promise((resolve) => {
    const id = ++seq;
    waiting.set(id, resolve);
    try { getProc().postMessage({ id, file, langDir }); } catch (e) { waiting.delete(id); resolve(null); }
  });
}

module.exports = { init, recognize };
