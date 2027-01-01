'use strict';
const id = sd.query('id');
const $ = (i) => document.getElementById(i);
let info = null, sel = null;

let seq = 0;
async function load() {
  const my = ++seq;
  const inf = await sd.invoke('fence:info', id);
  const items = inf && await sd.invoke('fence:items', id);
  if (my !== seq || !inf) return; // 讀取途中又有變動，只畫最新的
  info = inf;
  $('fence').className = 'fence card cat-' + info.color + (info.min ? ' mini' : '');
  const mm = $('mm');
  mm.innerHTML = info.min ? ICON.max : ICON.min;
  mm.title = info.min ? '放大（回到原本的位置和大小）' : '縮小';
  mm.setAttribute('aria-label', info.min ? '放大' : '縮小');
  $('ficon').innerHTML = ICON.folder;
  $('name').textContent = info.name;
  $('path').classList.toggle('hide', !!info.cat);
  $('path').textContent = '對應資料夾　' + info.folder;
  $('path').title = info.folder || '';
  const head = $('head');
  head.querySelectorAll('.btn').forEach((b) => b.remove());
  if (info.collect) {
    const b = h('button', { class: 'btn', id: 'collect', onclick: () => sd.invoke(running ? 'collect:stop' : 'collect:start', id) });
    mm.before(b);
    setRunning(info.collecting);
  }
  const body = $('body');
  body.innerHTML = '';
  if (items && items.error) { $('count').textContent = ''; body.append(h('div', { class: 'empty' }, items.error)); return; }
  $('count').textContent = items.length + ' 個';
  if (!items.length) body.append(h('div', { class: 'empty' }, info.collect ? '按「收進散檔」把桌面檔案收進來' : info.cat ? '桌面上沒有這類項目' : '資料夾是空的'));
  for (const it of items) {
    const img = h('img', { alt: '' });
    const t = h('div', { class: 'tile', title: it.sys ? it.name : `${it.name}\n修改時間 ${fmtDate(it.mtime)}${it.isDir ? '' : '\n大小 ' + fmtSize(it.size)}` }, img, h('div', { class: 'fn' }, it.name));
    t.addEventListener('click', () => { if (sel) sel.classList.remove('sel'); sel = t; t.classList.add('sel'); });
    t.addEventListener('dblclick', () => sd.invoke('file:open', it.path));
    t.addEventListener('contextmenu', (e) => { e.preventDefault(); sd.invoke('file:menu', it.path); });
    body.append(t);
    sd.invoke('file:icon', it.path, true).then((u) => { if (u) img.src = u; });
  }
  if (info.cat) requestAnimationFrame(() => { if (my === seq) sd.invoke('fence:shown', id, info.rev, body.querySelectorAll('.tile').length); });
}

$('mm').addEventListener('click', () => sd.invoke('fence:min', id, !info.min));
dragWindow($('head'), (x, y) => sd.invoke('fence:drag', id, x, y), (x, y) => sd.invoke('fence:drop', id, x, y));
$('head').addEventListener('contextmenu', (e) => { e.preventDefault(); sd.invoke('fence:menu', id); });
sd.on('fence:changed', load);
sd.on('fence:rename', () => {
  const name = $('name');
  const inp = h('input', { value: info.name, 'aria-label': '格子名稱' });
  name.replaceWith(inp);
  inp.focus(); inp.select();
  const done = async (ok) => {
    if (ok && inp.value.trim()) await sd.invoke('fence:rename', id, inp.value);
    inp.replaceWith(name);
    load();
  };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
  inp.addEventListener('blur', () => done(true));
});

let running = false;
function setRunning(on) { // 收檔時按鈕變成「停止」
  running = !!on;
  const b = $('collect');
  if (!b) return;
  b.textContent = running ? '停止' : '收進散檔';
  b.title = running ? '停止收檔，已收好的保留，桌面原檔不動' : '把桌面上的檔案複製到這裡並逐一核對，原檔不刪';
}
sd.on('collect:progress', (p) => {
  setRunning(p.phase === 'copy' || p.phase === 'verify');
  const box = $('prog');
  box.classList.remove('hide');
  if (p.phase === 'error') { $('p1').textContent = '收納失敗'; $('p2').textContent = p.message; $('p2').className = 'nw bad'; return; }
  $('p1').textContent = `複製 ${p.copied}/${p.total}　核對 ${p.verified}/${p.total}`;
  const pct = p.total ? ((p.copied + p.verified) / (p.total * 2)) * 100 : 100;
  $('pbar').style.width = pct + '%';
  if (p.phase === 'stopped') { $('p2').textContent = `已停止・收好 ${p.done} 個`; $('p2').className = 'nw mut'; } else if (p.phase === 'done') {
    if (p.failed && p.failed.length) { $('p2').textContent = `${p.failed.length} 個沒收好・原檔未刪`; $('p2').className = 'nw bad'; }
    else { $('p2').textContent = '完成・原檔未刪'; $('p2').className = 'nw ok'; }
  } else { $('p2').textContent = p.phase === 'copy' ? '複製中' : '核對中'; $('p2').className = 'nw mut'; }
});

// 右下角拖曳調整大小
$('grip').addEventListener('pointerdown', async (e) => {
  e.preventDefault();
  const g = e.currentTarget;
  g.setPointerCapture(e.pointerId);
  const start = await sd.invoke('fence:bounds');
  const sx = e.screenX, sy = e.screenY;
  let pend = null, raf = 0;
  const move = (ev) => {
    pend = { x: start.x, y: start.y, width: start.width + (ev.screenX - sx), height: start.height + (ev.screenY - sy) };
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; sd.invoke('fence:resize', id, pend); });
  };
  const up = () => { g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); if (pend) sd.invoke('fence:resize', id, pend); };
  g.addEventListener('pointermove', move);
  g.addEventListener('pointerup', up);
});

load();
