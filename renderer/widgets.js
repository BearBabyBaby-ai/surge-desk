// 小工具：待辦、天氣、音樂播放、隨記、月曆（full＝小工具面板，compact＝桌面常駐，pop＝功能列叫出的音樂視窗）
'use strict';
const W_META = {
  todo: { name: '待辦', cat: 'l' },
  weather: { name: '天氣', cat: 'c' },
  music: { name: '音樂播放', cat: 'p' },
  memo: { name: '隨記', cat: 'b' },
  lunar: { name: '月曆', cat: 'y' }
};

function widgetCard(key, mode, pins) {
  const m = W_META[key];
  const title = h('span', { class: 'nw wt' }, m.name);
  const head = h('div', { class: 'card-h' }, title);
  if (mode === 'full' && key !== 'music') {
    const on = pins.includes(key);
    const b = h('button', { class: 'pinbtn nw' + (on ? ' on' : ''), title: '放在桌面右側', html: ICON.pin + (on ? '在桌面右側' : '放在桌面右側') });
    b.addEventListener('click', async () => {
      const cur = await sd.invoke('store:get', 'pins', ['todo', 'weather', 'music', 'memo', 'lunar']);
      const next = cur.includes(key) ? cur.filter((x) => x !== key) : Object.keys(W_META).filter((k) => cur.includes(k) || k === key);
      await sd.invoke('store:set', 'pins', next);
    });
    head.append(b);
  }
  const body = h('div', { class: 'wbody' });
  const card = h('section', { class: `card w-${key} cat-${m.cat}`, 'data-w': key }, head, body);
  return { card, head, title, body };
}

// ───── 待辦 ─────
async function renderTodo(c, mode) {
  const draw = async () => {
    const todos = await sd.invoke('store:get', 'todos', []);
    const open = todos.filter((t) => !t.done).sort(byAt);
    const done = todos.filter((t) => t.done).sort(byAt);
    c.title.textContent = `待辦　${open.length} 件未完成`;
    c.body.innerHTML = '';
    const list = h('div', { class: 'tlist' });
    const row = (t) => {
      const box = h('button', { class: 'tbox' + (t.done ? ' on' : ''), 'aria-label': t.done ? '改成未完成' : '完成', html: t.done ? ICON.check : '' });
      box.addEventListener('click', async () => { const all = await sd.invoke('store:get', 'todos', []); const x = all.find((y) => y.id === t.id); if (x) { x.done = !x.done; x.doneAt = x.done ? Date.now() : null; } await sd.invoke('store:set', 'todos', all); });
      const del = h('button', { class: 'tdel', 'aria-label': '刪除', html: ICON.x });
      del.addEventListener('click', async () => { const all = await sd.invoke('store:get', 'todos', []); await sd.invoke('store:set', 'todos', all.filter((y) => y.id !== t.id)); });
      return h('div', { class: 'trow' + (t.done ? ' done' : '') }, box,
        h('span', { class: 'twhen nw' }, t.at ? fmtDate(t.at, t.hasTime) : ''),
        h('span', { class: 'ttext' }, t.text), del);
    };
    if (mode === 'full') list.append(h('div', { class: 'tsec' }, '未完成'));
    open.forEach((t) => list.append(row(t)));
    if (!open.length) list.append(h('div', { class: 'mut tempty' }, '沒有未完成的待辦'));
    if (mode === 'full' && done.length) { list.append(h('div', { class: 'tsec' }, '已完成')); done.forEach((t) => list.append(row(t))); }
    const inp = h('input', { class: 'field tin', placeholder: '直接打字，例如：明天 9 點 寄報價', 'aria-label': '新增待辦' });
    inp.addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter' || !inp.value.trim()) return;
      const p = await sd.invoke('todo:parse', inp.value);
      const all = await sd.invoke('store:get', 'todos', []);
      all.push({ id: Date.now().toString(36), text: p.text, at: p.at, hasTime: p.hasTime, done: false });
      inp.value = '';
      await sd.invoke('store:set', 'todos', all);
    });
    c.body.append(list, h('div', { class: 'tadd' }, inp));
  };
  sd.on('store:changed', (k) => { if (k === 'todos') draw(); });
  draw();
}
function byAt(a, b) { return (a.at == null) - (b.at == null) || (a.at || 0) - (b.at || 0); }

