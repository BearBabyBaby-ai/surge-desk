'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const ALLOW = /^(fence|file|collect|store|todo|lunar|weather|capsule|panel|popup|search|clip|music|player|update|settings|cal|tools|web|note|quote):/;
contextBridge.exposeInMainWorld('sd', {
  invoke: (ch, ...a) => (ALLOW.test(ch) ? ipcRenderer.invoke(ch, ...a) : Promise.reject(new Error('不允許'))),
  send: (ch, d) => { if (ALLOW.test(ch)) ipcRenderer.send(ch, d); },
  on: (ch, fn) => { if (ALLOW.test(ch)) ipcRenderer.on(ch, (e, d) => fn(d)); },
  query: (k) => new URLSearchParams(location.search).get(k)
});
