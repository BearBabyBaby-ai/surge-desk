// 天氣：Open-Meteo（免金鑰），預設馬公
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
const pad = (n) => String(n).padStart(2, '0');

async function get(loc) {
  const u = 'https://api.open-meteo.com/v1/forecast?latitude=' + loc.lat + '&longitude=' + loc.lon +
    '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FTaipei&forecast_days=6';
  const r = await fetch(u);
  if (!r.ok) throw new Error('天氣資料讀取失敗 ' + r.status);
  const j = await r.json();
  const c = j.current;
  const days = j.daily.time.map((t, i) => {
    const d = new Date(t + 'T00:00:00+08:00');
    return {
      date: `${pad(d.getMonth() + 1)}/${pad(d.getDate())}`,
      week: '日一二三四五六'[new Date(t + 'T12:00:00+08:00').getDay()],
      code: j.daily.weather_code[i],
      text: CODE[j.daily.weather_code[i]] || '',
      max: Math.round(j.daily.temperature_2m_max[i]),
      min: Math.round(j.daily.temperature_2m_min[i]),
      rain: j.daily.precipitation_probability_max[i]
    };
  });
  return {
    city: loc.name,
    temp: Math.round(c.temperature_2m),
    feel: Math.round(c.apparent_temperature),
    code: c.weather_code,
    text: CODE[c.weather_code] || '',
    wind: DIR[Math.round(c.wind_direction_10m / 45) % 8] + '風 ' + beaufort(c.wind_speed_10m) + ' 級',
    days: days.slice(1),
    at: Date.now()
  };
}

async function findCity(name) {
  const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=8&language=zh&name=' + encodeURIComponent(name));
  const j = await r.json();
  return (j.results || []).map((x) => ({ name: x.name, lat: x.latitude, lon: x.longitude, area: [x.admin1, x.country].filter(Boolean).join('・') }));
}

module.exports = { get, findCity };
