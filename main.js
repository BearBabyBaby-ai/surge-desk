// Surge 桌面：桌面收納格子、Alt+D 全磁碟搜尋、Alt+V 剪貼簿、桌面小工具
'use strict';
const { app, BrowserWindow, ipcMain, screen, globalShortcut, Tray, Menu, shell, clipboard, nativeImage, dialog, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const { Worker } = require('worker_threads');
const Store = require('./lib/store');
const win32 = require('./lib/win32');
const lunar = require('./lib/lunar');
const weather = require('./lib/weather');
const todoparse = require('./lib/todoparse');
const id3 = require('./lib/id3');
const ocr = require('./lib/ocr');
const { collect } = require('./lib/collect');
const { CATS, categoryOf } = require('./lib/category');
const layout = require('./lib/layout');

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

const RENDER = path.join(__dirname, 'renderer');
const PRELOAD = path.join(__dirname, 'preload.js');
let store;
const fenceWins = new Map();
let capsuleWin = null, sideWin = null, panelWin = null, searchWin = null, clipWin = null, playerWin = null, tray = null;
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
function defaultFences() {
  const home = app.getPath('home');
  const list = [
    { name: '文件', folder: app.getPath('documents'), color: 'b' },
    { name: '圖片', folder: app.getPath('pictures'), color: 'g' },
    { name: '下載', folder: app.getPath('downloads'), color: 'o' },
    { name: '音樂', folder: app.getPath('music'), color: 'p' }
  ].filter((f) => fs.existsSync(f.folder));
  list.push({ name: '桌面散檔', folder: path.join(home, '桌面散檔'), color: 'r', collect: true });
  return list.map((f) => ({ id: uid(), ...f }));
}

function fenceSize() {
  const a = wa();
  return { w: Math.round(clamp(a.width * 0.19, 260, 400)), h: Math.round(clamp((a.height - 110) / 2 - 16, 230, 440)) };
}

// 格子可用範圍：避開上方膠囊條與右側常駐小工具
function fenceArea() {
  const a = wa();
  return { x: a.x + 24, y: a.y + 84, width: a.width - sideWidth() - 80, height: a.height - 100 };
}
const MIN_FENCE = { w: 220, h: 160 };
function setR(f, b) {
  const a = wa();
  f.r = { x: (b.x - a.x) / a.width, y: (b.y - a.y) / a.height, w: b.width / a.width, h: b.height / a.height };
}

function arrange(fences) {
  const cells = layout.grid(fences.length, fenceArea(), fenceSize(), MIN_FENCE, 16);
  if (cells) fences.forEach((f, i) => setR(f, cells[i]));
  return !!cells;
}

// 不能壓到的框框：其他格子、上方膠囊條、右側常駐小工具
function obstacles(exceptId) {
  const out = [];
  for (const [id, w] of fenceWins) if (id !== exceptId && !w.isDestroyed()) out.push(w.getBounds());
  return out.concat(bars());
}
const bars = () => [capsuleWin, sideWin].filter((w) => w && !w.isDestroyed() && w.isVisible()).map((w) => w.getBounds());

// 依序決定每個格子的位置，重疊的移到最近的空位
function resolved(fences) {
  const done = [], m = new Map();
  for (const f of fences) {
    const b = boundsOf(f);
    const p = layout.nearestFree(b, done, wa()) || b;
    done.push(p); m.set(f.id, p);
  }
  return m;
}

// 替新格子找空位；標準大小放不下就縮小；都放不下回傳 false
function placeNew(f, placed) {
  const area = fenceArea(), s = fenceSize();
  for (const k of [1, 0.85, 0.7, 0]) {
    const width = Math.round(Math.max(MIN_FENCE.w, s.w * k)), height = Math.round(Math.max(MIN_FENCE.h, s.h * k));
    const p = layout.nearestFree({ x: area.x, y: area.y, width, height }, placed, area);
    if (p) { setR(f, p); placed.push(p); return true; }
  }
  return false;
}

function boundsOf(f) {
  const a = wa();
  const r = f.r || { x: 0.02, y: 0.1, w: 0.19, h: 0.4 };
  const w = Math.round(clamp(r.w * a.width, 220, a.width)), h = Math.round(clamp(r.h * a.height, 160, a.height));
  return { x: Math.round(a.x + clamp(r.x * a.width, 0, a.width - w)), y: Math.round(a.y + clamp(r.y * a.height, 0, a.height - h)), width: w, height: h };
}

function saveBounds(id, b) {
  const fences = store.get('fences', []);
  const f = fences.find((x) => x.id === id);
  if (!f) return;
  setR(f, b);
  store.set('fences', fences);
}

// 拖曳放開後：壓到別的框框就移到最近的空位，沒有空位就回到原本的位置
function settle(f0, win) {
  if (win.isDestroyed()) return;
  const f = store.get('fences', []).find((x) => x.id === f0.id);
  if (!f) return;
  const b = win.getBounds();
  const p = layout.nearestFree(b, obstacles(f.id), wa()) || boundsOf(f);
  if (p.x !== b.x || p.y !== b.y) win.setBounds(p);
  saveBounds(f.id, p);
}

// 分類格子看的是桌面（自己的桌面＋所有使用者共用的桌面），一般格子看對應資料夾
function foldersOf(f) {
  if (!f.cat) return [f.folder];
  const list = [app.getPath('desktop')];
  const pub = process.env.PUBLIC && path.join(process.env.PUBLIC, 'Desktop');
  if (pub && fs.existsSync(pub)) list.push(pub);
  return list;
}

const watchers = new Map();
function watchFence(f) {
  unwatchFence(f.id);
  const list = [];
  let t = null;
  const changed = () => {
    clearTimeout(t);
    t = setTimeout(() => { const win = fenceWins.get(f.id); if (win && !win.isDestroyed()) win.webContents.send('fence:changed'); }, 400);
  };
  for (const dir of foldersOf(f)) {
    try {
      if (!f.cat) fs.mkdirSync(dir, { recursive: true });
      const w = fs.watch(dir, changed);
      w.on('error', () => {});
      list.push(w);
    } catch (e) {}
  }
  watchers.set(f.id, list);
}
function unwatchFence(id) { for (const w of watchers.get(id) || []) { try { w.close(); } catch (e) {} } watchers.delete(id); }

function createFence(f, b) {
  const win = baseWin({ ...(b || boundsOf(f)), minWidth: 220, minHeight: 160 });
  win.loadFile(path.join(RENDER, 'fence.html'), { query: { id: f.id } });
  win.once('ready-to-show', () => { win.showInactive(); win32.pinToDesktop(win); });
  let mt = null;
  win.on('moved', () => { clearTimeout(mt); mt = setTimeout(() => settle(f, win), 200); });
  win.on('system-context-menu', (e) => { e.preventDefault(); fenceMenu(win, f.id); });
  win.on('closed', () => { fenceWins.delete(f.id); unwatchFence(f.id); });
  fenceWins.set(f.id, win);
  watchFence(f);
}

function layoutAll() {
  const fences = store.get('fences', []), at = resolved(fences);
  for (const f of fences) { const w = fenceWins.get(f.id); if (w && !w.isDestroyed()) w.setBounds(at.get(f.id)); }
  placeSide(); placeCapsule();
}

function iconCache() { if (!iconCache.m) iconCache.m = new Map(); return iconCache.m; }
async function fileIcon(p, large) {
  const ext = path.extname(p).toLowerCase();
  let isDir = false;
  try { isDir = fs.statSync(p).isDirectory(); } catch (e) {}
  const perFile = ['.exe', '.lnk', '.ico', '.url', '.appref-ms'].includes(ext);
  const key = (large ? 'L' : 'N') + (isDir ? '<dir>' : perFile ? p : ext);
  const c = iconCache();
  if (c.has(key)) return c.get(key);
  try {
    const img = await app.getFileIcon(p, { size: large ? 'large' : 'normal' });
    const url = img.toDataURL();
    c.set(key, url);
    return url;
  } catch (e) { return null; }
}

function fenceMenu(win, id) {
  const fences = store.get('fences', []);
  const f = fences.find((x) => x.id === id);
  if (!f) return;
  const upd = (fn) => { fn(f); store.set('fences', fences); win.webContents.send('fence:changed'); };
  Menu.buildFromTemplate([
    { label: '重新命名', click: () => win.webContents.send('fence:rename') },
    { label: '顏色', submenu: COLORS.map((c) => ({ label: COLOR_NAME[c], type: 'radio', checked: f.color === c, click: () => upd((x) => { x.color = c; }) })) },
    { label: f.cat ? '開啟桌面資料夾' : '開啟對應資料夾', click: () => shell.openPath(f.folder) },
    { label: '更換對應資料夾…', visible: !f.cat, click: async () => {
      const r = await dialog.showOpenDialog({ properties: ['openDirectory'], defaultPath: f.folder });
      if (!r.canceled && r.filePaths[0]) { upd((x) => { x.folder = r.filePaths[0]; }); watchFence(f); }
    } },
    { type: 'separator' },
    { label: '一鍵收納（桌面同類型放同一格）', click: tidy },
    { label: '移除這個格子（資料夾和檔案不動）', click: () => {
      store.set('fences', fences.filter((x) => x.id !== id));
      win.close();
    } }
  ]).popup({ window: win });
}

async function addFence() {
  const r = await dialog.showOpenDialog({ title: '選擇要對應的資料夾', properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return;
  const fences = store.get('fences', []);
  const used = new Set(fences.map((f) => f.color));
  const f = { id: uid(), name: path.basename(r.filePaths[0]) || r.filePaths[0], folder: r.filePaths[0], color: COLORS.find((c) => !used.has(c)) || 'k' };
  addAndPlace(fences, [f]);
}

// 把新格子放進空位；空位不夠就全部重新排列
function addAndPlace(fences, added) {
  const placed = [...resolved(fences).values(), ...bars()];
  const ok = added.every((f) => placeNew(f, placed));
  fences.push(...added);
  if (!ok) arrange(fences);
  store.set('fences', fences);
  for (const f of added) createFence(f);
  if (!ok) layoutAll();
}

// 列出桌面上某一類的項目；不給類別就全部
const skipName = (n) => /^(desktop\.ini|thumbs\.db)$/i.test(n) || n.startsWith('~$') || n.startsWith('.');
async function listFolder(f) {
  const out = [];
  let okDirs = 0;
  for (const dir of foldersOf(f)) {
    let ents = [];
    try { ents = await fs.promises.readdir(dir, { withFileTypes: true }); okDirs++; } catch (e) { continue; }
    for (const d of ents) {
      if (skipName(d.name) || (f.cat && f.cat !== '*' && categoryOf(d.name, d.isDirectory()) !== f.cat)) continue;
      out.push({ name: d.name, path: path.join(dir, d.name), isDir: d.isDirectory() });
    }
  }
  return okDirs ? out : null;
}

// 一鍵收納：桌面上同類型的項目放進同一個格子。檔案留在桌面原位，不搬、不刪。
let tidying = false;
async function tidy() {
  if (tidying) return;
  tidying = true;
  try {
    const items = (await listFolder({ cat: '*' })) || [];
    const have = new Set(items.map((i) => categoryOf(i.name, i.isDir)));
    let fences = store.get('fences', []);
    for (const f of fences.filter((x) => x.cat && !have.has(x.cat))) { const w = fenceWins.get(f.id); fenceWins.delete(f.id); if (w && !w.isDestroyed()) w.close(); }
    fences = fences.filter((x) => !x.cat || have.has(x.cat));
    const added = CATS.filter((c) => have.has(c.key) && !fences.some((f) => f.cat === c.key))
      .map((c) => ({ id: uid(), name: '桌面・' + c.name, folder: app.getPath('desktop'), color: c.color, cat: c.key }));
    addAndPlace(fences, added);
    broadcast('fence:changed');
    if (!items.length) dialog.showMessageBox({ type: 'info', title: 'Surge 桌面', message: '桌面上沒有可以收納的項目', buttons: ['知道了'] });
  } finally { tidying = false; }
}

function rearrange() {
  const fences = store.get('fences', []);
  arrange(fences);
  store.set('fences', fences);
  layoutAll();
}

// 桌面散檔收納
let collecting = false;
async function startCollect(id) {
  if (collecting) return;
  const fences = store.get('fences', []);
  const f = fences.find((x) => x.id === id) || fences.find((x) => x.collect);
  if (!f) return;
  collecting = true;
  const win = fenceWins.get(f.id);
  const desk = app.getPath('desktop');
  const exclude = [f.folder.toLowerCase()];
  try {
    const st = await collect(desk, f.folder, exclude, (p) => { if (win && !win.isDestroyed()) win.webContents.send('collect:progress', p); });
    if (win && !win.isDestroyed()) win.webContents.send('fence:changed');
    return st;
  } catch (e) {
    if (win && !win.isDestroyed()) win.webContents.send('collect:progress', { phase: 'error', message: String(e.message || e) });
  } finally { collecting = false; }
}

// ───── 膠囊條、常駐小工具、小工具面板 ─────
function pins() { return store.get('pins', ['todo', 'weather', 'music', 'memo', 'lunar']); }
function sideWidth() { return pins().length ? Math.round(clamp(wa().width * 0.22, 300, 420)) : 0; }

function placeCapsule(width) {
  if (!capsuleWin || capsuleWin.isDestroyed()) return;
  const a = wa();
  const w = Math.round(clamp(width || capsuleWin.getBounds().width, 200, a.width - 40));
  capsuleWin.setBounds({ x: Math.round(a.x + (a.width - w) / 2), y: a.y + 10, width: w, height: 68 });
}
function createCapsule() {
  capsuleWin = baseWin({ width: 640, height: 68 });
  capsuleWin.loadFile(path.join(RENDER, 'capsule.html'));
  capsuleWin.once('ready-to-show', () => { placeCapsule(); capsuleWin.showInactive(); win32.pinToDesktop(capsuleWin); });
}

function placeSide() {
  const sw = sideWidth();
  if (!sw) { if (sideWin && !sideWin.isDestroyed()) sideWin.hide(); return; }
  if (!sideWin || sideWin.isDestroyed()) return createSide();
  const a = wa();
  sideWin.setBounds({ x: a.x + a.width - sw - 16, y: a.y + 84, width: sw, height: a.height - 100 });
  if (!sideWin.isVisible()) sideWin.showInactive();
}
function createSide() {
  const sw = sideWidth();
  if (!sw) return;
  const a = wa();
  sideWin = baseWin({ x: a.x + a.width - sw - 16, y: a.y + 84, width: sw, height: a.height - 100 });
  sideWin.loadFile(path.join(RENDER, 'side.html'));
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
    w.loadFile(path.join(RENDER, file));
    w.on('blur', () => { if (!w.isDestroyed() && !w.webContents.isDevToolsOpened()) w.hide(); });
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

function togglePanel(focus) {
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
  const roots = [];
  if (process.platform === 'win32') {
    for (let c = 67; c <= 90; c++) { const d = String.fromCharCode(c) + ':\\'; try { fs.accessSync(d); roots.push(d); } catch (e) {} }
  } else roots.push(app.getPath('home'));
  indexer.postMessage({ type: 'start', roots });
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
let tracks = [];
let musicState = { i: -1, playing: false, cur: 0, dur: 0 };
const AUDIO = new Set(['.mp3', '.m4a', '.aac', '.flac', '.wav', '.ogg', '.opus', '.wma']);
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
  tracks = out.map((file) => {
    const t = path.extname(file).toLowerCase() === '.mp3' ? id3.read(file) : {};
    return { file, title: t.title || path.basename(file, path.extname(file)), artist: t.artist || '', lyricist: t.lyricist || '' };
  });
  return { folder: root, tracks };
}
function createPlayer() {
  playerWin = new BrowserWindow({ show: false, skipTaskbar: true, webPreferences: { preload: PRELOAD, contextIsolation: true, backgroundThrottling: false } });
  playerWin.loadFile(path.join(RENDER, 'player.html'));
}

// ───── 系統匣 ─────
function buildTray() {
  const img = nativeImage.createFromPath(path.join(RENDER, 'img', 'logo.png')).resize({ width: 32, height: 32 });
  tray = new Tray(img);
  tray.setToolTip('Surge 桌面');
  const menu = () => Menu.buildFromTemplate([
    { label: '全磁碟搜尋（Alt+D）', click: toggleSearch },
    { label: '剪貼簿（Alt+V）', click: toggleClip },
    { label: '小工具（F7）', click: () => togglePanel() },
    { type: 'separator' },
    { label: '一鍵收納（桌面同類型放同一格）', click: tidy },
    { label: '新增收納格子…', click: addFence },
    { label: '收進桌面散檔', click: () => startCollect() },
    { label: '重新排列格子', click: rearrange },
    { type: 'separator' },
    { label: '開機自動啟動', type: 'checkbox', checked: store.get('autostart', true), click: (m) => { store.set('autostart', m.checked); applyAutostart(); } },
    { label: '結束', click: () => { quitting = true; app.quit(); } }
  ]);
  tray.setContextMenu(menu());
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
  return f ? { ...f, collecting } : null;
});
handle('fence:items', async (e, id) => {
  const f = store.get('fences', []).find((x) => x.id === id);
  if (!f) return [];
  const list = await listFolder(f);
  if (!list) return { error: '找不到對應資料夾' };
  const out = [];
  for (const d of list) {
    let st = null;
    try { st = await fs.promises.stat(d.path); } catch (err) {}
    out.push({ ...d, size: st ? st.size : 0, mtime: st ? st.mtimeMs : 0 });
  }
  out.sort((a, b) => (b.isDir - a.isDir) || a.name.localeCompare(b.name, 'zh-Hant', { numeric: true }));
  return out;
});
handle('file:icon', (e, p, large) => fileIcon(p, large));
handle('file:open', (e, p) => shell.openPath(p));
handle('file:reveal', (e, p) => { shell.showItemInFolder(p); });
handle('fence:menu', (e, id) => fenceMenu(BrowserWindow.fromWebContents(e.sender), id));
handle('fence:rename', (e, id, name) => {
  const fences = store.get('fences', []);
  const f = fences.find((x) => x.id === id);
  if (f && name.trim()) { f.name = name.trim(); store.set('fences', fences); }
  return true;
});
handle('fence:resize', (e, id, b) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (!win) return;
  const a = wa();
  const nb = layout.limitResize(win.getBounds(), { width: Math.round(clamp(b.width, MIN_FENCE.w, a.width)), height: Math.round(clamp(b.height, MIN_FENCE.h, a.height)) }, obstacles(id), a);
  win.setBounds(nb);
  saveBounds(id, nb);
});
handle('fence:bounds', (e) => BrowserWindow.fromWebContents(e.sender).getBounds());
handle('collect:start', (e, id) => startCollect(id));

handle('store:get', (e, key, def) => store.get(key, def));
handle('store:set', (e, key, val) => { store.set(key, val); broadcast('store:changed', key); if (key === 'pins') { placeSide(); } return true; });
handle('todo:parse', (e, text) => todoparse.parse(text));
handle('lunar:today', () => lunar.today());
handle('lunar:month', (e, y, m) => lunar.month(y, m));
let weatherCache = null;
handle('weather:get', async (e, force) => {
  const loc = store.get('weatherLoc', { name: '馬公', lat: 23.5711, lon: 119.5793 });
  if (!force && weatherCache && weatherCache.city === loc.name && Date.now() - weatherCache.at < 30 * 60000) return weatherCache;
  try { weatherCache = await weather.get(loc); return weatherCache; } catch (err) { return { error: '天氣資料讀取失敗，請確認網路連線', city: loc.name }; }
});
handle('weather:find', async (e, name) => { try { return await weather.findCity(name); } catch (err) { return []; } });

handle('capsule:width', (e, w) => placeCapsule(w));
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
  store.set('musicFolder', r.filePaths[0]);
  const res = scanMusic();
  broadcast('music:tracks');
  return res;
});
handle('music:cmd', (e, cmd) => { if (playerWin && !playerWin.isDestroyed()) playerWin.webContents.send('player:cmd', cmd); });
handle('music:state', () => ({ ...musicState, track: tracks[musicState.i] || null }));
ipcMain.on('player:state', (e, st) => { musicState = st; broadcast('music:state', { ...st, track: tracks[st.i] || null }); });
handle('player:tracks', () => tracks.map((t) => t.file));

