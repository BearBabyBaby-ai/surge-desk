// Surge 桌面：桌面收納格子、Alt+D 全磁碟搜尋、Alt+V 剪貼簿、桌面小工具
'use strict';
const { app, BrowserWindow, ipcMain, screen, globalShortcut, Tray, Menu, shell, clipboard, nativeImage, dialog, safeStorage, net, powerMonitor } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { Worker } = require('worker_threads');
const Store = require('./lib/store');
const win32 = require('./lib/win32');
const newfile = require('./lib/newfile');
const calendar = require('./lib/calendar');
const tools = require('./lib/tools');
const quote = require('./lib/quote');
const fileops = require('./lib/fileops');
const weather = require('./lib/weather');
const warn = require('./lib/warn');
app.commandLine.appendSwitch('lang', 'zh-TW'); // 日期欄位用年/月/日
const { WebOS, zh } = require('./lib/webos');
const todoparse = require('./lib/todoparse');
const id3 = require('./lib/id3');
const ocr = require('./lib/ocr');
const { collect } = require('./lib/collect');
const { CATS, categoryOf } = require('./lib/category');
const layout = require('./lib/layout');
const desktop = require('./lib/desktop');
const U = require('./lib/updater');

// 解除安裝時呼叫：桌面圖示如果是我們隱藏的就恢復，然後結束，不開任何視窗
if (process.argv.includes('--restore-icons')) {
  setTimeout(() => process.kill(process.pid), 8000);
  try {
    const st = new Store(app.getPath('userData'));
    if (st.get('iconsHiddenByUs')) { require('./lib/shellview').setHidden(false); st.set('iconsHiddenByUs', false); st.flush(); }
  } catch (e) { console.error('還原桌面圖示失敗', e); }
  app.exit(0); process.exit(0);
}

if (!app.requestSingleInstanceLock({ argv: process.argv })) { app.quit(); process.exit(0); }

const page = (file) => path.join(U.dir(), file); // 畫面檔位置：有線上更新過就用更新檔，沒有就用內建
const PRELOAD = path.join(__dirname, 'preload.js');
let store;
const fenceWins = new Map();
let capsuleWin = null, sideWin = null, panelWin = null, searchWin = null, clipWin = null, viewWin = null, playerWin = null, musicWin = null, settingsWin = null, tray = null;
let quitting = false;

const WIDGETS = ['todo', 'weather', 'music', 'memo', 'lunar'];
const COLORS = ['g', 'o', 'p', 'c', 'b', 'l', 'r', 'k', 'y'];
const COLOR_NAME = { g: '綠', o: '橘', p: '紫', c: '青', b: '棕', l: '黃綠', r: '紅', k: '灰', y: '黃' };

// ───── 共用 ─────
const wa = () => screen.getPrimaryDisplay().workArea;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function broadcast(ch, data) {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(ch, data);
}
function baseWin(opts) {
  return new BrowserWindow({
    frame: false, transparent: true, resizable: false, skipTaskbar: true, show: false, hasShadow: false,
    fullscreenable: false, maximizable: false, minimizable: false,
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, spellcheck: false },
    ...opts
  });
}

// ───── 收納格子 ─────
// 1.0.1 以前自動建立的五個格子，升級時用來認出沒改過的
function oldDefaults() {
  return [
    { name: '文件', folder: app.getPath('documents'), color: 'b' },
    { name: '圖片', folder: app.getPath('pictures'), color: 'g' },
    { name: '下載', folder: app.getPath('downloads'), color: 'o' },
    { name: '音樂', folder: app.getPath('music'), color: 'p' },
    scatter()
  ];
}
const scatter = () => ({ name: '桌面散檔', folder: path.join(app.getPath('home'), '桌面散檔'), color: 'r', collect: true });
// 升級一次：沒改過的預設格子只從畫面移除（資料夾和檔案不動），改過或自己新增的保留；分類格子重新整理
function migrate() {
  if (store.get('deskV2')) return;
  const same = (a, b) => path.resolve(a || '').toLowerCase() === path.resolve(b || '').toLowerCase();
  const old = oldDefaults();
  store.set('fences', store.get('fences', []).filter((f) => !f.cat && !old.some((o) => o.name === f.name && o.color === f.color && same(o.folder, f.folder))));
  store.set('deskV2', true);
}

function fenceSize() {
  const a = wa();
  return { w: Math.round(clamp(a.width * 0.19, 260, 400)), h: Math.round(clamp((a.height - 110) / 2 - 16, 230, 440)) };
}

// 格子可用範圍：避開膠囊條（看它實際位置）與右側常駐小工具
function fenceArea() {
  const a = wa();
  const all = { x: a.x + 24, y: a.y + 16, width: a.width - sideWidth() - 80, height: a.height - 32 };
  const c = capSpot;
  if (!c || !layout.overlap(c, all)) return all;
  const right = all.x + all.width, bottom = all.y + all.height, g = 6;
  const parts = [ // 膠囊條放在哪裡，就用它旁邊最大的那一塊
    { ...all, y: c.y + c.height + g, height: bottom - c.y - c.height - g },
    { ...all, height: c.y - g - all.y },
    { ...all, width: c.x - g - all.x },
    { ...all, x: c.x + c.width + g, width: right - c.x - c.width - g }
  ];
  return parts.reduce((x, y) => (Math.min(y.width, y.height) > 0 && y.width * y.height > x.width * x.height ? y : x));
}
const MIN_FENCE = { w: 160, h: 120 }; // 自動排列時最小縮到這樣
const MINI = { w: 220, h: 58 }; // 縮小後的大小
const MIN_DRAG = { w: 220, h: 160 }; // 手動縮放的最小尺寸
const areaOf = (b) => screen.getDisplayMatching(b).workArea; // 格子所在的那個螢幕
function setR(f, b) {
  const a = wa();
  f.r = { x: (b.x - a.x) / a.width, y: (b.y - a.y) / a.height, w: b.width / a.width, h: b.height / a.height };
}

// 重新排列只動沒縮小的；縮小的留在原處
function arrange(all) {
  const fences = all.filter((f) => !f.min), c = cells(fences, all.length - fences.length);
  fences.forEach((f, i) => setR(f, c[i]));
}
// 分類格子依項目多寡決定高度；寬高都照目前螢幕算
function needH(f, w) {
  if (!f.cat) return fenceSize().h;
  const cols = Math.max(1, Math.floor((w - 31) / 82)); // 對應 fence.html 的圖示大小與間距
  return 82 + Math.max(1, Math.ceil(itemsOf(f.cat).length / cols)) * 92;
}
// minis：縮小的有幾個，下方留位置給它們
function cells(fences, minis = 0) {
  const fit = () => { const a = fenceArea(); if (minis) a.height -= Math.ceil(minis / Math.max(1, Math.floor((a.width + 8) / (MINI.w + 8)))) * (MINI.h + 8); return layout.pack(fences.map((f) => (w) => needH(f, w)), a, 207, 400, MIN_FENCE.h, 10) || layout.grid(fences.length, a, fenceSize(), MIN_FENCE, 16); };
  let c = fit();
  if (!c && store.get('capR')) { store.set('capR', null); placeCapsule(); c = fit(); } // 膠囊條擋到格子排不下，就讓它回上方中間
  return c;
}

// 不能壓到的框框：其他格子、上方膠囊條、右側常駐小工具
function obstacles(exceptId) {
  const out = bars();
  for (const [id, w] of fenceWins) if (id !== exceptId && !w.isDestroyed()) out.push(spot.get(id) || w.getBounds());
  return out;
}
function bars() {
  const out = [];
  if (capSpot) out.push(capSpot);
  const side = sideBounds();
  if (side) out.push(side);
  return out;
}

// 依序決定每個格子的位置，重疊的移到最近的空位；有格子放不下就全部排成格狀
function resolved(all) {
  const fences = all.filter((f) => !f.min), minis = all.filter((f) => f.min);
  let done = bars(), m = new Map();
  for (const f of fences) {
    const b = boundsOf(f);
    const p = layout.nearestFree(b, done, areaOf(b));
    if (!p) {
      const c = cells(fences, minis.length);
      m = new Map(fences.map((x, i) => [x.id, c[i]]));
      done = [...bars(), ...c];
      break;
    }
    done.push(p); m.set(f.id, p);
  }
  for (const f of minis) {
    const b = boundsOf(f), p = layout.nearestFree(b, done, areaOf(b)) || b;
    done.push(p); m.set(f.id, p);
  }
  return m;
}

// 替新格子找空位；標準大小放不下就縮小；都放不下回傳 false
function placeNew(f, placed) {
  const area = fenceArea(), s = fenceSize();
  for (const k of [1, 0.85, 0.7, 0]) {
    const width = Math.round(Math.max(MIN_FENCE.w, s.w * k)), height = Math.round(Math.max(MIN_FENCE.h, Math.min(s.h, needH(f, width)) * k));
    const p = layout.nearestFree({ x: area.x, y: area.y, width, height }, placed, area);
    if (p) { setR(f, p); placed.push(p); return true; }
  }
  return false;
}

function boundsOf(f) {
  const a = wa();
  if (f.min) {
    const b = { x: Math.round(a.x + f.m.x * a.width), y: Math.round(a.y + f.m.y * a.height), width: Math.min(MINI.w, Math.round(f.r.w * a.width)), height: MINI.h }, s = areaOf(b); // 不比原本寬，才不會壓到隔壁
    return { ...b, x: clamp(b.x, s.x, s.x + s.width - b.width), y: clamp(b.y, s.y, s.y + s.height - b.height) };
  }
  const r = f.r || { x: 0.02, y: 0.1, w: 0.19, h: 0.4 };
  const b = { x: Math.round(a.x + r.x * a.width), y: Math.round(a.y + r.y * a.height), width: Math.round(r.w * a.width), height: Math.round(r.h * a.height) };
  const s = areaOf(b), width = Math.min(b.width, s.width), height = Math.min(b.height, s.height);
  return { x: clamp(b.x, s.x, s.x + s.width - width), y: clamp(b.y, s.y, s.y + s.height - height), width, height };
}

function saveBounds(id, b) {
  const fences = store.get('fences', []);
  const f = fences.find((x) => x.id === id);
  if (!f) return;
  if (f.min) setM(f, b); else setR(f, b); // 縮小時只記縮小的位置，原本的位置和大小不動
  store.set('fences', fences);
}
function setM(f, b) { const a = wa(); f.m = { x: (b.x - a.x) / a.width, y: (b.y - a.y) / a.height }; }

// 縮小：只剩標題，可拖到任何空位。放大：回到原本的位置和大小，被佔住的話由別的框框讓開
function minFence(id, on) {
  const fences = store.get('fences', []), f = fences.find((x) => x.id === id), cur = spot.get(id);
  if (!f || !cur || !!f.min === !!on) return;
  if (on) {
    setR(f, cur); setM(f, cur); f.min = true;
    putFence(id, boundsOf(f));
  } else {
    f.min = false;
    const want = boundsOf(f), home = layout.nearestFree(want, bars(), areaOf(want)) || want;
    const rest = fences.filter((x) => x !== f && spot.has(x.id)), done = [...bars(), home];
    const hit = rest.filter((x) => layout.overlap(spot.get(x.id), home));
    for (const x of rest) if (!hit.includes(x)) done.push(spot.get(x.id));
    for (const x of hit.sort((p, q) => !!p.min - !!q.min)) {
      const b = spot.get(x.id);
      let p = null;
      for (const k of x.min ? [1] : [1, 0.85, 0.7, 0]) {
        p = p || layout.nearestFree({ ...b, width: Math.round(Math.max(Math.min(b.width, MIN_FENCE.w), b.width * k)), height: Math.round(Math.max(Math.min(b.height, MIN_FENCE.h), b.height * k)) }, done, areaOf(b));
      }
      if (!p) { // 真的沒有空位：這一格先縮小，它原本的位置一樣記著
        if (!x.min) { setR(x, b); x.min = true; setM(x, b); }
        const s = boundsOf(x);
        p = layout.nearestFree(s, done, areaOf(s));
        if (!p) { // 螢幕太小，連縮小都沒位置：全部打開重新排列
          for (const y of fences) y.min = false;
          arrange(fences); store.set('fences', fences); layoutFences();
          for (const y of fences) sendChanged(y.id);
          return;
        }
        setM(x, p);
      } else if (x.min) setM(x, p); else setR(x, p);
      done.push(p); putFence(x.id, p);
    }
    setR(f, home); putFence(id, home);
  }
  store.set('fences', fences);
  for (const w of fenceWins.values()) if (!w.isDestroyed()) w.webContents.send('fence:changed');
}
function dragFence(id, ox, oy) {
  const w = fenceWins.get(id), s = spot.get(id);
  if (!w || w.isDestroyed() || !s) return;
  const c = screen.getCursorScreenPoint();
  w.setBounds({ x: Math.round(c.x - ox), y: Math.round(c.y - oy), width: s.width, height: s.height });
}

