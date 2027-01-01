// 框框裡的檔案：移動、重新命名、刪除（進資源回收筒）、剪下與複製。一律不覆蓋同名檔
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const norm = (p) => path.resolve(p).toLowerCase();
const inside = (dir, p) => { const r = path.relative(norm(p), norm(dir)); return !r || (!r.startsWith('..') && !path.isAbsolute(r)); }; // dir 在 p 裡面（或就是 p）
// 同名就加 (2)、(3)…
function freeName(dir, name) {
  const ext = path.extname(name), base = path.basename(name, ext);
  for (let i = 1; ; i++) { const p = path.join(dir, i === 1 ? name : `${base} (${i})${ext}`); if (!fs.existsSync(p)) return p; }
}
async function tree(p, base = p, out = []) {
  const s = await fs.promises.lstat(p);
  if (s.isDirectory()) { out.push(path.relative(base, p) + '/'); for (const f of (await fs.promises.readdir(p)).sort()) await tree(path.join(p, f), base, out); } else out.push(path.relative(base, p) + '|' + s.size);
  return out;
}
// 移到資料夾，回傳新位置。不同磁碟就先複製、核對，再把原檔丟進資源回收筒
async function move(src, dir, trash) {
  if (inside(dir, src)) throw new Error('不能移到自己裡面');
  if (norm(path.dirname(src)) === norm(dir)) return src;
  await fs.promises.mkdir(dir, { recursive: true });
  const to = freeName(dir, path.basename(src));
  try { await fs.promises.rename(src, to); return to; } catch (e) { if (e.code !== 'EXDEV') throw e; }
  try {
    await fs.promises.cp(src, to, { recursive: true, errorOnExist: true, force: false, preserveTimestamps: true });
    if (JSON.stringify(await tree(src)) !== JSON.stringify(await tree(to))) throw new Error('複製後核對不符');
  } catch (e) { await fs.promises.rm(to, { recursive: true, force: true }); throw e; }
  await trash(src);
  return to;
}
// shownName：畫面上的名稱，沒有副檔名時照原檔補回去
async function rename(src, name, shownName) {
  let n = String(name).trim();
  const ext = path.extname(src);
  if (!n || /[\\/:*?"<>|]/.test(n) || /[. ]$/.test(n)) throw new Error('名稱不能空白，也不能有 \\ / : * ? " < > |');
  if (ext && shownName !== path.basename(src) && path.basename(src) === shownName + ext) n += ext;
  const to = path.join(path.dirname(src), n);
  if (to === src) return src;
  if (fs.existsSync(to) && norm(to) !== norm(src)) throw new Error('已經有同名的項目');
  await fs.promises.rename(src, to);
  return to;
}
// 放進 Windows 剪貼簿，可到檔案總管貼上
function toClipboard(files, cut) {
  return new Promise((ok) => {
    const ps = "Add-Type -AssemblyName System.Windows.Forms; $c=New-Object Collections.Specialized.StringCollection; foreach($f in ($env:SD_FILES -split '\\|')){[void]$c.Add($f)}; $d=New-Object Windows.Forms.DataObject; $d.SetFileDropList($c); $d.SetData('Preferred DropEffect',(New-Object IO.MemoryStream(,[byte[]]([int]$env:SD_EFFECT,0,0,0)))); [Windows.Forms.Clipboard]::SetDataObject($d,$true)";
    spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-Command', ps], { windowsHide: true, stdio: 'ignore', env: { ...process.env, SD_FILES: files.join('|'), SD_EFFECT: cut ? '2' : '5' } }).on('error', () => ok(false)).on('exit', (c) => ok(c === 0));
  });
}
module.exports = { move, rename, toClipboard, norm };
