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

 const load=async()=>{
  setLoading(true);
  try{setItems(await api<Shot[]>('list_screenshots',{id}))}
  catch(e){notify(String(e),true)}
  finally{setLoading(false)}
 };

 useEffect(()=>{void load()},[id]);

 return <section className="screenshots-panel">
  <div className="section-heading">
   <div><h2>{t('Скриншоты сборки','Instance screenshots')}</h2><span>{items.length}</span></div>
   <div className="heading-actions">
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
    <h2>{preview.name}</h2>
    <img className="screenshot-full" src={preview.src} alt={preview.name}/>
   </div>
  </div>}
 </section>;
}