// 格子目前確定的位置（沒有重疊的）
const spot = new Map();
function putFence(id, b) {
  spot.set(id, b);
  const w = fenceWins.get(id);
  if (!w || w.isDestroyed()) return;
  const c = w.getBounds();
  if (c.x !== b.x || c.y !== b.y || c.width !== b.width || c.height !== b.height) w.setBounds(b);
}

// 拖曳放開後：壓到別的框框就移到最近的空位，沒有空位就回到原本的位置
function settle(id) {
  const win = fenceWins.get(id);
  if (!win || win.isDestroyed()) return;
  const c = win.getBounds(), s = spot.get(id) || c, b = { x: c.x, y: c.y, width: s.width, height: s.height }; // 大小照記住的，螢幕縮放的進位才不會越拖越大
  const p = layout.nearestFree(b, obstacles(id), areaOf(b)) || s;
  putFence(id, p);
  saveBounds(id, p);
}

const watchers = new Map();
function watchFence(f) {
  unwatchFence(f.id);
  if (f.cat) return; // 分類格子由 refreshDesk 統一更新
  const list = [];
  let t = null;
  const changed = () => {
    clearTimeout(t);
    t = setTimeout(() => { const win = fenceWins.get(f.id); if (win && !win.isDestroyed()) win.webContents.send('fence:changed'); }, 400);
  };
  for (const dir of f.quote ? (quoteAt ? (quoteAt.more || [quoteAt]).map((m) => m.dir) : []) : [f.folder]) {
    try {
      if (!f.quote) fs.mkdirSync(dir, { recursive: true });
      const w = fs.watch(dir, { recursive: !!f.quote && process.platform === 'win32' }, f.quote ? () => { clearTimeout(t); t = setTimeout(() => checkQuote(true), 800); } : changed);
      w.on('error', () => {});
      list.push(w);
    } catch (e) {}
  }
  watchers.set(f.id, list);
}
function unwatchFence(id) { for (const w of watchers.get(id) || []) { try { w.close(); } catch (e) {} } watchers.delete(id); }

function createFence(f, b) {
  spot.set(f.id, b);
  const win = baseWin({ ...b });
  win.setBounds(b); // 螢幕有縮放時，新視窗會比指定的大一點，再設一次才準
  win.loadFile(page('fence.html'), { query: { id: f.id } });
  win.once('ready-to-show', () => { win.showInactive(); win32.pinToDesktop(win); });
  // Windows 的右鍵只會傳到視窗、不會傳到畫面裡，所以把滑鼠位置交給 fence.js 看是按在圖示還是框框
  win.on('system-context-menu', (e) => { e.preventDefault(); win32.releaseMouse(); const p = screen.getCursorScreenPoint(), b = win.getBounds(); win.webContents.send('fence:ctx', [p.x - b.x, p.y - b.y]); });
  win.on('close', (e) => { if (f.cat && !quitting && !dropping.has(f.id)) e.preventDefault(); }); // 桌面圖示在裡面，不讓 Alt+F4 關掉
  win.webContents.on('render-process-gone', () => { shown.delete(f.id); showIcons(); if (!quitting) setTimeout(() => { if (!win.isDestroyed()) win.reload(); }, 1000); });
  win.on('closed', () => { shown.delete(f.id); dropping.delete(f.id); if (fenceWins.get(f.id) !== win) return; fenceWins.delete(f.id); spot.delete(f.id); unwatchFence(f.id); });
  fenceWins.set(f.id, win);
  watchFence(f);
}

function layoutFences() {
  const fences = store.get('fences', []), at = resolved(fences);
  for (const f of fences) putFence(f.id, at.get(f.id));
}
function layoutAll() {
  placeSide(); placeCapsule();
  layoutFences();
}

function iconCache() { if (!iconCache.m) iconCache.m = new Map(); return iconCache.m; }
const FOLDER_ICON = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path d="M4 12a4 4 0 0 1 4-4h11l5 5h16a4 4 0 0 1 4 4v19a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" fill="#f2b632"/><path d="M4 19h40v17a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" fill="#ffd66b"/></svg>').toString('base64');
async function fileIcon(p, large) {
  const sys = p.startsWith('::');
  const ext = path.extname(p).toLowerCase();
  let isDir = false;
  if (!sys) try { isDir = (await fs.promises.stat(p)).isDirectory(); } catch (e) {}
  const perFile = sys || isDir || ['.exe', '.lnk', '.ico', '.url', '.appref-ms'].includes(ext);
  const key = (large ? 'L' : 'N') + (perFile ? p : ext);
  const c = iconCache();
  if (c.has(key) && !sys) return c.get(key); // 資源回收筒的圖示會變，每次重讀
  let url = null;
  if (desktop.ok && (large || isDir || sys)) {
    try { const i = await desktop.icon(p, 96); url = nativeImage.createFromBitmap(Buffer.from(i.data), { width: i.width, height: i.height }).toDataURL(); } catch (e) {}
  }
  if (!url && (isDir || sys)) return FOLDER_ICON; // getFileIcon 對資料夾會給磁碟機圖案，不能用
  if (!url) { try { url = (await app.getFileIcon(p, { size: large ? 'large' : 'normal' })).toDataURL(); } catch (e) { return null; } }
  c.set(key, url);
  return url;
}

// 圖片縮圖（大圖示以上、並排、內容用），只放記憶體
const thumbs = new Map();
async function fileThumb(p, mtime) {
  if (!/\.(jpe?g|png|gif|bmp|webp|heic|tiff?)$/i.test(p)) return null;
  const k = p + '|' + mtime;
  if (thumbs.has(k)) return thumbs.get(k);
  let u = null;
  try { const i = await nativeImage.createThumbnailFromPath(p, { width: 256, height: 256 }); if (!i.isEmpty()) u = i.toDataURL(); } catch (e) {}
  if (thumbs.size >= 300) thumbs.delete(thumbs.keys().next().value);
  thumbs.set(k, u);
  return u;
}
// 框框的檢視、排序（名稱同 Surge）；沒設定就是中圖示、自己拖的順序
const VIEWS = [['xl', '超大圖示'], ['lg', '大圖示'], ['md', '中圖示'], ['sm', '小圖示'], ['list', '清單'], ['detail', '詳細資料'], ['tiles', '並排'], ['content', '內容']];
const SORTS = [['', '自訂（拖曳的順序）'], ['name', '名稱'], ['time', '修改日期'], ['type', '類型'], ['size', '大小']];
function setFence(id, fn, view) {
  const fences = store.get('fences', []), f = fences.find((x) => x.id === id);
  if (!f) return;
  fn(f); store.set('fences', fences); remember(f);
  const w = fenceWins.get(id);
  if (view && w && !w.isDestroyed()) w.webContents.send('fence:view', view); else sendChanged(id);
}
const viewItems = (f) => VIEWS.map(([k, n]) => ({ label: n, type: 'radio', checked: (f.view || 'md') === k, click: () => setFence(f.id, (x) => { x.view = k; }, k) }));
function sortItems(f) {
  const s = f.sort || {};
  return [...SORTS.filter(([k]) => k || !f.quote).map(([k, n]) => ({ label: n, type: 'radio', checked: (s.by || '') === k, click: () => setFence(f.id, (x) => { x.sort = k ? { by: k, desc: s.by === k ? !!s.desc : k === 'time' || k === 'size' } : null; }) })),
    { type: 'separator' },
    ...[[false, '遞增'], [true, '遞減']].map(([d, n]) => ({ label: n, type: 'radio', enabled: !!s.by, checked: !!s.by && !!s.desc === d, click: () => setFence(f.id, (x) => { if (x.sort) x.sort.desc = d; }) }))];
}
const typeOf = (x) => (x.sys ? '' : x.isDir ? '' : path.extname(x.path).toLowerCase());
function sorter(s) {
  const nm = (a, b) => a.name.localeCompare(b.name, 'zh-Hant', { numeric: true }), k = s.desc ? -1 : 1;
  const by = { name: nm, time: (a, b) => a.mtime - b.mtime, type: (a, b) => typeOf(a).localeCompare(typeOf(b)), size: (a, b) => a.size - b.size }[s.by] || nm;
  return (a, b) => (!!b.sys - !!a.sys) || (b.isDir - a.isDir) || k * by(a, b) || nm(a, b); // 系統圖示、資料夾固定在前面
}

// sel：框框裡選到的圖示
// 框框右鍵「新增」：清單跟 Windows 桌面右鍵的一樣，建好就停在改名，留在按右鍵的那個框框
let newKinds = null;
async function readKinds() {
  const l = newfile.kinds();
  for (const k of l) { try { k.icon = (await app.getFileIcon('x' + k.ext, { size: 'small' })); } catch (e) {} }
  return l;
}
function newMenu(id, list) {
  const go = (kind) => () => newItem(id, kind);
  return [
    { label: '資料夾', click: go('dir') },
    { label: '捷徑', visible: process.platform === 'win32', click: go('lnk') },
    { type: 'separator' },
    ...list.map((k) => ({ label: k.label.replace(/&/g, '&&'), icon: k.icon && !k.icon.isEmpty() ? k.icon : undefined, click: go(k) }))
  ];
}
async function newItem(id, kind) {
  let f = store.get('fences', []).find((x) => x.id === id);
  if (!f || f.quote) return;
  const dir = f.cat ? app.getPath('desktop') : f.folder;
  let made = [];
  try { made = kind === 'lnk' ? await newfile.shortcut(dir) : [await newfile.create(dir, kind)]; } catch (e) { return failBox('沒有新增', [whyNot(e)]); }
  f = store.get('fences', []).find((x) => x.id === id);
  if (!made.length || !f) return;
  if (f.cat) { const m = store.get('placed', {}); for (const p of made) m[p] = f.cat; store.set('placed', m); }
  editOrder((o) => { const k = orderKey(f); if (o[k]) o[k] = [...o[k].filter((p) => !made.includes(p)), ...made]; });
  if (f.min) minFence(id, false);
  const w = fenceWins.get(id);
  if (kind !== 'lnk' && w && !w.isDestroyed()) { w.focus(); w.webContents.send('file:new', made[0]); }
  await refreshSoon();
  sendChanged(id);
}
async function fenceMenu(win, id, sel = []) {
  const fresh = readKinds().then((l) => (newKinds = l), () => newKinds || []); // 先用上次的，背景重讀
  const kinds = newKinds || await fresh;
  if (win.isDestroyed()) return;
  const picked = sel.filter((p) => !p.startsWith('::'));
  const fences = store.get('fences', []);
  const f = fences.find((x) => x.id === id);
  if (!f) return;
  const upd = (fn) => { fn(f); store.set('fences', fences); win.webContents.send('fence:changed'); };
  Menu.buildFromTemplate([
    { label: f.min ? '放大' : '縮小', click: () => minFence(id, !f.min) },
    { label: '檢視', submenu: viewItems(f) },
    { label: '排序', submenu: sortItems(f) },
    { label: '新增', visible: !f.quote, submenu: newMenu(id, kinds) },
    ...(f.quote ? [{ label: '重新讀取', click: () => checkQuote(true) }] : []),
    { label: picked.length > 1 ? `複製 ${picked.length} 個` : picked.length ? '複製' : '複製（先點選圖示）', enabled: picked.length > 0, click: () => fileops.toClipboard(picked, false) },
    { visible: !f.quote, label: picked.length ? '移除' + (picked.length > 1 ? ` ${picked.length} 個` : '') + '（到資源回收筒）' : '移除（先點選圖示）', enabled: picked.length > 0, click: () => deleteItems(picked) },
    { label: '重新命名', click: () => win.webContents.send('fence:rename') },
    { label: '顏色', submenu: [...COLORS.map((c) => ({ label: COLOR_NAME[c], type: 'radio', checked: !f.tint && f.color === c, click: () => upd((x) => { x.color = c; delete x.tint; remember(x); }) })), { type: 'separator' }, { label: '自訂…', type: 'checkbox', checked: !!f.tint, enabled: !f.min, click: () => win.webContents.send('fence:color') }] },
    { label: f.cat ? '開啟桌面資料夾' : '開啟對應資料夾', click: () => shell.openPath(f.cat ? app.getPath('desktop') : f.folder) },
    { label: '更換對應資料夾…', visible: !f.cat && !f.quote, click: async () => {
      const r = await dialog.showOpenDialog({ properties: ['openDirectory'], defaultPath: f.folder });
      if (!r.canceled && r.filePaths[0]) { upd((x) => { x.folder = r.filePaths[0]; }); watchFence(f); }
    } },
    { type: 'separator' },
    { label: '一鍵收納（桌面同類型放同一格）', click: tidy },
    { label: '移除這個框框（圖示回到原本的分類，檔案不動）', visible: !!f.own, click: () => dropOwn(f) },
    { label: '不顯示報價（資料夾和檔案不動）', visible: !!f.quote, click: () => { store.set('quoteOff', true); checkQuote(); } },
    { label: '移除這個格子（資料夾和檔案不動）', visible: !f.cat && !f.quote, click: () => {
      store.set('fences', fences.filter((x) => x.id !== id));
      win.close();
    } }
  ]).popup({ window: win });
}

