// 真的用滑鼠右鍵按圖示、標題、空白處，看跳出哪個選單
const E=require('electron'),{app,BrowserWindow,Menu,screen}=E,path=require('path'),cp=require('child_process');
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),ok=(c,m,x)=>console.log((c?'PASS ':'FAIL ')+m+(x!==undefined?' | '+JSON.stringify(x):''));
let log=[];const B=Menu.buildFromTemplate.bind(Menu);Menu.buildFromTemplate=t=>{const l=t.filter(i=>i.visible!==false&&i.label).map(i=>i.label);const m=B(t);const p=m.popup.bind(m);m.popup=o=>{log.push(l);if(process.env.REAL)p(o)};return m};
const wins=f=>BrowserWindow.getAllWindows().filter(w=>!w.isDestroyed()&&w.webContents.getURL().includes(f)),js=(w,s)=>w.webContents.executeJavaScript(s);
app.whenReady().then(async()=>{try{for(let i=0;i<50&&wins('fence.html').length<8;i++)await sleep(500);await sleep(5000);
 let w;for(const x of wins('fence.html'))if(await js(x,"document.getElementById('name').textContent")==='桌面・圖片')w=x;
 w.on('system-context-menu',(e,p)=>console.log('系統右鍵事件',JSON.stringify(p)));await js(w,"addEventListener('contextmenu',e=>{(window.__c=window.__c||[]).push(e.target.className)},true);0");
 const rc=async(x,y,n)=>{log=[];const b=w.getBounds(),p=screen.dipToScreenPoint({x:Math.round(b.x+x),y:Math.round(b.y+y)});await new Promise(r=>cp.execFile('node',['-e',"const k=require('koffi'),u=k.load('user32.dll');u.func('bool __stdcall SetProcessDPIAware()')();const S=u.func('bool __stdcall SetCursorPos(int x,int y)'),M=u.func('void __stdcall mouse_event(uint f,uint x,uint y,uint d,uintptr e)');S("+p.x+","+p.y+");M(1,0,0,0,0);setTimeout(()=>{M(8,0,0,0,0);setTimeout(()=>M(16,0,0,0,0),80)},300)"],{cwd:path.join(__dirname,'..')},(e,o,er)=>{if(er)console.log(er);r()}));await sleep(1500);console.log(n,'網頁事件',JSON.stringify(await js(w,"(window.__c||[]).splice(0)")),'選單',JSON.stringify(log));return log};
 const t=await js(w,"(()=>{const r=tiles()[0].getBoundingClientRect();return[r.x+r.width/2,r.y+24]})()");
 const a=await rc(t[0],t[1],'圖示');ok(a.length===1&&a[0].includes('開啟')&&a[0].some(l=>l.startsWith('複製'))&&a[0].some(l=>l.startsWith('剪下')),'圖示右鍵是圖示的選單',a);
 const h=await rc(60,28,'標題');ok(h.length===1&&h[0].includes('顏色'),'標題右鍵是框框的選單',h);
}catch(e){console.log('FAIL',e.stack)}app.quit()});
