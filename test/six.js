// 1.0.6：待辦與隨記清單、記帳、月曆點兩下、鄉市與特報。全部用假密碼、假雲端
const E=require('electron'),{app,BrowserWindow}=E,fs=require('fs'),path=require('path'),os=require('os');
const OUT=process.env.OUT||os.tmpdir();if(process.env.UD)app.setPath('userData',process.env.UD);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const ok=(c,m,x)=>console.log((c?'PASS ':'FAIL ')+m+(x!==undefined?' | '+JSON.stringify(x):''));
const until=async(f,ms=8000)=>{const t=Date.now();while(Date.now()-t<ms){try{if(await f())return 1}catch(e){}await sleep(60)}return 0};
const wins=f=>BrowserWindow.getAllWindows().filter(w=>!w.isDestroyed()&&(w.webContents.getURL()||'').includes(f));
const js=(w,s)=>w.webContents.executeJavaScript(s,true);const p2=n=>String(n).padStart(2,'0');
const now=new Date(),key=d=>`${d.getFullYear()}/${p2(d.getMonth()+1)}/${p2(d.getDate())}`,T=key(now);
let old=true,down=false,posts=[],rows=[],ledger=[{'收支':'支出','日期':T,'金額':'100','類別':'餐飲日用','項目':'早餐','付款方式':'現金'},{'收支':'收入','日期':T,'金額':'2500','類別':'其他','項目':'退款'}],delay=0;
E.net.fetch=async(u,o={})=>{
  if(!o.body)return new Response('類別,名稱,日期\r\n',{status:200});
  const b=JSON.parse(o.body);posts.push(b);if(down)throw new Error('net');if(delay)await sleep(delay);const R=x=>new Response(JSON.stringify(x),{status:200});
  if(b.token!==undefined){ if(b.token!=='假密碼')return R({ok:false,auth:false});
    if(b.action==='bootstrap')return R({ok:true,data:{settings:{expense:['餐飲日用','交通'],income:['薪資','其他'],payments:['現金','信用卡']},ledger,reminders:[]}});
    if(b.action==='saveLedger')ledger.push(b.item);return R({ok:true,data:{}})}
  if(b.pw!=='假密碼')return R({ok:false,err:'密碼錯誤'});
  if(old)return R({ok:true,items:[]}); // 還沒更新的雲端程式不認得待辦
  if(b.op==='tdls')return R({ok:true,td:1,rows});
  if(b.op==='tdsave'){const i=rows.findIndex(r=>r.id===b.row.id);if(i<0)rows.push(b.row);else rows[i]=b.row}if(b.op==='tddel')rows=rows.filter(r=>r.id!==b.id);
  return R({ok:true,td:1})};
