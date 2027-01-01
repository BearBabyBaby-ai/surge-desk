'use strict';
const a = document.getElementById('a');
let files = [], i = -1, loop = 'all', err = false, auto = false, fails = 0;
const toUrl = (p) => 'file:///' + p.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/').replace(/^([A-Za-z])%3A/, '$1:');
const report = () => sd.send('player:state', { i, err, playing: !a.paused && !a.ended, cur: a.currentTime || 0, dur: isFinite(a.duration) ? a.duration : 0 });
const clear = () => { i = -1; err = false; a.pause(); a.removeAttribute('src'); a.load(); report(); };
// next：播完自動接下一首（放不了的會跳過）
async function load(n, next) {
  files = await sd.invoke('player:tracks');
  if (!files.length) return clear();
  i = ((n % files.length) + files.length) % files.length;
  err = false; auto = !!next;
  a.src = toUrl(files[i]);
  a.play().catch(() => {});
  report();
}
sd.on('player:cmd', async (c) => {
  fails = 0;
  if (c.op === 'play') { files = await sd.invoke('player:tracks'); const n = files.indexOf(c.file); if (n >= 0) await load(n); }
  else if (c.op === 'toggle') { if (i < 0) return load(0); if (a.paused) a.play().catch(() => {}); else a.pause(); }
  else if (c.op === 'next') load(i + 1);
  else if (c.op === 'prev') load(a.currentTime > 3 ? i : i - 1);
  else if (c.op === 'seek' && isFinite(a.duration)) a.currentTime = Math.max(0, Math.min(1, c.ratio)) * a.duration;
  report();
});
// 歌單有變：正在播的繼續播，只更新它在歌單的位置；被移出就停
sd.on('music:tracks', async () => {
  const cur = files[i];
  files = await sd.invoke('player:tracks');
  if (i < 0) return;
  const n = files.indexOf(cur);
  if (n < 0) clear(); else { i = n; report(); }
});
const getLoop = async () => { loop = await sd.invoke('store:get', 'musicLoop', 'all'); };
sd.on('store:changed', (k) => { if (k === 'musicLoop') getLoop(); });
getLoop();
function after() {
  if (loop === 'one' && !err) { a.currentTime = 0; a.play().catch(() => {}); return; }
  if (loop === 'off' && i >= files.length - 1) { report(); return; }
  load(i + 1, true);
}
a.addEventListener('ended', after);
a.addEventListener('error', () => { err = true; report(); if (auto && ++fails < files.length) after(); });
a.addEventListener('playing', () => { fails = 0; });
['play', 'pause', 'loadedmetadata', 'seeked'].forEach((ev) => a.addEventListener(ev, report));
let last = 0;
a.addEventListener('timeupdate', () => { const n = Date.now(); if (n - last > 900) { last = n; report(); } });
