import {useEffect,useState} from 'react';
import {api} from './api';
import {Icon} from './icons';

type StorageOverview={
 instances:{id:string;name:string;version:string;loader:string;bytes:number;files:number}[];
 unusedJavas:{name:string;path:string;major:number|null;bytes:number}[];
 backups:{bytes:number;count:number};
 cache:{bytes:number;count:number};
 pool:{savedBytes:number;sharedFiles:number;hardlinksSupported:boolean};
};

function fmtSize(bytes:number){
 if(bytes<1024)return `${bytes} Б`;
 if(bytes<1048576)return `${(bytes/1024).toFixed(1)} КБ`;
 if(bytes<1073741824)return `${(bytes/1048576).toFixed(1)} МБ`;
 return `${(bytes/1073741824).toFixed(2)} ГБ`;
}

export function StorageCleanupPanel({notify}:{notify:(m:string,e?:boolean)=>void}){
 const [overview,setOverview]=useState<StorageOverview|null>(null);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState('');
 const [confirm,setConfirm]=useState<{target:'cache'|'backups'|'java';javaName?:string;label:string}|null>(null);

 const refresh=async()=>{
  setLoading(true);
  try{setOverview(await api<StorageOverview>('storage_overview'))}
  catch(e){notify(String(e),true)}
  finally{setLoading(false)}
 };

 useEffect(()=>{void refresh()},[]);

 const runCleanup=async()=>{
  if(!confirm)return;
  setBusy(confirm.target);
  try{
   const msg=await api<string>('cleanup_storage',{target:confirm.target,javaName:confirm.javaName||null});
   notify(msg);setConfirm(null);await refresh();
  }catch(e){notify(String(e),true)}
  finally{setBusy('')}
 };

 const dedupPool=async()=>{
  setBusy('pool');
  try{
   const res=await api<{linked:number;savedBytes:number}>('deduplicate_mod_pool');
   notify(res.linked?`Связано файлов: ${res.linked}, освобождено ${fmtSize(res.savedBytes)}`:'Все одинаковые моды уже связаны через общий пул');
   await refresh();
  }catch(e){notify(String(e),true)}
  finally{setBusy('')}
 };

 if(loading&&!overview)return <p className="muted"><span className="spinner"/> Подсчитываем размер сборок и кеша…</p>;
 if(!overview)return null;

 return <div className="storage-tools">
  <div className="detail-section">
   <h3>Общий пул модов (hardlinks)</h3>
   <p className="muted">{overview.pool.hardlinksSupported?'Жёсткие ссылки NTFS активны: одинаковые моды не дублируются на диске.':'Жёсткие ссылки недоступны на этом диске — используется обычное копирование.'} Связано файлов: {overview.pool.sharedFiles}, сэкономлено: <strong>{fmtSize(overview.pool.savedBytes)}</strong>.</p>
   {overview.pool.hardlinksSupported&&<button type="button" className="button" disabled={!!busy} onClick={()=>void dedupPool()}><Icon name="spark" size={16}/>{busy==='pool'?'Связываем…':'Связать дубликаты в пул'}</button>}
  </div>

  <div className="detail-section">
   <h3>Размер сборок на диске</h3>
   {overview.instances.length?<div className="storage-list">{overview.instances.map(i=><div key={i.id} className="storage-row"><div><strong>{i.name}</strong><small>Minecraft {i.version} · {i.loader} · файлов: {i.files}</small></div><code>{fmtSize(i.bytes)}</code></div>)}</div>:<p className="muted">Сборок пока нет.</p>}
  </div>

  <div className="detail-section">
   <h3>Очистка кеша, бэкапов и неиспользуемой Java</h3>
   <div className="storage-list">
    <div className="storage-row"><div><strong>Кеш загрузок</strong><small>Файлов: {overview.cache.count}</small></div><div className="storage-row-act"><code>{fmtSize(overview.cache.bytes)}</code><button type="button" className="button" disabled={!!busy||!overview.cache.bytes} onClick={()=>setConfirm({target:'cache',label:'Очистить кеш загрузок (общий пул модов сохранится)?'})}>Очистить</button></div></div>
    <div className="storage-row"><div><strong>Резервные копии</strong><small>Удалённые сборки и снимки: {overview.backups.count} файлов</small></div><div className="storage-row-act"><code>{fmtSize(overview.backups.bytes)}</code><button type="button" className="button" disabled={!!busy||!overview.backups.bytes} onClick={()=>setConfirm({target:'backups',label:'Удалить все резервные копии из backups/? Это действие необратимо.'})}>Очистить</button></div></div>
    {overview.unusedJavas.map(j=><div key={j.name} className="storage-row"><div><strong>Неиспользуемая Java {j.major??''}</strong><small>{j.name}</small></div><div className="storage-row-act"><code>{fmtSize(j.bytes)}</code><button type="button" className="button danger subtle" disabled={!!busy} onClick={()=>setConfirm({target:'java',javaName:j.name,label:`Удалить неиспользуемую Java (${j.name})?`})}>Удалить</button></div></div>)}
   </div>
  </div>

  {confirm&&<div className="inline-confirm"><p>{confirm.label}</p><button type="button" className="button" onClick={()=>setConfirm(null)}>Отмена</button><button type="button" className="button danger" disabled={!!busy} onClick={()=>void runCleanup()}>{busy?'Удаляем…':'Подтвердить удаление'}</button></div>}
 </div>;
}
