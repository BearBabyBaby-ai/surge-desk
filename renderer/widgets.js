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

// ───── 共用：拉高、清單輸入、跳出表單 ─────
const EDIT = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M3 13l.6-2.8L10.8 3a1.3 1.3 0 0 1 1.9 0l.3.3a1.3 1.3 0 0 1 0 1.9L5.8 12.4z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';
// 框框下緣往下拖就變高，放開記住
async function growable(c, key, mode) {
  const at = mode + '.' + key, set = (v) => { c.card.classList.add('grown'); c.card.style.height = v + 'px'; };
  const grip = h('div', { class: 'grip', title: '往下拖可以拉高', role: 'separator', 'aria-label': '拖曳調整高度' });
  c.card.append(grip);
  grip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault(); grip.setPointerCapture(e.pointerId);
    const y = e.clientY, was = c.card.offsetHeight; let v = 0;
    const move = (x) => { v = Math.round(Math.max(130, Math.min(1200, was + x.clientY - y))); set(v); c.card.scrollIntoView({ block: 'nearest' }); };
    const up = async () => {
      for (const [k, f] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]]) removeEventListener(k, f);
      if (v) await sd.invoke('store:set', 'wH', { ...await sd.invoke('store:get', 'wH', {}), [at]: v });
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
  const v = (await sd.invoke('store:get', 'wH', {}))[at];
  if (v) set(v);
}
// 輸入框：點「新增」或「修改」才出現，按確定（或 Enter）才存
function editBox(text, hint, onOk, onEnd) {
  const inp = h('textarea', { class: 'field tin', rows: '1', placeholder: hint, 'aria-label': '輸入內容' });
  inp.value = text;
  const fit = () => { inp.style.height = 'auto'; inp.style.height = Math.min(160, inp.scrollHeight + 3) + 'px'; };
  const ok = async () => { const v = inp.value.trim(); if (!v || box.dataset.busy) return; box.dataset.busy = '1'; bOk.disabled = true; bOk.textContent = '儲存中…'; try { await onOk(v); } finally { onEnd(); } };
  const bOk = h('button', { class: 'btn sm pri tok', onclick: ok }, '確定');
  const box = h('div', { class: 'tedit' }, inp, h('div', { class: 'teb' }, h('button', { class: 'btn sm', onclick: onEnd }, '取消'), bOk));
  inp.addEventListener('input', fit);
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ok(); } else if (e.key === 'Escape') { e.stopPropagation(); onEnd(); }
  });
  setTimeout(() => { fit(); inp.focus(); inp.setSelectionRange(text.length, text.length); }, 0);
  return box;
}
const icoBtn = (cls, label, html, fn) => h('button', { class: 'tdel ' + cls, title: label, 'aria-label': label, html, onclick: (e) => { e.stopPropagation(); fn(); } });
// 跳出來的表單，蓋在同一個視窗上
function sheet(title, ...kids) {
  document.querySelectorAll('.sheet').forEach((x) => x.remove());
  const el = h('div', { class: 'sheet' }, h('div', { class: 'sbox' }, h('div', { class: 'shead' }, h('span', null, title), h('button', { class: 'tdel on sx', 'aria-label': '關閉', html: ICON.x, onclick: () => close() })), h('div', { class: 'sbody' }, kids)));
  const esc1 = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  const close = () => { el.remove(); removeEventListener('keydown', esc1, true); };
  addEventListener('keydown', esc1, true);
  el.addEventListener('pointerdown', (e) => { if (e.target === el) close(); });
  document.body.append(el);
  return { el, close };
}
// 欄位：[名稱, 類型, 選項]；回傳 { 名稱: 值 }
function askForm(title, fields, onSave) {
  const box = {}, err = h('div', { class: 'serr' });
  const form = h('form', { class: 'sform' });
  for (const f of fields) {
    const el = f.opts ? h('select', { class: 'field' }, f.opts.map((o) => h('option', { value: o }, o || '（不填）'))) : f.type === 'area' ? h('textarea', { class: 'field', rows: '2' }) : h('input', { class: 'field', type: f.type || 'text', placeholder: f.hint || '', min: f.type === 'number' ? '0' : null, step: f.type === 'number' ? 'any' : null });
    el.name = f.name; el.setAttribute('aria-label', f.label || f.name);
    if (f.value != null) el.value = f.value;
    box[f.name] = el;
    form.append(h('label', { class: f.half ? 'half' : '' }, h('span', null, f.label || f.name), el));
  }
  const save = h('button', { class: 'btn sm pri', type: 'submit' }, '儲存');
  form.append(err, h('div', { class: 'teb' }, h('button', { class: 'btn sm', type: 'button', onclick: () => s.close() }, '取消'), save));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (save.disabled) return;
    const v = Object.fromEntries(Object.entries(box).map(([k, el]) => [k, el.value.trim()]));
    for (const f of fields) if (f.need && !(f.type === 'number' ? Number(v[f.name]) > 0 : v[f.name])) { err.textContent = '請輸入' + (f.label || f.name); box[f.name].focus(); return; }
    for (const f of fields) if (f.type === 'date') v[f.name] = v[f.name].replace(/-/g, '/');
    err.textContent = ''; save.disabled = true; save.textContent = '儲存中…';
    const r = await onSave(v).catch(() => ({ error: '沒有成功，請稍後再試' }));
    if (r.ok) return s.close();
    save.disabled = false; save.textContent = '儲存'; err.textContent = r.error;
  });
  const s = sheet(title, form);
  const first = fields.find((f) => f.need) || fields[0];
  setTimeout(() => box[first.name].focus(), 0);
  return box;
}
// 連線密碼：跟熊寶WebOS 同一組，輸入一次就好
function askPw(then) {
  askForm('輸入連線密碼', [{ name: 'pw', label: '跟熊寶WebOS 同一組，輸入一次就好', type: 'password', need: true }], async (v) => {
    const r = await sd.invoke('web:login', v.pw);
    if (r.ok && then) setTimeout(then, 0);
    return r;
  });
}
const needPw = async (fn) => ((await sd.invoke('web:money')).on ? fn() : askPw(fn));

