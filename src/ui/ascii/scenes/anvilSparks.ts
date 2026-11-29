import {type AsciiSceneDef,chars,density} from '../engine';
// Forge: наковальня и восходящие искры, редкая вспышка жара над наковальней.
export function anvilSparks():AsciiSceneDef{
 let cols=0,rows=0,t=0;
 let px!:Float64Array,py!:Float64Array,pvx!:Float64Array,pvy!:Float64Array,pl!:Float64Array,pk!:Uint8Array,live=0;
 return{
  id:'anvil-sparks',
  init(c,r,rng){
   cols=c;rows=r;t=0;
   const n=Math.max(5,Math.round(c*r*.05*density()));
   px=new Float64Array(n);py=new Float64Array(n);pvx=new Float64Array(n);pvy=new Float64Array(n);pl=new Float64Array(n);pk=new Uint8Array(n);live=n;
   for(let i=0;i<n;i++)reset(rng,i,true);
  },
  update(step,now){
   t=now;
   for(let i=0;i<px.length;i++){
    pvy[i]+=2.2*step;               // искры тормозят и падают
    px[i]+=pvx[i]*step;py[i]+=pvy[i]*step;
    if(py[i]>rows-2||px[i]<0||px[i]>=cols)reset(Math.random,i,false);
   }
  },
  render(grid,c,r){
   // Наковальня (сборка из строк; силуэт из █ и ▀/▄)
   const base=r-3,w=11,ax=Math.max(0,Math.round(c/2-w/2));
   const art=[' ▄▄███▄▄  ','▐█▀▀▀▀▀█▌ ','   ▐█▌    ',' ▄▄███▄▄  '];
   for(let y=0;y<art.length;y++){
    const gy=base+y;
    if(gy<0||gy>=r-1)continue;
    const row=art[y];
    for(let x=0;x<row.length;x++){const ch=row[x];if(ch!==' '&&ax+x<c)grid[gy][ax+x]=ch}
   }
   // Вспышка над наковальней
   if((t%3)<.14&&base-1>=0){const fog=chars('mid');for(let x=ax;x<Math.min(c,ax+w);x++)grid[base-1][x]=fog[x%fog.length]||'░'}
   // Искры
   const palette=chars('dot');
   for(let i=0;i<px.length;i++){
    const x=Math.round(px[i]),y=Math.round(py[i]);
    if(x<0||x>=c||y<0||y>=r-1)continue;
    grid[y][x]=pk[i]?'*':palette[(x+y)&(palette.length-1)]||'·';
   }
  },
 };
 function reset(rng:()=>number,i:number,anywhere:boolean){
  px[i]=Math.round(cols/2+(rng()-.5)*8);py[i]=rows-3;
  pvx[i]=(rng()-.5)*4;pvy[i]=-(1.5+rng()*2);pl[i]=0;pk[i]=rng()<.3?1:0;
  if(!anywhere&&rng()<.5)pl[i]=rng();
 }
}
