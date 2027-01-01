'use strict';
const $ = (i) => document.getElementById(i);
$('qi').innerHTML = ICON.search;
const ROW = 64;
let qid = 0, total = 0, selIdx = 0, toks = [];
const cache = new Map(); // offset(每 60 筆一段) → rows
const pendingSeg = new Set();
const list = $('list'), spacer = $('spacer');

function hl(name) {
  let s = esc(name);
  for (const t of toks) {
    if (!t) continue;
    const re = new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), 'gi');
    s = s.replace(re, (m) => '\u0001' + m + '\u0002');
  }
  return s.replace(/\u0001/g, '<mark>').replace(/\u0002/g, '</mark>');
}

async function updateScope() {
  const st = await sd.invoke('search:state');
  $('scope').textContent = '搜尋範圍：全部磁碟' + (st.done ? `　已建立 ${st.count.toLocaleString()} 筆` : `　索引建立中 ${st.count.toLocaleString()} 筆`);
}
sd.on('search:progress', (st) => { updateScope(); if (st.done && $('q').value.trim()) run(); });

let timer = null;
$('q').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 150); });
async function run() {
  const q = $('q').value.trim();
  toks = q.toLowerCase().split(/\s+/).filter(Boolean);
  const my = ++qid;
  cache.clear(); pendingSeg.clear();
  if (!q) { total = 0; $('count').textContent = ''; draw(); return; }
  const r = await sd.invoke('search:query', my, q);
  if (my !== qid) return;
  total = r.total; selIdx = 0;
  $('count').textContent = `找到 ${total.toLocaleString()} 筆・依修改時間排列` + (r.indexing ? '（索引還在建立）' : '');
  list.scrollTop = 0;
  draw();
}

function seg(i) { return Math.floor(i / 60) * 60; }
async function fetchSeg(off) {
  if (cache.has(off) || pendingSeg.has(off)) return;
  pendingSeg.add(off);
  const my = qid;
  const r = await sd.invoke('search:slice', my, off, 60);
  if (my !== qid) return;
  cache.set(off, r.rows);
  pendingSeg.delete(off);
  draw();
}
function rowAt(i) { const s = cache.get(seg(i)); return s ? s[i - seg(i)] : null; }

function draw() {
  spacer.style.height = total * ROW + 'px';
  list.querySelectorAll('.row, .empty').forEach((x) => x.remove());
  if (!total) { if ($('q').value.trim()) list.append(h('div', { class: 'empty' }, '找不到符合的檔案或資料夾')); return; }
  const first = Math.max(0, Math.floor(list.scrollTop / ROW) - 4);
  const last = Math.min(total - 1, Math.ceil((list.scrollTop + list.clientHeight) / ROW) + 4);
  for (let i = first; i <= last; i++) {
    const r = rowAt(i);
    if (!r) { fetchSeg(seg(i)); continue; }
    const img = h('img', { alt: '' });
    const el = h('div', { class: 'row' + (i === selIdx ? ' sel' : ''), style: `top:${i * ROW}px`, title: r.path },
      img,
      h('div', { class: 'nm' }, h('div', { class: 'n1', html: hl(r.name) }), h('div', { class: 'n2' }, r.path.slice(0, r.path.length - r.name.length).replace(/[\\/]$/, '') || r.path)),
      h('span', { class: 'sz nw' }, r.isDir ? '資料夾' : fmtSize(r.size)),
      h('span', { class: 'tm nw' }, fmtDate(r.mtime)));
    el.addEventListener('click', () => { selIdx = i; draw(); });
    el.addEventListener('dblclick', () => open(r));
    list.append(el);
    sd.invoke('file:icon', r.path, false).then((u) => { if (u) img.src = u; });
  }
}
list.addEventListener('scroll', () => requestAnimationFrame(draw));
function open(r) { if (!r) return; sd.invoke('file:open', r.path); sd.invoke('popup:hide'); }
function ensureVisible() {
  const top = selIdx * ROW;
  if (top < list.scrollTop) list.scrollTop = top;
  else if (top + ROW > list.scrollTop + list.clientHeight) list.scrollTop = top + ROW - list.clientHeight;
  draw();
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { sd.invoke('popup:hide'); return; }
  if (!total) return;
  if (e.key === 'ArrowDown') { selIdx = Math.min(total - 1, selIdx + 1); ensureVisible(); e.preventDefault(); }
  else if (e.key === 'ArrowUp') { selIdx = Math.max(0, selIdx - 1); ensureVisible(); e.preventDefault(); }
  else if (e.key === 'PageDown') { selIdx = Math.min(total - 1, selIdx + 8); ensureVisible(); e.preventDefault(); }
  else if (e.key === 'PageUp') { selIdx = Math.max(0, selIdx - 8); ensureVisible(); e.preventDefault(); }
  else if (e.key === 'Enter') { open(rowAt(selIdx)); }
});
sd.on('popup:shown', () => { const q = $('q'); q.focus(); q.select(); updateScope(); });
updateScope();
