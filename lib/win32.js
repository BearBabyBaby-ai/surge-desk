// Windows 底層呼叫（koffi）：格子固定在桌面層、偵測雙擊桌面空白處、貼上到原本的視窗。
// 非 Windows 或載入失敗時全部變成空函式，程式照常執行。
'use strict';

let api = null;

function load() {
  if (api !== null) return api;
  api = false;
  if (process.platform !== 'win32') return api;
  try {
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll');
    const POINT = koffi.struct('SD_POINT', { x: 'long', y: 'long' });
    api = {
      koffi,
      POINT,
      FindWindowW: user32.func('intptr __stdcall FindWindowW(str16 cls, str16 name)'),
      FindWindowExW: user32.func('intptr __stdcall FindWindowExW(intptr parent, intptr after, str16 cls, str16 name)'),
      SetWindowLongPtrW: user32.func('intptr __stdcall SetWindowLongPtrW(intptr hwnd, int idx, intptr val)'),
      SetWindowPos: user32.func('bool __stdcall SetWindowPos(intptr hwnd, intptr after, int x, int y, int cx, int cy, uint flags)'),
      GetAsyncKeyState: user32.func('short __stdcall GetAsyncKeyState(int vk)'),
      GetCursorPos: user32.func('bool __stdcall GetCursorPos(_Out_ SD_POINT *p)'),
      WindowFromPoint: user32.func('intptr __stdcall WindowFromPoint(SD_POINT p)'),
      GetClassNameW: user32.func('int __stdcall GetClassNameW(intptr hwnd, _Out_ void *buf, int max)'),
      GetParent: user32.func('intptr __stdcall GetParent(intptr hwnd)'),
      SendMessageW: user32.func('intptr __stdcall SendMessageW(intptr hwnd, uint msg, uintptr w, intptr l)'),
      GetDoubleClickTime: user32.func('uint __stdcall GetDoubleClickTime()'),
      GetSystemMetrics: user32.func('int __stdcall GetSystemMetrics(int idx)'),
      ReleaseCapture: user32.func('bool __stdcall ReleaseCapture()'),
      GetForegroundWindow: user32.func('intptr __stdcall GetForegroundWindow()'),
      SetForegroundWindow: user32.func('bool __stdcall SetForegroundWindow(intptr hwnd)'),
      keybd_event: user32.func('void __stdcall keybd_event(uint8 vk, uint8 scan, uint flags, uintptr extra)'),
      GetTopWindow: user32.func('intptr __stdcall GetTopWindow(intptr hwnd)'),
      GetWindow: user32.func('intptr __stdcall GetWindow(intptr hwnd, uint cmd)'),
      IsWindowVisible: user32.func('bool __stdcall IsWindowVisible(intptr hwnd)'),
      IsIconic: user32.func('bool __stdcall IsIconic(intptr hwnd)'),
      GetClipboardSequenceNumber: user32.func('uint32 __stdcall GetClipboardSequenceNumber()')
    };
  } catch (e) {
    console.error('win32 載入失敗', e);
    api = false;
  }
  return api;
}

function hwndOf(win) {
  const b = win.getNativeWindowHandle();
  return b.length >= 8 ? Number(b.readBigUInt64LE(0)) : b.readUInt32LE(0);
}

function className(a, hwnd) {
  if (!hwnd) return '';
  const buf = Buffer.alloc(512);
  const n = a.GetClassNameW(hwnd, buf, 255);
  return buf.toString('utf16le', 0, n * 2);
}

const HWND_BOTTOM = 1, HWND_TOPMOST = -1, HWND_NOTOPMOST = -2;
const SWP_NOSIZE = 0x0001, SWP_NOMOVE = 0x0002, SWP_NOACTIVATE = 0x0010;

