// 主程序用的桌面介面：每個要求都有時限，檔案總管沒回應就回報失敗，不會卡住。
// 顯示／隱藏和取圖示分兩個執行緒，圖示讀很久時不影響還原桌面。
'use strict';
const path = require('path');
const { Worker } = require('worker_threads');

const ok = process.platform === 'win32';
const lanes = { view: null, icon: null };
let stuck = false, closing = false;

function lane(name) {
  if (lanes[name]) return lanes[name];
  const l = { w: new Worker(path.join(__dirname, 'shellworker.js')), wait: new Map(), n: 0 };
  const dead = (e) => { if (lanes[name] === l) lanes[name] = null; for (const f of l.wait.values()) f({ err: String(e) }); l.wait.clear(); };
  l.w.on('message', (m) => { const f = l.wait.get(m.id); l.wait.delete(m.id); if (f) f(m); });
  l.w.on('error', dead);
  l.w.on('exit', () => dead('執行緒結束'));
  l.w.unref();
  lanes[name] = l;
  return l;
}
function ask(name, fn, args, ms) {
  if (!ok || closing) return Promise.reject(new Error(ok ? '結束中' : '不是 Windows'));
  return new Promise((res, rej) => {
    const l = lane(name), id = ++l.n;
    const t = setTimeout(() => { l.wait.delete(id); stuck = true; if (lanes[name] === l) lanes[name] = null; rej(new Error('檔案總管沒有回應')); }, ms);
    l.wait.set(id, (m) => { clearTimeout(t); if (m.err) rej(new Error(m.err)); else res(m.ok); });
    l.w.postMessage({ id, fn, args });
  });
}
// 取圖示一次只排一個，時限才不會被前面排隊的用掉
let chain = Promise.resolve();
function icon(p, size) {
  const r = chain.then(() => ask('icon', 'icon', [p, size], 5000));
  chain = r.catch(() => {});
  return r;
}
// 關機、登出時用：等到完成或時限到
function showNow(ms) {
  if (!ok) return false;
  const sab = new SharedArrayBuffer(4), l = lane('view');
  l.w.postMessage({ id: ++l.n, fn: 'setHidden', args: [false], sab });
  const a = new Int32Array(sab);
  Atomics.wait(a, 0, 0, ms);
  return a[0] === 1;
}

// 結束前讓執行緒做完手上的事自己離開（強制中斷會讓程式當掉）
function close(ms) {
  closing = true;
  const all = Object.values(lanes).filter(Boolean).map((l) => new Promise((res) => { l.w.once('exit', res); l.w.postMessage({ fn: 'close' }); }));
  if (!all.length) return Promise.resolve();
  return Promise.race([Promise.all(all), new Promise((res) => setTimeout(() => { stuck = true; res(); }, ms))]);
}

module.exports = {
  ok, icon, showNow, close,
  state: () => ask('view', 'state', [], 5000),
  items: () => ask('view', 'items', [], 8000),
  setHidden: (on, ms) => ask('view', 'setHidden', [on], ms || 5000),
  nudge: (dirs) => ask('view', 'nudge', [dirs], 5000),
  stuck: () => stuck
};
