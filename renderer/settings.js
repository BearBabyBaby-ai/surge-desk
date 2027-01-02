'use strict';
const list = document.getElementById('list');
const act = (label, op, cls, k) => h('button', { class: 'row ' + (cls || ''), onclick: () => sd.invoke('settings:do', op) }, label, k && h('span', { class: 'k' }, k));
const sw = (label, op, on, arg) => h('button', { class: 'row' + (on ? ' on' : ''), role: 'switch', 'aria-checked': String(!!on), onclick: async () => { await sd.invoke('settings:do', op, arg); draw(); } }, label, h('span', { class: 'sw' }));
let typing = false;
function pwRow(s) { // 記帳、待辦雲端用的連線密碼
  if (s.webOn) return [h('div', { class: 'row still' }, s.todo === 'old' ? '已連線（雲端程式還沒更新，待辦先存在這台電腦）' : '記帳、待辦已連線', h('button', { class: 'btn sm k', onclick: async () => { await sd.invoke('settings:do', 'webOut'); draw(); } }, '登出'))];
  if (!typing) return [h('button', { class: 'row', onclick: () => { typing = true; draw(); } }, '輸入連線密碼', h('span', { class: 'k' }, '生日、收支、待辦'))];
  const inp = h('input', { class: 'field', type: 'password', placeholder: '跟熊寶WebOS 同一組', 'aria-label': '連線密碼' }), msg = h('span', { class: 'k' });
  const go = async () => { if (!inp.value.trim()) return; msg.textContent = '連線中…'; const r = await sd.invoke('web:login', inp.value); if (r.ok) { typing = false; draw(); } else msg.textContent = r.error; };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  setTimeout(() => inp.focus(), 0);
  return [h('div', { class: 'row still link' }, inp, h('button', { class: 'btn sm pri', onclick: go }, '連線')), h('div', { class: 'row still' }, msg)];
}
// 連結熊寶WebOS：貼一次試算表連結，只存在這台電腦
let linking = false;
function linkRow(s) {
  if (s.linked) return [h('div', { class: 'row still' }, '已連結熊寶WebOS', h('button', { class: 'btn sm k', onclick: async () => { await sd.invoke('settings:do', 'unlink'); draw(); } }, '取消連結'))];
  if (!linking) return [h('button', { class: 'row', onclick: () => { linking = true; draw(); } }, '連結熊寶WebOS', h('span', { class: 'k' }, '顯示生日'))];
  const inp = h('input', { class: 'field', placeholder: '貼上連結', 'aria-label': '熊寶WebOS 資料連結' }), msg = h('div', { class: 'sec' }, '貼上後按連結，只存在這台電腦');
  const go = async () => { msg.textContent = '連結中…'; const r = await sd.invoke('settings:do', 'link', inp.value); if (r.ok) { linking = false; draw(); } else msg.textContent = r.error; };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  setTimeout(() => inp.focus(), 0);
  return [h('div', { class: 'row still' }, inp, h('button', { class: 'btn sm', onclick: go }, '連結')), msg];
}
// 選資料夾；選過的可以改回自動
const dirRow = (label, op, text, set, reset) => h('div', { class: 'row still dir', title: text }, h('button', { class: 'pick', onclick: () => sd.invoke('settings:do', op) }, h('span', { class: 'nw' }, label), h('span', { class: 'k' }, text)), set && h('button', { class: 'btn sm k', onclick: async () => { await sd.invoke('settings:do', op, 'auto'); draw(); } }, reset));
async function draw() {
  const s = await sd.invoke('settings:get');
  list.replaceChildren(
    act('＋ 新增框框', 'addFence', 'pri'),
    act('一鍵收納', 'tidy'), act('重新排列框框', 'rearrange'),
    act(s.collecting ? '停止收進桌面散檔' : '收進桌面散檔', 'collect'),
    h('div', { class: 'sec' }, '桌面右側顯示'),
    ...[['lunar', '月曆'], ['weather', '天氣'], ['todo', '待辦'], ['memo', '隨記']].map(([k, n]) => sw(n, 'pin', s.pins.includes(k), k)),
    h('div', { class: 'sec' }, '報價'),
    sw('顯示報價', 'quoteOn', s.quote.on),
    ...(s.quote.on ? [dirRow('報價資料夾', 'quoteDir', s.quote.dir || '沒找到，按這裡選', s.quote.picked, '自動找'), dirRow('備用資料夾', 'quoteSpare', s.quote.spare || '沒有報價資料夾時才讀', !!s.quote.spare, '不用')] : []),
    h('div', { class: 'sec' }, '月曆資料'),
    ...linkRow(s),
    ...pwRow(s),
    h('div', { class: 'sec' }, '其他'),
    sw('顯示桌面原本圖示', 'icons', !s.iconsHide), sw('開機自動啟動', 'autostart', s.autostart),
    act('結束 Surge 桌面', 'quit'),
    h('div', { class: 'sec' }, '關於'),
    h('div', { class: 'row still' }, '作者', h('span', { class: 'k' }, '冠銘')),
    h('button', { class: 'row', title: '寄信給作者（同時複製信箱）', onclick: (e) => { const k = e.currentTarget.querySelector('.k'); sd.invoke('settings:do', 'contact'); k.textContent = '已複製信箱'; setTimeout(() => { k.textContent = s.contact; }, 1500); } }, h('span', { class: 'nw' }, '聯絡作者'), h('span', { class: 'k' }, s.contact)));
}
sd.on('popup:shown', draw);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') sd.invoke('popup:hide'); });
draw();
