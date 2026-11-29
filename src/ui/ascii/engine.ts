// Единый движок ASCII-анимаций: один таймер на всё приложение, без аллокаций в кадре.
// Пауза: окно скрыто/свёрнуто/не в фокусе, нет видимых сцен, reduced-motion → статичный кадр.
export type AsciiCharset='dots'|'blocks'|'minimal';
export interface AsciiSceneDef{
 id:string;
 init(cols:number,rows:number,rng:()=>number):void;
 update(dt:number,t:number):void;
 render(grid:string[][],cols:number,rows:number):void;
}
export interface AsciiConfig{enabled:boolean;density:number;speed:number;fps:number;charset:AsciiCharset;onlyWhenFocused:boolean;scene:string|null}
// Наборы символов для «декоративных» знаков (снег, туман, искры). Формы (сосна, луна) остаются постоянными.
const CHARSETS:Record<AsciiCharset,Record<string,string>>={
 dots:{dot:'.·* ',mid:'·:+ ',dense:':*+ ',fog:' ',beam:'─'},
 blocks:{dot:'░▒▓ ',mid:'░▒ ',dense:'▒▓█ ',fog:'░',beam:'─'},
 minimal:{dot:'.   ',mid:'. · ',dense:'.·  ',fog:' ',beam:'·'},
};
let charset:AsciiCharset='dots';
export function chars(kind:'dot'|'mid'|'dense'|'fog'|'beam'):string{return CHARSETS[charset][kind]||'·'}
export function density():number{return cfg.density}
let cfg:AsciiConfig={enabled:true,density:.6,speed:1,fps:15,charset:'dots',onlyWhenFocused:true,scene:null};
export function asciiConfig():Readonly<AsciiConfig>{return cfg}
export function applyAsciiSettings(next:Partial<AsciiConfig>){cfg={...cfg,...next};cfg.density=Math.min(1,Math.max(.1,cfg.density));cfg.speed=Math.min(2,Math.max(.25,cfg.speed));cfg.fps=[10,15,30,45,60].includes(cfg.fps)?cfg.fps:30;if(cfg.charset!==charset){charset=cfg.charset;for(const s of slots)rebuild(s)}ensureLoop()}
export const reducedMotion=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export function mulberry32(seed:number){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
export interface SlotOptions{sceneId:string;cols:number;rows:number;cell?:number;seed?:number}
interface Slot{canvas:HTMLCanvasElement;ctx:CanvasRenderingContext2D;scene:AsciiSceneDef;cols:number;rows:number;cellW:number;cellH:number;grid:string[][];prev:(string|null)[][];visible:boolean;drawn:boolean;rng:()=>number;t:number}
const slots=new Set<Slot>();
const registry=new Map<string,()=>AsciiSceneDef>();
export function registerScene(scene:AsciiSceneDef){registry.set(scene.id,()=>scene)}
export function sceneFactory(id:string){return registry.get(id)}
let timer:ReturnType<typeof setTimeout>|null=null,last=0;
let focused=true;
function paused():boolean{
 if(!cfg.enabled||reducedMotion()||document.hidden||(slots.size===0&&tickers.size===0))return true;
 if(cfg.onlyWhenFocused&&!focused)return true;
 return false;
}
function active():Iterable<Slot>{const out:Slot[]=[];for(const s of slots)if(s.visible)out.push(s);return out}
function step(){
 timer=null;
 if(paused()){last=0;return}
 const now=performance.now();
 const dt=Math.min(.25,((now-last)||16.7)/1000);
 last=now;
 const speed=cfg.speed;
 for(const s of active()){
  s.scene.update(dt*speed,s.t+=dt*speed);
  s.scene.render(s.grid,s.cols,s.rows);
  drawSlot(s);
 }
 const t=now/1000;
 for(const ticker of tickers)ticker(t);
 ensureLoop();
}
// Подписки примитивов на общий тик: компоненты не создают собственных таймеров.
const tickers=new Set<(t:number)=>void>();
export function onTick(ticker:(t:number)=>void):()=>void{
 tickers.add(ticker);ensureLoop();
 return()=>{tickers.delete(ticker);if(!tickers.size&&!slots.size&&timer){clearTimeout(timer);timer=null;last=0}};
}
export function hasTickers():boolean{return tickers.size>0}

function ensureLoop(){
 if(timer)return;
 if(paused()){
  // Reduced-motion и паузы: один статичный кадр.
  for(const s of slots)if(s.visible&&!s.drawn)drawStatic(s);
  return;
 }
 if(!last)last=performance.now();
 timer=setTimeout(step,Math.max(16,1000/cfg.fps));
}
function drawStatic(s:Slot){
 s.scene.update(1/15,s.t);
 s.scene.render(s.grid,s.cols,s.rows);
 drawSlot(s,true);
 s.drawn=true;
}
function drawSlot(s:Slot,full=false){
 const{ctx,grid,prev,cols,rows,cellW,cellH}=s;
 const scale=cellW<=7?devicePixelRatio:Math.max(1,Math.min(2,devicePixelRatio));
 // Перерисовываем только изменившиеся ячейки.
 for(let y=0;y<rows;y++){
  const row=grid[y],prow=prev[y];
  for(let x=0;x<cols;x++){
   const ch=row[x],old=prow[x];
   if(!full&&old===ch)continue;
   const px=x*cellW,py=y*cellH;
   if(ch===' '||!ch){if(old&&old!==' '){ctx.clearRect(px,py,cellW,cellH);prow[x]=ch}continue}
   ctx.clearRect(px,py,cellW,cellH);
   ctx.fillText(ch,px+cellW/2,py+cellH*.78);
   prow[x]=ch;
  }
 }
}
function rebuild(s:Slot){
 const{cols,rows}=s;
 s.grid=Array.from({length:rows},()=>new Array<string>(cols).fill(' '));
 s.prev=Array.from({length:rows},()=>new Array<string|null>(cols).fill(null));
 s.scene.init(cols,rows,s.rng);
 s.t=0;s.drawn=false;
 ctxSetup(s);
 drawStatic(s);
}
function ctxSetup(s:Slot){
 const{ctx,canvas,cellW,cellH,cols,rows}=s;
 const dpr=Math.max(1,Math.min(2,devicePixelRatio||1));
 canvas.width=Math.max(1,Math.round(cols*cellW*dpr));
 canvas.height=Math.max(1,Math.round(rows*cellH*dpr));
 ctx.setTransform(dpr,0,0,dpr,0,0);
 ctx.textAlign='center';ctx.textBaseline='alphabetic';
 ctx.fillStyle=getComputedStyle(canvas).color||'currentColor';
 ctx.font=`${Math.round(cellH*.9)}px ui-monospace,'Cascadia Mono',Consolas,monospace`;
}
export function attach(canvas:HTMLCanvasElement,options:SlotOptions):()=>void{
 const cell=options.cell??8;
 const slot:Slot={canvas,ctx:canvas.getContext('2d')!,cols:options.cols,rows:options.rows,cellW:cell,cellH:cell*2,grid:[],prev:[],visible:true,drawn:false,rng:mulberry32(options.seed??(Math.random()*1e9)|0),t:0,scene:null!};
 const factory=registry.get(options.sceneId)||registry.get('default-noise');
 if(!factory)return()=>{};
 slot.scene=factory();
 rebuild(slot);
 slots.add(slot);
 ensureLoop();
 return()=>{slots.delete(slot);if(!slots.size&&timer){clearTimeout(timer);timer=null;last=0}};
}
// Компоненты с параметрическими сценами (куб, карта, небо) передают готовый объект сцены.
export function attachScene(canvas:HTMLCanvasElement,scene:AsciiSceneDef,cols:number,rows:number,cell=8):()=>void{
 const slot:Slot={canvas,ctx:canvas.getContext('2d')!,cols,rows,cellW:cell,cellH:cell*2,grid:[],prev:[],visible:true,drawn:false,rng:mulberry32((Math.random()*1e9)|0),t:0,scene};
 rebuild(slot);
 slots.add(slot);
 ensureLoop();
 return()=>{slots.delete(slot);if(!slots.size&&timer){clearTimeout(timer);timer=null;last=0}};
}
export function setVisible(canvas:HTMLCanvasElement,visible:boolean){for(const s of slots)if(s.canvas===canvas){s.visible=visible;s.drawn=false;if(visible)ensureLoop()}}
export function invalidateAll(){for(const s of slots){s.drawn=false;rebuild(s)}ensureLoop()}
// Фокус окна и видимость вкладки.
window.addEventListener('focus',()=>{focused=true;ensureLoop()});
window.addEventListener('blur',()=>{focused=false;ensureLoop()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)last=0;ensureLoop()});
try{matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',()=>invalidateAll())}catch{/* старые WebView */}
void (async()=>{try{const{getCurrentWindow}=await import('@tauri-apps/api/window');const w=getCurrentWindow();void w.onFocusChanged(e=>{focused=e.payload;ensureLoop()})}catch{/* браузерный просмотр */}})();
