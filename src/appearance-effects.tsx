import {useEffect,useRef,useState} from 'react';
import type {CSSProperties} from 'react';
import {Icon} from './icons';
import type {AsciiConfigDto} from './api';
import {sceneCatalog} from './ui/ascii/registry';
type Props={settings:Record<string,string>;save:(key:string,value:string)=>Promise<void>;notify:(message:string,error?:boolean)=>void;ascii:AsciiConfigDto|null;saveAscii:(next:AsciiConfigDto)=>Promise<void>};
const DEFAULT_ASCII:AsciiConfigDto={enabled:true,density:.6,speed:1,fps:30,charset:'dots',onlyWhenFocused:true,scene:null};
function EffectRange({label,value,min,max,step=1,suffix='',onSave}:{label:string;value:number;min:number;max:number;step?:number;suffix?:string;onSave:(value:number)=>Promise<void>}){
 const [draft,setDraft]=useState(value),timer=useRef<ReturnType<typeof setTimeout>|null>(null),latest=useRef(onSave),pending=useRef(value);latest.current=onSave;
 useEffect(()=>setDraft(value),[value]);
 const commit=()=>{if(timer.current){clearTimeout(timer.current);timer.current=null;void latest.current(pending.current)}};
 useEffect(()=>()=>{if(timer.current){clearTimeout(timer.current);void latest.current(pending.current)}},[]);
 return <label className="effect-range"><span>{label}<output>{draft}{suffix}</output></span><input type="range" aria-label={label} min={min} max={max} step={step} value={draft} onChange={e=>{const n=Number(e.target.value);setDraft(n);pending.current=n;if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(()=>{timer.current=null;void latest.current(n)},160)}} onPointerUp={commit} onBlur={commit}/></label>;
}
export function AppearanceEffects({settings:s,save,notify,ascii,saveAscii}:Props){
 const [applying,setApplying]=useState(false);
 const [motionPreview,setMotionPreview]=useState(0);
 const material=s.surfaceStyle||'matte',motion=s.motion!=='off',level=s.motionLevel||'expressive';
 const update=async(key:string,value:string)=>{try{if(key==='panelOpacity'||key==='panelBlur')await save('surfaceStyle','glass');await save(key,value)}catch(e){notify(String(e),true)}};
 const preset=async(id:string)=>{setApplying(true);try{for(const[k,v]of Object.entries(id==='matte'?{surfaceStyle:'matte',panelOpacity:'100',panelBlur:'0'}:id==='glass'?{surfaceStyle:'glass',panelOpacity:'78',panelBlur:'18'}:{surfaceStyle:'glass',panelOpacity:'58',panelBlur:'26'}))await save(k,v)}catch(e){notify(String(e),true)}finally{setApplying(false)}};
 return <section className="effects-settings"><h2>Эффекты и движение</h2><p className="muted">Стекло, глубина и короткие анимации. Все изменения применяются к самому лаунчеру.</p>
  <div className={`material-demo ${material==='glass'?'is-glass':''}`} style={{'--demo-opacity':Number(s.panelOpacity??100)/100,'--demo-blur':`${s.panelBlur??0}px`} as CSSProperties}>
   <span className="material-demo-orbit" aria-hidden="true"/><div className="material-demo-panel"><Icon name="spark" size={24}/><strong>Свет. Глубина. Lumos.</strong><span>Предпросмотр материала</span><button type="button" className="demo-action" onClick={e=>e.currentTarget.animate([{transform:'scale(1)'},{transform:'scale(.96)'},{transform:'scale(1)'}],{duration:motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches?180:0})}>Попробовать отклик <Icon name="arrow" size={15}/></button></div>
  </div>
  <div className="material-presets" role="group" aria-label="Материал интерфейса">
   {[['matte','Матовый','Чёткие плотные панели'],['glass','Стекло','Прозрачность и мягкий свет'],['clear','Воздушный','Больше глубины и размытия']].map(([id,title,hint])=><button type="button" key={id} disabled={applying} aria-pressed={id==='matte'?material==='matte':material==='glass'&&(id==='clear'?Number(s.panelOpacity)<70:Number(s.panelOpacity)>=70)} onClick={()=>void preset(id)}><Icon name={id==='matte'?'grid':id==='glass'?'diamond':'spark'} size={20}/><strong>{title}</strong><small>{hint}</small></button>)}
  </div>
  <div className="effects-controls"><EffectRange label="Непрозрачность панелей" min={45} max={100} step={1} suffix="%" value={Number(s.panelOpacity??100)} onSave={v=>update('panelOpacity',String(v))}/><EffectRange label="Размытие стекла" min={0} max={30} step={1} suffix=" px" value={Number(s.panelBlur??0)} onSave={v=>update('panelBlur',String(v))}/><EffectRange label="Размытие под диалогами" min={0} max={12} suffix=" px" value={Number(s.overlayBlur??6)} onSave={v=>update('overlayBlur',String(v))}/></div>
  <p className="form-hint">Прозрачность лучше видна поверх обоев. Размытие на больших значениях увеличивает нагрузку на видеокарту.</p>
  <div className="effect-motion-row"><div><h3>Анимации интерфейса</h3><p className="muted">Открытие окон, переходы, выбор сборки и отклик кнопок.</p></div><button type="button" className={`switch ${motion?'on':''}`} role="switch" aria-label="Анимации интерфейса" aria-checked={motion} onClick={()=>void update('motion',motion?'off':'on')}/></div>
  <div className="motion-options" role="group" aria-label="Характер анимаций">{[['calm','Спокойные'],['expressive','Выразительные']].map(([id,label])=><button type="button" disabled={!motion} aria-pressed={level===id} key={id} onClick={()=>void update('motionLevel',id)}>{label}</button>)}</div>
  <div className="motion-preview"><div className="motion-preview-heading"><div><strong>Как выглядит движение</strong><p>Переход, карточка и отклик кнопки</p></div><button type="button" className="button" disabled={!motion} onClick={()=>setMotionPreview(n=>n+1)}><Icon name="refresh" size={16}/>Повторить</button></div><div key={motionPreview} className={`motion-preview-stage ${motion?'':'is-still'} preview-${level}`} aria-hidden="true"><div className="motion-preview-sidebar"><span/><span/><span/></div><div className="motion-preview-content"><div className="motion-preview-title"/><div className="motion-preview-card"><span className="motion-preview-symbol"><Icon name="spark" size={21}/></span><span><i/><i/></span><b>Играть</b></div></div></div></div>
  <div className="setting-row"><div><h3>ASCII-сцена</h3><p>Живая моноширинная картинка: на главной, в приветствии и в пасхалке «О приложении».</p></div><select aria-label="ASCII-сцена" value={ascii?.scene??''} onChange={e=>{const scene=e.target.value||null;void saveAscii({...DEFAULT_ASCII,...ascii,scene}).catch(err=>notify(String(err),true))}}><option value="">Авто</option>{sceneCatalog.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></div>
  <div className="setting-row"><div><h3>Частота ASCII-анимации</h3><p>Снижает или ускоряет кадры. При сворачивании окна анимация автоматически ставится на паузу.</p></div><div className="motion-options" role="group" aria-label="FPS ASCII">{[15,30,60].map(f=><button type="button" key={f} aria-pressed={(ascii?.fps??30)===f} onClick={()=>void saveAscii({...DEFAULT_ASCII,...ascii,fps:f}).catch(err=>notify(String(err),true))}>{f} FPS</button>)}</div></div>
  <button type="button" className="button" disabled={applying} onClick={()=>void (async()=>{await preset('matte');await update('motion','off');await update('overlayBlur','0');notify('Облегчённое оформление включено')})()}><Icon name="pulse" size={17}/>Облегчить интерфейс</button><p className="form-hint">Системная настройка уменьшения движения имеет приоритет. Анимации занимают 120–200 мс.</p>
 </section>;
}
