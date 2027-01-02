// Windows 桌面（檔案總管）直接溝通：列出桌面真正顯示的項目、隱藏／還原桌面圖示、取出系統圖示。
// 全部是同步呼叫，檔案總管沒回應時會卡住，所以只在 shellworker.js 或 --restore-icons 裡使用。
'use strict';

const S_OK = 0;
const NOICONS = 0x1000; // FWF_NOICONS：桌面不畫圖示（檔案完全不動）
let k = null, w = null;

function guid(s) {
  const h = s.replace(/[{}-]/g, '');
  const b = Buffer.alloc(16);
  b.writeUInt32LE(parseInt(h.slice(0, 8), 16), 0);
  b.writeUInt16LE(parseInt(h.slice(8, 12), 16), 4);
  b.writeUInt16LE(parseInt(h.slice(12, 16), 16), 6);
  Buffer.from(h.slice(16), 'hex').copy(b, 8);
  return b;
}
const G = {
  ShellWindows: guid('{9BA05972-F6A8-11CF-A442-00A0C90A8F39}'),
  IShellWindows: guid('{85CB6900-4D95-11CF-960C-0080C7F4EE85}'),
  IServiceProvider: guid('{6D5140C1-7436-11CE-8034-00AA006009FA}'),
  STopLevelBrowser: guid('{4C96BE40-915C-11CF-99D3-00AA004AE837}'),
  IShellBrowser: guid('{000214E2-0000-0000-C000-000000000046}'),
  IFolderView2: guid('{1AF3A467-214F-4298-908E-06B03E0B39F9}'),
  IShellItemArray: guid('{B63EA76D-1F85-456F-A19C-48159EFA858B}'),
  IShellItemImageFactory: guid('{BCC18B79-BA16-442F-80C4-8A59C30C463B}')
};

function init() {
  if (w) return;
  if (process.platform !== 'win32') throw new Error('不是 Windows');
  k = require('koffi');
  const ole = k.load('ole32.dll'), shell = k.load('shell32.dll'), gdi = k.load('gdi32.dll'), user = k.load('user32.dll'), adv = k.load('advapi32.dll');
  const SIZE = k.struct('SV_SIZE', { cx: 'long', cy: 'long' });
  const P = (sig) => k.proto(sig);
  w = {
    CoInitializeEx: ole.func('int __stdcall CoInitializeEx(void *r, uint32 f)'),
    CoCreateInstance: ole.func('int __stdcall CoCreateInstance(void *clsid, void *outer, uint32 ctx, void *iid, _Out_ void **out)'),
    CoTaskMemFree: ole.func('void __stdcall CoTaskMemFree(void *p)'),
    SHCreateItemFromParsingName: shell.func('int __stdcall SHCreateItemFromParsingName(str16 name, void *bc, void *iid, _Out_ void **out)'),
    SHChangeNotify: shell.func('void __stdcall SHChangeNotify(int e, uint32 f, str16 a, void *b)'),
    GetObjectW: gdi.func('int __stdcall GetObjectW(void *h, int n, _Out_ void *buf)'),
    GetDIBits: gdi.func('int __stdcall GetDIBits(void *dc, void *bmp, uint32 start, uint32 lines, _Out_ void *bits, _Inout_ void *bi, uint32 usage)'),
    DeleteObject: gdi.func('bool __stdcall DeleteObject(void *h)'),
    GetDC: user.func('void * __stdcall GetDC(void *h)'),
    ReleaseDC: user.func('int __stdcall ReleaseDC(void *h, void *dc)'),
    FindWindowW: user.func('intptr __stdcall FindWindowW(str16 cls, str16 name)'),
    GetWindowThreadProcessId: user.func('uint32 __stdcall GetWindowThreadProcessId(intptr h, _Out_ uint32 *pid)'),
    RegGetValueW: adv.func('long __stdcall RegGetValueW(intptr key, str16 sub, str16 val, uint32 flags, void *type, _Out_ uint32 *data, _Inout_ uint32 *len)'),
    SIZE,
    Release: P('uint32 __stdcall SV_Release(void *self)'),
    QI: P('int __stdcall SV_QI(void *self, void *iid, _Out_ void **out)'),
    FindWindowSW: P('int __stdcall SV_FindWindowSW(void *self, void *loc, void *root, int cls, _Out_ long *hwnd, int opt, _Out_ void **disp)'),
    QueryService: P('int __stdcall SV_QueryService(void *self, void *sid, void *iid, _Out_ void **out)'),
    OutPtr: P('int __stdcall SV_OutPtr(void *self, _Out_ void **out)'),
    CountOf: P('int __stdcall SV_CountOf(void *self, uint32 f, _Out_ int *n)'),
    ItemsOf: P('int __stdcall SV_ItemsOf(void *self, uint32 f, void *iid, _Out_ void **out)'),
    SetFlags: P('int __stdcall SV_SetFlags(void *self, uint32 mask, uint32 flags)'),
    OutU32: P('int __stdcall SV_OutU32(void *self, _Out_ uint32 *out)'),
    At: P('int __stdcall SV_At(void *self, uint32 i, _Out_ void **out)'),
    Name: P('int __stdcall SV_Name(void *self, uint32 kind, _Out_ void **out)'),
    Attr: P('int __stdcall SV_Attr(void *self, uint32 mask, _Out_ uint32 *out)'),
    GetImage: P('int __stdcall SV_GetImage(void *self, SV_SIZE size, int flags, _Out_ void **bmp)')
  };
  w.CoInitializeEx(null, 2);
}

