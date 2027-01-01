// 天氣：以熊寶WebOS 的為準（中央氣象署鄉鎮預報，WebOS 每小時整理成 wx/cwa.json，免金鑰）；
// 澎湖以外的城市、或那份讀不到時才用 Open-Meteo（免金鑰）。預設馬公
'use strict';

const CODE = {
  0: '晴', 1: '大致晴', 2: '多雲', 3: '陰', 45: '霧', 48: '霧',
  51: '毛毛雨', 53: '毛毛雨', 55: '毛毛雨', 56: '凍雨', 57: '凍雨',
  61: '小雨', 63: '雨', 65: '大雨', 66: '凍雨', 67: '凍雨',
  71: '小雪', 73: '雪', 75: '大雪', 77: '雪', 80: '陣雨', 81: '陣雨', 82: '大陣雨',
  85: '陣雪', 86: '陣雪', 95: '雷雨', 96: '雷雨', 99: '雷雨'
};
const DIR = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];
function beaufort(kmh) {
  const t = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118];
  let b = 0; while (b < t.length && kmh >= t[b]) b++; return b;
}

// 熊寶WebOS 有的六個鄉鎮
const TOWN = { 馬公: '1001601', 湖西: '1001602', 白沙: '1001603', 西嶼: '1001604', 望安: '1001605', 七美: '1001606' };
const CWA = ['https://bearbabybaby-ai.github.io/bearbao-webos/wx/cwa.json', 'https://raw.githubusercontent.com/BearBabyBaby-ai/bearbao-webos/main/wx/cwa.json'];
// 澎湖範圍內才算，別縣市同名的不算
const townOf = (loc) => (loc.lat > 23.1 && loc.lat < 23.9 && loc.lon > 119.2 && loc.lon < 119.8 ? TOWN[Object.keys(TOWN).find((k) => String(loc.name).includes(k))] : null);
// 天氣文字 → 圖示
const iconOf = (t) => (/雷/.test(t) ? 95 : /雨/.test(t) ? 61 : /雪/.test(t) ? 71 : /霧/.test(t) ? 45 : /^陰|時陰/.test(t) ? 3 : /雲/.test(t) ? 2 : /晴/.test(t) ? 0 : 3);
const num = (v) => { const m = /-?\d+(\.\d+)?/.exec(v == null ? '' : String(v)); return m ? +m[0] : null; };
const wk = (d) => '日一二三四五六'[new Date(d.replace(/\//g, '-') + 'T00:00:00Z').getUTCDay()];
const tw = (t) => { const s = new Date(t + 8 * 3600e3).toISOString(); return { day: s.slice(0, 10).replace(/-/g, '/'), time: s.slice(11, 16) }; }; // 台灣時間
// 每天的最高最低照熊寶WebOS：白天、晚上兩格取最高最低，今天另加剩下的每小時
function fromCwa(x, loc, t = Date.now()) {
  const { day, time } = tw(t), H = x.h || [], W = x.w || [], key = day + ' ' + time.slice(0, 2) + ':00';
  const c = H.filter((r) => r.d + ' ' + r.t <= key).pop() || H[0];
  if (!c || Math.abs(Date.parse(c.d.replace(/\//g, '-') + 'T' + c.t + ':00+08:00') - t) > 6 * 3600e3) return null; // 太舊就不用
  const days = [];
  for (const d of [...new Set(W.map((r) => r.d))].filter((k) => k >= day).sort().slice(0, 8)) {
    const s = W.filter((r) => r.d === d), h = d === day ? H.filter((r) => r.d === d && r.d + ' ' + r.t >= key) : [];
    const T = [...s.flatMap((r) => [r.lo, r.hi]), ...h.map((r) => r.temp)].map(num).filter((v) => v != null);
    const P = [...s.map((r) => r.p), ...h.map((r) => r.pop)].map(num).filter((v) => v != null);
    if (!T.length) continue;
    days.push({ key: d, date: d.slice(5), week: wk(d), code: iconOf(s[0].wx || ''), text: s[0].wx || '', wind: (s[0].wd || '') + (s[0].bf ? ' ' + s[0].bf + ' 級' : ''), max: Math.max(...T), min: Math.min(...T), rain: P.length ? Math.max(...P) : null });
  }
  return days.length ? { city: loc.name, src: '中央氣象署', today: day, temp: c.temp, feel: c.at, code: iconOf(c.wx || ''), text: c.wx || '', wind: (c.wd || '') + (c.bf ? ' ' + c.bf + ' 級' : ''), days, at: t } : null;
}
async function get(loc) {
  const id = townOf(loc);
  if (id) for (const u of CWA) {
    try {
      const r = await fetch(u + '?t=' + Math.floor(Date.now() / 6e5), { cache: 'no-store', signal: AbortSignal.timeout(12000) });
      const w = r.ok && fromCwa((await r.json())[id] || {}, loc);
      if (w) return w;
    } catch (e) {}
  }
  return openMeteo(loc);
}
async function openMeteo(loc) {
  const u = 'https://api.open-meteo.com/v1/forecast?latitude=' + loc.lat + '&longitude=' + loc.lon +
    '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,wind_direction_10m_dominant&timezone=Asia%2FTaipei&forecast_days=8';
  const r = await fetch(u);
  if (!r.ok) throw new Error('天氣資料讀取失敗 ' + r.status);
  const j = await r.json();
  const c = j.current;
  const days = j.daily.time.map((t, i) => {
    const key = t.replace(/-/g, '/');
    return {
      key, date: key.slice(5), week: wk(key),
      wind: DIR[Math.round(j.daily.wind_direction_10m_dominant[i] / 45) % 8] + '風 ' + beaufort(j.daily.wind_speed_10m_max[i]) + ' 級',
      code: j.daily.weather_code[i],
      text: CODE[j.daily.weather_code[i]] || '',
      max: Math.round(j.daily.temperature_2m_max[i]),
      min: Math.round(j.daily.temperature_2m_min[i]),
      rain: j.daily.precipitation_probability_max[i]
    };
  });
  return {
    city: loc.name, src: 'Open-Meteo', today: tw(Date.now()).day,
    temp: Math.round(c.temperature_2m),
    feel: Math.round(c.apparent_temperature),
    code: c.weather_code,
    text: CODE[c.weather_code] || '',
    wind: DIR[Math.round(c.wind_direction_10m / 45) % 8] + '風 ' + beaufort(c.wind_speed_10m) + ' 級',
    days,
    at: Date.now()
  };
}

async function findCity(name) {
  const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=8&language=zh&name=' + encodeURIComponent(name));
  const j = await r.json();
  return (j.results || []).map((x) => ({ name: x.name, lat: x.latitude, lon: x.longitude, area: [x.admin1, x.country].filter(Boolean).join('・') }));
}

module.exports = { get, findCity, fromCwa, townOf };
