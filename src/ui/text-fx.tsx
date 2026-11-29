import {useEffect,useRef,useState} from 'react';
// Лёгкие текстовые эффекты: «расшифровка» заголовков и печатающийся плейсхолдер.
const GLYPHS='▚▞▓▒░#/\\|·+*';
export function ScrambleText({text,active=true,className}:{text:string;active?:boolean;className?:string}){
 const [shown,setShown]=useState(()=>active?'':text);
 useEffect(()=>{
  if(!active){setShown(text);return}
  let progress=0,timer:ReturnType<typeof setInterval>|null=null;
  timer=setInterval(()=>{
   progress+=Math.max(1,Math.ceil(text.length/9));
   if(progress>=text.length){setShown(text);if(timer){clearInterval(timer);timer=null}}
   else setShown(text.split('').map((ch,i)=>i<progress||ch===' '?' ':GLYPHS[(Math.random()*GLYPHS.length)|0]).join(''));
  },28);
  return()=>{if(timer)clearInterval(timer)};
 },[text,active]);
 return <span className={className} aria-label={text}>{shown||'\u00a0'}</span>;
}
export function useTypingPlaceholder(phrases:string[],enabled:boolean,speed=70){
 const [text,setText]=useState(enabled?phrases[0]:'');
 const state=useRef({phrase:0,pos:phrases[0].length,deleting:false});
 useEffect(()=>{
  if(!enabled){setText('');return}
  state.current={phrase:0,pos:0,deleting:false};
  const timer=setInterval(()=>{
   const s=state.current,full=phrases[s.phrase];
   if(!s.deleting){
    s.pos++;
    if(s.pos>=full.length){s.pos=full.length;s.deleting=true;setText(full);return}
   }else{
    s.pos-=3;
    if(s.pos<=0){s.deleting=false;s.phrase=(s.phrase+1)%phrases.length;s.pos=0;}
   }
   setText(phrases[s.phrase].slice(0,Math.max(0,s.pos)));
  },speed);
  return()=>clearInterval(timer);
 },[enabled,speed]);
 return text;
}