// 新增空框框：桌面圖示自己拖進來，檔案留在桌面（own：自己新增的，空的也留著）
const naming = new Set();
function addFence() {
  const fences = store.get('fences', []);
  const used = new Set(fences.map((f) => f.color)), names = new Set(fences.map((f) => f.name));
  let name = '新框框';
  for (let i = 2; names.has(name); i++) name = '新框框 ' + i;
  const id = uid();
  naming.add(id); // 畫好後直接讓使用者取名字
  addAndPlace(fences, [{ id, name, cat: 'own-' + id, own: true, color: COLORS.find((c) => !used.has(c)) || 'k' }]);
}
// 移除自己新增的框框：裡面的圖示回到原本的分類，檔案不動
async function dropOwn(f) {
  store.set('fences', store.get('fences', []).filter((x) => x.id !== f.id));
  const m = store.get('placed', {});
  for (const p of Object.keys(m)) if (m[p] === f.cat) delete m[p];
  store.set('placed', m);
  editOrder((o) => { delete o[f.cat]; });
  catRev.delete(f.cat);
  dropping.add(f.id);
  const w = fenceWins.get(f.id);
  if (w && !w.isDestroyed()) w.close();
  await refreshSoon();
}

// 把新格子放進空位，原有的格子不動；空位不夠、或原本一格都沒有，就全部重新排列
function addAndPlace(fences, added) {
  const placed = [...resolved(fences).values(), ...bars()];
  const ok = (fences.length || added.every((f) => f.r)) && added.every((f) => {
    if (f.min) return true; // 位置由 resolved 決定
    const b = f.r && boundsOf(f), p = b && layout.nearestFree(b, placed, areaOf(b)); // 以前擺過的位置優先
    if (!p) return placeNew(f, placed);
    setR(f, p); placed.push(p);
    return true;
  });
  fences.push(...added);
  if (!ok) arrange(fences);
  store.set('fences', fences);
  const at = resolved(fences);
  for (const f of added) createFence(f, at.get(f.id));
  layoutFences();
}

// ───── 桌面圖示收進格子 ─────
// 清單直接跟檔案總管要（桌面真正顯示的項目，含資源回收筒等系統圖示）。檔案留在桌面資料夾，不搬、不刪，
// 只有確定每個圖示都已經顯示在格子裡，才隱藏桌面原本的圖示。
const skipName = (n) => /^(desktop\.ini|thumbs\.db)$/i.test(n);
let desk = null; // { real: 清單來自檔案總管, items }
const catRev = new Map(), shown = new Map(), dropping = new Set();
const catKeys = () => [...CATS.map((c) => c.key), ...store.get('fences', []).filter((f) => f.own).map((f) => f.cat)];
const itemsOf = (cat) => (desk ? desk.items.filter((i) => i.cat === cat) : []);

async function readFolder(dir) {
  const ents = await fs.promises.readdir(dir, { withFileTypes: true });
  return ents.filter((d) => !skipName(d.name) && !d.name.startsWith('~$') && !d.name.startsWith('.')).map((d) => ({ name: d.name, path: path.join(dir, d.name), isDir: d.isDirectory() }));
}
function deskDirs() {
  const list = [app.getPath('desktop')];
  const pub = process.env.PUBLIC && path.join(process.env.PUBLIC, 'Desktop');
  if (pub && fs.existsSync(pub)) list.push(pub);
  return list;
}
// 檔案已經在桌面資料夾、檔案總管卻漏了沒顯示：請它重新整理一次（隱藏檔本來就不顯示，所以同一批最多請三次）
let missed = { key: '', n: 0 };
function nudge(files, list) {
  const now = new Set(list.map((i) => i.path.toLowerCase())), key = files.map((f) => f.path).filter((p) => !now.has(p.toLowerCase())).sort().join('|');
  if (key !== missed.key) missed = { key, n: 0 };
  if (!key || missed.n >= 3) return;
  missed.n++;
  desktop.nudge(deskDirs()).then(() => setTimeout(refreshSoon, 1500), () => {});
}
async function readDesk() {
  let files = null;
  for (const d of deskDirs()) { try { files = (files || []).concat(await readFolder(d)); } catch (e) {} }
  if (desktop.ok) {
    try {
      let list = await desktop.items();
      // 檔案總管重新整理的瞬間會是空的或不完整；原本有的項目不見了、檔案卻還在，就等一下再讀
      const partial = () => {
        if (!list.length) return !!(files && files.length);
        const now = new Set(list.map((i) => i.path));
        return !!(desk && desk.real && desk.items.some((i) => !now.has(i.path) && (i.sys || fs.existsSync(i.path))));
      };
      for (let i = 0; i < 4 && partial(); i++) { await new Promise((ok) => setTimeout(ok, 400)); list = await desktop.items(); }
      if (!list.length && files && files.length) return null; // 檔案總管正在重新整理，等下一次
      if (files) nudge(files, list);
      const items = [];
      for (const i of list) {
        if (!i.sys && skipName(path.basename(i.path))) continue;
        let isDir = i.folder;
        if (!i.sys) try { isDir = (await fs.promises.stat(i.path)).isDirectory(); } catch (e) { if (e.code === 'ENOENT') continue; isDir = i.folder && !path.extname(i.path); }
        items.push({ name: i.name, path: i.path, isDir: isDir && !i.sys, sys: i.sys, cat: i.sys ? 'app' : categoryOf(i.path, isDir) });
      }
      return { real: true, items };
    } catch (e) { console.error('桌面清單', e.message); if (desk && desk.real) return null; }
  }
  return files && { real: false, items: files.map((i) => ({ ...i, sys: false, name: i.isDir ? i.name : i.name.replace(/\.(lnk|url)$/i, ''), cat: categoryOf(i.name, i.isDir) })) };
}

function remember(f) {
  if (!f.cat || f.own) return;
  const m = store.get('catMemo', {});
  m[f.cat] = { name: f.name, color: f.color, r: f.r, min: f.min, m: f.m, tint: f.tint };
  store.set('catMemo', m);
}
// 依桌面現況增減分類格子：新類型自動多一格，空的收掉（名稱、顏色、位置會記住）
function syncFences() {
  const have = new Set(desk.items.map((i) => i.cat));
  const all = store.get('fences', []);
  const fences = all.filter((f) => !f.cat || f.own || have.has(f.cat));
  for (const f of all) if (!fences.includes(f)) { remember(f); dropping.add(f.id); const w = fenceWins.get(f.id); if (w && !w.isDestroyed()) w.close(); }
  const memo = store.get('catMemo', {});
  const added = CATS.filter((c) => have.has(c.key) && !fences.some((f) => f.cat === c.key))
    .map((c) => ({ name: '桌面・' + c.name, color: c.color, ...memo[c.key], id: uid(), cat: c.key }));
  if (added.length) addAndPlace(fences, added);
  else if (fences.length !== all.length) store.set('fences', fences);
}

