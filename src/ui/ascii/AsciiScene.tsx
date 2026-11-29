import {useEffect,useRef} from 'react';
import {attach,setVisible} from './engine';
import {registerAllScenes} from './registry';
registerAllScenes();
type Props={scene:string;cols:number;rows:number;className?:string;cell?:number;title?:string};
// Универсальный рендерер ASCII-сцены на canvas (DPR-aware), паузой управляет движок.
export function AsciiScene({scene,cols,rows,className='',cell=8,title}:Props){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const canvas=ref.current;
  if(!canvas)return;
  const detach=attach(canvas,{sceneId:scene,cols,rows,cell,seed:cols*7919+rows});
  const io=new IntersectionObserver(entries=>{for(const e of entries)setVisible(canvas,e.isIntersecting)},{rootMargin:'40px'});
  io.observe(canvas);
  return()=>{io.disconnect();detach()};
 },[scene,cols,rows,cell]);
 return <canvas ref={ref} className={`ascii-scene ${className}`} style={{width:cols*cell,height:rows*cell*2}} aria-hidden={title?undefined:true} role={title?'img':undefined} aria-label={title}/>;
}
