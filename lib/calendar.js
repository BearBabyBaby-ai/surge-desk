// 月曆：每格只顯示一項，優先順序照熊寶WebOS：生日＞國曆節慶＞農曆節慶＞24 節氣＞搶票／特殊＞農曆日期。
// 節慶＝固定節日＋雲端資料；生日、搶票、特殊只來自雲端（熊寶WebOS 同一份：特殊日期、重要資訊提醒）。
'use strict';
const { Solar } = require('lunar-javascript');
const p2 = (n) => String(n).padStart(2, '0');
const clean = (s) => String(s == null ? '' : s).replace(/<br\s*\/?>/gi, ' ').trim();
// 固定節日與判斷規則跟熊寶WebOS 一致
const FEST_S = [['01/01', '元旦'], ['02/28', '和平紀念日'], ['04/04', '兒童節'], ['05/01', '勞動節'], ['09/28', '教師節'], ['10/10', '國慶日'], ['10/25', '光復節'], ['12/25', '行憲紀念日'], ['12/25', '聖誕節']];
const FEST_L = { '1-1': '春節', '1-15': '元宵節', '5-5': '端午節', '7-7': '七夕', '7-15': '中元節', '8-15': '中秋節', '9-9': '重陽節' };
const TERM = { 惊蛰: '驚蟄', 谷雨: '穀雨', 小满: '小滿', 芒种: '芒種', 处暑: '處暑' }; // 節氣轉繁體
const LM = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '臘月'];
const RANK = { bday: 0, fest: 1, lfest: 2, term: 3, tk: 4, sp: 4, lun: 5 };
const isLunarFest = (n) => /除夕|春節|元宵|端午|七夕|中元|中秋|重陽/.test(n);
// 初一顯示月份加初一，其餘只顯示日
const lunLabel = (l) => (l.getDay() === 1 ? (l.getMonth() < 0 ? '閏' : '') + LM[Math.abs(l.getMonth()) - 1] + '初一' : l.getDayInChinese());
const SAME = { 雙十節: '國慶日', 正月初一: '春節' }; // 同一個節日的不同寫法

function parseDate(s) {
  const m = /(\d{2,4})\s*[/\-.年]\s*(\d{1,2})\s*[/\-.月]\s*(\d{1,2})/.exec(clean(s));
  if (!m) return null;
  const y = +m[1] < 1000 ? +m[1] + 1911 : +m[1];
  return +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31 ? { y, md: p2(+m[2]) + '/' + p2(+m[3]) } : null;
}
// 單日、多日、期間、期間＋星期（規則同熊寶WebOS）
function expandDates(s) {
  const x = clean(s), re = /(\d{2,4})\s*[/\-.年]\s*(\d{1,2})\s*[/\-.月]\s*(\d{1,2})\s*日?/g, toks = [], out = new Map();
  let m;
  while ((m = re.exec(x))) { const y = +m[1] < 1000 ? +m[1] + 1911 : +m[1]; if (+m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31) toks.push({ t: Date.UTC(y, m[2] - 1, +m[3]), a: m.index, b: m.index + m[0].length }); }
  const put = (t) => { const d = new Date(t); out.set(t, { y: d.getUTCFullYear(), md: p2(d.getUTCMonth() + 1) + '/' + p2(d.getUTCDate()) }); };
  for (let i = 0; i < toks.length; i++) {
    const n = toks[i + 1];
    if (n && /^\s*[-－–—~～至到]\s*$/.test(x.slice(toks[i].b, n.a))) {
      const wd = new Set([...x.slice(n.b, toks[i + 2] ? toks[i + 2].a : x.length).matchAll(/(?:週|周|星期|禮拜)\s*([日天一二三四五六])/g)].map((w) => (w[1] === '天' ? 0 : '日一二三四五六'.indexOf(w[1]))));
      for (let t = Math.min(toks[i].t, n.t), k = 0; t <= Math.max(toks[i].t, n.t) && k < 1500; t += 864e5, k++) if (!wd.size || wd.has(new Date(t).getUTCDay())) put(t);
      i++;
    } else put(toks[i].t);
  }
  return [...out.values()];
}
const objs = (rows) => { const h = (rows[0] || []).map(clean); return rows.slice(1).map((r) => Object.fromEntries(h.map((k, i) => [k, clean(r[i])]))); };

// 雲端兩張表 → 生日（每年重複）、節日、搶票、特殊（特殊日期表裡其他的）
function fromCloud(special, remind) {
  const out = [];
  const add = (kind, name, d, yearly) => { if (name && d && !/測試|勿當真|搶票/.test(name)) out.push({ kind, name, y: yearly ? 0 : d.y, md: d.md }); };
  const more = (kind, name, dates, rep) => { // 搶票、特殊：指定的日期，可多天；每年、每月的照重複
    const n = clean(name).replace(/\s*[-－]?\s*搶票日?$/, '').replace(/^(19|20)\d\d\s*年?\s*/, '');
    if (!n || /測試|勿當真/.test(name)) return;
    const ds = expandDates(dates);
    for (const d of /每[年月]/.test(rep || '') ? ds.slice(0, 1) : ds) out.push({ kind, name: n, y: /每[年月]/.test(rep || '') ? 0 : d.y, md: d.md, monthly: /每月/.test(rep || '') });
  };
  for (const r of objs(special || [])) {
    if (/搶票/.test(r['類別'])) { more('tk', r['名稱'], r['日期']); continue; }
    if (/節日/.test(r['類別'])) add('fest', r['名稱'], parseDate(r['日期']), false);
    else if (/生日/.test(r['名稱'])) add('bday', r['名稱'], parseDate(r['日期']), true);
    else more('sp', r['名稱'], r['日期']);
  }
  for (const r of objs(remind || [])) {
    if (/已完成/.test(r['狀態'])) continue;
    if (/搶票/.test(r['類別'])) { more('tk', r['標題'], r['提醒日期'], r['重複']); continue; }
    if (/生日/.test(r['類別'] + r['標題'])) add('bday', r['標題'], parseDate(r['提醒日期']), true);
    else if (/節日/.test(r['類別'])) add('fest', r['標題'], parseDate(r['提醒日期']), /每年/.test(r['重複']));
  }
  return out;
}

