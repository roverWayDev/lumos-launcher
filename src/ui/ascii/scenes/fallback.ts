import {type AsciiSceneDef,chars,density} from '../engine';
// Fallback-сцены: лёгкий дрейфующий шум, рябь на карточке «Создать сборку», сова в шапке.
export function defaultNoise():AsciiSceneDef{
 let cols=0,rows=0,t=0,n=0;
 let px!:Float64Array,py!:Float64Array,pvx!:Float64Array,pvy!:Float64Array,ph!:Float64Array;
 return{
  id:'default-noise',
  init(c,r,rng){
   cols=c;rows=r;t=0;
   n=Math.max(3,Math.round(c*r*.03*density()));
   px=new Float64Array(n);py=new Float64Array(n);pvx=new Float64Array(n);pvy=new Float64Array(n);ph=new Float64Array(n);
   for(let i=0;i<n;i++){px[i]=rng()*c;py[i]=rng()*r;pvx[i]=(rng()-.5)*1.4;pvy[i]=(rng()-.5)*.8;ph[i]=rng()*6.28}
  },
  update(step,now){
   t=now;
   for(let i=0;i<n;i++){
    px[i]+=pvx[i]*step;py[i]+=pvy[i]*step;
    if(px[i]<0)px[i]+=cols;if(px[i]>=cols)px[i]-=cols;
    if(py[i]<0)py[i]+=rows;if(py[i]>=rows)py[i]-=rows;
    pvx[i]+=Math.sin(now*.5+ph[i])*.02*step*10;
   }
  },
  render(grid,c,r){
   const mid=chars('mid'),dot=chars('dot');
   for(let i=0;i<n;i++){
    const fade=Math.sin(t*.9+ph[i]);
    if(fade<-.25)continue;
    const x=Math.round(px[i]),y=Math.round(py[i]);
    if(x<0||x>=c||y<0||y>=r)continue;
    grid[y][x]=fade>.45?'+':mid[i%mid.length]||'·';
    if(fade>.7&&x+1<c)grid[y][x+1]=dot[0]||'.';
   }
  },
 };
}
// Рябь ░▒ внутри пунктирной карточки «Создать сборку».
export function createRipple():AsciiSceneDef{
 let cols=0,rows=0,t=0;
 return{
  id:'create-ripple',
  init(c,r){cols=c;rows=r;t=0},
  update(_step,now){t=now},
  render(grid,c,r){
   const mid=chars('mid');
   for(let y=0;y<r;y++)for(let x=0;x<c;x++){
    const wave=Math.sin(x*.5-t*2.2+y*.8)+Math.sin(y*1.3-t*1.4);
    if(wave<.15)continue;
    grid[y][x]=wave>.9?'▒':mid[(x+y)%mid.length]||'░';
   }
  },
 };
}
// Декоративная сова: моргает по таймеру.
export function owlScene():AsciiSceneDef{
 let cols=0,rows=0,t=0;
 return{
  id:'owl',
  init(c,r){cols=c;rows=r;t=0},
  update(_step,now){t=now},
  render(grid,c,r){
   const blink=(t%2.8)>2.62;
   const art=[
    ' ▄▄▄▄▄▄▄ ',
    '█ ◉   ◉ █',
    '█   ▼   █',
    ' ▀█▄▄█▀ ',
   ];
   if(blink)art[1]=art[1].replace('◉','▬').replace('◉','▬');
   for(let y=0;y<art.length&&y<r;y++){const row=art[y];for(let x=0;x<row.length&&x<c;x++)if(row[x]!==' ')grid[y][x]=row[x]}
  },
 };
}

// Портал сборки: рамка ▓ и трёхволновая рябь — формула 1:1 из заготовки (сетка 12×14).
export function portalScene():AsciiSceneDef{
 let t=0;
 return{
  id:'portal',
  init(){t=0},
  update(_step,now){t=now*2}, // в заготовке t+=.13 каждые 66мс ≈ 2 ед/с
  render(grid,c,r){
   for(let y=0;y<r;y++)for(let x=0;x<c;x++){
    if(y===0||y===r-1||x<2||x>c-3){grid[y][x]=(y===0||y===r-1)&&(x<2||x>c-3)?' ':'▓'}
    else{
     const v=Math.sin(x*.9+t)+Math.sin(y*.6-t*1.3)+Math.sin((x+y)*.45+t*.7);
     grid[y][x]=v>1.4?'▓':v>.6?'▒':v>-.2?'░':' ';
    }
   }
  },
 };
}

  // Факел: тёплое свечение и дрейфующие искры.
  export function lantern():AsciiSceneDef{
   let cols=0,rows=0,t=0;
   return{
    id:'lantern',
    init(c,r){cols=c;rows=r;t=0},
    update(_step,now){t=now},
    render(grid,c,r){
     const mid=chars('mid'),dot=chars('dot');
     for(let y=0;y<r;y++)for(let x=0;x<c;x++)grid[y][x]=String.fromCharCode(32);
     const cx=Math.floor(c/2),cy=Math.floor(r*.42);
     const radius=3.4+2*Math.sin(t*.006);
     for(let y=0;y<r;y++)for(let x=0;x<c;x++){
      const d=Math.hypot(x+0.5-cx,y+0.5-cy);
      const glow=Math.max(0,1-d/radius);
      if(glow>0){
       grid[y][x]=glow>.8?'*':glow>.5?'o':glow>.2?'|':mid[0]||String.fromCharCode(183);
      }
     }
     for(let i=0;i<4;i++){
      const speed=0.2+0.08*(i+1);
      const ey=Math.floor(r*(0.15+0.18*Math.sin(t*speed+i*2.4)));
      const ex=Math.floor(c*(0.5+0.42*Math.sin(t*(0.4+0.2*i)+i*1.7)));
      if(ey>=0&&ey<r&&ex>=0&&ex<c)grid[ey][ex]=dot[0]||String.fromCharCode(183);
     }
    },
   };
  }

  // Комета: падающий след из точки и длинной дымки.
  export function comet():AsciiSceneDef{
   let cols=0,rows=0,t=0;
   return{
    id:'comet',
    init(c,r){cols=c;rows=r;t=0},
    update(_step,now){t=now},
    render(grid,c,r){
     for(let y=0;y<r;y++)for(let x=0;x<c;x++)grid[y][x]=String.fromCharCode(32);
     const y=Math.min(r-1,Math.max(0,Math.floor(r*.35)));
     const x=((t*4.5)%(c+8))-4;
     const tail=chars('dot')||String.fromCharCode(46);
     for(let i=0;i<5;i++){
      const xx=Math.floor(x-i);
      if(xx>=0&&xx<c)grid[y][xx]=i===0?'✦':(tail[i%tail.length]||'.');
     }
    },
   };
  }

