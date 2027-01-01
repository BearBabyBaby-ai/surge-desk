// 記帳判斷與金額計算：原樣取自熊寶WebOS（index.html），規則以 WebOS 為準，不要在這裡自己改。
// 例：午餐 120、昨天加油 500、12/10 薪水 30000
'use strict';
let FIN = null; // 收支資料（類別、付款方式、舊紀錄），只放記憶體
function clean(v){return String(v==null?'':v).replace(/<br\s*\/?>/gi,' ').replace(/\s+/g,' ').trim()}
function p2(n){return String(n).padStart(2,'0')}
var TZF=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function now(){var o={};TZF.formatToParts(new Date()).forEach(function(p){o[p.type]=p.value});
 var y=+o.year,m=+o.month,d=+o.day;return{y:y,m:m,d:d,h:+o.hour,mi:+o.minute,se:+o.second,key:y+'/'+p2(m)+'/'+p2(d),hm:p2(+o.hour)+':'+p2(+o.minute),wd:new Date(Date.UTC(y,m-1,d)).getUTCDay()}}
function wdOf(key){var a=key.split('/');return new Date(Date.UTC(+a[0],+a[1]-1,+a[2])).getUTCDay()}
function dk(y,m,d){var t=new Date(Date.UTC(y,m-1,d));return t.getUTCFullYear()+'/'+p2(t.getUTCMonth()+1)+'/'+p2(t.getUTCDate())}
function addDays(key,n){var a=key.split('/');return dk(+a[0],+a[1],+a[2]+n)}
function normDate(v){var m=String(v==null?'':v).match(/(\d{2,4})\s*[\/\-.年]\s*(\d{1,2})\s*[\/\-.月]\s*(\d{1,2})/);if(!m)return'';var y=+m[1];if(y<1000)y+=1911;return y+'/'+p2(+m[2])+'/'+p2(+m[3])}
var CN={'一':1,'二':2,'兩':2,'三':3,'四':4,'五':5,'六':6,'七':7,'日':0,'天':0};
var CNN={'一':1,'二':2,'兩':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10};
function nOf(v){v=String(v||'');if(/^\d+$/.test(v))return+v;if(v=='十')return 10;if(v.length==2&&v[0]=='十')return 10+(CNN[v[1]]||0);if(v.length==2&&v[1]=='十')return(CNN[v[0]]||0)*10;if(v.length==3&&v[1]=='十')return(CNN[v[0]]||0)*10+(CNN[v[2]]||0);return CNN[v]||0}
var RANGE_RE=/(?:(\d{4})\s*[\/.年]\s*)?(\d{1,2})\s*[\/月]\s*(\d{1,2})\s*[日號]?\s*(?:-|~|～|–|—|到|至)\s*(?:(?:(\d{4})\s*[\/.年]\s*)?(\d{1,2})\s*[\/月]\s*)?(\d{1,2})\s*[日號]?(?![\d\/:：])/;
function parseDate(q){var t=now(),k=null,rest=q,m,days=1;
 function cut(s){rest=rest.replace(s,' ')}
 function ok(y,mo,d){return mo>=1&&mo<=12&&d>=1&&d<=31&&dk(y,mo,d)==y+'/'+p2(mo)+'/'+p2(d)}
 function mEnd(y,mo){return new Date(Date.UTC(y,mo,0)).getUTCDate()}
 if((m=q.match(RANGE_RE))){var y1=m[1]?+m[1]:t.y,a1=+m[2],b1=+m[3],y2=m[4]?+m[4]:y1,a2=m[5]?+m[5]:a1,b2=+m[6];
  if(!ok(y1,a1,b1)||!ok(y2,a2,b2))return{bad:true,key:null,days:1,time:'',rest:q};
  k=dk(y1,a1,b1);var e=dk(y2,a2,b2);if(!m[4]&&e<k)e=dk(y2+1,a2,b2);
  if(!m[1]&&e<t.key){k=dk(y1+1,a1,b1);e=dk(y2+1,a2,b2)}
  days=Math.min(31,Math.round((Date.UTC(+e.slice(0,4),+e.slice(5,7)-1,+e.slice(8))-Date.UTC(+k.slice(0,4),+k.slice(5,7)-1,+k.slice(8)))/864e5)+1);cut(m[0])}
 else if((m=q.match(/(\d{4})\s*[\/\-.年]\s*(\d{1,2})\s*[\/\-.月]\s*(\d{1,2})\s*[日號]?/))){if(!ok(+m[1],+m[2],+m[3]))return{bad:true,key:null,days:1,time:'',rest:q};k=dk(+m[1],+m[2],+m[3]);cut(m[0])}
 else if((m=q.match(/(?<![\d\/])(\d{1,2})\s*[\/月]\s*(\d{1,2})\s*[日號]?(?![\d\/])/))){var y=t.y;if(!ok(y,+m[1],+m[2]))return{bad:true,key:null,days:1,time:'',rest:q};k=dk(y,+m[1],+m[2]);if(k<addDays(t.key,-31))k=dk(y+1,+m[1],+m[2]);cut(m[0])}
 else if((m=q.match(/(?:未來|接下來|之後|最近|近|這)\s*([0-9一二兩三四五六七八九十]{1,3})\s*(?:天|日)(?:內|之內|以內)?|([0-9一二兩三四五六七八九十]{1,3})\s*(?:天|日)(?:內|之內|以內)/))){k=t.key;days=Math.min(31,Math.max(1,nOf(m[1]||m[2])));cut(m[0])}
 else if((m=q.match(/(?:未來|接下來|這)?\s*(?:一|1)\s*(?:週|周|星期|個禮拜|禮拜)(?:內|之內|以內)/))){k=t.key;days=7;cut(m[0])}
 else if((m=q.match(/這兩天/))){k=t.key;days=2;cut(m[0])}
 else if((m=q.match(/這幾天|這幾日|這些天|近幾天|最近幾天|這陣子/))){k=t.key;days=3;cut(m[0])}
 else if((m=q.match(/前天/))){k=addDays(t.key,-2);cut(m[0])}
 else if((m=q.match(/大後天/))){k=addDays(t.key,3);cut(m[0])}
 else if((m=q.match(/後天/))){k=addDays(t.key,2);cut(m[0])}
 else if((m=q.match(/明[天日早晚]|明兒/))){k=addDays(t.key,1);cut(m[0])}
 else if((m=q.match(/昨[天日晚]/))){k=addDays(t.key,-1);cut(m[0])}
 else if((m=q.match(/今[天日晚早]|今兒|現在|目前|等一下|待會/))){k=t.key;cut(m[0])}
 else if((m=q.match(/(\d+|[一二兩三四五六七八九十])\s*天後/))){var n=/\d/.test(m[1])?+m[1]:'一二三四五六七八九十'.indexOf(m[1])+1;if(m[1]=='兩')n=2;k=addDays(t.key,n);cut(m[0])}
 else if((m=q.match(/(下下|下|這|本)?\s*(?:個)?(?:週|周|星期|禮拜)\s*([一二三四五六日天])/))){var w=CN[m[2]],cw=t.wd==0?7:t.wd,tw=w==0?7:w,off=tw-cw;
  if(m[1]=='下')off+=7;else if(m[1]=='下下')off+=14;else if(!m[1]&&off<0)off+=7;k=addDays(t.key,off);cut(m[0])}
 else if((m=q.match(/下\s*(?:個)?\s*(?:週末|周末)/))){var o3=t.wd==0?6:6-t.wd+7;k=addDays(t.key,o3);days=2;cut(m[0])}
 else if((m=q.match(/(這|本)?(?:週末|周末)/))){var o=6-t.wd;if(t.wd==0)o=-1;k=addDays(t.key,o);days=2;cut(m[0])}
 else if((m=q.match(/下(?:週|周|星期|禮拜)/))){var o2=(8-t.wd)%7||7;k=addDays(t.key,o2);days=7;cut(m[0])}
 else if((m=q.match(/(這|本)(?:週|周|星期|禮拜)/))){k=t.key;days=7-(t.wd==0?7:t.wd)+1;cut(m[0])}
 else if((m=q.match(/下(?:個)?月/))){var nm=t.m+1,ny=t.y;if(nm>12){nm=1;ny++}k=dk(ny,nm,1);days=new Date(ny,nm,0).getDate();cut(m[0])}
 else if((m=q.match(/(這|本)(?:個)?月/))){k=t.key;days=new Date(t.y,t.m,0).getDate()-t.d+1;cut(m[0])}
 else if((m=q.match(/(?:(\d{4})\s*年\s*)?(?<![\d\/個每])(\d{1,2}|十[一二]?|[一二三四五六七八九])\s*月\s*份?(?![\d曆])/))&&nOf(m[2])>=1&&nOf(m[2])<=12){var mo=nOf(m[2]),yy=m[1]?+m[1]:(mo<t.m?t.y+1:t.y);k=dk(yy,mo,1);days=mEnd(yy,mo);cut(m[0])}
 else if((m=q.match(/最近(?!的?\s*(?:7-?11|711|小七|超商|便利商店|加油站|店|廁所|停車場|景點|廟|美食|餐廳|早餐|午餐|晚餐|宵夜))的?|近期|近日|接下來|未來|往後|之後幾天/))){k=t.key;days=7;cut(m[0])}
 var tm='';if((m=rest.match(/(上午|早上|中午|下午|晚上)?\s*(\d{1,2})\s*[:：點]\s*(\d{1,2})?\s*分?|(上午|早上|中午|下午|晚上)\s*(\d{1,2})\s*點?/))){var ap=m[1]||m[4],hh=+(m[2]||m[5]),mi=+(m[3]||0);
  if(/下午|晚上/.test(ap||'')&&hh<12)hh+=12;if(hh<24&&mi<60){tm=p2(hh)+':'+p2(mi);rest=rest.replace(m[0],' ')}}
 return{key:k,days:days,time:tm,rest:rest}}
