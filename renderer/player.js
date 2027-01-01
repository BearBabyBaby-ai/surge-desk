'use strict';
const a = document.getElementById('a');
let files = [], i = -1;
const toUrl = (p) => 'file:///' + p.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/').replace(/^([A-Za-z])%3A/, '$1:');
const report = () => sd.send('player:state', { i, playing: !a.paused && !a.ended, cur: a.currentTime || 0, dur: isFinite(a.duration) ? a.duration : 0 });
async function load(n, play) {
  files = await sd.invoke('player:tracks');
  if (!files.length) { i = -1; report(); return; }
  i = (n + files.length) % files.length;
  a.src = toUrl(files[i]);
  if (play) a.play().catch(() => {});
  report();
}
sd.on('player:cmd', async (c) => {
  if (c.op === 'toggle') { if (i < 0) return load(0, true); if (a.paused) a.play().catch(() => {}); else a.pause(); }
  else if (c.op === 'next') load(i + 1, true);
  else if (c.op === 'prev') load(a.currentTime > 3 ? i : i - 1, true);
  else if (c.op === 'seek' && isFinite(a.duration)) a.currentTime = Math.max(0, Math.min(1, c.ratio)) * a.duration;
  report();
});
a.addEventListener('ended', () => load(i + 1, true));
['play', 'pause', 'loadedmetadata', 'seeked'].forEach((ev) => a.addEventListener(ev, report));
let last = 0;
a.addEventListener('timeupdate', () => { const n = Date.now(); if (n - last > 900) { last = n; report(); } });
