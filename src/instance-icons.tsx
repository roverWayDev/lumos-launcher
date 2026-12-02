import {Icon} from './icons';

const symbols = [
 ['forest','Вершина','mountain'],
 ['winter','Север','spark'],
 ['magic','Орбита','orbit'],
 ['copper','Импульс','pulse'],
 ['ocean','Волна','wave'],
 ['classic','Ромб','diamond'],
 ['starfall','Созвездие','starfall'],
 ['beacon','Маяк','beacon'],
 ['comet','Комета','comet'],
 ['leaf','Лист','leaf'],
 ['portal','Портал','portal'],
 ['crystal','Кристалл','crystal'],
 ['moon','Луна','moon'],
 ['lantern','Фонарь','lantern'],
 ['bolt','Разгон','bolt'],
 ['prism','Призма','prism'],
 ['compass','Компас','compass'],
 ['globe','Сеть','globe'],
 ['owl','Сова','owl'],
 ['crown','Корона','crown'],
] as const;

export function emblemForLoader(loader:string) {
 return ({fabric:'magic',quilt:'ocean',forge:'copper',neoforge:'winter'} as Record<string,string>)[loader] || 'forest';
}

export function automaticEmblem(id:string) {
 let hash=2166136261;
 for(const char of id){hash^=char.codePointAt(0)??0;hash=Math.imul(hash,16777619);}
 return symbols[(hash>>>0)%symbols.length][0];
}
export function instanceEmblems(ids:string[],settings:Record<string,string>) {
 const used=new Set<string>(),result=new Map<string,string>();
 for(const id of [...ids].sort()){
  const initial=symbols.findIndex(([name])=>name===automaticEmblem(id));
  let position=initial;
  while(used.has(symbols[position][0])&&used.size<symbols.length)position=(position+1)%symbols.length;
  const chosen=symbols[position][0];used.add(chosen);
  const saved=settings[`instanceIcon:${id}`];
  result.set(id,settings.autoInstanceIcons!=='off'&&settings[`instanceIconManual:${id}`]!=='on'?chosen:saved&&saved!=='auto'?saved:automaticEmblem(id));
 }
 return result;
}
function resolveSymbol(variant:string) {
 return symbols.find(([id])=>id===variant) || symbols.find(([id])=>id===coverForIcon(variant)) || symbols[0];
}

export function Emblem({variant='forest'}:{variant?:string}) {
 return <span className="flat-emblem"><Icon name={resolveSymbol(variant)[2]} size={24}/></span>;
}

export function InstanceIconPicker({value,onChange}:{value:string;onChange:(value:string)=>void}) {
 const selected=value==='auto'?'auto':resolveSymbol(value)[0];
 return <div className="instance-icon-picker flat-icon-picker" role="group" aria-label="Значок сборки">
  <button type="button" aria-pressed={selected==='auto'} className={selected==='auto'?'selected':''} onClick={()=>onChange('auto')}><Emblem variant="starfall"/><small>Авто</small></button>
  {symbols.map(([id,name])=><button type="button" key={id} aria-pressed={selected===id} className={selected===id?'selected':''} onClick={()=>onChange(id)}>
   <Emblem variant={id}/><small>{name}</small>
  </button>)}
 </div>;
}
export function coverForIcon(icon:string){if(['voxel:pickaxe','voxel:sword','voxel:skeleton','winter'].includes(icon))return 'winter';if(['voxel:dragon','voxel:enchanting','magic'].includes(icon))return 'magic';if(['voxel:redstone','voxel:campfire','voxel:furnace','copper'].includes(icon))return 'copper';if(['voxel:sculk','voxel:beacon','ocean'].includes(icon))return 'ocean';if(icon==='classic')return 'classic';return 'forest'}
export function CoverPicker({value,onChange}:{value:string;onChange:(v:string)=>void}){return <div className="cover-picker" role="group" aria-label="Обложка сборки">{[['cherry','Сакура','cherry'],['forest','Долина','waterfalls'],['winter','Зима','alpine'],['magic','Замок','hogwarts'],['copper','Закат','meadow'],['ocean','Холодная','winter'],['classic','Графит','hogwarts']].map(([id,name,file])=><button type="button" className={`cover-option ${id} ${value===id?'selected':''}`} key={id} onClick={()=>onChange(id)}><img src={`/art/${file}.jpg`} alt=""/><span>{name}</span>{value===id&&<Icon name="check" size={13}/>}</button>)}</div>}
export function coverImage(cover:string){return ({cherry:'cherry',forest:'waterfalls',winter:'alpine',magic:'hogwarts',copper:'meadow',ocean:'winter',classic:'valley'} as Record<string,string>)[cover]||'waterfalls'}
