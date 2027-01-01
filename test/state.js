// node state.js [hidden|shown] [toggle]
const S=require('../lib/shellview');
if(process.argv[3]==='toggle'){const k=require('koffi'),u=k.load('user32.dll');const F=u.func('intptr __stdcall FindWindowExW(intptr a,intptr b,str16 c,str16 d)'),M=u.func('intptr __stdcall SendMessageW(intptr h,uint m,uintptr w,intptr l)'),W=u.func('intptr __stdcall FindWindowW(str16 a,str16 b)');
 let d=F(W('Progman',null),0,'SHELLDLL_DefView',null),w=0;while(!d&&(w=F(0,w,'WorkerW',null)))d=F(w,0,'SHELLDLL_DefView',null);M(d,0x111,0x7402,0);}
S.state();setTimeout(()=>{const s=S.state(),n=S.items().length,want=process.argv[2];console.log((want?(s.hidden===(want==='hidden')?'PASS ':'FAIL '):'')+(process.argv[4]||'桌面圖示狀態'),JSON.stringify({...s,items:n}));if(want&&s.hidden!==(want==='hidden'))process.exitCode=1},1500);
