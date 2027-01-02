// 待辦、隨記的「查看」：左邊清單、右邊詳細內容（樣子跟剪貼簿紀錄一樣）
'use strict';
const $ = (i) => document.getElementById(i);
let kind = 'todo', items = [], sel = null, seq = 0;
$('x').innerHTML = ICON.x;
$('x').addEventListener('click', () => sd.invoke('popup:hide'));
const due = (t) => t.at + (t.hasTime ? 0 : 86399999); // 沒寫時間的算到那天結束
const late = (t) => !t.done && t.at != null && due(t) < Date.now();
const spanOf = (ms) => { const m = Math.max(1, Math.round(ms / 60000)); return m < 60 ? `${m} 分鐘` : m < 1440 ? `${Math.round(m / 60)} 小時` : `${Math.round(m / 1440)} 天`; };
// 狀態標籤：[文字, 顏色]
function state(x) {
  if (kind === 'todo') return x.done ? ['已完成', 'g'] : late(x) ? ['已逾期', 'r'] : ['未完成', 'y'];
  return x.saving ? ['記帳中', 'y'] : x.led ? ['還沒記帳', 'r'] : x.cloud ? ['已在雲端', 'g'] : ['存在這台電腦', 'c'];
}
const when = (x) => (kind === 'todo' ? (x.done ? (x.doneAt ? fmtDate(x.doneAt) : '') : x.at != null ? fmtDate(x.at, x.hasTime) : '') : fmtDate(x.made));
function facts(x) {
  const made = ['建立時間', x.made ? fmtDate(x.made) : '沒有紀錄'];
  if (kind === 'memo') return [made, ...(x.err ? [['狀況', x.err]] : [])];
  return [['進度', x.done ? '已完成' : x.at == null ? '未完成' : late(x) ? `未完成，逾期 ${spanOf(Date.now() - due(x))}` : `未完成，還有 ${spanOf(due(x) - Date.now())}`],
    ['預定時間', x.at != null ? fmtDate(x.at, x.hasTime) : '沒有設定'], made, ['完成時間', x.done ? (x.doneAt ? fmtDate(x.doneAt) : '沒有紀錄') : '還沒完成']];
}
async function load() {
  const my = ++seq, k = await sd.invoke('note:viewKind'), l = k === 'memo' ? await sd.invoke('note:list') : await sd.invoke('store:get', 'todos', []);
  if (my !== seq) return;
  if (k !== kind) { sel = null; kind = k; }
  const byAt = (a, b) => (a.at == null) - (b.at == null) || (a.at || 0) - (b.at || 0);
  items = k === 'memo' ? l : [...l.filter((t) => !t.done).sort(byAt), ...l.filter((t) => t.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0))];
  if (!items.some((x) => x.id === sel)) sel = items[0] ? items[0].id : null;
  draw();
}
function draw() {
  const todo = kind === 'todo', done = items.filter((x) => x.done).length, pct = items.length ? Math.round(done / items.length * 100) : 0;
  document.querySelector('.box').className = 'box glass cat-' + (todo ? 'l' : 'b');
  $('name').textContent = todo ? '待辦' : '隨記';
  $('sum').textContent = todo ? `全部 ${items.length} 件，完成 ${done} 件（${pct}%）` : `全部 ${items.length} 則`;
  const left = $('left'), top = left.scrollTop;
  left.replaceChildren(...(items.length ? items.map((x) => {
    const s = state(x);
    return h('div', { class: 'it' + (x.id === sel ? ' sel' : ''), onclick: () => { sel = x.id; draw(); } }, h('div', { class: 'txt' },
      h('div', { class: 'l1' }, h('span', { class: 'chip cat-' + s[1] }, s[0]), h('span', { class: 'mut nw when' }, when(x))), h('div', { class: 'l2' }, x.text.replace(/\s+/g, ' '))));
  }) : [h('div', { class: 'empty' }, todo ? '還沒有待辦' : '還沒有隨記')]));
  left.scrollTop = top;
  const x = items.find((i) => i.id === sel);
  if (!x) return $('right').replaceChildren();
  const s = state(x), copy = h('button', { class: 'btn pri', onclick: () => { sd.invoke('quote:copy', x.text); copy.textContent = '已複製'; setTimeout(() => { copy.textContent = '複製文字'; }, 1500); } }, '複製文字');
  $('right').replaceChildren(h('div', { class: 'rh' }, h('span', { class: 'nw' }, todo ? '待辦內容' : '隨記內容'), h('span', { class: 'chip cat-' + s[1] }, s[0])),
    h('div', { class: 'pv' }, h('pre', null, x.text)), h('div', { class: 'info' }, facts(x).flatMap(([a, b]) => [h('span', null, a), h('span', null, b)])), h('div', { class: 'acts' }, copy));
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { sd.invoke('popup:hide'); return; }
  const i = items.findIndex((x) => x.id === sel), n = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : -1;
  if (!items[n]) return;
  e.preventDefault(); sel = items[n].id; draw();
  document.querySelector('.it.sel').scrollIntoView({ block: 'nearest' });
});
sd.on('store:changed', (k) => { if (k === 'todos' || k === 'notes') load(); });
sd.on('popup:shown', () => { sel = null; load(); });
load();