// ───── 天氣 ─────
const WICON = (code, size) => {
  const sun = '<circle cx="15" cy="15" r="7" fill="#e5a93a"/>';
  const cloud = '<path d="M12 30h17a6 6 0 0 0 0-12 8 8 0 0 0-15 2 5 5 0 0 0-2 10z" fill="#fff" stroke="#5aa7dc" stroke-width="1.5"/>';
  const rain = '<path d="M15 33l-2 4M21 33l-2 4M27 33l-2 4" stroke="#5aa7dc" stroke-width="1.8" stroke-linecap="round"/>';
  let inner;
  if (code === 0) inner = '<circle cx="20" cy="20" r="8" fill="#e5a93a"/>';
  else if (code <= 2) inner = sun + cloud;
  else if (code === 3 || code === 45 || code === 48) inner = cloud.replace('#fff', '#f4f5f7');
  else inner = cloud + rain;
  return `<svg width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true">${inner}</svg>`;
};
async function renderWeather(c, mode) {
  let w = null, pick = null; // pick：月曆點的那一天（2027/01/02），沒點就是現在
  const draw = async (force) => { w = await sd.invoke('weather:get', force); show(); };
  const show = () => {
    if (!w) return;
    const tall = c.body.offsetHeight;
    c.title.textContent = '天氣・' + (w.city || '');
    c.body.innerHTML = '';
    if (w.error) { c.body.append(h('div', { class: 'mut wpad' }, w.error)); }
    else {
      const at = pick ? w.days.findIndex((d) => d.key === pick) : 0, p = w.days[at], isNow = !pick || pick === w.today;
      const top = (code, big, desc) => h('div', { class: 'wnow' }, h('span', { html: WICON(code, mode === 'full' ? 60 : 46) }), h('div', null, h('div', { class: 'wtemp nw' }, big), h('div', { class: 'mut nw wdesc' }, desc)));
      const now = !p && pick ? h('div', { class: 'mut wpad wnone', style: `min-height:${Math.max(0, tall - 28)}px` }, `${pick.slice(5)} 尚無資料`)
        : isNow ? top(w.code, w.temp + '°', `${w.text}　${w.wind}　體感 ${w.feel}°`) : top(p.code, `${p.min}–${p.max}°`, `${p.date}　${p.text}　${p.wind}`);
      const days = h('div', { class: 'wdays' });
      const from = pick ? at : w.days.findIndex((d) => d.key > w.today); // 點了日期就從那一天開始，沒點就從明天開始
      for (const d of from < 0 ? [] : w.days.slice(from, from + (mode === 'full' ? 5 : 3))) {
        days.append(h('div', { class: 'wday' }, h('span', { class: 'mut nw' }, d.date), h('span', { html: WICON(d.code, 26) }),
          h('span', { class: 'nw' }, `${d.min}–${d.max}°`), h('span', { class: 'mut nw small' }, `降雨 ${d.rain == null ? '－' : d.rain + '%'}`)));
      }
      c.body.append(now, days);
    }
    if (mode === 'full') {
      const btn = h('button', { class: 'btn sm' }, '換城市');
      const box = h('div', { class: 'wcity' }, btn);
      btn.addEventListener('click', () => {
        const inp = h('input', { class: 'field', placeholder: '輸入城市，例如：台南', 'aria-label': '城市' });
        const res = h('div', { class: 'wres' });
        box.innerHTML = ''; box.append(inp, res); inp.focus();
        inp.addEventListener('keydown', async (e) => {
          if (e.key !== 'Enter' || !inp.value.trim()) return;
          const list = await sd.invoke('weather:find', inp.value.trim());
          res.innerHTML = '';
          if (!list.length) res.append(h('div', { class: 'mut' }, '找不到這個城市'));
          for (const x of list) {
            const b = h('button', { class: 'btn sm' }, x.name + (x.area ? '・' + x.area : ''));
            b.addEventListener('click', async () => { await sd.invoke('store:set', 'weatherLoc', { name: x.name, lat: x.lat, lon: x.lon }); draw(true); });
            res.append(b);
          }
        });
      });
      c.body.append(box);
    }
  };
  addEventListener('cal:pick', (e) => { pick = e.detail; show(); });
  sd.on('store:changed', (k) => { if (k === 'weatherLoc') draw(true); });
  setInterval(() => draw(false), 30 * 60000);
  draw(false);
}

