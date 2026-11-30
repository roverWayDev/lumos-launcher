import {RuntimeControls} from './runtime-controls';
import {useState,useEffect,useRef} from 'react';
import {api,type Instance} from './api';
import {Icon} from './icons';
import {CachedImage} from './cached-image';
import {Emblem,emblemForLoader} from './instance-icons';
import {HealthPanel} from './health';
import {WorldsPanel} from './worlds';
import {ScreenshotsPanel} from './screenshots-panel';
import {useI18n} from './i18n';

const fileCount=new Intl.PluralRules('ru');
const fileLabels={one:'файл',few:'файла',many:'файлов',other:'файла',zero:'файлов',two:'файла'};
type Entry={filename:string;enabled:boolean;size:number;projectId:string|null;title?:string;iconUrl?:string;description?:string;slug?:string};
type UpdateReport={updates:{projectId:string;filename:string;currentVersion:string;latestVersion:string;latestId:string}[];checked:number;failed:number;skipped:number};
type SnapshotItem={id:string;createdAt:number;modCount:number};
type ModVersion={id:string;versionNumber:string;name:string;versionType:string;datePublished:string};
type ConflictWarn={modName:string;reason:string;severity:string};

export function InstanceWorkspace({instance,icon,bannerAscii,bannerColor,onBack,onCatalog,onPlay,onPlayWorld,onSettings,onRepair,onShare,notify}:{instance:Instance;icon?:string;bannerAscii?:string;bannerColor?:string;onBack:()=>void;onCatalog:()=>void;onPlay:()=>void;onPlayWorld?:(world:string)=>void;onSettings:()=>void;onRepair:()=>void;onShare:()=>void;notify:(m:string,e?:boolean)=>void}){
 const {lang,t}=useI18n();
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

 return <section className="instance-workspace"><button className="text-button" onClick={onBack}>{t('‹ К сборкам','‹ Back to Instances')}</button><div className="instance-workspace-heading"><div className="workspace-emblem"><Emblem variant={icon||emblemForLoader(instance.loader)}/></div><div><h1>{instance.name}</h1><p>{instance.loader} · Minecraft {instance.version} · {files.length} {lang==='en'?'items':fileLabels[fileCount.select(files.length)]}</p>{bannerAscii?.trim()&&<pre className="instance-ascii-banner" style={bannerColor?{color:bannerColor}:undefined}>{bannerAscii}</pre>}</div><div className="heading-actions"><button className="button" onClick={onShare}><Icon name="external" size={17}/>{t('Поделиться','Share')}</button><button className="button" onClick={onSettings}><Icon name="settings" size={17}/>{t('Настроить','Settings')}</button><button className="button primary" onClick={onPlay}><Icon name={instance.installed?'play':'download'} size={17}/>{instance.installed?t('Играть','Play'):t('Установить игру','Install Game')}</button></div></div><div className="workspace-body"><nav className="workspace-tabs" aria-label={t('Разделы сборки','Instance sections')}>
 {([['content','instances',t('Контент','Content')],['runtime','play',t('Запуск и память','Launch & Java')],['health','shield',t('Диагностика','Diagnostics')],['worlds','instances',t('Миры','Worlds')],['screenshots','image',t('Скриншоты','Screenshots')]] as const).map(([id,icon,label])=><button key={id} className={section===id?'active':''} aria-pressed={section===id} onClick={()=>setSection(id)}><Icon name={icon} size={17}/>{label}</button>)}
 <button onClick={()=>void api('open_folder',{id:instance.id}).catch(e=>notify(String(e),true))}><Icon name="folder" size={17}/>{t('Файлы и миры','Files & Worlds')}</button></nav><div className="workspace-pane" key={section==='content'?kind:section}>{section==='runtime'?<RuntimeControls id={instance.id} notify={notify}/>:section==='worlds'?<WorldsPanel id={instance.id} canQuickPlay={instance.installed} onPlayWorld={onPlayWorld} notify={notify}/>:section==='screenshots'?<ScreenshotsPanel id={instance.id} notify={notify}/>:section==='health'?<HealthPanel id={instance.id} onRepair={onRepair} notify={notify}/>:<>
 <div className="workspace-content-toolbar"><div className="catalog-tabs">{[['mod',t('Моды','Mods')],['resourcepack',t('Ресурспаки','Resource Packs')],['shader',t('Шейдеры','Shaders')]].map(([id,title])=><button className={kind===id?'active':''} key={id} onClick={()=>setKind(id)}>{title}</button>)}</div><div className="heading-actions"><button className="button" disabled={checkingUpdates||updatingAll||rollingBack||verifying||!!pending} onClick={()=>void checkUpdates()}><Icon name="refresh" size={17}/>{checkingUpdates?t('Проверяем…','Checking…'):t('Проверить обновления','Check Updates')}</button><button className="button" disabled={checkingUpdates||updatingAll||rollingBack||verifying||!!pending} onClick={()=>void updateAll()}><Icon name="download" size={17}/>{updatingAll?t('Обновляем…','Updating…'):t('Обновить всё','Update All')}</button><button className="button" disabled={checkingUpdates||updatingAll||rollingBack||verifying||!!pending} onClick={()=>void verifyIntegrity()} title={t('Проверить SHA-512 установленных файлов и автоматически восстановить повреждённые','Verify SHA-512 hashes and auto-repair damaged mods')}><Icon name="shield" size={17}/>{verifying?t('Проверка…','Checking…'):t('Целостность','Verify SHA-512')}</button>{kind==='mod'&&snapshots.length>0&&<button className="button" disabled={rollingBack||updatingAll||!!pending} onClick={()=>void rollback()} title={t('Восстановить моды и config/ из снимка до последнего обновления','Restore mods and config/ from last snapshot')}><Icon name="refresh" size={17}/>{rollingBack?t('Откат…','Rolling back…'):t('Откатить обновление','Rollback Update')}</button>}<button className="button" onClick={()=>void api<number>('import_local_content',{id:instance.id,kind}).then(async n=>{if(n){notify(`${t('Добавлено файлов','Added files')}: ${n}`);await load()}}).catch(e=>notify(String(e),true))}><Icon name="folder" size={17}/>{t('Из файла','From file')}</button><button className="button primary" onClick={onCatalog}><Icon name="plus" size={17}/>{t('Добавить из каталога','Add from Catalog')}</button></div></div>

 {kind==='mod'&&conflicts.length>0&&<div className="inline-error conflict-banner" role="status"><strong>{t('Замечены предупреждения совместимости','Compatibility warnings')} ({conflicts.length}):</strong> {conflicts.slice(0,3).map((c,i)=><span key={i}>{c.modName}: {c.reason}{i<Math.min(conflicts.length,3)-1?' · ':''}</span>)}</div>}

 {kind==='mod'&&snapshots.length>0&&<details className="snapshots-disclosure"><summary>{t('Снимки до обновления','Update Snapshots')} ({snapshots.length})</summary><div className="snapshots-list">{snapshots.map(s=><div key={s.id} className="snapshot-row"><span>{new Date(s.createdAt*1000).toLocaleString(lang==='en'?'en-US':'ru-RU')} · {t('модов','mods')}: {s.modCount}</span><button type="button" className="button" disabled={rollingBack} onClick={()=>void rollback(s.id)}>{t('Восстановить','Restore')}</button></div>)}</div></details>}

 <div className="toolbar"><div className="search-field"><Icon name="search" size={17}/><input placeholder={t('Поиск среди установленных файлов','Search installed files')} value={query} onChange={e=>setQuery(e.target.value)}/></div><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">{t('Все','All')} ({files.length})</option><option value="enabled">{t('Включённые','Enabled')} ({files.filter(f=>f.enabled).length})</option><option value="disabled">{t('Выключенные','Disabled')} ({files.filter(f=>!f.enabled).length})</option></select><select aria-label={t('Сортировка дополнений','Sort')} value={sort} onChange={e=>setSort(e.target.value)}><option value="name">{t('По названию','Name')}</option><option value="size">{t('По размеру','Size')}</option></select><button className="icon-button" title={t('Обновить список','Refresh')} onClick={()=>void load()}><Icon name="refresh"/></button></div>

 {checkingUpdates&&<div className="update-check-status" role="status">{t('Проверяем установленные версии и совместимость.','Checking installed versions and compatibility.')} <button className="text-button" onClick={()=>void api('cancel_task')}>{t('Отменить','Cancel')}</button></div>}
 {updateReport&&<section className="update-report" aria-label={t('Результат проверки обновлений','Update check results')}><div><strong>{updateReport.updates.length?`${t('Доступны обновления','Updates available')}: ${updateReport.updates.length}`:updateReport.failed?t('Проверка завершена с ошибками','Completed with errors'):!updateReport.checked?t('Нет файлов Modrinth для проверки','No Modrinth files to check'):t('Более новых версий не найдено','All mods up to date')}</strong><p>{t(`Проверено: ${updateReport.checked}. Ошибок: ${updateReport.failed}. Пропущено: ${updateReport.skipped}.`,`Checked: ${updateReport.checked}. Failed: ${updateReport.failed}. Skipped: ${updateReport.skipped}.`)}</p></div>{updateReport.updates.map(u=><div className="update-report-row" key={u.projectId}><span><strong>{files.find(f=>f.filename===u.filename)?.title||u.filename}</strong><small>{u.currentVersion} → {u.latestVersion}</small></span><button className="button" onClick={()=>void api('open_project',{slug:u.projectId}).catch(e=>notify(String(e),true))}>{t('Страница проекта','Open project')}</button></div>)}</section>}

 {versionEntry&&<section className="version-switcher" aria-label={t('Выбор версии мода','Switch mod version')}>
  <div className="version-switcher-head"><strong>{t('Смена версии','Switch version')}: {versionEntry.title||versionEntry.filename}</strong><button type="button" className="icon-button" aria-label={t('Закрыть','Close')} onClick={()=>setVersionEntry(null)}><Icon name="close" size={16}/></button></div>
  {versionsLoading?<p className="muted"><span className="spinner"/> {t('Загружаем совместимые версии Modrinth…','Loading compatible Modrinth versions…')}</p>:versions.length?<div className="version-switcher-list">{versions.map(v=><div key={v.id} className="version-switcher-row"><div><strong>{v.versionNumber}</strong> <small>({v.versionType}) · {new Date(v.datePublished).toLocaleDateString(lang==='en'?'en-US':'ru-RU')}</small></div><button type="button" className="button" disabled={!!switchingVersion} onClick={()=>void applyVersion(v.id)}>{switchingVersion===v.id?t('Устанавливаем…','Installing…'):t('Поставить','Install')}</button></div>)}</div>:<p className="muted">{t('Совместимых версий на Modrinth не найдено.','No compatible Modrinth builds found.')}</p>}
 </section>}

 {loading?<div className="empty"><span className="spinner"/></div>:visible.length?<div className="installed-table"><div className="installed-table-head"><span>{t('Дополнение','Content')}</span><span>{t('Размер','Size')}</span><span>{t('Действия','Actions')}</span></div>{visible.map(f=><div className={`installed-row ${!f.enabled?'disabled':''}`} key={f.filename}><div className="installed-name"><span className="installed-file-icon">{f.iconUrl?<CachedImage src={f.iconUrl} alt="" fallback={<Icon name={kind==='mod'?'instances':kind==='shader'?'spark':'image'} size={22}/>}/>:<Icon name={kind==='mod'?'instances':kind==='shader'?'spark':'image'} size={22}/>}</span><div><strong title={f.filename}>{f.title||f.filename.replace(/\.disabled$/,'')}</strong><small>{f.projectId?.startsWith('curseforge:')?'CurseForge':f.projectId?`Modrinth · ${f.slug||f.projectId}`:t('Локальный файл','Local file')}{!f.enabled?t(' · выключено',' · disabled'):''}</small></div></div><span className="file-size">{(f.size/1048576).toFixed(1)} {t('МБ','MB')}</span><div className="installed-row-actions">{f.projectId&&!f.projectId.startsWith('curseforge:')&&<button type="button" className="text-button" disabled={!!pending} onClick={()=>void openVersions(f)}>{t('Версия','Version')}</button>}<button role="switch" aria-label={`Toggle ${f.filename}`} aria-checked={f.enabled} disabled={!!pending} className={`switch ${f.enabled?'on':''}`} onClick={()=>void run(f,'toggle_content',{enabled:!f.enabled})}/><button className="icon-button" title={t('Убрать из сборки','Remove')} disabled={!!pending} onClick={()=>setRemove(f)}><Icon name="trash" size={16}/></button></div></div>)}</div>:<div className="empty"><img className="content-empty-art" src={query||filter!=='all'?'/art/generated/02.webp':'/art/generated/11.webp'} alt=""/><h3>{query?t('Ничего не найдено','Nothing found'):filter!=='all'?t('Подходящих файлов нет','No matching items'):t('Здесь появятся дополнения','Your content appears here')}</h3><pre className="ascii-strip" aria-hidden="true">· ˖ ✦ ˖ · ˖ ✦ ˖ · ˖ ✦ ˖ ·</pre><p>{query?t('Попробуйте другое название или сбросьте поиск.','Try another name or reset filters.'):filter!=='all'?t('Измените фильтр, чтобы увидеть остальные файлы.','Change filter to see other items.'):t('Добавляйте контент из каталога прямо в эту сборку.','Install mods, resource packs, and shaders from the catalog.')}</p>{query||filter!=='all'?<button className="button" onClick={()=>{setQuery('');setFilter('all')}}>{t('Показать все файлы','Show all')}</button>:<button className="button primary" onClick={onCatalog}><Icon name="plus" size={17}/>{t('Открыть каталог для сборки','Browse Catalog')}</button>}</div>}
 {remove&&<div className="inline-confirm"><p>{t(`Убрать «${remove.filename}»? Файл будет сохранён в резервной папке.`,`Remove "${remove.filename}"? A backup copy will be kept.`)}</p><button className="button" onClick={()=>setRemove(null)}>{t('Отмена','Cancel')}</button><button className="button danger" onClick={()=>{void run(remove,'remove_content',{});setRemove(null)}}>{t('Убрать из сборки','Remove')}</button></div>}
 </>}</div></div></section>;
}
