// 框框右鍵的「新增」
const E=require('electron'),{app,BrowserWindow,Menu}=E,path=require('path'),fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),ok=(c,m,x)=>console.log((c?'PASS ':'FAIL ')+m+(x!==undefined?' | '+JSON.stringify(x):''));
let last=null;const B=Menu.buildFromTemplate.bind(Menu);Menu.buildFromTemplate=t=>{if(t.some(i=>i.label==='顏色'))last=t;const m=B(t);m.popup=()=>{};return m};
E.dialog.showMessageBox=async(...a)=>{console.log('訊息',JSON.stringify(a[a.length-1]));return{response:0}};
const wins=f=>BrowserWindow.getAllWindows().filter(w=>!w.isDestroyed()&&w.webContents.getURL().includes(f)),js=(w,s)=>w.webContents.executeJavaScript(s);
const until=async(f,n=60)=>{for(let i=0;i<n;i++){try{const r=await f();if(r)return r}catch(e){}await sleep(250)}return null};
const win=process.platform==='win32';
app.whenReady().then(async()=>{try{await until(async()=>wins('fence.html').length>=3,120);await sleep(win?6000:2500);const D=app.getPath('desktop');
 const find=async n=>{for(const x of wins('fence.html'))if(await js(x,"(document.getElementById('name')||{}).textContent")===n)return x};
 const open=async w=>{last=null;await js(w,"sd.invoke('fence:menu',id,[])");await until(()=>last,20);return last.find(i=>i.label==='新增')};
 const w=await find('桌面・圖片');let t0=Date.now(),m=await open(w);console.log('開選單',Date.now()-t0,'毫秒');ok(m&&m.visible!==false,'有「新增」');
 const L=m.submenu.filter(i=>i.label&&i.visible!==false).map(i=>i.label);console.log('項目',L.join('、'));ok(L[0]==='資料夾'&&L.length>=2,'有資料夾和檔案');
 const txt=()=>m.submenu.find(i=>/文字文件|Text Document/.test(i.label));ok(!!txt(),'有文字文件');if(win){ok(L.includes('捷徑'),'有捷徑');ok(L.includes('測試文件甲')&&L.includes('測試文件乙')&&!L.includes('測試文件丙'),'登記的文件類型有列、缺範本的不列');ok(m.submenu.filter(i=>i.icon).length>=3,'項目有圖示',m.submenu.filter(i=>i.icon).length)}
 const add=async(it,w2=w)=>{const s=new Set(await js(w2,'tiles().map(t=>t.dataset.p)'));await it.click();const r=await until(()=>js(w2,`(()=>{const i=document.querySelector('.rn');return i&&{v:i.value,f:document.activeElement===i,p:i.closest('.tile').dataset.p}})()`),80);return r&&!s.has(r.p)?r:null};
 const type=async(w2,v)=>{await js(w2,`(()=>{const i=document.querySelector('.rn');i.value=${JSON.stringify(v)};i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))})()`)};
 const has=(w2,n)=>until(()=>js(w2,`tiles().some(t=>t.dataset.p.endsWith(${JSON.stringify(path.sep+n)}))`),60);
 let r=await add(m.submenu.find(i=>i.label==='資料夾'));ok(r&&r.v==='新增資料夾'&&r.f,'新增資料夾，出現在這個框框並停在改名',r);
 fs.writeFileSync(path.join(D,'路過.docx'),'x');await sleep(3500);ok(await js(w,"!!document.querySelector('.rn')"),'改名到一半桌面有變動，不會被打斷');
 await type(w,'客戶甲');ok(await has(w,'客戶甲')&&fs.statSync(path.join(D,'客戶甲')).isDirectory()&&!fs.existsSync(path.join(D,'新增資料夾')),'名字改好，留在圖片框框');
 m=await open(w);r=await add(txt());ok(r&&/\.txt$/.test(r.p)&&fs.statSync(r.p).size===0,'新增文字文件',r);const p1=r.p;await js(w,"document.querySelector('.rn').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");await sleep(800);ok(fs.existsSync(p1),'按 Esc 保留預設名稱');
 m=await open(w);r=await add(txt());ok(r&&r.p!==p1&&r.p.includes('(2)'),'同名自動加 (2)，不覆蓋',r&&path.basename(r.p));await type(w,'記事');ok(await has(w,'記事.txt')||await has(w,'記事'),'第二個改名');
 if(win){m=await open(w);r=await add(m.submenu.find(i=>i.label==='測試文件甲'));ok(r&&fs.readFileSync(r.p,'utf8')==='範本內容','照範本建立',r);await type(w,'甲.sda');await sleep(1500);m=await open(w);r=await add(m.submenu.find(i=>i.label==='測試文件乙'));ok(r&&fs.readFileSync(r.p).equals(Buffer.from([80,75,5,6])),'照登記的內容建立',r);await type(w,'乙.sdb');
  const cp=require('child_process');const q=m.submenu.find(i=>i.label==='捷徑').click();await sleep(5000);const o=cp.spawnSync('powershell',['-NoProfile','-Command',"Get-Process rundll32 -ErrorAction SilentlyContinue | % { \"$($_.Id) $($_.MainWindowTitle)\" }"],{encoding:'utf8'}).stdout.trim();console.log('精靈',o);ok(/\d+ \S/.test(o),'捷徑跳出 Windows 的精靈');
  cp.spawnSync('powershell',['-NoProfile','-Command',`$s=(New-Object -ComObject WScript.Shell).CreateShortcut('${path.join(D,'測試捷徑.lnk')}');$s.TargetPath='C:\\Windows\\notepad.exe';$s.Save()`]);cp.spawnSync('taskkill',['/f','/im','rundll32.exe']);await q;ok(await has(w,'測試捷徑.lnk'),'捷徑留在這個框框')}
 await sleep(2500);ok(await has(w,'客戶甲'),'重新整理後還在這個框框');
 console.log('桌面',fs.readdirSync(D).join('、').slice(0,600));
 const im=await w.webContents.capturePage();fs.writeFileSync(path.join(process.env.OUT,'new.png'),im.toPNG());
}catch(e){console.log('FAIL',e.stack)}app.exit(0)});