function ownByDesktop(win) {
  const a = load();
  if (!a) return;
  const progman = a.FindWindowW('Progman', null);
  if (progman) a.SetWindowLongPtrW(hwndOf(win), -8, progman); // GWLP_HWNDPARENT
}
// 把視窗交給桌面（Progman）管理，平常放在其他視窗下面。
// 點工作列右下角（或 Win+D）回到桌面時，Windows 會把桌面本身拉到最上面、蓋住框框，所以要跟著放到桌面上面；
// 還原後桌面回到最底，框框也跟著回到其他視窗下面。
const pinned = new Map(); // 視窗 handle → BrowserWindow
let pinTimer = null;
const stat = { n: 0, ms: 0, up: 0, down: 0, f: 0 };
function place() { const t = performance.now(); place0(); stat.n++; stat.ms += performance.now() - t; }
function place0() {
  const a = load();
  if (!a) return;
  for (const [h, w] of pinned) if (w.isDestroyed()) pinned.delete(h);
  if (!pinned.size) return;
  try {
    const above = [], below = []; // 我們的視窗：在桌面上面、被桌面蓋住
    let host = 0, low = [];
    for (let h = a.GetTopWindow(0), n = 0; h && n < 5000; h = a.GetWindow(h, 2), n++) { // 由上往下
      if (pinned.has(h)) { if (a.IsWindowVisible(h)) (host ? below : above).push(h); continue; }
      if (host || !a.IsWindowVisible(h)) continue;
      const c = className(a, h);
      if (c === 'WorkerW' || c === 'Progman') host = h;
      else if (above.length && !a.IsIconic(h)) low = above.slice(); // 我們壓在別人的視窗上面
    }
    if (!host) return;
    const f = SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE;
    if (below.length) stat.up++; else if (low.length) stat.down++;
    if (below.length) for (const h of below) { a.SetWindowPos(h, HWND_TOPMOST, 0, 0, 0, 0, f); a.SetWindowPos(h, HWND_NOTOPMOST, 0, 0, 0, 0, f); }
    else for (const h of low) a.SetWindowPos(h, HWND_BOTTOM, 0, 0, 0, 0, f);
  } catch (e) { console.error('place', e); }
}
// 平常只看最前面的視窗有沒有換，換了才檢查上下順序（換完後再看一秒，等動畫跑完）；另外每兩秒保險看一次
let front = 0, recheck = 0, tickN = 0;
function watchFront() {
  const fg = foreground();
  if (fg !== front) { front = fg; recheck = 8; stat.f++; }
  if (recheck > 0) { recheck--; place(); } else if (++tickN % 16 === 0) place();
}
function pinToDesktop(win) {
  const a = load();
  if (!a) return;
  try {
    const h = hwndOf(win);
    ownByDesktop(win);
    a.SetWindowPos(h, HWND_BOTTOM, 0, 0, 0, 0, SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE);
    pinned.set(h, win);
    win.on('focus', () => setTimeout(place, 0));
    win.on('show', place);
    if (!pinTimer) pinTimer = setInterval(watchFront, 120);
  } catch (e) { console.error('pinToDesktop', e); }
}

// 偵測在桌面空白處雙擊滑鼠左鍵
function watchDesktopDoubleClick(cb) {
  const a = load();
  if (!a) return () => {};
  let down = false, last = null, timer = null;
  const dblTime = a.GetDoubleClickTime() || 500;
  const cx = a.GetSystemMetrics(36) || 4, cy = a.GetSystemMetrics(37) || 4;
  const tick = () => {
    let pressed;
    try { pressed = (a.GetAsyncKeyState(0x01) & 0x8000) !== 0; } catch (e) { return; }
    if (pressed && !down) {
      const pt = {};
      a.GetCursorPos(pt);
      const h = a.WindowFromPoint(pt);
      const cls = className(a, h);
      let listView = 0;
      let onDesktop = false;
      if (cls === 'SysListView32' && className(a, a.GetParent(h)) === 'SHELLDLL_DefView') { onDesktop = true; listView = h; }
      else if (cls === 'WorkerW' || cls === 'Progman' || cls === 'SHELLDLL_DefView') onDesktop = true;
      const now = Date.now();
      if (onDesktop && last && now - last.t <= dblTime && Math.abs(pt.x - last.x) <= cx * 2 && Math.abs(pt.y - last.y) <= cy * 2) {
        last = null;
        const lv = listView;
        setTimeout(() => {
          let sel = 0;
          try { if (lv) sel = Number(a.SendMessageW(lv, 0x1032, 0, 0)); } catch (e) {}
          if (sel === 0) cb();
        }, 140);
      } else {
        last = onDesktop ? { t: now, x: pt.x, y: pt.y } : null;
      }
    }
    down = pressed;
  };
  timer = setInterval(tick, 25);
  return () => clearInterval(timer);
}

// 按右鍵後視窗會一直抓著滑鼠，要等跳出選單才放開；沒跳選單時下一下會點到原本的視窗，所以自己放開
function releaseMouse() {
  const a = load();
  if (a) try { a.ReleaseCapture(); } catch (e) {}
}

function foreground() {
  const a = load();
  if (!a) return 0;
  try { return a.GetForegroundWindow(); } catch (e) { return 0; }
}

// 回到原本的視窗並送出 Ctrl+V
function pasteTo(hwnd) {
  const a = load();
  if (!a) return false;
  try {
    if (hwnd) {
      a.keybd_event(0x12, 0, 0, 0); a.keybd_event(0x12, 0, 2, 0); // Alt 解除前景鎖定
      a.SetForegroundWindow(hwnd);
    }
    setTimeout(() => {
      a.keybd_event(0x11, 0, 0, 0);
      a.keybd_event(0x56, 0, 0, 0);
      a.keybd_event(0x56, 0, 2, 0);
      a.keybd_event(0x11, 0, 2, 0);
    }, 120);
    return true;
  } catch (e) { return false; }
}

function clipSeq() {
  const a = load();
  if (!a) return -1;
  try { return a.GetClipboardSequenceNumber(); } catch (e) { return -1; }
}

module.exports = { stat, releaseMouse, ownByDesktop, clipSeq, pinToDesktop, watchDesktopDoubleClick, foreground, pasteTo, available: () => !!load() };
