// 氣象署正式特報（低溫、大雨、豪雨、強風、颱風），只看澎湖。讀氣象署網站公開的特報檔，不自己用氣溫猜。
'use strict';
const URL_W = 'https://www.cwa.gov.tw/Data/js/warn/Warning_Content.js';
const KIND = [['typhoon', /颱風/], ['rain2', /豪雨/], ['rain', /大雨/], ['cold', /低溫/], ['wind', /強風/]];
const un = (s) => s.replace(/\\n/g, '\n').replace(/\\(.)/g, '$1').replace(/&quot;/g, '"');
// 只當文字讀，不執行下載來的程式
function parse(js, now = Date.now()) {
  const out = [], t = String(js);
  for (const m of t.matchAll(/'C'\s*:\s*\{([\s\S]*?)\n\t\t\}/g)) {
    const f = {};
    for (const x of m[1].matchAll(/'(title|issued|validto|content|content_web)'\s*:\s*'((?:[^'\\]|\\.)*)'/g)) f[x[1]] = un(x[2]);
    const title = (f.title || '').trim(), kind = KIND.find((k) => k[1].test(title));
    if (!kind) continue;
    const end = Date.parse((f.validto || '').replace(/\//g, '-').replace(' ', 'T') + ':00+08:00');
    if (end && end < now) continue;
    const full = f.content_web || f.content || '', body = full.split(/\n三、/)[0]; // 第三段是注意事項，不是區域
    // 有分區域就只看區域那段；澎湖寫在哪個燈號（大雨、豪雨）下面就是哪個
    const area = /\n二、/.test(body) ? body.slice(body.search(/\n二、/)) : body;
    const near = kind[0] === 'typhoon' ? /澎湖|[臺台]灣海峽/ : /澎湖/;
    if (!near.test(area)) continue;
    const head = [...area.slice(0, area.search(near)).matchAll(/【([^】]+)】/g)].map((x) => x[1]).pop() || '';
    let name = title, k = kind[0];
    if (/^rain/.test(k)) { if (/豪雨/.test(head)) { k = 'rain2'; name = '豪雨特報'; } else if (/大雨/.test(head)) { k = 'rain'; name = '大雨特報'; } }
    if (!out.some((o) => o.name === name)) out.push({ kind: k, name: name.replace(/^陸上強風/, '強風'), level: (/[黃橙紅]色/.exec(head) || [''])[0], until: end ? f.validto.slice(5) : '', text: full.trim() });
  }
  return out.sort((a, b) => KIND.findIndex((x) => x[0] === a.kind) - KIND.findIndex((x) => x[0] === b.kind));
}
let cache = null;
async function get() {
  if (cache && Date.now() - cache.at < 10 * 60000) return cache.list;
  try {
    const r = await fetch(URL_W + '?t=' + Math.floor(Date.now() / 6e5), { cache: 'no-store', signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw new Error();
    const t = await r.text();
    if (!/WarnContent/.test(t)) throw new Error();
    cache = { at: Date.now(), list: parse(t) };
    return cache.list;
  } catch (e) { return cache && Date.now() - cache.at < 3 * 3600e3 ? cache.list : []; }
}
module.exports = { parse, get, reset: () => { cache = null; } };
