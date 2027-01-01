// 共用小工具
'use strict';
const pad2 = (n) => String(n).padStart(2, '0');
function fmtDate(ms, withTime = true) {
  if (!ms) return '';
  const d = new Date(ms);
  const s = `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`;
  return withTime ? `${s} ${pad2(d.getHours())}:${pad2(d.getMinutes())}` : s;
}
function fmtTime(ms) { const d = new Date(ms); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; }
function fmtSize(b) {
  if (b == null) return '';
  if (b < 1024) return b + ' B';
  const u = ['KB', 'MB', 'GB', 'TB'];
  let i = -1; do { b /= 1024; i++; } while (b >= 1024 && i < u.length - 1);
  return (b < 10 ? b.toFixed(1) : Math.round(b)) + ' ' + u[i];
}
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
}
const ICON = {
  folder: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.2l2 2h8.8A1.5 1.5 0 0 1 21 8.5v9A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
  search: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15.5 15.5 21 21" stroke="currentColor" stroke-width="2"/></svg>',
  lock: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  pin: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l-1 6 4 4H6l4-4zM12 13v8" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  check: '<svg viewBox="0 0 10 10" width="11" height="11" aria-hidden="true"><path d="M2 5.2 4.2 7.4 8 3" fill="none" stroke="#fff" stroke-width="1.6"/></svg>',
  min: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 11.5h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  max: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="3" y="3" width="10" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
  x: '<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.6"/></svg>',
  prev: '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 3h2v10H4zM13 3v10L6.5 8z" fill="#fff"/></svg>',
  next: '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M10 3h2v10h-2zM3 3v10l6.5-5z" fill="#fff"/></svg>',
  play: '<svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><path d="M4 2.5v11L13 8z" fill="#fff"/></svg>',
  pause: '<svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><path d="M4 3h3v10H4zM9 3h3v10H9z" fill="#fff"/></svg>'
};
// 按住拖曳視窗：移動不到 5 像素算點一下。onDrag、onDrop 收到按下的位置
function dragWindow(el, onDrag, onDrop) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || (e.target.closest && e.target.closest('input'))) return;
    let on = false, raf = 0;
    const move = (ev) => {
      if (!on && Math.hypot(ev.screenX - e.screenX, ev.screenY - e.screenY) < 5) return;
      on = true;
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; onDrag(e.clientX, e.clientY); });
    };
    const up = () => {
      for (const [k, f] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]]) removeEventListener(k, f);
      if (!on) return;
      cancelAnimationFrame(raf);
      const stop = (c) => { c.stopPropagation(); c.preventDefault(); };
      addEventListener('click', stop, { capture: true, once: true }); // 拖完放開不算點按鈕
      setTimeout(() => removeEventListener('click', stop, { capture: true }), 50);
      onDrop(e.clientX, e.clientY);
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
}
document.addEventListener('keydown', (e) => { if (e.key === 'F5' || (e.ctrlKey && e.key.toLowerCase() === 'r')) e.preventDefault(); });
