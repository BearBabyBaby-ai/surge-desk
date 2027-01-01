// 另開程序操作滑鼠，避免拖曳時主程式的計時器被視窗移動卡住。node mouse.js x y X Y（實際像素）
const k=require('koffi'),u=k.load('user32.dll');u.func('bool __stdcall SetProcessDPIAware()')();
const SC=u.func('bool __stdcall SetCursorPos(int x,int y)'),ME=u.func('void __stdcall mouse_event(uint f,uint x,uint y,uint d,uintptr e)'),s=ms=>new Promise(r=>setTimeout(r,ms));
k.struct('PT',{x:'long',y:'long'});const WP=u.func('intptr __stdcall WindowFromPoint(PT p)'),GA=u.func('intptr __stdcall GetAncestor(intptr h,uint f)'),GC=u.func('int __stdcall GetClassNameW(intptr h,_Out_ uint16_t *b,int n)'),GT=u.func('int __stdcall GetWindowTextW(intptr h,_Out_ uint16_t *b,int n)');
const txt=(F,h)=>{const b=new Uint16Array(200),n=F(h,b,200);return String.fromCharCode(...b.slice(0,n))};
const [x,y,X,Y]=process.argv.slice(2).map(Number);const to=(a,b)=>{SC(Math.round(a),Math.round(b));ME(1,0,0,0,0)};
const under=()=>GA(WP({x:Math.round(x),y:Math.round(y)}),2);
(async()=>{to(x,y);await s(300);let h=under();if(txt(GC,h)==='#32770'){console.log('關掉測試機的系統提示',txt(GT,h));u.func('bool __stdcall PostMessageW(intptr h,uint m,uintptr w,intptr l)')(h,0x10,0,0);await s(700);h=under()}if(txt(GC,h).startsWith('CASCADIA')||txt(GC,h)==='ConsoleWindowClass'){console.log('縮小測試機的黑視窗');u.func('bool __stdcall ShowWindow(intptr h,int n)')(h,6);await s(900);h=under()}console.log('UNDER',txt(GC,h),'/',txt(GT,h));ME(2,0,0,0,0);await s(200);for(let i=1;i<=25;i++){to(x+(X-x)*i/25,y+(Y-y)*i/25);await s(25)}await s(300);ME(4,0,0,0,0)})();
