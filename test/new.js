// 1.0.4 新功能：月曆連雲端、音樂、設置、框框縮小放大、常用功能
const E=require('electron'),{app,BrowserWindow,screen,dialog,powerMonitor,ipcMain}=E,fs=require('fs'),path=require('path'),cp=require('child_process');
const {overlap}=require('../lib/layout'),OUT=process.env.OUT,MODE=process.env.MODE,T0=Date.now();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const ok=(c,m,x)=>console.log((c?'PASS ':'FAIL ')+m+(x!==undefined?' | '+JSON.stringify(x):''));
const until=async(f,ms=15000)=>{const t=Date.now();while(Date.now()-t<ms){try{if(await f())return Date.now()-t||1}catch(e){}await sleep(60)}return 0};
const wins=f=>BrowserWindow.getAllWindows().filter(w=>!w.isDestroyed()&&path.basename(new URL(w.webContents.getURL()||'x:/none').pathname)===f);
const js=(w,s)=>w.webContents.executeJavaScript(s,true),vis=f=>wins(f).some(w=>w.isVisible());
const ps=(f,...a)=>new Promise(r=>cp.execFile('pwsh',['-ExecutionPolicy','Bypass','-File',path.join(__dirname,f),...a],()=>r()));
const sh=c=>new Promise(r=>cp.exec(c,(e,o)=>r(o||'')));
const cfg=()=>JSON.parse(fs.readFileSync(path.join(app.getPath('userData'),'desk.json'),'utf8'));
// 假的雲端資料
const now=new Date(),y=now.getFullYear(),p2=n=>String(n).padStart(2,'0'),mm=p2(now.getMonth()+1);
let bdays=[['甲生日',`1990/${mm}/11`],['乙生日',`1985/${mm}/12`]],fail=false,bad=false;
E.net.fetch=async u=>{if(fail)throw new Error('net');const t=bad?'<html>':u.includes('gid=5')?'類別,名稱,日期,時間,適用範圍\r\n特殊,"'+bdays[0][0]+'",'+bdays[0][1]+`\r\n節日,廟會節,${y}/${mm}/20\r\n機票搶票,元旦-搶票日,${y}/${mm}/21\r\n特殊,載人上課,${y}/${mm}/22\r\n`:'ID,建立時間,類別,標題,內容,提醒日期,提前提醒天數,重複,狀態\r\n'+bdays.slice(1).map(b=>`x,,生日紀念,${b[0]},"第一行\n第二行",${b[1]},1,每年,進行中`).join('\r\n')+`\r\nz,,一般,買東西,,${y}/${mm}/23,1,不重複,進行中`;return new Response(t,{status:200})};
const LINK='https://docs.google.com/spreadsheets/d/AAAAAAAAAAAAAAAAAAAAAAAAA/edit?gid=5#gid=5 https://docs.google.com/spreadsheets/d/BBBBBBBBBBBBBBBBBBBBBBBBB/edit#gid=0';
let pick=[];dialog.showOpenDialog=async()=>({canceled:!pick.length,filePaths:pick});let asked=[];dialog.showMessageBox=async o=>{asked.push(o.message);return{response:1}};
function no(m){const a=[...wins('fence.html'),...wins('capsule.html'),...wins('side.html')].map(w=>w.getBounds()),k=screen.getPrimaryDisplay().workArea,h=[];a.forEach((x,i)=>a.slice(i+1).forEach(z=>{if(overlap(x,z))h.push([x,z])}));const out=a.filter(b=>b.x<k.x-1||b.y<k.y-1||b.x+b.width>k.x+k.width+1||b.y+b.height>k.y+k.height+1);ok(!h.length&&!out.length,m+'：不重疊且在螢幕內',{n:a.length,h,out})}
const same=(a,b)=>['x','y','width','height'].every(k=>Math.abs(a[k]-b[k])<=2);
app.whenReady().then(async()=>{try{
 await until(()=>wins('fence.html').length>=8,25000);await sleep(4000);
 const drag=async(x,Y,X2,Y2)=>{const p=screen.dipToScreenPoint({x:Math.round(x),y:Math.round(Y)}),q=screen.dipToScreenPoint({x:Math.round(X2),y:Math.round(Y2)});await new Promise(r=>cp.execFile('node',[path.join(__dirname,'mouse.js'),p.x,p.y,q.x,q.y],(e,o,er)=>{console.log('滑鼠',(o||'').trim(),er||'');r()}));await sleep(1000)};
 const side=()=>wins('side.html')[0],cap=()=>wins('capsule.html')[0];
 const cell=d=>js(side(),`[...document.querySelectorAll('.lcell')][${d-1}].innerText.replace(/\\s+/g,' ')`);
 if(MODE==='again'){ok(await until(async()=>(await cell(12)).includes('乙生日')),'重開後自動連雲端',await cell(12));const mi=cfg().fences.filter(f=>f.min).length;ok(mi>0&&wins('fence.html').filter(w=>w.getBounds().height<70).length===mi,'重開後縮小的還是縮小',mi);no('重開後');
  const mw1=wins('fence.html').find(w=>w.getBounds().height<70);await js(mw1,"document.getElementById('mm').click()");await sleep(600);ok(mw1.getBounds().height>=70,'重開後能放大');no('重開後放大');
  const s=await js(side(),"sd.invoke('settings:do','unlink')");await sleep(500);ok(!(await cell(12)).includes('生日')&&!cfg().calLink,'取消連結後生日消失');return app.quit()}
 if(MODE==='files'){
  const d=app.getPath('desktop'),nf=path.join(app.getPath('home'),'我的資料');fs.mkdirSync(nf,{recursive:true});fs.writeFileSync(path.join(nf,'裡面.txt'),'1');fs.writeFileSync(path.join(nf,'報告 2.pdf'),'原本的');pick=[nf];await js(cap(),"sd.invoke('settings:do','addFence')");
  const fw=async n=>{for(const w of wins('fence.html'))if(await js(w,"document.getElementById('name').textContent")===n)return w};const ls=async n=>{const w=await fw(n);return w?js(w,"[...document.querySelectorAll('.fn')].map(x=>x.textContent)"):[]};
  ok(await until(async()=>(await ls('我的資料')).length===2,8000),'資料夾框框開好');
  const doc=await fw('桌面・文件'),img=await fw('桌面・圖片'),P=n=>path.join(d,n);
  // 真的用滑鼠拖
  await sh('taskkill /f /im notepad.exe /im notepad++.exe /im taskmgr.exe');await js(doc,"document.getElementById('name').textContent");for(const [w,r] of [[doc,1],[img,1]])if(w.getBounds().height<70){await js(w,"document.getElementById('mm').click()");await sleep(500)}
  const at=async(w,n)=>{const r=await js(w,`(()=>{const t=[...document.querySelectorAll('.tile')].find(x=>x.innerText.trim().startsWith(${JSON.stringify(n.replace(/\.\w+$/,''))}));t.scrollIntoView({block:'nearest'});const r=t.getBoundingClientRect();return[r.x+r.width/2,r.y+(innerHeight<130?6:24)]})()`),b=w.getBounds();return[b.x+r[0],b.y+r[1]]};
  for(const w of [doc,img])await js(w,"window.__ev=[];for(const k of ['pointerdown','pointercancel','pointerup','dragstart','dragenter','dragover','dragleave','drop','dragend'])addEventListener(k,e=>{const l=__ev[__ev.length-1];if(l&&l[0]===k)l[3]=(l[3]||1)+1;else __ev.push([k,Math.round(e.clientX)+','+Math.round(e.clientY),Date.now()%100000])},true);0");
  const ev=async t=>console.log(t,JSON.stringify({doc:await js(doc,'__ev.splice(0)'),img:await js(img,'__ev.splice(0)'),bounds:[doc.getBounds(),img.getBounds()]}));
  const a=await at(doc,'報告 1.pdf'),b=await at(img,'照片 2.png');await drag(a[0],a[1],b[0]-20,b[1]);await ev('拖曳紀錄一');ok(await until(async()=>(await ls('桌面・圖片')).some(x=>x.startsWith('報告 1')),6000),'滑鼠拖到別的分類框框',await ls('桌面・圖片'));ok(!(await ls('桌面・文件')).some(x=>x.startsWith('報告 1'))&&fs.existsSync(P('報告 1.pdf')),'原本那格沒了、檔案還在桌面');
  const nm=(await ls('桌面・圖片')).find(x=>x.startsWith('報告 1'));ok((await ls('桌面・圖片'))[1]===nm,'放在指定的位置');
  const im=await ls('桌面・圖片');await at(img,im[0]);const c1=await at(img,im[1]),c2=await js(img,"(()=>{const r=tiles()[0].getBoundingClientRect(),h=document.getElementById('body').getBoundingClientRect();return[r.x+r.width/2,Math.max(r.y-4,h.top+2)]})()"),gb2=img.getBounds();await drag(c1[0],c1[1],gb2.x+c2[0]-22,gb2.y+c2[1]);await ev('拖曳紀錄二');ok(await until(async()=>(await ls('桌面・圖片'))[0]===im[1],5000),'同一格拖曳換順序',await ls('桌面・圖片'));
  let good=0;for(let n=0;n<6;n++){const A=n%2?img:doc,B=n%2?doc:img,nA=n%2?'桌面・圖片':'桌面・文件',nB=n%2?'桌面・文件':'桌面・圖片',it=(await ls(nA))[1],to=(await ls(nB))[0];const q=await at(A,it),z=await at(B,to);await drag(q[0],q[1],z[0]-20,z[1]);const g=await until(async()=>(await ls(nB)).includes(it),4000);if(g)good++;else await ev('第'+(n+1)+'次沒成功 '+it)}ok(good===6,'連續來回拖 6 次都成功',good);
  fs.writeFileSync(P('新照片.png'),'x');ok(await until(async()=>(await ls('桌面・圖片')).some(x=>x.startsWith('新照片'))),'換過順序後新檔案照樣出現');
  const idOf=w=>js(w,'id');const mine=await fw('我的資料'),mid=await idOf(mine),did=await idOf(doc);
  await js(doc,`sd.invoke('file:move',${JSON.stringify([P('報告 2.pdf'),P('報告 3.pdf')])},'${mid}',null)`);ok(await until(async()=>(await ls('我的資料')).length===4,6000)&&!fs.existsSync(P('報告 2.pdf'))&&fs.readFileSync(path.join(nf,'報告 2.pdf'),'utf8')==='原本的'&&fs.existsSync(path.join(nf,'報告 2 (2).pdf')),'移進資料夾框框，同名不覆蓋',fs.readdirSync(nf));
  await js(mine,`sd.invoke('file:move',${JSON.stringify([path.join(nf,'裡面.txt')])},'${did}',null)`);ok(await until(async()=>(await ls('桌面・文件')).some(x=>x.startsWith('裡面')),6000)&&fs.existsSync(P('裡面.txt')),'從資料夾框框移回桌面');
  // 選取與刪除
  await js(doc,"(()=>{const t=[...document.querySelectorAll('.tile')].filter(x=>/報告 [45]/.test(x.innerText));t[0].click();t[1].dispatchEvent(new MouseEvent('click',{bubbles:true,ctrlKey:true}))})()");ok((await js(doc,"picked().length"))===2,'Ctrl 多選');
  doc.focus();await sleep(300);doc.webContents.sendInputEvent({type:'keyDown',keyCode:'Delete'});doc.webContents.sendInputEvent({type:'keyUp',keyCode:'Delete'});ok(await until(async()=>!(await ls('桌面・文件')).some(x=>/報告 [45]/.test(x)),8000)&&!fs.existsSync(P('報告 4.pdf')),'按 Delete 刪除兩個');
  const bin=await sh('powershell -NoProfile -Command "[Console]::OutputEncoding=[Text.Encoding]::UTF8;(New-Object -ComObject Shell.Application).Namespace(10).Items()|%{$_.Name}"');ok(/報告 4/.test(bin)&&/報告 5/.test(bin),'在資源回收筒裡救得回來',bin.trim().split(/\r?\n/));
  const ap=await fw('桌面・程式與捷徑'),sys=await js(ap,"(tiles().find(t=>t.dataset.p.startsWith('::'))||{dataset:{}}).dataset.p");await js(ap,`sd.invoke('file:delete',[${JSON.stringify(sys)}])`);ok(sys&&asked.pop()==='有項目沒有刪除','系統圖示不能刪');
  await js(ap,`sd.invoke('file:move',[${JSON.stringify(sys)}],'${did}',null)`);ok(await until(async()=>js(doc,"tiles().some(t=>t.dataset.p.startsWith('::'))"),6000),'系統圖示能移到別格');
  const lk=await js(ap,"(()=>{const t=tiles().find(t=>/\\.lnk$/i.test(t.dataset.p));return[t.dataset.p,t.dataset.n]})()");await js(ap,`sd.invoke('file:rename',${JSON.stringify(lk[0])},'改好名字',${JSON.stringify(lk[1])})`);ok(await until(async()=>(await ls('桌面・程式與捷徑')).includes('改好名字'),6000)&&fs.existsSync(P('改好名字.lnk')),'重新命名捷徑，副檔名保留');
  await js(ap,`sd.invoke('file:rename',${JSON.stringify(P('改好名字.lnk'))},'a/b','改好名字')`);ok(asked.pop()==='沒有重新命名','不合法的名稱有說明');
  require('../lib/fileops').toClipboard([P('照片 1.png'),P('照片 3.png')],true).then(r=>global.cb=r);await until(()=>global.cb!==undefined,15000);const q=await sh('powershell -NoProfile -STA -Command "[Console]::OutputEncoding=[Text.Encoding]::UTF8;Add-Type -AssemblyName System.Windows.Forms;$d=[Windows.Forms.Clipboard]::GetDataObject();$d.GetFileDropList();$d.GetData(\'Preferred DropEffect\').ReadByte()"');ok(/照片 1/.test(q)&&/照片 3/.test(q)&&/\n2/.test(q),'剪下放進剪貼簿',q.trim());
  const w0=img,r0=await js(w0,"(()=>{const r=body.getBoundingClientRect();return[r.left,r.top,r.right,r.bottom]})()");await js(w0,`(()=>{body.setPointerCapture=()=>{};const E=(t,x,y)=>body.dispatchEvent(Object.assign(new PointerEvent(t,{bubbles:true,clientX:x,clientY:y,button:0,pointerId:1})));E('pointerdown',${r0[0]+1},${r0[1]+2});E('pointermove',${r0[2]-14},${r0[3]-2});E('pointerup',${r0[2]-14},${r0[3]-2})})()`);ok((await js(w0,'picked().length'))>0,'框選',await js(w0,'picked().length'));
  ok((await require('../lib/desktop').state()).hidden===true,'全程桌面圖示維持收好');no('檔案操作後');await ps('shot.ps1',OUT+'\\files.png');const o=cfg();fs.writeFileSync(OUT+'\\o.json',JSON.stringify([await ls('桌面・圖片'),await ls('桌面・文件')]));return app.quit()}
 if(MODE==='files2'){const ls=async n=>{for(const w of wins('fence.html'))if(await js(w,"document.getElementById('name').textContent")===n)return js(w,"[...document.querySelectorAll('.fn')].map(x=>x.textContent)")};const o=JSON.parse(fs.readFileSync(OUT+'\\o.json','utf8')),n=[await ls('桌面・圖片'),await ls('桌面・文件')];ok(JSON.stringify(n)===JSON.stringify(o),'重開後移動和順序都還在',n);return app.quit()}
 // 功能列與右側
 ok((await js(cap(),"[...document.querySelectorAll('.chip')].map(x=>x.textContent).join()"))==='音樂,設置','功能列只有音樂和設置');
 ok((await js(side(),"[...document.querySelectorAll('.card')].map(x=>x.className.match(/w-(\\w+)/)[1]).join()"))==='lunar,weather,todo,memo','右側順序：月曆、天氣、待辦、隨記');
 no('開始');
 // 1.0.5：上緣對齊、天氣照熊寶WebOS、點日期換天氣
 ok(Math.abs(side().getBounds().y-cap().getBounds().y)<=1||require('electron').screen.getPrimaryDisplay().workArea.width<800,'月曆上緣跟功能列對齊',[side().getBounds(),cap().getBounds()]);
 const wt=()=>js(side(),"document.querySelector('.w-weather').innerText.replace(/\\s+/g,' ')"),WX=await js(side(),"sd.invoke('weather:get')");ok(WX.src==='中央氣象署'&&WX.days.length>=6,'天氣來自熊寶WebOS 那份',[WX.src,WX.temp,WX.days.length]);
 const wx0=await wt(),h0w=await js(side(),"document.querySelector('.w-weather').offsetHeight");ok(wx0.includes(WX.temp+'°')&&!/\d\d\/\d\d [日一二三四五六]/.test(wx0),'日期後面沒有星期',wx0);
 const clk=d=>js(side(),`[...document.querySelectorAll('.lcell')][${d-1}].click()`),dd=i=>+WX.days[i].key.slice(8);
 if(dd(2)>dd(1)&&dd(1)>1){await clk(dd(1));await sleep(500);const wx1=await wt();ok(wx1.includes(WX.days[1].min+'–'+WX.days[1].max+'°')&&wx1.split(WX.days[1].date).length===3&&wx1.includes(WX.days[2].date),'點明天顯示明天起的天氣',wx1);await ps('shot.ps1',OUT+'\\wx.png');
 await clk(dd(1)+16);await sleep(500);const wx2=await wt();ok(/尚無資料/.test(wx2)&&!wx2.includes('°'),'沒有預報顯示尚無資料',wx2);ok(Math.abs(await js(side(),"document.querySelector('.w-weather').offsetHeight")-h0w)<=4,'版面不跳動');
 await js(side(),"document.querySelector('.ctoday').click()");await sleep(500);ok((await wt())===wx0,'按今天回到現在')}
 // 設置與連結
 await js(cap(),"document.querySelectorAll('.chip')[1].click()");ok(await until(()=>vis('settings.html'),5000),'設置打得開');const st=()=>wins('settings.html')[0];await sleep(500);
 ok(!/搜尋|剪貼簿|小工具/.test(await js(st(),"document.body.innerText")),'設置裡只有設定');
 ok(!(await cell(11)).includes('生日'),'沒連結時沒有生日',await cell(1));
 const r0=await js(st(),"sd.invoke('settings:do','link','亂打')");ok(r0.error,'貼錯連結有說明',r0);bad=true;const r1=await js(st(),`sd.invoke('settings:do','link',${JSON.stringify(LINK)})`);ok(r1.error,'沒有權限有說明',r1);bad=false;
 await js(st(),"[...document.querySelectorAll('.row')].find(x=>x.textContent.includes('連結熊寶WebOS')).click()");await sleep(300);await js(st(),`document.querySelector('.row .field').value=${JSON.stringify(LINK)};document.querySelector('.row.still .btn').click()`);
 ok(await until(async()=>(await cell(11)).includes('甲生日')&&(await cell(12)).includes('乙生日'),8000),'連結後生日出現',[await cell(11),await cell(12)]);ok((await cell(20)).includes('廟會節'),'雲端節日出現');ok((await cell(21)).includes('元旦')&&(await cell(22)).includes('載人上課'),'搶票、特殊照 WebOS 顯示',[await cell(21),await cell(22)]);const all=[];for(let i=1;i<=28;i++)all.push(await cell(i));ok(all.every(x=>/\D/.test(x.replace(/^\d+/,''))),'每一格都有農曆或節慶',all);
 const line=()=>js(side(),"[...document.querySelectorAll('.w-lunar .crow')].map(x=>x.innerText.replace(/\\s+/g,' ')).join('|')");const qd=[14,15,16,17,18].find(i=>/^\d+ (初|十|廿|二十|三十)/.test(all[i-1]));await js(side(),`[...document.querySelectorAll('.lcell')][${qd-1}].click()`);await sleep(400);ok((await line())===''&&!(await js(side(),"!!document.querySelector('.w-lunar .cnext')")),'那天沒事就不顯示那行',qd);
 await js(side(),`sd.invoke('store:set','todos',[{id:'q1',text:'寄報價',at:new Date(${y},${now.getMonth()},${qd},9).getTime(),hasTime:true,done:false}])`);ok(await until(async()=>/寄報價 09:00/.test(await line()),4000),'那天有待辦就顯示',await line());await ps('shot.ps1',OUT+'\\cal.png');
 await js(side(),"sd.invoke('store:set','todos',[])");await sleep(300);await js(side(),"[...document.querySelectorAll('.lcell')][11].click()");await sleep(400);ok(/乙生日/.test(await line()),'點生日那天顯示生日',await line());await js(side(),"document.querySelector('.ctoday').click()");await sleep(400);
 ok(!JSON.stringify(cfg()).includes('AAAAAAA')&&!JSON.stringify(cfg()).includes('生日'),'連結加密、生日不落地');await sleep(300);ok((await js(st(),"document.body.innerText")).includes('已連結'),'設置顯示已連結');
 bdays=[['甲生日',`1990/${mm}/13`],['丙生日',`1985/${mm}/12`]];powerMonitor.emit('resume');ok(await until(async()=>(await cell(13)).includes('甲生日')&&(await cell(12)).includes('丙生日')&&!(await cell(11)).includes('生日'),15000),'雲端改了月曆跟著增減');
 fail=true;powerMonitor.emit('resume');await sleep(9500);ok((await cell(13)).includes('甲生日'),'斷線時保留原本的');fail=false;
 const title=()=>js(side(),"document.querySelector('.w-lunar .card-h').innerText");const t0=await title();await js(side(),"document.querySelectorAll('.cnav')[2].click()");await sleep(400);const t1=await title();await js(side(),"document.querySelectorAll('.cnav')[0].click();");await sleep(400);ok(t1!==t0&&(await title())===t0,'翻上下個月',[t0,t1]);
 for(const w of wins('settings.html'))w.hide();
 // 音樂
 const mu=path.join(app.getPath('temp'),'歌');fs.mkdirSync(mu,{recursive:true});const wav=(n,s)=>{const b=Buffer.alloc(44+8000*s,128);b.write('RIFF',0);b.writeUInt32LE(36+8000*s,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(8000,28);b.writeUInt16LE(1,32);b.writeUInt16LE(8,34);b.write('data',36);b.writeUInt32LE(8000*s,40);const f=path.join(mu,n);fs.writeFileSync(f,b);return f};
 const A=wav('A 歌#1.wav',2),Bf=wav('B 歌.wav',2),C=wav('C 歌.wav',60);fs.writeFileSync(path.join(mu,'壞.mp3'),'not audio');
 const cur=()=>js(cap(),"document.querySelector('.song').textContent"),state=()=>js(cap(),"sd.invoke('music:state')");
 pick=[mu];await js(cap(),"document.querySelector('.chip').click()");ok(await until(()=>vis('music.html'),5000),'音樂打得開');const mw=()=>wins('music.html')[0];await js(mw(),"[...document.querySelectorAll('.btn')].find(x=>x.textContent==='開啟資料夾').click()");ok(await until(async()=>(await js(mw(),"document.querySelectorAll('.mrow').length"))===4,8000),'開啟資料夾，歌單 4 首',await js(mw(),"document.querySelector('.mlist').innerText"));
 await js(mw(),"[...document.querySelectorAll('.mrow')].find(x=>x.innerText.startsWith('B')).click()");ok(await until(async()=>(await state()).playing&&(await cur()).startsWith('B'),8000),'點歌單播那一首',await state());ok(await until(async()=>(await cur()).startsWith('C'),8000),'播完自動下一首');
 await js(cap(),"sd.invoke('store:set','musicLoop','one')");await js(mw(),"[...document.querySelectorAll('.mrow')].find(x=>x.innerText.startsWith('A')).click()");await sleep(5000);ok((await cur()).startsWith('A')&&(await state()).playing,'單曲循環',await state());
 await js(cap(),"sd.invoke('store:set','musicLoop','off')");await js(mw(),"[...document.querySelectorAll('.mrow')].find(x=>x.innerText.startsWith('壞')).click()");await sleep(1500);ok(!(await state()).playing&&(await state()).err,'放不了的歌會停下並說明',await js(mw(),"document.body.innerText.includes('無法播放')"));
 await js(mw(),"[...document.querySelectorAll('.mrow')].find(x=>x.innerText.startsWith('C')).click()");await sleep(1200);await js(mw(),"[...document.querySelectorAll('.mrow')].find(x=>x.innerText.startsWith('A')).querySelector('.tdel').click()");await sleep(700);ok((await js(mw(),"document.querySelectorAll('.mrow').length"))===3&&fs.existsSync(A)&&(await cur()).startsWith('C')&&(await state()).playing,'移出歌單不影響播放、檔案還在');
 pick=[A];await js(mw(),"[...document.querySelectorAll('.btn')].find(x=>x.textContent==='開啟檔案').click()");ok(await until(async()=>(await cur()).startsWith('A'),6000),'開啟檔案就播');await js(cap(),"sd.invoke('store:set','musicLoop','all')");await sleep(300);if((await state()).playing)await js(cap(),"sd.invoke('music:cmd',{op:'toggle'})");for(const w of wins('music.html'))w.hide();
 // 縮小、拖曳、放大
 const F=wins('fence.html'),f=F[0],b0=f.getBounds(),others=F.slice(1).map(w=>w.getBounds());await js(f,"document.getElementById('mm').click()");await sleep(700);const m0=f.getBounds();ok(Math.abs(m0.height-58)<2&&m0.width<=221&&m0.width<=b0.width+1,'縮小只剩標題',m0);no('縮小後');
 const W=screen.getPrimaryDisplay().workArea;await drag(m0.x+90,m0.y+29,W.x+W.width*0.35+90,W.y+W.height-40);const m1=f.getBounds();ok(Math.hypot(m1.x-m0.x,m1.y-m0.y)>60,'縮小後能拖走',[m0,m1]);no('拖走後');
 await js(f,"document.getElementById('mm').click()");await sleep(700);ok(same(f.getBounds(),b0),'放大回原位置和大小',[b0,f.getBounds()]);no('放大後');ok(F.slice(1).every((w,i)=>same(w.getBounds(),others[i])),'別的框框沒動');
 // 原位被佔
 await js(f,"document.getElementById('mm').click()");await sleep(500);const g=F[F.length-1],gb=g.getBounds();await drag(f.getBounds().x+90,f.getBounds().y+29,W.x+W.width*0.35+90,W.y+W.height-40);await drag(gb.x+60,gb.y+24,b0.x+60,b0.y+24);const gn=g.getBounds();await js(f,"document.getElementById('mm').click()");await sleep(800);ok(same(f.getBounds(),b0),'原位被佔也回原位',{moved:!same(gb,gn),now:g.getBounds()});no('讓開後');
 for(const w of F){await js(w,"document.getElementById('mm').click()");await sleep(150)}await sleep(600);no('全部縮小');for(const w of F){await js(w,"document.getElementById('mm').click()");await sleep(200)}await sleep(600);no('全部放大');
 // 新增框框
 const nf=path.join(app.getPath('temp'),'新資料夾');fs.mkdirSync(nf,{recursive:true});pick=[nf];const n=F.length;await js(cap(),"sd.invoke('settings:do','addFence')");ok(await until(()=>wins('fence.html').length===n+1,8000),'設置能新增框框');await sleep(1500);no('新增後');
 // 小工具
 const ib=cap().getBounds(),im=await js(cap(),"(()=>{const r=document.querySelector('#cap img').getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]})()");await drag(ib.x+im[0],ib.y+im[1],ib.x+im[0]+1,ib.y+im[1]);ok(await until(()=>vis('panel.html'),5000),'點功能列圖示出現小工具');const P=()=>wins('panel.html')[0];
 ok(await until(async()=>await js(P(),"document.querySelectorAll('.tool').length")>10,45000),'常用功能載入');const names=await js(P(),"[...document.querySelectorAll('.tool')].map(x=>x.innerText.trim()).join()");console.log('功能',names);
 for(const k of ['Word','Excel','Photoshop','Illustrator','Notepad++'])ok(names.includes(k)===(k!=='Illustrator'),k+(k==='Illustrator'?' 沒裝不顯示':' 有裝會顯示'));ok(await js(P(),"[...document.querySelectorAll('.tool img')].every(i=>i.naturalWidth>0)"),'程式圖示都有');
 const box=()=>js(P(),"[...document.querySelectorAll('.w-music .mlist,.w-music .mlh')].map(x=>x.offsetHeight).join()");const h0=await box();await js(P(),"[...document.querySelectorAll('.w-music .btn')].find(x=>x.textContent==='歌單').click()");await sleep(200);ok(h0==='0,0'&&!/^0|,0$/.test(await box()),'小工具歌單平常收起、按鈕展開',[h0,await box()]);await js(P(),"[...document.querySelectorAll('.w-music .btn')].find(x=>x.textContent==='歌單').click()");
 console.log('面板高度',await js(P(),"(()=>{const g=document.querySelector('.grid');return g.scrollHeight+'/'+g.clientHeight})()"));fs.writeFileSync(OUT+'\\new.png',(await P().webContents.capturePage()).toPNG());ok(await js(side(),"document.documentElement.scrollHeight-innerHeight")<=0,'右側一頁放得下（1080 以上）',await js(side(),"[...document.querySelectorAll('*')].map(e=>e.scrollHeight-e.clientHeight).filter(x=>x>4).join()"));
 const run=async(k,exe)=>{const had=(await sh('tasklist /fo csv')).toLowerCase().split(exe).length;await js(P(),`sd.invoke('tools:run',${JSON.stringify(k)})`);ok(await until(async()=>(await sh('tasklist /fo csv')).toLowerCase().split(exe).length>had,15000),'開啟 '+k)};
 await run('notepad','notepad');await run('notepad++','notepad++.exe');await run('taskmgr','taskmgr.exe');
 await js(P(),"sd.invoke('tools:run','shutdown')");await js(P(),"sd.invoke('tools:run','restart')");ok(asked.length===2,'關機、重新開機先問，取消就不動',asked);
 const v=await js(P(),"(async()=>{const a=await sd.invoke('tools:get');if(a.volume==null)return 'no audio';await sd.invoke('tools:set','volume',33);await new Promise(r=>setTimeout(r,800));const b=await sd.invoke('tools:get');await sd.invoke('tools:run','mute');const c=await sd.invoke('tools:get');return [a.volume,b.volume,b.on,c.on]})()");console.log('音量',JSON.stringify(v));if(v!=='no audio')ok(v[1]===33,'音量能調');
 // 右側不放月曆等
 await js(P(),"sd.invoke('settings:do','pin','weather')");await sleep(600);ok(!(await js(side(),"!!document.querySelector('.w-weather')")),'設置能關掉右側項目');await js(P(),"sd.invoke('settings:do','pin','weather')");await sleep(500);no('右側改完');
 await js(wins('fence.html')[0],"document.getElementById('mm').click()");await sleep(800);
 }catch(e){console.log('FAIL 例外',e.stack)}app.quit()});
