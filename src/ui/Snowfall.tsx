import {useEffect,useRef} from 'react';

interface Flake{
 x:number;
 y:number;
 r:number;
 speed:number;
 drift:number;
 phase:number;
 alpha:number;
}

export function Snowfall({enabled,light}:{enabled:boolean;light:boolean}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  if(!enabled||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const canvas=ref.current;if(!canvas)return;
  const ctx=canvas.getContext('2d');if(!ctx)return;
  let raf=0,paused=document.hidden,w=0,h=0;
  const count=34;
  const flakes:Flake[]=[];
  const resize=()=>{
   const dpr=Math.min(window.devicePixelRatio||1,2);
   w=window.innerWidth;h=window.innerHeight;
   canvas.width=Math.floor(w*dpr);canvas.height=Math.floor(h*dpr);
   canvas.style.width=`${w}px`;canvas.style.height=`${h}px`;
   ctx.setTransform(dpr,0,0,dpr,0,0);
  };
  resize();
  for(let i=0;i<count;i++){
   flakes.push({
    x:Math.random()*w,
    y:Math.random()*h,
    r:1.1+Math.random()*1.7,
    speed:0.32+Math.random()*0.58,
    drift:0.18+Math.random()*0.28,
    phase:Math.random()*Math.PI*2,
    alpha:0.22+Math.random()*0.42,
   });
  }
  const onVis=()=>{paused=document.hidden;if(!paused&&!raf)raf=requestAnimationFrame(tick);};
  const tick=()=>{
   raf=0;
   if(paused)return;
   ctx.clearRect(0,0,w,h);
   const rgb=light?'110,136,168':'232,242,255';
   for(const f of flakes){
    f.y+=f.speed;
    f.phase+=0.012;
    f.x+=Math.sin(f.phase)*f.drift;
    if(f.y>h+6){f.y=-6;f.x=Math.random()*w;}
    if(f.x>w+6)f.x=-6;else if(f.x<-6)f.x=w+6;
    ctx.beginPath();
    ctx.arc(f.x,f.y,f.r,0,Math.PI*2);
    ctx.fillStyle=`rgba(${rgb},${f.alpha})`;
    ctx.fill();
   }
   raf=requestAnimationFrame(tick);
  };
  window.addEventListener('resize',resize);
  document.addEventListener('visibilitychange',onVis);
  raf=requestAnimationFrame(tick);
  return()=>{
   cancelAnimationFrame(raf);
   window.removeEventListener('resize',resize);
   document.removeEventListener('visibilitychange',onVis);
  };
 },[enabled,light]);

 if(!enabled)return null;
 return <canvas ref={ref} className="lumos-snowfall" aria-hidden="true"/>;
}
