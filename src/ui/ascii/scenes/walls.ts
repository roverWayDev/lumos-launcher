import {type AsciiSceneDef,density,mulberry32} from '../engine';
// Сцены обоев — точный порт заготовок пользователя (mockup-wallpapers.js):
// сетка 80×20 в макете, ячейка ~1×2 (dx сжат вдвое), звёзды/снег через сид.
const W0=80,H0=20;
interface StarField{sx:Float64Array;sy:Float64Array;ph:Float64Array}
function starField(count:number,seed:number):StarField{
 let s=seed;const rnd=()=>{s=(s*16807)%2147483647;return s/2147483647};
 const sx=new Float64Array(count),sy=new Float64Array(count),ph=new Float64Array(count);
 for(let i=0;i<count;i++){sx[i]=rnd()*W0;sy[i]=rnd()*H0*.75;ph[i]=rnd()*6}
 return{sx,sy,ph};
}
// drawStars из заготовки: k = звёзды * плотность, яркость по sin(t*2+p)
function drawStars(g:string[][],c:number,r:number,stars:StarField,t:number,n:number,seed:number){
 let s=seed;const rnd=()=>{s=(s*16807)%2147483647;return s/2147483647};
 const k=Math.floor(stars.sx.length*n*density());
 for(let i=0;i<k;i++){
  const x=Math.round(stars.sx[i]/W0*c),y=Math.round(stars.sy[i]/H0*r);
  if(x<0||x>=c||y<0||y>=r)continue;
  const v=Math.sin(t*2+stars.ph[i]);
  g[y][x]=v>.6?'*':v>0?'+':v>-.5?'.':' ';
  void rnd;
 }
}
function put(g:string[][],c:number,r:number,x:number,y:number,ch:string){
 x=Math.round(x);y=Math.round(y);
 if(x>=0&&x<c&&y>=0&&y<r)g[y][x]=ch;
}
function crescent(g:string[][],c:number,r:number,cx:number,cy:number){
 // из заготовки: диск r=4, вырез смещён на 3.2; координаты в базовой сетке 80×20
 const sx=c/W0,sy=r/H0;
 for(let y=0;y<r;y++)for(let x=0;x<c;x++){
  const bx=x/sx,by=y/sy;
  const dx=(bx-cx)*.5,dy=by-cy;
  const d=Math.hypot(dx,dy);
  const dB=Math.hypot((bx-cx-3.2)*.5,dy+.4);
  if(d<4&&dB>=3.5)g[y][x]=d>3.3?'▒':'▓';
 }
}
// Полярная звезда: ✦ с пульсирующими лучами (длина 11±3), короткие вертикальные.
export function polarStar():AsciiSceneDef{
 let cols=0,rows=0,t=0,stars:StarField|null=null;
 return{
  id:'polar-star',
  init(){cols=0;rows=0;stars=starField(70,7)},
  update(_s,now){t=now},
  render(g,c,r){
   if(stars)drawStars(g,c,r,stars,t,1,13);
   const cx=Math.round(c*.75),cy=Math.round(r*.35),sx=c/W0,sy=r/H0;
   const L=11+3*Math.sin(t*1.3),Lv=L/2.2;
   for(let i=1;i<=L*sx;i++){const ch=i<L*.55*sx?'─':'·';put(g,c,r,cx+i,cy,ch);put(g,c,r,cx-i,cy,ch)}
   for(let i=1;i<=Lv*sy;i++){const ch=i<Lv*.55?'│':'·';put(g,c,r,cx,cy+i,ch);put(g,c,r,cx,cy-i,ch)}
   put(g,c,r,cx,cy,'✦');
  },
 };
}
// Затмение: корона бежит по углу, диск пустой, искры вокруг.
export function eclipse():AsciiSceneDef{
 let cols=0,rows=0,t=0,stars:StarField|null=null;
 return{
  id:'eclipse',
  init(){stars=starField(70,7)},
  update(_s,now){t=now},
  render(g,c,r){
   if(stars)drawStars(g,c,r,stars,t,.8,17);
   const sx=c/W0,sy=r/H0;
   const cx=Math.round(58*sx),cy=Math.round(9*sy),rad=5.4;
   const ch=['░','▒','▓','█'];
   for(let y=0;y<r;y++)for(let x=0;x<c;x++){
    const bx=x/sx,by=y/sy;
    const dx=(bx-cx)*.5,dy=by-cy;
    const d=Math.hypot(dx,dy);
    if(d<rad-.8){g[y][x]=' '}
    else if(Math.abs(d-rad)<=.8){
     const ang=Math.atan2(dy,dx);
     const b=.5+.5*Math.sin(ang*2+t*1.2);
     g[y][x]=ch[Math.min(3,Math.floor(b*4))];
    }else if(d<rad+3.2){
     if(Math.random()<(1-(d-rad)/3.2)*.3*density())g[y][x]=Math.random()<.5?'·':'.';
    }
   }
  },
 };
}
// Серебряное озеро: серп, гряда ▂▃▄▅▆, вода ≈~/-, дорожка │ от луны.
export function silverLake():AsciiSceneDef{
 let cols=0,rows=0,t=0,stars:StarField|null=null;
 return{
  id:'silver-lake',
  init(){stars=starField(70,7)},
  update(_s,now){t=now},
  render(g,c,r){
   if(stars)drawStars(g,c,r,stars,t,.5,19);
   const sx=c/W0,sy=r/H0;
   const cx=Math.round(58*sx);
   crescent(g,c,r,cx,4*sy);
   const hy=Math.round(13*sy);
   for(let x=0;x<c;x++){
    const bx=x/sx;
    const h=Math.floor(2+1.5*Math.sin(bx*.12)+Math.sin(bx*.31));
    put(g,c,r,x,hy,'▂▃▄▅▆'[Math.max(0,Math.min(4,h))]);
   }
   for(let y=hy+1;y<r;y++)for(let x=0;x<c;x++){
    const bx=x/sx,by=y/sy;
    const v=Math.sin(bx*.35+t*1.2+by*.9);
    g[y][x]=v>.6?'≈':v>.1?'~':v>-.4?'-':' ';
   }
   for(let y=hy+1;y<r;y++)if(Math.sin(t*3+y*2)>-.2)put(g,c,r,cx+Math.sin(t+y)*.8,y,'│');
  },
 };
}
// Туманный рассвет: сосна с покачиванием, туман ░▒, снег.
export function mistyPine():AsciiSceneDef{
 let cols=0,rows=0,t=0;
 let fx!:Float64Array,fy!:Float64Array,fv!:Float64Array,fp!:Float64Array;
 return{
  id:'misty-pine',
  init(c,r,rng){
   cols=c;rows=r;t=0;
   const n=Math.max(10,Math.round(50*density()));
   fx=new Float64Array(n);fy=new Float64Array(n);fv=new Float64Array(n);fp=new Float64Array(n);
   for(let i=0;i<n;i++){fx[i]=rng()*c;fy[i]=rng()*r;fv[i]=.08+rng()*.15;fp[i]=rng()*6}
  },
  update(step,now){
   t=now;
   for(let i=0;i<fx.length;i++){
    fy[i]+=fv[i]*step*(rows/H0);
    if(fy[i]>=rows-1){fy[i]=0;fx[i]=Math.random()*cols}
   }
  },
  render(g,c,r){
   const sx=c/W0,sy=r/H0;
   // Туман: точные формулы заготовки
   const fy0=Math.round(13*sy);
   for(let y=fy0;y<r;y++)for(let x=0;x<c;x++){
    const bx=x/sx,by=y/sy;
    const n=Math.sin(bx*.12+t*.4+by*1.3)+Math.sin(bx*.05-t*.25);
    g[y][x]=n>1.3-density()*.6?'▒':n>.7-density()*.5?'░':' ';
   }
   // Снег
   for(let i=0;i<fx.length;i++){
    put(g,c,r,fx[i],fy[i],fv[i]>.17?'*':fv[i]>.12?'·':'.');
   }
   // Сосна: 12 рядов, покачивание (12-r)/12*2, ствол [#] и |||
   const cx=Math.round(60*sx),y0=0,rowsN=Math.max(4,Math.round(12*sy));
   for(let row=0;row<rowsN;row++){
    const half=Math.floor(row*.55*sx);
    const sway=Math.sin(t*1.1)*(rowsN-row)/rowsN*2;
    const dash=(row%2?'░':'▒').repeat(Math.max(1,Math.round(2*half-1)));
    const line=row===0?'▲':'/'+dash+'\\';
    for(let i=0;i<line.length;i++)put(g,c,r,cx-half+i+sway,y0+row,line[i]);
   }
   '[#]'.split('').forEach((ch,i)=>put(g,c,r,cx-1+i+Math.round(Math.sin(t*1.1)*0),y0+rowsN,ch));
   '|||'.split('').forEach((ch,i)=>put(g,c,r,cx-1+i,y0+rowsN+1,ch));
  },
 };
}
// Ночная тишина: редкие падающие звёзды и дымка из точек.
export function quietNight():AsciiSceneDef{
 let cols=0,rows=0,t=0,stars:StarField|null=null;
 return{
  id:'quiet-night',
  init(){stars=starField(70,11)},
  update(_s,now){t=now},
  render(grid,c,r){
   if(stars)drawStars(grid,c,r,stars,t,1,23);
   // Дымка
   for(let i=0;i<c;i++){
    const y=Math.round(r*.5+Math.sin(i*.3+t*.3)*2);
    if(y>=0&&y<r&&Math.sin(i*.5-t*.4)>.6&&!grid[y][i].trim())grid[y][i]='.';
   }
   // Падающая звезда раз в ~5с
   const period=5,phase=(t%period)/period;
   if(phase<.14){
    const prog=phase/.14,startX=Math.round(c*.15+((t/period|0)%3)*c*.2),startY=Math.round(r*.1);
    for(let k=0;k<5;k++){
     const x=Math.round(startX+prog*c*.5-k*1.5),y=Math.round(startY+prog*r*.5-k*.9);
     if(x>=0&&x<c&&y>=0&&y<r)grid[y][x]=k===0?'*':'·';
    }
   }
  },
 };
}
// Звёздный горизонт: звёзды разной яркости, редкий метеор.
export function starHorizon():AsciiSceneDef{
 let cols=0,rows=0,t=0,stars:StarField|null=null;
 return{
  id:'star-horizon',
  init(){stars=starField(70,3)},
  update(_s,now){t=now},
  render(grid,c,r){
   if(stars)drawStars(grid,c,r,stars,t,1,29);
   const period=6.5,phase=(t%period)/period;
   if(phase<.1){
    const prog=phase/.10,startX=c*.7,startY=r*.05;
    for(let k=0;k<7;k++){
     const x=Math.round(startX-prog*c*.45-k*1.2),y=Math.round(startY+prog*r*.55-k*.8);
     if(x>=0&&x<c&&y>=0&&y<r)grid[y][x]=k===0?'*':'·';
    }
   }
  },
 };
}
// Светлое озеро и Серебряный горизонт: дрейфующий туман, силуэты птиц вдали.
export function softDrift():AsciiSceneDef{
 let cols=0,rows=0,t=0,birdX!:Float64Array,birdY!:Float64Array,bv!:Float64Array,n=0;
 return{
  id:'soft-drift',
  init(c,r,rng){
   cols=c;rows=r;t=0;
   n=Math.max(1,Math.round(c*.02*density()*10)/2|0);
   birdX=new Float64Array(n);birdY=new Float64Array(n);bv=new Float64Array(n);
   for(let i=0;i<n;i++){birdX[i]=rng()*c;birdY[i]=r*(.12+rng()*.3);bv[i]=.25+rng()*.3}
  },
  update(step,now){
   t=now;
   for(let i=0;i<n;i++){birdX[i]+=bv[i]*step;if(birdX[i]>cols+3)birdX[i]=-2}
  },
  render(grid,c,r){
   // Дрейфующий туман
   for(let y=Math.round(r*.4);y<r;y++)for(let x=0;x<c;x++){
    const band=Math.sin(x*.14+t*.22+y*.7)+Math.sin(y*.9-t*.3);
    if(band>.9)grid[y][x]='░';
    else if(band>.3)grid[y][x]='.';
   }
   // Птицы
   for(let i=0;i<n;i++){
    const x=Math.round(birdX[i]),y=Math.round(birdY[i]+Math.sin(t*.9+i)*.6);
    if(x<0||x>=c-1||y<0||y>=r)continue;
    const flap=Math.sin(t*4+i*2)>.2;
    grid[y][x]=flap?'v':'-';
    if(x+1<c&&flap)grid[y][x+1]='v';
   }
  },
 };
}
