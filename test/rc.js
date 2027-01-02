// 真的用滑鼠右鍵按圖示、標題、空白處，看跳出哪個選單
const E=require('electron'),{app,BrowserWindow,Menu,screen}=E,path=require('path'),cp=require('child_process');
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),ok=(c,m,x)=>console.log((c?'PASS ':'FAIL ')+m+(x!==undefined?' | '+JSON.stringify(x):''));
let log=[];const B=Menu.buildFromTemplate.bind(Menu);Menu.buildFromTemplate=t=>{const l=t.filter(i=>i.visible!==false&&i.label).map(i=>i.label);const m=B(t);const p=m.popup.bind(m);m.popup=o=>{log.push(l);if(process.env.REAL)p(o)};return m};
const wins=f=>BrowserWindow.getAllWindows().filter(w=>!w.isDestroyed()&&w.webContents.getURL().includes(f)),js=(w,s)=>w.webContents.executeJavaScript(s);
app.whenReady().then(async()=>{try{for(let i=0;i<50&&wins('fence.html').length<8;i++)await sleep(500);await sleep(5000);
 let w;for(const x of wins('fence.html'))if(await js(x,"document.getElementById('name').textContent")==='桌面・圖片')w=x;
 w.on('system-context-menu',(e,p)=>console.log('系統右鍵事件',JSON.stringify(p)));await js(w,"addEventListener('contextmenu',e=>{(window.__c=window.__c||[]).push(e.target.className)},true);0");
 const rc=async(x,y,n)=>{log=[];const b=w.getBounds(),p=screen.dipToScreenPoint({x:Math.round(b.x+x),y:Math.round(b.y+y)});await new Promise(r=>cp.execFile('node',[path.join(__dirname,'mouse.js'),p.x,p.y,p.x,p.y,'r'],(e,o,er)=>{console.log('點到',(o||'').trim().replace(/\n/g,' '),er||'');r()}));await sleep(1500);console.log(n,'網頁事件',JSON.stringify(await js(w,"(window.__c||[]).splice(0)")),'選單',JSON.stringify(log));return log};
 const t=await js(w,"(()=>{const r=tiles()[0].getBoundingClientRect();return[r.x+r.width/2,r.y+24]})()");
 const a=await rc(t[0],t[1],'圖示');ok(a.length===1&&a[0].includes('開啟')&&a[0].some(l=>l.startsWith('複製'))&&a[0].some(l=>l.startsWith('剪下')),'圖示右鍵是圖示的選單',a);
 const h=await rc(60,28,'標題');ok(h.length===1&&h[0].includes('顏色'),'標題右鍵是框框的選單',h);
 const g=await js(w,"(()=>{const l=tiles();l.slice(0,3).forEach(t=>t.classList.add('sel'));return l.length})()");const s3=await rc(t[0],t[1],'多選圖示');ok(s3.length===1&&s3[0].includes('複製 3 個'),'多選後按右鍵仍是 3 個',s3);const hh=await rc(60,28,'標題');ok(hh.length===1&&hh[0].includes('複製 3 個')&&hh[0].includes('顏色'),'標題右鍵複製選到的 3 個',hh);
 // 自訂顏色
 {const fs=require('fs'),cfg=()=>JSON.parse(fs.readFileSync(path.join(app.getPath('userData'),'desk.json'),'utf8')).fences.find(f=>f.cat==='image'),bg=()=>js(w,"getComputedStyle(document.getElementById('head')).backgroundColor+getComputedStyle(document.getElementById('fence')).backgroundColor+getComputedStyle(document.querySelector('.fn')).color");const b0=await bg();
  let T;const B2=Menu.buildFromTemplate;Menu.buildFromTemplate=t=>{T=t;return B2(t)};await rc(60,28,'標題');Menu.buildFromTemplate=B2;const it=T.find(i=>i.label==='顏色').submenu.find(i=>i.label==='自訂…');ok(it,'顏色選單有自訂');it.click();await sleep(500);ok((await js(w,"[...document.querySelectorAll('.tint label')].map(x=>x.textContent).join()"))==='標題顏色,底色,字的顏色','三種顏色都能挑');
  const set=(i,c)=>js(w,`(()=>{const e=document.querySelectorAll('.tint input')[${i}];e.value='${c}';e.dispatchEvent(new Event('input'))})()`);await set(0,'#203050');await set(1,'#102030');const auto=await js(w,"getComputedStyle(document.querySelector('.fn')).color.match(/\\d+/g).map(Number)");ok(Math.min(...auto)>90,'底色深時字自動變淺',auto);await set(0,'#ffb3cf');await set(1,'#fff3c4');await set(2,'#7a1fa2');await js(w,"document.querySelector('.tint .pri').click()");await sleep(900);
  const want='rgb(255, 179, 207)rgb(255, 243, 196)rgb(122, 31, 162)';ok((await bg())===want,'換成自己挑的顏色',await bg());ok(JSON.stringify(cfg().tint)==='{"p":"#ffb3cf","l":"#fff3c4","t":"#7a1fa2"}','有記住',cfg().tint);w.reload();await sleep(2000);ok((await bg())===want,'重新載入還是那個顏色',await bg());
  w.webContents.send('fence:color');await sleep(400);await js(w,"document.querySelector('.tint button').click()");await sleep(900);ok((await bg())===b0&&!cfg().tint,'恢復原本',await bg())}
}catch(e){console.log('FAIL',e.stack)}app.quit()});
