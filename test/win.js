const {app,BrowserWindow,Menu,screen,dialog}=require('electron'),fs=require('fs'),path=require('path'),cp=require('child_process');
const {overlap}=require('../lib/layout'),D=require('../lib/desktop');const OUT=process.env.OUT,MODE=process.env.MODE;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let bad=0;const ok=(c,m,x)=>{if(!c)bad++;console.log((c?'PASS ':'FAIL ')+m+(x!==undefined?' | '+JSON.stringify(x):''))};
const until=async(f,ms=15000)=>{const t=Date.now();while(Date.now()-t<ms){try{if(await f())return Date.now()-t||1}catch(e){}await sleep(250)}return 0};
let tray;const B=Menu.buildFromTemplate.bind(Menu);Menu.buildFromTemplate=t=>{if(t.some(i=>i.label==='結束'))tray=t;return B(t)};
dialog.showMessageBox=async o=>{console.log('對話框',o.message);return{response:0}};
const item=l=>tray.find(i=>i.label&&i.label.startsWith(l));
const file=w=>path.basename(new URL(w.webContents.getURL()||'x:/none').pathname);
const wins=f=>BrowserWindow.getAllWindows().filter(w=>!w.isDestroyed()&&file(w)===f);
const state=async()=>{const o={};for(const w of wins('fence.html')){const[n,f]=await w.webContents.executeJavaScript("[document.getElementById('name').textContent,[...document.querySelectorAll('.fn')].map(x=>x.textContent)]");o[n]=f}return o};
const cfg=()=>JSON.parse(fs.readFileSync(path.join(app.getPath('userData'),'desk.json'),'utf8'));
const hid=async v=>(await D.state()).hidden===v;
const ps=(f,...a)=>new Promise(r=>cp.execFile('pwsh',['-ExecutionPolicy','Bypass','-File',path.join(__dirname,f),...a],(e,o,s)=>{if(s)console.log(s);r(o)}));
function no(m){const a=[...wins('fence.html'),...wins('capsule.html'),...wins('side.html')].map(w=>w.getBounds()),wk=screen.getPrimaryDisplay().workArea;let h=0;a.forEach((x,i)=>a.slice(i+1).forEach(y=>{if(overlap(x,y))h++}));ok(!h&&!a.some(b=>b.x<wk.x||b.y<wk.y||b.x+b.width>wk.x+wk.width||b.y+b.height>wk.y+wk.height),m+'：不重疊且在螢幕內',{n:a.length,wk,sf:screen.getPrimaryDisplay().scaleFactor})}
const match=async()=>{const l=(await D.items()).map(i=>i.name).sort(),s=Object.entries(await state()).filter(([k])=>k.startsWith('桌面・')).flatMap(x=>x[1]).sort();return JSON.stringify(l)===JSON.stringify(s)?l.length:0};
app.whenReady().then(async()=>{try{
 const t=await until(()=>hid(true),25000);ok(!!t,'開啟後自動收好並隱藏原圖示 ms',t);
 if(MODE==='quit'){await sleep(+process.env.WAIT||1000);return app.quit()}
 if(MODE==='fresh'){await sleep(2500);no('全新安裝');const o=[];for(const w of wins('fence.html'))o.push(await w.webContents.executeJavaScript("(()=>{const b=document.getElementById('body');return [document.getElementById('name').textContent,b.scrollHeight-b.clientHeight]})()"));console.log('需捲動',JSON.stringify(o.filter(x=>x[1]>0)));await ps('shot.ps1',OUT+'\\fresh.png');return app.quit()}
 if(MODE==='hang'){await sleep(1000);const k=require('koffi'),pid=(await D.state()).shell,o=k.load('kernel32.dll').func('intptr __stdcall OpenProcess(uint32 a,bool b,uint32 c)')(0x1FFFFF,false,pid),n=k.load('ntdll.dll');n.func('long __stdcall NtSuspendProcess(intptr h)')(o);const t0=Date.now();let gap=0,last=t0;const iv=setInterval(()=>{gap=Math.max(gap,Date.now()-last);last=Date.now()},50);await sleep(7000);clearInterval(iv);ok(gap<1500,'檔案總管卡住時程式不卡 最長停頓 ms',gap);fs.writeFileSync(OUT+'\\pid.txt',String(pid));app.on('quit',()=>console.log('結束花費 ms',Date.now()-t0-7000));return app.quit()}
 await sleep(1500);
 const st=await state();console.log(JSON.stringify(st));ok(await match(),'格子內容和桌面顯示的完全一致',await match());
 ok(!Object.values(st).flat().some(n=>/\.(lnk|url)$/i.test(n)),'捷徑名稱不帶副檔名');no('首次');
 const names=cfg().fences.map(f=>f.name);ok(!names.some(n=>['文件','圖片','下載','音樂','桌面散檔'].includes(n))&&names.includes('我的格子'),'預設五格移除、自己的格子保留',names);
 await ps('shot.ps1',OUT+'\\first.png');
 const ic=await wins('fence.html')[0].webContents.executeJavaScript("Promise.all(['C:\\\\Windows','C:\\\\'].map(p=>sd.invoke('file:icon',p,true)))");ok(ic[0]&&ic[0].startsWith('data:image/png')&&ic[0]!==ic[1],'資料夾圖示不是磁碟機');
 const miss=[];for(const w of wins('fence.html'))miss.push(...await w.webContents.executeJavaScript("[...document.querySelectorAll('.tile')].filter(t=>!t.querySelector('img').naturalWidth).map(t=>t.innerText)"));ok(!miss.length,'每個項目都有圖示',miss);
 const d=app.getPath('desktop');fs.writeFileSync(d+'\\新來的.pdf','x');let u=await until(async()=>(await state())['桌面・文件'].some(n=>n.startsWith('新來的')));ok(u,'新增檔案即時出現 ms',u);
 fs.rmSync(d+'\\新來的.pdf');u=await until(async()=>!(await state())['桌面・文件'].some(n=>n.startsWith('新來的')));ok(u,'刪除檔案即時消失 ms',u);
 const n0=wins('fence.html').length;fs.renameSync(d+'\\壓縮.zip',d+'\\壓縮.mp4');ok(await until(async()=>!(await state())['桌面・壓縮檔']),'類型沒有項目時收掉格子');fs.renameSync(d+'\\壓縮.mp4',d+'\\壓縮.zip');ok(await until(async()=>((await state())['桌面・壓縮檔']||[]).length===1),'新類型自動多一格',[n0,wins('fence.html').length]);await sleep(600);no('增減格子後');ok(await hid(true),'期間桌面仍保持隱藏');
 const w0=wins('fence.html').slice(-2)[0];w0.close();await sleep(500);ok(!w0.isDestroyed(),'分類格子不會被 Alt+F4 關掉');
 item('顯示桌面原本圖示').click({checked:true});ok(await until(()=>hid(false)),'系統匣：顯示原圖示');ok(item('顯示桌面原本圖示').checked===true,'系統匣打勾');await sleep(6000);ok(await hid(false),'不會自己又藏起來');await ps('shot.ps1',OUT+'\\shown.png');
 item('顯示桌面原本圖示').click({checked:false});ok(await until(()=>hid(true)),'系統匣：再次隱藏');
 await sleep(5500);cp.execFileSync('node',[path.join(__dirname,'state.js'),'shown','toggle','右鍵選單打開'],{stdio:'inherit'});ok(await until(()=>cfg().iconsHide===false),'使用者自己從右鍵打開就照使用者的');await sleep(6000);ok(await hid(false),'維持使用者的選擇');
 item('一鍵收納').click({});ok(await until(()=>hid(true)),'一鍵收納後再隱藏');
 const wb=wins('fence.html')[0];wb.webContents.forcefullyCrashRenderer();ok(await until(()=>hid(false),8000),'格子畫面當掉時先恢復桌面圖示');ok(await until(()=>hid(true)),'格子恢復後再隱藏');ok(await until(match),'內容仍一致');
 wins('fence.html')[0].webContents.executeJavaScript("sd.invoke('file:open','::{645FF040-5081-101B-9F08-00AA002F954E}')");await sleep(3000);console.log('開啟資源回收筒視窗數',cp.execSync('powershell -Command "(New-Object -ComObject Shell.Application).Windows() | % { $_.LocationName }"').toString().trim());cp.execSync('powershell -Command "(New-Object -ComObject Shell.Application).Windows() | % { $_.Quit() }"');
 const was=(await D.state()).shell,cnt=()=>[wins('fence.html').length,wins('capsule.html').length,wins('side.html').length];const c0=cnt();
 cp.execSync('taskkill /f /im explorer.exe');await sleep(1500);console.log('檔案總管關閉時視窗',c0,cnt());if(!cp.execSync('tasklist').toString().includes('explorer.exe'))cp.spawn('explorer.exe',{detached:true,stdio:'ignore'}).unref();
 ok(await until(async()=>{const s=await D.state();return s.shell&&s.shell!==was&&s.hidden},40000),'檔案總管重開後仍隱藏');ok(await until(async()=>wins('fence.html').length===c0[0]&&await match(),30000),'檔案總管重開後格子完整',cnt());no('檔案總管重開後');await sleep(2500);await ps('shot.ps1',OUT+'\\restart.png');
 }catch(e){bad++;console.log('FAIL 例外',e.stack)}
 console.log('BAD',bad);fs.writeFileSync(OUT+'\\bad.txt',String(bad));app.quit();
});
