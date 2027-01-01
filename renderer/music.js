'use strict';
const c = widgetCard('music', 'pop', []);
document.body.append(c.card);
renderMusic(c, 'pop');
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') sd.invoke('popup:hide'); });
