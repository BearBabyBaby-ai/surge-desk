'use strict';
const id = sd.query('id');
const $ = (i) => document.getElementById(i);
let info = null, last = null;
const MIME = 'application/x-surge-files';
const tiles = () => [...document.querySelectorAll('.tile')];
const picked = () => tiles().filter((t) => t.classList.contains('sel')).map((t) => t.dataset.p);
const pickOnly = (t) => { tiles().forEach((x) => x.classList.toggle('sel', x === t)); last = t; };

const typeName = (it) => (it.sys ? '系統' : it.isDir ? '資料夾' : /\.(lnk|url|appref-ms)$/i.test(it.path) ? '捷徑' : (/\.([^.\\/]+)$/.exec(it.path) || ['', '檔案'])[1].toUpperCase());
// 詳細資料、並排、內容才多寫日期、類型、大小
function tileText(it, v) {
  const fn = h('div', { class: 'fn' }, it.name), mt = (c, t) => h('span', { class: 'mt ' + c }, t);
  const time = it.mtime ? fmtDate(it.mtime) : '', size = it.isDir || it.sys ? '' : fmtSize(it.size), type = typeName(it);
  if (v === 'detail') return [fn, mt('m-time', time), mt('m-type', type), mt('m-size', size)];
  if (v === 'tiles') return [h('div', { class: 'tx' }, fn, mt('', type), size && mt('', size))];
  if (v === 'content') return [h('div', { class: 'tx' }, fn, mt('', [type, size].filter(Boolean).join('　')), time && mt('', '修改時間 ' + time))];
  return [fn];
}
$('bsort').innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M5 3v10M2.5 10.5 5 13l2.5-2.5M11 13V3M8.5 5.5 11 3l2.5 2.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
$('bview').innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 3h4v4H3zM9 3h4v4H9zM3 9h4v4H3zM9 9h4v4H9z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';
$('bsort').addEventListener('click', () => sd.invoke('fence:pick', id, 'sort'));
$('bview').addEventListener('click', () => sd.invoke('fence:pick', id, 'view'));

let seq = 0;
let more = () => {};
let items = null, drawn = 0; // 上次讀到的內容、畫到第幾次讀取
let waitNew = null, held = false; // 剛新增、等它出現就改名的檔案；正在改名時有變動先等改完再畫
async function load() {
  if (document.querySelector('.rn')) { held = true; return; }
  const my = ++seq;
  const inf = await sd.invoke('fence:info', id);
  const q = inf && inf.quote ? $('q').value.trim() : '';
  if (q) $('count').textContent = '搜尋中…';
  const got = inf && await sd.invoke('fence:items', id, q);
  if (my !== seq || !inf) return; // 讀取途中又有變動，只畫最新的
  if (document.querySelector('.rn')) { held = true; return; }
  info = inf; items = got;
  render(my);
}
// 換檢視：用手上的內容馬上重畫，不重讀資料夾；剛好在讀取就讓它讀完再畫一次
sd.on('fence:view', (v) => { if (!info) return; info.view = v; const reading = drawn !== seq; if (items) render(seq); if (reading) load(); });
function render(my) {
  drawn = my;
  $('fence').className = 'fence card cat-' + info.color + (info.min ? ' mini' : '');
  paint(info.tint);
  const mm = $('mm');
  mm.innerHTML = info.min ? ICON.max : ICON.min;
  mm.title = info.min ? '放大（回到原本的位置和大小）' : '縮小';
  mm.setAttribute('aria-label', info.min ? '放大' : '縮小');
  $('ficon').innerHTML = ICON.folder;
  if ($('name')) $('name').textContent = info.name; // 正在改名時先不動
  $('path').classList.toggle('hide', !!info.cat);
  $('qs').classList.toggle('hide', !info.quote);
  $('path').textContent = '對應資料夾　' + info.folder;
  $('path').title = info.folder || '';
  const head = $('head');
  head.querySelectorAll('.btn').forEach((b) => b.remove());
  if (info.collect) {
    const b = h('button', { class: 'btn', id: 'collect', onclick: () => sd.invoke(running ? 'collect:stop' : 'collect:start', id) });
    mm.before(b);
    setRunning(info.collecting);
  }
  const body = $('body'), keep = new Set(picked()), top = body.scrollTop, view = info.view || 'md';
  body.className = `body v-${view}${['list', 'detail', 'content'].includes(view) ? ' rows' : ''}`;
  body.innerHTML = '';
  if (items && items.error) { $('count').textContent = ''; body.append(h('div', { class: 'empty' }, items.error)); return; }
  $('count').textContent = items.length + ' 個';
  if (!items.length) body.append(h('div', { class: 'empty' }, info.quote && $('q').value.trim() ? '找不到符合的報價' : info.collect ? '按「收進散檔」把桌面檔案收進來' : info.own ? '把桌面圖示拖進來' : info.cat ? '桌面上沒有這類項目' : '資料夾是空的'));
  const add = (it) => {
    const img = h('img', { alt: '' });
    const t = h('div', { class: 'tile' + (keep.has(it.path) ? ' sel' : ''), draggable: info.quote ? 'false' : 'true', 'data-p': it.path, 'data-n': it.name, title: it.sys ? it.name : `${it.name}\n修改時間 ${fmtDate(it.mtime)}${it.isDir ? '' : '\n大小 ' + fmtSize(it.size)}` }, img, ...tileText(it, view));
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
    t.addEventListener('dblclick', () => sd.invoke(info.quote ? 'quote:open' : 'file:open', it.path));
    body.append(t);
    const icon = () => sd.invoke('file:icon', it.path, true).then((u) => { if (u) img.src = u; });
    if (['xl', 'lg', 'tiles', 'content'].includes(view)) sd.invoke('file:thumb', it.path, it.mtime).then((u) => { if (u) img.src = u; else icon(); }, icon); else icon();
  };
  let n = 0; // 報價可能有幾千個，捲到哪裡畫到哪裡
  more = (all) => { const to = all || !info.quote ? items.length : Math.min(items.length, n + 200); while (n < to) add(items[n++]); };
  do more(); while (!info.min && n < items.length && body.scrollHeight < top + body.clientHeight + 400);
  body.scrollTop = top;
  if (waitNew && items.some((i) => i.path === waitNew)) { const p = waitNew; waitNew = null; more(true); const t = tiles().find((x) => x.dataset.p === p); if (t) { t.scrollIntoView({ block: 'nearest' }); pickOnly(t); window.focus(); renameTile(p); } }
  if (info.cat) requestAnimationFrame(() => { if (my === seq) sd.invoke('fence:shown', id, info.rev, body.querySelectorAll('.tile').length); });
}

