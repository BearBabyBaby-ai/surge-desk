// 待辦、隨記的「查看」：左邊清單、右邊詳細內容，可新增、修改、刪除（樣子跟剪貼簿紀錄一樣）
'use strict';
const $ = (i) => document.getElementById(i);
let kind = 'todo', items = [], sel = null, seq = 0;
let edit = null, box = null, was = ''; // edit：正在輸入的那一則（'new'＝新增）；was：開始輸入時的文字
$('x').innerHTML = ICON.x;
$('x').addEventListener('click', () => sd.invoke('popup:hide'));
$('add').addEventListener('click', () => startEdit('new'));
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
  if (k !== kind) { sel = null; edit = null; kind = k; }
  const byAt = (a, b) => (a.at == null) - (b.at == null) || (a.at || 0) - (b.at || 0);
  items = k === 'memo' ? l : [...l.filter((t) => !t.done).sort(byAt), ...l.filter((t) => t.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0))];
  if (!items.some((x) => x.id === sel)) sel = items[0] ? items[0].id : null;
  if (edit && edit !== 'new' && !items.some((x) => x.id === edit)) edit = null;
  draw();
}

// ───── 新增、修改、刪除 ─────
let sayT = null;
function say(t) { $('msg').textContent = t || ''; clearTimeout(sayT); if (t) sayT = setTimeout(() => say(''), 8000); }
const dirty = () => !!(edit && box && box.value.trim() !== was.trim()); // 打到一半的字不能弄丟
function leave() {
  if (dirty()) { say('先按儲存或取消'); box.focus(); return false; }
  edit = null;
  return true;
}
function pick(id) { if (leave()) { sel = id; draw(); } }
function startEdit(id) {
  if (!leave()) return;
  const x = items.find((i) => i.id === id);
  was = x ? (kind === 'todo' && x.at ? fmtDate(x.at, x.hasTime) + ' ' : '') + x.text : '';
  edit = id; box = null; say(''); draw();
}
const stopEdit = () => { edit = null; say(''); draw(); };
const lock = (on) => document.querySelectorAll('.acts .btn').forEach((b) => { b.disabled = on; });
async function save() {
  const text = box.value.trim();
  if (!text) { say('請輸入內容'); box.focus(); return; }
  const id = edit === 'new' ? null : edit, before = new Set(items.map((x) => x.id));
  lock(true);
  let r;
  try { r = (await sd.invoke(kind === 'todo' ? 'todo:save' : 'note:save', id, text)) || {}; } catch (e) { lock(false); say('沒有存成，請再試一次'); return; }
  edit = null;
  await load();
  const fresh = id ? null : items.find((x) => !before.has(x.id));
  if (fresh) { sel = fresh.id; draw(); }
  say(r.booked ? '已記帳：' + r.booked.map((v) => `${v['收支']} ${v['項目']} $${Number(v['金額']).toLocaleString()}`).join('、') : r.pw ? '還沒輸入連線密碼，這筆還沒記帳' : r.error || '已儲存');
}
async function del(x, b) { // 按兩次才刪
  if (!b.classList.contains('sure')) {
    b.classList.add('sure'); b.textContent = '確定刪除';
    setTimeout(() => { b.classList.remove('sure'); b.textContent = '刪除'; }, 4000);
    return;
  }
  const i = items.findIndex((y) => y.id === x.id), next = items[i + 1] || items[i - 1];
  lock(true);
  sel = next ? next.id : null;
  await sd.invoke(kind === 'todo' ? 'todo:del' : 'note:del', x.id);
  await load();
  say('已刪除');
}
const btn = (t, fn, c) => h('button', { class: 'btn ' + (c || ''), onclick: (e) => fn(e.currentTarget) }, t);
function drawEdit() {
  const todo = kind === 'todo';
  if (box && box.isConnected && box.dataset.id === edit) return; // 正在打字，不要重畫掉
  box = h('textarea', { class: 'ed', placeholder: todo ? '例如：明天 9 點 寄報價' : '打什麼都可以；打「午餐 120」會直接記帳', 'aria-label': todo ? '待辦內容' : '隨記內容', 'data-id': edit });
  box.value = was;
  box.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save(); } else if (e.key === 'Escape') { e.stopPropagation(); stopEdit(); }
  });
  $('right').replaceChildren(h('div', { class: 'rh' }, h('span', { class: 'nw' }, (edit === 'new' ? '新增' : '修改') + (todo ? '待辦' : '隨記'))), box,
    h('div', { class: 'mut hint' }, (todo ? '日期、時間直接打在裡面就會認得。' : '') + 'Enter 儲存，Shift＋Enter 換行，Esc 取消'),
    h('div', { class: 'acts' }, btn('取消', stopEdit), btn('儲存', save, 'pri')));
  box.focus();
}

function draw() {
  const todo = kind === 'todo', done = items.filter((x) => x.done).length, pct = items.length ? Math.round(done / items.length * 100) : 0;
  document.querySelector('.box').className = 'box glass cat-' + (todo ? 'l' : 'b');
  $('name').textContent = todo ? '待辦' : '隨記';
  $('sum').textContent = todo ? `全部 ${items.length} 件，完成 ${done} 件（${pct}%）` : `全部 ${items.length} 則`;
  const left = $('left'), top = left.scrollTop;
  left.replaceChildren(...(items.length ? items.map((x) => {
    const s = state(x);
    return h('div', { class: 'it' + (x.id === sel && edit !== 'new' ? ' sel' : ''), onclick: () => pick(x.id) }, h('div', { class: 'txt' },
      h('div', { class: 'l1' }, h('span', { class: 'chip cat-' + s[1] }, s[0]), h('span', { class: 'mut nw when' }, when(x))), h('div', { class: 'l2' }, x.text.replace(/\s+/g, ' '))));
  }) : [h('div', { class: 'empty' }, todo ? '還沒有待辦' : '還沒有隨記')]));
  left.scrollTop = top;
  if (edit) { drawEdit(); return; }
  const x = items.find((i) => i.id === sel);
  if (!x) { $('right').replaceChildren(); return; }
  const s = state(x);
  $('right').replaceChildren(h('div', { class: 'rh' }, h('span', { class: 'nw' }, todo ? '待辦內容' : '隨記內容'), h('span', { class: 'chip cat-' + s[1] }, s[0])),
    h('div', { class: 'pv' }, h('pre', null, x.text)), h('div', { class: 'info' }, facts(x).flatMap(([a, b]) => [h('span', null, a), h('span', null, b)])),
    h('div', { class: 'acts' }, !x.saving && btn('刪除', (b) => del(x, b), 'del'),
      btn('複製文字', () => { sd.invoke('quote:copy', x.text); say('已複製'); }),
      !x.saving && btn('修改', () => startEdit(x.id)),
      todo && btn(x.done ? '改成未完成' : '完成', async () => { await sd.invoke('todo:save', x.id, null, !x.done); await load(); }, 'pri')));
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { sd.invoke('popup:hide'); return; }
  if (edit) return;
  const i = items.findIndex((x) => x.id === sel), n = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : -1;
  if (!items[n]) return;
  e.preventDefault(); sel = items[n].id; draw();
  document.querySelector('.it.sel').scrollIntoView({ block: 'nearest' });
});
sd.on('store:changed', (k) => { if (k === 'todos' || k === 'notes') load(); });
sd.on('popup:shown', () => { if (!dirty()) { edit = null; sel = null; } load(); }); // 打到一半切去別的程式，回來字還在
load();
