const E=require('electron'),{app,BrowserWindow,Menu,screen}=E,path=require('path'),cp=require('child_process'),fs=require('fs'),k=require('koffi');
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),REAL=process.env.REAL;
const u=k.load('user32.dll'),cap=u.func('intptr __stdcall GetCapture()'),key=u.func('void __stdcall keybd_event(uint8 v,uint8 s,uint f,uintptr e)');
const B=Menu.buildFromTemplate.bind(Menu);Menu.buildFromTemplate=t=>{const l=t.filter(i=>i.visible!==false&&i.label).map(i=>i.label),m=B(t),p=m.popup.bind(m);m.popup=o=>{console.log('  選單',o.window.__n,l[0],l.length);if(REAL){p(o)}};return m};
const wins=f=>BrowserWindow.getAllWindows().filter(w=>!w.isDestroyed()&&w.webContents.getURL().includes(f)),js=(w,s)=>w.webContents.executeJavaScript(s);
const hw=w=>Number(w.getNativeWindowHandle().readBigUInt64LE(0));
app.whenReady().then(async()=>{try{for(let i=0;i<50&&wins('fence.html').length<8;i++)await sleep(500);await sleep(5000);
 const F={};for(const x of wins('fence.html')){x.__n=await js(x,"document.getElementById('name').textContent");F[x.__n]=x;
  for(const [m,n] of Object.entries({0x204:'RBDOWN',0x205:'RBUP',0xA4:'NCRBDOWN',0xA5:'NCRBUP',0x7B:'CONTEXTMENU',0x215:'CAPCHANGED',0x201:'LBDOWN',0x202:'LBUP',0x246:'PTRDOWN',0x247:'PTRUP'}))x.hookWindowMessage(+m,(w,l)=>console.log('  訊息',x.__n,n,'w',w.readUInt32LE(0),'l',l.readInt16LE(0),l.readInt16LE(2),'抓住',who()));
  x.on('system-context-menu',(e,p)=>console.log('  系統右鍵',x.__n,JSON.stringify(p),'抓住',who()));
  await js(x,"window.__e=[];for(const t of['pointerdown','pointerup','mousedown','mouseup','contextmenu'])addEventListener(t,e=>__e.push(t+e.button),true);0")}
 const who=()=>{const c=Number(cap());if(!c)return '無';const f=Object.values(F).find(x=>hw(x)===c);return f?f.__n:'其他'+c};
 console.log('模式',REAL?'真的跳選單':'不跳選單',Object.keys(F).join());
 const go=async(n,mode='r')=>{const w=F[n],q=await js(w,"(()=>{const r=tiles()[0].getBoundingClientRect();return[r.x+r.width/2,r.y+24]})()"),b=w.getBounds(),p=screen.dipToScreenPoint({x:Math.round(b.x+q[0]),y:Math.round(b.y+q[1])});console.log('== 按',n,mode,'抓住',who());
  await new Promise(r=>cp.execFile('node',[path.join(__dirname,'mouse.js'),p.x,p.y,p.x,p.y,mode],(e,o)=>{console.log('  '+(o||'').trim().replace(/\n/g,' '));r()}));await sleep(1200);
  if(REAL){key(0x1B,0,0,0);key(0x1B,0,2,0);await sleep(500)}
  for(const x of Object.values(F)){const l=await js(x,'__e.splice(0).join()');if(l)console.log('  網頁',x.__n,l)}console.log('  結束 抓住',who())};
 const I='桌面・圖片',D='桌面・文件',T='桌面・表格';for(const n of[I,I,D,T,I,D])await go(n);await go(T,'l');await go(D);await go(T);
 // 新增後檔案總管有沒有
 const d=app.getPath('desktop'),dk=require('../lib/desktop');const t0=Date.now();fs.writeFileSync(path.join(d,'查網頁.url'),'[InternetShortcut]\r\nURL=https://example.com/\r\n');fs.mkdirSync(path.join(d,'查資料夾'));fs.writeFileSync(path.join(d,'查圖.png'),'x');
 const has=async()=>{const l=(await dk.items().catch(()=>[])).map(i=>path.basename(i.path));return ['查網頁.url','查資料夾','查圖.png'].map(x=>l.includes(x)?1:0).join('')};
 for(let i=0;i<10;i++){console.log('清單',Date.now()-t0,await has());await sleep(1500)}
 const s=k.load('shell32.dll').func('void __stdcall SHChangeNotify(int e,uint f,str16 a,void *b)');s(0x1000,0x1005,d,null);
 for(let i=0;i<5;i++){await sleep(700);console.log('通知後',await has())}
}catch(e){console.log('FAIL',e.stack)}app.quit()});
