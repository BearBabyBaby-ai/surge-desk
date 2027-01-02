// 小工具「常用功能」：開啟本機程式與系統功能、音量亮度、Wi-Fi 與藍牙。電腦沒有的不顯示。
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const WIN = process.platform === 'win32';
// [名稱, 開始功能表捷徑的名稱（App Paths 查不到時用）, 執行檔]
const APPS = {
  winword: ['Word', /^word( 20\d\d)?$/i, /^winword\.exe$/i],
  excel: ['Excel', /^excel( 20\d\d)?$/i, /^excel\.exe$/i],
  photoshop: ['Photoshop', /photoshop/i, /^photoshop\.exe$/i],
  illustrator: ['Illustrator', /illustrator/i, /^illustrator\.exe$/i],
  'notepad++': ['Notepad++', /^notepad\+\+/i, /^notepad\+\+\.exe$/i]
};
// 市集 App：開始功能表的 AppID 開頭
const STORE = { recorder: 'Microsoft.WindowsSoundRecorder_', camera: 'Microsoft.WindowsCamera_', clock: 'Microsoft.WindowsAlarms_' };
let o = null, proc = null, queue = [], idle = null, apps = null, loading = null;
const ids = {};

function init(opts) { o = opts; } // { shell, icon(file), confirm(text), downloads }

// PowerShell 只在用到時開，一分鐘沒用就關掉
function ask(line, ms = 20000) {
  if (!WIN) return Promise.resolve({});
  if (!proc) {
    const p = proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'tools.ps1')], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    let buf = '';
    p.stdout.setEncoding('utf8').on('data', (d) => {
      buf += d;
      for (let i; (i = buf.indexOf('\n')) >= 0;) {
        const s = buf.slice(0, i); buf = buf.slice(i + 1);
        const q = p === proc && queue.shift();
        if (q) { let v = {}; try { v = JSON.parse(s); } catch (e) {} q(v); }
      }
    });
    p.stdin.on('error', () => {});
    const gone = () => { if (p === proc) { proc = null; for (const q of queue.splice(0)) q({}); } };
    p.on('error', gone).on('exit', gone);
  }
  clearTimeout(idle);
  idle = setTimeout(close, 60000);
  return new Promise((ok) => {
    const t = setTimeout(() => { close(); ok({}); }, ms); // 卡住就整個重開
    queue.push((v) => { clearTimeout(t); ok(v); });
    proc.stdin.write(line + '\n');
  });
}
function close() {
  clearTimeout(idle);
  const p = proc; proc = null;
  for (const q of queue.splice(0)) q({});
  if (p) { try { p.stdin.end(); p.kill(); } catch (e) {} }
}

function shortcuts() {
  const out = [], walk = (d, n) => {
    let l = []; try { l = fs.readdirSync(d, { withFileTypes: true }); } catch (e) {}
    for (const f of l) { if (f.isDirectory()) { if (n < 3) walk(path.join(d, f.name), n + 1); } else if (/\.lnk$/i.test(f.name)) out.push(path.join(d, f.name)); }
  };
  for (const r of [process.env.ProgramData, process.env.APPDATA]) if (r) walk(path.join(r, 'Microsoft\\Windows\\Start Menu\\Programs'), 0);
  return out;
}
function scan() {
  return loading = loading || (async () => {
    const r = await ask('apps', 40000), list = [], paths = r.paths || {};
    let links = null;
    for (const [k, [name, lnk, exe]] of Object.entries(APPS)) {
      let file = paths[k];
      if (!file) {
        links = links || shortcuts();
        for (const l of links) {
          if (!lnk.test(path.basename(l, path.extname(l)))) continue;
          let t = ''; try { t = o.shell.readShortcutLink(l).target; } catch (e) {}
          if (exe.test(path.win32.basename(t)) && fs.existsSync(t)) { file = t; break; }
        }
      }
      if (file) list.push({ k, name, file, icon: await o.icon(file) });
    }
    for (const [k, pre] of Object.entries(STORE)) ids[k] = [].concat(r.ids || []).find((x) => String(x).startsWith(pre));
    if (!r.camera) ids.camera = null;
    apps = list;
  })().catch(() => { apps = apps || []; }).finally(() => { loading = null; });
}

