'use strict';
// 上方功能列：音樂（含播放控制）、設置；點圖示或空白處叫出小工具
const cap = document.getElementById('cap');
const btn = (icon, op, label) => h('button', { class: 'cbtn', title: label, 'aria-label': label, html: icon, onclick: () => sd.invoke('music:cmd', { op }) });
const play = btn(ICON.play, 'toggle', '播放或暫停');
const name = h('button', { class: 'song', title: '開啟音樂播放', onclick: () => sd.invoke('music:toggle') });
cap.append(
  h('button', { class: 'chip cat-p', onclick: () => sd.invoke('music:toggle') }, '音樂'),
  btn(ICON.prev, 'prev', '上一首'), play, btn(ICON.next, 'next', '下一首'), name,
  h('button', { class: 'chip cat-c', onclick: () => sd.invoke('settings:toggle') }, '設置'));
const show = (st) => { name.textContent = st.track ? st.track.title : '尚未播放'; play.innerHTML = st.playing ? ICON.pause : ICON.play; };
sd.on('music:state', show);
sd.invoke('music:state').then(show);
document.fonts.ready.then(() => requestAnimationFrame(() => sd.invoke('capsule:width', Math.ceil(cap.getBoundingClientRect().width) + 16)));
cap.addEventListener('click', (e) => { if (!e.target.closest('button')) sd.invoke('panel:toggle'); });
dragWindow(window, (x, y) => sd.invoke('capsule:drag', x, y), (x, y) => sd.invoke('capsule:drop', x, y));
