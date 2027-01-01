'use strict';
const id = sd.query('id');
const $ = (i) => document.getElementById(i);
let info = null, last = null;
const MIME = 'application/x-surge-files';
const tiles = () => [...document.querySelectorAll('.tile')];
const picked = () => tiles().filter((t) => t.classList.contains('sel')).map((t) => t.dataset.p);
const pickOnly = (t) => { tiles().forEach((x) => x.classList.toggle('sel', x === t)); last = t; };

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
  const body = $('body'), keep = new Set(picked()), top = body.scrollTop;
  body.innerHTML = '';
  if (items && items.error) { $('count').textContent = ''; body.append(h('div', { class: 'empty' }, items.error)); return; }
  $('count').textContent = items.length + ' 個';
  if (!items.length) body.append(h('div', { class: 'empty' }, info.collect ? '按「收進散檔」把桌面檔案收進來' : info.cat ? '桌面上沒有這類項目' : '資料夾是空的'));
  for (const it of items) {
    const img = h('img', { alt: '' });
    const t = h('div', { class: 'tile' + (keep.has(it.path) ? ' sel' : ''), draggable: 'true', 'data-p': it.path, 'data-n': it.name, title: it.sys ? it.name : `${it.name}\n修改時間 ${fmtDate(it.mtime)}${it.isDir ? '' : '\n大小 ' + fmtSize(it.size)}` }, img, h('div', { class: 'fn' }, it.name));
    t.addEventListener('click', (e) => {
      if (e.ctrlKey) { t.classList.toggle('sel'); last = t; } else if (e.shiftKey && last && last.isConnected) {
        const l = tiles(), a = l.indexOf(last), b = l.indexOf(t);
        l.forEach((x, i) => x.classList.toggle('sel', i >= Math.min(a, b) && i <= Math.max(a, b)));
      } else pickOnly(t);
    });
    t.addEventListener('dragstart', (e) => {
      if (!t.classList.contains('sel')) pickOnly(t);
      e.dataTransfer.setData(MIME, JSON.stringify(picked()));
      e.dataTransfer.effectAllowed = 'move';
    });
    t.addEventListener('dblclick', () => sd.invoke('file:open', it.path));
    t.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!t.classList.contains('sel')) pickOnly(t); sd.invoke('file:menu', id, picked()); });
    body.append(t);
    sd.invoke('file:icon', it.path, true).then((u) => { if (u) img.src = u; });
  }
  body.scrollTop = top;
  if (info.cat) requestAnimationFrame(() => { if (my === seq) sd.invoke('fence:shown', id, info.rev, body.querySelectorAll('.tile').length); });
}

// 拖圖示：同一格換順序，拖到別格就移過去
const body = $('body');
let mark = null, before = null;
function unmark() { if (mark) mark.classList.remove('dl', 'dr'); mark = null; $('fence').classList.remove('over'); }
addEventListener('dragover', (e) => {
  e.preventDefault();
  const ours = e.dataTransfer.types.includes(MIME);
  e.dataTransfer.dropEffect = ours ? 'move' : 'none';
  if (!ours) return;
  unmark();
  $('fence').classList.add('over');
  const l = tiles(), box = (t) => t.getBoundingClientRect(), low = l.length ? box(l[l.length - 1]).bottom + 3 : 0;
  const far = (t) => { const r = box(t); return Math.max(r.top - e.clientY, e.clientY - r.bottom, 0); };
  const near = Math.min(...l.map(far)), row = e.clientY > low ? [] : l.filter((t) => far(t) === near); // 最靠近的那一排；比最後一排還低就排最後
  const next = row.find((t) => { const r = t.getBoundingClientRect(); return e.clientX < r.left + r.width / 2; }) || (row.length && l[l.indexOf(row[row.length - 1]) + 1]) || null;
  before = next;
  mark = next || l[l.length - 1] || null;
  if (mark) mark.classList.add(next ? 'dl' : 'dr');
});
// 剛跨過圖示邊界就放開也要算數，所以進入時就先說可以放
addEventListener('dragenter', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = e.dataTransfer.types.includes(MIME) ? 'move' : 'none'; });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) unmark(); });
addEventListener('dragend', unmark);
addEventListener('drop', (e) => {
  e.preventDefault();
  const d = e.dataTransfer.getData(MIME);
  unmark();
  if (!d) return;
  const paths = JSON.parse(d), all = tiles().map((t) => t.dataset.p);
  let b = before; // 放在自己選的那幾個前面時，改找後面第一個沒選的
  while (b && paths.includes(b.dataset.p)) b = b.nextElementSibling;
  sd.invoke('file:move', paths, id, b ? b.dataset.p : null, all);
});
// 空白處拖曳框選
body.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || e.target.closest('.tile') || e.offsetX >= body.clientWidth) return;
  const old = new Set(e.ctrlKey ? picked() : []), x = e.clientX, y = e.clientY, box = h('div', { class: 'lasso' });
  tiles().forEach((t) => t.classList.toggle('sel', old.has(t.dataset.p)));
  document.body.append(box);
  body.setPointerCapture(e.pointerId);
  const move = (v) => {
    const r = { l: Math.min(x, v.clientX), t: Math.min(y, v.clientY), r: Math.max(x, v.clientX), b: Math.max(y, v.clientY) };
    box.style.cssText = `left:${r.l}px;top:${r.t}px;width:${r.r - r.l}px;height:${r.b - r.t}px`;
    tiles().forEach((t) => { const q = t.getBoundingClientRect(); t.classList.toggle('sel', old.has(t.dataset.p) || (q.left < r.r && q.right > r.l && q.top < r.b && q.bottom > r.t)); });
  };
  const up = () => { box.remove(); for (const [k, f] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]]) body.removeEventListener(k, f); };
  body.addEventListener('pointermove', move); body.addEventListener('pointerup', up); body.addEventListener('pointercancel', up);
});
document.addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('input')) return;
  const p = picked();
  if (e.key === 'Delete' && p.length) sd.invoke('file:delete', p);
  else if (e.key === 'F2' && p.length === 1) renameTile(p[0]);
  else if (e.key === 'Enter' && p.length) p.forEach((x) => sd.invoke('file:open', x));
  else if (e.key === 'Escape') tiles().forEach((t) => t.classList.remove('sel'));
  else if (e.ctrlKey && e.key.toLowerCase() === 'a') { e.preventDefault(); tiles().forEach((t) => t.classList.add('sel')); }
});
function renameTile(p) {
  const t = tiles().find((x) => x.dataset.p === p);
  if (!t || p.startsWith('::')) return;
  const fn = t.querySelector('.fn'), was = t.dataset.n, inp = h('input', { class: 'rn', value: was, 'aria-label': '新名稱' });
  let end = false;
  fn.replaceWith(inp);
  t.draggable = false;
  inp.focus();
  const dot = was.lastIndexOf('.');
  inp.setSelectionRange(0, dot > 0 ? dot : was.length);
  const done = (ok) => { if (end) return; end = true; t.draggable = true; inp.replaceWith(fn); if (ok && inp.value.trim() && inp.value.trim() !== was) sd.invoke('file:rename', p, inp.value, was); };
  inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
  inp.addEventListener('dblclick', (e) => e.stopPropagation());
  inp.addEventListener('blur', () => done(true));
}
sd.on('file:rename', renameTile);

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