let refreshing = null;
// 使用者自己放到別的分類框框的項目：固定在那一格（只記位置，檔案留在桌面）
function applyPlaced() {
  const m = store.get('placed', {});
  if (!Object.keys(m).length) return;
  const keys = new Set(catKeys());
  for (const i of desk.items) if (keys.has(m[i.path])) i.cat = m[i.path];
  if (desk.real) { // 檔案已經不在桌面的就不用記了
    const now = new Set(desk.items.map((i) => i.path)), gone = Object.keys(m).filter((p) => !now.has(p) && !fs.existsSync(p));
    if (gone.length) { for (const p of gone) delete m[p]; store.set('placed', m); }
  }
}
const orderKey = (f) => f.cat || f.id;
function editOrder(fn) { const m = store.get('order', {}); fn(m); store.set('order', m); }
function swapPath(a, b) { // 檔案換了位置或名字，記住的位置跟著換
  const mf = store.get('musicFiles', []);
  if (mf.includes(a)) { store.set('musicFiles', mf.map((p) => (p === a ? b : p))); scanMusic(); broadcast('music:tracks'); }
  const m = store.get('placed', {});
  if (m[a]) { m[b] = m[a]; delete m[a]; store.set('placed', m); }
  editOrder((o) => { for (const k of Object.keys(o)) o[k] = o[k].map((p) => (p === a ? b : p)); });
}
const failBox = (t, l) => { if (l.length) dialog.showMessageBox({ type: 'warning', title: 'Surge 桌面', message: t, detail: l.slice(0, 8).join('\n') + (l.length > 8 ? `\n…共 ${l.length} 個` : ''), buttons: ['知道了'], noLink: true }); };
const whyNot = (e) => (['EPERM', 'EACCES', 'EBUSY'].includes(e.code) ? '正在使用中，或沒有權限' : e.code === 'ENOENT' ? '找不到檔案' : /[一-鿿]/.test(e.message) ? e.message : '沒有成功');
const sendChanged = (id) => { const w = fenceWins.get(id); if (w && !w.isDestroyed()) w.webContents.send('fence:changed'); };
// 把項目放到某一格；before：排在哪一個前面（空的＝最後）
async function moveItems(paths, toId, before, all) {
  const to = store.get('fences', []).find((f) => f.id === toId);
  if (!to || to.quote) return; // 報價只讀
  if (to.sort && all) { // 有排序的框框：在自己框裡拖＝改成自訂順序；從別處拖來就照排序放
    if (paths.every((p) => all.includes(p))) { const fs2 = store.get('fences', []); fs2.find((f) => f.id === toId).sort = null; store.set('fences', fs2); remember(fs2.find((f) => f.id === toId)); } else all = before = undefined;
  }
  const bad = [], put = [], dirs = deskDirs().map(fileops.norm);
  const trash = (p) => shell.trashItem(p);
  for (const p of paths) {
    try {
      const sys = p.startsWith('::'), onDesk = sys || dirs.includes(fileops.norm(path.dirname(p)));
      if (to.cat) {
        const n = onDesk ? p : await fileops.move(p, app.getPath('desktop'), trash);
        if (n !== p) swapPath(p, n);
        const m = store.get('placed', {}); m[n] = to.cat; store.set('placed', m);
        put.push(n);
      } else {
        if (sys) throw new Error('系統圖示只能放在分類框框');
        const n = await fileops.move(p, to.folder, trash);
        if (n !== p) swapPath(p, n);
        put.push(n);
      }
    } catch (e) { bad.push(path.basename(p).replace(/^::.*/, '系統圖示') + '：' + whyNot(e)); }
  }
  if (put.length) editOrder((o) => {
    for (const k of Object.keys(o)) o[k] = o[k].filter((p) => !put.includes(p));
    if (!all && !o[orderKey(to)]) return; // 從選單移過去、那格又沒排過，就照預設排序
    const l = (all || o[orderKey(to)]).filter((p) => !put.includes(p)), i = before ? l.indexOf(before) : -1;
    l.splice(i < 0 ? l.length : i, 0, ...put);
    o[orderKey(to)] = l;
  });
  if (desk) { applyPlaced(); markCats(desk.real); } // 放開就先換位置，不等重新讀完桌面
  for (const f of store.get('fences', [])) sendChanged(f.id);
  await refreshSoon();
  for (const f of store.get('fences', [])) if (!f.cat) sendChanged(f.id);
  failBox('有項目沒有移動', bad);
}
// ───── 報價 ─────
// 依順序找報價資料夾（lib/quote.js），找到就開一個「報價」框框，都沒有就不顯示。只讀，不改檔案
const QID = 'quote';
let quoteAt = null, quoteItems = [], quoteBusy = null, quoteWin = null, reading = null;
function checkQuote(force) {
  if (quoteBusy) return quoteBusy.then(() => (force ? checkQuote() : null));
  return quoteBusy = doQuote().catch((e) => console.error('報價', e.message)).finally(() => { quoteBusy = null; });
}
async function doQuote() {
  let at = null, items = [];
  if (!store.get('quoteOff')) {
    at = await quote.locate({ picked: store.get('quoteDir'), found: quoteAt && !quoteAt.more && quoteAt.dir, spare: store.get('quoteSpare'), downloads: app.getPath('downloads'), roots: driveRoots() });
    if (at) items = await quote.read(at);
  }
  if (quitting) return;
  const key = (l) => l.map((i) => i.path + i.mtime + i.size).sort().join('|'), moved = JSON.stringify(at) !== JSON.stringify(quoteAt), changed = moved || key(items) !== key(quoteItems);
  quoteAt = at; quoteItems = items;
  let fences = store.get('fences', []), f = fences.find((x) => x.id === QID);
  if (!at) {
    if (!f) return;
    store.set('quoteMemo', f); store.set('fences', fences.filter((x) => x !== f));
    const w = fenceWins.get(QID);
    if (w && !w.isDestroyed()) w.close();
    return;
  }
  const folder = at.dir;
  if (!f) {
    f = { name: '報價', color: 'y', view: 'detail', sort: { by: 'time', desc: true }, ...store.get('quoteMemo', {}), id: QID, quote: true, folder };
    const placed = [...resolved(fences).values(), ...bars()], b = f.r && boundsOf(f), p = b && !f.min && layout.nearestFree(b, placed, areaOf(b));
    if (p) setR(f, p); else if (!f.min && !placeNew(f, placed)) { // 沒有空位就先縮小，不動使用者排好的框框
      const a = fenceArea(), s = fenceSize();
      setR(f, { x: a.x, y: a.y, width: s.w, height: s.h }); setM(f, a); f.min = true;
      const s2 = boundsOf(f);
      if (!layout.nearestFree(s2, placed, areaOf(s2))) { f.min = false; fences = [...fences, f]; arrange(fences); } // 連縮小都沒位置（螢幕很小）才全部重排
    }
    if (!fences.includes(f)) fences = [...fences, f];
    store.set('fences', fences);
    createFence(f, resolved(fences).get(QID));
    layoutFences();
    return;
  }
  if (f.folder !== folder) { f.folder = folder; store.set('fences', fences); }
  if (moved) watchFence(f);
  const w = fenceWins.get(QID);
  if (changed && w && !w.isDestroyed()) w.webContents.send('fence:changed');
}
const isQuote = (p) => quoteItems.some((i) => i.path === p);
async function openQuote(p) { // 文字檔直接讀，其他用原本的程式開
  if (!isQuote(p)) return;
  const t = await quote.text(p);
  if (t == null) return shell.openPath(p);
  reading = p;
  if (quoteWin && !quoteWin.isDestroyed()) { quoteWin.show(); quoteWin.focus(); quoteWin.webContents.send('quote:changed'); return; }
  quoteWin = baseWin({ ...centerBounds(0.5, 0.8, 860, 900, 480, 420) });
  quoteWin.loadFile(page('quote.html'));
  quoteWin.once('ready-to-show', () => { quoteWin.show(); quoteWin.focus(); });
  quoteWin.on('closed', () => { quoteWin = null; });
}
function quoteMenu(e, paths) {
  const l = paths.filter(isQuote), one = l.length === 1, p = l[0];
  if (!l.length) return;
  Menu.buildFromTemplate([
    { label: '讀取', visible: one, click: () => openQuote(p) },
    { label: '用 Notepad++ 開啟', visible: tools.has('notepad++'), click: () => l.forEach((x) => tools.openWith('notepad++', x)) },
    { label: '開啟', click: () => l.forEach((x) => shell.openPath(x)) },
    { label: '在檔案總管中顯示', visible: one, click: () => shell.showItemInFolder(p) },
    { type: 'separator' },
    { label: '複製檔案' + (one ? '' : ` ${l.length} 個`), click: () => fileops.toClipboard(l, false) }
  ]).popup({ window: BrowserWindow.fromWebContents(e.sender) });
}
async function pickQuote(key) {
  const r = await dialog.showOpenDialog({ properties: ['openDirectory'], defaultPath: store.get(key) || undefined });
  if (r.canceled || !r.filePaths[0]) return;
  store.set(key, r.filePaths[0]);
  await checkQuote(true);
}
async function refreshSoon() { if (refreshing) await refreshing; await refreshDesk(); }
async function deleteItems(paths) {
  const bad = [];
  for (const p of paths) {
    if (p.startsWith('::')) { bad.push('系統圖示不能刪除'); continue; }
    try { await shell.trashItem(p); } catch (e) { bad.push(path.basename(p) + '：' + (fs.existsSync(p) ? '正在使用中，或沒有權限' : '找不到檔案')); }
  }
  await refreshSoon();
  for (const f of store.get('fences', [])) if (!f.cat) sendChanged(f.id);
  failBox('有項目沒有刪除', [...new Set(bad)]);
}

function refreshDesk() {
  if (!refreshing) refreshing = doRefresh().catch((e) => console.error('整理桌面', e)).finally(() => { refreshing = null; });
  return refreshing;
}
async function doRefresh() {
  const d = await readDesk();
  if (!d || quitting) return;
  desk = d;
  applyPlaced();
  const changed = markCats(d.real);
  syncFences();
  for (const f of store.get('fences', [])) {
    const w = fenceWins.get(f.id);
    if (!w || w.isDestroyed()) createFence(f, resolved(store.get('fences', [])).get(f.id)); // 檔案總管重開時視窗會一起被關掉，補回來
    else if (f.cat && changed.includes(f.cat)) w.webContents.send('fence:changed');
  }
  await hideIcons();
}
// 記下每個分類現在有哪些項目，回傳有變動的分類
function markCats(real) {
  const changed = [];
  for (const key of catKeys()) {
    const rev = (real ? 'r' : 'f') + itemsOf(key).map((i) => i.path + '|' + i.name + '|' + i.isDir).sort().join('\n');
    if (catRev.get(key) !== rev) { catRev.set(key, rev); changed.push(key); }
  }
  return changed;
}

// 每個分類格子都把自己的項目全部顯示出來了
function allShown() {
  if (!desk || !desk.real || !desk.items.length) return false;
  const fences = store.get('fences', []), keys = catKeys();
  return desk.items.every((i) => keys.includes(i.cat)) && keys.every((key) => {
    const n = itemsOf(key).length;
    if (!n) return true;
    const f = fences.find((x) => x.cat === key), w = f && fenceWins.get(f.id), s = f && shown.get(f.id);
    return !!(w && !w.isDestroyed() && w.isVisible() && s && s.rev === catRev.get(key) && s.count === n);
  });
}
// 我們隱藏之後又變成顯示（檔案總管沒重開過）：是使用者自己從右鍵選單打開的，照使用者的
function userOpened(st) {
  if (st.hidden || st.userHidden || !sawHidden || !st.shell || st.shell !== shellPid || !store.get('iconsHiddenByUs')) return false;
  sawHidden = false;
  store.set('iconsHiddenByUs', false); store.set('iconsHide', false); refreshTray();
  return true;
}
let shellPid = 0, sawHidden = false; // 這次執行期間確認過已隱藏
async function hideIcons() {
  if (quitting || !store.get('iconsHide', true) || !allShown()) return;
  let st;
  try { st = await desktop.state(); } catch (e) { return; }
  if (userOpened(st)) return;
  shellPid = st.shell;
  if (st.hidden) sawHidden = true;
  if (st.hidden || quitting || !allShown()) return; // 已經是隱藏（含使用者自己關的）就不動
  store.set('iconsHiddenByUs', true); store.flush(); // 先記下來，中途異常結束下次也知道是我們隱藏的
  try { await desktop.setHidden(true); sawHidden = true; } catch (e) { console.error('隱藏桌面圖示', e.message); }
  if (quitting) await showIcons();
}
// 只恢復我們隱藏的
async function showIcons(ms) {
  if (!store.get('iconsHiddenByUs')) return;
  sawHidden = false;
  try { await desktop.setHidden(false, ms); store.set('iconsHiddenByUs', false); store.flush(); } catch (e) { console.error('還原桌面圖示', e.message); }
}
let polling = false, tick = 0;
async function pollDesk() {
  if (polling || quitting) return;
  polling = true;
  try {
    if (desktop.ok && store.get('iconsHiddenByUs')) {
      const st = await desktop.state().catch(() => null);
      if (st) userOpened(st);
      if (st && st.shell && st.shell !== shellPid) { shellPid = st.shell; sawHidden = false; for (const w of [...fenceWins.values()]) if (!w.isDestroyed()) win32.ownByDesktop(w); await refreshDesk(); }
    }
    if (++tick % 2 === 0) await refreshDesk();
  } finally { polling = false; }
}
function watchDesk() {
  // 檔案總管的清單會比檔案慢一點更新，所以變動後連看幾次
  let t = [];
  const again = async () => { await refreshing; refreshDesk(); };
  for (const d of deskDirs()) { try { fs.watch(d, () => { t.forEach(clearTimeout); t = [300, 900, 1800, 3200, 5000].map((ms) => setTimeout(again, ms)); t.push(setTimeout(() => { for (const f of store.get('fences', [])) if (f.cat && f.sort && ['time', 'size'].includes(f.sort.by)) sendChanged(f.id); }, 1200)); }).on('error', () => {}); } catch (e) {} }
  setInterval(pollDesk, 5000);
}
async function toggleIcons(hide) {
  store.set('iconsHide', hide);
  refreshTray();
  if (hide) {
    await refreshSoon();
    for (let i = 0; i < 5 && !store.get('iconsHiddenByUs') && store.get('iconsHide') && !quitting; i++) { await new Promise((r) => setTimeout(r, 700)); await hideIcons(); } // 剛好在重讀就馬上再試
    return;
  }
  store.set('iconsHiddenByUs', true); // 使用者要求顯示，不管原本是誰隱藏的都打開
  await showIcons();
}

// 一鍵收納：重新讀桌面，同類型的圖示收進同一格
async function tidy() {
  await refreshDesk();
  if (!desk) { dialog.showMessageBox({ type: 'warning', title: 'Surge 桌面', message: '讀不到桌面，沒有收納', buttons: ['知道了'] }); return; }
  if (!desk.items.length) { dialog.showMessageBox({ type: 'info', title: 'Surge 桌面', message: '桌面上沒有可以收納的項目', buttons: ['知道了'] }); return; }
  await toggleIcons(true);
}

function rearrange() {
  const fences = store.get('fences', []);
  arrange(fences);
  store.set('fences', fences);
  layoutAll();
}

// 桌面散檔收納
let collecting = false, collectStop = null, collectRun = null;
function startCollect(id) { if (!collecting) collectRun = runCollect(id); return collectRun; }
const stopCollect = () => { if (collectStop) collectStop.abort(); };
async function runCollect(id) {
  const fences = store.get('fences', []);
  let f = fences.find((x) => x.id === id) || fences.find((x) => x.collect);
  if (!f) { f = { id: uid(), ...scatter() }; addAndPlace(fences, [f]); }
  collecting = true;
  const ac = collectStop = new AbortController();
  refreshTray();
  const win = fenceWins.get(f.id);
  const desk = app.getPath('desktop');
  const exclude = [f.folder.toLowerCase()];
  try {
    const st = await collect(desk, f.folder, exclude, (p) => { if (win && !win.isDestroyed()) win.webContents.send('collect:progress', p); }, ac.signal);
    return st;
  } catch (e) {
    if (win && !win.isDestroyed()) win.webContents.send('collect:progress', { phase: 'error', message: String(e.message || e) });
  } finally {
    collecting = false; collectStop = null;
    if (!quitting) refreshTray();
    if (win && !win.isDestroyed()) win.webContents.send('fence:changed');
  }
}

// ───── 膠囊條、常駐小工具、小工具面板 ─────
function pins() { return store.get('pins', ['todo', 'weather', 'music', 'memo', 'lunar']); }
function sideWidth() { return pins().some((k) => k !== 'music') ? Math.round(clamp(wa().width * 0.22, 300, 420)) : 0; }