// 拖圖示：同一格換順序，拖到別格就移過去
const body = $('body');
let mark = null, before = null;
body.addEventListener('scroll', () => { if (info && info.quote && body.scrollTop + body.clientHeight > body.scrollHeight - 600) more(); });
let qt = null;
$('q').addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => { body.scrollTop = 0; load(); }, 250); });
$('q').addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('q').value) { $('q').value = ''; load(); } });
function unmark() { if (mark) mark.classList.remove('dl', 'dr'); mark = null; $('fence').classList.remove('over'); }
addEventListener('dragover', (e) => {
  e.preventDefault();
  const ours = e.dataTransfer.types.includes(MIME) && !(info && info.quote); // 報價只讀，不收檔案
  e.dataTransfer.dropEffect = ours ? 'move' : 'none';
  if (!ours) return;
  unmark();
  $('fence').classList.add('over');
  const l = tiles(), box = (t) => t.getBoundingClientRect(), low = l.length ? box(l[l.length - 1]).bottom + 3 : 0;
  const far = (t) => { const r = box(t); return Math.max(r.top - e.clientY, e.clientY - r.bottom, 0); };
  const near = Math.min(...l.map(far)), row = e.clientY > low ? [] : l.filter((t) => far(t) === near); // 最靠近的那一排；比最後一排還低就排最後
  const next = body.classList.contains('rows') ? l.find((t) => e.clientY < box(t).top + box(t).height / 2) || null : row.find((t) => { const r = t.getBoundingClientRect(); return e.clientX < r.left + r.width / 2; }) || (row.length && l[l.indexOf(row[row.length - 1]) + 1]) || null;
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
  if (!d || info.quote) return;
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
  if (info && info.quote && ['Delete', 'F2'].includes(e.key)) return;
  if (e.key === 'Delete' && p.length) sd.invoke('file:delete', p);
  else if (e.key === 'F2' && p.length === 1) renameTile(p[0]);
  else if (e.key === 'Enter' && p.length) p.forEach((x) => sd.invoke(info.quote ? 'quote:open' : 'file:open', x));
  else if (e.key === 'Escape') tiles().forEach((t) => t.classList.remove('sel'));
  else if (e.ctrlKey && e.key.toLowerCase() === 'a') { e.preventDefault(); more(true); tiles().forEach((t) => t.classList.add('sel')); }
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
  const done = (ok) => { if (end) return; end = true; t.draggable = true; inp.replaceWith(fn); if (ok && inp.value.trim() && inp.value.trim() !== was) sd.invoke('file:rename', p, inp.value, was); if (held) { held = false; load(); } };
  inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
  inp.addEventListener('dblclick', (e) => e.stopPropagation());
  inp.addEventListener('blur', () => done(true));
}
sd.on('file:rename', renameTile);
sd.on('file:new', (p) => { waitNew = p; load(); });

$('mm').addEventListener('click', () => sd.invoke('fence:min', id, !info.min));
dragWindow($('head'), (x, y) => sd.invoke('fence:drag', id, x, y), (x, y) => sd.invoke('fence:drop', id, x, y));
// 右鍵：按在圖示上是圖示的選單，其他地方是框框的選單
let ctxAt = 0;
function ctx(x, y) {
  if (Date.now() - ctxAt < 300) return; // 同一次右鍵只跳一個選單
  ctxAt = Date.now();
  const el = document.elementFromPoint(x, y), t = el && el.closest('.tile');
  if (el && el.closest('input')) return;
  if (!t) return sd.invoke('fence:menu', id, picked());
  if (!t.classList.contains('sel')) pickOnly(t);
  sd.invoke('file:menu', id, picked());
}
sd.on('fence:ctx', (p) => ctx(p[0], p[1]));
addEventListener('contextmenu', (e) => { e.preventDefault(); ctx(e.clientX, e.clientY); });
sd.on('fence:changed', load);
sd.on('fence:rename', () => {
  const name = $('name');
  if (!name) return;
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

// 自訂顏色：文字和框線照標題顏色自動調深淺，才看得清楚
const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
const lum = (x) => { const [r, g, b] = rgb(x).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const mix = (x, to, k) => '#' + rgb(x).map((v) => Math.round(v + (to - v) * k).toString(16).padStart(2, '0')).join('');
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
function textOn(bg) { const to = lum(bg) > 0.3 ? 0 : 255; for (let k = 0.5; k < 1; k += 0.05) { const c = mix(bg, to, k); if (ratio(c, bg) >= 5) return c; } return to ? '#ffffff' : '#000000'; }
function paint(t) {
  const st = $('fence').style, set = (k, v) => (v ? st.setProperty(k, v) : st.removeProperty(k));
  set('--p', t && t.p); set('--l', t && t.l);
  set('--t', t && (t.t || textOn(t.p))); set('--s', t && mix(t.p, lum(t.p) > 0.3 ? 0 : 255, 0.28));
  set('--ink', t && (t.t || textOn(t.l))); set('--mut', t && (t.t || textOn(t.l)));
}
sd.on('fence:color', () => {
  const old = document.querySelector('.tint');
  if (old) { old.remove(); return; }
  const was = info.tint, cs = getComputedStyle($('fence')), now = { p: cs.getPropertyValue('--p').trim(), l: cs.getPropertyValue('--l').trim() };
  if (was && was.t) now.t = was.t;
  const row = (k, name) => h('label', {}, h('span', {}, name), h('input', { type: 'color', value: now[k] || textOn(now.p), 'aria-label': name, oninput: (e) => { now[k] = e.target.value; paint(now); if (!now.t) box.querySelectorAll('input')[2].value = textOn(now.p); } }));
  const end = (v) => { info.tint = v; paint(v); box.remove(); if (v !== was) sd.invoke('fence:color', id, v); };
  const box = h('div', { class: 'tint' }, row('p', '標題顏色'), row('l', '底色'), row('t', '字的顏色'),
    h('div', { class: 'bs' }, h('button', { onclick: () => end(undefined) }, '恢復原本'), h('button', { onclick: () => end(was) }, '取消'), h('button', { class: 'pri', onclick: () => end({ ...now }) }, '完成')));
  $('fence').append(box);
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

// 四邊、四角拖曳調整寬度和高度
function resizeBy(el, dir) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    e.preventDefault(); e.stopPropagation();
    el.setPointerCapture(e.pointerId);
    const width = innerWidth, height = innerHeight, sx = e.screenX, sy = e.screenY;
    const kx = dir.includes('w') ? -1 : 1, ky = dir.includes('n') ? -1 : 1;
    let pend = null, raf = 0;
    const send = () => { raf = 0; sd.invoke('fence:resize', id, pend, dir); };
    const move = (ev) => {
      if (!pend && Math.abs(ev.screenX - sx) < 3 && Math.abs(ev.screenY - sy) < 3) return; // 只是點一下，不改大小
      pend = { width: width + (ev.screenX - sx) * kx, height: height + (ev.screenY - sy) * ky };
      if (!raf) raf = requestAnimationFrame(send);
    };
    const up = () => {
      for (const t of ['pointerup', 'pointercancel']) el.removeEventListener(t, up);
      el.removeEventListener('pointermove', move);
      if (raf) cancelAnimationFrame(raf);
      if (pend) send();
    };
    el.addEventListener('pointermove', move);
    for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, up);
  });
}
resizeBy($('grip'), 'se');
for (const d of ['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se']) {
  const el = h('div', { class: 'edge ' + d, title: d.length > 1 ? '拖曳調整寬度和高度' : /[we]/.test(d) ? '拖曳調整寬度' : '拖曳調整高度' });
  document.body.append(el);
  resizeBy(el, d);
}

load();