function dayItems(y, m, d, cloud) {
  const md = p2(m) + '/' + p2(d), out = [];
  const add = (kind, name) => {
    const n = (kind === 'fest' && SAME[name]) || name;
    if (!out.some((o) => o.kind === kind && (o.name.includes(n) || n.includes(o.name)))) out.push({ kind, name: n });
  };
  for (const c of cloud) if (c.kind === 'bday' && c.md === md) add('bday', c.name);
  for (const [k, n] of FEST_S) if (k === md) add('fest', n);
  const l = Solar.fromYmd(y, m, d).getLunar();
  const n = FEST_L[l.getMonth() + '-' + l.getDay()];
  if (n) add('fest', n);
  if (/^清明$/.test(l.getJieQi() || '')) add('fest', '清明節');
  if (m === 5 && new Date(y, 4, d).getDay() === 0 && d > 7 && d < 15) add('fest', '母親節');
  if (md === '08/08') add('fest', '父親節');
  const t = new Date(y, m - 1, d + 1), tl = Solar.fromYmd(t.getFullYear(), t.getMonth() + 1, t.getDate()).getLunar();
  if (tl.getMonth() === 1 && tl.getDay() === 1) add('fest', '除夕');
  for (const c of cloud) if (c.kind === 'fest' && c.md === md && (!c.y || c.y === y)) add('fest', c.name);
  const term = l.getJieQi() || '', tn = TERM[term] || term;
  if (tn && !out.some((o) => o.name === tn || o.name === tn + '節')) out.push({ kind: 'term', name: tn });
  for (const c of cloud) if ((c.kind === 'tk' || c.kind === 'sp') && (c.monthly ? c.md.slice(3) === p2(d) : c.md === md && (!c.y || c.y === y)) && !out.some((o) => o.name === c.name)) out.push({ kind: c.kind, name: c.name });
  out.push({ kind: 'lun', name: lunLabel(l) });
  const rank = (o) => RANK[o.kind === 'fest' && isLunarFest(o.name) ? 'lfest' : o.kind];
  return out.map((o, i) => [o, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map((a) => a[0]);
}

function month(y, m, cloud = []) {
  const days = new Date(y, m, 0).getDate();
  return { y, m, lead: new Date(y, m - 1, 1).getDay(), cells: Array.from({ length: days }, (_, i) => ({ d: i + 1, items: dayItems(y, m, i + 1, cloud) })) };
}
// 從今天起最近的幾個（一年內）
function next(cloud = [], n = 3, now = new Date()) {
  const out = [];
  for (let i = 0; i < 366 && out.length < n; i++) {
    const t = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    for (const it of dayItems(t.getFullYear(), t.getMonth() + 1, t.getDate(), cloud)) if (it.kind === 'bday' || it.kind === 'fest') out.push({ ...it, date: p2(t.getMonth() + 1) + '/' + p2(t.getDate()), days: i });
  }
  return out.slice(0, n);
}
module.exports = { fromCloud, month, next };

// ───── 雲端資料（使用者貼的試算表連結，只加密存在這台電腦）─────
function csv(t) {
  const rows = []; let row = [], f = '', q = false;
  t = String(t).replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c !== '"') f += c; else if (t[i + 1] === '"') { f += c; i++; } else q = false; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}
// 從貼上的文字找出試算表與分頁，可一次貼好幾個
function links(text) {
  const out = [], re = /docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]{20,})(\S*)/g;
  let m;
  while ((m = re.exec(String(text)))) { const g = /gid=(\d+)/.exec(m[2]), k = m[1] + '|' + (g ? g[1] : '0'); if (!out.includes(k)) out.push(k); }
  return out;
}
// 全部讀到才回傳；有一張讀不到就丟出錯誤，由呼叫的地方保留原本的資料
async function read(list, getText) {
  let special = [], remind = [], found = 0;
  for (const t of await Promise.all(list.map((k) => { const [id, gid] = k.split('|'); return getText(`https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=${gid}&_=${Date.now()}`); }))) {
    if (/^\s*</.test(t)) throw new Error('讀不到資料，請確認連結');
    const rows = csv(t), h = (rows[0] || []).map(clean);
    if (h.includes('提醒日期') && h.includes('標題')) { remind = rows; found++; }
    else if (h.includes('日期') && h.includes('名稱')) { special = rows; found++; }
  }
  if (!found) throw new Error('這個連結不是特殊日期或重要資訊提醒');
  return fromCloud(special, remind);
}
Object.assign(module.exports, { csv, links, read });