// 膠囊條：預設在上方中間，可自由拖曳，位置記在 capR（中心點佔螢幕的比例）
let capSpot = null, capW = 640;
function placeCapsule(width) {
  if (!capsuleWin || capsuleWin.isDestroyed()) return;
  if (width && width !== capW) { capW = width; if (sideWin && !sideWin.isDestroyed()) placeSide(); }
  const a = wa(), r = store.get('capR');
  const at = (w) => (r ? { x: Math.round(a.x + r.x * a.width - w / 2), y: Math.round(a.y + r.y * a.height), width: w, height: 68 } : { x: Math.round(a.x + (a.width - w) / 2), y: a.y + 10, width: w, height: 68 });
  const s = r ? areaOf(at(capW)) : a;
  const b = at(Math.round(clamp(capW, 200, s.width - 40)));
  const side = sideBounds();
  putCapsule(layout.nearestFree(b, side ? [side] : [], s) || { ...b, x: clamp(b.x, s.x, s.x + s.width - b.width), y: clamp(b.y, s.y, s.y + s.height - b.height) });
}
function putCapsule(b) {
  capSpot = b;
  const c = capsuleWin.getBounds();
  if (c.x !== b.x || c.y !== b.y || c.width !== b.width || c.height !== b.height) capsuleWin.setBounds(b);
}
// 拖曳中：跟著滑鼠走（ox、oy 是按下的位置）
function dragCapsule(ox, oy) {
  if (!capsuleWin || capsuleWin.isDestroyed() || !capSpot) return;
  const c = screen.getCursorScreenPoint();
  capsuleWin.setBounds({ x: Math.round(c.x - ox), y: Math.round(c.y - oy), width: capSpot.width, height: capSpot.height });
}
// 拖曳放開後：附近有空位就靠過去；沒有就留在放開的地方，由格子讓開。不會壓到小工具或格子
function settleCapsule() {
  if (!capsuleWin || capsuleWin.isDestroyed() || !capSpot) return;
  const now = capsuleWin.getBounds();
  const b = { x: now.x, y: now.y, width: capSpot.width, height: capSpot.height };
  const s = areaOf(now), side = sideBounds(), sides = side ? [side] : [];
  const p = layout.nearestFree(b, [...sides, ...[...fenceWins.values()].filter((w) => !w.isDestroyed()).map((w) => w.getBounds())], s);
  const near = p && Math.hypot(p.x - b.x, p.y - b.y) <= 120;
  const to = near ? p : layout.nearestFree(b, sides, s);
  if (!to) { putCapsule(capSpot); return; }
  const a = wa();
  store.set('capR', { x: (to.x + to.width / 2 - a.x) / a.width, y: (to.y - a.y) / a.height });
  putCapsule(to);
  layoutFences();
}
function createCapsule() {
  capsuleWin = baseWin({ width: 640, height: 68 });
  placeCapsule();
  capsuleWin.on('system-context-menu', (e) => { e.preventDefault(); win32.releaseMouse(); });
  capsuleWin.loadFile(page('capsule.html'));
  capsuleWin.once('ready-to-show', () => { placeCapsule(); capsuleWin.showInactive(); win32.pinToDesktop(capsuleWin); });
}

function sideBounds() {
  const sw = sideWidth(), a = wa();
  const top = a.width - sw - 32 >= Math.min(capW, a.width - 40) ? 10 : 84; // 上緣跟功能列對齊；螢幕窄到左邊放不下功能列時才排在功能列下面
  return sw ? { x: a.x + a.width - sw - 16, y: a.y + top, width: sw, height: a.height - top - 16 } : null;
}
function placeSide() {
  const sb = sideBounds();
  if (!sb) { if (sideWin && !sideWin.isDestroyed()) sideWin.hide(); return; }
  if (!sideWin || sideWin.isDestroyed()) return createSide();
  sideWin.setBounds(sb);
  if (!sideWin.isVisible()) sideWin.showInactive();
}
function createSide() {
  const sb = sideBounds();
  if (!sb) return;
  sideWin = baseWin({ ...sb });
  sideWin.loadFile(page('side.html'));
  sideWin.once('ready-to-show', () => { sideWin.showInactive(); win32.pinToDesktop(sideWin); });
}

function centerBounds(wr, hr, maxW, maxH, minW, minH) {
  const a = wa();
  const w = Math.round(clamp(a.width * wr, minW, maxW)), h = Math.round(clamp(a.height * hr, minH, maxH));
  return { x: Math.round(a.x + (a.width - w) / 2), y: Math.round(a.y + (a.height - h) / 2), width: w, height: h };
}

function popup(getter, setter, file, size) {
  let w = getter();
  if (w && !w.isDestroyed() && w.isVisible()) { w.hide(); return null; }
  if (!w || w.isDestroyed()) {
    w = baseWin({ ...size(), alwaysOnTop: true });
    w.loadFile(page(file));
    w.on('blur', () => { if (!w.isDestroyed() && !w.webContents.isDevToolsOpened()) { w.hide(); w.blurAt = Date.now(); } });
    w.on('close', (e) => { if (!quitting) { e.preventDefault(); w.hide(); } });
    setter(w);
    w.once('ready-to-show', () => { w.show(); w.focus(); w.webContents.send('popup:shown'); });
  } else {
    w.setBounds(size());
    w.show(); w.focus();
    w.webContents.send('popup:shown');
  }
  return w;
}

// 從功能列叫出的視窗：放在功能列下面，下面放不下就放上面
function underCapsule(width, height) {
  const c = capSpot || { ...wa(), height: 0 }, s = areaOf(c), down = s.y + s.height - (c.y + c.height), up = c.y - s.y;
  const h = Math.min(height, Math.max(down, up) - 8);
  return { x: Math.round(clamp(c.x + (c.width - width) / 2, s.x, s.x + s.width - width)), y: down >= h + 4 ? c.y + c.height : c.y - h, width, height: h };
}
const justHid = (w) => w && !w.isDestroyed() && Date.now() - (w.blurAt || 0) < 400; // 按同一個按鈕關掉，不要又打開
function toggleMusic() { if (!justHid(musicWin)) popup(() => musicWin, (x) => { musicWin = x; }, 'music.html', () => underCapsule(380, 560)); }
function toggleSettings() { if (!justHid(settingsWin)) popup(() => settingsWin, (x) => { settingsWin = x; }, 'settings.html', () => underCapsule(320, 620)); }

function togglePanel(focus) {
  if (justHid(panelWin)) return;
  const w = popup(() => panelWin, (x) => { panelWin = x; }, 'panel.html', () => centerBounds(0.86, 0.86, 1320, 900, 720, 560));
  if (w && focus) setTimeout(() => w.webContents.send('panel:focus', focus), 150);
}
function toggleSearch() { popup(() => searchWin, (x) => { searchWin = x; }, 'search.html', () => centerBounds(0.6, 0.76, 1000, 780, 620, 460)); }
let pasteTarget = 0;
function toggleClip() {
  const fg = win32.foreground();
  const w = popup(() => clipWin, (x) => { clipWin = x; }, 'clip.html', () => centerBounds(0.7, 0.8, 1080, 780, 720, 500));
  if (w) pasteTarget = fg;
}

// 待辦、隨記的「查看」：同一個視窗，kind 是 todo 或 memo
let viewKind = 'todo';
function openView(kind) {
  kind = kind === 'memo' ? 'memo' : 'todo';
  if (kind === viewKind && justHid(viewWin)) return; // 再按一次同一個「查看」＝關掉
  viewKind = kind;
  popup(() => viewWin, (x) => { viewWin = x; }, 'view.html', () => centerBounds(0.7, 0.8, 1080, 780, 720, 500));
}

// ───── 全磁碟搜尋 ─────
let indexer = null;
let indexState = { count: 0, done: false };
const searchReq = new Map();
function startIndexer() {
  let file = path.join(__dirname, 'lib', 'indexer.js');
  file = file.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
  indexer = new Worker(file);
  indexer.on('message', (m) => {
    if (m.type === 'progress') { indexState = { count: m.count, done: m.done }; broadcast('search:progress', indexState); }
    else if (m.type === 'result' || m.type === 'slice') {
      const r = searchReq.get(m.type + ':' + m.id + (m.type === 'slice' ? ':' + m.offset : ''));
      if (r) { searchReq.delete(m.type + ':' + m.id + (m.type === 'slice' ? ':' + m.offset : '')); r(m); }
    }
  });
  indexer.on('error', (e) => console.error('索引錯誤', e));
  indexer.postMessage({ type: 'start', roots: driveRoots() });
}
function driveRoots() {
  const roots = [];
  if (process.platform === 'win32') {
    for (let c = 67; c <= 90; c++) { const d = String.fromCharCode(c) + ':\\'; try { fs.accessSync(d); roots.push(d); } catch (e) {} }
  } else roots.push(app.getPath('home'));
  return roots;
}

// ───── 剪貼簿 ─────
const CLIP_DIR = () => path.join(app.getPath('userData'), 'clip');
let clips = [];
let lastSeq = -2, lastText = null, ignoreSeq = -3;
function loadClips() {
  try {
    const buf = fs.readFileSync(path.join(CLIP_DIR(), 'history.bin'));
    clips = JSON.parse(safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(buf) : buf.toString('utf8'));
  } catch (e) { clips = []; }
}
let clipSaveT = null;
function saveClips() {
  clearTimeout(clipSaveT);
  clipSaveT = setTimeout(() => {
    try {
      fs.mkdirSync(CLIP_DIR(), { recursive: true });
      if (!safeStorage.isEncryptionAvailable()) return; // 不能加密就只放記憶體
      fs.writeFileSync(path.join(CLIP_DIR(), 'history.bin'), safeStorage.encryptString(JSON.stringify(clips)));
    } catch (e) { console.error('剪貼簿存檔失敗', e); }
  }, 500);
}
function sensitive(t) {
  const s = t.trim();
  if (/(密碼|password|passwd|pwd|pin碼|驗證碼|api[_ -]?key|token|secret)\s*[:：=]/i.test(s)) return true;
  if (/^[A-Z][12]\d{8}$/.test(s)) return true; // 身分證
  const digits = s.replace(/[\s-]/g, '');
  if (/^\d{13,19}$/.test(digits)) { // 信用卡 Luhn
    let sum = 0, alt = false;
    for (let i = digits.length - 1; i >= 0; i--) { let n = +digits[i]; if (alt) { n *= 2; if (n > 9) n -= 9; } sum += n; alt = !alt; }
    if (sum % 10 === 0) return true;
  }
  if (/\s/.test(s) || s.length < 8 || s.length > 64 || /^https?:|@|\./.test(s) || /[\u3400-\u9fff]/.test(s)) return false;
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(s)).length;
  return kinds >= 3;
}
function pollClipboard() {
  const seq = win32.clipSeq();
  if (seq !== -1) { if (seq === lastSeq) return; lastSeq = seq; if (seq === ignoreSeq) return; }
  const fm = clipboard.availableFormats();
  const now = Date.now();
  if (fm.some((f) => f.startsWith('image/'))) {
    const img = clipboard.readImage();
    if (img.isEmpty()) return;
    const png = img.toPNG();
    if (seq === -1) { const sig = png.length + ':' + png.subarray(0, 64).toString('hex'); if (sig === lastText) return; lastText = sig; }
    const id = uid();
    fs.mkdirSync(CLIP_DIR(), { recursive: true });
    const file = path.join(CLIP_DIR(), id + '.png');
    fs.writeFileSync(file, png);
    const sz = img.getSize();
    const entry = { id, type: 'image', time: now, file, w: sz.width, h: sz.height, ocr: null };
    clips.unshift(entry);
    saveClips(); broadcast('clip:changed');
    ocr.recognize(file).then((t) => { entry.ocr = t == null ? '' : t; saveClips(); broadcast('clip:changed'); });
    return;
  }
  const text = clipboard.readText();
  if (!text || !text.trim()) return;
  if (seq === -1) { if (text === lastText) return; lastText = text; }
  if (clips[0] && clips[0].type === 'text' && clips[0].text === text) return;
  clips.unshift({ id: uid(), type: 'text', time: now, text, sensitive: sensitive(text) });
  saveClips(); broadcast('clip:changed');
}
function setClipboard(entry, mode) {
  if (mode === 'image' && entry.type === 'image') clipboard.writeImage(nativeImage.createFromPath(entry.file));
  else clipboard.writeText(entry.type === 'image' ? (entry.ocr || '') : entry.text);
  const s = win32.clipSeq(); ignoreSeq = s; lastSeq = s;
  if (s === -1) lastText = clipboard.readText();
}

