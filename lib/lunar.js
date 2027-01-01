// 農曆與節氣（lunar-javascript，離線計算），輸出一律繁體
'use strict';
const { Solar } = require('lunar-javascript');

const TC = { 腊: '臘', 闰: '閏', 惊蛰: '驚蟄', 芒种: '芒種', 处暑: '處暑', 小满: '小滿', 谷雨: '穀雨' };
const tc = (s) => { let r = s; for (const k of Object.keys(TC)) r = r.split(k).join(TC[k]); return r; };
const MONTH = ['', '正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '臘月'];
const DAY = ['', '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十', '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十', '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十'];
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const JIEQI = new Set(['冬至', '小寒', '大寒', '立春', '雨水', '驚蟄', '春分', '清明', '穀雨', '立夏', '小滿', '芒種', '夏至', '小暑', '大暑', '立秋', '處暑', '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪']);

function monthName(l) { const m = l.getMonth(); return (m < 0 ? '閏' : '') + MONTH[Math.abs(m)]; }
function pad(n) { return String(n).padStart(2, '0'); }

function today(now = new Date()) {
  const s = Solar.fromYmd(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const l = s.getLunar();
  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  // 最近一個已過與下一個節氣（只算二十四節氣）
  let prev = null, next = null;
  for (let d = -20; d <= 20; d++) {
    const x = new Date(t0 + d * 86400000);
    const jq = tc(Solar.fromYmd(x.getFullYear(), x.getMonth() + 1, x.getDate()).getLunar().getJieQi() || '');
    if (!JIEQI.has(jq)) continue;
    if (d <= 0) prev = { name: jq, date: `${pad(x.getMonth() + 1)}/${pad(x.getDate())}`, ymd: `${x.getFullYear()}/${pad(x.getMonth() + 1)}/${pad(x.getDate())}` };
    if (d > 0 && !next) next = { name: jq, date: `${pad(x.getMonth() + 1)}/${pad(x.getDate())}`, ymd: `${x.getFullYear()}/${pad(x.getMonth() + 1)}/${pad(x.getDate())}`, days: d };
  }
  return {
    ganzhi: tc(l.getYearInGanZhi()) + '年',
    lunar: monthName(l) + DAY[l.getDay()],
    date: `${now.getFullYear()}/${pad(now.getMonth() + 1)}/${pad(now.getDate())}`,
    week: '星期' + WEEK[now.getDay()],
    todayJieqi: JIEQI.has(tc(l.getJieQi() || '')) ? tc(l.getJieQi()) : '',
    prev, next
  };
}

function month(y, m) { // m: 1-12
  const first = new Date(y, m - 1, 1);
  const days = new Date(y, m, 0).getDate();
  const cells = [];
  for (let d = 1; d <= days; d++) {
    const l = Solar.fromYmd(y, m, d).getLunar();
    const jq = tc(l.getJieQi() || '');
    const label = JIEQI.has(jq) ? jq : (l.getDay() === 1 ? monthName(l) : DAY[l.getDay()]);
    cells.push({ d, label, jieqi: JIEQI.has(jq) });
  }
  return { y, m, lead: first.getDay(), cells };
}

module.exports = { today, month };
