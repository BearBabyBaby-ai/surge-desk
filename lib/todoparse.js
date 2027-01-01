// 待辦：從一般講話裡找出日期時間（不連 AI）
'use strict';

const CN = { 〇: 0, 零: 0, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
function cnNum(s) {
  if (/^\d+$/.test(s)) return parseInt(s, 10);
  if (s === '十') return 10;
  let m = s.match(/^([一二兩三四五六七八九])?十([一二三四五六七八九])?$/);
  if (m) return (m[1] ? CN[m[1]] : 1) * 10 + (m[2] ? CN[m[2]] : 0);
  if (s.length === 1 && s in CN) return CN[s];
  return NaN;
}
const NUM = '(\\d{1,2}|[一二兩三四五六七八九十]{1,3})';
const WD = { 日: 0, 天: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };

function parse(input, now = new Date()) {
  let text = ' ' + input.trim() + ' ';
  let date = null, hasTime = false, h = 0, mi = 0;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const cut = (re) => { text = text.replace(re, ' '); };

  let m;
  if ((m = text.match(/(\d{4})[\/\-.年](\d{1,2})[\/\-.月](\d{1,2})[日號]?/))) {
    date = new Date(+m[1], +m[2] - 1, +m[3]); cut(m[0]);
  } else if ((m = text.match(new RegExp('(' + NUM.slice(1, -1) + ')月(' + NUM.slice(1, -1) + ')[日號]')))) {
    date = new Date(now.getFullYear(), cnNum(m[1]) - 1, cnNum(m[2])); cut(m[0]);
    if (date < today) date.setFullYear(date.getFullYear() + 1);
  } else if ((m = text.match(/(?:^|\s)(\d{1,2})\/(\d{1,2})(?=\s|$|[^\d:])/))) {
    date = new Date(now.getFullYear(), +m[1] - 1, +m[2]); cut(m[1] + '/' + m[2]);
    if (date < today) date.setFullYear(date.getFullYear() + 1);
  } else if ((m = text.match(/大後天|後天|明天|明日|今天|今日|今晚|明晚/))) {
    const off = { 今天: 0, 今日: 0, 今晚: 0, 明天: 1, 明日: 1, 明晚: 1, 後天: 2, 大後天: 3 }[m[0]];
    date = new Date(today); date.setDate(date.getDate() + off); cut(m[0]);
    if (m[0] === '今晚' || m[0] === '明晚') text = ' 晚上 ' + text;
  } else if ((m = text.match(/(下下|下|這|本)?(?:個)?(?:星期|禮拜|週|周)([一二三四五六日天])/))) {
    const target = WD[m[2]];
    date = new Date(today);
    const di = (today.getDay() + 6) % 7, ti = (target + 6) % 7;
    let diff = (target - today.getDay() + 7) % 7;
    if (m[1] === '下') diff = (7 - di) + ti;
    if (m[1] === '下下') diff = (7 - di) + ti + 7;
    if (m[1] === '這' || m[1] === '本') diff = ti - di;
    date.setDate(date.getDate() + diff); cut(m[0]);
  }

  let pm = null;
  if ((m = text.match(/凌晨|清晨|早上|上午|中午|下午|傍晚|晚上|半夜/))) {
    pm = m[0]; cut(m[0]);
  }
  if ((m = text.match(/(\d{1,2}):(\d{2})/))) {
    h = +m[1]; mi = +m[2]; hasTime = true; cut(m[0]);
  } else if ((m = text.match(new RegExp(NUM + '\\s*[點点時](?:\\s*(半|' + NUM.slice(1, -1) + ')\\s*分?)?')))) {
    h = cnNum(m[1]); mi = m[2] === '半' ? 30 : m[2] ? cnNum(m[2]) : 0; hasTime = true; cut(m[0]);
  }
  if (hasTime && pm) {
    if (/下午|傍晚|晚上/.test(pm) && h < 12) h += 12;
    if (pm === '中午' && h < 6) h += 12;
    if (pm === '半夜' && h === 12) h = 0;
  } else if (!hasTime && pm) {
    hasTime = true;
    h = { 凌晨: 5, 清晨: 6, 早上: 8, 上午: 9, 中午: 12, 下午: 14, 傍晚: 17, 晚上: 19, 半夜: 0 }[pm];
  }
  if (hasTime && !date) { date = new Date(today); if (h * 60 + mi < now.getHours() * 60 + now.getMinutes()) date.setDate(date.getDate() + 1); }
  if (date && hasTime) date.setHours(h, mi, 0, 0);
  const rest = text.replace(/\s+/g, ' ').trim() || input.trim();
  return { text: rest, at: date ? date.getTime() : null, hasTime };
}

module.exports = { parse };
