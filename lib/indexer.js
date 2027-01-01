// 全磁碟搜尋索引（背景執行緒）：只放在記憶體，不寫進任何檔案。
'use strict';
const { parentPort } = require('worker_threads');
const fs = require('fs');
const path = require('path');

const names = [], lower = [], parent = [], isDir = [], size = [], mtime = [];
let roots = [];
let done = false;
const overlay = new Map(); // 索引建立後新增或修改的檔案
const removed = new Set(); // 索引建立後刪除的檔案
const results = new Map();

const SKIP = new Set(['$recycle.bin', 'system volume information', '$winreagent', '$windows.~bt', '$windows.~ws', '$sysreset', 'config.msi']);
const SKIP_PATH = ['\\windows\\winsxs', '\\windows\\installer', '\\windows\\servicing'];

function fullPath(i) {
  const parts = [];
  while (i >= 0) { parts.push(names[i]); i = parent[i]; }
  parts.reverse();
  return parts.length === 1 ? parts[0] : path.join(...parts);
}

function add(name, p, dir, sz, mt) {
  names.push(name); lower.push(name.toLowerCase()); parent.push(p); isDir.push(dir ? 1 : 0); size.push(sz); mtime.push(mt);
  return names.length - 1;
}

async function statAll(dirPath, ents) {
  const out = new Array(ents.length);
  let k = 0;
  const work = async () => {
    while (k < ents.length) {
      const j = k++;
      try { out[j] = await fs.promises.lstat(path.join(dirPath, ents[j].name)); } catch (e) { out[j] = null; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(16, ents.length) }, work));
  return out;
}

async function build() {
  let lastReport = 0;
  for (const root of roots) {
    const ri = add(root, -1, true, 0, 0);
    const stack = [ri];
    while (stack.length) {
      const di = stack.pop();
      const dp = fullPath(di);
      let ents = [];
      try {
        const d = await fs.promises.opendir(dp);
        for await (const e of d) ents.push(e);
      } catch (e) { continue; }
      const stats = await statAll(dp, ents);
      for (let j = 0; j < ents.length; j++) {
        const e = ents[j];
        const st = stats[j];
        const dir = e.isDirectory();
        const idx = add(e.name, di, dir, st ? st.size : 0, st ? st.mtimeMs : 0);
        if (dir && !e.isSymbolicLink() && !SKIP.has(e.name.toLowerCase())) {
          const full = path.join(dp, e.name).toLowerCase();
          if (!SKIP_PATH.some((s) => full.endsWith(s))) stack.push(idx);
        }
      }
      if (names.length - lastReport > 20000) {
        lastReport = names.length;
        parentPort.postMessage({ type: 'progress', count: names.length, done: false });
      }
    }
  }
  done = true;
  parentPort.postMessage({ type: 'progress', count: names.length, done: true });
}

// 索引建立後的變動
const pending = new Set();
function watchRoots() {
  for (const root of roots) {
    try {
      fs.watch(root, { recursive: true }, (ev, file) => { if (file) pending.add(path.join(root, file.toString())); });
    } catch (e) {}
  }
  setInterval(async () => {
    if (!pending.size) return;
    const list = [...pending];
    pending.clear();
    for (const p of list) {
      try {
        const st = await fs.promises.lstat(p);
        const name = path.basename(p);
        overlay.set(p, { name, lower: name.toLowerCase(), isDir: st.isDirectory(), size: st.size, mtime: st.mtimeMs });
        removed.delete(p);
      } catch (e) {
        overlay.delete(p);
        removed.add(p);
      }
    }
  }, 2000);
}

function query(id, q) {
  const toks = q.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = [];
  if (toks.length) {
    const check = (s) => { for (const t of toks) if (!s.includes(t)) return false; return true; };
    const needPath = overlay.size > 0 || removed.size > 0;
    for (let i = 0; i < names.length; i++) {
      if (parent[i] < 0 || !check(lower[i])) continue;
      if (needPath) {
        const p = fullPath(i);
        if (removed.has(p) || overlay.has(p)) continue;
        rows.push({ i, p, m: mtime[i] });
      } else rows.push({ i, p: null, m: mtime[i] });
    }
    for (const [p, o] of overlay) if (check(o.lower)) rows.push({ i: -1, p, o, m: o.mtime });
  }
  rows.sort((a, b) => b.m - a.m);
  results.clear();
  results.set(id, rows);
  parentPort.postMessage({ type: 'result', id, total: rows.length, indexing: !done, count: names.length });
}

function slice(id, offset, len) {
  const rows = results.get(id) || [];
  const out = rows.slice(offset, offset + len).map((r) => {
    if (r.i < 0) return { path: r.p, name: r.o.name, isDir: r.o.isDir, size: r.o.size, mtime: r.o.mtime };
    const p = r.p || fullPath(r.i);
    return { path: p, name: names[r.i], isDir: !!isDir[r.i], size: size[r.i], mtime: mtime[r.i] };
  });
  parentPort.postMessage({ type: 'slice', id, offset, rows: out });
}

parentPort.on('message', (m) => {
  if (m.type === 'start') { roots = m.roots; watchRoots(); build(); }
  else if (m.type === 'query') query(m.id, m.q);
  else if (m.type === 'slice') slice(m.id, m.offset, m.len);
});
