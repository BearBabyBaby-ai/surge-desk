// 一鍵收納：桌面項目依類型分類，同類型放同一個格子。只決定顯示在哪一格，檔案不搬、不刪。
'use strict';
const path = require('path');

const ext = (s) => s.split(' ').map((x) => '.' + x);
const CATS = [
  { key: 'folder', name: '資料夾', color: 'y' },
  { key: 'app', name: '程式與捷徑', color: 'c', ext: ext('lnk url exe msi appref-ms bat cmd') },
  { key: 'doc', name: '文件', color: 'b', ext: ext('doc docx docm dot dotx odt rtf txt md pdf ppt pptx pptm pps ppsx odp gdoc gslides epub') },
  { key: 'sheet', name: '表格', color: 'l', ext: ext('xls xlsx xlsm xlsb ods csv tsv gsheet') },
  { key: 'image', name: '圖片', color: 'g', ext: ext('jpg jpeg png gif bmp webp heic heif tif tiff svg ico avif psd ai raw cr2 nef arw dng') },
  { key: 'video', name: '影片', color: 'r', ext: ext('mp4 mkv avi mov wmv flv webm m4v mpg mpeg 3gp mts m2ts') },
  { key: 'audio', name: '音樂', color: 'p', ext: ext('mp3 m4a aac flac wav ogg opus wma mid midi amr') },
  { key: 'zip', name: '壓縮檔', color: 'o', ext: ext('zip rar 7z tar gz bz2 xz tgz iso cab') },
  { key: 'other', name: '其他', color: 'k' }
];
const MAP = new Map();
for (const c of CATS) for (const e of c.ext || []) MAP.set(e, c.key);

function categoryOf(name, isDir) {
  if (isDir) return 'folder';
  return MAP.get(path.extname(name).toLowerCase()) || 'other';
}

module.exports = { CATS, categoryOf };
