// 「報價」框框：找出報價資料夾、列出裡面（含子資料夾）的檔案、搜尋檔名和內容、讀全文。只讀，不改不搬不刪。
'use strict';
const fs = require('fs');
const path = require('path');
const fsp = fs.promises;

const MAX_TEXT = 4 * 1024 * 1024; // 超過就當不是文字檔，只找檔名
const SKIP_TOP = /^(windows|program files.*|programdata|perflogs|recovery|msocache|\$.*|system volume information)$/i;
const junk = (n) => /^(desktop\.ini|thumbs\.db)$/i.test(n) || n.startsWith('~$') || n.startsWith('.');
const isDir = async (p) => { try { return (await fsp.stat(p)).isDirectory(); } catch (e) { return false; } };

// 在各磁碟的第一、二層找名稱以「報價區」開頭的資料夾；有好幾個就用最近改過的
async function find(roots) {
  const hit = [], dirs = async (d) => { try { return (await fsp.readdir(d, { withFileTypes: true })).filter((e) => e.isDirectory() && !junk(e.name) && !SKIP_TOP.test(e.name)).map((e) => path.join(d, e.name)); } catch (e) { return []; } };
  const look = (l) => l.filter((d) => { const y = path.basename(d).startsWith('報價區'); if (y) hit.push(d); return !y; });
  await Promise.all(roots.map(async (r) => { for (const d of look(await dirs(r))) look(await dirs(d)); }));
  const t = await Promise.all(hit.map(async (d) => { try { return (await fsp.stat(d)).mtimeMs; } catch (e) { return 0; } }));
  return hit.map((d, i) => [t[i], d]).sort((a, b) => b[0] - a[0]).map((x) => x[1])[0] || null;
}

async function pool(list, fn, n = 16) {
  let k = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (k < list.length) { const i = k++; await fn(list[i], i); } }));
}
// 資料夾裡全部檔案；deep＝包含子資料夾
async function list(dir, deep = true) {
  const out = [], walk = async (d) => {
    let ents; try { ents = await fsp.readdir(d, { withFileTypes: true }); } catch (e) { if (d === dir) throw e; return; }
    const files = ents.filter((e) => e.isFile() && !junk(e.name));
    await pool(files, async (e) => { const p = path.join(d, e.name); try { const s = await fsp.stat(p); out.push({ name: e.name, path: p, isDir: false, sys: false, size: s.size, mtime: s.mtimeMs, sub: path.relative(dir, d) }); } catch (x) {} });
    if (deep) for (const e of ents) if (e.isDirectory() && !junk(e.name)) await walk(path.join(d, e.name));
  };
  await walk(dir);
  return out;
}

// UTF-8、UTF-16、Big5 都讀得到；不是文字檔回傳 null
function decode(b) {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  if (b.subarray(0, 65536).includes(0)) return null;
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) {}
  try { return new TextDecoder('big5', { fatal: true }).decode(b); } catch (e) { return null; }
}
const NOT_TEXT = /\.(docx?|xlsx?|pptx?|pdf|jpe?g|png|gif|bmp|webp|heic|tiff?|psd|ai|zip|7z|rar|exe|dll|msi|lnk|mp[34]|m4[av]|wav|mov|mkv|avi)$/i;
async function text(p) {
  if (NOT_TEXT.test(p)) return null;
  try { if ((await fsp.stat(p)).size > MAX_TEXT) return null; return decode(await fsp.readFile(p)); } catch (e) { return null; }
}
const cache = new Map(); // 讀過的內容只放記憶體，檔案改過才重讀
async function body(it) {
  const c = cache.get(it.path);
  if (c && c.m === it.mtime && c.s === it.size) return c.t;
  const t = await text(it.path), v = t && norm(t);
  cache.set(it.path, { m: it.mtime, s: it.size, t: v });
  return v;
}
const norm = (s) => s.normalize('NFKC').toLowerCase();
// 空白隔開的每個詞都要有（檔名、子資料夾或內容）；找到的全部列出
async function search(items, q) {
  const w = norm(q).split(/\s+/).filter(Boolean);
  if (!w.length) return items;
  const keep = new Array(items.length);
  await pool(items, async (it, i) => {
    const n = norm(it.sub + ' ' + it.name);
    if (w.every((x) => n.includes(x))) { keep[i] = true; return; }
    const t = await body(it);
    keep[i] = !!t && w.every((x) => n.includes(x) || t.includes(x));
  });
  return items.filter((x, i) => keep[i]);
}
// 「下載」裡什麼都有，只留檔名或內容有「報價」的
const onlyQuotes = (items) => search(items, '報價');

// 依順序決定讀哪裡：自己選的 → 找到的報價區 → 下載＋備用資料夾；都沒有回傳 null
async function locate({ picked, found, spare, downloads, roots }) {
  if (picked && await isDir(picked)) return { dir: picked };
  if (!picked && found && await isDir(found)) return { dir: found };
  const f = await find(roots);
  if (f) return { dir: f, found: f };
  const more = [];
  if (downloads && await isDir(downloads) && (await onlyQuotes(await list(downloads, false).catch(() => []))).length) more.push({ dir: downloads, only: true });
  if (spare && await isDir(spare)) more.push({ dir: spare });
  return more.length ? { dir: more[0].dir, more } : null;
}
async function read(where) {
  if (!where.more) return list(where.dir);
  const all = await Promise.all(where.more.map(async (m) => { const l = await list(m.dir, !m.only).catch(() => []); return m.only ? onlyQuotes(l) : l; }));
  return [...new Map(all.flat().map((i) => [i.path, i])).values()];
}
module.exports = { find, list, search, text, locate, read };
