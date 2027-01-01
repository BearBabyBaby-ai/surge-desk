// 圖片文字辨識的獨立程序（utilityProcess）：語言檔由本機 127.0.0.1 提供給 tesseract.js，全程不連外網。
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { createWorker } = require('tesseract.js');

let base = null, workerP = null;
function serve(dir) {
  return new Promise((res, rej) => {
    const s = http.createServer((req, rsp) => {
      const f = path.join(dir, path.basename(decodeURIComponent(req.url.split('?')[0])));
      fs.readFile(f, (e, d) => {
        if (e) { rsp.writeHead(404); rsp.end(); return; }
        rsp.writeHead(200, { 'Content-Type': 'application/octet-stream' });
        rsp.end(d);
      });
    });
    s.on('error', rej);
    s.listen(0, '127.0.0.1', () => res('http://127.0.0.1:' + s.address().port));
  });
}

process.parentPort.on('message', async (e) => {
  const { id, file, langDir } = e.data;
  try {
    if (!base) base = await serve(langDir);
    if (!workerP) workerP = createWorker(['chi_tra', 'eng'], 1, { langPath: base, cacheMethod: 'none', gzip: false });
    const w = await workerP;
    const r = await w.recognize(file);
    process.parentPort.postMessage({ id, text: r.data.text || '' });
  } catch (err) {
    workerP = null;
    process.parentPort.postMessage({ id, error: String(err && err.message || err) });
  }
});
