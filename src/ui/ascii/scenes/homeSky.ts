import {type AsciiSceneDef,chars} from '../engine';

// Полноширинная живая ASCII-сцена главной: рассвет / день / ночь + мягкий режим «В игре».
export function homeSky(playing:boolean):AsciiSceneDef{
 let cols=0,rows=0,t=0;
 let sx!:Float64Array,sy!:Float64Array,sp!:Float64Array;
 return{
  id:playing?'home-playing':'home-sky',
  init(c,r,rng){
   cols=c;rows=r;t=0;
   const n=Math.max(14,Math.round(c*r*0.045));
   sx=new Float64Array(n);sy=new Float64Array(n);sp=new Float64Array(n);
   for(let i=0;i<n;i++){sx[i]=rng()*c;sy[i]=rng()*Math.max(1,r-2);sp[i]=rng()*6.28;}
  },
  update(_dt,now){t=now},
  render(grid,c,r){
   for(let y=0;y<r;y++)for(let x=0;x<c;x++)grid[y][x]=' ';
   const dot=chars('dot'),mid=chars('mid');

   // Мягкие холмы на горизонте по всей ширине, чтобы сцена заполняла всю карточку.
   const hill=(x:number,shift:number)=>Math.floor(r-1-(Math.sin((x+shift)*0.11)+Math.cos((x-shift)*0.055))*0.85);

   if(playing){
    // Игровой режим: полярное сияние и волны маяка по всей ширине.
    const cx=c*0.5,cy=r*0.45;
    for(let i=0;i<sx.length;i++){
     const tw=Math.sin(t*2.6+sp[i]);
     if(tw>0.35){
      const x=Math.round((sx[i]+t*1.2)%c),y=Math.round(sy[i]);
      if(y>=0&&y<r-1)grid[y][x]=tw>0.82?'✦':'·';
     }
    }
    for(let y=0;y<r-1;y++)for(let x=0;x<c;x++){
     const aurora=Math.sin(x*0.09-t*1.6)+Math.cos(x*0.04+y*0.7+t*1.1);
     const d=Math.hypot((x-cx)*0.45,y-cy);
     const wave=Math.sin(d*1.0-t*3.2);
     if(d<1.6){grid[y][x]=Math.sin(t*3)>0?'✦':'◈';}
     else if(d<14&&wave>0.72){grid[y][x]=mid[0]||'·';}
     else if(aurora>1.48){grid[y][x]=dot[0]||'.';}
    }
    for(let x=0;x<c;x++){
     const hy=Math.max(r-2,hill(x,t*2.2));
     if(hy<r)grid[hy][x]=(x+Math.floor(t*4))%6===0?'✦':'─';
    }
    return;
   }

   const hour=new Date().getHours();
   const phase=hour>=5&&hour<10?'dawn':hour>=10&&hour<18?'day':'night';

   if(phase==='night'){
    for(let i=0;i<sx.length;i++){
     const tw=Math.sin(t*2.0+sp[i]);
     if(tw<-0.2)continue;
     const x=Math.round(sx[i]),y=Math.round(sy[i]);
     if(x>=0&&x<c&&y>=0&&y<r-2)grid[y][x]=tw>0.7?'✦':tw>0.25?'+':(dot[i%dot.length]||'·');
    }
    // Падающая звезда раз в ~7 секунд.
    const cycle=t%7;
    if(cycle<1.3){
     const mx=Math.floor(c*0.18+cycle*c*0.42),my=Math.floor(cycle*2.2);
     if(mx>=2&&mx<c&&my>=0&&my<r-2){grid[my][mx]='✦';grid[my][mx-1]='─';grid[my][mx-2]='·';}
    }
    const moonX=Math.round(c*0.84),moonY=Math.round(r*0.33+Math.sin(t*0.6)*0.4);
    for(let dy=-2;dy<=2;dy++)for(let dx=-3;dx<=3;dx++){
     const d1=(dx*dx)/9+(dy*dy)/4,d2=((dx-1.4)*(dx-1.4))/9+(dy*dy)/4;
     if(d1<=1&&d2>0.9){
      const x=moonX+dx,y=moonY+dy;
      if(x>=0&&x<c&&y>=0&&y<r-1)grid[y][x]=d1>0.7?'▒':'▓';
     }
    }
    for(let x=0;x<c;x++){const y=Math.max(r-2,hill(x,0));if(y<r)grid[y][x]='·';}
   }else if(phase==='dawn'){
    const syPos=r-2.1-Math.sin(t*0.5)*0.3,sxPos=Math.round(c*0.5);
    for(let y=0;y<r-1;y++)for(let x=0;x<c;x++){
     const d=Math.hypot((x-sxPos)*0.45,y-syPos);
     if(d<2.2)grid[y][x]='☀';
     else if(d<5.2&&((x+y+Math.floor(t*2))%2===0))grid[y][x]='·';
     else if(Math.sin(x*0.14+t*0.7)+Math.cos(y*1.2)>1.35)grid[y][x]=mid[0]||'░';
    }
    for(let x=0;x<c;x++){const y=Math.max(r-2,hill(x,1));if(y<r)grid[y][x]='─';}
   }else{
    const sunX=Math.round(c*0.84),sunY=2;
    for(let dy=-1;dy<=1;dy++)for(let dx=-2;dx<=2;dx++){
     if(Math.abs(dx)+Math.abs(dy)<=2){
      const x=sunX+dx,y=sunY+dy;
      if(x>=0&&x<c&&y>=0&&y<r-1)grid[y][x]=dx===0&&dy===0?'☀':'·';
     }
    }
    const shift=t*2.4;
    for(let ci=0;ci<4;ci++){
     const cx=Math.floor((ci*(c/4)+shift)%c),cy=1+(ci%2)*2;
     const cloud='░▒▓▓▒░';
     for(let k=0;k<cloud.length;k++){
      const x=(cx+k)%c;
      if(cy<r-2)grid[cy][x]=cloud[k];
     }
    }
    for(let x=0;x<c;x++){const y=Math.max(r-2,hill(x,0.5));if(y<r)grid[y][x]='·';}
   }
  }
 };
}
