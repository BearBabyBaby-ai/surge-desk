'use strict';
const $ = (i) => document.getElementById(i);
async function show() {
  const d = await sd.invoke('update:info');
  if (!d) return;
  const web = d.kind === 'web';
  $('t').textContent = web ? `Surge 桌面 已更新到 ${d.version}` : `Surge 桌面 新版 ${d.version} 已下載好`;
  $('m').textContent = web
    ? '新的畫面已下載好，要現在套用嗎？選「取消」的話，下次開啟時會自動套用。'
    : '要現在安裝嗎？程式會關閉，裝好自動重開。選「取消」的話，下次結束 Surge 桌面時會自動安裝。有時會跳 Windows 權限確認。';
  $('ok').textContent = web ? '立即套用' : '立即安裝';
}
$('no').addEventListener('click', () => sd.invoke('update:later'));
$('ok').addEventListener('click', async () => {
  $('ok').disabled = true;
  if ((await sd.invoke('update:apply')) === false) { $('m').textContent = '安裝檔核對不符，沒有安裝。程式會再重新下載。'; $('ok').classList.add('hide'); $('no').textContent = '知道了'; }
});
sd.on('update:changed', show);
show();
