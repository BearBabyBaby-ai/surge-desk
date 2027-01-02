// 點右下角（顯示桌面）、Win+D：框框要留著、點得到；還原後要在其他視窗下面
const E=require('electron'),{app,BrowserWindow,screen}=E,path=require('path'),k=require('koffi');
const cp=require('child_process');let s1;const T=process.env.TAG,sleep=ms=>new Promise(r=>setTimeout(r,ms)),ok=(c,m,x)=>console.log((c?'PASS ':'FAIL ')+T+' '+m+(x!==undefined?' | '+JSON.stringify(x):''));
const u=k.load('user32.dll');k.struct('TP',{x:'long',y:'long'});k.struct('TR',{l:'long',t:'long',r:'long',b:'long'});
const f={wfp:u.func('intptr __stdcall WindowFromPoint(TP p)'),anc:u.func('intptr __stdcall GetAncestor(intptr h,uint f)'),top:u.func('intptr __stdcall GetTopWindow(intptr h)'),nx:u.func('intptr __stdcall GetWindow(intptr h,uint c)'),vis:u.func('bool __stdcall IsWindowVisible(intptr h)'),ico:u.func('bool __stdcall IsIconic(intptr h)'),cls:u.func('int __stdcall GetClassNameW(intptr h,_Out_ void*b,int n)'),cur:u.func('bool __stdcall SetCursorPos(int x,int y)'),me:u.func('void __stdcall mouse_event(uint f,uint x,uint y,uint d,uintptr e)'),kb:u.func('void __stdcall keybd_event(uint8 v,uint8 s,uint f,uintptr e)'),find:u.func('intptr __stdcall FindWindowW(str16 c,str16 n)'),rect:u.func('bool __stdcall GetWindowRect(intptr h,_Out_ TR*r)'),sw:u.func('bool __stdcall ShowWindow(intptr h,int c)'),sf:u.func('bool __stdcall SetForegroundWindow(intptr h)'),sp:u.func('bool __stdcall SetWindowPos(intptr h,intptr a,int x,int y,int w,int e,uint f)')};
const cn=h=>{const b=Buffer.alloc(512);return b.toString('utf16le',0,f.cls(h,b,255)*2)},hw=w=>Number(w.getNativeWindowHandle().readBigUInt64LE(0));
const ours=()=>BrowserWindow.getAllWindows().filter(w=>!w.isDestroyed()&&w.isVisible()&&/fence|capsule|side/.test(w.webContents.getURL()));
const hit=w=>{const b=w.getBounds(),p=screen.dipToScreenPoint({x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)});return f.anc(f.wfp(p),2)};
const see=()=>{const l=ours();return{all:l.length,ok:l.filter(w=>hit(w)===hw(w)).length,cover:[...new Set(l.filter(w=>hit(w)!==hw(w)).map(w=>cn(hit(w))))]}};
const z=()=>{const m=new Set(ours().map(hw)),o=[];for(let h=f.top(0),n=0;h&&n<3000;h=f.nx(h,2),n++)if(f.vis(h))o.push(m.has(h)?'我們':cn(h)+(f.ico(h)?'(縮)':''));return o.join(' > ').replace(/(我們 > )+我們/g,'我們…')};
const key=(...v)=>{for(const x of v)f.kb(x,0,0,0);for(const x of v.reverse())f.kb(x,0,2,0)};
const shot=n=>{try{require('child_process').execFileSync('pwsh',['-File','test/shot2.ps1',path.resolve('out/'+T+'-'+n+'.png')])}catch(e){console.log('截圖失敗')}};
app.whenReady().then(async()=>{try{for(let i=0;i<60&&ours().length<9;i++)await sleep(500);await sleep(6000);
 const np=f.find('Notepad',null);const back=async()=>{f.kb(0x12,0,0,0);f.kb(0x12,0,2,0);f.sw(np,9);f.sf(np);await sleep(1500)};await back();f.sp(np,0,200,150,900,600,0x40);await sleep(1500);console.log('平常',T,JSON.stringify(see()),z());
 const mid=()=>f.anc(f.wfp({x:650,y:450}),2);ok(np&&mid()===np,'平常：記事本壓在框框上面',cn(mid()));
 const r={};f.rect(f.find('Shell_TrayWnd',null),r);console.log('工作列',JSON.stringify(r));
 const btn=async()=>{f.cur(r.r-2,r.b-4);f.me(1,0,0,0,0);await sleep(400);f.me(2,0,0,0,0);await sleep(80);f.me(4,0,0,0,0);await sleep(1800)};
 for(const [n,go] of [['點右下角',btn],['Win+D',async()=>{key(0x5B,0x44);await sleep(1800)}]]){
  await go();let s=see();console.log(n,T,'記事本縮小',f.ico(np),JSON.stringify(s),z());shot(n==='Win+D'?'wind':'corner');ok(s.ok===s.all&&s.all>=9,n+'後框框都看得到',s);
  const w=ours().find(x=>/fence/.test(x.webContents.getURL())),t=await w.webContents.executeJavaScript("(()=>{tiles().forEach(t=>t.classList.remove('sel'));const r=tiles()[0].getBoundingClientRect();return[r.x+r.width/2,r.y+24]})()"),b=w.getBounds(),p=screen.dipToScreenPoint({x:Math.round(b.x+t[0]),y:Math.round(b.y+t[1])});f.cur(p.x,p.y);await sleep(300);f.me(2,0,0,0,0);f.me(4,0,0,0,0);await sleep(1200);ok(await w.webContents.executeJavaScript("tiles()[0].classList.contains('sel')"),n+'後圖示點得到');s=see();ok(s.ok===s.all,n+'後點了圖示，其他框框還在',s);console.log('點後',T,'記事本縮小',f.ico(np),z());
  await back();ok(mid()===np,n+'：點過圖示後叫回記事本，在框框上面',cn(mid()));}
 for(const [n,go] of [['點右下角',btn],['Win+D',async()=>{key(0x5B,0x44);await sleep(1800)}]])for(let i=1;i<=3;i++){await go();s1=see();ok(s1.ok===s1.all&&f.ico(np),n+' 第'+i+'次回桌面，框框都在',s1);await go();console.log(z());ok(!f.ico(np)&&mid()===np,n+' 第'+i+'次還原，記事本回來並在框框上面',cn(mid()));if(f.ico(np))await back()}
 {await btn();cp.exec('mspaint.exe');await sleep(5000);const m=f.find('MSPaintApp',null);if(m){f.sp(m,0,200,150,900,600,0x40);await sleep(1200);ok(mid()===m,'回桌面後開新程式，新視窗在框框上面',cn(mid()));cp.exec('taskkill /f /im mspaint.exe')}else console.log('平常 沒有小畫家，略過')}
 {}
 const t0=process.cpuUsage();await sleep(5000);const c=process.cpuUsage(t0);console.log('閒置 5 秒用 CPU 毫秒',T,Math.round((c.user+c.system)/1000));
}catch(e){console.log('FAIL',T,e.stack)}app.exit()});
