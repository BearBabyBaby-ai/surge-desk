// 更新（做法同 Surge）：
// 1. 線上更新：只換畫面檔（renderer），清單 update/web.json，逐檔核對 SHA-256；底層編號 native 不同就不套用。
// 2. 新版安裝檔：清單 update/installer.json，背景下載 download 資料夾的安裝檔，核對 SHA-256 與大小後安裝。
// 暫存都放在程式自己的 userData（web-update、installer-update）。
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const { spawn } = require('child_process');

const RAW = 'https://raw.githubusercontent.com/BearBabyBaby-ai/surge-desk/main/';
const HEX = /^[0-9a-f]{64}$/;
let o = null; // { dataDir, bundled, version, canInstall, base }
let state = null; // 已套用的畫面檔 { appVersion, version, dir }
let ready = null; // 已下載、等套用的畫面檔
let pending = null; // 已下載、等安裝的安裝檔
let installing = false;

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const shaFile = (f) => { try { return sha(fs.readFileSync(f)); } catch (e) { return null; } };
const rm = (p) => { try { fs.rmSync(p, { recursive: true, force: true }); } catch (e) {} };
function newer(a, b) {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0; }
  return false;
}

function open(url, n = 0) {
  return new Promise((ok, no) => {
    const req = (url.startsWith('http:') ? http : https).get(url, { headers: { 'User-Agent': 'SurgeDesk', 'Cache-Control': 'no-cache' }, timeout: 30000 }, (res) => {
      if ([301, 302, 307, 308].includes(res.statusCode) && res.headers.location && n < 5) { res.resume(); return open(new URL(res.headers.location, url).href, n + 1).then(ok, no); }
      if (res.statusCode !== 200) { res.resume(); return no(new Error('HTTP ' + res.statusCode)); }
      ok(res);
    });
    req.on('error', no).on('timeout', () => req.destroy(new Error('逾時')));
  });
}
async function get(url) {
  const b = [];
  for await (const d of await open(url)) b.push(d);
  return Buffer.concat(b);
}
const manifest = async (name) => JSON.parse((await get(o.base + 'update/' + name + '?t=' + Date.now())).toString('utf8'));
const WEB = () => path.join(o.dataDir, 'web-update');
const INST = () => path.join(o.dataDir, 'installer-update');

function init(opts) {
  o = { base: RAW, ...opts };
  state = ready = pending = null; installing = false;
  try { state = JSON.parse(fs.readFileSync(path.join(WEB(), 'state.json'), 'utf8')); } catch (e) {}
  // 裝了不同版本的安裝檔，就清掉舊的線上更新檔，用安裝檔內建的
  if (!state || state.appVersion !== o.version || !/^[\d.]+$/.test(state.version) || !fs.existsSync(path.join(WEB(), state.version, 'fence.html'))) { rm(WEB()); state = null; }
}
const dir = () => (state ? path.join(WEB(), state.version) : o.bundled);
const version = () => (state ? state.version : o.version);

/** 檢查並下載畫面檔更新；下載、核對完成才回傳新版本號，apply() 或下次開啟時生效 */
async function check(native) {
  const m = await manifest('web.json');
  if (!m || m.native !== native || !m.files || !/^\d+(\.\d+)+$/.test(m.version) || !newer(m.version, version())) return null;
  if (ready && ready.version === m.version) return m.version;
  const stage = path.join(WEB(), 'stage');
  rm(stage);
  try {
    for (const [key, h] of Object.entries(m.files)) {
      if (!HEX.test(h) || /\\|:|^\/|(^|\/)\.\.?(\/|$)/.test(key)) throw new Error('更新清單不正確：' + key);
      const cur = path.join(dir(), key), to = path.join(stage, key);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      if (shaFile(cur) === h) { fs.copyFileSync(cur, to); continue; }
      const b = await get(o.base + 'renderer/' + key.split('/').map(encodeURIComponent).join('/') + '?h=' + h.slice(0, 12));
      if (sha(b) !== h) throw new Error('更新檔核對不符：' + key);
      fs.writeFileSync(to, b);
    }
    const to = path.join(WEB(), m.version);
    rm(to);
    fs.renameSync(stage, to);
  } catch (e) { rm(stage); throw e; }
  ready = { appVersion: o.version, version: m.version };
  const tmp = path.join(WEB(), 'state.tmp');
  fs.writeFileSync(tmp, JSON.stringify(ready));
  fs.renameSync(tmp, path.join(WEB(), 'state.json'));
  return m.version;
}
function apply() {
  if (!ready) return false;
  const old = state;
  state = ready; ready = null;
  if (old && old.version !== state.version) rm(path.join(WEB(), old.version));
  return true;
}

async function download(url, file, hash, size) {
  const part = file + '.part';
  const h = crypto.createHash('sha256');
  let got = 0;
  const fd = fs.openSync(part, 'w');
  try {
    for await (const d of await open(url)) {
      got += d.length;
      if (got > size) break;
      h.update(d); fs.writeSync(fd, d);
    }
  } catch (e) { fs.closeSync(fd); rm(part); throw e; }
  fs.closeSync(fd);
  if (got !== size || h.digest('hex') !== hash) { rm(part); throw new Error('安裝檔核對不符'); }
  fs.renameSync(part, file);
}

/** 檢查新版安裝檔；背景下載、核對完成才回傳版本號 */
async function checkInstaller() {
  if (!o.canInstall) return null;
  const m = await manifest('installer.json');
  if (!m || !newer(m.version, o.version)) { pending = null; rm(INST()); return null; } // 已是最新：下載過的安裝檔清掉
  if (!HEX.test(m.sha256) || !(m.size > 0) || !/^[^\\/:]+\.exe$/.test(m.file)) return null;
  const d = INST();
  fs.mkdirSync(d, { recursive: true });
  for (const f of fs.readdirSync(d)) if (f !== m.file) rm(path.join(d, f));
  const file = path.join(d, m.file);
  if (shaFile(file) !== m.sha256) { pending = null; await download(o.base + 'download/' + encodeURIComponent(m.file), file, m.sha256, m.size); }
  pending = { version: m.version, file, sha256: m.sha256 };
  return m.version;
}

/** 安裝到原本的位置（/S 不跳畫面，需要時才跳 Windows 權限確認）；restart 時裝完自動重開 */
function installNow(restart) {
  if (!pending || installing || shaFile(pending.file) !== pending.sha256) return false;
  installing = true;
  const p = (o.spawn || spawn)(pending.file, ['/S', '--updated'].concat(restart ? ['--force-run'] : []), { detached: true, stdio: 'ignore' });
  p.on('error', () => { installing = false; });
  p.unref();
  return true;
}

module.exports = { init, dir, version, check, apply, checkInstaller, installNow };