// 呼叫 COM 介面的第 i 個方法
function call(obj, i, proto, ...args) {
  const vt = k.decode(obj, 'void *');
  return k.call(k.decode(vt, i * 8, 'void *'), proto, obj, ...args);
}
const release = (o) => { if (o) { try { call(o, 2, w.Release); } catch (e) {} } };
function need(hr, what) { if (hr !== S_OK) throw new Error(what + ' 0x' + (hr >>> 0).toString(16)); }

// 取得桌面的檢視（IFolderView2），用完一定釋放
function withView(fn) {
  init();
  const held = [];
  const get = (what, f) => { const o = [null]; need(f(o), what); if (!o[0]) throw new Error(what + ' 沒有結果'); held.push(o[0]); return o[0]; };
  try {
    const sw = get('ShellWindows', (o) => w.CoCreateInstance(G.ShellWindows, null, 4, G.IShellWindows, o));
    const loc = Buffer.alloc(24), root = Buffer.alloc(24);
    loc.writeUInt16LE(3, 0); // VT_I4，值 0＝桌面
    const hwnd = [0];
    const disp = get('桌面視窗', (o) => call(sw, 15, w.FindWindowSW, loc, root, 8, hwnd, 1, o));
    const sp = get('IServiceProvider', (o) => call(disp, 0, w.QI, G.IServiceProvider, o));
    const br = get('IShellBrowser', (o) => call(sp, 3, w.QueryService, G.STopLevelBrowser, G.IShellBrowser, o));
    const sv = get('IShellView', (o) => call(br, 15, w.OutPtr, o));
    const fv = get('IFolderView2', (o) => call(sv, 0, w.QI, G.IFolderView2, o));
    return fn(fv, hwnd[0]);
  } finally { while (held.length) release(held.pop()); }
}

function nameOf(item, kind) {
  const o = [null];
  if (call(item, 5, w.Name, kind, o) !== S_OK || !o[0]) return '';
  try { return k.decode(o[0], 'char16_t', -1); } finally { w.CoTaskMemFree(o[0]); }
}

function flagsOf(fv) { const o = [0]; need(call(fv, 25, w.OutU32, o), 'GetCurrentFolderFlags'); return o[0]; }
function countOf(fv) { const o = [0]; need(call(fv, 7, w.CountOf, 2, o), 'ItemCount'); return o[0]; }

