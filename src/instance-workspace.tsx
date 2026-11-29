import {RuntimeControls} from './runtime-controls';
import {useState,useEffect,useRef} from 'react';
import {api,type Instance} from './api';
import {Icon} from './icons';
import {Emblem,emblemForLoader} from './instance-icons';
import {HealthPanel} from './health';
import {WorldsPanel} from './worlds';

const fileCount=new Intl.PluralRules('ru');
const fileLabels={one:'файл',few:'файла',many:'файлов',other:'файла',zero:'файлов',two:'файла'};
type Entry={filename:string;enabled:boolean;size:number;projectId:string|null;title?:string;iconUrl?:string;description?:string;slug?:string};
type UpdateReport={updates:{projectId:string;filename:string;currentVersion:string;latestVersion:string;latestId:string}[];checked:number;failed:number;skipped:number};
type SnapshotItem={id:string;createdAt:number;modCount:number};
type ModVersion={id:string;versionNumber:string;name:string;versionType:string;datePublished:string};
type ConflictWarn={modName:string;reason:string;severity:string};

export function InstanceWorkspace({instance,icon,bannerAscii,bannerColor,onBack,onCatalog,onPlay,onSettings,onRepair,onShare,notify}:{instance:Instance;icon?:string;bannerAscii?:string;bannerColor?:string;onBack:()=>void;onCatalog:()=>void;onPlay:()=>void;onSettings:()=>void;onRepair:()=>void;onShare:()=>void;notify:(m:string,e?:boolean)=>void}){
 const [section,setSection]=useState('content');
 useEffect(()=>{const open=()=>setSection('runtime');document.addEventListener('lumos-runtime',open);return()=>document.removeEventListener('lumos-runtime',open)},[]);
 const [kind,setKind]=useState('mod'),[files,setFiles]=useState<Entry[]>([]),[query,setQuery]=useState(''),[loading,setLoading]=useState(true),[filter,setFilter]=useState('all'),[sort,setSort]=useState('name'),[pending,setPending]=useState(''),[remove,setRemove]=useState<Entry|null>(null);
 const generation=useRef(0);
 const [updateReport,setUpdateReport]=useState<UpdateReport|null>(null),[checkingUpdates,setCheckingUpdates]=useState(false),[updatingAll,setUpdatingAll]=useState(false),[verifying,setVerifying]=useState(false);
 const [snapshots,setSnapshots]=useState<SnapshotItem[]>([]),[rollingBack,setRollingBack]=useState(false);
 const [conflicts,setConflicts]=useState<ConflictWarn[]>([]);
 const [versionEntry,setVersionEntry]=useState<Entry|null>(null),[versions,setVersions]=useState<ModVersion[]>([]),[versionsLoading,setVersionsLoading]=useState(false),[switchingVersion,setSwitchingVersion]=useState('');

 const load=async()=>{
  const request=++generation.current;setLoading(true);
  try{
   const local=await api<Entry[]>('instance_files',{id:instance.id,kind});
   if(request!==generation.current)return;
   setFiles(local);setLoading(false);
   const [decorated,snaps,conf]=await Promise.all([
    api<Entry[]>('decorated_files',{id:instance.id,kind}),
    kind==='mod'?api<SnapshotItem[]>('list_update_snapshots',{id:instance.id}).catch(()=>[]):Promise.resolve([]),
    kind==='mod'?api<{warnings:ConflictWarn[]}>('mod_conflicts',{id:instance.id}).catch(()=>({warnings:[]})):Promise.resolve({warnings:[]}),
   ]);
   if(request===generation.current){
    setFiles(decorated);
    if(kind==='mod'){setSnapshots(snaps);setConflicts(conf.warnings);}
   }
  }catch(e){if(request===generation.current)notify(String(e),true)}
  finally{if(request===generation.current)setLoading(false)}
 };

 useEffect(()=>{setUpdateReport(null);setVersionEntry(null);void load();return()=>{generation.current++}},[instance.id,kind]);

 const checkUpdates=async()=>{const token=generation.current;setCheckingUpdates(true);setUpdateReport(null);try{const report=await api<UpdateReport>('check_content_updates',{id:instance.id,kind});if(token===generation.current)setUpdateReport(report)}catch(e){notify(String(e),true)}finally{setCheckingUpdates(false)}};
 const updateAll=async()=>{setUpdatingAll(true);setUpdateReport(null);try{const result=await api<{updated:number;failed:number;total?:number;message:string}>('update_all_content',{id:instance.id,kind});notify(result.message);await load()}catch(e){notify(String(e),true)}finally{setUpdatingAll(false)}};
 const verifyIntegrity=async()=>{setVerifying(true);try{const res=await api<{checked:number;repaired:string[];failed:string[]}>('verify_content_integrity',{id:instance.id});if(res.repaired.length){notify(`Восстановлено повреждённых файлов: ${res.repaired.join(', ')}`);await load()}else if(res.failed.length){notify(`Не удалось восстановить: ${res.failed.join(', ')}`,true)}else{notify(`Проверено файлов (SHA-512): ${res.checked}. Все целы.`)} }catch(e){notify(String(e),true)}finally{setVerifying(false)}};
 const rollback=async(snapshotId?:string)=>{setRollingBack(true);try{const msg=await api<string>('rollback_update_snapshot',{id:instance.id,snapshotId:snapshotId||null});notify(msg);await load()}catch(e){notify(String(e),true)}finally{setRollingBack(false)}};

 const openVersions=async(f:Entry)=>{
  if(!f.projectId||f.projectId.startsWith('curseforge:'))return;
  setVersionEntry(f);setVersions([]);setVersionsLoading(true);
  try{setVersions(await api<ModVersion[]>('project_versions',{id:instance.id,project:f.projectId,kind}))}
  catch(e){notify(String(e),true);setVersionEntry(null)}
  finally{setVersionsLoading(false)}
 };

 const applyVersion=async(versionId:string)=>{
  if(!versionEntry?.projectId)return;
  setSwitchingVersion(versionId);
  try{
   await api('switch_content_version',{id:instance.id,project:versionEntry.projectId,kind,versionId});
   notify(`Версия дополнения «${versionEntry.title||versionEntry.filename}» изменена`);
   setVersionEntry(null);
   await load();
  }catch(e){notify(String(e),true)}
  finally{setSwitchingVersion('')}
 };

 const run=async(file:Entry,command:string,args:Record<string,unknown>)=>{setPending(file.filename);try{await api(command,{id:instance.id,kind,filename:file.filename,...args});await load()}catch(e){notify(String(e),true)}finally{setPending('')}};
 const visible=files.filter(f=>`${f.title||''} ${f.filename}`.toLowerCase().includes(query.toLowerCase())&&(filter==='all'||(filter==='enabled'?f.enabled:!f.enabled))).sort((a,b)=>sort==='size'?b.size-a.size:(a.title||a.filename).localeCompare(b.title||b.filename,'ru',{numeric:true}));

 return <section className="instance-workspace"><button className="text-button" onClick={onBack}>‹ К сборкам</button><div className="instance-workspace-heading"><div className="workspace-emblem"><Emblem variant={icon||emblemForLoader(instance.loader)}/></div><div><h1>{instance.name}</h1><p>{instance.loader} · Minecraft {instance.version} · {files.length} {fileLabels[fileCount.select(files.length)]} в разделе</p>{bannerAscii?.trim()&&<pre className="instance-ascii-banner" style={bannerColor?{color:bannerColor}:undefined}>{bannerAscii}</pre>}</div><div className="heading-actions"><button className="button" onClick={onShare}><Icon name="external" size={17}/>Поделиться</button><button className="button" onClick={onSettings}><Icon name="settings" size={17}/>Настроить</button><button className="button primary" onClick={onPlay}><Icon name={instance.installed?'play':'download'} size={17}/>{instance.installed?'Играть':'Установить игру'}</button></div></div><div className="workspace-body"><nav className="workspace-tabs" aria-label="Разделы сборки">
 {([['content','instances','Контент'],['runtime','play','Запуск и память'],['health','shield','Диагностика'],['worlds','instances','Миры']] as const).map(([id,icon,label])=><button key={id} className={section===id?'active':''} aria-pressed={section===id} onClick={()=>setSection(id)}><Icon name={icon} size={17}/>{label}</button>)}
 <button onClick={()=>void api('open_folder',{id:instance.id}).catch(e=>notify(String(e),true))}><Icon name="folder" size={17}/>Файлы и миры</button></nav><div className="workspace-pane" key={section==='content'?kind:section}>{section==='runtime'?<RuntimeControls id={instance.id} notify={notify}/>:section==='worlds'?<WorldsPanel id={instance.id} notify={notify}/>:section==='health'?<HealthPanel id={instance.id} onRepair={onRepair} notify={notify}/>:<>
 <div className="workspace-content-toolbar"><div className="catalog-tabs">{[['mod','Моды'],['resourcepack','Ресурспаки'],['shader','Шейдеры']].map(([id,title])=><button className={kind===id?'active':''} key={id} onClick={()=>setKind(id)}>{title}</button>)}</div><div className="heading-actions"><button className="button" disabled={checkingUpdates||updatingAll||rollingBack||verifying||!!pending} onClick={()=>void checkUpdates()}><Icon name="refresh" size={17}/>{checkingUpdates?'Проверяем…':'Проверить обновления'}</button><button className="button" disabled={checkingUpdates||updatingAll||rollingBack||verifying||!!pending} onClick={()=>void updateAll()}><Icon name="download" size={17}/>{updatingAll?'Обновляем…':'Обновить всё'}</button><button className="button" disabled={checkingUpdates||updatingAll||rollingBack||verifying||!!pending} onClick={()=>void verifyIntegrity()} title="Проверить SHA-512 установленных файлов и автоматически восстановить повреждённые"><Icon name="shield" size={17}/>{verifying?'Проверка…':'Целостность'}</button>{kind==='mod'&&snapshots.length>0&&<button className="button" disabled={rollingBack||updatingAll||!!pending} onClick={()=>void rollback()} title="Восстановить моды и config/ из снимка до последнего обновления"><Icon name="refresh" size={17}/>{rollingBack?'Откат…':'Откатить обновление'}</button>}<button className="button" onClick={()=>void api<number>('import_local_content',{id:instance.id,kind}).then(async n=>{if(n){notify(`Добавлено файлов: ${n}`);await load()}}).catch(e=>notify(String(e),true))}><Icon name="folder" size={17}/>Из файла</button><button className="button primary" onClick={onCatalog}><Icon name="plus" size={17}/>Добавить из каталога</button></div></div>

 {kind==='mod'&&conflicts.length>0&&<div className="inline-error conflict-banner" role="status"><strong>Замечены предупреждения совместимости ({conflicts.length}):</strong> {conflicts.slice(0,3).map((c,i)=><span key={i}>{c.modName}: {c.reason}{i<Math.min(conflicts.length,3)-1?' · ':''}</span>)}</div>}

 {kind==='mod'&&snapshots.length>0&&<details className="snapshots-disclosure"><summary>Снимки до обновления ({snapshots.length})</summary><div className="snapshots-list">{snapshots.map(s=><div key={s.id} className="snapshot-row"><span>{new Date(s.createdAt*1000).toLocaleString('ru-RU')} · модов: {s.modCount}</span><button type="button" className="button" disabled={rollingBack} onClick={()=>void rollback(s.id)}>Восстановить</button></div>)}</div></details>}

 <div className="toolbar"><div className="search-field"><Icon name="search" size={17}/><input placeholder="Поиск среди установленных файлов" value={query} onChange={e=>setQuery(e.target.value)}/></div><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Все ({files.length})</option><option value="enabled">Включённые ({files.filter(f=>f.enabled).length})</option><option value="disabled">Выключенные ({files.filter(f=>!f.enabled).length})</option></select><select aria-label="Сортировка дополнений" value={sort} onChange={e=>setSort(e.target.value)}><option value="name">По названию</option><option value="size">По размеру</option></select><button className="icon-button" title="Обновить список" onClick={()=>void load()}><Icon name="refresh"/></button></div>

 {checkingUpdates&&<div className="update-check-status" role="status">Проверяем установленные версии и совместимость. <button className="text-button" onClick={()=>void api('cancel_task')}>Отменить</button></div>}
 {updateReport&&<section className="update-report" aria-label="Результат проверки обновлений"><div><strong>{updateReport.updates.length?`Доступны обновления: ${updateReport.updates.length}`:updateReport.failed?'Проверка завершена с ошибками':!updateReport.checked?'Нет файлов Modrinth для проверки':'Более новых версий не найдено'}</strong><p>Проверено: {updateReport.checked}. Ошибок: {updateReport.failed}. Пропущено: {updateReport.skipped}. Проверяются установленные через Lumos файлы Modrinth; локальные файлы и CurseForge не проверяются.</p></div>{updateReport.updates.map(u=><div className="update-report-row" key={u.projectId}><span><strong>{files.find(f=>f.filename===u.filename)?.title||u.filename}</strong><small>{u.currentVersion} → {u.latestVersion}</small></span><button className="button" onClick={()=>void api('open_project',{slug:u.projectId}).catch(e=>notify(String(e),true))}>Страница проекта</button></div>)}<p className="form-hint">Файлы не изменены. Перед обновлением автоматически сохраняется снимок модов и config/.</p></section>}

 {versionEntry&&<section className="version-switcher" aria-label="Выбор версии мода">
  <div className="version-switcher-head"><strong>Смена версии: {versionEntry.title||versionEntry.filename}</strong><button type="button" className="icon-button" aria-label="Закрыть выбор версии" onClick={()=>setVersionEntry(null)}><Icon name="close" size={16}/></button></div>
  {versionsLoading?<p className="muted"><span className="spinner"/> Загружаем совместимые версии Modrinth…</p>:versions.length?<div className="version-switcher-list">{versions.map(v=><div key={v.id} className="version-switcher-row"><div><strong>{v.versionNumber}</strong> <small>({v.versionType}) · {new Date(v.datePublished).toLocaleDateString('ru-RU')}</small></div><button type="button" className="button" disabled={!!switchingVersion} onClick={()=>void applyVersion(v.id)}>{switchingVersion===v.id?'Устанавливаем…':'Поставить'}</button></div>)}</div>:<p className="muted">Совместимых версий на Modrinth не найдено.</p>}
 </section>}

 {loading?<div className="empty"><span className="spinner"/></div>:visible.length?<div className="installed-table"><div className="installed-table-head"><span>Дополнение</span><span>Размер</span><span>Действия</span></div>{visible.map(f=><div className={`installed-row ${!f.enabled?'disabled':''}`} key={f.filename}><div className="installed-name"><span className="installed-file-icon">{f.iconUrl?<img src={f.iconUrl} alt="" loading="lazy" onError={e=>{e.currentTarget.style.display='none'}}/>:<Icon name={kind==='mod'?'instances':kind==='shader'?'spark':'image'} size={22}/>}</span><div><strong title={f.filename}>{f.title||f.filename.replace(/\.disabled$/,'')}</strong><small>{f.projectId?.startsWith('curseforge:')?'CurseForge':f.projectId?`Modrinth · ${f.slug||f.projectId}`:'Локальный файл'}{!f.enabled?' · выключено':''}</small></div></div><span className="file-size">{(f.size/1048576).toFixed(1)} МБ</span><div className="installed-row-actions">{f.projectId&&!f.projectId.startsWith('curseforge:')&&<button type="button" className="text-button" disabled={!!pending} onClick={()=>void openVersions(f)}>Версия</button>}<button role="switch" aria-label={`Включить ${f.filename}`} aria-checked={f.enabled} disabled={!!pending} className={`switch ${f.enabled?'on':''}`} onClick={()=>void run(f,'toggle_content',{enabled:!f.enabled})}/><button className="icon-button" title="Убрать из сборки" disabled={!!pending} onClick={()=>setRemove(f)}><Icon name="trash" size={16}/></button></div></div>)}</div>:<div className="empty"><img className="content-empty-art" src={query||filter!=='all'?'/art/generated/02.webp':'/art/generated/11.webp'} alt=""/><h3>{query?'Ничего не найдено':filter!=='all'?'Подходящих файлов нет':'Здесь появятся дополнения'}</h3><pre className="ascii-strip" aria-hidden="true">· ˖ ✦ ˖ · ˖ ✦ ˖ · ˖ ✦ ˖ ·</pre><p>{query?'Попробуйте другое название или сбросьте поиск.':filter!=='all'?'Измените фильтр, чтобы увидеть остальные файлы.':'Добавляйте контент из каталога прямо в эту сборку. Файлы устанавливаются автоматически.'}</p>{query||filter!=='all'?<button className="button" onClick={()=>{setQuery('');setFilter('all')}}>Показать все файлы</button>:<button className="button primary" onClick={onCatalog}><Icon name="plus" size={17}/>Открыть каталог для сборки</button>}</div>}
 {remove&&<div className="inline-confirm"><p>Убрать «{remove.filename}»? Файл будет сохранён в резервной папке.</p><button className="button" onClick={()=>setRemove(null)}>Отмена</button><button className="button danger" onClick={()=>{void run(remove,'remove_content',{});setRemove(null)}}>Убрать из сборки</button></div>}
 </>}</div></div></section>;
}
