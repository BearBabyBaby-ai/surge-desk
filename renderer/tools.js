'use strict';
// 小工具「常用功能」：開啟電腦本機的功能。電腦沒有的不列（由主程式回報）
const P = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const TOOLS = {
  工具: {
    calc: ['小算盤', '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8.5 7.5h7M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01"/>'],
    notepad: ['記事本', '<path d="M6 3h9l4 4v14H6zM9 10h7M9 14h7M9 18h4"/>'],
    paint: ['小畫家', '<path d="M12 3a9 9 0 1 0 0 18c1.6 0 2-1 1.6-2.2-.5-1.4.4-2.8 2-2.8H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10zM7.5 12h.01M9.5 7.8h.01M14.5 7.8h.01"/>'],
    snip: ['截圖', '<circle cx="6" cy="7" r="2.5"/><circle cx="6" cy="17" r="2.5"/><path d="M8.2 8.5 20 17M8.2 15.5 20 7"/>'],
    recorder: ['錄音機', '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>'],
    camera: ['相機', '<path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4z"/><circle cx="12" cy="13" r="3.2"/>'],
    clock: ['時鐘', '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>'],
    search: ['磁碟搜尋', '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>'],
    clip: ['剪貼簿', '<rect x="5" y="5" width="14" height="16" rx="2"/><path d="M9 3h6v4H9z"/>']
  },
  系統: {
    explorer: ['檔案總管', '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.2l2 2h8.8A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/>'],
    downloads: ['下載', '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M4 20h16"/>'],
    recycle: ['回收筒', '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/>'],
    taskmgr: ['工作管理員', '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M6 13h3l2-5 2.5 8 1.5-3h3"/>'],
    settings: ['Win 設定', '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>'],
    control: ['控制台', '<path d="M4 7h8M16 7h4M4 12h3M11 12h9M4 17h10M18 17h2"/><circle cx="14" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="16" cy="17" r="2"/>'],
    lock: ['鎖定', '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'],
    sleep: ['睡眠', '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>'],
    restart: ['重新開機', '<path d="M20 5v5h-5M20 10a8.5 8.5 0 1 0 .5 4"/>'],
    shutdown: ['關機', '<path d="M12 3v9M6.5 7a8 8 0 1 0 11 0"/>']
  },
  快速控制: {
    mute: ['靜音', '<path d="M4 9.5v5h3.5L12 19V5L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5"/>'],
    wifi: ['Wi-Fi', '<path d="M3 9.5a13 13 0 0 1 18 0M6 13a8.5 8.5 0 0 1 12 0M9 16.3a4.2 4.2 0 0 1 6 0M12 19.5h.01"/>'],
    bluetooth: ['藍牙', '<path d="M7 7.5l10 9L12 21V3l5 4.5-10 9"/>']
  }
};
let toolSeq = 0;
async function renderTools(c) {
  const my = ++toolSeq, st = await sd.invoke('tools:get');
  if (my !== toolSeq || c.body.querySelector('input:active')) return;
  c.body.replaceChildren();
  const run = async (k) => { if (await sd.invoke('tools:run', k)) renderTools(c); };
  const slide = (k, label) => {
    const v = h('span', { class: 'v' }, String(st[k])), i = h('input', { type: 'range', min: 0, max: 100, value: st[k], 'aria-label': label, style: `--p0:${st[k]}%` });
    i.addEventListener('input', () => { v.textContent = i.value; i.style.setProperty('--p0', i.value + '%'); sd.invoke('tools:set', k, +i.value); });
    return h('label', { class: 'tslide' }, label, i, v);
  };
  for (const [sec, items] of Object.entries(TOOLS)) {
    if (sec === '系統' && st.apps.length) c.body.append(h('div', { class: 'tsec' }, '應用程式'), h('div', { class: 'tgrid' }, st.apps.map((a) => h('button', { class: 'tool', title: a.name, onclick: () => run(a.k) }, h('img', { src: a.icon, alt: '' }), h('span', null, a.name)))));
    const keys = Object.keys(items).filter((k) => !st.hide.includes(k)), quick = sec === '快速控制';
    if (!keys.length && !(quick && (st.volume != null || st.brightness != null))) continue; // 這台電腦都沒有就不顯示標題
    c.body.append(h('div', { class: 'tsec' }, sec));
    if (quick) for (const [k, n] of [['volume', '音量'], ['brightness', '亮度']]) if (st[k] != null) c.body.append(slide(k, n));
    c.body.append(h('div', { class: 'tgrid' + (quick ? ' last' : '') }, keys.map((k) => h('button', { class: 'tool' + (st.on.includes(k) ? ' on' : ''), title: items[k][0], html: P(items[k][1]) + `<span>${items[k][0]}</span>`, onclick: () => run(k) }))));
  }
}
