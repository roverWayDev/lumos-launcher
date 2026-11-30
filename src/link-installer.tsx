import {useState} from 'react';
import {api,type Instance} from './api';
import {useI18n} from './i18n';
import {Icon} from './icons';
type Preview={source:string;title:string;description:string;icon?:string|null;type:string;downloads?:number;slug?:string;id?:number;name?:string};
type Result={kind:string;message:string;instance?:Instance};
export function LinkInstaller({target,instances,onTargetChange,notify,busy,setBusy,onCreated}:{
 target:string;instances:Instance[];onTargetChange:(id:string)=>void;
 notify:(m:string,e?:boolean)=>void;busy:boolean;setBusy:(v:boolean)=>void;onCreated?:(i:Instance)=>void;
}){
 const {t}=useI18n();
 const [url,setUrl]=useState(''),[preview,setPreview]=useState<Preview|null>(null),[error,setError]=useState(''),[checking,setChecking]=useState(false),[installing,setInstalling]=useState(false);
 const reset=(message?:string)=>{setPreview(null);setUrl('');if(message)notify(message)};
 const check=async()=>{
  if(!url.trim())return;
  setChecking(true);setError('');setPreview(null);
  try{setPreview(await api<Preview>('link_preview',{url}))}
  catch(e){setError(String(e))}
  finally{setChecking(false)}
 };
 const install=async()=>{
  if(!preview)return;
  if(preview.type!=='modpack'&&!target){setError(t('Сначала выберите сборку для установки','Select a target instance first'));return;}
  setInstalling(true);setBusy(true);setError('');
  try{
   const result=await api<Result>('link_install',{id:target,url});
   if(result.kind==='modpack'&&result.instance){reset(result.message);onCreated?.(result.instance)}
   else reset(result.message);
  }catch(e){setError(String(e))}
  finally{setInstalling(false);setBusy(false)}
 };
 return <section className="link-installer">
  <div className="link-installer-heading"><div><h2><Icon name="external" size={18}/>{t('Установка по ссылке','Install from URL')}</h2><p className="muted">{t('Вставьте ссылку на страницу Modrinth, CurseForge или прямой адрес JAR — Lumos разберёт её и предложит установку.','Paste a Modrinth or CurseForge project link or a direct JAR URL — Lumos inspects it and installs safely.')}</p></div></div>
  <form className="link-installer-form" onSubmit={e=>{e.preventDefault();void check()}}>
   <input aria-label={t('Ссылка на проект','Project link')} placeholder="https://modrinth.com/mod/sodium" value={url} onChange={e=>{setUrl(e.target.value);setPreview(null);setError('')}} autoComplete="off" spellCheck={false}/>
   <button className="button" type="submit" disabled={checking||!url.trim()}>{checking?t('Проверяем…','Checking…'):t('Проверить ссылку','Check link')}</button>
  </form>
  {error&&<p className="inline-error" role="alert">{error}</p>}
  {preview&&<div className="link-preview">
   <div className="link-preview-main">
    {preview.icon?<img src={preview.icon} alt="" loading="lazy" onError={e=>{e.currentTarget.style.visibility='hidden'}}/>:<div className="mod-placeholder"><Icon name="instances" size={24}/></div>}
    <div><span className="link-preview-source">{preview.source==='modrinth'?'Modrinth':preview.source==='curseforge'?'CurseForge':t('Прямая ссылка','Direct URL')}</span><h3>{preview.title}</h3><p>{preview.description}</p></div>
   </div>
   {preview.type!=='modpack'&&<label className="field">{t('Установить в сборку','Install into instance')}<select value={target} onChange={e=>onTargetChange(e.target.value)}><option value="">{t('Выберите сборку','Select instance')}</option>{instances.map(i=><option key={i.id} value={i.id}>{i.name} · {i.version}</option>)}</select></label>}
   {preview.type==='modpack'&&<p className="form-hint">{t('Будет создана отдельная сборка с версией Minecraft и загрузчиком из модпака. Существующие сборки не изменятся.','Creates a new instance matching the modpack version and loader. Existing instances are unchanged.')}</p>}
   <div className="link-preview-actions">
    <button className="button" onClick={()=>{setPreview(null);setError('')}}>{t('Отмена','Cancel')}</button>
    <button className="button primary" disabled={busy||installing||(preview.type!=='modpack'&&!target)} onClick={()=>void install()}>
     <Icon name="download" size={17}/>{installing?(preview.type==='modpack'?t('Создаём сборку…','Creating instance…'):t('Устанавливаем…','Installing…')):preview.type==='modpack'?t('Создать сборку','Create instance'):t('Установить','Install')}
    </button>
   </div>
  </div>}
 </section>;
}