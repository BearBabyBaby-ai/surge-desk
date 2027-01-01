// 小工具：待辦、天氣、音樂播放、隨記、農曆節氣（full＝小工具面板，compact＝桌面常駐）
'use strict';
const W_META = {
  todo: { name: '待辦', cat: 'l' },
  weather: { name: '天氣', cat: 'c' },
  music: { name: '音樂播放', cat: 'p' },
  memo: { name: '隨記', cat: 'b' },
  lunar: { name: '農曆節氣', cat: 'y' }
};

function widgetCard(key, mode, pins) {
  const m = W_META[key];
  const title = h('span', { class: 'nw wt' }, m.name);
  const head = h('div', { class: 'card-h' }, title);
  if (mode === 'full') {
    const on = pins.includes(key);
    const b = h('button', { class: 'pinbtn nw' + (on ? ' on' : ''), title: '常用的小工具放在膠囊條與桌面側邊', html: ICON.pin + (on ? '在膠囊條' : '放在膠囊條') });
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
  const draw = async (force) => {
    const w = await sd.invoke('weather:get', force);
    c.title.textContent = '天氣・' + (w.city || '');
    c.body.innerHTML = '';
    if (w.error) { c.body.append(h('div', { class: 'mut wpad' }, w.error)); }
    else {
      const now = h('div', { class: 'wnow' }, h('span', { html: WICON(w.code, mode === 'full' ? 60 : 46) }),
        h('div', null, h('div', { class: 'wtemp nw' }, w.temp + '°'), h('div', { class: 'mut nw wdesc' }, `${w.text}　${w.wind}　體感 ${w.feel}°`)));
      const days = h('div', { class: 'wdays' });
      for (const d of w.days.slice(0, mode === 'full' ? 5 : 3)) {
        days.append(h('div', { class: 'wday' }, h('span', { class: 'mut nw' }, `${d.date} ${d.week}`), h('span', { html: WICON(d.code, 26) }),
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
  if (mode === 'full') {
    const fb = h('button', { class: 'btn sm mfolder' }, '選擇音樂資料夾');
    fb.addEventListener('click', () => sd.invoke('music:folder'));
    c.body.append(fb);
  }
  const show = (st) => {
    const t = st.track;
    const list = st.count;
    empty.classList.toggle('hide', !!t || list !== 0);
    t1.textContent = t ? t.title : '尚未播放';
    t2.textContent = t ? (t.lyricist ? '作詞 ' + t.lyricist : t.artist) : '';
    cover.textContent = t ? t.title.slice(0, 2) : '';
    barI.style.width = st.dur ? (st.cur / st.dur) * 100 + '%' : '0';
    cur.textContent = mm(st.cur); dur.textContent = mm(st.dur);
    bPlay.innerHTML = st.playing ? ICON.pause : ICON.play;
  };
  const refresh = async () => { const st = await sd.invoke('music:state'); const l = await sd.invoke('music:list'); show({ ...st, count: l.tracks.length }); };
  sd.on('music:state', async (st) => { const l = await sd.invoke('music:list'); show({ ...st, count: l.tracks.length }); });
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

// ───── 農曆節氣 ─────
async function renderLunar(c, mode) {
  const draw = async () => {
    const t = await sd.invoke('lunar:today');
    c.body.innerHTML = '';
    const top = h('div', { class: 'ltop' },
      h('div', null, h('div', { class: 'lbig nw' }, `${t.ganzhi} ${t.lunar}`), h('div', { class: 'mut nw small' }, `${t.date} ${t.week}${t.todayJieqi ? '　今天' + t.todayJieqi : ''}`)));
    if (mode !== 'full' && t.next) top.append(h('div', { class: 'lnext' }, h('div', { class: 'mut nw small' }, '下個節氣'), h('span', { class: 'pill' }, `${t.next.name} ${t.next.date}・${t.next.days} 天後`)));
    c.body.append(top);
    if (mode === 'full') {
      const now = new Date();
      const m = await sd.invoke('lunar:month', now.getFullYear(), now.getMonth() + 1);
      const grid = h('div', { class: 'lgrid' });
      for (const w of '日一二三四五六') grid.append(h('div', { class: 'lwk' }, w));
      for (let i = 0; i < m.lead; i++) grid.append(h('div'));
      for (const d of m.cells) {
        const today = d.d === now.getDate();
        grid.append(h('div', { class: 'lcell' + (today ? ' today' : d.jieqi ? ' jq' : '') }, h('span', { class: 'ld' }, String(d.d)), h('span', { class: 'll' }, d.label)));
      }
      const chips = h('div', { class: 'lchips' });
      if (t.prev) chips.append(h('span', { class: 'lchip' }, `${t.prev.name} ${t.prev.date}`));
      if (t.next) chips.append(h('span', { class: 'pill' }, `${t.next.name} ${t.next.date}・${t.next.days} 天後`));
      c.body.append(h('div', { class: 'mut nw small lmon' }, `${m.y}/${pad2(m.m)}`), grid, chips);
    }
  };
  draw();
  // 過午夜重畫
  setInterval(() => { const d = new Date(); if (d.getHours() === 0 && d.getMinutes() === 0) draw(); }, 60000);
}

const RENDER_W = { todo: renderTodo, weather: renderWeather, music: renderMusic, memo: renderMemo, lunar: renderLunar };
