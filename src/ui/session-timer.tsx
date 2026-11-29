import {useEffect,useState} from 'react';
import {onTick,reducedMotion} from './ascii/engine';
import {Spinner} from './ascii/primitives';
import {useSession} from './session';
import {tr,type Lang} from '../i18n';

function formatClock(seconds:number){
 const h=Math.floor(seconds/3600),m=Math.floor(seconds/60)%60,s=seconds%60;
 const pad=(n:number)=>String(n).padStart(2,'0');
 return h>0?`${h}:${pad(m)}:${pad(s)}`:`${pad(m)}:${pad(s)}`;
}

function formatDuration(seconds:number,lang:Lang){
 const h=Math.floor(seconds/3600),m=Math.floor(seconds/60)%60,s=seconds%60;
 if(lang==='en')return h>0?`${h}h ${m}m`:`${m}m ${s}s`;
 return h>0?`${h} ч ${m} мин`:`${m} мин ${s} с`;
}

export function SessionTimer({lang='ru'}:{lang?:Lang}){
 const {live,last}=useSession();
 const [now,setNow]=useState(()=>Date.now());
 useEffect(()=>{
  if(!live)return;
  let lastTick=0;
  return onTick(t=>{if(t-lastTick<1)return;lastTick=t;setNow(Date.now())});
 },[live]);
 if(!live&&!last)return null;
 if(live){
  const seconds=Math.max(0,Math.floor((now-live.startedAt)/1000));
  return <section className="home-session running" role="timer" aria-label={tr(lang,`Игра идёт ${formatDuration(seconds,lang)}`,`Playing ${formatDuration(seconds,lang)}`)}>
   <div className="session-pill">
    <Spinner label={tr(lang,'Игра идёт','Playing')}/>
    <code>{formatClock(seconds)}</code>
    <span>{tr(lang,'игровой сеанс','session live')}</span>
   </div>
  </section>;
 }
 return <section className="home-session ended" role="timer" aria-label={tr(lang,`Последняя сессия ${formatDuration(last!.seconds,lang)}`,`Last session ${formatDuration(last!.seconds,lang)}`)}>
  <p className="muted">{tr(lang,'Последняя сессия','Last session')}: {formatDuration(last!.seconds,lang)}{reducedMotion()?'':tr(lang,' · время записано локально',' · tracked locally')}</p>
 </section>;
}
