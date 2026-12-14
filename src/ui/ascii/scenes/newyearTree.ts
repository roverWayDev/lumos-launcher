import type {AsciiSceneDef} from '../engine';

interface Point3D{x:number;y:number;z:number;ch:string}

export function newyearTree():AsciiSceneDef{
 let points:Point3D[]=[];
 let flakes:{x:number;y:number;s:number;ch:string}[]=[];
 let time=0;
 return{
  id:'newyear-tree',
  init(cols:number,rows:number,rng:()=>number){
   points=[];
   const layers=26;
   for(let i=0;i<layers;i++){
    const p=i/layers;
    const radius=p*0.95;
    const y=(p-0.46)*1.65;
    const count=Math.max(4,Math.floor(4+p*16));
    for(let j=0;j<count;j++){
     const a=(j/count)*Math.PI*2+p*3.5;
     const ornament=(i%4===0&&j%3===0)?'o':(i%3===0&&j%2===0)?'*':'^';
     points.push({x:Math.cos(a)*radius,y,z:Math.sin(a)*radius,ch:ornament});
    }
   }
   points.push({x:0,y:-0.86,z:0,ch:'✦'});
   points.push({x:0,y:0.86,z:0,ch:'|'});
   points.push({x:0,y:0.95,z:0,ch:'|'});
   flakes=Array.from({length:Math.max(10,Math.floor(cols*rows/34))},()=>({
    x:rng()*cols,y:rng()*rows,s:0.35+rng()*0.65,ch:rng()>0.7?'❄':rng()>0.4?'*':'·',
   }));
  },
  update(dt:number,t:number){
   time=t;
   for(const f of flakes){f.y+=f.s*dt*6.5;}
  },
  render(grid:string[][],cols:number,rows:number){
   for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)grid[r][c]=' ';
   for(const f of flakes){
    const r=Math.floor(f.y)%rows;
    const c=Math.floor(f.x+Math.sin(time+f.y*0.2)*1.2);
    if(r>=0&&r<rows&&c>=0&&c<cols)grid[r][c]=f.ch;
   }
   const cos=Math.cos(time*1.05),sin=Math.sin(time*1.05);
   const zbuf:number[][]=Array.from({length:rows},()=>Array(cols).fill(-99));
   const aspect=cols/(rows*2.05);
   for(const p of points){
    const rx=p.x*cos-p.z*sin;
    const rz=p.x*sin+p.z*cos;
    const depth=2.5-rz*0.55;
    if(depth<=0.2)continue;
    const scale=1.55/depth;
    const cx=Math.round(cols*0.5+rx*scale*rows*aspect*0.82);
    const cy=Math.round(rows*0.5+p.y*scale*rows*0.48);
    if(cy>=0&&cy<rows&&cx>=0&&cx<cols&&rz>zbuf[cy][cx]){
     zbuf[cy][cx]=rz;
     grid[cy][cx]=p.ch==='✦'||p.ch==='|'?(p.ch):rz>0.25?p.ch:rz>-0.2?'+':'·';
    }
   }
  },
 };
}
