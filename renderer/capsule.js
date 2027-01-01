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
// 整條都可以按住拖曳（包含按鈕）；移動不到 5 像素算點一下
addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  let on = false, raf = 0;
  const move = (ev) => {
    if (!on && Math.hypot(ev.screenX - e.screenX, ev.screenY - e.screenY) < 5) return;
    on = true;
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; sd.invoke('capsule:drag', e.clientX, e.clientY); });
  };
  const up = (ev) => {
    for (const [k, f] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]]) removeEventListener(k, f);
    if (!on) return;
    cancelAnimationFrame(raf);
    const stop = (c) => { c.stopPropagation(); c.preventDefault(); };
    addEventListener('click', stop, { capture: true, once: true }); // 拖完放開不算點按鈕
    setTimeout(() => removeEventListener('click', stop, { capture: true }), 50);
    sd.invoke('capsule:drop', e.clientX, e.clientY);
  };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});
sd.on('store:changed', (k) => { if (k === 'pins') build(); });
document.fonts.ready.then(build);