// ───── 待辦、隨記的「查看」：每一則的詳細內容 ─────
const viewBtn = (fn) => h('button', { class: 'pinbtn nw wadd', onclick: fn }, '查看');
const drow = (k, v) => h('div', { class: 'drow' }, h('span', { class: 'mut nw' }, k), h('span', null, v));
let viewing = null; // 開著的詳細視窗，資料有變就重畫
function detail(title, key, fill) {
  const box = h('div', { class: 'dlist' }), s = sheet(title, box);
  s.el.classList.add('sview');
  viewing = { key, el: s.el, draw: async () => { const kids = await fill(); box.replaceChildren(...kids.filter(Boolean)); } };
  viewing.draw();
}
const reView = (k) => { if (viewing && !viewing.el.isConnected) viewing = null; if (viewing && viewing.key === k) viewing.draw(); };
sd.on('store:changed', reView);
const spanOf = (ms) => { const m = Math.max(1, Math.round(ms / 60000)); return m < 60 ? `${m} 分鐘` : m < 1440 ? `${Math.round(m / 60)} 小時` : `${Math.round(m / 1440)} 天`; };
function todoDetail() {
  detail('待辦詳細', 'todos', async () => {
    const all = await sd.invoke('store:get', 'todos', []), now = Date.now();
    const open = all.filter((t) => !t.done).sort(byAt), done = all.filter((t) => t.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
    const pct = all.length ? Math.round(done.length / all.length * 100) : 0;
    const due = (t) => t.at + (t.hasTime ? 0 : 86399999); // 沒寫時間的算到那天結束
    const card = (t) => {
      const late = !t.done && t.at != null && due(t) < now;
      const prog = t.done ? '已完成' : t.at == null ? '未完成' : late ? `未完成，逾期 ${spanOf(now - due(t))}` : `未完成，還有 ${spanOf(due(t) - now)}`;
      return h('div', { class: 'dcard' }, h('div', { class: 'dhead' }, h('span', { class: 'dst nw ' + (t.done ? 'ok' : late ? 'late' : 'wait') }, t.done ? '已完成' : late ? '已逾期' : '未完成'), h('span', { class: 'dtext' }, t.text)),
        drow('進度', prog), drow('預定時間', t.at != null ? fmtDate(t.at, t.hasTime) : '沒有設定'), drow('建立時間', t.made ? fmtDate(t.made) : '沒有紀錄'),
        drow('完成時間', t.done ? (t.doneAt ? fmtDate(t.doneAt) : '沒有紀錄') : '還沒完成'));
    };
    if (!all.length) return [h('div', { class: 'mut tempty' }, '還沒有待辦')];
    return [h('div', { class: 'dsum' }, h('span', null, `全部 ${all.length} 件，完成 ${done.length} 件`), h('span', { class: 'nw' }, pct + '%'), h('div', { class: 'dbar' }, h('i', { style: `width:${pct}%` }))),
      open.length && h('div', { class: 'tsec' }, '未完成'), ...open.map(card), done.length && h('div', { class: 'tsec' }, '已完成'), ...done.map(card)];
  });
}
function memoDetail() {
  detail('隨記詳細', 'notes', async () => {
    const all = await sd.invoke('note:list');
    if (!all.length) return [h('div', { class: 'mut tempty' }, '還沒有隨記')];
    return [h('div', { class: 'dsum' }, h('span', null, `全部 ${all.length} 則`)), ...all.map((n) => {
      const st = n.saving ? ['wait', '記帳中'] : n.led ? ['late', '還沒記帳'] : n.cloud ? ['ok', '已在雲端'] : ['wait', '存在這台電腦'];
      return h('div', { class: 'dcard' }, h('div', { class: 'dhead' }, h('span', { class: 'dst nw ' + st[0] }, st[1]), h('span', { class: 'dtext' }, n.text)),
        drow('建立時間', n.made ? fmtDate(n.made) : '沒有紀錄'), n.err && drow('狀況', n.err));
    })];
  });
}

// ───── 待辦 ─────
async function renderTodo(c, mode) {
  let edit = null, seq = 0; // edit：正在輸入的那一則（'new'＝新增）
  const add = h('button', { class: 'pinbtn nw wadd', onclick: () => { edit = 'new'; draw(true); } }, '＋ 新增');
  c.title.after(viewBtn(todoDetail), add);
  const end = () => { edit = null; draw(true); };
  const list = h('div', { class: 'tlist' }), note = h('div', { class: 'tnote mut' });
  c.body.append(list, note);
  const draw = async (force) => {
    const my = ++seq, todos = await sd.invoke('store:get', 'todos', []), st = await sd.invoke('todo:state');
    if (my !== seq) return;
    const open = todos.filter((t) => !t.done).sort(byAt), done = todos.filter((t) => t.done).sort(byAt);
    c.title.textContent = `待辦　${open.length} 件未完成`;
    note.replaceChildren(...(!st.on ? [h('span', null, '只存在這台電腦'), h('button', { class: 'lnk', onclick: () => askPw() }, '連線存雲端')] : st.state === 'old' ? ['雲端程式還沒更新，先存在這台電腦'] : st.state ? [st.state + '，先存在這台電腦'] : []));
    if (edit && !force) return; // 正在打字，不要把輸入框重畫掉
    const hint = '例如：明天 9 點 寄報價';
    const row = (t) => {
      if (edit === t.id) return editBox((t.at ? fmtDate(t.at, t.hasTime) + ' ' : '') + t.text, hint, (v) => sd.invoke('todo:save', t.id, v), end);
      const box = h('button', { class: 'tbox' + (t.done ? ' on' : ''), 'aria-label': t.done ? '改成未完成' : '完成', html: t.done ? ICON.check : '', onclick: () => sd.invoke('todo:save', t.id, null, !t.done) });
      return h('div', { class: 'trow' + (t.done ? ' done' : '') }, box,
        h('div', { class: 'tmain' }, t.at && h('span', { class: 'twhen nw' }, fmtDate(t.at, t.hasTime)), h('span', { class: 'ttext', title: t.text }, t.text)),
        icoBtn('tmod on', '修改', EDIT, () => { edit = t.id; draw(true); }), icoBtn('trm on', '刪除', ICON.x, () => sd.invoke('todo:del', t.id)));
    };
    const top = list.scrollTop;
    list.replaceChildren(...[
      edit === 'new' && editBox('', hint, (v) => sd.invoke('todo:save', null, v), end),
      mode === 'full' && h('div', { class: 'tsec' }, '未完成'), ...open.map(row),
      !open.length && edit !== 'new' && h('div', { class: 'mut tempty' }, '沒有未完成的待辦'),
      ...(mode === 'full' && done.length ? [h('div', { class: 'tsec' }, '已完成'), ...done.map(row)] : [])].filter(Boolean));
    list.scrollTop = edit === 'new' ? 0 : top;
  };
  sd.on('store:changed', (k) => { if (k === 'todos') draw(); });
  sd.on('web:changed', () => draw());
  growable(c, 'todo', mode);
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
// 澎湖六個鄉市
const TOWNS = [['馬公', '馬公市', 23.5711, 119.5793], ['湖西', '湖西鄉', 23.5833, 119.6594], ['白沙', '白沙鄉', 23.6667, 119.5975], ['西嶼', '西嶼鄉', 23.6014, 119.5125], ['望安', '望安鄉', 23.3717, 119.5017], ['七美', '七美鄉', 23.2067, 119.4281]];
// 氣象署特報的圖示；顏色在 widgets.css 的 .wr-*
const wsvg = (x) => `<svg viewBox="0 0 32 32" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${x}</svg>`;
const drop = (n) => Array.from({ length: n }, (_, i) => `<path d="M${7 + i * (18 / (n - 1))} 21l-2.5 7"/>`).join('');
const WCLOUD = '<path d="M9 17.5h14a5 5 0 0 0 .4-10 7.2 7.2 0 0 0-13.6 1A4.6 4.6 0 0 0 9 17.5z" fill="#fff"/>';
const WARN = {
  cold: wsvg('<path d="M12 5 6 8 2.5 20l4 1.5L8.5 16v12h15V16l2 5.5 4-1.5L26 8l-6-3a4 4 0 0 1-8 0z" fill="#fff"/><path d="M16 9v19M8.5 14.5H16M16 14.5h7.5M8.5 20H16M16 20h7.5"/>'), // 羽絨衣
  rain: wsvg(WCLOUD + drop(3)), rain2: wsvg(WCLOUD + drop(5)),
  wind: wsvg('<path d="M3 12h16a4 4 0 1 0-4-4M3 17h23a4 4 0 1 1-4 4M3 22h11a3 3 0 1 1-3 3"/>'),
  typhoon: wsvg('<circle cx="16" cy="16" r="4" fill="#fff"/><path d="M16 7a9 9 0 0 1 9 9c0 6-5 11-12 12 3-1.5 4-3 4-3a9 9 0 0 1-10-9c0-6 5-11 12-12-3 1.5-3 3-3 3z"/>')
};
async function renderWeather(c, mode) {
  let w = null, pick = null; // pick：月曆點的那一天（2027/01/02），沒點就是現在
  let warns = [];
  const sel = h('select', { class: 'wsel', title: '選鄉市', 'aria-label': '選鄉市' });
  c.title.after(sel);
  sel.addEventListener('change', () => { const t = TOWNS.find((x) => x[0] === sel.value); if (t) sd.invoke('store:set', 'weatherLoc', { name: t[0], lat: t[2], lon: t[3] }); });
  const fillTowns = () => {
    const now = TOWNS.find((t) => String(w.city || '').includes(t[0]));
    sel.replaceChildren(...(now ? [] : [h('option', { value: '' }, w.city || '－')]), ...TOWNS.map((t) => h('option', { value: t[0] }, t[1])));
    sel.value = now ? now[0] : '';
  };
  const draw = async (force) => {
    w = await sd.invoke('weather:get', force); show();
    const l = await sd.invoke('weather:warn');
    if (JSON.stringify(l) !== JSON.stringify(warns)) { warns = l; show(); }
  };
  const show = () => {
    if (!w) return;
    const tall = c.body.offsetHeight - [...c.body.querySelectorAll('.wwarn')].reduce((n, x) => n + x.offsetHeight + 8, 0);
    c.title.textContent = '天氣';
    fillTowns();
    c.body.innerHTML = '';
    // 氣象署對澎湖發布的特報；沒有就不顯示
    for (const x of warns) c.body.append(h('div', { class: 'wwarn wr-' + x.kind, title: x.text }, h('span', { class: 'wi', html: WARN[x.kind] }), h('span', { class: 'wn' }, x.name, x.level && h('span', { class: 'small nw' }, '　' + x.level + '燈號')), x.until && h('span', { class: 'small nw' }, '到 ' + x.until)));
    if (w.error) { c.body.append(h('div', { class: 'mut wpad' }, w.error)); }
    else {
      const at = pick ? w.days.findIndex((d) => d.key === pick) : 0, p = w.days[at], isNow = !pick || pick === w.today;
      const top = (code, big, desc) => h('div', { class: 'wnow' }, h('span', { html: WICON(code, mode === 'full' ? 60 : 46) }), h('div', null, h('div', { class: 'wtemp nw' }, big), h('div', { class: 'mut nw wdesc' }, desc)));
      const now = !p && pick ? h('div', { class: 'mut wpad wnone', style: `min-height:${Math.max(0, tall - 24)}px` }, `${pick.slice(5)} 尚無資料`)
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
async function renderMemo(c, mode) {
  let edit = null, seq = 0, tip = '', tipT = null;
  const add = h('button', { class: 'pinbtn nw wadd', onclick: () => { edit = 'new'; draw(true); } }, '＋ 新增');
  c.title.after(viewBtn(memoDetail), add);
  const end = () => { edit = null; draw(true); };
  const list = h('div', { class: 'tlist' }), note = h('div', { class: 'tnote mut' });
  c.body.append(list, note);
  const say = (t) => { tip = t; note.textContent = t; clearTimeout(tipT); tipT = setTimeout(() => { note.textContent = ''; }, 8000); };
  const book = (id) => needPw(async () => told(await sd.invoke('note:book', id)));
  const told = (r) => {
    if (r.booked) say('已記帳：' + r.booked.map((v) => `${v['收支']} ${v['項目']} $${Number(v['金額']).toLocaleString()}`).join('、'));
    else if (r.pw) askPw(r.id ? () => book(r.id) : null);
  };
  const draw = async (force) => {
    const my = ++seq, notes = await sd.invoke('note:list');
    if (my !== seq) return;
    c.title.textContent = `隨記　${notes.length} 則`;
    if (edit && !force) return;
    const hint = '打什麼都可以；打「午餐 120」會直接記帳';
    const row = (n) => {
      if (edit === n.id) return editBox(n.text, hint, async (v) => told(await sd.invoke('note:save', n.id, v)), end);
      const act = n.saving ? h('span', { class: 'small mut nw' }, '記帳中…')
        : n.led ? h('button', { class: 'tcl nw', onclick: () => book(n.id) }, '再記一次')
        : n.cloud ? h('span', { class: 'small mut nw' }, '已在雲端')
        : h('button', { class: 'tcl nw', onclick: (e) => needPw(async () => { e.target.disabled = true; e.target.textContent = '傳送中…'; const r = await sd.invoke('note:cloud', n.id); say(r.ok ? '已轉到雲端' : r.error); draw(); }) }, '轉雲端');
      return h('div', { class: 'trow' }, h('div', { class: 'tmain' }, h('span', { class: 'ttext', title: n.text }, n.text), n.err && h('span', { class: 'terr' }, n.err)), act,
        !n.saving && icoBtn('tmod on', '修改', EDIT, () => { edit = n.id; draw(true); }), !n.saving && icoBtn('trm on', '刪除', ICON.x, () => sd.invoke('note:del', n.id)));
    };
    const top = list.scrollTop;
    list.replaceChildren(...[edit === 'new' && editBox('', hint, async (v) => told(await sd.invoke('note:save', null, v)), end), ...notes.map(row), !notes.length && edit !== 'new' && h('div', { class: 'mut tempty' }, '還沒有隨記')].filter(Boolean));
    list.scrollTop = edit === 'new' ? 0 : top;
  };
  sd.on('store:changed', (k) => { if (k === 'notes') draw(); });
  growable(c, 'memo', mode);
  draw();
}

// ───── 月曆點兩下：新增特殊日期、活動、提醒、支出（欄位照熊寶系統）─────
const dashed = (k) => k.replace(/\//g, '-');
const todayKey = () => fmtDate(Date.now(), false);
async function addMoney(type, key) {
  const m = await sd.invoke('web:meta'), cats = (t) => { const l = t === '收入' ? m.income : m.expense; return l.length ? l : ['其他']; };
  const box = askForm('記一筆' + type, [
    { name: '收支', opts: ['支出', '收入'], value: type, half: true }, { name: '日期', type: 'date', value: dashed(key), need: true, half: true },
    { name: '金額', label: '金額', type: 'number', need: true, half: true }, { name: '類別', opts: cats(type), half: true },
    { name: '項目', hint: type === '收入' ? '例如：薪資' : '例如：午餐、電費' }, { name: '付款方式', opts: ['', ...m.payments] }, { name: '備註' }
  ], (v) => sd.invoke('web:add', 'money', v));
  box['金額'].focus();
  box['收支'].addEventListener('change', () => box['類別'].replaceChildren(...cats(box['收支'].value).map((x) => h('option', { value: x }, x))));
}
function addDay(key) {
  const go = {
    special: () => askForm('⭐ 特殊日期', [{ name: '名稱', need: true, hint: '例如：回診、生日' }, { name: '日期', type: 'date', value: dashed(key), need: true, half: true }, { name: '時間', label: '時間（可不填）', type: 'time', half: true }], (v) => sd.invoke('web:add', 'special', v)),
    activity: () => askForm('🎈 一般活動', [{ name: '名稱', need: true, hint: '例如：同學聚餐' }, { name: '日期', type: 'date', value: dashed(key), need: true, half: true }, { name: '時間', label: '時間（可不填）', type: 'time', half: true }, { name: '地點' }, { name: '內容', type: 'area' }], (v) => sd.invoke('web:add', 'activity', v)),
    remind: () => askForm('🔔 重要資訊提醒', [{ name: '標題', need: true, hint: '例如：汽車保險到期' }, { name: '類別', opts: ['一般', '繳費', '證件', '保險', '車輛保養', '稅務', '醫療', '預約', '生日紀念', '機票搶票', '節日', '其他'], half: true }, { name: '提醒日期', label: '日期', type: 'date', value: dashed(key), need: true, half: true }, { name: '時間', type: 'time', value: '09:00', half: true }, { name: '提前提醒天數', label: '提前幾天提醒', type: 'number', value: 3, half: true }, { name: '重複', opts: ['不重複', '每月', '每年'] }, { name: '內容', type: 'area' }, { name: '備註' }], (v) => sd.invoke('web:add', 'remind', v)),
    expense: () => addMoney('支出', key)
  };
  const s = sheet('新增 ' + key, h('div', { class: 'skinds' }, [['special', '⭐ 特殊日期'], ['activity', '🎈 一般活動'], ['remind', '🔔 重要資訊提醒'], ['expense', '💵 支出']].map(([k, t]) => h('button', { class: 'btn', 'data-kind': k, onclick: () => { s.close(); needPw(go[k]); } }, t))));
}

// ───── 月曆（只有生日和節慶）─────
// 生日每個人一種顏色：照今年生日先後輪流給，同一個人在格子和下面那行同色。名單只放記憶體
const BCOLORS = 10;
const who = (n) => n.replace(/生日|[\s🎂（）()]/g, '');
async function bdayColors() {
  const y = new Date().getFullYear(), map = new Map();
  for (const r of await Promise.all(Array.from({ length: 12 }, (_, i) => sd.invoke('lunar:month', y, i + 1)))) for (const d of r.cells) for (const x of d.items) if (x.kind === 'bday' && !map.has(who(x.name))) map.set(who(x.name), map.size % BCOLORS);
  return map;
}
// 搶票：格子只寫「飛機搶票／船舶搶票」，完整名稱列在月曆下面的提示那塊；特殊日期只列在下面
const isShip = (x) => /船|輪|艙/.test(x.name);
const tkLabel = (items) => { const s = new Set(items.filter((x) => x.kind === 'tk').map((x) => (isShip(x) ? '船舶' : '飛機'))); return s.size > 1 ? '機船搶票' : [...s][0] + '搶票'; };
const isInfo = (x) => x.kind === 'tk' || x.kind === 'sp';
const infoName = (x) => x.name + (x.kind === 'tk' ? ' 搶票' : '');
async function renderCalendar(c) {
  let colors = null;
  const kindOf = (x) => x.kind + (x.kind === 'bday' ? ' bd' + (colors.get(who(x.name)) || 0) : x.kind === 'tk' && isShip(x) ? ' ship' : '');
  let now = new Date(), y = now.getFullYear(), m = now.getMonth() + 1, pick = 0, seq = 0;
  const arrow = (t, label, n) => h('button', { class: 'cnav', 'aria-label': label, title: label, onclick: () => { const d = new Date(y, m - 1 + n, 1); y = d.getFullYear(); m = d.getMonth() + 1; pick = 0; draw(); } }, t);
  const back = h('button', { class: 'cnav ctoday', onclick: () => { y = now.getFullYear(); m = now.getMonth() + 1; pick = 0; draw(); } }, '今天');
  c.head.append(h('div', { class: 'cnavs' }, arrow('‹', '上個月', -1), back, arrow('›', '下個月', 1)));
  // 標題第二行：本日支出、本日收入；點了直接記一筆
  const dayOf = () => (pick ? `${y}/${pad2(m)}/${pad2(pick)}` : todayKey()); // 點了哪天就算哪天、記到那天
  const mon = (t) => { const v = h('span', { class: 'cv' }, '－'), n = h('span', {}, `本日${t}`); return { t, v, n, b: h('button', { class: 'cm nw', title: `點一下記一筆${t}`, 'aria-label': `本日${t}，點一下記一筆`, onclick: () => { const k = dayOf(); needPw(() => addMoney(t, k)); } }, n, ' ', v) }; };
  const mOut = mon('支出'), mIn = mon('收入');
  c.head.after(h('div', { class: 'cmoney' }, mOut.b, h('span', { class: 'cbar' }, '│'), mIn.b));
  let mseq = 0;
  const money = async () => { const my = ++mseq, k = dayOf(), r = await sd.invoke('web:money', k); if (my !== mseq) return; for (const x of [mOut, mIn]) { const l = (k === todayKey() ? '本日' : k.slice(5) + ' ') + x.t; x.n.textContent = l; x.b.setAttribute('aria-label', l + '，點一下記一筆'); } const f = (v) => (v == null ? '－' : '$' + Number(v).toLocaleString()); mOut.v.textContent = f(r.out); mIn.v.textContent = f(r.inc); };
  sd.on('web:changed', money); money();
  let told = null, last = { d: 0, t: 0 };
  const draw = async () => {
    const day = pick ? `${y}/${pad2(m)}/${pad2(pick)}` : null;
    if (day !== told) { told = day; money(); dispatchEvent(new CustomEvent('cal:pick', { detail: day })); } // 下面的天氣跟著換到那一天
    const my = ++seq, r = await sd.invoke('lunar:month', y, m);
    if (!colors) colors = await bdayColors();
    if (my !== seq) return;
    c.title.textContent = `${y} 年 ${m} 月`;
    const grid = h('div', { class: 'lgrid' });
    for (const w of '日一二三四五六') grid.append(h('div', { class: 'lwk' }, w));
    for (let i = 0; i < r.lead; i++) grid.append(h('div'));
    for (const d of r.cells) {
      const hit = d.items.find((x) => x.kind !== 'sp'), it = hit && hit.kind === 'tk' ? { ...hit, name: tkLabel(d.items) } : hit, today = d.d === now.getDate() && m === now.getMonth() + 1 && y === now.getFullYear();
      const cell = h('button', { class: 'lcell' + (it ? ' ' + kindOf(it) : '') + (today ? ' today' : '') + (pick === d.d ? ' pick' : ''), title: d.items.map((x) => x.name).join('、') },
        h('span', { class: 'ld' }, String(d.d)), it && h('span', { class: 'll' + (it.name.length > 4 ? ' long' : '') }, it.name));
      cell.addEventListener('click', () => {
        const t = Date.now(), twice = last.d === d.d && t - last.t < 450; // 點兩下同一天＝新增，判斷同熊寶系統
        last = twice ? { d: 0, t: 0 } : { d: d.d, t };
        pick = twice || pick !== d.d ? d.d : 0; draw();
        if (twice) addDay(`${y}/${pad2(m)}/${pad2(d.d)}`);
      });
      grid.append(cell);
    }
    const sel = pick && r.cells[pick - 1];
    const onDay = (t) => { const a = new Date(t.at); return !t.done && t.at && a.getFullYear() === y && a.getMonth() + 1 === m && a.getDate() === pick; };
    const todos = sel ? (await sd.invoke('store:get', 'todos', [])).filter(onDay).sort(byAt) : [];
    if (my !== seq) return;
    // 點的那天列生日、節慶、搶票、特殊日期、待辦事項；都沒有就整行不顯示。沒點日期：只列正在看的那個月的（這個月列今天起還沒到的）
    const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()), thisMonth = y === now.getFullYear() && m === now.getMonth() + 1, coming = [];
    for (const d of r.cells) { const n = Math.round((new Date(y, m - 1, d.d) - t0) / 864e5); if (n >= 0 || !thisMonth) for (const x of d.items) if (isInfo(x) || x.kind === 'bday' || x.kind === 'fest') coming.push({ ...x, name: isInfo(x) ? infoName(x) : x.name, date: `${pad2(m)}/${pad2(d.d)}`, days: n }); }
    const list = sel ? [...sel.items.filter((x) => x.kind === 'bday' || x.kind === 'fest' || isInfo(x)).map((x) => (isInfo(x) ? { ...x, name: infoName(x) } : x)), ...todos.map((t) => ({ kind: 'todo', name: t.text, n: t.hasTime ? fmtDate(t.at, true).slice(-5) : '待辦' }))].map((x) => ({ ...x, t: `${pad2(m)}/${pad2(sel.d)}` })) : coming.map((x) => ({ ...x, t: x.date, n: x.days > 0 ? x.days + ' 天後' : x.days ? '' : '今天' }));
    const rows = h('div', { class: 'cnext' }, list.map((x) => h('div', { class: 'crow ' + kindOf(x) }, h('span', { class: 'nw' }, x.t), h('span', { class: 'cn' }, x.name), h('span', { class: 'nw small' }, x.n || ''))));
    c.body.replaceChildren(grid, ...(list.length ? [rows] : []));
    c.body.classList.toggle('nolist', !list.length);
  };
  draw();
  sd.on('cal:changed', () => { colors = null; draw(); }); // 雲端資料有增減
  sd.on('store:changed', (k) => { if (k === 'todos' && pick) draw(); });
  setInterval(() => { const d = new Date(); if (d.toDateString() === now.toDateString()) return; now = d; y = d.getFullYear(); m = d.getMonth() + 1; pick = 0; draw(); money(); }, 30000); // 換日
}

const RENDER_W = { todo: renderTodo, weather: renderWeather, music: renderMusic, memo: renderMemo, lunar: renderCalendar };
