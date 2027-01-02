// 真的用滑鼠拖：快捷列拖曳、記住位置、不重疊、按鈕能點；收檔停止
const {app,BrowserWindow,Menu,screen,dialog}=require('electron'),fs=require('fs'),path=require('path'),cp=require('child_process'),crypto=require('crypto');
const {overlap}=require('../lib/layout'),OUT=process.env.OUT;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const ok=(c,m,x)=>console.log((c?'PASS ':'FAIL ')+m+' t='+((Date.now()-T0)/1000|0)+(x!==undefined?' | '+JSON.stringify(x):''));
const until=async(f,ms=15000)=>{const t=Date.now();while(Date.now()-t<ms){try{if(await f())return Date.now()-t||1}catch(e){}await sleep(30)}return 0};
const T0=Date.now();let raw=[],under='';let tray;const B=Menu.buildFromTemplate.bind(Menu);Menu.buildFromTemplate=t=>{if(t.some(i=>i.label==='結束'))tray=t;return B(t)};dialog.showMessageBox=async()=>({response:0});
const file=w=>path.basename(new URL(w.webContents.getURL()||'x:/none').pathname),wins=f=>BrowserWindow.getAllWindows().filter(w=>!w.isDestroyed()&&file(w)===f);
const cap=()=>wins('capsule.html')[0].getBounds();
const ps=(f,...a)=>new Promise(r=>cp.execFile('pwsh',['-ExecutionPolicy','Bypass','-File',path.join(__dirname,f),...a],()=>r()));
function no(m){const a=[...wins('fence.html'),...wins('capsule.html'),...wins('side.html')].map(w=>w.getBounds()),k=screen.getPrimaryDisplay().workArea,h=[];a.forEach((x,i)=>a.slice(i+1).forEach(y=>{if(overlap(x,y))h.push([x,y])}));const out=a.filter(b=>b.x<k.x-1||b.y<k.y-1||b.x+b.width>k.x+k.width+1||b.y+b.height>k.y+k.height+1);ok(!h.length&&!out.length,m+'：不重疊且在螢幕內',{n:a.length,h,out})}
app.whenReady().then(async()=>{try{
 const k=require('koffi'),u=k.load('user32.dll'),SC=u.func('bool __stdcall SetCursorPos(int x,int y)'),ME=u.func('void __stdcall mouse_event(uint f,uint x,uint y,uint d,uintptr e)');
 const to=(x,y)=>{const p=screen.dipToScreenPoint({x:Math.round(x),y:Math.round(y)});SC(p.x,p.y);ME(1,0,0,0,0)};
 const drag=async(x,y,X,Y)=>{const p=screen.dipToScreenPoint({x:Math.round(x),y:Math.round(y)}),q=screen.dipToScreenPoint({x:Math.round(X),y:Math.round(Y)});raw=[];await new Promise(r=>cp.execFile('node',[path.join(__dirname,'mouse.js'),p.x,p.y,q.x,q.y],(e,o,er)=>{if(er)console.log(er);under=(o||'').trim();r()}));await sleep(1200)};
 await until(()=>wins('fence.html').length>=9,25000);await sleep(4000);await ps('shot.ps1',OUT+'\\d0.png');
 const W=screen.getPrimaryDisplay().workArea;
 if(process.env.MODE==='again'){const want=JSON.parse(fs.readFileSync(OUT+'\\cap.json'));const c=cap();ok(Math.abs(c.x-want.x)<=2&&Math.abs(c.y-want.y)<=2,'重開後快捷列還在原處',[want,c]);no('重開後');await ps('shot.ps1',OUT+'\\drag.png');
  // 收檔停止
  const desk=app.getPath('desktop'),big=desk+'\\大檔.bin',dst=path.join(app.getPath('home'),'桌面散檔');const fd=fs.openSync(big,'w'),buf=crypto.randomBytes(64<<20);for(let i=0;i<10;i++)fs.writeSync(fd,buf);fs.closeSync(fd);
  const before=fs.readdirSync(desk).sort().join('|');
  tray.find(i=>i.label==='收進桌面散檔').click();
  const js=(w,s)=>w.webContents.executeJavaScript(s);let w;
  ok(await until(async()=>{for(const x of wins('fence.html'))if(await js(x,"!!document.getElementById('collect')&&document.getElementById('collect').textContent==='停止'")){w=x;return true}}),'收檔時按鈕變成停止');
  ok(tray.some(i=>i.label==='停止收進桌面散檔'),'系統匣也能停止');
  const part=()=>fs.readdirSync(dst).filter(f=>f.startsWith('.surge-'));ok(await until(()=>part().some(f=>fs.statSync(path.join(dst,f)).size>5e7),40000),'大檔案複製到一半');
  await js(w,"document.getElementById('collect').click()");const t=await until(async()=>(await js(w,"document.getElementById('p2').textContent")).startsWith('已停止'));ok(t&&t<1500,'按停止馬上停 ms',t);
  ok(await until(async()=>await js(w,"document.getElementById('collect').textContent")==='收進散檔',3000),'按鈕變回收進散檔',await js(w,"document.getElementById('p2').textContent"));
  await sleep(500);ok(!part().length&&!fs.existsSync(path.join(dst,'大檔.bin')),'沒留下半個檔案');ok(fs.readdirSync(desk).sort().join('|')===before,'桌面原檔都在');
  fs.rmSync(big);await js(w,"document.getElementById('collect').click()");ok(await until(async()=>(await js(w,"document.getElementById('p2').textContent")).startsWith('完成'),120000),'停止後再按能收完',await js(w,"document.getElementById('p1').textContent+document.getElementById('p2').textContent"));no('收檔後');
  // 收檔途中直接結束
  const f2=fs.openSync(big,'w');for(let i=0;i<10;i++)fs.writeSync(f2,buf);fs.closeSync(f2);await sleep(500);tray.find(i=>i.label==='收進桌面散檔').click();await until(()=>part().length,20000);console.log('開始結束',(Date.now()-T0)/1000|0);app.on('quit',()=>{console.log(part().length?'FAIL 結束後留下半個檔案':'PASS 收檔途中結束也清乾淨')});return app.quit();
 }
 const cw=wins('capsule.html')[0],sb=cw.setBounds.bind(cw);cw.setBounds=b=>{raw.push([b.x,b.y]);sb(b)};await cw.webContents.executeJavaScript("window.downs=0;addEventListener('pointerdown',()=>downs++,true)");
 const c0=cap();no('開始');
 to(c0.x+c0.width/2-60,c0.y+30);await sleep(200);const chip=await wins('capsule.html')[0].webContents.executeJavaScript("(()=>{const r=document.querySelector('#cap img').getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]})()");
 to(c0.x+chip[0],c0.y+chip[1]);await sleep(200);ME(2,0,0,0,0);await sleep(60);ME(4,0,0,0,0);ok(await until(()=>wins('panel.html').some(w=>w.isVisible()),6000),'點功能列圖示叫出小工具');const c1=cap();ok(c1.x===c0.x&&c1.y===c0.y,'點按鈕不會移動');for(const w of wins('panel.html'))w.hide();await sleep(400);
 const spots=[['左下',W.x+10,W.y+W.height-80],['中間',W.x+W.width*0.15,W.y+W.height*0.45],['小工具上',W.x+W.width-c0.width-20,W.y+W.height*0.5],['左上角',W.x+2,W.y+2]];
 for(const[n,x,y]of spots){const c=cap();await drag(c.x+(n==='左上角'?c.width/2:28),c.y+32,x+(n==='左上角'?c.width/2:28),y+32);const d=cap(),last=raw.filter(r=>Math.hypot(r[0]-x,r[1]-y)<=4).length;ok(last,'拖到'+n+'會跟著滑鼠走',{from:[c.x,c.y],want:[Math.round(x),Math.round(y)],got:[d.x,d.y],n:raw.length,under,downs:await cw.webContents.executeJavaScript('downs')});no('拖到'+n)}
 ok(!wins('panel.html').some(w=>w.isVisible()),'拖按鈕不會誤開面板');
 {const c=cap();await drag(c.x+28,c.y+32,W.x+W.width*0.1+28,W.y+W.height-110+32);no('再拖到下方')}
 // 框框四邊四角拉寬高：先往內 40，再往外拉回，對邊不能動
 {const big=wins('fence.html').sort((a,b)=>{const q=w=>{const r=w.getBounds();return Math.min(r.width/220,r.height/160)};return q(b)-q(a)})[0];let b=big.getBounds();const ids=JSON.parse(JSON.stringify(wins('fence.html').map(w=>[w.id,new URL(w.webContents.getURL()).searchParams.get('id')])));
  if(b.width<320||b.height<260){for(const w of wins('fence.html'))if(w!==big)await w.webContents.executeJavaScript(`sd.invoke('fence:min','${ids.find(i=>i[0]===w.id)[1]}',true)`);await sleep(1500);b=big.getBounds();const o=[...wins('fence.html').filter(w=>w!==big),...wins('capsule.html'),...wins('side.html')].map(w=>w.getBounds()),L=require('../lib/layout'),t=L.nearestFree({x:b.x,y:b.y,width:266,height:206},o,W)||L.nearestFree({x:b.x,y:b.y,width:224,height:206},o,W);console.log('空位',JSON.stringify(t));if(t){await drag(b.x+50,b.y+28,t.x+50,t.y+28);b=big.getBounds();await drag(b.x+b.width-4,b.y+b.height-4,t.x+t.width-4,t.y+t.height-4);b=big.getBounds()}no('挪出空間後')}
  if(b.height<200)console.log('畫面太小，沒有空位可試',JSON.stringify([b,W]));const D=40;
  for(const d of['e','w','s','n','se','nw','ne','sw'])for(const io of[-1,1]){b=big.getBounds();const W1=/[we]/.test(d),H1=/[ns]/.test(d),kx=d.includes('w')?-1:d.includes('e')?1:0,ky=d.includes('n')?-1:d.includes('s')?1:0;
   if(io<0&&((W1&&b.width<220+D)||(H1&&b.height<160+D))){console.log('太小略過',d,JSON.stringify(b));break}
   const x=kx<0?b.x+4:kx>0?b.x+b.width-4:b.x+b.width/2,y=ky<0?b.y+4:ky>0?b.y+b.height-4:b.y+b.height/2;await drag(x,y,x+kx*D*io,y+ky*D*io);const n=big.getBounds(),near=(p,q)=>Math.abs(p-q)<=3;
   ok(near(n.width,b.width+(W1?D*io:0))&&near(n.height,b.height+(H1?D*io:0))&&near(kx<0?n.x+n.width:n.x,kx<0?b.x+b.width:b.x)&&near(ky<0?n.y+n.height:n.y,ky<0?b.y+b.height:b.y),'拉'+d+(io<0?'變小':'變大')+'，對邊不動',[b,n,under])}
  // 一直往左、往右拉：碰到別的框框或螢幕邊就停
  for(const d of['w','e','s']){b=big.getBounds();const x=d==='w'?b.x+4:d==='e'?b.x+b.width-4:b.x+b.width/2,y=d==='s'?b.y+b.height-4:b.y+b.height/2;await drag(x,y,d==='w'?W.x+2:d==='e'?W.x+W.width-3:x,d==='s'?W.y+W.height-3:y);no('拉到底'+d)}
  b=big.getBounds();const mid=[b.x+b.width/2,b.y+b.height/2];SC(0,0);await drag(b.x+b.width-4,mid[1],b.x+b.width-4,mid[1]);to(mid[0],mid[1]);await sleep(400);const n=big.getBounds();ok(n.width===b.width&&n.height===b.height,'點一下邊不會黏住滑鼠',[b,n]);}
 const f=wins('fence.html')[0],fb=f.getBounds(),c=cap();let fm=0;const fs0=f.setBounds.bind(f);f.setBounds=b=>{fm++;fs0(b)};await drag(fb.x+50,fb.y+28,c.x+50,Math.max(W.y+28,c.y-20));ok(fm,'格子真的有被拖動',under);ok(!overlap(f.getBounds(),cap()),'格子拖到快捷列上會讓開',[f.getBounds(),cap()]);no('格子拖過之後');
 fs.writeFileSync(OUT+'\\cap.json',JSON.stringify(cap()));
 }catch(e){console.log('FAIL 例外',e.stack)}
 app.quit();
});
