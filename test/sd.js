// 點右下角（顯示桌面）、Win+D：框框要留著、點得到；還原後要在其他視窗下面
const E=require('electron'),{app,BrowserWindow,screen}=E,path=require('path'),k=require('koffi');
const cp=require('child_process');let s1;const T=process.env.TAG,sleep=ms=>new Promise(r=>setTimeout(r,ms)),ok=(c,m,x)=>console.log((c?'PASS ':'FAIL ')+T+' '+m+(x!==undefined?' | '+JSON.stringify(x):''));
const u=k.load('user32.dll');k.struct('TP',{x:'long',y:'long'});k.struct('TR',{l:'long',t:'long',r:'long',b:'long'});
const f={wfp:u.func('intptr __stdcall WindowFromPoint(TP p)'),anc:u.func('intptr __stdcall GetAncestor(intptr h,uint f)'),top:u.func('intptr __stdcall GetTopWindow(intptr h)'),nx:u.func('intptr __stdcall GetWindow(intptr h,uint c)'),vis:u.func('bool __stdcall IsWindowVisible(intptr h)'),ico:u.func('bool __stdcall IsIconic(intptr h)'),cls:u.func('int __stdcall GetClassNameW(intptr h,_Out_ void*b,int n)'),cur:u.func('bool __stdcall SetCursorPos(int x,int y)'),me:u.func('void __stdcall mouse_event(uint f,uint x,uint y,uint d,uintptr e)'),kb:u.func('void __stdcall keybd_event(uint8 v,uint8 s,uint f,uintptr e)'),find:u.func('intptr __stdcall FindWindowW(str16 c,str16 n)'),rect:u.func('bool __stdcall GetWindowRect(intptr h,_Out_ TR*r)'),sw:u.func('bool __stdcall ShowWindow(intptr h,int c)'),sf:u.func('bool __stdcall SetForegroundWindow(intptr h)'),txt:u.func('int __stdcall GetWindowTextW(intptr h,_Out_ void*b,int n)'),pm:u.func('bool __stdcall PostMessageW(intptr h,uint m,uintptr w,intptr l)'),sp:u.func('bool __stdcall SetWindowPos(intptr h,intptr a,int x,int y,int w,int e,uint f)')};
const cn=h=>{const b=Buffer.alloc(512);return b.toString('utf16le',0,f.cls(h,b,255)*2)},hw=w=>Number(w.getNativeWindowHandle().readBigUInt64LE(0));
const ours=()=>BrowserWindow.getAllWindows().filter(w=>!w.isDestroyed()&&w.isVisible()&&/fence|capsule|side/.test(w.webContents.getURL()));
const hit=w=>{const b=w.getBounds(),p=screen.dipToScreenPoint({x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)});return f.anc(f.wfp(p),2)};
const see=()=>{const l=ours();return{all:l.length,ok:l.filter(w=>hit(w)===hw(w)).length,cover:[...new Set(l.filter(w=>hit(w)!==hw(w)).map(w=>cn(hit(w))))]}};
const z=()=>{const m=new Set(ours().map(hw)),o=[];for(let h=f.top(0),n=0;h&&n<3000;h=f.nx(h,2),n++)if(f.vis(h))o.push(m.has(h)?'我們':cn(h)+(f.ico(h)?'(縮)':''));return o.join(' > ').replace(/(我們 > )+我們/g,'我們…')};
const key=(...v)=>{for(const x of v)f.kb(x,0,0,0);for(const x of v.reverse())f.kb(x,0,2,0)};
const shot=n=>{try{require('child_process').execFileSync('pwsh',['-File','test/shot2.ps1',path.resolve('out/'+T+'-'+n+'.png')])}catch(e){console.log('截圖失敗')}};
const W=require('../lib/win32');
app.whenReady().then(async()=>{try{for(let i=0;i<60&&ours().length<9;i++)await sleep(500);
 // 測試機自己跳的對話框先移走，才量得到還原
 for(let h=f.top(0),n=0;h&&n<3000;h=f.nx(h,2),n++)if(f.vis(h)&&cn(h)==='#32770'){const t=Buffer.alloc(200);console.log('平常 沒用的對話框關掉',t.toString('utf16le',0,f.txt(h,t,90)*2));f.pm(h,0x10,0,0);await sleep(600);break}
 const np=f.find('Notepad',null),back=async()=>{f.kb(0x12,0,0,0);f.kb(0x12,0,2,0);f.sw(np,9);f.sf(np);await sleep(1200)};await back();f.sp(np,0,200,150,900,600,0x40);await sleep(800);
 const mid=()=>f.anc(f.wfp({x:650,y:450}),2),r={};f.rect(f.find('Shell_TrayWnd',null),r);ok(mid()===np,'平常：記事本壓在框框上面',cn(mid()));
 const btn=async()=>{f.cur(r.r-2,r.b-4);f.me(1,0,0,0,0);await sleep(300);f.me(2,0,0,0,0);await sleep(80);f.me(4,0,0,0,0);await sleep(1300)},wd=async()=>{key(0x5B,0x44);await sleep(1300)};
 for(const [n,go] of [['點右下角',btn],['Win+D',wd]])for(let i=1;i<=2;i++){await go();const s=see();ok(f.ico(np)&&(!W.stat||s.ok===s.all),n+' 第'+i+'次回桌面，框框都在',s);await go();ok(!f.ico(np)&&mid()===np,n+' 第'+i+'次還原，記事本回來並在框框上面',[f.ico(np),cn(mid())]);console.log('順序',z());if(f.ico(np))await back()}
 const meas=async n=>{if(W.stat)Object.assign(W.stat,{n:0,ms:0,up:0,down:0,f:0});const t0=process.cpuUsage();await sleep(4000);const c=process.cpuUsage(t0);console.log('閒置',T,n,'4 秒 CPU 毫秒',Math.round((c.user+c.system)/1000),JSON.stringify(W.stat||{}))};
 await meas('平常');await btn();await sleep(1500);await meas('回桌面');await btn();await sleep(1500);await meas('還原後');
}catch(e){console.log('FAIL',T,e.stack)}app.exit()});
