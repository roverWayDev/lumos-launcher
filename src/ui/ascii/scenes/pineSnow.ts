import {type AsciiSceneDef,chars,density} from '../engine';
// Fabric: сосна, верх качается сильнее низа, падающий снег с дрейфом, земля ▁.
export function pineSnow():AsciiSceneDef{
 let cols=0,rows=0,t=0,treeH=0;
 let fx!:Float64Array,fy!:Float64Array,fv!:Float64Array,fd!:Float64Array,fh!:Uint8Array,fs!:Float64Array;
 const spawn=(rng:()=>number,i:number,anywhere:boolean)=>{
  fx[i]=Math.round(rng()*cols*.9+cols*.05);
  if(anywhere)fy[i]=rng()*rows;else{fy[i]=-1;fx[i]=fs[i];}
  fv[i]=.5+rng()*1.1;fd[i]=rng()-.5;fh[i]=rng()<.22?1:0;
 };
 return{
  id:'pine-snow',
  init(c,r,rng){
   cols=c;rows=r;t=0;
   treeH=Math.min(r-3,Math.round(r*.55));
   const n=Math.max(4,Math.round(c*r*.045*density()));
   fx=new Float64Array(n);fy=new Float64Array(n);fv=new Float64Array(n);fd=new Float64Array(n);fh=new Uint8Array(n);fs=new Float64Array(n);
   for(let i=0;i<n;i++){fs[i]=Math.round(rng()*cols*.9+cols*.05);spawn(rng,i,true)}
  },
  update(step,now){
   t=now;
   for(let i=0;i<fx.length;i++){
    fy[i]+=fv[i]*step;
    fx[i]+=Math.sin(now*.7+fy[i]*.28)*fd[i]*step*2.2;
    if(fy[i]>=rows-2){
     const rng=Math.random;fs[i]=Math.round(rng()*cols*.9+cols*.05);
     fy[i]=-1;fx[i]=fs[i];fv[i]=.5+rng()*1.1;fd[i]=rng()-.5;fh[i]=rng()<.22?1:0;
    }
   }
  },
  render(grid,c,r){
   const ground=r-1;
   for(let x=0;x<c;x++)grid[ground][x]=x%3===0?'▁':'▂';
   // Сосна: амплитуда качания гаснет к корню.
   const cx=Math.floor(c*.6);
   for(let row=0;row<treeH;row++){
    const y=r-2-(treeH-1-row)+1;
    if(y<0||y>=ground)continue;
    const depth=(treeH-1-row)/(treeH-1);
    const sway=Math.round(Math.sin(t*1.15+row*.1)*1.6*(1-depth));
    const half=Math.max(1,Math.round(1+row*.85));
    for(let dx=-half;dx<=half;dx++){
     const x=cx+dx+sway;
     if(x<0||x>=c)continue;
     if(row===0)grid[y][x]='▲';
     else if(Math.abs(dx)===half)grid[y][x]=dx<0?'/':'\\';
     else if((x+row)%2===0)grid[y][x]='░';
     else grid[y][x]='▒';
    }
   }
   // Ствол [#]
   const ty=r-2;
   if(ty>0){if(cx-1>=0)grid[ty][cx-1]='[';if(cx<c)grid[ty][cx]='#';if(cx+1<c)grid[ty][cx+1]=']'}
   // Снег
   const palette=chars('dot');
   for(let i=0;i<fx.length;i++){
    const x=Math.round(fx[i]),y=Math.round(fy[i]);
    if(x<0||x>=c||y<0||y>=ground)continue;
    grid[y][x]=fh[i]?'*':palette[(Math.round(fx[i])+y)&(palette.length-1)]||'·';
   }
  },
 };
}
