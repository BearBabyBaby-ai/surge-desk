// 格子排版：格子可自由移動，但不能和其他框框重疊。座標都是 {x, y, width, height}。
'use strict';
const TOL = 2; // 螢幕縮放比例換算的誤差
const GAP = 8;

function overlap(a, b, tol = TOL) {
  return a.x + a.width > b.x + tol && b.x + b.width > a.x + tol && a.y + a.height > b.y + tol && b.y + b.height > a.y + tol;
}
const inside = (r, area) => r.x >= area.x && r.y >= area.y && r.x + r.width <= area.x + area.width && r.y + r.height <= area.y + area.height;
const free = (r, others, tol) => !others.some((o) => overlap(r, o, tol));

// 離想放的位置最近、又不重疊的位置；本來就沒重疊就原位；完全沒空位回傳 null
function nearestFree(want, others, area) {
  const w = want.width, h = want.height;
  const x0 = Math.max(area.x, Math.min(area.x + area.width - w, want.x)), y0 = Math.max(area.y, Math.min(area.y + area.height - h, want.y));
  const start = { x: x0, y: y0, width: w, height: h };
  if (!inside(start, area)) return null;
  if (free(start, others)) return start;
  const xs = [x0, area.x, area.x + area.width - w], ys = [y0, area.y, area.y + area.height - h];
  for (const o of others) { xs.push(o.x - w - GAP, o.x + o.width + GAP, o.x - w, o.x + o.width); ys.push(o.y - h - GAP, o.y + o.height + GAP, o.y - h, o.y + o.height); }
  let best = null, bd = Infinity;
  for (const tol of [0, TOL]) { if (best) break; // 找新位置時完全不重疊；真的沒有才容許換算誤差
  for (const x of new Set(xs)) for (const y of new Set(ys)) {
    const r = { x, y, width: w, height: h };
    const d = (x - x0) ** 2 + (y - y0) ** 2;
    if (d < bd && inside(r, area) && free(r, others, tol)) { best = r; bd = d; }
  } }
  return best;
}

// 從右下角拉大時，碰到其他框框就停住
function limitResize(cur, next, others, area) {
  const r = { x: cur.x, y: cur.y, width: Math.min(next.width, area.x + area.width - cur.x), height: Math.min(next.height, area.y + area.height - cur.y) };
  for (const o of others) {
    if (!overlap(r, o) || overlap(cur, o)) continue;
    const w = o.x - r.x, h = o.y - r.y;
    const right = o.x + TOL >= cur.x + cur.width, below = o.y + TOL >= cur.y + cur.height;
    if (right && (!below || r.width - w <= r.height - h)) r.width = w; else r.height = h;
  }
  return r;
}

// 從任一邊或角拉大小（dir：n 上、s 下、w 左、e 右）；拉左、上時鏡射成右下角來算，對邊固定不動
function resizeEdge(cur, next, others, area, dir) {
  const flip = (r) => ({ x: dir.includes('w') ? -(r.x + r.width) : r.x, y: dir.includes('n') ? -(r.y + r.height) : r.y, width: r.width, height: r.height });
  return flip(limitResize(flip(cur), next, others.map(flip), flip(area)));
}

// n 個格子在範圍內排成不重疊的格狀；標準大小放得下就用標準大小，放不下才縮小
function grid(n, area, size, min, gap) {
  const fit = (w, h) => ({ cols: Math.max(1, Math.floor((area.width + gap) / (w + gap))), rows: Math.max(1, Math.floor((area.height + gap) / (h + gap))) });
  let { w, h } = size;
  let { cols, rows } = fit(w, h);
  if (w > area.width || h > area.height) rows = 0;
  if (cols * rows < n) {
    let best = null;
    const max = fit(min.w, min.h);
    for (let c = 1; c <= max.cols; c++) {
      const r = Math.ceil(n / c);
      if (r > max.rows) continue;
      const cw = Math.min(size.w, Math.floor((area.width + gap) / c - gap)), ch = Math.min(size.h, Math.floor((area.height + gap) / r - gap));
      if (!best || cw * ch > best.w * best.h) best = { w: cw, h: ch, cols: c };
    }
    if (!best) { // 比最小尺寸還擠：平均分，仍然不重疊
      const c = Math.ceil(Math.sqrt(n * area.width / area.height)), rr = Math.ceil(n / c);
      gap = 4;
      best = { w: Math.floor((area.width + gap) / c - gap), h: Math.floor((area.height + gap) / rr - gap), cols: c };
    }
    ({ w, h, cols } = best);
  }
  return Array.from({ length: n }, (_, i) => ({ x: area.x + (i % cols) * (w + gap), y: area.y + Math.floor(i / cols) * (h + gap), width: w, height: h }));
}

// 依每格需要的高度排成直欄：need(寬) 回傳那一格要多高。欄數依螢幕大小決定，挑內容露出最多的排法。
function pack(needs, area, minW, maxW, minH, gap) {
  const n = needs.length;
  if (!n) return [];
  let best = null;
  for (let c = 1; c <= Math.min(n, Math.max(1, Math.floor((area.width + gap) / (minW + gap)))); c++) {
    const w = Math.min(maxW, Math.floor((area.width + gap) / c - gap));
    const cols = Array.from({ length: c }, () => ({ sum: 0, list: [] }));
    needs.forEach((f, i) => {
      const col = cols.reduce((a, b) => (b.sum < a.sum ? b : a)), h = Math.max(minH, f(w));
      col.list.push({ i, h }); col.sum += h + gap;
    });
    if (cols.some((col) => col.list.length * (minH + gap) - gap > area.height)) continue;
    const cut = cols.reduce((a, col) => a + Math.max(0, col.sum - gap - area.height), 0);
    if (!best || cut < best.cut) best = { cut, w, cols };
  }
  if (!best) return null;
  const out = [];
  best.cols.forEach((col, k) => {
    let over = col.sum - gap - area.height;
    if (over > 0) { // 放不下就從最高的開始縮，裡面可以捲動
      let lo = minH, hi = area.height;
      const room = area.height - gap * (col.list.length - 1);
      for (let t = 0; t < 20; t++) { const m = (lo + hi) / 2; if (col.list.reduce((a, x) => a + Math.min(x.h, m), 0) > room) hi = m; else lo = m; }
      for (const x of col.list) x.h = Math.min(x.h, Math.floor(lo));
    }
    let y = area.y;
    for (const x of col.list) { out[x.i] = { x: area.x + k * (best.w + gap), y, width: best.w, height: x.h }; y += x.h + gap; }
  });
  return out;
}

module.exports = { overlap, nearestFree, limitResize, resizeEdge, grid, pack };
