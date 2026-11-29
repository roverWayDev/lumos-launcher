import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {onTick,reducedMotion,mulberry32} from '../engine';
// Библиотека ASCII-примитивов (Дополнение 3/4). Все анимации идут от общего тика движка;
// при reduced-motion каждый примитив показывает статичный вариант.

const SPIN_FRAMES='⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';
const SPIN_INTERVAL=83; // ~12 кадров/с

// Спиннер; при reduced-motion заменяется текстом.
export function Spinner({label='Загрузка…',className=''}:{label?:string;className?:string}){
 const [frame,update]=useState(0);
 useEffect(()=>{if(reducedMotion())return;
  const start=performance.now();let last=0;
  return onTick(t=>{if(t-last>SPIN_INTERVAL/1000){last=t;update(Math.floor((t*1000-start)/SPIN_INTERVAL))}});
 },[]);
 if(reducedMotion())return <span className={`ascii-spinner still ${className}`} role="status">{label}</span>;
 return <span className={`ascii-spinner ${className}`} role="status" aria-label={label}>{SPIN_FRAMES[frame%SPIN_FRAMES.length]}</span>;
}
// Шкала [▓▓▓░░░░░░░] 42% с плавной интерполяцией к значению.
export function AsciiProgress({value,width=18,showPercent=true,className='',label}:{value:number;width?:number;showPercent?:boolean;className?:string;label?:string}){
 const [shown,setShown]=useState(value);
 const target=useRef(value);target.current=Math.min(100,Math.max(0,value));
 useEffect(()=>{if(reducedMotion()){setShown(target.current);return}
  let last=0;
  return onTick(t=>{if(t-last<1/15)return;last=t;setShown(v=>{const next=v+(target.current-v)*.18;return Math.abs(target.current-next)<.4?target.current:next})});
 },[]);
 const filled=Math.round(shown/100*width);
 const bar='▓'.repeat(Math.min(width,Math.max(0,filled)))+'░'.repeat(Math.max(0,width-filled));
 return <span className={`ascii-progress ${className}`} role="progressbar" aria-label={label} aria-valuenow={Math.round(shown)} aria-valuemin={0} aria-valuemax={100}>
  <code>{bar}</code>{showPercent&&<span className="ascii-progress-value">{Math.round(shown)}%</span>}
 </span>;
}
// Печать текста по буквам; при reduced-motion текст появляется сразу.
export function Typewriter({text,speed=28,onDone,className=''}:{onDone?:()=>void;className?:string;text:string;speed?:number}){
 const [shown,setShown]=useState(reducedMotion()?text:'');
 const done=useRef(onDone);done.current=onDone;
 useEffect(()=>{
  if(reducedMotion()){setShown(text);done.current?.();return}
  setShown('');let pos=0;let last=0;
  const stop=onTick(t=>{if(t-last<speed/1000)return;last=t;pos++;
   if(pos>=text.length){setShown(text);done.current?.();stop()}else setShown(text.slice(0,pos))});
  return stop;
 },[text,speed]);
 return <span className={`ascii-typewriter ${className}`} aria-label={text}>{shown}</span>;
}
// Расшифровка текста из символов шума; при reduced-motion — сразу итог.
export function Scramble({to,duration=500,className='',active=true}:{to:string;duration?:number;className?:string;active?:boolean}){
 const GLYPHS='░▒▓#%&*+=';
 const [shown,setShown]=useState(()=>active?'':to);
 useEffect(()=>{
  if(!active||reducedMotion()){setShown(to);return}
  const start=performance.now();let last=0;
  const stop=onTick(t=>{
   const elapsed=(t*1000-((start/1000)|0))%1; // тик в секундах
   void elapsed;
   if(t-last<1/30)return;last=t;
   const progress=Math.min(1,(performance.now()-start)/duration);
   if(progress>=1){setShown(to);stop();return}
   const reveal=Math.floor(progress*to.length);
   setShown(to.split('').map((ch,i)=>i<reveal||ch===' '?' ':GLYPHS[(Math.random()*GLYPHS.length)|0]).join(''));
  });
  return stop;
 },[to,duration,active]);
 return <span className={`ascii-scramble ${className}`} aria-label={to}>{shown||'\u00a0'}</span>;
}
// Рамка с заголовком; ширина считается по самой длинной строке.
export function AsciiBox({title,lines,children,className='',width}:{title?:string;lines?:string[];children?:ReactNode;className?:string;width?:number}){
 const inner=Math.max(width??0,title?.length??0,...(lines?.map(l=>l.length)??[0]));
 const top=title?`╭─ ${title} ${'─'.repeat(Math.max(0,inner-title.length-4))}╮`:`╭${'─'.repeat(inner+2)}╮`;
 const bottom=`╰${'─'.repeat(inner+2)}╯`;
 return <div className={`ascii-box ${className}`} role={title?'group':undefined} aria-label={title}>
  <pre aria-hidden="true">{[top,...(lines??[]).map(l=>`│ ${l.padEnd(inner)} │`),...(lines?.length?[bottom]:[])].join('\n')}</pre>
  {children}
 </div>;
}
// Идентикон 5x5 из хеша строки, зеркальный по вертикали, упаковка двух строк в символ ▀▄█.
export function Identicon({seed,size=5,className=''}:{seed:string;size?:number;className?:string}){
 const bits=useMemo(()=>{
  let h=2166136261;for(let i=0;i<seed.length;i++){h^=seed.charCodeAt(i);h=Math.imul(h,16777619)}
  const rng=mulberry32(h>>>0),half=Math.ceil(size/2),cells:Uint8Array=new Uint8Array(size*size);
  for(let y=0;y<size;y++)for(let x=0;x<=Math.floor((size-1)/2);x++){
   const on=rng()<.46;
   cells[y*size+x]=on?1:0;cells[y*size+(size-1-x)]=on?1:0;
  }
  return cells;
 },[seed,size]);
 // ▀ = верх есть, низ нет; ▄ = низ есть, верх нет; █ = оба; пробел = нет.
 const rows:string[]=[];
 for(let y=0;y<size;y+=2){
  let line='';
  for(let x=0;x<size;x++){
   const top=bits[y*size+x],bottom=y+1<size?bits[(y+1)*size+x]:0;
   line+=top&&bottom?'█':top?'▀':bottom?'▄':' ';
  }
  rows.push(line);
 }
 return <pre className={`ascii-identicon ${className}`} aria-label={`Идентикон ${seed}`} style={{fontSize:size*3.2}} aria-hidden="true">{rows.join('\n')}</pre>;
}
// Спарклайн из значений одной строкой.
export function Sparkline({values,className='',label}:{values:number[];className?:string;label?:string}){
 const chars='▁▂▃▄▅▆▇█';
 const line=useMemo(()=>{
  if(!values.length)return '';
  const max=Math.max(...values,1);
  return values.map(v=>chars[Math.min(chars.length-1,Math.floor(v/max*(chars.length-1)))]).join('');
 },[values]);
 return <span className={`ascii-sparkline ${className}`} aria-label={label??`График: ${values.join(', ')}`}>{line||'▁'.repeat(8)}</span>;
}
// Тепловая карта: матрица 0..1, строки слева — подписи.
export function Heatmap({matrix,labels,legend,className='',reveal=false}:{matrix:number[][];labels?:string[];legend?:string;className?:string;reveal?:boolean}){
 const LEVELS='·░▒▓█';
 const [columns,setColumns]=useState(reducedMotion()||!reveal?matrix[0]?.length??0:0);
 useEffect(()=>{if(!reveal||reducedMotion())return;
  const total=matrix[0]?.length??0;let last=0;
  const stop=onTick(t=>{if(t-last<1/12)return;last=t;
   setColumns(c=>{if(c>=total){stop();return c}return c+1})});
  return stop;
 },[reveal,matrix]);
 const rows=matrix.map((row,i)=>((labels?.[i]?labels[i].padEnd(3)+' ':'')+
  row.slice(0,columns).map(v=>LEVELS[Math.min(LEVELS.length-1,Math.max(0,Math.round(v*(LEVELS.length-1))))]).join('')));
 return <pre className={`ascii-heatmap ${className}`} aria-label={legend??'Тепловая карта активности'}>
  {rows.join('\n')}
  {legend&&`\n${legend}`}
 </pre>;
}
// Бегущая рамка вокруг содержимого: idle ─ │, dragover ━ ┃ с бегущим ▓.
export function MarchingBorder({active,children,className='',text}:{active:boolean;children:ReactNode;className?:string;text?:string}){
 return <div className={`ascii-marching ${active?'active':''} ${className}`} aria-hidden={active?'false':'true'}>
  <div className="ascii-marching-frame"/>
  <div className="ascii-marching-content">{children}</div>
  {text&&<p className="ascii-marching-text">{text}</p>}
 </div>;
}
// Индикатор пинга ▂▄▆█: пороги 50/100/150 мс.
export function PingBars({ms,className=''}:{ms:number|null;className?:string}){
 const bars=ms===null?0:ms<=50?4:ms<=100?3:ms<=150?2:1;
 const full=['▂','▄','▆','█'];
 const line=full.map((ch,i)=>i<bars?ch:'▁').join('');
 return <span className={`ascii-ping ${className}`} aria-label={ms===null?'Нет ответа':`Пинг ${Math.round(ms)} мс`} title={ms===null?'Нет ответа':`${Math.round(ms)} мс`}>{line}</span>;
}
// Крупные цифры 3x5 с мигающим двоеточием и вспышкой смены цифры.
const DIGITS:Record<string,string[]>={
 '0':['█▀█','█ █','█▄█'],'1':['▄█ ',' █ ','▄█▄'],'2':['█▀▀','▄▄█','█▄▄'],'3':['█▀▀',' ▄█','█▄▄'],
 '4':['█ █','▀▀█','  █'],'5':['█▀▀','▀▀█','▄▄█'],'6':['█▀▀','█▀█','█▄█'],'7':['█▀▀','  █','  █'],
 '8':['█▀█','█▀█','█▄█'],'9':['█▀█','▀▀█',' ▄█'],':':['  ',' ▄ ','  '],
};
export function BigDigits({seconds,paused=false,className=''}:{seconds:number;paused?:boolean;className?:string}){
 const total=Math.max(0,Math.floor(seconds));
 const hh=String(Math.floor(total/3600)).padStart(2,'0');
 const mm=String(Math.floor(total/60)%60).padStart(2,'0');
 const ss=String(total%60).padStart(2,'0');
 const [blink,setBlink]=useState(true);
 const prev=useRef(ss);
 const [flash,setFlash]=useState(false);
 useEffect(()=>{if(reducedMotion())return;
  let last=0;
  return onTick(t=>{if(t-last<1/12)return;
   const on=Math.floor(t*2)%2===0;
   setBlink(v=>v!==on?on:v);
   if(ss!==prev.current){prev.current=ss;setFlash(true);setTimeout(()=>setFlash(false),120)}
  });
 },[ss]);
 const group=(digits:string[])=>[0,1,2].map(r=>digits.map(d=>(DIGITS[d]||DIGITS['0'])[r]).join(' '));
 const colon=DIGITS[':'];
 const parts=[group([hh[0],hh[1]]),colon,group([mm[0],mm[1]]),(blink||reducedMotion())?colon:colon.map(r=>r.replace('▄',' ')),group([ss[0],ss[1]])];
 const lines=[0,1,2].map(r=>parts.map(p=>p[r]).join('   '));
 return <pre className={`ascii-bigdigits ${flash?'flash':''} ${paused?'paused':''} ${className}`} aria-label={`Сессия ${hh}:${mm}:${ss}`} aria-hidden="true">
  {lines.join('\n')}
 </pre>;
}