// ───── 音樂 ─────
// 月曆的生日、節慶：連結加密存在這台電腦，讀到的資料只放記憶體；每 5 分鐘重讀，雲端增減就跟著變
let cloud = [], calTimer = null, calSeq = 0;
const netText = async (url) => { const r = await net.fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('讀不到資料，請確認連結與網路'); return r.text(); };
function calLinks() { try { return JSON.parse(safeStorage.decryptString(Buffer.from(store.get('calLink', ''), 'base64'))); } catch (e) { return []; } }
function setCloud(v) { if (JSON.stringify(v) !== JSON.stringify(cloud)) { cloud = v; broadcast('cal:changed'); } }
async function readCloud() {
  clearTimeout(calTimer);
  const list = calLinks(), my = ++calSeq;
  if (!list.length) return;
  let wait = 5 * 60000;
  try { const v = await calendar.read(list, netText); if (my === calSeq) setCloud(v); } catch (e) { wait = 60000; } // 讀不到先留著原本的，一分鐘後再試
  if (my === calSeq) calTimer = setTimeout(readCloud, wait);
}
async function linkCloud(text) {
  const list = calendar.links(text);
  if (!list.length) return { error: '請貼上試算表連結' };
  if (!safeStorage.isEncryptionAvailable()) return { error: '這台電腦無法加密保存，沒有連結' };
  try {
    const v = await calendar.read(list, netText);
    store.set('calLink', safeStorage.encryptString(JSON.stringify(list)).toString('base64'));
    setCloud(v); readCloud();
    return { ok: true };
  } catch (e) { return { error: /[一-鿿]/.test(e.message) ? e.message : '讀不到資料，請確認連結與網路' }; }
}
function unlinkCloud() { calSeq++; clearTimeout(calTimer); store.set('calLink', ''); setCloud([]); }

// ───── 記帳、待辦雲端（跟熊寶WebOS 同一組雲端程式）─────
const webpost = async (url, body) => { const r = await net.fetch(url, { method: 'POST', body, redirect: 'follow', signal: AbortSignal.timeout(40000) }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); };
const webos = new WebOS(webpost, {
  get: () => { try { return safeStorage.decryptString(Buffer.from(store.get('webPw', ''), 'base64')); } catch (e) { return ''; } },
  set: (v) => store.set('webPw', v ? safeStorage.encryptString(v).toString('base64') : '')
}, () => { broadcast('web:changed'); if (pwOn !== webos.on()) { pwOn = webos.on(); broadcast('cal:changed'); } }); // 輸入密碼或登出，月曆的生日馬上跟著出現或收起來
let pwOn = null;
let webTimer = null;
async function webTick() { // 收支每 5 分鐘重讀，別的地方記的也看得到
  clearTimeout(webTimer);
  if (webos.on()) { await webos.load().catch(() => {}); await syncTodo(); }
  clearTimeout(webTimer); webTimer = setTimeout(webTick, 5 * 60000);
}
const webTry = async (fn) => { try { return { ok: true, ...(await fn()) }; } catch (e) { return { error: zh(e, '沒有成功，請稍後再試'), pw: !!e.pw }; } };
handle('web:money', (e, key) => webos.money(key));
handle('web:meta', async () => { if (webos.on() && !webos.data) await webos.load().catch(() => {}); return webos.meta(); });
handle('web:login', (e, pw) => webTry(async () => {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('這台電腦無法加密保存，沒有連線');
  await webos.login(String(pw || '').trim()); webTick();
}));
handle('web:add', (e, kind, item) => webTry(async () => {
  if (kind === 'money') return webos.addLedger(item);
  if (kind === 'remind') await webos.fin('saveReminder', { item });
  else if (kind === 'special' || kind === 'activity') await webos.fin('addCalendarItem', { kind, item });
  else throw new Error('沒有這個項目');
  readCloud();
}));

