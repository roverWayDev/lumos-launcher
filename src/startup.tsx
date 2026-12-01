import {createPortal} from 'react-dom';
import {useEffect,useRef,useState} from 'react';
import {AsciiScene} from './ui/ascii/AsciiScene';
export function StartupScreen({ready,enabled,motion,onFinished,theme='dark'}:{ready:boolean;enabled:boolean;motion:boolean;onFinished:()=>void;theme?:string}){
 const started=useRef(performance.now()),done=useRef(onFinished);done.current=onFinished;
 const [leaving,setLeaving]=useState(false);
 const reduced=!motion||matchMedia('(prefers-reduced-motion: reduce)').matches;
 useEffect(()=>{
  if(!enabled){done.current();return}
  if(!ready)return;
  let finish:ReturnType<typeof setTimeout>;
  const begin=setTimeout(()=>{setLeaving(true);finish=setTimeout(()=>done.current(),reduced?0:180)},reduced?0:Math.max(0,400-(performance.now()-started.current)));
  return()=>{clearTimeout(begin);clearTimeout(finish)};
 },[ready,enabled,reduced]);
 useEffect(()=>{const previous=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=previous}},[]);
 if(!enabled)return null;
 return createPortal(<div className={`startup-screen startup-${theme==='light'?'light':'dark'} ${leaving?'startup-leaving':''} ${reduced?'startup-still':''}`} role="status" aria-live="polite" aria-busy={!ready}>
  <div className="startup-ascii-bg" aria-hidden="true"><AsciiScene scene="star-horizon" cols={72} rows={20} cell={9}/></div>
  <div className="startup-stars" aria-hidden="true">{Array.from({length:16},(_,i)=><i key={i} style={{left:`${(i*61)%96}%`,top:`${(i*37+9)%88}%`,animationDelay:`${(i*.7).toFixed(1)}s`,animationDuration:`${2.6+(i%5)*.9}s`}}/>)}</div>
  <div className="startup-card"><span className="startup-art" aria-hidden="true"/><img className="startup-logo" src="/brand/logo.png" alt="" draggable={false}/><h1>Lumos</h1><p>{ready?'Готово. Открываем лаунчер':'Подготавливаем сборки и настройки…'}</p><div className={`startup-meter ${ready?'is-ready':''}`} role="progressbar" aria-label="Подготовка лаунчера" aria-valuemin={0} aria-valuemax={1} aria-valuenow={ready?1:undefined}><span/></div><small>Minecraft · Java Edition</small></div>
 </div>,document.body);
}