// ───── 音樂播放 ─────
const mm = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`; };
async function renderMusic(c, mode) {
  c.body.innerHTML = '';
  const cover = h('div', { class: 'mcover' });
  const t1 = h('div', { class: 'mtitle nw' });
  const t2 = h('div', { class: 'mut nw msub' });
  const barI = h('i');
  const bar = h('div', { class: 'mbar' }, barI);
  const cur = h('span'), dur = h('span');
  const ctl = (icon, op, big) => { const b = h('button', { class: 'mbtn' + (big ? ' big' : ''), 'aria-label': { prev: '上一首', toggle: '播放或暫停', next: '下一首' }[op], html: icon }); b.addEventListener('click', () => sd.invoke('music:cmd', { op })); return b; };
  const bPlay = ctl(ICON.play, 'toggle', true);
  const empty = h('div', { class: 'mut mempty hide' }, '音樂資料夾裡沒有歌曲');
  const info = h('div', { class: 'minfo' }, t1, t2);
  c.body.append(
    h('div', { class: 'mtop' }, cover, info),
    h('div', { class: 'mprog' }, bar, h('div', { class: 'mtime mut' }, cur, dur)),
    h('div', { class: 'mctl' }, ctl(ICON.prev, 'prev'), bPlay, ctl(ICON.next, 'next')),
    empty
  );
  bar.addEventListener('click', (e) => { const r = bar.getBoundingClientRect(); sd.invoke('music:cmd', { op: 'seek', ratio: (e.clientX - r.left) / r.width }); });
  const LOOP = { all: '循環全部', one: '單曲循環', off: '不循環' };
  const loop = h('button', { class: 'btn sm', title: '按一下切換循環方式' });
  const drawLoop = async () => { loop.textContent = LOOP[loop.dataset.v = await sd.invoke('store:get', 'musicLoop', 'all')]; };
  loop.addEventListener('click', () => { const k = Object.keys(LOOP); sd.invoke('store:set', 'musicLoop', k[(k.indexOf(loop.dataset.v) + 1) % k.length]); });
  sd.on('store:changed', (k) => { if (k === 'musicLoop') drawLoop(); });
  drawLoop();
  const listHead = h('div', { class: 'mlh mut' }), listBox = h('div', { class: 'mlist' });
  // 小工具裡平常不顯示歌單，按「歌單」才展開
  const fold = (on) => { listHead.classList.toggle('hide', !on); listBox.classList.toggle('hide', !on); };
  const listBtn = mode === 'full' && h('button', { class: 'btn sm', 'aria-expanded': 'false', onclick: (e) => { const on = listBox.classList.contains('hide'); fold(on); e.currentTarget.setAttribute('aria-expanded', String(on)); } }, '歌單');
  fold(mode !== 'full');
  c.body.append(h('div', { class: 'mtools' },
    h('button', { class: 'btn sm', onclick: () => sd.invoke('music:open') }, '開啟檔案'),
    h('button', { class: 'btn sm', onclick: () => sd.invoke('music:folder') }, '開啟資料夾'), loop, listBtn), listHead, listBox);
  let nowFile = null;
  const mark = () => listBox.querySelectorAll('.mrow').forEach((r) => r.classList.toggle('on', r.dataset.f === nowFile));
  const drawList = (tracks) => {
    listHead.textContent = `歌單　${tracks.length} 首`;
    listBox.replaceChildren(...tracks.map((t) => h('div', { class: 'mrow', 'data-f': t.file, title: t.file, onclick: () => sd.invoke('music:cmd', { op: 'play', file: t.file }) },
      h('span', { class: 'mn' }, t.title), h('span', { class: 'mut small ma' }, t.artist || ''),
      h('button', { class: 'tdel', 'aria-label': '移出歌單', title: '移出歌單（檔案不動）', html: ICON.x, onclick: (e) => { e.stopPropagation(); sd.invoke('music:remove', t.file); } }))));
    mark();
  };
  const show = (st) => {
    const t = st.track;
    empty.classList.toggle('hide', st.count !== 0 && !st.err);
    empty.textContent = st.err ? '這首無法播放' : '還沒有歌曲，按「開啟檔案」或「開啟資料夾」';
    nowFile = t ? t.file : null; mark();
    t1.textContent = t ? t.title : '尚未播放';
    t2.textContent = t ? (t.lyricist ? '作詞 ' + t.lyricist : t.artist) : '';
    cover.textContent = t ? t.title.slice(0, 2) : '';
    barI.style.width = st.dur ? (st.cur / st.dur) * 100 + '%' : '0';
    cur.textContent = mm(st.cur); dur.textContent = mm(st.dur);
    bPlay.innerHTML = st.playing ? ICON.pause : ICON.play;
  };
  let count = 0;
  const refresh = async () => { const st = await sd.invoke('music:state'), l = await sd.invoke('music:list'); count = l.tracks.length; drawList(l.tracks); show({ ...st, count }); };
  sd.on('music:state', (st) => show({ ...st, count }));
  sd.on('music:tracks', refresh);
  refresh();
}

// ───── 隨記 ─────
async function renderMemo(c) {
  const ta = h('textarea', { class: 'memo', 'aria-label': '隨記', placeholder: '隨手記點什麼…' });
  ta.value = await sd.invoke('store:get', 'memo', '');
  let t = null, mine = false;
  ta.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { mine = true; sd.invoke('store:set', 'memo', ta.value); }, 400); });
  sd.on('store:changed', async (k) => { if (k !== 'memo') return; if (mine) { mine = false; return; } if (document.activeElement !== ta) ta.value = await sd.invoke('store:get', 'memo', ''); });
  c.body.innerHTML = '';
  c.body.append(ta);
}

// ───── 月曆（只有生日和節慶）─────
async function renderCalendar(c) {
  let now = new Date(), y = now.getFullYear(), m = now.getMonth() + 1, pick = 0, seq = 0;
  const arrow = (t, label, n) => h('button', { class: 'cnav', 'aria-label': label, title: label, onclick: () => { const d = new Date(y, m - 1 + n, 1); y = d.getFullYear(); m = d.getMonth() + 1; pick = 0; draw(); } }, t);
  const back = h('button', { class: 'cnav ctoday', onclick: () => { y = now.getFullYear(); m = now.getMonth() + 1; pick = 0; draw(); } }, '今天');
  c.head.append(h('div', { class: 'cnavs' }, arrow('‹', '上個月', -1), back, arrow('›', '下個月', 1)));
  let told = null;
  const draw = async () => {
    const day = pick ? `${y}/${pad2(m)}/${pad2(pick)}` : null;
    if (day !== told) { told = day; dispatchEvent(new CustomEvent('cal:pick', { detail: day })); } // 下面的天氣跟著換到那一天
    const my = ++seq, r = await sd.invoke('lunar:month', y, m);
    if (my !== seq) return;
    c.title.textContent = `${y} 年 ${m} 月`;
    const grid = h('div', { class: 'lgrid' });
    for (const w of '日一二三四五六') grid.append(h('div', { class: 'lwk' }, w));
    for (let i = 0; i < r.lead; i++) grid.append(h('div'));
    for (const d of r.cells) {
      const it = d.items[0], today = d.d === now.getDate() && m === now.getMonth() + 1 && y === now.getFullYear();
      const cell = h('button', { class: 'lcell' + (it ? ' ' + it.kind : '') + (today ? ' today' : '') + (pick === d.d ? ' pick' : ''), title: d.items.map((x) => x.name).join('、') },
        h('span', { class: 'ld' }, String(d.d)), it && h('span', { class: 'll' + (it.name.length > 4 ? ' long' : '') }, it.name));
      cell.addEventListener('click', () => { pick = pick === d.d ? 0 : d.d; draw(); });
      grid.append(cell);
    }
    const sel = pick && r.cells[pick - 1];
    const onDay = (t) => { const a = new Date(t.at); return !t.done && t.at && a.getFullYear() === y && a.getMonth() + 1 === m && a.getDate() === pick; };
    const todos = sel ? (await sd.invoke('store:get', 'todos', [])).filter(onDay).sort(byAt) : [];
    if (my !== seq) return;
    // 點的那天只列生日、節慶、待辦事項；都沒有就整行不顯示
    const list = sel ? [...sel.items.filter((x) => x.kind === 'bday' || x.kind === 'fest'), ...todos.map((t) => ({ kind: 'todo', name: t.text, n: t.hasTime ? fmtDate(t.at, true).slice(-5) : '待辦' }))].map((x) => ({ ...x, t: `${pad2(m)}/${pad2(sel.d)}` })) : r.next.map((x) => ({ ...x, t: x.date, n: x.days ? x.days + ' 天後' : '今天' }));
    const rows = h('div', { class: 'cnext' }, list.map((x) => h('div', { class: 'crow ' + x.kind }, h('span', { class: 'nw' }, x.t), h('span', { class: 'cn' }, x.name), h('span', { class: 'nw small' }, x.n || ''))));
    c.body.replaceChildren(grid, ...(list.length ? [rows] : []));
    c.body.classList.toggle('nolist', !list.length);
  };
  draw();
  sd.on('cal:changed', draw); // 雲端資料有增減
  sd.on('store:changed', (k) => { if (k === 'todos' && pick) draw(); });
  setInterval(() => { const d = new Date(); if (d.toDateString() === now.toDateString()) return; now = d; y = d.getFullYear(); m = d.getMonth() + 1; pick = 0; draw(); }, 30000); // 換日
}

const RENDER_W = { todo: renderTodo, weather: renderWeather, music: renderMusic, memo: renderMemo, lunar: renderCalendar };
