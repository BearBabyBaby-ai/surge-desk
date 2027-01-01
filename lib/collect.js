// 把桌面散檔收進格子：先複製、再逐檔核對 SHA-256，核對完成才算收好；原檔不刪。
// 可隨時停止：複製到一半的檔案用暫存檔名，停止時清掉，不會留下壞檔；已收好的保留。
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { pipeline } = require('stream/promises');

function hash(file, signal) {
  return new Promise((res, rej) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(file, { signal }).on('data', (d) => h.update(d)).on('end', () => res(h.digest('hex'))).on('error', rej);
  });
}

async function listFiles(dir, signal, base = dir, out = []) {
  signal.throwIfAborted();
  for (const e of await fs.promises.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) await listFiles(p, signal, base, out);
    else if (e.isFile()) out.push(path.relative(base, p));
  }
  return out;
}

const SKIP = new Set(['desktop.ini', 'thumbs.db']);

let seq = 0;
async function copyTo(from, to, signal) {
  const tmp = path.join(path.dirname(to), `.surge-收檔中-${process.pid}-${++seq}`);
  try {
    await pipeline(fs.createReadStream(from), fs.createWriteStream(tmp, { flags: 'wx' }), { signal });
    if (process.platform === 'win32') { // 保留「從網路下載」的安全標記
      try { await fs.promises.writeFile(tmp + ':Zone.Identifier', await fs.promises.readFile(from + ':Zone.Identifier')); } catch (e) {}
    }
    const t = await fs.promises.stat(from);
    await fs.promises.utimes(tmp, t.atime, t.mtime);
    signal.throwIfAborted();
    if (fs.existsSync(to)) throw new Error('同名檔案已存在');
    await fs.promises.rename(tmp, to);
  } catch (e) { await fs.promises.rm(tmp, { force: true }).catch(() => {}); throw e; }
}

// onProgress({copied, verified, total, phase})；signal 停止時 phase 是 stopped、done 是已收好幾個
async function collect(desktopDir, target, exclude, onProgress, signal = new AbortController().signal) {
  const st = { copied: 0, verified: 0, total: 0, done: 0, failed: [], phase: 'copy' };
  try { await run(desktopDir, target, exclude, onProgress, signal, st); } catch (e) {
    if (!signal.aborted) throw e;
    st.phase = 'stopped';
    onProgress({ ...st });
  }
  return st;
}
async function run(desktopDir, target, exclude, onProgress, signal, st) {
  await fs.promises.mkdir(target, { recursive: true });
  const top = (await fs.promises.readdir(desktopDir, { withFileTypes: true }))
    .filter((e) => !SKIP.has(e.name.toLowerCase()) && !exclude.includes(path.join(desktopDir, e.name).toLowerCase()));
  const jobs = [];
  for (const e of top) {
    const src = path.join(desktopDir, e.name);
    if (e.isDirectory()) {
      const files = await listFiles(src, signal);
      jobs.push({ src, isDir: true, files });
    } else if (e.isFile()) jobs.push({ src, isDir: false, files: [''] });
  }
  st.total = jobs.reduce((n, j) => n + j.files.length, 0);
  onProgress({ ...st });
  const pairs = [];
  for (const j of jobs) {
    const name = path.basename(j.src);
    for (const rel of j.files) {
      signal.throwIfAborted();
      const from = rel ? path.join(j.src, rel) : j.src;
      let to = rel ? path.join(target, name, rel) : path.join(target, name);
      try {
        await fs.promises.mkdir(path.dirname(to), { recursive: true });
        let same = false;
        if (fs.existsSync(to)) {
          const src = await hash(from, signal);
          const dir = path.dirname(to), ext = path.extname(to), stem = path.basename(to, ext);
          for (let n = 1; ; n++) {
            const cand = n === 1 ? to : path.join(dir, `${stem} (${n})${ext}`);
            if (!fs.existsSync(cand)) { to = cand; break; }
            try { if ((await hash(cand, signal)) === src) { same = true; to = cand; break; } } catch (e) { signal.throwIfAborted(); }
          }
        }
        if (!same) await copyTo(from, to, signal);
        pairs.push([from, to]); st.done++;
      } catch (e) { signal.throwIfAborted(); st.failed.push(from); }
      st.copied++;
      onProgress({ ...st });
    }
  }
  st.phase = 'verify';
  for (const [from, to] of pairs) {
    try { if ((await hash(from, signal)) !== (await hash(to, signal))) st.failed.push(from); } catch (e) { signal.throwIfAborted(); st.failed.push(from); }
    st.verified++;
    onProgress({ ...st });
  }
  st.phase = 'done';
  onProgress({ ...st });
}

module.exports = { collect };
