// 把桌面散檔收進格子：先複製、再逐檔核對 SHA-256，核對完成才算收好；原檔不刪。
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function hash(file) {
  return new Promise((res, rej) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(file).on('data', (d) => h.update(d)).on('end', () => res(h.digest('hex'))).on('error', rej);
  });
}

async function listFiles(dir, base = dir, out = []) {
  for (const e of await fs.promises.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) await listFiles(p, base, out);
    else if (e.isFile()) out.push(path.relative(base, p));
  }
  return out;
}

const SKIP = new Set(['desktop.ini', 'thumbs.db']);

// onProgress({copied, verified, total, phase})
async function collect(desktopDir, target, exclude, onProgress) {
  await fs.promises.mkdir(target, { recursive: true });
  const top = (await fs.promises.readdir(desktopDir, { withFileTypes: true }))
    .filter((e) => !SKIP.has(e.name.toLowerCase()) && !exclude.includes(path.join(desktopDir, e.name).toLowerCase()));
  const jobs = [];
  for (const e of top) {
    const src = path.join(desktopDir, e.name);
    if (e.isDirectory()) {
      const files = await listFiles(src);
      jobs.push({ src, isDir: true, files });
    } else if (e.isFile()) jobs.push({ src, isDir: false, files: [''] });
  }
  const total = jobs.reduce((n, j) => n + j.files.length, 0);
  const st = { copied: 0, verified: 0, total, failed: [], phase: 'copy' };
  onProgress({ ...st });
  const pairs = [];
  for (const j of jobs) {
    const name = path.basename(j.src);
    for (const rel of j.files) {
      const from = rel ? path.join(j.src, rel) : j.src;
      let to = rel ? path.join(target, name, rel) : path.join(target, name);
      try {
        await fs.promises.mkdir(path.dirname(to), { recursive: true });
        let same = false;
        if (fs.existsSync(to)) {
          const src = await hash(from);
          const dir = path.dirname(to), ext = path.extname(to), stem = path.basename(to, ext);
          for (let n = 1; ; n++) {
            const cand = n === 1 ? to : path.join(dir, `${stem} (${n})${ext}`);
            if (!fs.existsSync(cand)) { to = cand; break; }
            try { if ((await hash(cand)) === src) { same = true; to = cand; break; } } catch (e) {}
          }
        }
        if (!same) {
          await fs.promises.copyFile(from, to);
          const t = await fs.promises.stat(from);
          await fs.promises.utimes(to, t.atime, t.mtime);
        }
        pairs.push([from, to]);
      } catch (e) { st.failed.push(from); }
      st.copied++;
      onProgress({ ...st });
    }
  }
  st.phase = 'verify';
  for (const [from, to] of pairs) {
    try { if ((await hash(from)) !== (await hash(to))) st.failed.push(from); } catch (e) { st.failed.push(from); }
    st.verified++;
    onProgress({ ...st });
  }
  st.phase = 'done';
  onProgress({ ...st });
  return st;
}

module.exports = { collect };