function isQuestion(q){return/[?？]|嗎|呢|什麼|甚麼|啥|哪|幾|有沒有|查|多少|怎麼|如何|推薦|介紹|是否|看看|顯示|列出/.test(q)}
var AIRC={AE:'華信',MDA:'華信',B7:'立榮',UIA:'立榮',DA:'德安',DAC:'德安'};
function flightCode(q){var m=String(q).toUpperCase().match(/(?:^|[^A-Z0-9])(MDA|UIA|DAC|AE|B7|DA)\s*-?\s*(\d{2,4})(?![\d:])/);if(m)return{air:AIRC[m[1]],no:m[2]};m=String(q).match(/(華信|立榮|德安)(?:航空)?\s*(?:的)?\s*(\d{2,4})(?![\d:]|\s*(?:元|塊))/);return m?{air:m[1],no:m[2]}:null}
var FOOD=/早餐|午餐|晚餐|早午餐|消夜|宵夜|點心|飲料|咖啡|奶茶|紅茶|便當|麵|飯|吃|雞排|鹹酥雞|炸物|小吃|冰|甜點|豆花|冰淇淋|雞肉串|炸粿|糕|火鍋|燒烤|海鮮|滷味|餅|粥|湯|漢堡|披薩|酒/,
 TRAFFIC=/計程車|車票|火車|高鐵|公車|客運|機票|船票|停車|悠遊卡|Icash/i,FEE=15;
