'use strict';
const $ = (i) => document.getElementById(i);
const KIND = { text: ['文字', 'k'], image: ['圖片', 'g'], secret: ['已加密', 'r'] };
let items = [], sel = null;
const thumbs = new Map();
$('enc').innerHTML = ICON.lock + '密碼等敏感內容在本機加密保存';

function kindOf(c) { return c.type === 'image' ? 'image' : c.sensitive ? 'secret' : 'text'; }
function preview1(c) {
  if (c.type === 'image') return c.ocr ? c.ocr.split('\n')[0] : c.ocr === null ? `圖片 ${c.w}×${c.h}・辨識中` : `圖片 ${c.w}×${c.h}`;
  if (c.sensitive) return '••••••••••';
  return c.text.replace(/\s+/g, ' ').trim();
}

async function load() {
  items = await sd.invoke('clip:list'); // 新的在前
  if (!sel || !items.find((x) => x.id === sel)) sel = items[0] ? items[0].id : null;
  drawList(); drawRight();
}
function drawList() {
  const left = $('left');
  left.innerHTML = '';
  if (!items.length) { left.append(h('div', { class: 'empty' }, '還沒有剪貼簿紀錄，複製文字或圖片就會出現在這裡')); return; }
  let lastDay = '';
  for (const c of items) {
    const day = fmtDate(c.time, false);
    if (day !== lastDay) { left.append(h('div', { class: 'day' }, day)); lastDay = day; }
    const k = KIND[kindOf(c)];
    const th = h('div', { class: 'th cat-' + k[1] });
    if (c.type === 'image') {
      const img = h('img', { alt: '' }); th.append(img);
      if (thumbs.has(c.id)) img.src = thumbs.get(c.id);
      else sd.invoke('clip:image', c.id).then((u) => { if (u) { thumbs.set(c.id, u); img.src = u; } });
    } else th.innerHTML = c.sensitive ? ICON.lock : '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h14M5 11h14M5 16h9" stroke="currentColor" stroke-width="2"/></svg>';
    const el = h('div', { class: 'it' + (c.id === sel ? ' sel' : ''), 'data-id': c.id }, th,
      h('div', { class: 'txt' }, h('div', { class: 'l1' }, h('span', { class: 'chip cat-' + k[1] }, k[0]), h('span', { class: 'mut nw small', style: 'font-size:12px' }, fmtTime(c.time))),
        h('div', { class: 'l2' }, preview1(c))));
    el.addEventListener('click', () => { sel = c.id; drawList(); drawRight(); });
    el.addEventListener('dblclick', () => paste(c));
    left.append(el);
  }
}
function drawRight() {
  const r = $('right');
  r.innerHTML = '';
  const c = items.find((x) => x.id === sel);
  if (!c) return;
  const k = KIND[kindOf(c)];
  r.append(h('div', { class: 'l1', style: 'display:flex;align-items:center;gap:8px' }, h('span', { class: 'chip cat-' + k[1] }, k[0]), h('span', { class: 'mut nw', style: 'font-size:13px' }, fmtDate(c.time))));
  const pv = h('div', { class: 'pv' });
  const acts = h('div', { class: 'acts' });
  if (c.type === 'image') {
    const img = h('img', { alt: '剪貼簿圖片' }); pv.append(img);
    const u = thumbs.get(c.id); if (u) img.src = u; else sd.invoke('clip:image', c.id).then((x) => { if (x) img.src = x; });
    const ocr = h('div', { class: 'card ocr cat-g' }, h('div', { class: 'card-h' }, h('span', { class: 'nw' }, '圖中文字（本機離線辨識）')),
      h('pre', null, c.ocr === null ? '辨識中…' : c.ocr ? c.ocr : '這張圖片沒有辨識到文字'));
    r.append(pv, ocr);
    acts.append(btn('複製圖片', () => sd.invoke('clip:copy', c.id, 'image')));
    if (c.ocr) acts.append(btn('複製文字', () => sd.invoke('clip:copy', c.id, 'text')));
    acts.append(btn('貼上', () => paste(c), true));
  } else if (c.sensitive) {
    pv.append(h('div', { class: 'masked', html: ICON.lock + '<div>敏感內容已遮蔽，在本機加密保存</div>' }));
    r.append(pv);
    acts.append(btn('複製文字', () => sd.invoke('clip:copy', c.id, 'text')), btn('貼上', () => paste(c), true));
  } else {
    pv.append(h('pre', null, c.text));
    r.append(pv);
    acts.append(btn('複製文字', () => sd.invoke('clip:copy', c.id, 'text')), btn('貼上', () => paste(c), true));
  }
  r.append(acts);
}
function btn(t, fn, pri) { const b = h('button', { class: 'btn' + (pri ? ' pri' : '') }, t); b.addEventListener('click', fn); return b; }
function paste(c) { sd.invoke('clip:paste', c.id, c.type === 'image' ? 'image' : 'text'); }

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { sd.invoke('popup:hide'); return; }
  const i = items.findIndex((x) => x.id === sel);
  if (e.key === 'ArrowDown' && i < items.length - 1) { sel = items[i + 1].id; drawList(); drawRight(); scrollSel(); e.preventDefault(); }
  else if (e.key === 'ArrowUp' && i > 0) { sel = items[i - 1].id; drawList(); drawRight(); scrollSel(); e.preventDefault(); }
  else if (e.key === 'Enter' && i >= 0) paste(items[i]);
});
function scrollSel() { const el = document.querySelector('.it.sel'); if (el) el.scrollIntoView({ block: 'nearest' }); }
sd.on('clip:changed', load);
sd.on('popup:shown', () => { sel = null; load(); });
load();