// 使用者自己用右鍵選單「顯示桌面圖示」關掉時，系統會記在這裡
function userHidden() {
  const d = [0], n = [4];
  const r = w.RegGetValueW(-2147483647, 'Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced', 'HideIcons', 0x10, null, d, n);
  return r === 0 && d[0] === 1;
}
// 檔案總管重開過就會變
function shellId() {
  const p = [0], h = w.FindWindowW('Progman', null);
  if (h) w.GetWindowThreadProcessId(h, p);
  return p[0];
}

const state = () => withView((fv) => ({ hidden: (flagsOf(fv) & NOICONS) !== 0, count: countOf(fv), userHidden: userHidden(), shell: shellId() }));

function setHidden(on) {
  return withView((fv) => {
    need(call(fv, 24, w.SetFlags, NOICONS, on ? NOICONS : 0), 'SetCurrentFolderFlags');
    return { hidden: (flagsOf(fv) & NOICONS) !== 0, shell: shellId() };
  });
}

// 桌面上真正顯示的項目（含資源回收筒、本機等系統圖示），名稱跟桌面上看到的一樣
function items() {
  return withView((fv) => {
    const arr = [null], n = [0], out = [];
    const total = countOf(fv);
    if (!total) return out;
    need(call(fv, 8, w.ItemsOf, 2, G.IShellItemArray, arr), 'Items');
    try {
      need(call(arr[0], 7, w.OutU32, n), 'GetCount');
      for (let i = 0; i < n[0]; i++) {
        const it = [null];
        need(call(arr[0], 8, w.At, i, it), 'GetItemAt');
        try {
          const at = [0];
          call(it[0], 6, w.Attr, 0x60000000, at); // 資料夾、真正的檔案
          const p = nameOf(it[0], 0x80028000 | 0), name = nameOf(it[0], 0);
          if (!p) throw new Error('讀不到桌面項目');
          out.push({ name: name || p, path: p, sys: p.startsWith('::'), folder: (at[0] & 0x20000000) !== 0 });
        } finally { release(it[0]); }
      }
    } finally { release(arr[0]); }
    return out;
  });
}

// 系統圖示，回傳 BGRA 點陣
function icon(p, size) {
  init();
  const o = [null], b = [null];
  need(w.SHCreateItemFromParsingName(p, null, G.IShellItemImageFactory, o), 'SHCreateItem');
  try { need(call(o[0], 3, w.GetImage, { cx: size, cy: size }, 4, b), 'GetImage'); } finally { release(o[0]); }
  const dc = w.GetDC(null);
  try {
    const bm = Buffer.alloc(32);
    if (!w.GetObjectW(b[0], 32, bm)) throw new Error('GetObject');
    const width = bm.readInt32LE(4), height = Math.abs(bm.readInt32LE(8));
    const bi = Buffer.alloc(64), data = Buffer.alloc(width * height * 4);
    bi.writeUInt32LE(40, 0); bi.writeInt32LE(width, 4); bi.writeInt32LE(-height, 8); bi.writeUInt16LE(1, 12); bi.writeUInt16LE(32, 14);
    if (!w.GetDIBits(dc, b[0], 0, height, data, bi, 0)) throw new Error('GetDIBits');
    let alpha = false;
    for (let i = 3; i < data.length; i += 4) if (data[i]) { alpha = true; break; }
    if (!alpha) for (let i = 3; i < data.length; i += 4) data[i] = 255;
    return { width, height, data };
  } finally { w.ReleaseDC(null, dc); w.DeleteObject(b[0]); }
}

// 請檔案總管重新看一次這些資料夾
function nudge(dirs) {
  init();
  for (const d of dirs) w.SHChangeNotify(0x1000, 0x3005, d, null); // SHCNE_UPDATEDIR、SHCNF_PATHW | SHCNF_FLUSHNOWAIT
  return true;
}

module.exports = { state, setHidden, items, icon, nudge };