// ───── 啟動 ─────
app.whenReady().then(() => {
  store = new Store(app.getPath('userData'));
  if (!store.get('fences')) { const d = defaultFences(); arrange(d); store.set('fences', d); }
  const tess = app.isPackaged ? path.join(process.resourcesPath, 'tessdata') : path.join(__dirname, 'tessdata');
  ocr.init(tess, path.join(app.getPath('userData'), 'tess-cache'));
  loadClips();
  scanMusic();
  const first = store.get('fences', []), at = resolved(first);
  for (const f of first) createFence(f, at.get(f.id));
  createCapsule();
  createSide();
  createPlayer();
  buildTray();
  applyAutostart();
  startIndexer();
  setInterval(pollClipboard, 700);
  win32.watchDesktopDoubleClick(() => togglePanel());
  const keys = { 'Alt+D': toggleSearch, 'Alt+V': toggleClip, F7: () => togglePanel() };
  for (const [k, fn] of Object.entries(keys)) { try { if (!globalShortcut.register(k, fn)) console.error('快捷鍵被占用', k); } catch (e) {} }
  screen.on('display-metrics-changed', layoutAll);
  screen.on('display-added', layoutAll);
  screen.on('display-removed', layoutAll);
});
app.on('second-instance', () => togglePanel());
app.on('window-all-closed', (e) => { if (!quitting) e.preventDefault(); });
app.on('before-quit', () => { quitting = true; if (store) store.flush(); });
app.on('will-quit', () => globalShortcut.unregisterAll());
