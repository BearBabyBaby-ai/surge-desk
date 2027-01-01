// 讀 MP3 的歌名、演唱、作詞（ID3v2）
'use strict';
const fs = require('fs');

function dec(buf) {
  if (!buf.length) return '';
  const enc = buf[0];
  let b = buf.subarray(1);
  let s;
  if (enc === 1 || enc === 2) {
    let le = enc === 1;
    if (b[0] === 0xff && b[1] === 0xfe) { le = true; b = b.subarray(2); } else if (b[0] === 0xfe && b[1] === 0xff) { le = false; b = b.subarray(2); }
    if (!le) { const c = Buffer.from(b); for (let i = 0; i + 1 < c.length; i += 2) { const t = c[i]; c[i] = c[i + 1]; c[i + 1] = t; } b = c; }
    s = b.toString('utf16le');
  } else if (enc === 3) s = b.toString('utf8');
  else {
    s = /[\x80-\xff]/.test(b.toString('latin1')) ? new TextDecoder('big5').decode(b) : b.toString('latin1');
  }
  return s.replace(/\u0000+$/g, '').split('\u0000')[0].trim();
}

function read(file) {
  const out = {};
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const head = Buffer.alloc(10);
    fs.readSync(fd, head, 0, 10, 0);
    if (head.toString('latin1', 0, 3) !== 'ID3') return out;
    const ver = head[3];
    const size = ((head[6] & 0x7f) << 21) | ((head[7] & 0x7f) << 14) | ((head[8] & 0x7f) << 7) | (head[9] & 0x7f);
    const buf = Buffer.alloc(Math.min(size, 512 * 1024));
    fs.readSync(fd, buf, 0, buf.length, 10);
    let p = 0;
    while (p + 10 <= buf.length) {
      const id = buf.toString('latin1', p, p + 4);
      if (!/^[A-Z0-9]{4}$/.test(id)) break;
      const fs4 = ver === 4
        ? ((buf[p + 4] & 0x7f) << 21) | ((buf[p + 5] & 0x7f) << 14) | ((buf[p + 6] & 0x7f) << 7) | (buf[p + 7] & 0x7f)
        : buf.readUInt32BE(p + 4);
      const body = buf.subarray(p + 10, p + 10 + fs4);
      if (id === 'TIT2') out.title = dec(body);
      else if (id === 'TPE1') out.artist = dec(body);
      else if (id === 'TEXT') out.lyricist = dec(body);
      p += 10 + fs4;
    }
  } catch (e) {} finally { if (fd !== undefined) try { fs.closeSync(fd); } catch (e) {} }
  return out;
}

module.exports = { read };
