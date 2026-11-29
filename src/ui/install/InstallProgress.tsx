import {useEffect,useRef,useState} from 'react';
import {useInstall,stageText} from './useInstall';
import {Icon} from '../../icons';
const SPINNER='⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';
const WIDTH=18;
// Строка вида [▓▓▓░░░░░░░] 42% ⠹ — плавная интерполяция к последнему значению.
export function InstallProgress({id,onCancel,onRetry}:{id:string;onCancel?:()=>void;onRetry?:()=>void}){
 const state=useInstall(id);
 const [shown,setShown]=useState(0);
 const [frame,setFrame]=useState(0);
 const raf=useRef(0);
 useEffect(()=>{ // интерполяция бара
  if(state.status!=='running'){setShown(state.status==='done'?100:0);return}
  let alive=true;
  const tick=()=>{
   if(!alive||document.hidden)return;
   setShown(v=>{
    const target=state.percent;
    const next=v+(target-v)*.18;
    return Math.abs(target-next)<.4?target:next;
   });
   raf.current=requestAnimationFrame(tick);
  };
  raf.current=requestAnimationFrame(tick);
  return()=>{alive=false;cancelAnimationFrame(raf.current)};
 },[state.status,state.percent]);
 useEffect(()=>{ // спиннер ~12 кадров/с
  if(state.status!=='running')return;
  const timer=setInterval(()=>setFrame(f=>f+1),83);
  return()=>clearInterval(timer);
 },[state.status]);
 if(state.status==='idle')return null;
 const filled=Math.round(shown/100*WIDTH);
 const bar='▓'.repeat(Math.min(WIDTH,Math.max(0,filled)))+'░'.repeat(Math.max(0,WIDTH-filled));
 if(state.status==='error'){
  return <div className="install-progress error" role="alert">
   <code>{bar}</code><span className="install-error-text">{state.message||'Не удалось установить'}</span>
   {onRetry&&<button type="button" className="text-button" onClick={onRetry}>Повторить</button>}
  </div>;
 }
 if(state.status==='done'){
  return <div className="install-progress done" role="status"><code>{bar}</code><span className="install-done-mark">✓</span><span>{stageText.Done}</span></div>;
 }
 return <div className="install-progress running" role="status">
  <code>{bar}</code>
  <span className="install-percent">{Math.round(shown)}%</span>
  <span className="install-spinner" aria-hidden="true">{SPINNER[frame%SPINNER.length]}</span>
  <span className="install-stage">{stageText[state.stage]}</span>
  {onCancel&&<button type="button" className="icon-button" aria-label="Отменить установку" title="Отменить установку" onClick={onCancel}><Icon name="close" size={15}/></button>}
 </div>;
}
