import {useEffect,useState} from 'react';
import {api} from './api';
import {useI18n} from './i18n';
import {Icon} from './icons';

type Shot={name:string;size:number;modified:number};

function ScreenshotThumb({instanceId,name,onOpen}:{instanceId:string;name:string;onOpen:(src:string)=>void}){
 const [src,setSrc]=useState('');
 useEffect(()=>{
  let alive=true;
  void api<string>('read_screenshot',{id:instanceId,name}).then(data=>{if(alive)setSrc(data)}).catch(()=>{});
  return()=>{alive=false};
 },[instanceId,name]);
 return <button type="button" className="screenshot-thumb" onClick={()=>{if(src)onOpen(src)}}>
  {src?<img src={src} alt={name} loading="lazy"/>:<span className="screenshot-placeholder"><Icon name="image" size={24}/></span>}
 </button>;
}

export function ScreenshotsPanel({id,notify}:{id:string;notify:(s:string,e?:boolean)=>void}){
 const {lang,t}=useI18n();
 const [items,setItems]=useState<Shot[]>([]);
 const [loading,setLoading]=useState(true);
 const [preview,setPreview]=useState<{name:string;src:string}|null>(null);
 const [timelapse,setTimelapse]=useState(false);
 const [tlIndex,setTlIndex]=useState(0);
 const [tlSrc,setTlSrc]=useState('');
 const [tlPlaying,setTlPlaying]=useState(true);
 const [tlMs,setTlMs]=useState(450);

 const load=async()=>{
  setLoading(true);
  try{setItems(await api<Shot[]>('list_screenshots',{id}))}
  catch(e){notify(String(e),true)}
  finally{setLoading(false)}
 };

 useEffect(()=>{void load()},[id]);
 const ordered=[...items].sort((a,b)=>a.modified-b.modified);
 useEffect(()=>{
  if(!timelapse||!ordered.length)return;
  let alive=true;
  const shot=ordered[tlIndex%ordered.length];
  void api<string>('read_screenshot',{id,name:shot.name}).then(src=>{if(alive)setTlSrc(src)}).catch(()=>{});
  return()=>{alive=false};
 },[timelapse,tlIndex,items.length,id]);
 useEffect(()=>{
  if(!timelapse||!tlPlaying||ordered.length<2)return;
  const tm=setInterval(()=>setTlIndex(i=>(i+1)%ordered.length),tlMs);
  return()=>clearInterval(tm);
 },[timelapse,tlPlaying,tlMs,ordered.length]);

 const copyImage=async(src:string)=>{
  try{
   const res=await fetch(src);
   const blob=await res.blob();
   await navigator.clipboard.write([new ClipboardItem({[blob.type||'image/png']:blob})]);
   notify(t('Скриншот скопирован в буфер обмена','Screenshot copied to clipboard'));
  }catch(e){notify(String(e),true)}
 };

 return <section className="screenshots-panel">
  <div className="section-heading">
   <div><h2>{t('Скриншоты сборки','Instance screenshots')}</h2><span>{items.length}</span></div>
   <div className="heading-actions">
    {items.length>=2&&<button type="button" className="button" onClick={()=>{setTlIndex(0);setTlPlaying(true);setTimelapse(true)}}><Icon name="play" size={16}/>{t('Таймлапс','Timelapse')}</button>}
    <button type="button" className="button" onClick={()=>void load()}><Icon name="refresh" size={16}/>{t('Обновить','Refresh')}</button>
    <button type="button" className="button primary" onClick={()=>void api('open_screenshots_folder',{id}).catch(e=>notify(String(e),true))}><Icon name="folder" size={16}/>{t('Открыть папку','Open folder')}</button>
   </div>
  </div>
  {loading?<div className="empty"><span className="spinner"/></div>:items.length?<div className="screenshot-grid">
   {items.map(s=><article className="screenshot-card" key={s.name}>
    <ScreenshotThumb instanceId={id} name={s.name} onOpen={src=>setPreview({name:s.name,src})}/>
    <div className="screenshot-meta">
     <strong title={s.name}>{s.name}</strong>
     <small>{s.modified?new Date(s.modified*1000).toLocaleDateString(lang==='en'?'en-US':'ru-RU'):''} · {(s.size/1024).toFixed(0)} KB</small>
    </div>
   </article>)}
  </div>:<div className="empty">
   <img className="content-empty-art" src="/art/generated/11.webp" alt=""/>
   <h3>{t('Скриншотов пока нет','No screenshots yet')}</h3>
   <pre className="ascii-strip" aria-hidden="true">· ˖ ✦ ˖ · ˖ ✦ ˖ ·</pre>
   <p>{t('Нажмите F2 в Minecraft — снимки сразу появятся в этой галерее.','Press F2 inside Minecraft — screenshots will appear right here.')}</p>
  </div>}
  {preview&&<div className="modal-shade" onMouseDown={e=>{if(e.target===e.currentTarget)setPreview(null)}}>
   <div role="dialog" aria-modal="true" aria-label={preview.name} className="modal wide screenshot-lightbox-modal">
    <button className="icon-button modal-close" aria-label={t('Закрыть','Close')} onClick={()=>setPreview(null)}><Icon name="close"/></button>
    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,paddingRight:36,marginBottom:10}}>
     <h2 style={{margin:0}}>{preview.name}</h2>
     <button type="button" className="button" onClick={()=>void copyImage(preview.src)}><Icon name="check" size={15}/>{t('Копировать','Copy')}</button>
    </div>
    <img className="screenshot-full" src={preview.src} alt={preview.name}/>
   </div>
  </div>}
  {timelapse&&ordered.length>=2&&<div className="modal-shade" onMouseDown={e=>{if(e.target===e.currentTarget)setTimelapse(false)}}>
   <div role="dialog" aria-modal="true" aria-label={t('Таймлапс скриншотов','Screenshot Timelapse')} className="modal wide screenshot-lightbox-modal">
    <button className="icon-button modal-close" aria-label={t('Закрыть','Close')} onClick={()=>setTimelapse(false)}><Icon name="close"/></button>
    <h2>{t('Таймлапс','Timelapse')} · {(tlIndex%ordered.length)+1} / {ordered.length}</h2>
    {tlSrc&&<img className="screenshot-full" src={tlSrc} alt={ordered[tlIndex%ordered.length]?.name||''}/>}
    <div className="health-actions" style={{marginTop:12}}>
     <button type="button" className="button primary" onClick={()=>setTlPlaying(p=>!p)}><Icon name={tlPlaying?'clock':'play'} size={15}/>{tlPlaying?t('Пауза','Pause'):t('Играть','Play')}</button>
     <button type="button" className="button" onClick={()=>setTlMs(700)} aria-pressed={tlMs===700}>1x</button>
     <button type="button" className="button" onClick={()=>setTlMs(350)} aria-pressed={tlMs===350}>2x</button>
     <button type="button" className="button" onClick={()=>setTlMs(160)} aria-pressed={tlMs===160}>4x</button>
    </div>
   </div>
  </div>}
 </section>;
}