// 待辦：這台電腦一份、雲端「待辦事項」分頁一份；沒網路或雲端程式還沒更新時先記在這台，之後補傳
const ymd = (ms) => { const d = new Date(ms); return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`; };
const hm = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const keep = (key, val) => { store.set(key, val); broadcast('store:changed', key); };
const toRow = (kind, t) => ({ id: t.id, kind, text: t.text, date: t.at && kind === '待辦' ? ymd(t.at) : '', time: t.at && t.hasTime ? hm(t.at) : '', done: !!t.done, created: t.made ? ymd(t.made) + ' ' + hm(t.made) : '' });
const fromRow = (r) => { const m = /(\d{4})\/(\d{1,2})\/(\d{1,2})/.exec(r.date || ''), h = /(\d{1,2}):(\d{2})/.exec(r.time || ''); return { id: r.id, text: r.text, done: !!r.done, at: m ? new Date(+m[1], m[2] - 1, +m[3], h ? +h[1] : 0, h ? +h[2] : 0).getTime() : null, hasTime: !!(m && h), up: true }; };
function queue(id, op) { const q = store.get('tdQ', {}); q[id] = op; store.set('tdQ', q); }
let tdState = '', tdBusy = null, tdRetry = null; // 沒傳成一分鐘後再補傳
function syncTodo() {
  if (!webos.on()) return Promise.resolve();
  if (!tdBusy) tdBusy = doSync().then(() => { tdState = ''; }, (e) => { tdState = e.old ? 'old' : zh(e, '雲端沒有回應'); if (!e.old && !e.pw) { clearTimeout(tdRetry); tdRetry = setTimeout(syncTodo, 60000); } }).finally(() => { tdBusy = null; broadcast('web:changed'); });
  return tdBusy;
}
async function doSync() {
  await webos.gas('tdls', {}); // 雲端程式有沒有待辦功能，沒有就先不送
  for (const t of store.get('todos', [])) if (!t.up && !store.get('tdQ', {})[t.id]) queue(t.id, 'save');
  for (const [id, op] of Object.entries(store.get('tdQ', {}))) {
    const t = store.get('todos', []).find((x) => x.id === id), n = store.get('notes', []).find((x) => x.id === id && x.cloud), at = JSON.stringify(t || n || null);
    if (op === 'del') await webos.gas('tddel', { id });
    else if (t || n) await webos.gas('tdsave', { row: toRow(t ? '待辦' : '隨記', t || n) });
    for (const k of ['todos', 'notes']) { const l = store.get(k, []), x = l.find((y) => y.id === id); if (x) { x.up = true; store.set(k, l); } }
    const now = store.get('todos', []).find((x) => x.id === id) || store.get('notes', []).find((x) => x.id === id && x.cloud) || null, same = (v) => JSON.stringify({ ...JSON.parse(v), up: 1 });
    const q = store.get('tdQ', {}); // 送出途中又改過的，留著下次再送
    if (q[id] === op && (op === 'del' || !now || same(at) === same(JSON.stringify(now)))) { delete q[id]; store.set('tdQ', q); }
  }
  const { rows } = await webos.gas('tdls', {}), q = store.get('tdQ', {});
  const merge = (key, kind, mine) => {
    const old = store.get(key, []), cloudRows = rows.filter((r) => r.kind === kind && q[r.id] !== 'del'), ids = new Set(cloudRows.map((r) => r.id));
    const out = old.filter((t) => !mine(t) || ids.has(t.id) || q[t.id] || !t.up).map((t) => { const r = cloudRows.find((x) => x.id === t.id); return r && !q[t.id] ? { ...t, ...(kind === '待辦' ? fromRow(r) : { text: r.text }), made: t.made } : t; });
    for (const r of cloudRows) if (!old.some((t) => t.id === r.id)) out.push(kind === '待辦' ? fromRow(r) : { id: r.id, text: r.text, cloud: true, up: true, made: Date.parse(r.created) || Date.now() });
    if (JSON.stringify(out) !== JSON.stringify(old)) keep(key, out);
  };
  merge('todos', '待辦', () => true); merge('notes', '隨記', (t) => t.cloud);
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
handle('todo:save', (e, id, text, done) => {
  const all = store.get('todos', []);
  let t = all.find((x) => x.id === id);
  if (text != null) { const p = todoparse.parse(String(text)); if (!p.text) return; if (!t) all.push(t = { id: newId(), done: false, made: Date.now() }); Object.assign(t, { text: p.text, at: p.at, hasTime: p.hasTime }); }
  if (!t) return;
  if (done != null) { t.done = !!done; t.doneAt = t.done ? Date.now() : null; }
  queue(t.id, 'save'); keep('todos', all); syncTodo();
});
handle('todo:del', (e, id) => { queue(id, 'del'); keep('todos', store.get('todos', []).filter((x) => x.id !== id)); syncTodo(); });
handle('todo:state', () => ({ on: webos.on(), state: tdState, wait: Object.keys(store.get('tdQ', {})).length }));

// 隨記：存這台電腦；打的是記帳（午餐 120）就存進收支，存好後那則自動刪掉，沒存成就留著
const saving = new Set();
function notes() {
  if (store.get('notes') === undefined) { const m = String(store.get('memo', '')).trim(); store.set('notes', m ? [{ id: newId(), text: m, made: Date.now() }] : []); } // 以前寫在同一塊的隨記變成第一則
  return store.get('notes', []);
}
const setNote = (id, v) => { const l = notes(), i = l.findIndex((x) => x.id === id); if (i < 0) return; if (v) Object.assign(l[i], v); else l.splice(i, 1); keep('notes', l); };
async function bookNote(id) {
  const n = notes().find((x) => x.id === id);
  if (!n || !n.led || saving.has(id)) return {};
  if (!webos.on()) { setNote(id, { err: '還沒輸入連線密碼，這筆還沒記帳' }); return { pw: true, id }; }
  saving.add(id); setNote(id, { err: '上次沒有存完，請先看收支有沒有這筆' });
  const done = [];
  try {
    for (const v of [...n.led]) { await webos.addLedger(v); done.push(v); setNote(id, { led: notes().find((x) => x.id === id).led.slice(1) }); }
    saving.delete(id); if (n.cloud) queue(id, 'del'); setNote(id, null);
    return { booked: done };
  } catch (e) { saving.delete(id); setNote(id, { err: zh(e, '沒有存進去') }); return { pw: !!e.pw, id, error: zh(e, '沒有存進去') }; }
}
handle('note:list', () => notes().map((n) => ({ ...n, saving: saving.has(n.id) })).reverse());
handle('note:save', async (e, id, text) => {
  text = String(text || '').trim();
  if (!text || saving.has(id)) return {};
  const led = await webos.toLedger(text), l = notes();
  let n = l.find((x) => x.id === id);
  if (!n) l.push(n = { id: newId(), made: Date.now() });
  Object.assign(n, { text, led: led || undefined, err: undefined });
  if (n.cloud && !led) queue(n.id, 'save');
  keep('notes', l);
  if (led) return bookNote(n.id);
  if (n.cloud) syncTodo();
  return {};
});
handle('note:view', (e, kind) => openView(kind));
handle('note:viewKind', () => viewKind);
handle('note:book', (e, id) => bookNote(id));
handle('note:del', (e, id) => { const n = notes().find((x) => x.id === id); if (!n || saving.has(id)) return; if (n.cloud) queue(id, 'del'); setNote(id, null); if (n.cloud) syncTodo(); });
handle('note:cloud', async (e, id) => {
  if (!webos.on()) return { pw: true, error: '還沒輸入連線密碼' };
  if (tdBusy) await tdBusy;
  setNote(id, { cloud: true }); queue(id, 'save');
  await syncTodo();
  if (!tdState) return { ok: true };
  const q = store.get('tdQ', {}); delete q[id]; store.set('tdQ', q); setNote(id, { cloud: false }); // 沒轉成就還是本機
  return { error: tdState === 'old' ? '雲端程式還沒更新，更新後才能轉雲端' : tdState };
});

let tracks = [];
let musicState = { i: -1, playing: false, cur: 0, dur: 0 };
const AUDIO = new Set(['.mp3', '.m4a', '.aac', '.flac', '.wav', '.ogg', '.opus', '.wma']);
const VIDEO = new Set(['.mp4', '.m4v', '.webm', '.mov', '.mkv']); // 播放器放得出聲音的影片，只有自己傳送才進歌單
// 圖示右鍵：音樂、影片傳送到歌單（只記位置，檔案不搬不複製）
function musicItem(files) {
  const ok = files.filter((p) => { const x = path.extname(p).toLowerCase(); return AUDIO.has(x) || VIDEO.has(x); });
  if (!ok.length) return [];
  const has = new Set(tracks.map((t) => t.file)), add = ok.filter((p) => !has.has(p));
  return [{ label: add.length ? '傳送到歌單' + (ok.length > 1 ? ` ${add.length} 首` : '') : '已經在歌單裡', enabled: add.length > 0, click: () => addMusic(add) }];
}
// Windows 右鍵選單（音樂、影片檔）：「傳送到 Surge 桌面歌單」→ 用 --add-music=檔案 叫起自己；解除安裝時由 build/installer.nsh 刪掉
function musicArgs(argv) { // 不是從右鍵叫起的回 null
  const a = argv.filter((x) => x.startsWith('--add-music='));
  if (!a.length) return null;
  return a.map((x) => x.slice(12)).filter((f) => { const x = path.extname(f).toLowerCase(); return (AUDIO.has(x) || VIDEO.has(x)) && fs.existsSync(f); });
}
function shellMenu() {
  if (!app.isPackaged || process.platform !== 'win32') return;
  const q = (s) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"'), exe = process.execPath;
  const reg = ['Windows Registry Editor Version 5.00', ''];
  for (const x of [...AUDIO, ...VIDEO]) {
    const k = `HKEY_CURRENT_USER\\Software\\Classes\\SystemFileAssociations\\${x}\\shell\\SurgeDeskMusic`;
    reg.push(`[${k}]`, '@="傳送到 Surge 桌面歌單"', `"Icon"="${q(exe)}"`, '', `[${k}\\command]`, `@="${q(`"${exe}" "--add-music=%1"`)}"`, '');
  }
  const f = path.join(app.getPath('temp'), 'surge-desk-menu.reg');
  try { fs.writeFileSync(f, '\ufeff' + reg.join('\r\n'), 'utf16le'); } catch (e) { return; }
  require('child_process').execFile('reg.exe', ['import', f], { windowsHide: true }, () => fs.unlink(f, () => {}));
}
function addMusic(add) {
  if (!add.length) return;
  store.set('musicSkip', store.get('musicSkip', []).filter((f) => !add.includes(f)));
  store.set('musicFiles', [...new Set([...store.get('musicFiles', []), ...add])]);
  scanMusic(); broadcast('music:tracks');
}
function scanMusic() {
  const root = store.get('musicFolder', app.getPath('music'));
  const out = [];
  const walk = (d, depth) => {
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isDirectory() && depth < 4) walk(p, depth + 1);
      else if (e.isFile() && AUDIO.has(path.extname(e.name).toLowerCase())) out.push(p);
    }
  };
  walk(root, 0);
  out.sort((a, b) => a.localeCompare(b, 'zh-Hant'));
  const skip = new Set(store.get('musicSkip', []));
  const list = [...new Set([...out, ...store.get('musicFiles', []).filter((f) => fs.existsSync(f))])].filter((f) => !skip.has(f)); // 資料夾的歌＋另外開啟的檔案－移出歌單的
  tracks = list.map((file) => {
    const t = path.extname(file).toLowerCase() === '.mp3' ? id3.read(file) : {};
    return { file, title: t.title || path.basename(file, path.extname(file)), artist: t.artist || '', lyricist: t.lyricist || '' };
  });
  return { folder: root, tracks };
}
function createPlayer() {
  playerWin = new BrowserWindow({ show: false, skipTaskbar: true, webPreferences: { preload: PRELOAD, contextIsolation: true, backgroundThrottling: false } });
  playerWin.loadFile(page('player.html'));
}

// ───── 更新（跟 Surge 一樣：畫面檔線上更新＋新版安裝檔背景下載）─────
const NATIVE = require('./package.json').deskNative; // 底層編號：main.js、lib、preload 有改就加一
let updateWin = null, updateInfo = null;
const asked = new Set();
function askUpdate(kind, version) {
  if (!version || asked.has(kind + version)) return;
  asked.add(kind + version);
  updateInfo = { kind, version };
  if (updateWin && !updateWin.isDestroyed()) { updateWin.webContents.send('update:changed'); return; }
  const a = wa(), width = Math.min(470, a.width - 40), height = 260;
  updateWin = baseWin({ x: Math.round(a.x + (a.width - width) / 2), y: Math.round(a.y + (a.height - height) / 2), width, height, alwaysOnTop: true });
  updateWin.loadFile(page('update.html'));
  updateWin.once('ready-to-show', () => updateWin.showInactive());
  updateWin.on('closed', () => { updateWin = null; });
}
let checking = false;
async function checkUpdate() {
  if (checking) return;
  checking = true;
  try {
    // 有新版安裝檔就只問安裝（安裝檔已含最新畫面），沒有才看畫面檔
    const v = await U.checkInstaller().catch(() => null);
    if (v) askUpdate('installer', v);
    else askUpdate('web', await U.check(NATIVE).catch(() => null));
  } finally { checking = false; }
}
// 畫面檔更新後，所有視窗改讀新的畫面檔
function reloadPages() {
  for (const w of BrowserWindow.getAllWindows()) {
    if (w === updateWin || w.isDestroyed()) continue;
    const u = new URL(w.webContents.getURL());
    w.loadFile(page(path.basename(u.pathname)), { search: u.search });
  }
}
handle('update:info', () => updateInfo);
handle('update:later', () => { if (updateWin) updateWin.close(); });
handle('update:apply', () => {
  const k = updateInfo && updateInfo.kind;
  if (k === 'web') { U.apply(); reloadPages(); } else if (k === 'installer') { if (!U.installNow(true)) return false; quitting = true; setTimeout(() => app.quit(), 300); }
  if (updateWin) updateWin.close();
  return true;
});

// ───── 系統匣 ─────
let refreshTray = () => {};
function buildTray() {
  const img = nativeImage.createFromPath(page('img/logo.png')).resize({ width: 32, height: 32 });
  tray = new Tray(img);
  tray.setToolTip('Surge 桌面');
  refreshTray = () => tray.setContextMenu(Menu.buildFromTemplate([
    { label: '全磁碟搜尋（Alt+D）', click: toggleSearch },
    { label: '剪貼簿（Alt+V）', click: toggleClip },
    { label: '小工具（F7）', click: () => togglePanel() },
    { type: 'separator' },
    { label: '一鍵收納（桌面同類型放同一格）', click: tidy },
    { label: '新增框框', click: addFence },
    { label: '顯示桌面原本圖示', type: 'checkbox', checked: !store.get('iconsHide', true), click: (m) => toggleIcons(!m.checked) },
    collecting ? { label: '停止收進桌面散檔', click: stopCollect } : { label: '收進桌面散檔', click: () => startCollect() },
    { label: '重新排列格子', click: rearrange },
    { type: 'separator' },
    { label: '開機自動啟動', type: 'checkbox', checked: store.get('autostart', true), click: (m) => { store.set('autostart', m.checked); applyAutostart(); } },
    { label: '結束', click: () => app.quit() }
  ]));
  refreshTray();
  tray.on('click', () => togglePanel());
}
function applyAutostart() {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  app.setLoginItemSettings({ openAtLogin: store.get('autostart', true) });
}

// ───── IPC ─────
function handle(ch, fn) { ipcMain.handle(ch, (e, ...a) => fn(e, ...a)); }
handle('fence:info', (e, id) => {
  const f = store.get('fences', []).find((x) => x.id === id);
  return f ? { ...f, collecting, rev: f.cat && catRev.get(f.cat) } : null;
});
handle('fence:items', async (e, id, q) => {
  const f = store.get('fences', []).find((x) => x.id === id);
  if (!f) return [];
  if (f.quote) { const l = await quote.search(quoteItems, String(q || '')); return [...l].sort(sorter(f.sort || { by: 'time', desc: true })); }
  let list;
  try { list = f.cat ? itemsOf(f.cat) : await readFolder(f.folder); } catch (err) { return { error: '找不到對應資料夾' }; }
  const out = [];
  for (const d of list) {
    let st = null;
    if (!d.sys) try { st = await fs.promises.stat(d.path); } catch (err) {}
    out.push({ ...d, size: st ? st.size : 0, mtime: st ? st.mtimeMs : 0 });
  }
  if (f.sort && f.sort.by) return out.sort(sorter(f.sort));
  const ord = new Map((store.get('order', {})[orderKey(f)] || []).map((p, i) => [p, i])), at = (x) => (ord.has(x.path) ? ord.get(x.path) : 1e9); // 自己排過的在前，新來的接在後面
  out.sort((a, b) => (at(a) - at(b)) || (!!b.sys - !!a.sys) || (b.isDir - a.isDir) || a.name.localeCompare(b.name, 'zh-Hant', { numeric: true }));
  return out;
});
handle('file:thumb', (e, p, mtime) => fileThumb(p, mtime));
handle('fence:pick', (e, id, what) => { const f = store.get('fences', []).find((x) => x.id === id); if (f) Menu.buildFromTemplate(what === 'view' ? viewItems(f) : sortItems(f)).popup({ window: BrowserWindow.fromWebContents(e.sender) }); });
handle('file:icon', (e, p, large) => fileIcon(p, large));
handle('fence:shown', (e, id, rev, count) => {
  shown.set(id, { rev, count });
  if (naming.delete(id)) { const w = BrowserWindow.fromWebContents(e.sender); w.focus(); w.webContents.send('fence:rename'); }
  return hideIcons();
});
const openItem = (p) => { if (p.startsWith('::')) spawn('explorer.exe', ['shell:' + p], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref(); else return shell.openPath(p); };
handle('file:open', (e, p) => openItem(p));
handle('file:menu', (e, id, paths) => {
  if (id === QID) return quoteMenu(e, paths);
  const files = paths.filter((p) => !p.startsWith('::')), one = paths.length === 1, p = paths[0], n = files.length > 1 ? ` ${files.length} 個` : '';
  Menu.buildFromTemplate([
    { label: '開啟', click: () => paths.forEach(openItem) },
    { label: '在檔案總管中顯示', visible: one && files.length > 0, click: () => shell.showItemInFolder(p) },
    { type: 'separator' },
    { label: '移到', submenu: store.get('fences', []).filter((f) => f.id !== id && !f.quote && (f.cat || files.length)).map((f) => ({ label: f.name.replace(/&/g, '&&'), click: () => moveItems(f.cat ? paths : files, f.id) })) },
    ...musicItem(files),
    { label: '剪下' + n, visible: files.length > 0, click: () => fileops.toClipboard(files, true) },
    { label: '複製' + n, visible: files.length > 0, click: () => fileops.toClipboard(files, false) },
    { label: '重新命名', visible: one && files.length > 0, click: () => e.sender.send('file:rename', p) },
    { type: 'separator', visible: files.length > 0 },
    { label: '刪除' + n + '（到資源回收筒）', visible: files.length > 0, click: () => deleteItems(files) }
  ]).popup({ window: BrowserWindow.fromWebContents(e.sender) });
});
handle('quote:open', (e, p) => openQuote(p));
handle('quote:read', async () => {
  const i = quoteItems.find((x) => x.path === reading), t = i && await quote.text(i.path);
  return i ? { name: i.name, mtime: i.mtime, size: i.size, sub: i.sub, text: t, npp: tools.has('notepad++') } : null;
});
handle('quote:copy', (e, t) => { clipboard.writeText(String(t)); });
handle('quote:npp', () => { if (reading && isQuote(reading)) tools.openWith('notepad++', reading); });
handle('quote:close', () => { if (quoteWin && !quoteWin.isDestroyed()) quoteWin.close(); });
handle('file:move', (e, paths, to, before, all) => moveItems(paths, to, before, all));
handle('file:delete', (e, paths) => deleteItems(paths));
handle('file:rename', async (e, p, name, was) => {
  try { const n = await fileops.rename(p, name, was); if (n !== p) swapPath(p, n); } catch (err) { failBox('沒有重新命名', [whyNot(err)]); }
  await refreshSoon();
  e.sender.send('fence:changed');
});
handle('file:reveal', (e, p) => { shell.showItemInFolder(p); });
handle('fence:menu', (e, id, sel) => fenceMenu(BrowserWindow.fromWebContents(e.sender), id, sel));
handle('fence:rename', (e, id, name) => {
  const fences = store.get('fences', []);
  const f = fences.find((x) => x.id === id);
  if (f && name.trim()) { f.name = name.trim(); remember(f); store.set('fences', fences); }
  return true;
});
// 自訂顏色：標題、底色、字（#rrggbb；字沒選就自動配）；沒給就恢復原本的顏色
handle('fence:color', (e, id, v) => {
  const fences = store.get('fences', []), f = fences.find((x) => x.id === id), hex = (s) => /^#[0-9a-f]{6}$/i.test(s);
  if (!f) return;
  if (v && hex(v.p) && hex(v.l)) f.tint = { p: v.p, l: v.l, ...(hex(v.t) && { t: v.t }) }; else delete f.tint;
  remember(f); store.set('fences', fences);
});
handle('fence:resize', (e, id, b, dir = 'se') => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (!win) return;
  const cur = spot.get(id) || win.getBounds(), a = areaOf(cur); // 用記住的大小，螢幕縮放的進位才不會讓對邊跑掉
  const size = (k, v, min) => Math.round(clamp(v, Math.min(min, cur[k]), a[k]));
  const nb = layout.resizeEdge(cur, { width: /[we]/.test(dir) ? size('width', b.width, MIN_DRAG.w) : cur.width, height: /[ns]/.test(dir) ? size('height', b.height, MIN_DRAG.h) : cur.height }, obstacles(id), a, dir);
  putFence(id, nb);
  saveBounds(id, nb);
});
handle('fence:min', (e, id, on) => minFence(id, on));
handle('fence:drag', (e, id, ox, oy) => dragFence(id, ox, oy));
handle('fence:drop', (e, id, ox, oy) => { dragFence(id, ox, oy); settle(id); });
handle('fence:bounds', (e) => BrowserWindow.fromWebContents(e.sender).getBounds());
handle('collect:start', (e, id) => startCollect(id));
handle('collect:stop', stopCollect);

handle('store:get', (e, key, def) => store.get(key, def));
handle('store:set', (e, key, val) => { store.set(key, val); broadcast('store:changed', key); if (key === 'pins') { placeSide(); layoutFences(); } return true; });
handle('todo:parse', (e, text) => todoparse.parse(text));
handle('lunar:month', (e, y, m) => { const c = webos.on() ? cloud : cloud.filter((x) => x.kind !== 'bday'); return { ...calendar.month(y, m, c), next: calendar.next(c) }; }); // 生日要輸入連線密碼才顯示
let weatherCache = null;
handle('weather:get', async (e, force) => {
  const loc = store.get('weatherLoc', { name: '馬公', lat: 23.5711, lon: 119.5793 });
  if (!force && weatherCache && weatherCache.city === loc.name && Date.now() - weatherCache.at < 30 * 60000) return weatherCache;
  try { weatherCache = await weather.get(loc); return weatherCache; } catch (err) { return { error: '天氣資料讀取失敗，請確認網路連線', city: loc.name }; }
});
handle('weather:warn', () => warn.get());
handle('weather:find', async (e, name) => { try { return await weather.findCity(name); } catch (err) { return []; } });

handle('capsule:width', (e, w) => { placeCapsule(w); layoutFences(); });
handle('capsule:drag', (e, ox, oy) => dragCapsule(ox, oy));
handle('capsule:drop', (e, ox, oy) => { dragCapsule(ox, oy); settleCapsule(); });
handle('panel:toggle', (e, focus) => togglePanel(focus));
handle('popup:hide', (e) => { const w = BrowserWindow.fromWebContents(e.sender); if (w) w.hide(); });

handle('search:query', (e, id, q) => new Promise((res) => { searchReq.set('result:' + id, res); indexer.postMessage({ type: 'query', id, q }); }));
handle('search:slice', (e, id, offset, len) => new Promise((res) => { searchReq.set('slice:' + id + ':' + offset, res); indexer.postMessage({ type: 'slice', id, offset, len }); }));
handle('search:state', () => indexState);

handle('clip:list', () => clips.map((c) => (c.sensitive ? { ...c, text: null } : c)));
handle('clip:copy', (e, id, mode) => { const c = clips.find((x) => x.id === id); if (c) setClipboard(c, mode); return !!c; });
handle('clip:paste', (e, id, mode) => {
  const c = clips.find((x) => x.id === id);
  if (!c) return false;
  setClipboard(c, mode);
  if (clipWin && !clipWin.isDestroyed()) clipWin.hide();
  setTimeout(() => win32.pasteTo(pasteTarget), 80);
  return true;
});
handle('clip:image', (e, id) => {
  const c = clips.find((x) => x.id === id);
  try { return c && c.type === 'image' ? 'data:image/png;base64,' + fs.readFileSync(c.file).toString('base64') : null; } catch (err) { return null; }
});

handle('music:list', () => ({ folder: store.get('musicFolder', app.getPath('music')), tracks }));
handle('music:folder', async () => {
  const r = await dialog.showOpenDialog({ properties: ['openDirectory'], defaultPath: store.get('musicFolder', app.getPath('music')) });
  if (r.canceled || !r.filePaths[0]) return null;
  store.set('musicFolder', r.filePaths[0]); store.set('musicFiles', []); store.set('musicSkip', []);
  const res = scanMusic();
  broadcast('music:tracks');
  return res;
});
handle('music:toggle', toggleMusic);
handle('music:open', async () => {
  const r = await dialog.showOpenDialog({ title: '選擇歌曲', properties: ['openFile', 'multiSelections'], defaultPath: store.get('musicFolder', app.getPath('music')), filters: [{ name: '音樂', extensions: [...AUDIO].map((x) => x.slice(1)) }] });
  if (r.canceled || !r.filePaths.length) return;
  const add = r.filePaths;
  addMusic(add);
  if (playerWin && !playerWin.isDestroyed()) playerWin.webContents.send('player:cmd', { op: 'play', file: add[0] });
});
handle('music:remove', (e, file) => {
  store.set('musicFiles', store.get('musicFiles', []).filter((f) => f !== file));
  store.set('musicSkip', [...new Set([...store.get('musicSkip', []), file])]);
  scanMusic(); broadcast('music:tracks');
});
handle('settings:toggle', toggleSettings);
handle('tools:get', () => tools.get());
handle('tools:set', (e, k, v) => tools.set(k, v));
handle('tools:run', async (e, k) => {
  const w = BrowserWindow.fromWebContents(e.sender), stay = ['mute', 'wifi', 'bluetooth'].includes(k);
  if (!stay && w) w.hide();
  if (k === 'search') return toggleSearch();
  if (k === 'clip') return toggleClip();
  await tools.run(k);
  return stay;
});
const CONTACT = 'bearbaby2025.ai@gmail.com';
handle('settings:get', () => ({ contact: CONTACT, pins: pins(), iconsHide: store.get('iconsHide', true), autostart: store.get('autostart', true), collecting, quote: { on: !store.get('quoteOff'), dir: quoteAt && quoteAt.dir, picked: !!store.get('quoteDir'), spare: store.get('quoteSpare', '') }, linked: calLinks().length > 0, webOn: webos.on(), todo: tdState }));
handle('settings:do', async (e, op, arg) => {
  const hide = () => { if (settingsWin && !settingsWin.isDestroyed()) settingsWin.hide(); };
  if (op === 'pin') { const p = pins(); store.set('pins', p.includes(arg) ? p.filter((k) => k !== arg) : [...p, arg]); broadcast('store:changed', 'pins'); placeSide(); layoutFences(); return; }
  if (op === 'contact') { clipboard.writeText(CONTACT); shell.openExternal('mailto:' + CONTACT); return; }
  if (op === 'quoteOn') { store.set('quoteOff', !store.get('quoteOff')); await checkQuote(true); return; }
  if (op === 'quoteDir' || op === 'quoteSpare') { if (arg === 'auto') { store.set(op, ''); await checkQuote(true); return; } hide(); return pickQuote(op); }
  if (op === 'link') return linkCloud(arg);
  if (op === 'unlink') return unlinkCloud();
  if (op === 'webOut') return webos.logout();
  if (op === 'icons') return toggleIcons(!store.get('iconsHide', true));
  if (op === 'autostart') { store.set('autostart', !store.get('autostart', true)); applyAutostart(); refreshTray(); return; }
  hide();
  const run = { addFence, tidy, rearrange, collect: () => (collecting ? stopCollect() : void startCollect()), quit: () => app.quit() }[op];
  if (run) return run();
});
handle('music:cmd', (e, cmd) => { if (playerWin && !playerWin.isDestroyed()) playerWin.webContents.send('player:cmd', cmd); });
handle('music:state', () => ({ ...musicState, track: tracks[musicState.i] || null }));
ipcMain.on('player:state', (e, st) => { musicState = st; broadcast('music:state', { ...st, track: tracks[st.i] || null }); });
handle('player:tracks', () => tracks.map((t) => t.file));

// ───── 啟動 ─────
app.whenReady().then(() => {
  store = new Store(app.getPath('userData'));
  U.init({ dataDir: app.getPath('userData'), bundled: path.join(__dirname, 'renderer'), version: app.getVersion(), canInstall: app.isPackaged && process.platform === 'win32' });
  migrate();
  const tess = app.isPackaged ? path.join(process.resourcesPath, 'tessdata') : path.join(__dirname, 'tessdata');
  ocr.init(tess, path.join(app.getPath('userData'), 'tess-cache'));
  loadClips();
  scanMusic(); addMusic(musicArgs(process.argv) || []); shellMenu();
  createCapsule();
  createSide();
  refreshDesk().then(() => { // 讀不到桌面也要把原本的格子開出來
    const first = store.get('fences', []), at = resolved(first);
    for (const f of first) if (!fenceWins.has(f.id)) createFence(f, at.get(f.id));
    watchDesk();
    checkQuote(); setInterval(() => checkQuote(), 5 * 60000); // 隨身碟、網路磁碟接上或拔掉時跟著變
  });
  capsuleWin.on('session-end', () => { if (store.get('iconsHiddenByUs') && desktop.showNow(1500)) { store.set('iconsHiddenByUs', false); store.flush(); } });
  createPlayer();
  tools.init({ shell, downloads: app.getPath('downloads'), icon: async (f) => { try { return (await app.getFileIcon(f, { size: 'large' })).toDataURL(); } catch (e) { return ''; } },
    confirm: async (t) => (await dialog.showMessageBox({ type: 'question', title: 'Surge 桌面', message: '確定要' + t + '？', detail: '還沒存檔的內容請先存好。', buttons: [t, '取消'], defaultId: 1, cancelId: 1, noLink: true })).response === 0 });
  setTimeout(() => tools.scan(), 9000); // 先找好電腦上有哪些程式，打開小工具就不用等
  readCloud(); webTick();
  powerMonitor.on('resume', () => { clearTimeout(webTimer); webTimer = setTimeout(webTick, 8000); clearTimeout(calTimer); calTimer = setTimeout(readCloud, 8000); });
  buildTray();
  applyAutostart();
  startIndexer();
  setInterval(pollClipboard, 700);
  win32.watchDesktopDoubleClick(() => togglePanel());
  const keys = { 'Alt+D': toggleSearch, 'Alt+V': toggleClip, F7: () => togglePanel() };
  for (const [k, fn] of Object.entries(keys)) { try { if (!globalShortcut.register(k, fn)) console.error('快捷鍵被占用', k); } catch (e) {} }
  setTimeout(checkUpdate, 8000);
  setInterval(checkUpdate, 6 * 3600 * 1000); // 常駐程式不常重開，每 6 小時再看一次
  screen.on('display-metrics-changed', layoutAll);
  screen.on('display-added', layoutAll);
  screen.on('display-removed', layoutAll);
});
app.on('second-instance', (e, argv, cwd, data) => { const m = musicArgs((data && data.argv) || argv); if (!m) togglePanel(); else if (store) addMusic(m); });
app.on('window-all-closed', (e) => { if (!quitting) e.preventDefault(); });
let restored = false;
app.on('before-quit', (e) => {
  quitting = true;
  if (!store) return;
  store.flush();
  if (restored) return;
  e.preventDefault(); // 先把桌面圖示還回去，執行緒也收好再結束
  stopCollect(); // 正在收檔就停下來，把複製到一半的清掉
  Promise.race([collectRun, new Promise((ok) => setTimeout(ok, 2000))]).catch(() => {}).then(() => showIcons(3000)).then(() => desktop.close(2000)).finally(() => { restored = true; app.quit(); });
});
app.on('will-quit', () => { tools.close(); globalShortcut.unregisterAll(); U.installNow(false); }); // 已下載好新版就在結束時安裝

app.on('quit', () => { if (desktop.stuck()) process.kill(process.pid); }); // 檔案總管卡住時不等它
