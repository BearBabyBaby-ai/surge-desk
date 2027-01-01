'use strict';
const META = { todo: ['待辦', 'l'], weather: ['天氣', 'c'], music: ['音樂', 'p'], memo: ['隨記', 'b'], lunar: ['農曆節氣', 'y'] };
async function build() {
  const pins = await sd.invoke('store:get', 'pins', ['todo', 'weather', 'music', 'memo', 'lunar']);
  const cap = document.getElementById('cap');
  cap.querySelectorAll('.chip, .hint').forEach((x) => x.remove());
  for (const k of Object.keys(META)) {
    if (!pins.includes(k)) continue;
    const b = h('button', { class: 'chip cat-' + META[k][1] }, META[k][0]);
    b.addEventListener('click', () => sd.invoke('panel:toggle', k));
    cap.append(b);
  }
  cap.append(h('span', { class: 'hint nw' }, 'F7／雙擊桌面空白處'));
  requestAnimationFrame(() => sd.invoke('capsule:width', Math.ceil(cap.getBoundingClientRect().width) + 16));
}
sd.on('store:changed', (k) => { if (k === 'pins') build(); });
document.fonts.ready.then(build);