async function get() {
  if (!apps) await scan(); else scan(); // 之後裝上或移除的程式，下次打開就會更新
  const s = await ask('get'), n = (v) => (v >= 0 ? v : null), on = [], hide = Object.keys(STORE).filter((k) => !ids[k]);
  if (s.muted) on.push('mute');
  if (n(s.volume) == null) hide.push('mute');
  for (const k of ['wifi', 'bluetooth']) { if (!s[k] || s[k] === 'Unknown') hide.push(k); else if (s[k] === 'On') on.push(k); }
  return { volume: n(s.volume), brightness: n(s.brightness), on, hide, apps: apps.map(({ k, name, icon }) => ({ k, name, icon })) };
}

// 拖滑桿時只送最後一個值
const want = {}, busy = {};
async function set(k, v) {
  if (!['volume', 'brightness'].includes(k)) return;
  want[k] = Math.max(0, Math.min(100, Math.round(+v) || 0));
  if (busy[k]) return;
  busy[k] = true;
  while (want[k] != null) { const n = want[k]; want[k] = null; await ask(k + ' ' + n); }
  busy[k] = false;
}

const start = (exe, ...args) => { spawn('cmd.exe', ['/d', '/c', 'start', '', exe, ...args], { windowsHide: true, stdio: 'ignore', detached: true }).on('error', () => {}).unref(); };
const RUN = {
  calc: () => start('calc.exe'), notepad: () => start('notepad.exe'), paint: () => start('mspaint.exe'),
  snip: () => setTimeout(() => o.shell.openExternal('ms-screenclip:'), 350), // 等小工具收起來再截
  explorer: () => start('explorer.exe'), downloads: () => o.shell.openPath(o.downloads), recycle: () => start('explorer.exe', 'shell:RecycleBinFolder'),
  taskmgr: () => start('taskmgr.exe'), settings: () => o.shell.openExternal('ms-settings:'), control: () => start('control.exe'),
  lock: () => spawn('rundll32.exe', ['user32.dll,LockWorkStation']),
  sleep: () => spawn('powershell.exe', ['-NoProfile', '-Command', "Add-Type -AssemblyName System.Windows.Forms; [void][Windows.Forms.Application]::SetSuspendState('Suspend', $false, $false)"], { windowsHide: true }),
  restart: async () => { if (await o.confirm('重新開機')) spawn('shutdown.exe', ['/r', '/t', '0'], { windowsHide: true }); },
  shutdown: async () => { if (await o.confirm('關機')) spawn('shutdown.exe', ['/s', '/t', '0'], { windowsHide: true }); }
};
// 回傳 true＝小工具留著（切換鈕）
async function run(k) {
  if (k === 'mute') { await ask('mute'); return true; }
  if (k === 'wifi' || k === 'bluetooth') { await ask('radio ' + (k === 'wifi' ? 'WiFi' : 'Bluetooth')); return true; }
  const a = (apps || []).find((x) => x.k === k);
  if (a) { o.shell.openPath(a.file); return false; }
  if (ids[k]) { start('explorer.exe', 'shell:AppsFolder\\' + ids[k]); return false; }
  if (RUN[k]) await RUN[k]();
  return false;
}
// 用某個程式開啟檔案（沒裝就不能用）
const has = (k) => !!(apps || []).find((x) => x.k === k);
function openWith(k, file) {
  const a = (apps || []).find((x) => x.k === k);
  if (a) spawn(a.file, [file], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
}
module.exports = { has, openWith, init, get, set, run, close, scan, ask };
