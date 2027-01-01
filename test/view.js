// 1.0.7：框框的檢視、排序
const E=require('electron'),{app,BrowserWindow,Menu}=E,fs=require('fs'),path=require('path'),os=require('os');
const OUT=process.env.OUT;if(process.env.UD)app.setPath('userData',process.env.UD);const D=path.join(os.tmpdir(),'surge檢視測試');fs.rmSync(D,{recursive:true,force:true});fs.mkdirSync(path.join(D,'資料夾甲'),{recursive:true});
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8Dwn4EIAAAnAwP/Xx6pEQAAAABJRU5ErkJggg==','base64');
[['b報告 10.pdf',300,5],['b報告 2.pdf',100,9],['a照片.png',0,1],['c很長很長很長很長很長很長很長的檔名測試.docx',5000,3]].forEach(([n,s,d])=>{const p=path.join(D,n);fs.writeFileSync(p,s?'x'.repeat(s):png);const t=new Date(2026,5,d);fs.utimesSync(p,t,t)});
const u=app.getPath('userData');fs.mkdirSync(u,{recursive:true});fs.writeFileSync(path.join(u,'desk.json'),JSON.stringify({fences:[{id:'t1',name:'測試',folder:D,color:'g',r:{x:.02,y:.1,w:.24,h:.42}}]}));
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),ok=(c,m,x)=>console.log((c?'PASS ':'FAIL ')+m+(x!==undefined?' | '+JSON.stringify(x):''));const until=async(f,ms=8000)=>{const t=Date.now();while(Date.now()-t<ms){try{if(await f())return 1}catch(e){}await sleep(60)}return 0};
let last=null;const B=Menu.buildFromTemplate;Menu.buildFromTemplate=t=>{const m=B.call(Menu,t);m.popup=()=>{last=m};return m};
app.whenReady().then(async()=>{try{const f=()=>BrowserWindow.getAllWindows().find(w=>!w.isDestroyed()&&/fence\.html.*id=t1/.test(w.webContents.getURL()));await until(f,20000);const w=f(),js=s=>w.webContents.executeJavaScript(s,true);
 const names=()=>js("tiles().map(t=>t.dataset.n)"),eq=async(a,m)=>ok(await until(async()=>JSON.stringify(await names())===JSON.stringify(a)),m,await names());await until(async()=>(await names()).length===5);
 w.setBounds({...w.getBounds(),width:420,height:360});await sleep(300);
 const pick=async(b,l)=>{last=null;await js(`document.getElementById('${b}').click()`);await until(()=>last);last.items.find(i=>i.label===l).click();await sleep(450)};
 ok(await js("[...document.querySelectorAll('.tb')].every(b=>b.offsetWidth>0)"),'標題列有排序、檢視');
 await js("document.getElementById('bview').click()");await until(()=>last);ok(last.items.map(i=>i.label).join()==='超大圖示,大圖示,中圖示,小圖示,清單,詳細資料,並排,內容'&&last.items.find(i=>i.checked).label==='中圖示','八種檢視，預設中圖示');
 const A='a照片.png',B2='b報告 2.pdf',B10='b報告 10.pdf',C='c很長很長很長很長很長很長很長的檔名測試.docx',F='資料夾甲',nm=x=>x;
 await pick('bsort','名稱');await eq([F,A,B2,B10,C].map(nm),'依名稱');await pick('bsort','遞減');await eq([F,C,B10,B2,A],'名稱遞減');
 await pick('bsort','修改日期');await eq([F,B2,B10,C,A],'依修改日期，新的在前');await pick('bsort','遞增');await eq([F,A,C,B10,B2],'修改日期遞增');
 await pick('bsort','大小');await eq([F,C,B10,B2,A],'依大小，大的在前');await pick('bsort','類型');await eq([F,C,B2,B10,A],'依類型');
 for(const[l,k]of[['超大圖示','xl'],['大圖示','lg'],['小圖示','sm'],['清單','list'],['詳細資料','detail'],['並排','tiles'],['內容','content'],['中圖示','md']]){const t0=Date.now();await pick('bview',l);const got=await until(()=>js(`document.getElementById('body').classList.contains('v-${k}')&&tiles().length===5`));ok(got,l+'：有換過去',Date.now()-t0+'ms');await sleep(200);
  const r=await js("(()=>{const B=document.getElementById('body'),b=B.getBoundingClientRect(),T=tiles().map(t=>t.getBoundingClientRect());let o=0;T.forEach((a,i)=>T.slice(i+1).forEach(c=>{if(a.left<c.right-1&&c.left<a.right-1&&a.top<c.bottom-1&&c.top<a.bottom-1)o++}));return{c:B.className,n:T.length,o,x:B.scrollWidth-B.clientWidth,over:tiles().filter(t=>t.scrollHeight>t.clientHeight+1).length,im:[...document.querySelectorAll('.tile img')].filter(i=>!i.naturalWidth).length}})()");
  ok(r.c.includes('v-'+k)&&r.n===5&&!r.o&&r.x<=0&&!r.over,l+'：不重疊、不超出',r);fs.writeFileSync(path.join(OUT,'v-'+k+'.png'),(await w.webContents.capturePage()).toPNG())}
 await pick('bview','詳細資料');await until(()=>js("document.getElementById('body').classList.contains('v-detail')"));ok(/2026\/06\/01 00:00/.test(await js("document.getElementById('body').innerText"))&&/PDF/.test(await js("document.getElementById('body').innerText")),'詳細資料有日期、類型、大小');
 const ids=await js('tiles().map(t=>t.dataset.p)');await js(`sd.invoke('file:move',[tiles()[4].dataset.p],'t1',tiles()[1].dataset.p,tiles().map(t=>t.dataset.p))`);await eq([F,A,C,B2,B10],'排序時拖曳改成自訂順序');last=null;await js("document.getElementById('bsort').click()");await until(()=>last);ok(last.items.find(i=>i.checked).label==='自訂（拖曳的順序）','選單顯示自訂');
 await pick('bsort','大小');w.reload();await until(async()=>(await names()).length===5);await eq([F,C,B10,B2,A],'重開後排序還在');ok(await js("document.getElementById('body').className.includes('v-detail')"),'重開後檢視還在');
 w.setBounds({...w.getBounds(),width:180});await sleep(400);ok(await js("[...document.querySelectorAll('.tb')].every(b=>!b.offsetWidth)&&document.getElementById('head').scrollWidth<=document.getElementById('head').clientWidth"),'太窄時按鈕收起不擠');await js("sd.invoke('fence:menu','t1')");await until(()=>last&&last.items.some(i=>i.label==='檢視'));ok(['檢視','排序'].every(l=>last.items.find(i=>i.label===l).submenu.items.length>6),'右鍵選單也有檢視、排序');
}catch(e){console.log('FAIL 中斷',e.stack)}app.quit();setTimeout(()=>process.exit(0),8000)});
