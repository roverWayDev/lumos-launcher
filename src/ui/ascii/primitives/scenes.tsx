import {useEffect,useRef} from 'react';
import {attachScene,type AsciiSceneDef,mulberry32,reducedMotion} from '../engine';
// Сценарные примитивы: AsciiCube (вращающийся блок), TerrainMap (карта по сиду), SkyScene (небо по времени).
// Все рисуются через общий движок (attachScene): пауза в фоне и reduced-motion — из ядра.
type Props={cols:number;rows:number;cell?:number;className?:string};

// Вращающийся блок с освещением: ортографическая проекция 8 вершин, яркость граней.
export function AsciiCube({cols=22,rows=11,cell=8,size=1,speed=.8,texture='grass',className='',title}:Props&{size?:number;speed?:number;texture?:'grass'|'plain';title?:string}){
 const canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const el=canvas.current;if(!el)return;
  let t=0;
  const scene:AsciiSceneDef={
   id:'ascii-cube',
   init(){},
   update(_dt,now){t=now},
   render(grid,cols,rows){
    const ry=t*speed,rx=t*speed*.6;
    const vertices=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
    const proj=vertices.map(([x,y,z])=>{
     const x1=x*Math.cos(ry)+z*Math.sin(ry),z1=-x*Math.sin(ry)+z*Math.cos(ry);
     const y1=y*Math.cos(rx)-z1*Math.sin(rx),z2=y*Math.sin(rx)+z1*Math.cos(rx);
     const scale=(cols/4.4)*size;
     return[cols/2+x1*scale,rows/2+y1*scale*.5,z2];
    });
    const faces=[
     {idx:[0,1,2,3],n:[0,0,-1],top:false},{idx:[4,5,6,7],n:[0,0,1],top:false},
     {idx:[0,1,5,4],n:[0,-1,0],top:false},{idx:[2,3,7,6],n:[0,1,0],top:true},
     {idx:[1,2,6,5],n:[1,0,0],top:false},{idx:[0,3,7,4],n:[-1,0,0],top:false},
    ];
    const SHADING='·░▒▓█';
    const visible=faces.map(f=>f.n[0]*Math.sin(ry)+f.n[2]*Math.cos(ry));
    const inside=(px:number,py:number,poly:number[][])=>{
     let inside=false;
     for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const xi=poly[i][0],yi=poly[i][1],xj=poly[j][0],yj=poly[j][1];
      if(((yi>py)!==(yj>py))&&(px<(xj-xi)*(py-yi)/(yj-yi)+xi))inside=!inside;
     }
     return inside;
    };
    faces.forEach((f,i)=>{
     if(visible[i]<0)return;
     const light=.45+.55*Math.max(0,(f.n[1]*-1*.8+(visible[i])*.45));
     const ch=SHADING[Math.min(4,Math.max(0,Math.round(light*4.2)))];
     const xs=f.idx.map(k=>proj[k]);
     const minX=Math.round(Math.min(...xs.map(p=>p[0]))),maxX=Math.round(Math.max(...xs.map(p=>p[0])));
     const minY=Math.round(Math.min(...xs.map(p=>p[1]))),maxY=Math.round(Math.max(...xs.map(p=>p[1])));
     for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
      if(x<0||x>=cols||y<0||y>=rows)continue;
      if(inside(x+.5,y+.5,xs))grid[y][x]=f.top&&texture==='grass'?(Math.round(x*7)%3===0?'▄':ch):ch;
     }
    });
   },
  };
  return attachScene(el,scene,cols,rows,cell);
 },[cols,rows,cell,size,speed,texture]);
 return <canvas ref={canvas} className={`ascii-scene ${className}`} style={{width:cols*cell,height:rows*cell*2}} aria-hidden={title?undefined:true} role={title?'img':undefined} aria-label={title}/>;
}
// Карта шума по сиду: value-noise со сглаживанием, 3 октавы, детерминированная.
export function terrainValue(seed:number,x:number,y:number,scale:number):number{
 const rng=(i:number,j:number)=>{
  let h=Math.imul(seed^(i*374761393),668265263)^Math.imul(j*2246822519,3266489917);
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h>>>0)%65536)/65536;
 };
 const xi=Math.floor(x/scale),yi=Math.floor(y/scale),xf=(x/scale)-xi,yf=(y/scale)-yi;
 const smooth=(v:number)=>v*v*(3-2*v);
 const u=smooth(xf),v=smooth(yf);
 const a=rng(xi,yi),b=rng(xi+1,yi),c=rng(xi,yi+1),d=rng(xi+1,yi+1);
 return a*(1-u)*(1-v)+b*u*(1-v)+c*(1-u)*v+d*u*v;
}
export function TerrainMap({cols=64,rows=18,cell=7,seed,scroll=false,className='',title}:Props&{seed:number;scroll?:boolean;title?:string}){
 const canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const el=canvas.current;if(!el)return;
  let offset=0;
  const scene:AsciiSceneDef={
   id:'terrain-map',
   init(){},
   update(dt){if(scroll&&!reducedMotion())offset+=dt*6},
   render(grid,cols,rows){
    for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
     const nx=x+offset,ny=y;
     const n=terrainValue(seed,nx,ny,22)*.55+terrainValue(seed,nx,ny,9)*.3+terrainValue(seed,nx,ny,4)*.15;
     let ch;
     if(n<.24)ch='≈';else if(n<.34)ch='~';else if(n<.40)ch='·';
     else if(n<.52)ch='░';else if(n<.64)ch='▒';else if(n<.76)ch='▓';
     else if(n<.86)ch='▲';else ch='*';
     grid[y][x]=ch;
    }
   },
  };
  return attachScene(el,scene,cols,rows,cell);
 },[seed,scroll,cols,rows,cell]);
 return <canvas ref={canvas} className={`ascii-scene ${className}`} style={{width:cols*cell,height:rows*cell*2}} aria-hidden={title?undefined:true} role={title?'img':undefined} aria-label={title??'Пример ландшафта'}/>;
}
// Небо по локальному времени: солнце/луна, звёзды, облака, силуэт холмов.
export function SkyScene({cols=58,rows=10,cell=8,className='',title}:Props&{title?:string}){
 const canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const el=canvas.current;if(!el)return;
  let t=0;
  const rng=mulberry32(77);
  const starX=new Float64Array(40),starY=new Float64Array(40),starP=new Float64Array(40);
  for(let i=0;i<40;i++){starX[i]=rng();starY[i]=rng()*.55;starP[i]=rng()*6.28}
  const scene:AsciiSceneDef={
   id:'sky-scene',
   init(){},
   update(_dt,now){t=now},
   render(grid,cols,rows){
    const now=new Date();
    const hour=now.getHours()+now.getMinutes()/60;
    const night=hour<6||hour>=20,twilight=(hour>=5&&hour<7.5)||(hour>=18&&hour<20);
    const dayProgress=night?(hour>=20?(hour-20)/10:(hour+4)/10):(hour-6)/14;
    const bodyX=Math.round(4+dayProgress*(cols-10));
    const bodyY=Math.max(0,Math.round(2.6+Math.sin(dayProgress*Math.PI)*-1.6));
    if(!night){
     if(bodyY>=0&&bodyY<rows){grid[bodyY][bodyX]='◉';if(bodyX>0)grid[bodyY][bodyX-1]='·';if(bodyX+1<cols)grid[bodyY][bodyX+1]='·'}
    }else{
     const cx=bodyX,cy=Math.max(1,Math.min(rows-4,2));
     for(let y=0;y<rows;y++)for(let x=Math.max(0,cx-2);x<=Math.min(cols-1,cx+2);x++){
      const dx=(x-cx)/2,dy=(y-cy);
      const d1=dx*dx+dy*dy*.35;
      if(d1<=1.1&&d1>.35)grid[y][x]='▒';else if(d1<=.35&&Math.abs(dx)>0.25)grid[y][x]='▓';
     }
    }
    if(night||twilight){
     const density=night?1:.4;
     for(let i=0;i<40;i++){
      if(starX[i]>density)continue;
      const x=Math.round(starX[i]/density*cols),y=Math.round(starY[i]*rows*.6);
      if(x<0||x>=cols||y<0||y>=rows)continue;
      const tw=Math.sin(t*1.5+starP[i]);
      if(tw>.1&&!grid[y][x].trim())grid[y][x]=tw>.7?'+':'·';
     }
    }
    for(let k=0;k<2;k++){
     const cx=((t*.8+k*cols*.45)%(cols+12))-6,cy=2+k*2;
     for(let d=-4;d<=4;d++){
      const x=Math.round(cx+d),h=Math.max(0,2-Math.abs(Math.abs(d)-2));
      for(let y=cy;y<cy+h&&y<rows;y++){
       if(x<0||x>=cols)continue;
       if(!grid[y][x].trim())grid[y][x]=Math.abs(d)===4?'░':k===0?'▒':'░';
      }
     }
    }
    if(twilight){for(let x=0;x<cols;x++){const y=rows-3;if(Math.sin(x*.4)>.3&&!grid[y][x].trim())grid[y][x]='░'}}
    const horizon=rows-2;
    for(let x=0;x<cols;x++){
     const h=Math.max(1,Math.min(2,Math.round((Math.sin(x*.18)+Math.sin(x*.07)*.6)*.9+1.4)));
     for(let y=horizon-h;y<rows;y++)if(y>=0&&y<rows&&y<=horizon)grid[y][x]=y===horizon?'▁':y===horizon-1?'▄':'▅';
    }
    for(let x=0;x<cols;x++)if(grid[horizon][x]===' ')grid[horizon][x]='▁';
   },
  };
  return attachScene(el,scene,cols,rows,cell);
 },[cols,rows,cell]);
 return <canvas ref={canvas} className={`ascii-scene ${className}`} style={{width:cols*cell,height:rows*cell*2}} aria-hidden={title?undefined:true} role={title?'img':undefined} aria-label={title??'Небо по локальному времени'}/>;
}