var LED_UNIT_RE=/^\s*(?:公斤|公克|公升|毫升|公里|公尺|瓶(?!子|裝)|罐(?!頭|子|裝)|杯(?!子|架|麵)|個(?!人|性)|顆|粒|包(?!子|裝|含|車|場|廂|膜|餃|租|括|月|容)|盒(?!子|飯|裝)|箱(?!子)|袋(?!子|裝)|份(?!子)|張|片(?!子)|支(?!出|付|票|援|持)|隻(?!手)|條(?!碼|通|根|件)|件(?!事)|組(?!合|長)|套(?!餐|房)|種(?!子|類|植)|樣(?!品)|款(?!式|項)|次(?!數|要)|趟|斤|克|升(?!級)|人(?!員|參|蔘|份|民|頭)|位(?!置|子)|天(?!然|婦|使|堂|后|宮)|晚(?!餐|飯|上|會)|夜(?!市|宵|景|唱|店)|日(?!用|式|幣|本|報|記|出|落)|間(?!接)|台(?!灣|北|中|南|東|幣|電|鐵|啤|語|銀|大)|臺(?!灣|北|中|南|東|幣|電|鐵|語|銀|大)|輛|本(?!子|月|週|人|身|書)|雙(?!人|層|向|倍|色|子)|碗(?!粿|麵|公|盤)|盤(?!子)|串(?!燒)|打(?!折|包|工|卡|車|球|掃|扮|火|印|針|氣)|坪|樓(?!層|梯)|號(?!碼|稱)|點(?!心|數|餐|單|滴|子)|時(?!段|刻|尚|數)|分(?!期|店|機)|秒(?!殺)|月(?!餅|租|費|票|卡|子|結|繳)|年(?!費|糕|菜|貨|終|卡|度|紀|金)|歲(?!末)|度(?!假)|折|%|％|期(?!間|限|貨|款)|屆|週(?!末|年|報|邊)|周(?!末|年|邊|報)|頁|章(?!魚)|集(?!點|章|合)|部(?!分|門|落)|首(?!飾|爾|都)|站(?!票|牌)|米(?!飯|粉|糕|酒|漿|苔|其|果)|排(?!骨|隊|餐|氣)|格(?!子|紋)|層(?!樓)|倍|成(?!本|人|衣|績|功)|名(?!產|片|牌|單)|題|關(?!東|心|稅|鍵)|級(?!距)|代(?!購|訂|收|墊|買|辦|付|繳|表)|色(?!拉)|尺(?!寸)|[Kk][Gg]|[Mm][Ll]|[Ll](?![A-Za-z])|[Kk][Mm])/,
 LED_END=/\d\s*(?:萬|千)?\s*(?:塊錢|塊|元整|元|圓)?\s*(?:[+＋&＆]\s*)?$/;
