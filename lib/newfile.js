// 框框右鍵的「新增」：項目跟 Windows 桌面右鍵的「新增」一樣，讀這台電腦登記的清單（Word、Excel、WinRAR…有裝才有）。
// 沒有範本或需要另外跑程式才能建立的不列；捷徑用 Windows 自己的精靈。一律不覆蓋同名檔。
'use strict';
const fs = require('fs'), path = require('path');
const { spawn } = require('child_process');

const HKCR = 0x80000000, HKCU = 0x80000001, READ = 0x20019;
let api = null;
function load() {
  if (api !== null) return api;
  api = false;
  if (process.platform !== 'win32') return api;
  try {
    const koffi = require('koffi'), adv = koffi.load('advapi32.dll'), sh = koffi.load('shell32.dll'), shl = koffi.load('shlwapi.dll');
    api = {
      koffi,
      open: adv.func('long __stdcall RegOpenKeyExW(uintptr key, str16 sub, uint32 opt, uint32 sam, _Out_ uintptr *out)'),
      close: adv.func('long __stdcall RegCloseKey(uintptr key)'),
      names: adv.func('long __stdcall RegEnumKeyExW(uintptr key, uint32 i, _Out_ void *name, _Inout_ uint32 *len, void *r, void *cls, void *clen, void *time)'),
      value: adv.func('long __stdcall RegQueryValueExW(uintptr key, str16 name, void *r, _Out_ uint32 *type, _Out_ void *data, _Inout_ uint32 *size)'),
      info: sh.func('uintptr __stdcall SHGetFileInfoW(str16 path, uint32 attr, _Out_ void *info, uint32 size, uint32 flags)'),
      text: shl.func('long __stdcall SHLoadIndirectString(str16 src, _Out_ void *buf, uint32 n, void *r)')
    };
  } catch (e) { console.error('新增清單', e.message); }
  return api;
}
const wide = (b) => { const s = b.toString('utf16le'), i = s.indexOf('\0'); return i < 0 ? s : s.slice(0, i); };
function withKey(root, sub, fn) {
  const out = [0];
  if (api.open(root, sub, 0, READ, out)) return null;
  try { return fn(out[0]); } finally { api.close(out[0]); }
}
function read(key, name) {
  const type = [0], size = [0];
  if (api.value(key, name, null, type, null, size)) return null;
  const b = Buffer.alloc(size[0] + 2);
  if (size[0] && api.value(key, name, null, type, b, size)) return null;
  const d = b.subarray(0, size[0]);
  return { type: type[0], data: d, text: [1, 2].includes(type[0]) ? wide(d).replace(/%([^%]+)%/g, (m, v) => process.env[v] || m) : '', list: type[0] === 7 ? d.toString('utf16le').split('\0').filter(Boolean) : [] };
}
function subs(key) {
  const out = [], b = Buffer.alloc(520);
  for (let i = 0; ; i++) { const n = [260]; if (api.names(key, i, b, n, null, null, null, null)) return out; out.push(b.toString('utf16le', 0, n[0] * 2)); }
}
function typeName(ext) {
  const b = Buffer.alloc(8 + 4 + 4 + 520 + 160); // SHFILEINFOW（64 位元）
  return api.info('x' + ext, 0x80, b, b.length, 0x410) ? wide(b.subarray(16 + 520)) : '';
}
// 範本檔可能只寫檔名，照 Windows 找範本的地方找
function template(f) {
  const win = process.env.SystemRoot || 'C:\\Windows';
  const at = path.isAbsolute(f) ? [f] : [path.join(process.env.APPDATA || '', 'Microsoft\\Windows\\Templates', f), path.join(process.env.ProgramData || '', 'Microsoft\\Windows\\Templates', f), path.join(win, 'ShellNew', f)];
  return at.find((p) => fs.existsSync(p)) || null;
}
function kindOf(ext, sub) {
  return withKey(HKCR, sub + '\\ShellNew', (k) => {
    const nul = read(k, 'NullFile'), file = read(k, 'FileName'), data = read(k, 'Data');
    const tpl = file && file.text && template(file.text);
    if (!nul && !tpl && !data) return null;
    const label = typeName(ext) || ext.slice(1).toUpperCase() + ' 檔案', item = read(k, 'ItemName');
    let name = '';
    if (item && item.text.startsWith('@')) { const b = Buffer.alloc(1024); if (!api.text(item.text, b, 512, null)) name = wide(b); }
    name = (name || '新增' + (/^[\x21-\x7e]/.test(label) ? ' ' : '') + label).replace(/[\\/:*?"<>|]/g, ' ').trim();
    return { ext, label, name: name + ext, tpl, data: !tpl && data ? (data.type === 1 ? Buffer.from(data.text, 'latin1') : Buffer.from(data.data)) : null };
  });
}
// 回傳 [{ ext, label, name, tpl, data }]，照副檔名排（Windows 的順序）
function kinds() {
  if (!load()) return [{ ext: '.txt', label: '文字文件', name: '新增文字文件.txt', tpl: null, data: null }];
  const out = [];
  const cached = withKey(HKCU, 'Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Discardable\\PostSetup\\ShellNew', (k) => (read(k, 'Classes') || { list: [] }).list) || [];
  const shown = new Set(cached.map((x) => x.toLowerCase())); // Windows 自己上次列出來的
  for (const ext of subs(HKCR).filter((n) => n.startsWith('.') && n.length > 1 && !['.lnk', '.library-ms'].includes(n.toLowerCase()))) {
    try {
      const k = withKey(HKCR, ext, (h) => {
        const all = subs(h), def = (read(h, null) || { text: '' }).text.toLowerCase();
        const own = (withKey(HKCU, `Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\FileExts\\${ext}\\UserChoice`, (u) => (read(u, 'ProgId') || { text: '' }).text) || '').toLowerCase();
        const order = all.some((s) => s.toLowerCase() === 'shellnew') ? [ext] : [];
        for (const s of all) if ([def, own].includes(s.toLowerCase()) || shown.has(ext.toLowerCase())) order.push(ext + '\\' + s);
        for (const s of order) { const r = kindOf(ext, s); if (r) return r; }
        return null;
      });
      if (k) out.push(k);
    } catch (e) { console.error('新增清單', ext, e.message); }
  }
  if (!out.some((k) => k.ext.toLowerCase() === '.txt')) out.push({ ext: '.txt', label: '文字文件', name: '新增文字文件.txt', tpl: null, data: null });
  return out.sort((a, b) => a.ext.toLowerCase().localeCompare(b.ext.toLowerCase()));
}
// 建立一個，回傳路徑；同名就加 (2)、(3)…
async function create(dir, kind) {
  const ext = kind === 'dir' ? '' : path.extname(kind.name), base = kind === 'dir' ? '新增資料夾' : path.basename(kind.name, ext);
  await fs.promises.mkdir(dir, { recursive: true });
  for (let i = 1; ; i++) {
    const p = path.join(dir, base + (i === 1 ? '' : ` (${i})`) + ext);
    try {
      if (kind === 'dir') await fs.promises.mkdir(p);
      else if (kind.tpl) { await fs.promises.copyFile(kind.tpl, p, fs.constants.COPYFILE_EXCL); await fs.promises.chmod(p, 0o666); const now = new Date(); await fs.promises.utimes(p, now, now); } else await fs.promises.writeFile(p, kind.data || '', { flag: 'wx' });
      return p;
    } catch (e) { if (e.code !== 'EEXIST') throw e; }
  }
}
// Windows 的「建立捷徑」精靈；關掉後回傳新出現的捷徑（按取消就是空的）
async function shortcut(dir) {
  const links = async () => (await fs.promises.readdir(dir)).filter((n) => /\.(lnk|url)$/i.test(n)), old = new Set(await links());
  await new Promise((ok, no) => spawn('rundll32.exe', ['appwiz.cpl,NewLinkHere', dir + '\\'], { windowsVerbatimArguments: true, stdio: 'ignore' }).on('error', no).on('exit', ok));
  return (await links()).filter((n) => !old.has(n)).map((n) => path.join(dir, n));
}
module.exports = { kinds, create, shortcut };
