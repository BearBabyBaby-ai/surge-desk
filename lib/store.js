// 設定與小工具資料：存在程式自己的 userData/desk.json（收納格子、待辦、隨記、天氣城市、音樂資料夾、膠囊條）。
'use strict';
const fs = require('fs');
const path = require('path');

class Store {
  constructor(dir) {
    this.file = path.join(dir, 'desk.json');
    this.data = {};
    try { this.data = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch (e) { this.data = {}; }
    this.timer = null;
  }
  get(key, def) { return key in this.data ? this.data[key] : def; }
  set(key, val) { this.data[key] = val; this.save(); }
  save() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 300);
  }
  flush() {
    clearTimeout(this.timer);
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 1));
      fs.renameSync(tmp, this.file);
    } catch (e) { console.error('存檔失敗', e); }
  }
}

module.exports = Store;
