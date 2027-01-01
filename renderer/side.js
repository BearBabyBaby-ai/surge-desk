'use strict';
const ORDER = ['lunar', 'weather', 'todo', 'music', 'memo'];
async function build() {
  const pins = await sd.invoke('store:get', 'pins', ['todo', 'weather', 'music', 'memo', 'lunar']);
  const list = document.getElementById('list');
  list.innerHTML = '';
  for (const k of ORDER) {
    if (!pins.includes(k)) continue;
    const c = widgetCard(k, 'compact', pins);
    list.append(c.card);
    RENDER_W[k](c, 'compact');
  }
}
sd.on('store:changed', (k) => { if (k === 'pins') location.reload(); });
build();