const far=new Date(Date.now()+864e5),W=(id,t,a)=>`\t'${id}':{\n\t\t'C':{\n\t\t\t'title':'${t}',\n\t\t\t'issued':'${T} 08:00',\n\t\t\t'validto':'${key(far)} 23:00',\n\t\t\t'content':'x',\n\t\t\t'content_web':'一、概述\\n x\\n\\n二、特報區域\\n【黃色燈號】\\n${a}。\\n\\n三、注意'\n\t\t}\n\t}`;
let warnJs='var WarnContent = {\n'+[W('W25','陸上強風特報','新北市、澎湖縣'),W('W28','低溫特報','澎湖縣'),W('W26','豪雨特報','高雄市')].join(',\n')+'\n};',town='';
globalThis.fetch=async u=>{u=String(u);if(u.includes('warn'))return new Response(warnJs);if(u.includes('cwa.json')){const h=p2((now.getUTCHours()+8)%24)+':00',d=new Date(Date.now()+8*3600e3).toISOString().slice(0,10).replace(/-/g,'/'),o={};for(let i=1;i<7;i++){const w=[];for(let k=0;k<7;k++){const q=new Date(Date.now()+8*3600e3+k*864e5).toISOString().slice(0,10).replace(/-/g,'/');w.push({d:q,t:'06:00',lo:15,hi:18+i,p:20,wx:'多雲',wd:'東北風',bf:'6'})}o['100160'+i]={h:[{d,t:h,temp:15+i,at:12,wx:'陰',wd:'東北風',bf:'6',pop:10}],w}}return new Response(JSON.stringify(o))}throw new Error('x')};
const shot=async(w,n)=>{const i=await w.webContents.capturePage();fs.writeFileSync(path.join(OUT,n+'.png'),i.toPNG())};
app.whenReady().then(async()=>{try{
 if(process.platform!=='win32')E.safeStorage.setUsePlainTextEncryption(true);
 if(!await until(()=>wins('side.html').length,25000))throw new Error('沒有右側小工具');const w=wins('side.html')[0];await until(()=>js(w,"!!document.querySelector('.w-memo .wadd')&&!!document.querySelector('.wnow')"),15000);
 const q=s=>js(w,s),store=()=>q("Promise.all(['todos','notes','tdQ'].map(k=>sd.invoke('store:get',k)))"),txt=s=>q(`(document.querySelector(${JSON.stringify(s)})||{}).innerText||''`);
 const click=s=>q(`document.querySelector(${JSON.stringify(s)}).click()`);
 const type=async(card,t)=>{await click(card+' .wadd');await sleep(150);await q(`(()=>{const i=document.querySelector('${card} .tin');i.value=${JSON.stringify(t)};i.dispatchEvent(new Event('input'));document.querySelector('${card} .tok').click()})()`);await sleep(350)};
 const fill=async o=>{for(const[k,v]of Object.entries(o))await q(`(()=>{const e=document.querySelector('.sheet [name="${k}"]');e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('change'))})()`);await q("document.querySelector('.sheet form').requestSubmit()")};
 // 天氣
 ok(await until(async()=>/強風特報/.test(await txt('.w-weather'))),'澎湖的特報有顯示',await txt('.w-weather'));
 ok(!/豪雨/.test(await txt('.w-weather')),'別縣市的豪雨特報不顯示');ok(await q("getComputedStyle(document.querySelector('.wr-cold')).color")==='rgb(31, 111, 208)'&&await q("!!document.querySelector('.wr-cold svg')"),'低溫特報是羽絨衣圖示加藍字');
 ok((await q("[...document.querySelectorAll('.wsel option')].map(o=>o.textContent).join()"))==='馬公市,湖西鄉,白沙鄉,西嶼鄉,望安鄉,七美鄉','鄉市下拉六個');
 await q("(()=>{const s=document.querySelector('.wsel');s.value='七美';s.dispatchEvent(new Event('change'))})()");ok(await until(async()=>/21°/.test(await txt('.wtemp'))),'選七美鄉換成七美的天氣',await txt('.wtemp'));
 // 還沒連線
 ok(/本日支出 －/.test(await txt('.cmoney'))&&/本日收入 －/.test(await txt('.cmoney')),'沒連線時金額不亂寫',await txt('.cmoney'));
 await type('.w-todo','明天 9 點 寄報價');let [td]=await store();ok(td.length===1&&td[0].text==='寄報價'&&td[0].hasTime,'新增待辦，認得日期時間',td);ok(/只存在這台電腦/.test(await txt('.w-todo .tnote')),'沒連線時照實說只存本機');
 await type('.w-memo','買牛奶');await type('.w-memo','密碼 1234');await type('.w-memo','打電話給小明 0912345678');let n=(await store())[1];ok(n.length===3&&n.every(x=>!x.led),'一般隨記留在清單，號碼密碼不當記帳',n.map(x=>x.text));ok(posts.length===0,'沒連線時什麼都沒送出去',posts.length);
 await type('.w-memo','午餐 120');ok(await q("!!document.querySelector('.sheet input[type=password]')"),'打記帳但沒連線，請你輸入密碼');ok(/還沒記帳/.test(await txt('.w-memo')),'沒存進去就保留並寫原因');
 // 連線
 await fill({pw:'錯的'});ok(await until(async()=>/密碼不對/.test(await txt('.serr'))),'密碼不對會說',await txt('.serr'));
 await fill({pw:'假密碼'});ok(await until(async()=>!(await q("!!document.querySelector('.sheet')"))&&ledger.length===3),'連線後那筆直接記進收支',ledger[2]);
 ok(await until(async()=>!/午餐/.test(await txt('.w-memo .tlist'))&&/已記帳/.test(await txt('.w-memo .tnote'))),'記好後那則隨記自動刪掉',await txt('.w-memo .tnote'));
 ok(await until(async()=>/本日支出 \$220/.test(await txt('.cmoney'))&&/本日收入 \$2,500/.test(await txt('.cmoney'))),'本日支出與收入馬上更新',await txt('.cmoney'));
 ok(!fs.readFileSync(path.join(app.getPath('userData'),'desk.json'),'utf8').includes('假密碼'),'密碼在電腦裡是加密的');
 ok(await until(async()=>/雲端程式還沒更新/.test(await txt('.w-todo .tnote'))),'雲端程式沒更新時照實說',await txt('.w-todo .tnote'));
 ok(!posts.some(p=>p.op==='tdsave'),'舊雲端程式不送待辦');
 await q("[...document.querySelectorAll('.w-memo .trow')].find(r=>/買牛奶/.test(r.innerText)).querySelector('.tcl').click()");ok(await until(async()=>/更新後才能轉雲端/.test(await txt('.w-memo .tnote'))),'轉雲端沒成功會說');n=(await store())[1];ok(n.every(x=>!x.cloud),'沒轉成就還是本機');
 // 雲端程式更新後
 old=false;await type('.w-todo','買菜');ok(await until(()=>rows.length===2),'更新後待辦（含之前的）補傳到雲端',rows);
 await q("[...document.querySelectorAll('.w-memo .trow')].find(r=>/買牛奶/.test(r.innerText)).querySelector('.tcl').click()");ok(await until(()=>rows.some(r=>r.kind==='隨記'&&r.text==='買牛奶')),'隨記轉雲端');ok(await until(async()=>/已在雲端/.test(await txt('.w-memo .tlist'))),'轉好顯示已在雲端');
 ok(!JSON.stringify(rows).includes('1234'),'沒按轉雲端的隨記不會上傳');
 // 修改、完成、刪除
 await q("[...document.querySelectorAll('.w-todo .trow')].find(r=>/買菜/.test(r.innerText)).querySelector('.tmod').click()");await sleep(150);await q("(()=>{document.querySelector('.w-todo .tin').value='買菜和水果';document.querySelector('.w-todo .tok').click()})()");ok(await until(()=>rows.some(r=>r.text==='買菜和水果')),'修改待辦，雲端跟著改');
 await q("[...document.querySelectorAll('.w-todo .trow')].find(r=>/寄報價/.test(r.innerText)).querySelector('.tmod').click()");await sleep(150);const ed=await q("document.querySelector('.w-todo .tin').value");await q("document.querySelector('.w-todo .tok').click()");await sleep(400);td=(await store())[0].find(t=>/寄報價/.test(t.text));ok(td&&td.text==='寄報價'&&td.hasTime&&new Date(td.at).getHours()===9,'修改時原本的日期時間不會跑掉',[ed,td]);
 await shot(w,'six');
 await q("[...document.querySelectorAll('.w-todo .trow')].find(r=>/買菜/.test(r.innerText)).querySelector('.tbox').click()");ok(await until(()=>rows.some(r=>r.text==='買菜和水果'&&r.done)),'勾完成，雲端跟著改');
 await q("[...document.querySelectorAll('.w-todo .trow')].find(r=>/寄報價/.test(r.innerText)).querySelector('.trm').click()");ok(await until(()=>!rows.some(r=>/寄報價/.test(r.text))),'刪除待辦，雲端跟著刪');
 rows.push({id:'cloudnew1',kind:'待辦',text:'別台電腦加的',date:T,time:'',done:false,created:''});await type('.w-todo','倒垃圾');ok(await until(async()=>/別台電腦加的/.test(await txt('.w-todo'))),'雲端多的待辦會出現');
 // 斷線
 down=true;await type('.w-todo','斷線時加的');ok(await until(async()=>/先存在這台電腦/.test(await txt('.w-todo .tnote'))),'斷線照實說',await txt('.w-todo .tnote'));
 await type('.w-memo','晚餐 200');ok(await until(async()=>/晚餐/.test(await txt('.w-memo .tlist'))&&/沒有回應/.test(await txt('.w-memo .tlist'))&&/再記一次/.test(await txt('.w-memo .tlist'))),'斷線時記帳那則保留',await txt('.w-memo .tlist'));
 down=false;await q("[...document.querySelectorAll('.w-memo .trow')].find(r=>/晚餐/.test(r.innerText)).querySelector('.tcl').click()");ok(await until(async()=>ledger.some(l=>l['項目']==='晚餐')&&!/晚餐/.test(await txt('.w-memo .tlist'))),'再記一次就存進去並刪掉');
 delay=900;await type('.w-memo','飲料 65');await q("(()=>{const b=[...document.querySelectorAll('.w-memo .tcl')].find(x=>/再記/.test(x.innerText));if(b){b.click();b.click()}})()");await sleep(2600);delay=0;ok(ledger.filter(l=>l['項目']==='飲料').length===1,'慢的時候連按不會重複記帳',ledger.length);
 await type('.w-memo','昨天加油 500 停車 40');ok(await until(()=>ledger.some(l=>l['金額']==='500')&&ledger.some(l=>l['金額']==='40')),'一次打兩筆都記',ledger.slice(-2));
 // 月曆點兩下
 const cell="[...document.querySelectorAll('.lcell')][14].click()";await q(cell);await sleep(150);await q(cell);await sleep(300);ok(/特殊日期[\s\S]*一般活動[\s\S]*重要資訊提醒[\s\S]*支出/.test(await txt('.sheet')),'日期點兩下出現選單',await txt('.sheet'));await shot(w,'menu');
 const D=`${now.getFullYear()}/${p2(now.getMonth()+1)}/15`;
 await click('[data-kind=special]');await sleep(300);await fill({'名稱':'回診'});ok(await until(()=>posts.some(p=>p.action==='addCalendarItem'&&p.kind==='special'&&p.item['名稱']==='回診'&&p.item['日期']===D)),'特殊日期送出正確');
 await until(async()=>!(await q("!!document.querySelector('.sheet')")));for(const[k,f,a]of[['activity',{'名稱':'聚餐','地點':'馬公'},'addCalendarItem'],['remind',{'標題':'繳費','類別':'繳費'},'saveReminder'],['expense',{'金額':'88','項目':'點心'},'saveLedger']]){await sleep(500);await q(cell);await sleep(150);await q(cell);await sleep(300);if(!await q("!!document.querySelector('.sheet')")){await q(cell);await sleep(100);await q(cell);await sleep(300)}await click(`[data-kind=${k}]`);await sleep(350);if(k==='remind')await shot(w,'remind');const c0=posts.length;await fill(f);ok(await until(()=>posts.slice(c0).some(p=>p.action===a&&Object.entries(f).every(([x,y])=>p.item[x]===y)&&(p.item['日期']||p.item['提醒日期'])===D)),k+' 送出正確',posts.slice(c0)[0]&&posts.slice(c0)[0].item);await until(async()=>!(await q("!!document.querySelector('.sheet')")))}
 // 標題點收入
 await q("document.querySelectorAll('.cm')[1].click()");await sleep(300);ok(await q("document.querySelector('.sheet [name=收支]').value")==='收入','點本日收入就記收入');await q("document.querySelector('.sheet form').requestSubmit()");await sleep(200);ok(/請輸入金額/.test(await txt('.serr')),'沒打金額會提醒');await shot(w,'money');
 await fill({'金額':'500','項目':'退款'});ok(await until(async()=>/\/15 支出 \$88/.test(await txt('.cmoney'))&&/\/15 收入 \$500/.test(await txt('.cmoney')))&&ledger.slice(-1)[0]['日期']===D,'點 15 日：標題顯示那天、也記到那天',await txt('.cmoney'));
 await q("document.querySelector('.ctoday').click()");ok(await until(async()=>/本日支出 /.test(await txt('.cmoney'))&&/本日收入 \$2,500/.test(await txt('.cmoney'))),'按今天回到本日金額',await txt('.cmoney'));
 await q("[...document.querySelectorAll('.lcell')][19].click()");ok(await until(async()=>/\/20 支出 \$0/.test(await txt('.cmoney'))&&/\/20 收入 \$0/.test(await txt('.cmoney'))),'點沒記帳的日期顯示 $0',await txt('.cmoney'));await q("document.querySelector('.ctoday').click()");await sleep(300);
 // 拉高
 for(const k of['todo','memo']){const r=await q(`(()=>{const g=document.querySelector('.w-${k} .grip');g.scrollIntoView({block:'center'});const b=g.getBoundingClientRect();return[b.x+b.width/2,b.y+b.height/2,g.parentNode.offsetHeight]})()`),s=t=>w.webContents.sendInputEvent({type:t[0],x:Math.round(r[0]),y:Math.round(r[1]+t[1]),button:'left',clickCount:1,modifiers:t[0]==='mouseMove'?['leftButtonDown']:[]});
  s(['mouseDown',0]);await sleep(60);for(const d of[20,50,80]){s(['mouseMove',d]);await sleep(60)}s(['mouseUp',80]);await sleep(300);const H=await q(`document.querySelector('.w-${k}').offsetHeight`);ok(H>r[2]+40,k+' 往下拖變高',[r[2],H]);if(k==='todo')await shot(w,'tall');
  await w.webContents.reload();await until(()=>js(w,`!!document.querySelector('.w-${k}.grown')`));await sleep(400);const H2=await q(`document.querySelector('.w-${k}').offsetHeight`);ok(H2===H,k+' 高度重開還在',[H,H2])}
 // 特報解除
 warnJs='var WarnContent = {};';require('../lib/warn').reset();await w.webContents.reload();await until(()=>js(w,"!!document.querySelector('.wnow')"));await sleep(500);ok(await q("!document.querySelector('.wwarn')"),'沒有特報就不顯示');
 ok(await q("(()=>{const o=[...document.querySelectorAll('.card')].filter(c=>c.scrollWidth>c.clientWidth+1).length;return o===0})()"),'文字沒有超出框框');
 ok(posts.filter(p=>p.action==='saveLedger').length===new Set(posts.filter(p=>p.action==='saveLedger').map(p=>JSON.stringify(p.item))).size+1,'收支沒有多送（只有斷線重記那筆送兩次）',posts.filter(p=>p.action==='saveLedger').map(p=>p.item['項目']+p.item['金額']));
}catch(e){console.log('FAIL 測試中斷',e.stack)}app.quit();setTimeout(()=>process.exit(0),8000)});
