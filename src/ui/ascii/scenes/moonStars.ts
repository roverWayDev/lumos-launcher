import {type AsciiSceneDef,chars,density} from '../engine';
// Vanilla: серп луны (ячейка ~вдвое выше ширины), медленное покачивание, мерцающие звёзды.
export function moonStars():AsciiSceneDef{
 let cols=0,rows=0,t=0;
 let sx!:Float64Array,sy!:Float64Array,sp!:Float64Array,sb!:Uint8Array;
 return{
  id:'moon-stars',
  init(c,r,rng){
   cols=c;rows=r;t=0;
   const n=Math.max(3,Math.round(c*r*.035*density()));
   sx=new Float64Array(n);sy=new Float64Array(n);sp=new Float64Array(n);sb=new Uint8Array(n);
   for(let i=0;i<n;i++){sx[i]=rng()*c;sy[i]=rng()*(r-2);sp[i]=rng()*6.28;sb[i]=rng()<.3?1:0}
  },
  update(step,now){t=now},
  render(grid,c,r){
   // Звёзды
   const palette=chars('dot');
   for(let i=0;i<sx.length;i++){
    const tw=Math.sin(t*1.8+sp[i]);
    if(tw<-.1&&!sb[i])continue;
    const x=Math.round(sx[i]),y=Math.round(sy[i]);
    if(x<0||x>=c||y<0||y>=r-2)continue;
    grid[y][x]=tw>.5?'+':sb[i]?'*':palette[Math.round(sp[i]*7)&(palette.length-1)]||'·';
   }
   // Серп: внешний диск минус смещённый внутренний; y-шаг сжат вдвое (aspect≈0.5).
   const cx=Math.round(c*.52),cy=Math.round(r*.42)+Math.round(Math.sin(t*.4)*1.2);
   const rad=Math.min(r*.44,c*.3);
   const offset=Math.max(rad*.45,1.4);
   for(let y=0;y<r-1;y++)for(let x=0;x<c;x++){
    const dx=(x-cx)/rad,dy=(y-cy)/(rad*2);
    const d1=dx*dx+dy*dy;
    if(d1>1)continue;
    const px=x-offset,dy2=(y-cy)/(rad*2);
    const d2=(px-cx)/rad*((px-cx)/rad)+dy2*dy2;
    if(d2<=1)continue;
    grid[y][x]=d1>.72?'▒':'▓';
   }
  },
 };
}
