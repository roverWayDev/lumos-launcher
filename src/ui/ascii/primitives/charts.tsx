import {useEffect,useMemo,useRef,useState} from 'react';
import {onTick,reducedMotion,mulberry32} from '../engine';
// AreaChart, TreeView, AsciiLogo — примитивы Дополнения 4, общий тик движка.
// График-заливка из ▁▂▃▄▅▆▇█ в несколько строк.
export function AreaChart({values,max,rows=3,className='',label}:{values:number[];max?:number;rows?:number;className?:string;label?:string}){
 const grid=useMemo(()=>{
  const m=max??Math.max(...values,1);
  const out:string[][]=Array.from({length:rows},()=>new Array<string>(values.length).fill(' '));
  const LEVELS='▁▂▃▄▅▆▇█';
  values.forEach((v,x)=>{
   const h=Math.round((v/m)*rows*8);
   for(let y=0;y<rows;y++){
    const cell=rows-1-y; // верхняя строка = максимум
    const level=h-y*8;
    if(level>0)out[y][x]=LEVELS[Math.min(7,level-1)];
    else if(level>-2.5&&y>0&&out[y-1][x]!==' ')out[y][x]='▂';
   }
  });
  return out.map(r=>r.join(''));
 },[values,max,rows]);
 return <pre className={`ascii-area ${className}`} aria-label={label??`График из ${values.length} значений`} aria-hidden="true">{grid.join('\n')}</pre>;
}
// Дерево с ветками ├─ └─, сворачиванием и состояниями узлов ✓ / ! / спиннер.
export type DepNode={id:string;title:string;state:'ok'|'problem'|'busy'|'unknown';note?:string;children?:DepNode[];action?:{title:string;run:()=>void}};
function flatten(nodes:DepNode[],depth=0,open:Set<string>=new Set(),out:{node:DepNode;depth:number;last:boolean}[]=[]):{node:DepNode;depth:number;last:boolean}[]{
 nodes.forEach((node,i)=>{
  const last=i===nodes.length-1;
  out.push({node,depth,last});
  if(node.children?.length&&open.has(node.id))flatten(node.children,depth+1,open,out);
 });
 return out;
}
export function TreeView({nodes,defaultOpen=true,onToggle}: {nodes:DepNode[];defaultOpen?:boolean;onToggle?:(node:DepNode)=>void}){
 const [open,setOpen]=useState<Set<string>>(()=>{
  const set=new Set<string>();
  const walk=(list:DepNode[])=>list.forEach(n=>{if(n.children?.length&&defaultOpen){set.add(n.id);walk(n.children)}});
  walk(nodes);return set;
 });
 const rows=flatten(nodes,0,open);
 const marker=(state:DepNode['state'])=>state==='ok'?'✓':state==='problem'?'!':state==='unknown'?'?':'⠹';
 return <div className={`ascii-tree ${reducedMotion()?'reduced':''}`} role="tree" aria-label="Дерево зависимостей">
  {rows.map(({node,depth,last})=><div className={`ascii-tree-row state-${node.state}`} key={node.id} style={{paddingLeft:depth*18}}>
   <button type="button" className="ascii-tree-toggle" aria-expanded={node.children?.length?open.has(node.id):undefined}
    onClick={()=>{if(node.children?.length){const next=new Set(open);next.has(node.id)?next.delete(node.id):next.add(node.id);setOpen(next)}onToggle?.(node)}}>
    {node.children?.length?(open.has(node.id)?'▾':'▸'):'─'} {marker(node.state)} {node.title}
    {node.note&&<small>{node.note}</small>}
   </button>
   {node.state==='problem'&&node.action&&<button type="button" className="text-button" onClick={node.action.run}>{node.action.title}</button>}
  </div>)}
 </div>;
}
// Логотип из блочных букв 5x5, собирается из шума по progress, блик по буквам.
const LOGO_FONT:Record<string,string[]>={
 'L':['█   ','█   ','█   ','█   ','████'],
 'U':['█  █','█  █','█  █','█  █','▀▀▀▀'],
 'M':['█ █ █','██ ██','█ █ █','█ █ █','█ █ █'],
 'O':['█▀█','█ █','█ █','█ █','▀▀▀'],
 'S':['▀███','██▀▀','  ▀█','█▄▄▄','▄██▀'],
 ' ':['  ','  ','  ','  ','  '],
};
export function AsciiLogo({text='LUMOS',progress=1,shimmer=false,className=''}:{text?:string;progress?:number;shimmer?:boolean;className?:string}){
 const [noise,setNoise]=useState(reducedMotion()?1:0);
 const rng=useRef(mulberry32(1234)).current;
 useEffect(()=>{
  if(reducedMotion())return;
  const start=performance.now();let last=0;
  const stop=onTick(t=>{if(t-last<1/15)return;last=t;
   const elapsed=performance.now()-start;
   setNoise(Math.min(1,progress*(elapsed/1800)))});
  return stop;
 },[progress]);
 const rows=useMemo(()=>{
  const letters=text.toUpperCase().split('').map(ch=>LOGO_FONT[ch]||LOGO_FONT[' ']);
  const out:string[]=[];
  for(let y=0;y<5;y++){
   let line='';
   letters.forEach((glyph,li)=>{
    glyph[y].split('').forEach((ch,x)=>{
     const globalIndex=li*5+x;
     const revealed=noise*(text.length*5+8);
     if(ch===' '){line+=' ';return}
     if(globalIndex<revealed)line+=shimmer&&Math.floor((globalIndex+((noise*40)|0))%13)===0?'▓':ch;
     else line+='░▒▓'[(rng()*3)|0];
    });
    line+=' ';
   });
   out.push(line);
  }
  return out;
 },[text,noise,shimmer,rng]);
 return <pre className={`ascii-logo ${className}`} aria-label={text} aria-hidden="true">{rows.join('\n')}</pre>;
}
