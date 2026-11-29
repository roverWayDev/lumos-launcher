import {useState} from 'react';
import {api,type Instance} from './api';
import {Icon} from './icons';
type Found={launcher:string;name:string;path:string;game:string;loader:string;loaderVersion:string|null;hasMods:boolean};
export function LauncherImport({notify,onImported}:{notify:(m:string,e?:boolean)=>void;onImported:(i:Instance)=>void}){
 const [found,setFound]=useState<Found[]|null>(null),[scanning,setScanning]=useState(false),[busy,setBusy]=useState(''),[error,setError]=useState('');
 const scan=async()=>{setScanning(true);setError('');try{const result=await api<{instances:Found[]}>('scan_launchers');setFound(result.instances)}catch(e){setError(String(e))}finally{setScanning(false)}};
 const importOne=async(entry:Found)=>{setBusy(entry.path);setError('');try{const instance=await api<Instance>('import_launcher_instance',{path:entry.path,name:null});notify(`Сборка «${instance.name}» перенесена`);onImported(instance)}catch(e){setError(String(e))}finally{setBusy('')}};
 const pick=async()=>{setBusy('pick');setError('');try{const instance=await api<Instance|null>('pick_launcher_folder');if(instance){notify(`Сборка «${instance.name}» перенесена`);onImported(instance)}}catch(e){setError(String(e))}finally{setBusy('')}};
 return <section className="launcher-import">
  <div className="launcher-import-heading"><div><h2><Icon name="download" size={18}/>Перенос сборок</h2><p className="muted">Lumos найдёт сборки в Prism, MultiMC, CurseForge, GDLauncher, Modrinth App, TLauncher и официальном лаунчере. Моды, конфиги и миры копируются, исходные файлы остаются на месте.</p></div></div>
  <div className="launcher-import-actions">
   <button className="button primary" disabled={scanning||!!busy} onClick={()=>void scan()}><Icon name="search" size={17}/>{scanning?'Ищем сборки…':'Найти установленные сборки'}</button>
   <button className="button" disabled={!!busy} onClick={()=>void pick()}><Icon name="folder" size={17}/>{busy==='pick'?'Переносим…':'Выбрать папку вручную'}</button>
  </div>
  {error&&<p className="inline-error" role="alert">{error}</p>}
  {found&&(found.length?<div className="launcher-import-list">{found.map(entry=><div className="launcher-import-row" key={entry.path}>
   <div><strong>{entry.name}</strong><small>{entry.launcher} · {entry.loader} · Minecraft {entry.game}{entry.hasMods?' · с модами':''}</small><span className="launcher-import-path" title={entry.path}>{entry.path}</span></div>
   <button className="button" disabled={!!busy} onClick={()=>void importOne(entry)}>{busy===entry.path?'Переносим…':'Перенести'}</button>
  </div>)}</div>:<p className="muted">Готовых сборок не нашлось. Укажите папку вручную — например, папку конкретной сборки Prism или CurseForge.</p>)}
 </section>;
}