function ledNorm(s){return String(s).replace(/[０-９]/g,function(c){return String.fromCharCode(c.charCodeAt(0)-65248)}).replace(/＄/g,'$').replace(/．/g,'.').replace(/(\d)[,，](?=\d{3}(?!\d))/g,'$1')}
function ledMask(s){var out='',dep=0,OP='(（[【「『',CL=')）]】」』';for(var i=0;i<s.length;i++){var c=s[i];if(OP.indexOf(c)>=0){dep++;out+='\u0001';continue}if(dep>0&&CL.indexOf(c)>=0){dep--;out+='\u0001';continue}out+=dep>0?'\u0001':c}return out}
function ledAmts(s){var M=ledMask(s),re=/(NT\$|\$)?(\s*)(\d+(?:\.\d+)?)(\s*)(萬|千)?(\s*)(塊錢|塊(?![一-鿿])|元整|元(?!宵|旦|首|素|件|氣|老)|圓(?!環|山|形|頂))?/g,m,R=[];
 while((m=re.exec(M))){var st=m.index+(m[1]||'').length+m[2].length,ne=st+m[3].length+(m[5]?m[4].length+1:0),en=m[7]?m.index+m[0].length:ne,i0=m[1]?m.index:st,
   pre=M.slice(0,i0),post=M.slice(ne);
  /* 跟英文字母、連字號、斜線、冒號、小數點、乘號黏在一起的（7-11、AE361、12/10、10:30、x2）不是金額 */
  if(/[A-Za-z\-\/:：.#×xX*＊]\s*$/.test(pre)&&!m[1])continue;
  if(!m[7]&&/^[A-Za-z\-\/:：]/.test(post))continue;
  if(/第\s*$/.test(pre))continue;
  if(!m[7]&&!m[1]&&LED_UNIT_RE.test(post))continue;
  R.push({i:i0,j:en,v:Number(m[3])*(m[5]=='萬'?10000:m[5]=='千'?1000:1),mk:!!(m[1]||m[5]||m[7]),kuai:m[7]=='塊'&&!m[1]&&!m[5],raw:m[3]})}
 return R}
function ledgerParse(q,P){if(!P||P.bad)return null;var body=ledNorm(P.rest).replace(/[。！!，,]/g,' ').replace(/\s+/g,' ').trim();if(!body)return null;
 var A=ledAmts(body);if(!A.length)return null;
 /* 「雞排2塊 120」：只有「N塊」標記、另外還有數字時，N塊是數量不是金額 */
 if(A.some(function(a){return a.kuai})&&A.some(function(a){return !a.mk})&&!A.some(function(a){return a.mk&&!a.kuai}))A=A.filter(function(a){return !a.kuai});var pick=null,mk=A.filter(function(a){return a.mk});
 if(mk.length==1)pick=mk[0];else if(mk.length>1)return null;
 else if(A.length==1)pick=A[0];
 else{var tail=A[A.length-1],head=A[0];if(!ledMask(body).slice(tail.j).trim())pick=tail;
  else if(/^\s*(?:(?:請)?(?:幫我)?(?:記帳|記一筆|記))?\s*(?:花了|花|付了|付)?\s*$/.test(body.slice(0,head.i)))pick=head;else return null}
 var amt=pick.v,item=(body.slice(0,pick.i).replace(/(?:總共|一共|共計|總計|合計|共)\s*$/,'')+' '+body.slice(pick.j)).replace(/\s+/g,' ').trim(),kind='',km=item.match(/^(收入|支出)\s*|\s*(收入|支出)$/);
 if(km){kind=km[1]||km[2];item=item.replace(km[0],' ').trim()}
 item=item.replace(/^(?:請)?(?:幫我|幫忙)?\s*(?:記帳|記一筆|記一下|記錄|記)\s*/,'').replace(/^(?:花了|花掉|花|付了|付)\s*/,'').replace(/^(?:還有|另外|加上|以及|和|跟|及|與)\s*/,'')
  .replace(/\s*(?:總共|一共|共計|總計|合計|共|花了|花掉|花|付了|付|是|要|算)\s*$/,'')
  .replace(/\s*([+＋、&＆()（）【】\[\]「」『』])\s*/g,'$1').replace(/\s+(?=和|跟|及|與)|(?<=和|跟|及|與)\s+/g,'').replace(/^[+＋、&＆\s]+|[+＋、&＆\s]+$/g,'').replace(/\s+/g,' ').trim();
 if(!item||!/[一-鿿]/.test(item)||/^\d+$/.test(item)||/[-:：\/]$/.test(item)||!(amt>0))return null;
 if(/^(?:19|20)\d{2}$/.test(pick.raw)&&!pick.mk&&/元宵|乞龜|澎湖|馬公|湖西|白沙|西嶼|望安|七美|活動|行程|煙火|花火|節|祭|年/.test(item))return null;
 var key=P.key||now().key;
 /* 記帳是記已發生的：沒寫年份的月日落在兩個月以後，當成去年（例：1/1 打「12/31 看電影 580」記 去年 12/31） */
 if(P.key&&!/(?:19|20)\d{2}\s*[\/\-.年]/.test(q)&&key>addDays(now().key,60))key=(+key.slice(0,4)-1)+key.slice(4);
 var x={key:key,item:item.replace(/消夜/g,'宵夜'),amt:amt};if(kind)x.kind=kind;return x}
function ledgerSegs(q){q=ledNorm(q);var M=ledMask(q),parts=[],st=0;
 for(var i=0;i<M.length;i++){var c=M[i];if(/[\n；;]/.test(c)){parts.push(q.slice(st,i));st=i+1}
  else if(/[，,、]/.test(c)&&ledAmts(q.slice(st,i)).length&&ledAmts(q.slice(i+1).split(/[\n；;，,、]/)[0]).length){parts.push(q.slice(st,i));st=i+1}}
 parts.push(q.slice(st));parts=parts.map(function(x){return x.trim()}).filter(Boolean);if(!parts.length)return null;
 var L=[],last=null;
 for(var p=0;p<parts.length;p++){var seg=parts[p],SM=ledMask(seg),cuts=[],re=/\d\s*(?:萬|千)?\s*(?:塊錢|塊(?![一-鿿])|元整|元(?!宵|旦)|圓)?\s*(?:[+＋&＆]\s*)?(?![萬千塊元圓])(?=[一-鿿$])/g,mm;
  while((mm=re.exec(SM))){var e=mm.index+mm[0].length;if(!LED_UNIT_RE.test(SM.slice(e)))cuts.push(e)}
  var pieces=[],from=0;
  for(var k=0;k<cuts.length;k++){var left=seg.slice(from,cuts[k]),right=seg.slice(cuts[k]),PL=parseDate(left),PR=parseDate(right);
   if(LED_END.test(left)&&!PL.time&&!PR.time&&ledgerParse(left,PL)&&ledgerParse(right,PR)){pieces.push(left);from=cuts[k]}}
  pieces.push(seg.slice(from));
  for(var j=0;j<pieces.length;j++){var P=parseDate(pieces[j]);if(P.time)return null;var x=ledgerParse(pieces[j],P);if(!x)return null;if(P.key)last=P.key;else if(last)x.key=last;L.push(x)}}
 return L.length?L:null}
function ledgerItems(L){var st=(FIN&&FIN.settings)||{},exp=st.expense||[],inc=st.income||[],pays=st.payments||[],led=(FIN&&FIN.ledger)||[],out=[];
 L.forEach(function(x){var item=x.item,amt=x.amt,key=x.key;
  if(/轉(?:出)?(?:到|為|成)?現金/.test(item)||/^代(?:訂|現金)/.test(item)){out.push({'收支':'支出','日期':key,'金額':String(amt),'類別':'其他','項目':item,'付款方式':'','備註':/^代/.test(item)?'手續費另記':''});
   /* 手續費另記一筆支出 15（從存款扣） */
   out.push({'收支':'支出','日期':key,'金額':String(FEE),'類別':'手續費','項目':'手續費','付款方式':'轉帳','備註':(/^代/.test(item)?item.match(/^代\S*/)[0]:'存款轉現金')+'手續費'});return}
  if(/轉郵局|現金轉存/.test(item)){out.push({'收支':'支出','日期':key,'金額':String(amt),'類別':'其他','項目':item,'付款方式':'現金','備註':'存郵局'+(amt-FEE)});return}
  var same=null;for(var i=led.length-1;i>=0;i--){if(String(led[i]['項目']||'').trim()===item&&String(led[i]['類別']||'').indexOf('旅遊支出')!==0){same=led[i];break}}
  var type='支出',cat='',pay='';
  if(same){type=same['收支']||'支出';cat=same['類別']||'';pay=same['付款方式']||''}
  else if(inc.indexOf(item)>=0||/薪水|薪資|獎金|收入|退款|退費|中獎|賺|入帳|紅包收/.test(item)){type='收入';cat=inc.indexOf(item)>=0?item:''}
  else if(exp.indexOf(item)>=0)cat=item;else if(FOOD.test(item))cat='餐飲日用';else if(/加油/.test(item))cat='加油';else if(TRAFFIC.test(item))cat='交通';
  /* 有講明收入或支出就照講的（舊紀錄同名項目仍沿用舊紀錄） */
  if(x.kind&&!same&&x.kind!==type){type=x.kind;cat=type==='收入'?(inc.indexOf(item)>=0?item:''):exp.indexOf(item)>=0?item:FOOD.test(item)?'餐飲日用':/加油/.test(item)?'加油':TRAFFIC.test(item)?'交通':''}
  var cats=type==='收入'?inc:exp;if(cats.length&&cats.indexOf(cat)<0)cat=cats.indexOf('其他')>=0?'其他':cats[0];if(!cat)cat=type==='收入'?'其他':'其他';
  if(!same)pay=type==='支出'&&(!pays.length||pays.indexOf('現金')>=0)?'現金':'';
  var fee=type!=='支出'?null:/刷卡/.test(item)?{pay:'信用卡',amt:Math.round(amt*0.03),note:'刷卡手續費3%'}:/轉帳/.test(item)?{pay:'轉帳',amt:FEE,note:'轉帳手續費'}:null;if(fee)pay=fee.pay;
  out.push({'收支':type,'日期':key,'金額':String(amt),'類別':cat,'項目':item,'付款方式':pay,'備註':''});
  if(fee&&fee.amt>0)out.push({'收支':'支出','日期':key,'金額':String(fee.amt),'類別':'手續費','項目':'手續費','付款方式':fee.pay,'備註':fee.note})});
 return out}
function isCashT(l){return/轉(?:出)?(?:到|為|成)?現金/.test(String(l['項目']||''))||(/^代(?:訂|現金)/.test(String(l['項目']||''))&&/手續費\s*\d+|手續費另記/.test(String(l['備註']||'')))}
function isUnpaid(l){return/還沒付|還沒扣款/.test(String(l['備註']||''))}
function isOpen(l){return l['收支']==='收入'&&/餘額/.test(String(l['項目']||''))}
function feeOf(l){var m=String(l['備註']||'').match(/手續費\s*(\d+)/);if(m)return+m[1];if(!isCashT(l))return 0;var n=String(l['項目']||'').match(/(\d+)/),t=numOf(l['金額']);if(n){var d=t-(+n[1]);if(d>0&&d<=100)return d}return 0}
function feeCovered(l){var d=normDate(l['日期']),led=fD().ledger||[],olds=led.filter(function(x){return isCashT(x)&&feeOf(x)&&normDate(x['日期'])===d}),idx=olds.indexOf(l),fees=led.filter(function(x){return isTFee(x)&&normDate(x['日期'])===d}).length;return idx>=0?idx<fees:fees>0}
function numOf(v){var n=Number(String(v==null?'':v).replace(/[,\s$元]/g,''));return isFinite(n)?n:0}
function ledAmt(l){if(String(l['備註']||'').indexOf(SUS)>=0||isUnpaid(l)||isOpen(l))return 0;if(isCashT(l)){var f=feeOf(l);return f&&!feeCovered(l)?f:0}return numOf(l['金額'])}
var SUS='此筆疑似已有手動輸入';
function fLed(){return(fD().ledger||[]).slice().sort(function(a,b){return String(normDate(b['日期'])).localeCompare(String(normDate(a['日期'])))})}
// ───── 以下是 Surge 桌面用的 ─────
const use = (data) => { FIN = data || null; };
// 打的字是不是記帳：是就回傳要存的項目，不是就回傳 null（判斷順序同 WebOS）
const segs = (q) => (!isQuestion(q) && !flightCode(q) ? ledgerSegs(q) : null);
// 某一天的支出、收入合計
function dayTotal(key) {
  let out = 0, inc = 0;
  for (const l of (FIN && FIN.ledger) || []) { if (normDate(l['日期']) !== key) continue; if (l['收支'] === '收入') inc += ledAmt(l); else out += ledAmt(l); }
  return { out, inc };
}
module.exports = { use, segs, items: ledgerItems, dayTotal, today: () => now().key };
