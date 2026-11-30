import {useEffect,useState} from 'react';
import {api} from './api';
import {Icon} from './icons';
import {useI18n} from './i18n';

type StorageOverview={
 instances:{id:string;name:string;version:string;loader:string;bytes:number;files:number}[];
 unusedJavas:{name:string;path:string;major:number|null;bytes:number}[];
 backups:{bytes:number;count:number};
 cache:{bytes:number;count:number};
 pool:{savedBytes:number;sharedFiles:number;hardlinksSupported:boolean};
};

export function StorageCleanupPanel({notify}:{notify:(m:string,e?:boolean)=>void}){
 const {t}=useI18n();
 const [overview,setOverview]=useState<StorageOverview|null>(null);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState('');
 const [confirm,setConfirm]=useState<{target:'cache'|'backups'|'java';javaName?:string;label:string}|null>(null);

 const fmtSize=(bytes:number)=>{
  if(bytes<1024)return `${bytes} ${t('Б','B')}`;
  if(bytes<1048576)return `${(bytes/1024).toFixed(1)} ${t('КБ','KB')}`;
  if(bytes<1073741824)return `${(bytes/1048576).toFixed(1)} ${t('МБ','MB')}`;
  return `${(bytes/1073741824).toFixed(2)} ${t('ГБ','GB')}`;
 };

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
   notify(res.linked?t(`Связано файлов: ${res.linked}, освобождено ${fmtSize(res.savedBytes)}`,`Linked ${res.linked} files, saved ${fmtSize(res.savedBytes)}`):t('Все одинаковые моды уже связаны через общий пул','All duplicate mods are already hardlinked'));
   await refresh();
  }catch(e){notify(String(e),true)}
  finally{setBusy('')}
 };

 if(loading&&!overview)return <p className="muted"><span className="spinner"/> {t('Подсчитываем размер сборок и кеша…','Calculating instance and cache sizes…')}</p>;
 if(!overview)return null;

 return <div className="storage-tools">
  <div className="detail-section">
   <h3>{t('Общий пул модов (hardlinks)','Shared Mod Pool (Hardlinks)')}</h3>
   <p className="muted">{overview.pool.hardlinksSupported?t('Жёсткие ссылки NTFS активны: одинаковые моды не дублируются на диске.','NTFS hardlinks active: duplicate mods are stored once on disk.'):t('Жёсткие ссылки недоступны на этом диске — используется обычное копирование.','Hardlinks unavailable on this drive — using regular copy.')} {t('Связано файлов','Shared files')}: {overview.pool.sharedFiles}, {t('сэкономлено','saved')}: <strong>{fmtSize(overview.pool.savedBytes)}</strong>.</p>
   {overview.pool.hardlinksSupported&&<button type="button" className="button" disabled={!!busy} onClick={()=>void dedupPool()}><Icon name="spark" size={16}/>{busy==='pool'?t('Связываем…','Linking…'):t('Связать дубликаты в пул','Link duplicates into pool')}</button>}
  </div>

  <div className="detail-section">
   <h3>{t('Размер сборок на диске','Instance Disk Usage')}</h3>
   {overview.instances.length?<div className="storage-list">{overview.instances.map(i=><div key={i.id} className="storage-row"><div><strong>{i.name}</strong><small>Minecraft {i.version} · {i.loader} · {t('файлов','files')}: {i.files}</small></div><code>{fmtSize(i.bytes)}</code></div>)}</div>:<p className="muted">{t('Сборок пока нет.','No instances yet.')}</p>}
  </div>

  <div className="detail-section">
   <h3>{t('Очистка кеша, бэкапов и неиспользуемой Java','Cleanup Cache, Backups & Unused Java')}</h3>
   <div className="storage-list">
    <div className="storage-row"><div><strong>{t('Кеш загрузок','Download Cache')}</strong><small>{t('Файлов','Files')}: {overview.cache.count}</small></div><div className="storage-row-act"><code>{fmtSize(overview.cache.bytes)}</code><button type="button" className="button" disabled={!!busy||!overview.cache.bytes} onClick={()=>setConfirm({target:'cache',label:t('Очистить кеш загрузок (общий пул модов сохранится)?','Clear download cache (shared mod pool is kept)?')})}>{t('Очистить','Clear')}</button></div></div>
    <div className="storage-row"><div><strong>{t('Резервные копии','Backups')}</strong><small>{t('Удалённые сборки и снимки','Removed packs & snapshots')}: {overview.backups.count} {t('файлов','files')}</small></div><div className="storage-row-act"><code>{fmtSize(overview.backups.bytes)}</code><button type="button" className="button" disabled={!!busy||!overview.backups.bytes} onClick={()=>setConfirm({target:'backups',label:t('Удалить все резервные копии из backups/? Это действие необратимо.','Delete all backups in backups/? This cannot be undone.')})}>{t('Очистить','Clear')}</button></div></div>
    {overview.unusedJavas.map(j=><div key={j.name} className="storage-row"><div><strong>{t('Неиспользуемая Java','Unused Java')} {j.major??''}</strong><small>{j.name}</small></div><div className="storage-row-act"><code>{fmtSize(j.bytes)}</code><button type="button" className="button danger subtle" disabled={!!busy} onClick={()=>setConfirm({target:'java',javaName:j.name,label:t(`Удалить неиспользуемую Java (${j.name})?`,`Remove unused Java (${j.name})?`)})}>{t('Удалить','Delete')}</button></div></div>)}
   </div>
  </div>

  {confirm&&<div className="inline-confirm"><p>{confirm.label}</p><button type="button" className="button" onClick={()=>setConfirm(null)}>{t('Отмена','Cancel')}</button><button type="button" className="button danger" disabled={!!busy} onClick={()=>void runCleanup()}>{busy?t('Удаляем…','Deleting…'):t('Подтвердить удаление','Confirm delete')}</button></div>}
 </div>;
}
