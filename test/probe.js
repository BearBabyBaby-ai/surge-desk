const S=require('../lib/shellview');const fs=require('fs'),path=require('path'),os=require('os');
const t=(n,f)=>{const a=Date.now();try{const r=f();console.log(n,Date.now()-a+'ms',JSON.stringify(r,(k,v)=>k==='data'||(v&&v.type==='Buffer')?'…':v));return r}catch(e){console.log(n,'ERR',e.message)}};
t('state',S.state);t('items',S.items);
t('hide',()=>S.setHidden(true));t('state',S.state);const i=t('items-hidden',S.items)||[];
t('hide2',()=>S.setHidden(true));t('show',()=>S.setHidden(false));t('state',S.state);
for(const p of [...i.slice(0,4).map(x=>x.path),process.env.SystemRoot,process.env.SystemRoot+'\\notepad.exe'])t('icon '+p,()=>{const r=S.icon(p,96);let n=0;for(let j=3;j<r.data.length;j+=4)if(r.data[j])n++;return{w:r.width,h:r.height,opaque:n}});
