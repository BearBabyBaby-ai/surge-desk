// 在獨立執行緒呼叫檔案總管，檔案總管卡住時不會拖住整個程式
'use strict';
const { parentPort } = require('worker_threads');
const S = require('./shellview');
parentPort.on('message', ({ id, fn, args, sab }) => {
  if (fn === 'close') { parentPort.close(); return; }
  let r;
  try { r = { id, ok: S[fn](...args) }; } catch (e) { r = { id, err: String(e.message || e) }; }
  if (sab) { const a = new Int32Array(sab); Atomics.store(a, 0, r.err ? 2 : 1); Atomics.notify(a, 0); }
  parentPort.postMessage(r);
});
