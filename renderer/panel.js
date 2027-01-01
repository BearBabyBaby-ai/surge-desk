'use strict';
const place = { lunar: 'c1', memo: 'c1', weather: 'c2', music: 'c2', todo: 'c3' };
const cards = {};
async function build() {
  const pins = await sd.invoke('store:get', 'pins', ['todo', 'weather', 'music', 'memo', 'lunar']);
  const t = h('section', { class: 'card cat-g w-tools' }, h('div', { class: 'card-h' }, '常用功能'), h('div', { class: 'body' }));
  document.getElementById('c3').append(t);
  const tc = { card: t, body: t.lastChild };
  renderTools(tc);
  sd.on('popup:shown', () => renderTools(tc));
  for (const k of ['lunar', 'memo', 'weather', 'music', 'todo']) {
    const c = widgetCard(k, 'full', pins);
    cards[k] = c;
    document.getElementById(place[k]).append(c.card);
    RENDER_W[k](c, 'full');
  }
}
sd.on('store:changed', async (k) => {
  if (k !== 'pins') return;
  const pins = await sd.invoke('store:get', 'pins', []);
  for (const [key, c] of Object.entries(cards)) {
    const b = c.head.querySelector('.pinbtn');
    if (!b) continue;
    const on = pins.includes(key);
    b.classList.toggle('on', on);
    b.innerHTML = ICON.pin + (on ? '在桌面右側' : '放在桌面右側');
  }
});
sd.on('panel:focus', (k) => { const c = cards[k]; if (!c) return; c.card.scrollIntoView({ block: 'nearest' }); c.card.classList.remove('flash'); void c.card.offsetWidth; c.card.classList.add('flash'); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') sd.invoke('popup:hide'); });
build();
