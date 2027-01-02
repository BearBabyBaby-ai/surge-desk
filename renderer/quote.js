'use strict';
const $ = (i) => document.getElementById(i);
$('x').innerHTML = ICON.x;
let timer = null;
async function load() {
  const q = await sd.invoke('quote:read');
  if (!q) { $('t').textContent = '這個檔案已經不在了'; return; }
  $('name').textContent = document.title = q.name;
  $('info').textContent = [q.sub, '修改時間 ' + fmtDate(q.mtime), fmtSize(q.size)].filter(Boolean).join('　');
  $('t').textContent = q.text == null ? '這個檔案不是文字檔' : q.text;
  $('t').scrollTop = 0;
  $('npp').classList.toggle('hide', !q.npp);
}
$('x').addEventListener('click', () => sd.invoke('quote:close'));
$('npp').addEventListener('click', () => sd.invoke('quote:npp'));
$('copy').addEventListener('click', async () => {
  await sd.invoke('quote:copy', $('t').textContent);
  $('copy').textContent = '已複製';
  clearTimeout(timer); timer = setTimeout(() => { $('copy').textContent = '複製全文'; }, 1500);
});
// 選了一段就用系統的 Ctrl+C 複製那一段
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') sd.invoke('quote:close');
  if (e.ctrlKey && e.key.toLowerCase() === 'a') { e.preventDefault(); getSelection().selectAllChildren($('t')); }
});
sd.on('quote:changed', load);
load();
