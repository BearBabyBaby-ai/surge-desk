// 跟熊寶WebOS 同一組雲端程式：記帳、收支合計、特殊日期、活動、重要資訊提醒、待辦。
// 連線密碼由使用者在 Surge 桌面自己輸入，只加密存在這台電腦；收支資料只放記憶體。
'use strict';
const ledger = require('./ledger');
const FIN = 'https://script.google.com/macros/s/AKfycbzjADnV9ZbjE6EX_tramnZmo-CuYcOsQQuWNPwU_Mn7VNBveMi17Q3xcEcaIitVlsjB/exec';
const GAS = 'https://script.google.com/macros/s/AKfycbxSqvADDYqC-tLHiOQCLhgBTNZE-kQ2Js2AJN6tvkNbm0epZVXuYR7aNKTAyobdgfyAYA/exec';
const zh = (e, d) => (e && /[一-鿿]/.test(e.message || '') ? e.message : d);

class WebOS {
  // post(url, body)：送出並回傳文字；pw：{ get, set }
  constructor(post, pw, changed) { this.post = post; this.pw = pw; this.changed = changed; this.data = null; this.busy = null; }
  on() { return !!this.pw.get(); }
  async send(url, body) {
    let t;
    try { t = await this.post(url, JSON.stringify(body)); } catch (e) { const x = new Error('雲端沒有回應，請先看有沒有存進去，再決定要不要重存'); x.unsure = true; throw x; }
    try { return JSON.parse(t); } catch (e) { const x = new Error('雲端沒有回應，請先看有沒有存進去，再決定要不要重存'); x.unsure = true; throw x; }
  }
  async fin(action, payload, token = this.pw.get()) {
    if (!token) { const e = new Error('還沒輸入連線密碼'); e.pw = true; throw e; }
    const o = await this.send(FIN, { ...payload, action, token });
    if (o && o.ok) return o.data;
    if (o && o.auth === false) { if (token === this.pw.get()) { this.pw.set(''); this.use(null); } const e = new Error('連線密碼不對，請再輸入一次'); e.pw = true; throw e; }
    throw new Error(zh({ message: o && o.error }, '寫入失敗，請稍後再試'));
  }
  async gas(op, payload) {
    const pw = this.pw.get();
    if (!pw) { const e = new Error('還沒輸入連線密碼'); e.pw = true; throw e; }
    const o = await this.send(GAS, { ...payload, op, pw }).catch(() => { throw new Error('雲端沒有回應'); });
    if (o && /^密碼/.test(o.err || '')) throw new Error('待辦雲端的密碼不對');
    if (!o || !o.td) { const e = new Error('雲端程式還沒更新，更新後才能存待辦'); e.old = true; throw e; }
    if (!o.ok) throw new Error(zh({ message: o.err }, '雲端連線失敗，請稍後再試'));
    return o;
  }
  use(d) { this.data = d; ledger.use(d); this.changed(); }
  async login(pw) {
    const d = await this.fin('bootstrap', {}, pw);
    this.pw.set(pw); this.use(d);
  }
  logout() { this.pw.set(''); this.use(null); }
  load() {
    if (!this.on()) return Promise.resolve();
    if (!this.busy) this.busy = this.fin('bootstrap', {}).then((d) => this.use(d)).finally(() => { this.busy = null; });
    return this.busy;
  }
  // 本日支出、收入；沒連線或還沒讀到就是 null
  money(key = ledger.today()) { return { on: this.on(), key, ...(this.data ? ledger.dayTotal(key) : { out: null, inc: null }) }; }
  meta() { const s = (this.data && this.data.settings) || {}; return { expense: s.expense || [], income: s.income || [], payments: s.payments || [] }; }
  noted(v) { if (this.data) { (this.data.ledger = this.data.ledger || []).push(v); this.changed(); } }
  async addLedger(v) { await this.fin('saveLedger', { item: v }); this.noted(v); }
  // 隨記打的字：是記帳就回傳要存的項目，不是就 null。類別沿用舊紀錄，所以先讀到收支資料再判斷
  async toLedger(text) {
    if (/密碼|帳號|電話|手機|車牌|房號/.test(text) || /(?:^|\D)0\d{6,}/.test(text)) return null; // 號碼、密碼不能當成金額送出去
    const s = ledger.segs(text);
    if (!s) return null;
    if (this.on() && !this.data) await this.load().catch(() => {});
    return ledger.items(s);
  }
}
module.exports = { WebOS, zh };
