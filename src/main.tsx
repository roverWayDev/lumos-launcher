import {CommandPalette,type QuickAction} from './command-palette';
import {RuntimeControls} from './runtime-controls';
import {CurseForgeCatalog} from './curseforge';
import {LinkInstaller} from './link-installer';
const LauncherImport=React.lazy(()=>import('./launcher-import').then(m=>({default:m.LauncherImport})));
const CreateStudio=React.lazy(()=>import('./create-modal').then(m=>({default:m.CreateStudio})));
import type {CreateSubmitPayload} from './create-modal';
import {cachedSearch,peekSearch} from './catalog-cache';
import {useOriginalTheme} from './original-theme';
import {visualThemes} from './visual-themes';
import React,{useState,useEffect,useRef,useCallback,useMemo} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {listen} from '@tauri-apps/api/event';
import {getCurrentWindow,LogicalSize} from '@tauri-apps/api/window';
import {api,desktop,type Instance,type Snapshot,type Version,type Task,type AsciiConfigDto} from './api';
import {Icon,OwnerBadge,isReservedOwner} from './icons';
import {StateArt,type StateArtName} from './state-art';
const SkinStudio=React.lazy(()=>import('./skins').then(m=>({default:m.SkinStudio})));
import {ScenePicker,Atmosphere,scenes} from './themes';
import {Emblem,InstanceIconPicker,coverForIcon,emblemForLoader,instanceEmblems} from './instance-icons';
const ProjectDrawer=React.lazy(()=>import('./project').then(m=>({default:m.ProjectDrawer}))); 
import {InstanceWorkspace} from './instance-workspace';
import {Welcome} from './welcome';
import {CloudAccount,CloudPresence,ServerSetup} from './cloud-account';
import {getCloud} from './cloud';
const LegalModal=React.lazy(()=>import('./legal').then(m=>({default:m.LegalModal})));
import {CachedImage} from './cached-image';
import {MicrosoftAuthPanel} from './microsoft-auth';
const LogMonitor=React.lazy(()=>import('./log-monitor').then(m=>({default:m.LogMonitor})));
import {StorageCleanupPanel} from './storage-panel';
import {ServerStatusPanel} from './server-status';
import {InstanceBannerEditor} from './instance-banner-editor';
import {LangContext,resolveLang,tr,useI18n,type Lang} from './i18n';
const FriendsPage=React.lazy(()=>import('./friends').then(m=>({default:m.FriendsPage})));
import {StartupScreen} from './startup';
import {AppearanceEffects} from './appearance-effects';
import {Snowfall} from './ui/Snowfall';
import {Customization,wallpapers} from './customization';
import {SharePanel,ImportLink} from './share';
import {AsciiScene} from './ui/ascii/AsciiScene';
import {applyAsciiSettings} from './ui/ascii/engine';
import {loaderScene} from './ui/ascii/registry';
import {InstallProgress} from './ui/install/InstallProgress';
import {useInstall,stageLabel} from './ui/install/useInstall';
import {ScrambleText,useTypingPlaceholder} from './ui/text-fx';
import {SessionTimer} from './ui/session-timer';
import {ActivityStats} from './ui/activity';
import './ascii.css';
import './style.css';
import './modern.css';
import './dashboard.css';
import './refined.css';
import './effects.css';
import './startup.css';
import './social.css';
import './skins-extra.css';
import {NavigationArt} from './navigation-art';
const nav=[['home','Главная'],['instances','Сборки'],['catalog','Каталог'],['skins','Скины'],['friends','Друзья']] as const;
const initial:Snapshot={instances:[],profiles:[],settings:{},dataPath:''};
type Hit={project_id:string;slug:string;title:string;author:string;description:string;icon_url:string;featured_gallery?:string;downloads:number;follows:number;versions:string[];categories:string[];date_modified:string};
type Notify=(message:string,error?:boolean)=>void;
function themeColor(value:string){const h=value.replace('#','');if(!/^[0-9a-f]{6}$/i.test(h))return value;return 'rgb('+parseInt(h.slice(0,2),16)+' '+parseInt(h.slice(2,4),16)+' '+parseInt(h.slice(4,6),16)+')'}
function plural(count:number,one:string,few:string,many:string){const n=Math.abs(count)%100;return n>=11&&n<=14?many:n%10===1?one:n%10>=2&&n%10<=4?few:many}
function errorText(e:unknown){return e instanceof Error?e.message:String(e)}
function Button({children,icon,onClick,primary=false,disabled=false,className='',type='button',title}:{children?:React.ReactNode;icon?:string;onClick?:()=>void;primary?:boolean;disabled?:boolean;className?:string;type?:'button'|'submit';title?:string}){return <button type={type} title={title} className={`button ${primary?'primary':''} ${className}`} onClick={onClick} disabled={disabled}>{icon&&<Icon name={icon} size={18}/>}<span>{children}</span></button>}
function Modal({title,subtitle,children,onClose,wide=false}:{title:string;subtitle?:string;children:React.ReactNode;onClose:()=>void;wide?:boolean}){
 const ref=useRef<HTMLDivElement>(null);
 const closeRef=useRef(onClose);closeRef.current=onClose;
 useEffect(()=>{
  const previous=document.activeElement as HTMLElement|null,el=ref.current;
  const focusable=()=>Array.from(el?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],summary,[tabindex="0"]')||[]).filter(item=>item.getClientRects().length>0);
  focusable()[0]?.focus();
  function key(e:KeyboardEvent){
   if(e.key==='Escape'){e.preventDefault();closeRef.current()}
   if(e.key==='Tab'){const items=focusable(),first=items[0],last=items[items.length-1];if(!first){e.preventDefault();return}if(e.shiftKey&&(document.activeElement===first||!el?.contains(document.activeElement))){e.preventDefault();last?.focus()}else if(!e.shiftKey&&(document.activeElement===last||!el?.contains(document.activeElement))){e.preventDefault();first.focus()}}
  }
  document.addEventListener('keydown',key);return()=>{document.removeEventListener('keydown',key);if(previous?.isConnected)previous.focus()};
 },[]);
 return <div className="modal-shade" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><div role="dialog" aria-modal="true" aria-label={title} className={`modal ${wide?'wide':''}`} ref={ref}><button className="icon-button modal-close" aria-label={document.documentElement.lang==='en'?'Close':'Закрыть'} onClick={onClose}><Icon name="close"/></button><h2>{title}</h2>{subtitle&&<p className="muted">{subtitle}</p>}{children}</div></div>
}
function Empty({icon,title,text,children}:{icon:string;title:string;text:string;children?:React.ReactNode}){const art=({search:'inspect',instances:'empty-pack',download:'download',warning:'warning'} as Record<string,StateArtName>)[icon];return <div className="empty"><div className="empty-icon">{art?<StateArt name={art} className="empty-illustration"/>:<Icon name={icon} size={28}/>}</div><h3>{title}</h3><p>{text}</p>{children}</div>}

function InstanceMenu({name,onSettings,onDelete}:{name:string;onSettings:()=>void;onDelete:()=>void}){
 const {t}=useI18n();
 const [open,setOpen]=useState(false);
 const ref=useRef<HTMLDivElement>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  if(!open)return;
  const outside=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node))setOpen(false)};
  const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){setOpen(false);trigger.current?.focus()}};
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)};
 },[open]);
 return <div className="instance-menu" ref={ref}>
  <button ref={trigger} type="button" className="icon-button" aria-label={t(`Действия со сборкой ${name}`,`Instance actions for ${name}`)} aria-expanded={open} onClick={()=>setOpen(v=>!v)}><Icon name="more"/></button>
  {open&&<div className="instance-menu-popup" role="group" aria-label={t(`Действия со сборкой ${name}`,`Instance actions for ${name}`)}>
   <button type="button" onClick={()=>{setOpen(false);onSettings()}}><Icon name="settings" size={17}/>{t('Настройки','Settings')}</button>
   <button type="button" onClick={()=>{setOpen(false);onDelete()}}><Icon name="trash" size={17}/>{t('Удалить сборку','Delete instance')}</button>
  </div>}
 </div>;
}

function buildArtwork(variant:string){const art:Record<string,string>={forest:'08',leaf:'15',magic:'09',portal:'16',winter:'10',starfall:'17',classic:'11',crystal:'18',ocean:'12',moon:'19',copper:'13',lantern:'20',comet:'14',beacon:'21',bolt:'13',prism:'18',compass:'12',globe:'16',owl:'19',crown:'14'};return `/art/generated/${art[variant]||'08'}.webp`}
// Декоративная сова в шапке: точная из заготовки, моргает '-' каждые 3.2с, на hover глаза '◉'.
// Поиск сборок: пока поле пусто и не в фокусе, плейсхолдер «печатается» по кругу.
// «Вернуться в игру»: человекочитаемое время последнего запуска (SQLite хранит UTC).
function humanizeLastPlayed(value:string|null,lang:'ru'|'en'='ru'){
 if(!value)return'';
 const ts=Date.parse(value.includes('T')?value:value.replace(' ','T')+'Z');
 if(Number.isNaN(ts))return'';
 const diff=Math.max(0,Date.now()-ts),min=Math.floor(diff/60000);
 if(lang==='en'){
  if(min<1)return'just now';if(min<60)return`${min}m ago`;
  const h=Math.floor(min/60);if(h<24)return`${h}h ago`;
  const d=Math.floor(h/24);if(d===1)return'yesterday';if(d<7)return`${d}d ago`;
  return new Date(ts).toLocaleDateString('en-US',{day:'numeric',month:'short'});
 }
 if(min<1)return'только что';if(min<60)return`${min} мин назад`;
 const h=Math.floor(min/60);if(h<24)return`${h} ч назад`;
 const d=Math.floor(h/24);if(d===1)return'вчера';if(d<7)return`${d} дн назад`;
 return new Date(ts).toLocaleDateString('ru-RU',{day:'numeric',month:'long'});
}
// Часы на панели запуска: реальное время из play_sessions (Millïda-style).
function PlaytimeChip({id,refreshKey=0}:{id:string;refreshKey?:number}){
 const {t}=useI18n();
 const [text,setText]=useState('');
 useEffect(()=>{let alive=true;void api<{totalSeconds:number;sessions:number}>('playtime_stats',{id}).then(s=>{if(!alive)return;
  const h=Math.floor(s.totalSeconds/3600),m=Math.floor(s.totalSeconds/60)%60;
  setText(s.sessions?t((h?`${h} ч `:'')+(m||!h?`${m} мин`:'').trim()+` в игре · сессий ${s.sessions}`,(h?`${h}h `:'')+(m||!h?`${m}m`:'').trim()+` played · ${s.sessions} sessions`):t('Время игры появится после первого запуска','Playtime starts recording after first launch'))}).catch(()=>{});
 return()=>{alive=false}},[id,refreshKey]);
 return text?<small className="playtime-note">{text}</small>:null;
}
function SearchBox({query,onQuery}:{query:string;onQuery:(value:string)=>void}){
 const {t}=useI18n();
 const [focused,setFocused]=useState(false);
 const placeholder=useTypingPlaceholder([t('Найти сборку…','Search instances…'),t('Найти версию…','Search version…'),t('Найти загрузчик…','Search loader…')],!query&&!focused);
 return <><input value={query} onChange={e=>onQuery(e.target.value)} placeholder={focused||query?t('Найти сборку, версию или загрузчик','Find instance, version, or loader'):placeholder} aria-label={t('Поиск сборок','Search instances')} onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}/>{query&&<button type="button" className="search-clear" aria-label={t('Очистить поиск','Clear search')} onClick={()=>onQuery('')}><Icon name="close" size={14}/></button>}</>;
}
// Пунктирная карточка «Создать сборку» с мерцающей ASCII-рябью.
function CreateCard({onCreate}:{onCreate:()=>void}){
 const {t}=useI18n();
 return <article className="instance-card create-card"><AsciiScene scene="create-ripple" cols={14} rows={7} cell={7}/><button type="button" className="create-card-inner" onClick={onCreate} aria-label={t('Создать сборку','Create instance')}><span className="create-card-label"><Icon name="plus" size={16}/>{t('Создать сборку','Create instance')}</span><span className="create-card-hint">{t('Minecraft и загрузчик — в два шага','Minecraft & loader in two steps')}</span></button></article>;
}
// Мета и действия карточки: прогресс читает события Rust, остальная карточка не перерисовывается.
function CardMeta({i}:{i:Instance}){
 const {lang,t}=useI18n();
 const state=useInstall(i.id);
 const running=state.status==='running',done=state.status==='done',error=state.status==='error';
 return <span className={`status-pill ${i.installed||done?'ready':''} ${error?'pill-error':''}`}>{running?stageLabel(state.stage,lang):error?t('Ошибка установки','Install failed'):i.installed?t('Установлена','Installed'):t('Не установлена','Not installed')}</span>;
}
function CardActions({i,disabled,onPlay,onInstall,onFolder,onSettings,onDelete,onCancel,onRetry}:{i:Instance;disabled:boolean;onPlay:()=>void;onInstall:()=>void;onFolder:()=>void;onSettings:()=>void;onDelete:()=>void;onCancel:(id:string)=>void;onRetry:()=>void}){
 const {t}=useI18n();
 const state=useInstall(i.id);
 const folder=<button className="icon-button" title={t('Открыть папку','Open folder')} aria-label={t(`Папка ${i.name}`,`Folder ${i.name}`)} onClick={onFolder}><Icon name="folder"/></button>;
 const menu=<InstanceMenu name={i.name} onSettings={onSettings} onDelete={onDelete}/>;
 if(state.status!=='idle')return <div className="card-actions"><InstallProgress id={i.id} onCancel={state.status==='running'?()=>onCancel(i.id):undefined} onRetry={state.status==='error'?onRetry:undefined}/>{folder}{menu}</div>;
 return <div className="card-actions"><Button primary icon={i.installed?'play':'download'} disabled={disabled} onClick={i.installed?onPlay:onInstall}>{i.installed?t('Играть','Play'):t('Установить','Install')}</Button>{folder}{menu}</div>;
}
function InstanceSymbol({loader,large=false,variant}:{loader:string;large?:boolean;variant?:string}){return <div className={`instance-symbol ${loader} ${large?'large':''}`}><Emblem variant={variant||emblemForLoader(loader)}/></div>}

function ProfileAvatar({nickname,skinKey}:{nickname?:string;skinKey?:string}){
 const [faceUrl,setFaceUrl]=useState('');
 useEffect(()=>{
  if(!desktop){setFaceUrl('');return;}
  let alive=true,url='';
  void api<string[]>('list_skins').then(list=>{
   const name=list[0];if(!name||!alive){if(alive)setFaceUrl('');return;}
   return api<number[]>('read_skin',{name}).then(bytes=>{
    if(!alive)return;
    url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'image/png'}));
    const img=new Image();
    img.onload=()=>{
     if(!alive)return;
     const off=document.createElement('canvas');off.width=28;off.height=28;
     const ctx=off.getContext('2d');
     if(ctx){ctx.imageSmoothingEnabled=false;ctx.drawImage(img,8,8,8,8,0,0,28,28);ctx.drawImage(img,40,8,8,8,0,0,28,28);setFaceUrl(off.toDataURL());}
    };
    img.src=url;
   });
  }).catch(()=>{if(alive)setFaceUrl('')});
  return()=>{alive=false;if(url)URL.revokeObjectURL(url)};
 },[nickname,skinKey]);
 return <span className="avatar">{faceUrl?<img src={faceUrl} alt="" className="topbar-skin-face"/>:(nickname?.slice(0,1).toUpperCase()||<Icon name="user" size={17}/>)}</span>;
}

const buildPresets=[
 {name:'Первое выживание',en:'First Survival',loader:'vanilla',icon:'forest',detail:'Чистый Minecraft для нового мира.',enDetail:'Clean vanilla Minecraft for a fresh world.'},
 {name:'Лёгкая сборка',en:'Light Fabric Pack',loader:'fabric',icon:'ocean',detail:'Основа под Sodium и другие моды Fabric. Моды можно подобрать после создания.',enDetail:'Great base for Sodium and Fabric mods. Customize mods right after creating.'},
 {name:'Мир с модами',en:'Modded Frontier',loader:'neoforge',icon:'winter',detail:'Основа для модов NeoForge. Выберите версию игры, которую поддерживают нужные моды.',enDetail:'NeoForge modpack base. Pick the Minecraft version supported by your mods.'},
] as const;
type BuildPreset=(typeof buildPresets)[number];

function WindowBar({notify,closeToTray,active}:{notify:Notify;closeToTray:boolean;active:boolean}){
 const {t}=useI18n();
 const [maximized,setMaximized]=useState(false);
 const run=(action:()=>Promise<void>)=>{if(desktop)void action().catch(e=>notify(errorText(e),true))};
 useEffect(()=>{if(!desktop)return;const window=getCurrentWindow();let alive=true;let unsubscribe:(()=>void)|undefined;const sync=()=>void window.isMaximized().then(value=>{if(alive)setMaximized(value)}).catch(()=>{});sync();void window.onResized(sync).then(unlisten=>{if(alive)unsubscribe=unlisten;else unlisten()}).catch(()=>{});return()=>{alive=false;unsubscribe?.()}},[]);
 return <header className="window-bar">
  <div className="window-drag" onMouseDown={e=>{if(e.button===0&&e.detail===1)run(()=>getCurrentWindow().startDragging())}} onDoubleClick={()=>run(()=>getCurrentWindow().toggleMaximize())}>
   <img src="/brand/logo.png" alt=""/><span>Lumos · {__APP_VERSION__}</span>
  </div>
  <div className="window-actions">
   <button type="button" title={t('Свернуть окно','Minimize window')} aria-label={t('Свернуть окно','Minimize window')} onClick={()=>run(()=>getCurrentWindow().minimize())}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 9h8"/></svg></button>
   <button type="button" title={maximized?t('Восстановить окно','Restore window'):t('Развернуть окно','Maximize window')} aria-label={maximized?t('Восстановить окно','Restore window'):t('Развернуть окно','Maximize window')} onClick={()=>run(()=>getCurrentWindow().toggleMaximize())}><svg viewBox="0 0 16 16" aria-hidden="true">{maximized?<path d="M5 6V3h8v8h-3M3 6h7v7H3z"/>:<rect x="4" y="4" width="8" height="8" rx="1"/>}</svg></button>
   <button type="button" className="window-close" title={closeToTray||active?t('Скрыть в трей','Minimize to tray'):t('Закрыть Lumos','Close Lumos')} aria-label={closeToTray||active?t('Скрыть в трей','Minimize to tray'):t('Закрыть Lumos','Close Lumos')} onClick={()=>run(()=>getCurrentWindow().close())}><Icon name="close" size={15}/></button>
  </div>
  {desktop&&!maximized&&(['North','South','East','West','NorthEast','NorthWest','SouthEast','SouthWest'] as const).map(direction=><span key={direction} className={`window-resize resize-${direction.toLowerCase()}`} aria-hidden="true" onMouseDown={e=>{if(e.button===0){e.preventDefault();run(()=>getCurrentWindow().startResizeDragging(direction))}}}/>)}
 </header>;
}

function App(){
 const [windowVisible,setWindowVisible]=useState(true);
 const [commands,setCommands]=useState(false),[startupVisible,setStartupVisible]=useState(desktop);
 const [shareId,setShareId]=useState(''),[linkImport,setLinkImport]=useState<string|null>(null);
 useEffect(()=>{if(desktop)void api<string|null>('pending_share_link').then(link=>{if(link)setLinkImport(link)}).catch(()=>{})},[]);
 const [welcome,setWelcome]=useState(false),[loaded,setLoaded]=useState(false);
 const [cloudUser,setCloudUser]=useState<{username:string;badge?:string|null}|null>(null);
 const cloudSyncedRef=useRef('');
 const welcomeChecked=useRef(false);
 const [data,setData]=useState<Snapshot>(initial),[page,setPage]=useState('home'),[collapsed,setCollapsed]=useState(false);
 const [versions,setVersions]=useState<Version[]>([]),[versionsLoading,setVersionsLoading]=useState(false),[versionError,setVersionError]=useState(''),[versionCached,setVersionCached]=useState(false);
 const versionsBusy=useRef(false);
 const [modal,setModal]=useState<'create'|'profile'|'downloads'|'logs'|null>(null),[details,setDetails]=useState<Instance|null>(null);
 const [task,setTask]=useState<Task|null>(null),[busy,setBusy]=useState(false),[logs,setLogs]=useState<string[]>([]),[gameLogs,setGameLogs]=useState<string[]>([]);
 const [buildPreset,setBuildPreset]=useState<BuildPreset|null>(null);
 useEffect(()=>{if(modal!=='create')setBuildPreset(null)},[modal]);
 const [consoleOpen,setConsoleOpen]=useState(false);
 const [toast,setToast]=useState<{message:string;error:boolean}|null>(null),[query,setQuery]=useState('');
 const [workspaceId,setWorkspaceId]=useState(''),[boot,setBoot]=useState(true);
 const [importOpen,setImportOpen]=useState(false),[importRoot,setImportRoot]=useState(''),[importTab,setImportTab]=useState<'launchers'|'archive'|'link'>('launchers'),[dragHover,setDragHover]=useState(false);
 const [instanceOrder,setInstanceOrder]=useState('recent'),[instanceLoader,setInstanceLoader]=useState('all');
 useEffect(()=>{if(!desktop)setBoot(false)},[]);
 const [confirmDelete,setConfirmDelete]=useState<Instance|null>(null),[running,setRunning]=useState(false);
 const [launchWarn,setLaunchWarn]=useState<{instance:Instance;warnings:{modName:string;reason:string;severity:string}[]}|null>(null);
 const [crashAlert,setCrashAlert]=useState<{instance:Instance;code:number|null;doctor?:{title:string;detail:string;source:string}}|null>(null);
 const [updateBanner,setUpdateBanner]=useState<{currentVersion:string;latestVersion:string;hasUpdate:boolean;releaseName:string;notes:string;htmlUrl:string;assetName?:string|null;assetUrl?:string|null;expectedSha256?:string|null}|null>(null);
 const [updatePrompt,setUpdatePrompt]=useState(false);
 const [updateInstalling,setUpdateInstalling]=useState(false);
 const [feedbackOpen,setFeedbackOpen]=useState(false);
 const autoUpdateRef=useRef(data.settings.autoUpdate||'on');autoUpdateRef.current=data.settings.autoUpdate||'on';
 const [settingsTab,setSettingsTab]=useState('appearance');
 const [asciiPulse,setAsciiPulse]=useState<''|'success'|'error'>('');
 const lang:Lang=resolveLang(data.settings.lang);
 const t=(ru:string,en:string)=>tr(lang,ru,en);
 useEffect(()=>{if(task?.status!=='complete')return;const tm=setTimeout(()=>setTask(cur=>cur?.status==='complete'?null:cur),4000);return()=>clearTimeout(tm)},[task?.status]);
 const [searchItems,setSearchItems]=useState<{mods:{name:string;instanceId:string;instanceName:string}[];worlds:{name:string;instanceId:string;instanceName:string}[];screenshots:{name:string;instanceId:string;instanceName:string}[]}>({mods:[],worlds:[],screenshots:[]});
 const sleepOnLaunchRef=useRef(data.settings.sleepOnLaunch||'off');sleepOnLaunchRef.current=data.settings.sleepOnLaunch||'off';
 const triggerAsciiPulse=useCallback((kind:'success'|'error')=>{setAsciiPulse(kind);setTimeout(()=>setAsciiPulse(v=>v===kind?'':v),900)},[]);
 const notify:Notify=useCallback((message,error=false)=>{setToast({message,error});if(error)triggerAsciiPulse('error')},[triggerAsciiPulse]);
 const refresh=useCallback(async()=>{try{const next=await api<Snapshot>('snapshot');setData(next);setBusy(Boolean(next.busy));setRunning(Boolean(next.runningIds?.length));if(next.task)setTask(next.task);setLoaded(true)}catch(e){notify(errorText(e),true)}finally{setBoot(false)}},[notify]);
 const syncCloudProfile=useCallback(async(uname:string,forceSelect=true)=>{
  if(!desktop||!uname)return;
  try{
   await api('add_profile',{nickname:uname}).catch(()=>{});
   const next=await api<Snapshot>('snapshot');
   const match=next.profiles.find(p=>p.nickname.toLowerCase()===uname.toLowerCase());
   const current=next.profiles.find(p=>p.id===next.settings.selectedProfile)||next.profiles[0];
   if(match&&(forceSelect||!current||current.nickname==='LumosPlayer')){
    if(next.settings.selectedProfile!==match.id)await api('save_setting',{key:'selectedProfile',value:match.id});
   }
   await refresh();
  }catch{}
 },[refresh]);
 useEffect(()=>{
  if(!loaded||!cloudUser?.username)return;
  if(cloudSyncedRef.current===cloudUser.username)return;
  cloudSyncedRef.current=cloudUser.username;
  void syncCloudProfile(cloudUser.username,false);
 },[loaded,cloudUser?.username,syncCloudProfile]);
 useEffect(()=>{if(loaded&&!welcomeChecked.current){welcomeChecked.current=true;if(!data.profiles.length)setWelcome(true)}},[loaded,data.profiles.length]);
 useEffect(()=>{if(!desktop)return;void api<string|null>('pending_import_file').then(async p=>{if(!p)return;try{const inst=await api<Instance>('import_instance_file',{path:p});await refresh();setPage('instances');setWorkspaceId(inst.id);notify(t(`Сборка «${inst.name}» импортирована`,`Imported "${inst.name}"`))}catch(e){notify(errorText(e),true)}}).catch(()=>{})},[refresh,notify]);
 useEffect(()=>{if(!desktop)return;let active=true;let unlisten:(()=>void)|undefined;void getCurrentWindow().onDragDropEvent(async e=>{if(!active)return;if(e.payload.type==='enter'||e.payload.type==='over'){setDragHover(true)}else if(e.payload.type==='leave'){setDragHover(false)}else if(e.payload.type==='drop'){setDragHover(false);const first=e.payload.paths[0];if(!first)return;if(/\.(mrpack|zip)$/i.test(first)){try{const inst=await api<Instance>('import_instance_file',{path:first});await refresh();setPage('instances');setWorkspaceId(inst.id);notify(t(`Сборка «${inst.name}» импортирована`,`Imported "${inst.name}"`))}catch(err){notify(errorText(err),true)}}else{setImportRoot(first);setImportTab('launchers');setImportOpen(true)}}}).then(fn=>{if(active)unlisten=fn;else fn()}).catch(()=>{});return()=>{active=false;unlisten?.()}},[refresh,notify]);
 useEffect(()=>{if(!desktop)return;const tm=setTimeout(()=>{void api<any>('check_for_updates').then(info=>{if(info?.hasUpdate){setUpdateBanner(info);setUpdatePrompt(true);if(autoUpdateRef.current!=='off'&&info.assetUrl&&info.assetName){setUpdateInstalling(true);notify(t(`Автообновление: скачиваем Lumos ${info.latestVersion}…`,`Auto-updating to Lumos ${info.latestVersion}…`));void api<string>('install_update',{url:info.assetUrl,assetName:info.assetName,expectedSha256:info.expectedSha256||null}).catch(e=>{setUpdateInstalling(false);notify(errorText(e),true)})}else{notify(t(`Доступна новая версия Lumos ${info.latestVersion}`,`Lumos ${info.latestVersion} is available`))}}}).catch(()=>{})},2500);return()=>clearTimeout(tm)},[notify,lang]);
 useEffect(()=>{if(desktop)void cachedSearch({query:'',kind:'mod',instanceId:null,offset:0}).catch(()=>{})},[]);
 useEffect(()=>{if(commands&&desktop)void api<typeof searchItems>('global_search_items').then(setSearchItems).catch(()=>{})},[commands]);
 const loadVersions=useCallback(async()=>{if(versionsBusy.current||!desktop)return;versionsBusy.current=true;setVersionsLoading(true);setVersionError('');try{const v=await api<{versions:Version[];cached:boolean}>('fetch_versions');setVersions(v.versions);setVersionCached(v.cached)}catch(e){setVersionError(errorText(e))}finally{versionsBusy.current=false;setVersionsLoading(false)}},[]);
 useEffect(()=>{if(desktop){void refresh();void loadVersions();void api<string[]>('get_logs').then(setLogs)}},[refresh,loadVersions]);
 useEffect(()=>{if(modal==='create')void loadVersions()},[modal,loadVersions]);
 useEffect(()=>{if(!desktop)return;const timer=setInterval(()=>{if(document.visibilityState==='visible')void loadVersions()},30*60*1000);const onVisible=()=>{if(document.visibilityState==='visible')void loadVersions()};document.addEventListener('visibilitychange',onVisible);return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',onVisible)}},[loadVersions]);
 useEffect(()=>{if(!desktop)return;let disposed=false;const unsubs:Array<()=>void>=[];void listen<Task>('task-progress',e=>{setTask(e.payload);if(e.payload?.status==='complete')triggerAsciiPulse('success');else if(e.payload?.status==='error')triggerAsciiPulse('error')}).then(u=>disposed?u():unsubs.push(u));void listen<string>('log-line',e=>setLogs(l=>[...l.slice(-999),e.payload])).then(u=>disposed?u():unsubs.push(u));void listen<string>('game-log-line',e=>setGameLogs(l=>[...l.slice(-999),e.payload])).then(u=>disposed?u():unsubs.push(u));void listen<boolean>('lumos-window-visible',e=>setWindowVisible(e.payload)).then(u=>disposed?u():unsubs.push(u));void listen<string>('lumos-exit-blocked',e=>notify(e.payload,true)).then(u=>disposed?u():unsubs.push(u));void listen('game-exit',()=>{setRunning(false);void refresh();if(sleepOnLaunchRef.current==='on')void api('show_launcher').catch(()=>{})}).then(u=>disposed?u():unsubs.push(u));void listen<{instanceId:string;exitCode:number|null}>('game://crashed',e=>{if(disposed)return;triggerAsciiPulse('error');void api<Snapshot>('snapshot').then(snap=>{const inst=snap.instances.find(x=>x.id===e.payload.instanceId);if(!inst)return;void api<{title:string;detail:string;source:string}>('crash_doctor',{id:inst.id}).then(doc=>setCrashAlert({instance:inst,code:e.payload.exitCode,doctor:doc})).catch(()=>setCrashAlert({instance:inst,code:e.payload.exitCode}))}).catch(()=>{})}).then(u=>disposed?u():unsubs.push(u));return()=>{disposed=true;unsubs.forEach(u=>u())}},[triggerAsciiPulse]);
 useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(null),6500);return()=>clearTimeout(t)},[toast]);
 const setting=async(key:string,value:string)=>{try{if(key==='memory'&&!value)await api('clear_memory_override',{id:null});else await api('save_setting',{key,value});setData(d=>({...d,settings:{...d.settings,[key]:value}}))}catch(e){notify(errorText(e),true)}};
 const pinnedSet=useMemo(()=>new Set((data.settings.pinnedInstances||'').split(',').map(s=>s.trim()).filter(Boolean)),[data.settings.pinnedInstances]);
 const togglePin=(id:string)=>{const next=new Set(pinnedSet);if(next.has(id))next.delete(id);else next.add(id);void setting('pinnedInstances',Array.from(next).slice(0,20).join(','))};
 const selected=data.instances.find(i=>i.id===data.settings.selectedInstance)||data.instances[0];
 const instanceIcons=useMemo(()=>instanceEmblems(data.instances.map(i=>i.id),data.settings),[data.instances,data.settings]);
 const displayIcon=(i:Instance)=>instanceIcons.get(i.id)||emblemForLoader(i.loader);
 const recent=[...data.instances].sort((a,b)=>{const ap=pinnedSet.has(a.id)?1:0,bp=pinnedSet.has(b.id)?1:0;if(ap!==bp)return bp-ap;return (b.lastPlayed??'').localeCompare(a.lastPlayed??'')});
 const profile=data.profiles.find(p=>p.id===data.settings.selectedProfile)||data.profiles[0];
 const transitionRef=useRef<{skipTransition:()=>void;finished:Promise<void>}|null>(null);
 const changePage=(p:string,workspace='')=>{transitionRef.current?.skipTransition();const update=()=>{setPage(p);setWorkspaceId(workspace);setQuery('');window.scrollTo(0,0);document.querySelector('.main-content')?.scrollTo(0,0)};if(document.startViewTransition&&data.settings.motion!=='off'&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){const transition=document.startViewTransition(()=>flushSync(update));transitionRef.current=transition;void transition.finished.catch(()=>{}).finally(()=>{if(transitionRef.current===transition)transitionRef.current=null})}else update()};
 useEffect(()=>{const shortcut=(e:KeyboardEvent)=>{if(e.altKey&&!e.ctrlKey&&!e.metaKey){const k=e.key.toLowerCase();const pages=['home','instances','catalog','skins','friends'];if(k>='1'&&k<='5'){e.preventDefault();changePage(pages[Number(k)-1]);return;}if(k==='s'){e.preventDefault();changePage('settings');return;}}if(e.key==='Enter'&&!e.ctrlKey&&!e.altKey&&!e.shiftKey){const el=e.target as HTMLElement|null;if(!modal&&!commands&&!details&&!launchWarn&&!confirmDelete&&!importOpen&&!workspaceId&&(page==='home'||page==='instances')&&selected&&!busy&&!running&&(!el||!el.closest('input,textarea,select,button,a,[role="dialog"],summary'))){e.preventDefault();void primaryAction(selected)}return;}if(!e.ctrlKey||e.altKey)return;const key=e.key.toLowerCase();if(key==='k'){e.preventDefault();setCommands(v=>!v)}else if(key==='n'){e.preventDefault();setModal('create')}else if(key===','){e.preventDefault();changePage('settings')}else if(key==='f'){e.preventDefault();if(page!=='instances'&&page!=='catalog')changePage('instances');setTimeout(()=>document.querySelector<HTMLInputElement>('.main-content .search-field input')?.focus(),60)}};window.addEventListener('keydown',shortcut);return()=>window.removeEventListener('keydown',shortcut)},[page,data.settings.motion,modal,commands,details,launchWarn,confirmDelete,importOpen,workspaceId,selected,busy,running]);
 const action=async(fn:()=>Promise<unknown>,success?:string)=>{try{await fn();if(success)notify(success);await refresh()}catch(e){notify(errorText(e),true)}};
 const install=async(i:Instance)=>{setBusy(true);setTask({label:t('Подготовка установки','Preparing install'),done:0,total:1,status:'running'});try{await api('install_instance',{id:i.id});notify(t('Файлы сборки установлены и проверены','Instance files installed and verified'));await refresh()}catch(e){notify(errorText(e),true)}finally{setBusy(false)}};
 const doLaunch=async(i:Instance,serverAddress?:string,worldName?:string)=>{if(!profile){setModal('profile');return;}setBusy(true);try{await api('launch_instance',{id:i.id,profileId:profile.id,serverAddress:serverAddress||null,worldName:worldName||null});setRunning(true);notify(serverAddress?t(`Minecraft запущен с подключением к ${serverAddress}`,`Minecraft launched, connecting to ${serverAddress}`):worldName?t(`Minecraft запущен прямо в мир «${worldName}»`,`Minecraft launched directly into "${worldName}"`):t('Minecraft запущен. Логи доступны в журнале.','Minecraft launched. See Log Monitor for output.'));await refresh();if(data.settings.sleepOnLaunch==='on')void api('hide_launcher').catch(()=>{})}catch(e){notify(errorText(e),true)}finally{setBusy(false)}};
 const launch=async(i:Instance,serverAddress?:string,worldName?:string)=>{
  if(!profile){setModal('profile');return;}
  if(desktop){
   try{
    const [conf,jchk]=await Promise.all([
     api<{warnings:{modName:string;reason:string;severity:string}[]}>('mod_conflicts',{id:i.id}).catch(()=>({warnings:[]})),
     api<{ok:boolean;warning:string|null}>('check_instance_java',{id:i.id}).catch(()=>({ok:true,warning:null})),
    ]);
    const list=[...conf.warnings];
    if(jchk.warning)list.unshift({modName:t('Профиль Java','Java Profile'),reason:jchk.warning,severity:'error'});
    if(list.length){setLaunchWarn({instance:i,warnings:list});return;}
   }catch{}
  }
  await doLaunch(i,serverAddress,worldName);
 };
 const primaryAction=(i:Instance)=>i.installed?void launch(i):void install(i);
 const killGame=(id:string)=>void action(()=>api('kill_instance',{id}),t('Процесс игры остановлен','Game process terminated'));
 const [wallpaperUrl,setWallpaperUrl]=useState('');
 useEffect(()=>{const name=data.settings.backgroundImage;if(!name){setWallpaperUrl('');return;}const builtIn=wallpapers.find(item=>item.id===name);if(builtIn){setWallpaperUrl(builtIn.url);return;}let alive=true;let url='';void api<number[]>('read_wallpaper',{name}).then(bytes=>{if(alive){url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'image/png'}));setWallpaperUrl(url)}}).catch(e=>notify(errorText(e),true));return()=>{alive=false;if(url)URL.revokeObjectURL(url)}},[data.settings.backgroundImage,notify]);
 const [ascii,setAscii]=useState<AsciiConfigDto|null>(null);
 useEffect(()=>{if(!desktop)return;void api<AsciiConfigDto>('ascii_settings_get').then(dto=>{setAscii(dto);applyAsciiSettings(dto)}).catch(()=>{})},[]);
 const saveAscii=async(next:AsciiConfigDto)=>{const dto=await api<AsciiConfigDto>('ascii_settings_set',{settings:next});setAscii(dto);applyAsciiSettings(dto)};
 useOriginalTheme();
 const scene=data.settings.scene||'valley';
 const activeVisual=visualThemes.find(t=>t.id===data.settings.visualTheme)||visualThemes[0];
 const accent=data.settings.accent||(activeVisual.id!=='lumos'?activeVisual.accent:'')||scenes.find(s=>s.id===scene)?.color||'#C5D8BC';
 const [spell,setSpell]=useState('');
 useEffect(()=>{let text='';const key=(e:KeyboardEvent)=>{if((e.target as HTMLElement)?.matches('input,textarea,select'))return;text=(text+e.key.toLowerCase()).slice(-7);if(text.endsWith('lumos')){void setting('lumosMode','on');setSpell('Lumos ✦');notify('Lumos! Свет всегда рядом.');setTimeout(()=>setSpell(''),2400)}if(text.endsWith('nox')){void setting('lumosMode','off');setSpell('Nox');setTimeout(()=>setSpell(''),1800)}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[]);
 const filtered=data.instances.filter(i=>`${i.name} ${i.version} ${i.loader}`.toLowerCase().includes(query.toLowerCase())&&(instanceLoader==='all'||i.loader===instanceLoader)).sort((a,b)=>{const ap=pinnedSet.has(a.id)?1:0,bp=pinnedSet.has(b.id)?1:0;if(ap!==bp)return bp-ap;return instanceOrder==='name'?a.name.localeCompare(b.name,'ru',{numeric:true}):instanceOrder==='version'?b.version.localeCompare(a.version,'ru',{numeric:true}):instanceOrder==='loader'?a.loader.localeCompare(b.loader)||a.name.localeCompare(b.name,'ru',{numeric:true}):(b.lastPlayed??b.created??'').localeCompare(a.lastPlayed??a.created??'')});
 const currentTitle=page==='settings'?'Настройки':nav.find(n=>n[0]===page)?.[1]||'Главная';
 const compactList=data.settings.compact==='true';
 const compactLaunch=data.settings.compactLaunch==='on';
 useEffect(()=>{
  if(!desktop)return;
  const w=getCurrentWindow();
  if(compactLaunch){
   void w.setMinSize(new LogicalSize(360,500)).then(()=>w.setSize(new LogicalSize(400,560))).catch(()=>{});
  }else{
   void w.setMinSize(new LogicalSize(800,640)).then(()=>w.setSize(new LogicalSize(1280,820))).catch(()=>{});
  }
 },[compactLaunch]);
 return <LangContext.Provider value={lang}><div className={`app monochrome ${!windowVisible?'window-hidden':''} material-${data.settings.surfaceStyle||'matte'} motion-${data.settings.motionLevel||'expressive'} ${wallpaperUrl?'custom-wallpaper':''} ${data.settings.buttonColor?'custom-buttons':''} min-h-screen visual-${activeVisual.id} theme-${data.settings.themeMode==='light'?'light':'dark'} shape-${data.settings.buttonShape||'stepped'} density-${data.settings.density||'comfortable'} nav-${data.settings.navPosition||'left'} ${data.settings.navLabels!=='on'?'icon-navigation':''} scene-${scene} ${data.settings.lumosMode==='on'?'lumos-lit':''} ${collapsed?'collapsed':''} ${data.settings.motion==='off'?'no-motion':''} ${data.settings.compact==='true'?'compact':''}`} style={{'--overlay-blur':`${data.settings.overlayBlur??6}px`,'--wallpaper-opacity':Number(data.settings.backgroundOpacity??15)/100,'--wallpaper-dim':Number(data.settings.backgroundDim??25)/100,'--wallpaper-blur':(data.settings.backgroundBlur||'0')+'px','--canvas':activeVisual.bg,'--panel':activeVisual.panel,'--custom-canvas':data.settings.canvasColor||undefined,'--panel-opacity':Number(data.settings.panelOpacity??100)+'%','--glass-blur':(data.settings.panelBlur??0)+'px','--accent':themeColor(accent),'--button-color':themeColor(data.settings.buttonColor||accent),'--button-ink':(()=>{const h=(data.settings.buttonColor||accent).replace('#','');const n=parseInt(h,16);return (((n>>16)&255)*.299+((n>>8)&255)*.587+(n&255)*.114)<135?'#F3F4EE':'#20261D'})(),'--ui-scale':Number(data.settings.scale||'100')/100,'--font-family':data.settings.font||'Segoe UI','--panel-radius':`${data.settings.radius||10}px`,'--sidebar-width':`${data.settings.navWidth||222}px`} as React.CSSProperties}>
  <CloudPresence settings={data.settings} activity={running?t('В Minecraft','In Minecraft'):t('В лаунчере','In launcher')} onProfile={setCloudUser}/><WindowBar notify={notify} closeToTray={data.settings.closeToTray==='on'} active={busy||running}/>
  {wallpaperUrl&&<div className="ambient-wallpaper" style={{backgroundImage:`url(${wallpaperUrl})`,opacity:Number(data.settings.backgroundOpacity??15)/100,filter:`blur(${data.settings.backgroundBlur||0}px)`,backgroundSize:data.settings.backgroundFit||'cover'}}/>}
  <Snowfall enabled={windowVisible&&data.settings.motion!=='off'&&data.settings.snowfall!=='off'} light={data.settings.themeMode==='light'}/>
  {commands&&<CommandPalette onClose={()=>setCommands(false)} actions={[...(selected&&selected.installed?[{id:'launch-selected',label:t(`Запустить «${selected.name}»`,`Launch "${selected.name}"`),detail:t('Быстрый старт выбранной сборки','Quick launch active instance'),icon:'play',run:()=>void doLaunch(selected)}]:[]),...(selected?[{id:'open-selected-folder',label:t(`Открыть папку «${selected.name}»`,`Open folder "${selected.name}"`),detail:t('Моды, миры и файлы сборки','Mods, worlds & instance files'),icon:'folder',run:()=>void api('open_folder',{id:selected.id}).catch(e=>notify(errorText(e),true))}]:[]),{id:'toggle-theme',label:t(data.settings.themeMode==='light'?'Включить тёмную тему':'Включить светлую тему',data.settings.themeMode==='light'?'Switch to Dark mode':'Switch to Light mode'),detail:t('Мгновенное переключение темы','Instant theme toggle'),icon:'spark',run:()=>void setting('themeMode',data.settings.themeMode==='light'?'dark':'light')},{id:'check-updates',label:t('Проверить обновления лаунчера','Check for launcher updates'),detail:t('Поиск новых релизов на GitHub','Check GitHub Releases'),icon:'download',run:()=>void api<any>('check_for_updates').then(info=>{if(info?.hasUpdate){setUpdateBanner(info);notify(t(`Доступна версия ${info.latestVersion}`,`Update available: ${info.latestVersion}`))}else notify(t('У вас установлена актуальная версия','You are on the latest version'))}).catch(e=>notify(errorText(e),true))},...nav.map(([id,label])=>({id,label,detail:t('Открыть раздел','Open section'),icon:id==='home'?'play':id==='skins'?'skins':id==='catalog'?'catalog':'instances',run:()=>changePage(id)})),{id:'settings',label:t('Настройки','Settings'),detail:t('Оформление, Java и данные','Appearance, Java & data'),icon:'settings',run:()=>changePage('settings')},{id:'new',label:t('Создать сборку','New Instance'),detail:t('Minecraft и загрузчик','Minecraft & loader'),icon:'plus',run:()=>setModal('create')},...data.instances.map(i=>({id:i.id,label:i.name,detail:i.loader+' · Minecraft '+i.version,icon:'instances',run:()=>{changePage('instances',i.id);void setting('selectedInstance',i.id)}})),...searchItems.mods.map((m,n)=>({id:`mod-${n}-${m.instanceId}`,label:m.name.replace(/\.jar(\.disabled)?$/,''),detail:`${t('Мод','Mod')} · ${m.instanceName}`,icon:'spark',run:()=>{changePage('instances',m.instanceId);void setting('selectedInstance',m.instanceId)}})),...searchItems.worlds.map((w,n)=>({id:`world-${n}-${w.instanceId}`,label:w.name,detail:`${t('Мир','World')} · ${w.instanceName}`,icon:'folder',run:()=>{changePage('instances',w.instanceId);void setting('selectedInstance',w.instanceId)}})),...searchItems.screenshots.map((s,n)=>({id:`shot-${n}-${s.instanceId}`,label:s.name,detail:`${t('Скриншот','Screenshot')} · ${s.instanceName}`,icon:'image',run:()=>{void api('open_folder',{id:s.instanceId})}}))] as QuickAction[]}/>}
  {shareId&&<SharePanel id={shareId} onClose={()=>setShareId('')} notify={notify}/>}
  {linkImport!==null&&<ImportLink initial={linkImport} onClose={()=>setLinkImport(null)} notify={notify} onImported={i=>{setLinkImport(null);void refresh();setPage('instances');setWorkspaceId(i.id)}}/>}
  {importOpen&&<Modal wide title={t('Перенос и импорт сборок','Import & Migrate Instances')} subtitle={t('Другие лаунчеры, файлы .mrpack / .zip и ссылки lumos://','Other launchers, .mrpack / .zip files & lumos:// links')} onClose={()=>{setImportOpen(false);setImportRoot('')}}>
   <React.Suspense fallback={null}><LauncherImport initialCustomRoot={importRoot} initialTab={importTab} notify={notify} onOpenLink={link=>{setImportOpen(false);setLinkImport(link||'')}} onImported={async (i,autoInstall)=>{setImportOpen(false);setImportRoot('');await refresh();setPage('instances');setWorkspaceId(i.id);if(autoInstall&&!i.installed)void install(i)}}/></React.Suspense>
  </Modal>}
  {updatePrompt&&updateBanner&&<Modal title={t(`Доступно обновление Lumos ${updateBanner.latestVersion}`,`Lumos ${updateBanner.latestVersion} Available`)} subtitle={t(`Установлена версия ${updateBanner.currentVersion}. Обновление проверяется по SHA-256.`, `Installed ${updateBanner.currentVersion}. Verified with SHA-256.`)} onClose={()=>{if(!updateInstalling)setUpdatePrompt(false)}}>
   <div className="detail-section">
    {updateBanner.notes&&<p className="muted" style={{whiteSpace:'pre-line',maxHeight:180,overflow:'auto'}}>{updateBanner.notes.slice(0,600)}</p>}
    <label className="checkbox-field"><input type="checkbox" checked={data.settings.autoUpdate!=='off'} onChange={e=>void setting('autoUpdate',e.target.checked?'on':'off')}/>{t('Автоматически скачивать и устанавливать обновления при запуске','Automatically download and install updates on startup')}</label>
    <div className="health-actions">
     {updateBanner.assetUrl&&updateBanner.assetName?<Button primary icon="download" disabled={updateInstalling} onClick={()=>{setUpdateInstalling(true);void api<string>('install_update',{url:updateBanner.assetUrl,assetName:updateBanner.assetName,expectedSha256:updateBanner.expectedSha256||null}).catch(e=>{setUpdateInstalling(false);notify(errorText(e),true)})}}>{updateInstalling?t('Скачиваем и запускаем установщик…','Downloading & launching installer…'):`${t('Обновить до','Update to')} ${updateBanner.latestVersion}`}</Button>:<Button primary icon="external" onClick={()=>void api('open_external',{url:updateBanner.htmlUrl}).catch(()=>window.open(updateBanner.htmlUrl,'_blank'))}>{t('Открыть релиз на GitHub','Open GitHub Release')}</Button>}
     {!updateInstalling&&<Button onClick={()=>setUpdatePrompt(false)}>{t('Позже','Later')}</Button>}
    </div>
   </div>
  </Modal>}
  {feedbackOpen&&<FeedbackModal settings={data.settings} onClose={()=>setFeedbackOpen(false)} notify={notify}/>}
  {dragHover&&<div className="drop-overlay" role="status"><div className="drop-overlay-card"><Icon name="download" size={32}/><strong>{t('Отпустите, чтобы импортировать сборку','Drop to import pack or launcher folder')}</strong><span>{t('.mrpack, .zip или папка сборки','.mrpack, .zip or instance folder')}</span></div></div>}
  {welcome&&<Welcome lang={lang} onToggleLang={()=>void setting('lang',lang==='en'?'ru':'en')} onClose={()=>setWelcome(false)} onReady={refresh} hasProfile={data.profiles.length>0} settings={data.settings} scene={ascii?.scene||'star-horizon'}/>}
  {spell&&<div className="spell-reveal" aria-live="polite">{spell}</div>}
  {startupVisible&&<StartupScreen theme={data.settings.themeMode} ready={!boot} enabled={data.settings.startupAnimation!=='off'} motion={data.settings.motion!=='off'} onFinished={()=>setStartupVisible(false)}/>}
  {compactLaunch?<section className="compact-launcher" aria-label={t('Компактный режим запуска','Compact launch mode')}>
   <div className="compact-launcher-top">
    <img src="/brand/logo.png" alt="Lumos"/>
    <div><strong>Lumos Launcher</strong><small>{profile?.nickname||t('Профиль не выбран','No profile selected')}</small></div>
    <button type="button" className="icon-button" title={t('Развернуть полный интерфейс','Expand full launcher')} aria-label={t('Полный режим','Full mode')} onClick={()=>void setting('compactLaunch','off')}><Icon name="collapse" size={16}/></button>
   </div>
   <div className={`compact-launcher-sky ${running?'is-playing':''}`} aria-hidden="true">
    <AsciiScene scene={running?'home-playing':'home-sky'} cols={38} rows={6} cell={7}/>
   </div>
   <label className="field">{t('Сборка','Instance')}
    <select value={selected?.id||''} onChange={e=>void setting('selectedInstance',e.target.value)}>
     {data.instances.length?data.instances.map(i=><option key={i.id} value={i.id}>{i.name} · {i.version} ({i.loader})</option>):<option value="">{t('Нет сборок','No instances')}</option>}
    </select>
   </label>
   {selected?<div className="compact-launcher-actions">
    <Button primary icon={selected.installed?'play':'download'} disabled={busy||running} onClick={()=>primaryAction(selected)}>{data.runningIds?.includes(selected.id)?t('Запущена','Running'):selected.installed?t('Играть','Play'):t('Установить','Install')}</Button>
    <Button icon="terminal" onClick={()=>setModal('logs')}>{t('Логи','Logs')}</Button>
   </div>:<Button primary icon="plus" onClick={()=>{void setting('compactLaunch','off');setModal('create')}}>{t('Создать сборку','Create Instance')}</Button>}
   {task&&<div className="compact-launcher-progress"><small>{task.label}</small><progress max={task.total||1} value={task.total?task.done:undefined}/></div>}
  </section>:<>
  <div className="app-wordmark"><img src="/brand/logo.png" alt=""/><span>Lumos</span><small>{__APP_VERSION__}</small></div><aside className="sidebar"><button className="brand" onClick={()=>changePage('home')} aria-label={t('Lumos — главная','Lumos — Home')}><img src="/brand/logo.png" alt=""/><span>Lumos<span className="brand-small">Launcher</span></span></button><nav aria-label={t('Основная навигация','Main navigation')}>{([['home',t('Главная','Home')],['instances',t('Сборки','Instances')],['catalog',t('Каталог','Catalog')],['skins',t('Скины','Skins')],['friends',t('Друзья','Friends')]] as const).map(([id,title])=><button key={id} className={`nav-item ${page===id?'active':''}`} data-tooltip={title} aria-label={title} aria-current={page===id?'page':undefined} onClick={()=>changePage(id)}><Icon name={id==='home'?'navPlay':id==='instances'?'navLibrary':id==='catalog'?'navCatalog':id==='friends'?'navFriends':'navWardrobe'} size={21}/><span>{title}</span>{id==='instances'&&data.instances.length>0&&<small>{data.instances.length}</small>}</button>)}</nav>
   <div className="sidebar-bottom"><div className="local-note"><span className="status-dot"/>{t('Локальное пространство','Local space')}</div><button className="nav-item" onClick={()=>setFeedbackOpen(true)} data-tooltip={t('Сообщить об ошибке или идее','Report bug or idea')} aria-label={t('Сообщить об ошибке','Report bug')}><Icon name="warning" size={21}/><span>{t('Сообщить об ошибке','Report Bug')}</span></button><button className={`nav-item ${page==='settings'?'active':''}`} onClick={()=>changePage('settings')} data-tooltip={t('Настройки','Settings')} aria-label={t('Настройки','Settings')} aria-current={page==='settings'?'page':undefined}><Icon name="navSettings" size={21}/><span>{t('Настройки','Settings')}</span></button><button className="nav-item collapse-control" onClick={()=>setCollapsed(v=>!v)} title={collapsed?t('Развернуть меню','Expand sidebar'):t('Свернуть меню','Collapse sidebar')}><Icon name="collapse"/><span>{t('Свернуть меню','Collapse')}</span></button><div className="sidebar-version"><span>Lumos {__APP_VERSION__}</span><span>Windows</span></div></div>
  </aside>
  <div className="workspace"><header className="topbar">
  <div className="breadcrumb"><button onClick={()=>changePage('home')}>{t('Главная','Home')}</button>{page!=='home'&&<><Icon name="arrow" size={13}/><strong>{page==='settings'?t('Настройки','Settings'):page==='instances'?t('Сборки','Instances'):page==='catalog'?t('Каталог','Catalog'):page==='skins'?t('Скины','Skins'):page==='friends'?t('Друзья','Friends'):currentTitle}</strong></>}</div>
  <span className="topbar-aurora" aria-hidden="true"><AsciiScene scene="aurora-strip" cols={18} rows={1} cell={6}/></span>
  <div className="header-actions">{data.settings.offlineMode==='on'&&<button type="button" className="offline-pill" title={t('Включён офлайн-режим (сетевые проверки отключены)','Offline mode enabled')} onClick={()=>void setting('offlineMode','off')}><Icon name="shield" size={13}/>{t('Офлайн','Offline')}</button>}{updateBanner&&<button type="button" className="update-pill" title={t('Доступно обновление лаунчера','Launcher update available')} onClick={()=>{setSettingsTab('about');changePage('settings')}}><Icon name="download" size={13}/>v{updateBanner.latestVersion}</button>}<button type="button" className="lang-pill" title={t('Switch language to English','Переключить язык на русский')} onClick={()=>void setting('lang',lang==='en'?'ru':'en')}>{lang.toUpperCase()}</button><button className="icon-button" title={t('Компактный режим запуска','Compact launch mode')} aria-label={t('Компактный режим запуска','Compact launch mode')} onClick={()=>void setting('compactLaunch','on')}><Icon name="play" size={16}/></button><button className="icon-button command-shortcut" title={t('Быстрые действия · Ctrl+K','Quick search · Ctrl+K')} aria-label={t('Быстрые действия','Quick search')} onClick={()=>setCommands(true)}><Icon name="search" size={17}/><kbd aria-hidden="true">Ctrl K</kbd></button><button className={`icon-button ${task?.status==='running'?'has-dot':''}`} title={t('Загрузки','Downloads')} aria-label={t('Загрузки','Downloads')} onClick={()=>setModal('downloads')}><Icon name="download"/></button><button className="icon-button" title={t('Журнал','Logs')} aria-label={t('Журнал','Logs')} onClick={()=>setModal('logs')}><Icon name="terminal"/></button><span className="header-divider"/><button className="profile-button" onClick={()=>setModal('profile')}><ProfileAvatar nickname={profile?.nickname} skinKey={data.settings.selectedInstance}/><span><span className="profile-name-line">{profile?.nickname||t('Добавить профиль','Add profile')}<OwnerBadge username={profile?.nickname} badge={profile&&cloudUser&&profile.nickname.toLowerCase()===cloudUser.username.toLowerCase()?cloudUser.badge:null}/></span><small>{profile?(profile.kind==='microsoft'?t('Лицензия Microsoft','Microsoft Account'):cloudUser&&profile.nickname.toLowerCase()===cloudUser.username.toLowerCase()?t('Аккаунт Lumos','Lumos Account'):t('Локальный профиль','Local profile')):t('Начать знакомство','Get started')}</small></span><Icon name="chevron" size={15}/></button></div></header>
  <main className={`main-content ${page==='home'?'play-screen':''}`} key={page}>
  {!desktop&&<div className="notice"><Icon name="warning"/>{t('Открыт браузерный просмотр. Для сохранения данных и запуска игры откройте приложение Lumos.','Browser preview mode. Open the desktop Lumos app to save data and launch Minecraft.')}</div>}
{page==='home'&&<div className="launch-dashboard">
  <section className={`home-sky-banner ${running?'is-playing':''} ${asciiPulse?`ascii-flash-${asciiPulse}`:''}`} aria-label={t('Атмосфера дня','Atmosphere')}>
   <AsciiScene scene={running?'home-playing':(ascii?.scene||'home-sky')} cols={108} rows={7} cell={7}/>
   <div className="home-sky-caption"><span>{running?t('✦ Игровой сеанс активен','✦ Game session active'):new Date().getHours()<10&&new Date().getHours()>=5?t('☀ Утро в Lumos','☀ Morning in Lumos'):new Date().getHours()<18&&new Date().getHours()>=10?t('◈ День в Lumos','◈ Day in Lumos'):t('☾ Ночное небо Lumos','☾ Night sky in Lumos')}</span></div>
  </section>
  {updateBanner&&<section className="conflict-banner" role="region" aria-label={t('Обновление лаунчера','Launcher Update')}>
   <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}>
    <div><strong>{t(`Доступна новая версия Lumos ${updateBanner.latestVersion}`,`Lumos ${updateBanner.latestVersion} is available`)}</strong><p className="muted" style={{margin:'2px 0 0'}}>{t('Обновитесь в один клик с проверкой SHA-256 — ваши сборки и профили сохранятся.','One-click update with SHA-256 verification — your instances and profiles stay intact.')}</p></div>
    <div className="health-actions">
     {updateBanner.assetUrl&&updateBanner.assetName&&<Button primary icon="download" onClick={()=>void api<string>('install_update',{url:updateBanner.assetUrl,assetName:updateBanner.assetName,expectedSha256:updateBanner.expectedSha256||null}).catch(e=>notify(errorText(e),true))}>{t(`Обновить до ${updateBanner.latestVersion}`,`Update to ${updateBanner.latestVersion}`)}</Button>}
     <Button onClick={()=>{setSettingsTab('about');changePage('settings')}}>{t('Подробнее','Details')}</Button>
    </div>
   </div>
  </section>}
  <SessionTimer lang={lang}/>
    {(()=>{const latest=versions.find(v=>v.type==='release');if(!desktop||!latest)return null;
      const days=latest.releaseTime?Math.floor((Date.now()-Date.parse(latest.releaseTime))/86400000):null;
      const fresh=days!==null&&days>=0&&days<=14;
      return <section className="fresh-version" aria-label={t('Последняя версия Minecraft','Latest Minecraft release')}>
        <div><span className="fresh-label">{t('✦ Последний релиз','✦ Latest Release')}</span><strong>Minecraft {latest.id}</strong><small>{latest.releaseTime?new Date(latest.releaseTime).toLocaleDateString(lang==='en'?'en-US':'ru-RU',{day:'numeric',month:'long',year:'numeric'}):t('список версий обновляется автоматически','versions sync automatically')}</small></div>
        {fresh&&<span className="fresh-pill">{t('Новая','New')}</span>}
        <Button primary icon="plus" onClick={()=>setModal('create')}>{t('Создать сборку','New Instance')}</Button>
      </section>})()}
    {!selected&&<section className="world-hero" aria-labelledby="world-title">
      <div className="world-hero-content">
        <div className="world-hero-info">
          <span className="world-hero-label">{t('Начните здесь','Start here')}</span><h1 id="world-title">{t('Ваш первый мир','Your first world')}</h1>
          <p>{t('Соберите Minecraft под себя. Начните с чистой игры или подберите загрузчик для модов.','Tailor Minecraft your way. Start clean or pick a modpack preset.')}</p>
          <div className="world-hero-actions">
            <Button primary icon="plus" onClick={()=>setModal('create')}>{t('Создать сборку','Create Instance')}</Button>
          </div>
          <div className="world-hero-hint"><Icon name="shield" size={16}/><span>{t('Каждая сборка хранится отдельно','Every instance is isolated')}</span></div>
        </div>
        <img className="world-gateway" src="/art/lumos-first-world-v2.webp" alt="" draggable={false}/>
      </div>
    </section>}
    {data.instances.length>0&&<>
      <div className="section-heading recent-heading"><h2>{t('Недавние сборки','Recent Instances')} <span className="recent-count">{Math.min(recent.length,6)}</span></h2><div className="heading-actions">
        <Button icon="plus" onClick={()=>setModal('create')}>{t('Новая сборка','New Instance')}</Button>
        <Button icon="arrow" onClick={()=>changePage('instances')}>{t('Все сборки','All Instances')}</Button>
      </div></div>
      <div className="recent-grid">{recent.slice(0,6).map(i=><button key={i.id} className={`recent-card hero-${data.settings['instanceCover:'+i.id]||coverForIcon(data.settings['instanceIcon:'+i.id]||'forest')} ${selected?.id===i.id?'selected':''}`} aria-pressed={selected?.id===i.id} title={t('Клик — выбрать, двойной клик — открыть сборку','Click to select, double-click to open')} onClick={()=>void setting('selectedInstance',i.id)} onDoubleClick={()=>{changePage('instances',i.id);void setting('selectedInstance',i.id)}}>
        <InstanceSymbol loader={i.loader} variant={displayIcon(i)}/>
        <div className="recent-info"><strong>{pinnedSet.has(i.id)?'★ ':''}{i.name}</strong><small>Minecraft {i.version} · {i.loader}</small><span className="recent-status" data-ready={i.installed}><i aria-hidden="true"/>{data.runningIds?.includes(i.id)?t('Запущена','Running'):i.installed?t('Готова к запуску','Ready to play'):t('Требуется установка','Install required')}</span></div>
        {selected?.id===i.id&&<span className="recent-active-mark" aria-hidden="true"><Icon name="check" size={14}/></span>}
      </button>)}</div>
    </>}
  </div>}
  {page==='instances'&&workspaceId&&data.instances.find(i=>i.id===workspaceId)&&<InstanceWorkspace instance={data.instances.find(i=>i.id===workspaceId)!} icon={displayIcon(data.instances.find(i=>i.id===workspaceId)!)} bannerAscii={data.settings[`instanceBannerAscii:${workspaceId}`]} bannerColor={data.settings[`instanceBannerColor:${workspaceId}`]} onBack={()=>setWorkspaceId('')} onCatalog={()=>{void setting('selectedInstance',workspaceId).then(()=>setPage('catalog'))}} onPlay={()=>primaryAction(data.instances.find(i=>i.id===workspaceId)!)} onPlayWorld={world=>{const inst=data.instances.find(i=>i.id===workspaceId);if(inst)void launch(inst,undefined,world)}} onShare={()=>setShareId(workspaceId)} onSettings={()=>setDetails(data.instances.find(i=>i.id===workspaceId)!)} onRepair={()=>void install(data.instances.find(i=>i.id===workspaceId)!)} notify={notify}/>}
  {page==='instances'&&!workspaceId&&<><div className="page-heading"><div><h1><ScrambleText text={t('Мои сборки','My Instances')} active={data.settings.motion!=='off'}/><span className="count">{data.instances.length}</span></h1><p className="muted">{t('Управляйте версиями игры, модами и мирами','Manage game versions, mods, and worlds')}</p></div><div className="heading-actions"><Button icon="download" disabled={busy} onClick={()=>{setImportTab('launchers');setImportRoot('');setImportOpen(true)}}>{t('Перенос и импорт','Import & Migrate')}</Button><Button primary icon="plus" onClick={()=>setModal('create')}>{t('Создать сборку','Create Instance')}</Button></div></div><div className="toolbar"><button className="button auto-icons-toggle" type="button" aria-pressed={data.settings.autoInstanceIcons!=='off'} onClick={e=>{void setting('autoInstanceIcons',data.settings.autoInstanceIcons==='off'?'on':'off');const grid=document.querySelector('.instances-grid');if(grid){grid.classList.add('icons-wave');setTimeout(()=>grid.classList.remove('icons-wave'),950)}}} title={t('Автоматические значки можно выключить; сохранённые значки останутся прежними','Automatic icons can be toggled off; manual icons remain kept')}><Icon name="spark" size={16}/>{t('Автозначки','Auto icons')}</button><div className="search-field"><Icon name="search" size={18}/><SearchBox query={query} onQuery={setQuery}/></div><select aria-label={t('Загрузчик сборки','Loader')} value={instanceLoader} onChange={e=>setInstanceLoader(e.target.value)}><option value="all">{t('Все загрузчики','All loaders')}</option><option value="vanilla">Vanilla</option><option value="fabric">Fabric</option><option value="forge">Forge</option><option value="neoforge">NeoForge</option><option value="quilt">Quilt</option></select><select aria-label={t('Сортировка сборок','Sort instances')} value={instanceOrder} onChange={e=>setInstanceOrder(e.target.value)}><option value="recent">{t('По последнему запуску','Recently played')}</option><option value="name">{t('По названию','Name')}</option><option value="version">{t('По версии','Version')}</option><option value="loader">{t('По загрузчику','Loader')}</option></select><div className="segmented"><button className={data.settings.compact!=='true'?'active':''} aria-label="Grid" aria-pressed={data.settings.compact!=='true'} onClick={()=>void setting('compact','false')}><Icon name="grid" size={18}/></button><button className={data.settings.compact==='true'?'active':''} aria-label="List" aria-pressed={data.settings.compact==='true'} onClick={()=>void setting('compact','true')}><Icon name="list" size={18}/></button></div></div>{filtered.length?<div className="instances-grid">{filtered.map(i=><article key={i.id} data-instance-id={i.id} className="instance-card"><div data-emblem={displayIcon(i)} className={`card-cover ${i.loader} cover-${data.settings[`instanceCover:${i.id}`]||coverForIcon(data.settings[`instanceIcon:${i.id}`]||'forest')}`}><img className="build-illustration" src={buildArtwork(displayIcon(i))} alt="" loading="lazy"/><InstanceSymbol loader={i.loader} large variant={displayIcon(i)}/><span className="loader-label">{i.loader}</span></div><div className="card-body"><div className="card-title-row"><h3><button className="instance-open" onClick={()=>{setWorkspaceId(i.id);void setting('selectedInstance',i.id)}}>{i.name}</button></h3><button type="button" className={`pin-btn ${pinnedSet.has(i.id)?'pinned':''}`} title={pinnedSet.has(i.id)?t('Открепить','Unpin'):t('Закрепить в избранном','Pin favorite')} aria-label={t('Закрепить','Pin')} onClick={()=>togglePin(i.id)}>{pinnedSet.has(i.id)?'★':'☆'}</button></div><div className="card-meta"><span className="card-version" title={`Minecraft ${i.version}`}>Minecraft {i.version}</span><CardMeta i={i}/></div><CardActions i={i} disabled={busy||running} onPlay={()=>primaryAction(i)} onInstall={()=>primaryAction(i)} onFolder={()=>void action(()=>api('open_folder',{id:i.id}))} onSettings={()=>setDetails(i)} onDelete={()=>setConfirmDelete(i)} onCancel={id=>{void api('cancel_install',{id}).catch(e=>notify(errorText(e),true))}} onRetry={()=>primaryAction(i)}/></div></article>)}{data.settings.compact!=='true'&&<CreateCard onCreate={()=>setModal('create')}/>}</div>:!query&&instanceLoader==='all'&&!data.instances.length?<section className="empty ascii-empty portal-empty"><AsciiScene scene="portal" cols={12} rows={14} cell={6}/><div className="portal-copy"><h3>{t('Создайте первую сборку','Create your first instance')}</h3><p>{t('Выберите версию Minecraft и загрузчик — остальное Lumos соберёт сам.','Choose a Minecraft version and mod loader — Lumos handles the rest.')}</p><Button primary icon="plus" onClick={()=>setModal('create')}>{t('Создать сборку','Create Instance')}</Button></div></section>:<Empty icon="instances" title={query||instanceLoader!=='all'?t('Сборки не найдены','No instances found'):t('Место для ваших миров','Space for your worlds')} text={query||instanceLoader!=='all'?t('Измените поиск или выберите другой загрузчик.','Adjust your search or loader filter.'):t('Каждая сборка хранит свои моды, настройки и миры отдельно.','Each instance keeps its own mods, settings, and worlds.')}>{query||instanceLoader!=='all'?<Button onClick={()=>{setQuery('');setInstanceLoader('all')}}>{t('Сбросить фильтры','Reset filters')}</Button>:<Button primary icon="plus" onClick={()=>setModal('create')}>{t('Создать сборку','Create Instance')}</Button>}</Empty>}</>}
  {page==='catalog'&&<Catalog versions={versions} instances={data.instances} selected={selected} notify={notify} busy={busy} setBusy={setBusy} onCreate={()=>setModal('create')} onChanged={()=>void refresh()} onCreated={i=>{void refresh();changePage('instances',i.id)}}/>}
  {page==='skins'&&<React.Suspense fallback={<Empty icon="skins" title={t('Открываем гардероб','Opening wardrobe')} text={t('Загрузка 3D-просмотра…','Loading 3D viewer…')}/>}><SkinStudio notify={notify}/></React.Suspense>}
  {page==='friends'&&<React.Suspense fallback={<Empty icon="friends" title={t('Открываем друзей','Opening friends')} text={t('Подготавливаем переписку…','Preparing chat…')}/>}><FriendsPage settings={data.settings} save={setting} instances={data.instances} selectedInstance={selected} onImportShareLink={link=>setLinkImport(link)} onJoinAddress={(addr,mcVer)=>{const match=data.instances.find(i=>i.installed&&i.version===mcVer)||data.instances.find(i=>i.installed);if(!match){notify(t(`Установите сборку Minecraft ${mcVer} для входа`,`Install a Minecraft ${mcVer} instance first`),true);return;}void launch(match,addr)}} notify={notify}/></React.Suspense>}
  {page==='settings'&&<Settings wallpaperUrl={wallpaperUrl} data={data} setting={setting} notify={notify} action={action} ascii={ascii} saveAscii={saveAscii} go={(p:string)=>changePage(p)} initialTab={settingsTab} preloadedUpdate={updateBanner}/>}
  {page==='home'&&selected&&<section className={`home-playbar hero-${data.settings['instanceCover:'+selected.id]||coverForIcon(data.settings['instanceIcon:'+selected.id]||'forest')}`} aria-label={t('Выбранная сборка','Selected instance')}>
    <span className="home-playbar-ascii" aria-hidden="true">{data.settings[`instanceBannerAscii:${selected.id}`]?.trim()?<pre className="instance-ascii-banner" style={data.settings[`instanceBannerColor:${selected.id}`]?{color:data.settings[`instanceBannerColor:${selected.id}`]}:undefined}>{data.settings[`instanceBannerAscii:${selected.id}`]}</pre>:<AsciiScene scene={loaderScene(selected.loader)} cols={22} rows={7} cell={7}/>}</span>
    <InstanceSymbol large loader={selected.loader} variant={displayIcon(selected)}/><div className="home-play-info"><h1>{selected.name}</h1><div className="home-play-pills"><span>{selected.loader}</span><span>Minecraft {selected.version}</span>{data.settings[`memoryMb:${selected.id}`]||data.settings.memory?<span className="runtime-mini-pill">{((Number(data.settings[`memoryMb:${selected.id}`]||data.settings.memory))/1024).toFixed(1)} {t('ГБ ОЗУ','GB RAM')}</span>:null}{data.settings[`jvmPreset:${selected.id}`]&&data.settings[`jvmPreset:${selected.id}`]!=='default'?<span className="runtime-mini-pill">{data.settings[`jvmPreset:${selected.id}`].toUpperCase()}</span>:null}{humanizeLastPlayed(selected.lastPlayed,lang)&&<span>{t('Был в игре','Last played')} {humanizeLastPlayed(selected.lastPlayed,lang)}</span>}</div><PlaytimeChip id={selected.id}/></div>
    <div className="home-play-actions">
      <Button icon="instances" onClick={()=>changePage('instances',selected.id)}>{t('Контент','Content')}</Button>
      <Button icon="external" onClick={()=>setShareId(selected.id)}>{t('Поделиться','Share')}</Button>
      <Button icon="folder" onClick={()=>void action(()=>api('open_folder',{id:selected.id}))}>{t('Папка','Folder')}</Button>
      <Button icon="settings" onClick={()=>setDetails(selected)}>{t('Настроить','Settings')}</Button>
      {data.runningIds?.includes(selected.id)?<Button className="danger danger-stop-btn" icon="close" onClick={()=>killGame(selected.id)}>{t('Остановить','Stop')}</Button>:<Button primary icon={selected.installed?'play':'download'} disabled={busy||running} onClick={()=>primaryAction(selected)}>{selected.installed?t('Играть','Play'):t('Установить','Install')}</Button>}
    </div>
  </section>}
  {page==='home'&&<pre className="home-ascii-divider" aria-hidden="true">✦ ──── ✦ ──── ✦ ──── ✦ ──── ✦ ──── ✦ ──── ✦ ──── ✦</pre>}
  {page==='home'&&<section className="home-console" aria-label={t('Журнал игры','Game console')}>
    <ActivityStats running={running} scene={ascii?.scene}/>
    <button className="console-toggle" aria-expanded={consoleOpen} aria-controls="home-log" onClick={()=>setConsoleOpen(v=>!v)}>
      <Icon name="terminal" size={17}/><strong>{t('Журнал игры','Game Log')}</strong><span>{running?t('Minecraft запущен','Minecraft is running'):busy?t('Выполняется операция','Working…'):logs.length?`${logs.length} ${lang==='en'?'lines':plural(logs.length,'запись','записи','записей')}`:t('Нет записей','Empty')}</span><Icon name="chevron" size={16}/>
    </button>
    {consoleOpen&&<div id="home-log" className="home-log"><div className="logs" role="log">{logs.length?logs.slice(-5).map((line,i)=><div key={i}>{line}</div>):<span>{t('Здесь появятся сообщения установки и Minecraft.','Install & game logs appear here.')}<span className="ascii-cursor" aria-hidden="true">█</span></span>}</div><Button icon="terminal" onClick={()=>setModal('logs')}>{t('Открыть весь журнал','Open Log Monitor')}</Button></div>}
  </section>}
  {page==='home'&&<ServerStatusPanel lang={lang} savedServers={data.settings.savedServers||''} onSaveServers={v=>setting('savedServers',v)} notify={notify} canJoin={Boolean(selected?.installed&&!busy&&!running)} onJoin={addr=>{if(selected)void launch(selected,addr)}}/>}
  </main>{selected&&page==='instances'&&!workspaceId&&<section className="launch-dock" aria-label={t('Выбранная сборка','Selected instance')}><InstanceSymbol loader={selected.loader} variant={displayIcon(selected)}/><div className="dock-name"><strong>{selected.name}</strong><small>{selected.loader} · Minecraft {selected.version}</small></div><div className="dock-tools"><Button icon="catalog" onClick={()=>{setWorkspaceId(selected.id);setPage('instances')}}>{t('Контент','Content')}</Button><Button icon="terminal" onClick={()=>setModal('logs')}>{t('Логи','Logs')}</Button><Button icon="folder" onClick={()=>void action(()=>api('open_folder',{id:selected.id}))}>{t('Папка','Folder')}</Button><Button icon="settings" onClick={()=>setDetails(selected)}>{t('Настройки','Settings')}</Button></div><Button primary icon={selected.installed?'play':'download'} disabled={busy||running} onClick={()=>primaryAction(selected)}>{running?t('Запущена','Running'):selected.installed?t('Играть','Play'):t('Установить','Install')}</Button></section>}
</div></>}
  {task&&<div className={`task-tray ${task.status}`} role="status"><button className="task-summary" onClick={()=>setModal('downloads')}><span className={task.status==='running'?'spinner':'task-symbol'}>{task.status!=='running'&&<Icon name={task.status==='error'?'warning':'check'} size={18}/>}</span><span><strong>{task.status==='error'?t('Не удалось завершить операцию','Operation failed'):task.label}</strong><small>{task.status==='running'?task.total?`${task.done.toLocaleString(lang==='en'?'en-US':'ru')} / ${task.total.toLocaleString(lang==='en'?'en-US':'ru')}`:`${task.done.toLocaleString(lang==='en'?'en-US':'ru')} ${t('обработано','processed')}`:task.status==='error'?t('Открыть подробности','View details'):t('Готово','Done')}</small></span></button>{task.status==='running'?<button className="icon-button" aria-label={t('Отменить','Cancel')} onClick={()=>void api('cancel_task')}><Icon name="close" size={16}/></button>:<button className="icon-button" aria-label={t('Скрыть','Dismiss')} onClick={()=>setTask(null)}><Icon name="close" size={16}/></button>}<div className="task-bar" style={{width:`${task.total?Math.round(task.done/task.total*100):0}%`}}/></div>}
  {toast&&<div className={`toast ${toast.error?'error':''}`} role={toast.error?'alert':'status'}><span className="toast-icon" aria-hidden="true"><Icon name={toast.error?'warning':'check'} size={15}/></span><span className="toast-msg">{toast.message}</span><button className="icon-button" aria-label={t('Скрыть сообщение','Dismiss')} onClick={()=>setToast(null)}><Icon name="close" size={16}/></button><span className="toast-progress" aria-hidden="true"/></div>}
  {modal==='create'&&<Modal wide title={t('Новая сборка','New Instance')} subtitle={t('Готовые шаблоны, свой конструктор или клонирование сборки','Starter templates, custom builder, or clone existing')} onClose={()=>setModal(null)}>
   <React.Suspense fallback={null}><CreateStudio
    lang={lang}
    presetName={buildPreset?.name}
    presetLoader={buildPreset?.loader}
    presetIcon={buildPreset?.icon}
    versions={versions}
    loading={versionsLoading}
    cached={versionCached}
    error={versionError}
    reload={loadVersions}
    instances={data.instances}
    onClose={()=>setModal(null)}
    onOpenImport={()=>{setModal(null);setImportTab('launchers');setImportRoot('');setImportOpen(true)}}
    onDuplicate={async(sourceId,newName)=>{const copy=await api<Instance>('duplicate_instance',{id:sourceId});if(newName)await api('rename_instance',{id:copy.id,name:newName}).catch(()=>{});await refresh();void setting('selectedInstance',copy.id);setModal(null);changePage('instances',copy.id);notify(t(`Сборка «${newName||copy.name}» клонирована`,`Cloned "${newName||copy.name}"`))}}
    onCreate={async(p:CreateSubmitPayload)=>{
     const i=await api<Instance>('create_instance',{name:p.name,version:p.version,loader:p.loader,loaderVersion:p.loaderVersion||null});
     if(p.icon!=='auto'){await api('save_setting',{key:`instanceIcon:${i.id}`,value:p.icon});await api('save_setting',{key:`instanceIconManual:${i.id}`,value:'on'})}
     if(p.memoryMb){await api('save_setting',{key:`memory:${i.id}`,value:p.memoryMb}).catch(()=>{})}
     if(p.jvmPreset&&p.jvmPreset!=='default'){await api('save_setting',{key:`jvmPreset:${i.id}`,value:p.jvmPreset}).catch(()=>{})}
     if(!p.autoWorldBackup){await api('save_setting',{key:`autoWorldBackup:${i.id}`,value:'off'}).catch(()=>{})}
     if(p.copyOptionsFrom){await api('copy_instance_options',{sourceId:p.copyOptionsFrom,targetId:i.id}).catch(()=>{})}
     let msg=p.installNow?t('Сборка создана — запускаем установку игры…','Instance created — installing game files…'):t('Сборка создана. Нажмите «Установить» для загрузки файлов.','Instance created. Click Install when ready.');
     if((p.modPreset&&p.modPreset!=='none'||p.extraMods.length>0)&&p.loader!=='vanilla'){
      try{
       const res=await api<{installed:string[];failed:{project:string;reason:string}[]}>('apply_instance_preset',{id:i.id,preset:p.modPreset,extraMods:p.extraMods});
       if(res.failed.length){const skipped=res.failed.map(f=>`${f.project} (${f.reason})`).join(', ');msg=t(`Сборка создана. Установлено: ${res.installed.join(', ')||'0'}. Пропущено: ${skipped}`,`Created. Installed: ${res.installed.join(', ')||'0'}. Skipped: ${skipped}`)}
       else if(res.installed.length){msg=t(`Сборка создана с модами: ${res.installed.join(', ')}`,`Instance created with mods: ${res.installed.join(', ')}`)}
      }catch(e){msg=t(`Сборка создана, но моды не скачались: ${errorText(e)}`,`Instance created, mods failed: ${errorText(e)}`)}
     }
     await refresh();
     void setting('selectedInstance',i.id);
     setModal(null);
     changePage('instances');
     notify(msg);
     if(p.installNow)void install(i);
    }}
   /></React.Suspense>
  </Modal>}
  {modal==='profile'&&<ProfileModal data={data} cloudUser={cloudUser} onSignedIn={uname=>void syncCloudProfile(uname,true)} onClose={()=>setModal(null)} onOpenSkins={()=>{setModal(null);changePage('skins')}} onOpenLogs={()=>{setModal(null);setModal('logs')}} onOpenFriends={()=>{setModal(null);changePage('friends')}} onCheckUpdates={()=>{void api<any>('check_for_updates').then(info=>{if(info?.hasUpdate){setUpdateBanner(info);setUpdatePrompt(true)}else notify(t('Установлена актуальная версия Lumos','Lumos is up to date'))}).catch(e=>notify(errorText(e),true))}} notify={notify} select={id=>void setting('selectedProfile',id)} onRefresh={refresh} onAdd={async nickname=>{await api('add_profile',{nickname});await refresh();notify(t('Локальный профиль добавлен','Local profile added'))}} onRemove={async id=>{await api('remove_profile',{id});await refresh();notify(t('Профиль удалён','Profile removed'))}}/>}
  {modal==='downloads'&&<Modal title={t('Загрузки и операции','Downloads & Tasks')} subtitle={t('Настоящий прогресс текущей задачи','Live progress of active operation')} onClose={()=>setModal(null)}>{task?<div className="download-detail"><img className="operation-art" src={task.status==='running'?'/art/generated/30.webp':task.status==='error'?'/art/generated/24.webp':'/art/generated/04.webp'} alt=""/><div className="download-title"><Icon name={task.status==='error'?'warning':'download'}/><strong>{task.label}</strong></div><progress max={task.total||1} value={task.total?task.done:undefined}/><p className="muted">{task.total?`${task.done} / ${task.total}`:`${task.done} ${t('обработано','processed')}`} · {task.status==='running'?t('Выполняется','Running'):task.status==='error'?t('Ошибка','Error'):t('Завершено','Complete')}</p>{task.status==='running'&&<Button onClick={()=>void api('cancel_task')}>{t('Отменить операцию','Cancel operation')}</Button>}{task.status==='error'&&<p>{t('Проверьте подключение к сети. Повторная установка использует проверенные файлы из кеша.','Check your network connection. Re-running reuses verified cached files.')}</p>}</div>:<Empty icon="download" title={t('Пока ничего не загружается','Nothing downloading yet')} text={t('Прогресс установки игры и дополнений появится здесь.','Game and mod installation progress will appear here.')}/>}</Modal>}
  {modal==='logs'&&<Modal wide title={t('Монитор логов','Log Monitor')} subtitle={t('Логи игры, установка и системные события','Game logs, installs, and system events')} onClose={()=>setModal(null)}><React.Suspense fallback={null}><LogMonitor launcherLogs={logs} gameLogs={gameLogs} notify={notify} onExport={()=>void action(()=>api('export_logs'),t('Отчёт экспортирован','Log report exported'))}/></React.Suspense></Modal>}
  {details&&<InstanceDetails instance={data.instances.find(i=>i.id===details.id)||details} onClose={()=>setDetails(null)} notify={notify} icon={data.settings[`instanceIconManual:${details.id}`]==='on'||data.settings.autoInstanceIcons==='off'?(data.settings[`instanceIcon:${details.id}`]||'auto'):'auto'} cover={data.settings[`instanceCover:${details.id}`]||coverForIcon(data.settings[`instanceIcon:${details.id}`]||'forest')} bannerAscii={data.settings[`instanceBannerAscii:${details.id}`]||''} bannerColor={data.settings[`instanceBannerColor:${details.id}`]||''} onBanner={async(asciiText,color)=>{await setting(`instanceBannerAscii:${details.id}`,asciiText);await setting(`instanceBannerColor:${details.id}`,color)}} onCover={cover=>void setting(`instanceCover:${details.id}`,cover)} onIcon={icon=>void (async()=>{if(icon!=='auto')await setting(`instanceIcon:${details.id}`,icon);await setting(`instanceIconManual:${details.id}`,icon==='auto'?'off':'on')})()} onDelete={()=>{setConfirmDelete(details);setDetails(null)}} onDuplicated={()=>void refresh()} onRename={async name=>{await api('rename_instance',{id:details.id,name});await refresh();notify(t('Название сохранено','Name saved'))}}/>}
  {confirmDelete&&<Modal title={t('Удалить сборку?','Delete instance?')} subtitle={confirmDelete.name} onClose={()=>setConfirmDelete(null)}><p>{t('Сборка исчезнет из списка. Её файлы и миры сохранятся в резервной папке Lumos.','The instance will leave the list. Its files and worlds are safely moved to backups.')}</p><div className="modal-footer"><Button onClick={()=>setConfirmDelete(null)}>{t('Отмена','Cancel')}</Button><Button icon="trash" className="danger" onClick={()=>void action(async()=>{await api('delete_instance',{id:confirmDelete.id});setConfirmDelete(null)},t('Сборка перемещена в резервную папку','Instance moved to backups'))}>{t('Удалить сборку','Delete Instance')}</Button></div></Modal>}
  {launchWarn&&<Modal title={t('Предупреждения перед запуском','Pre-launch Warnings')} subtitle={launchWarn.instance.name} onClose={()=>setLaunchWarn(null)}>
   <p className="muted">{t('Найдены потенциальные конфликты модов или несовместимость Java:','Potential mod conflicts or Java compatibility issues detected:')}</p>
   <div className="audit-issues">{launchWarn.warnings.map((w,idx)=><article key={idx} className={`audit-issue ${w.severity||'warning'}`}><Icon name="warning" size={17}/><div><h3>{w.modName}</h3><p>{w.reason}</p></div></article>)}</div>
   <div className="modal-footer"><Button onClick={()=>setLaunchWarn(null)}>{t('Отмена','Cancel')}</Button><Button primary icon="play" onClick={()=>{const target=launchWarn.instance;setLaunchWarn(null);void doLaunch(target)}}>{t('Всё равно запустить','Launch anyway')}</Button></div>
  </Modal>}
  {crashAlert&&<Modal title={t('Игра завершилась с ошибкой','Minecraft Crashed')} subtitle={`${crashAlert.instance.name}${crashAlert.code!==null?` · Exit ${crashAlert.code}`:''}`} onClose={()=>setCrashAlert(null)}>
   {crashAlert.doctor?<div className="crash-triage-box"><Icon name="warning" size={20}/><div><strong>{crashAlert.doctor.title}</strong><p>{crashAlert.doctor.detail}</p><small>{crashAlert.doctor.source}</small></div></div>:<p className="muted">{t('Процесс Minecraft завершился неожиданно. Откройте логи или диагностику сборки.','Minecraft exited unexpectedly. Check the Log Monitor or instance diagnostics.')}</p>}
   <div className="modal-footer"><Button icon="terminal" onClick={()=>{setCrashAlert(null);setModal('logs')}}>{t('Логи игры','Game Logs')}</Button><Button primary icon="shield" onClick={()=>{const id=crashAlert.instance.id;setCrashAlert(null);changePage('instances',id)}}>{t('Открыть сборку и диагностику','Open Diagnostics')}</Button></div>
  </Modal>}
 </div></LangContext.Provider>
}

function ProfileModal({data,cloudUser,onSignedIn,onClose,onOpenSkins,onOpenLogs,onOpenFriends,onCheckUpdates,notify,select,onAdd,onRemove,onRefresh}:{data:Snapshot;cloudUser?:{username:string;badge?:string|null}|null;onSignedIn?:(username:string)=>void;onClose:()=>void;onOpenSkins?:()=>void;onOpenLogs?:()=>void;onOpenFriends?:()=>void;onCheckUpdates?:()=>void;notify?:Notify;select:(id:string)=>void;onAdd:(nickname:string)=>Promise<void>;onRemove:(id:string)=>Promise<void>;onRefresh:()=>Promise<void>}){
 const {t}=useI18n();
 const [nickname,setNickname]=useState(''),[error,setError]=useState(''),[saving,setSaving]=useState(false),[tab,setTab]=useState<'local'|'lumos'|'microsoft'>('local');
 const activeProfile=data.profiles.find(p=>p.id===data.settings.selectedProfile)||data.profiles[0];
 const hasOwner=(activeProfile&&isReservedOwner(activeProfile.nickname))||cloudUser?.badge==='owner'||isReservedOwner(cloudUser?.username)||data.profiles.some(p=>isReservedOwner(p.nickname));
 const ownerName=activeProfile?.nickname||cloudUser?.username||'samiyrealniy';
 return <Modal title={t('Ваш профиль','Your Profile')} subtitle={t('Ник без лицензии, аккаунт Lumos и опциональный Microsoft','Offline nickname, Lumos Account & optional Microsoft')} onClose={onClose}><div className="account-mode" role="group" aria-label={t('Тип профиля','Profile type')}><button type="button" aria-pressed={tab==='local'} onClick={()=>setTab('local')}><Icon name="user" size={16}/>{t('Игровые ники','Game nicknames')}</button><button type="button" aria-pressed={tab==='lumos'} onClick={()=>setTab('lumos')}><Icon name="friends" size={16}/>{t('Аккаунт Lumos','Lumos Account')}</button><button type="button" aria-pressed={tab==='microsoft'} onClick={()=>setTab('microsoft')}><Icon name="shield" size={16}/>Microsoft</button></div>
 {hasOwner&&<div className="owner-perks-card">
  <div className="owner-perks-head">
   <strong><OwnerBadge username={ownerName} badge="owner"/>{t('Панель создателя Lumos ✦','Lumos Creator Panel ✦')}</strong>
   <span className="owner-perks-tag">{t('Подтверждённый статус','Verified Creator')}</span>
  </div>
  <div className="owner-perks-actions">
   {onCheckUpdates&&<Button icon="download" onClick={onCheckUpdates}>{t('Проверить релиз','Check release')}</Button>}
   {onOpenLogs&&<Button icon="terminal" onClick={onOpenLogs}>{t('Монитор логов','Log Monitor')}</Button>}
   {onOpenFriends&&<Button icon="friends" onClick={onOpenFriends}>{t('Друзья и сервер','Friends & Host')}</Button>}
   <Button icon="check" onClick={()=>{void navigator.clipboard?.writeText(`${ownerName} · Lumos Creator ✦`).catch(()=>{});notify?.(t('Тег создателя скопирован','Creator tag copied'))}}>{t('Копировать тег','Copy tag')}</Button>
  </div>
 </div>}
 {tab==='lumos'?<CloudAccount settings={data.settings} onSignedIn={onSignedIn}/>:tab==='microsoft'?<MicrosoftAuthPanel settings={data.settings} onAuthorized={async()=>{await onRefresh()}}/>:<><div className="local-account-intro"><span className="account-avatar"><Icon name="user" size={24}/></span><div><h3>{t('Ник для ваших миров','Nickname for your worlds')}</h3><p>{t('Основной режим Lumos: работает без лицензии, регистрации и интернета.','Primary Lumos mode: works offline with no forced license or sign-up.')}</p></div>{onOpenSkins&&<Button icon="skins" onClick={onOpenSkins}>{t('Скины','Skins')}</Button>}</div><div className="profile-list">{data.profiles.map(p=><div key={p.id} className="profile-row"><button className="profile-pick" aria-pressed={data.settings.selectedProfile===p.id} onClick={()=>{select(p.id);onClose()}}><ProfileAvatar nickname={p.nickname} skinKey={data.settings.selectedInstance}/><span><strong>{p.nickname}<OwnerBadge username={p.nickname} badge={cloudUser&&p.nickname.toLowerCase()===cloudUser.username.toLowerCase()?cloudUser.badge:null}/></strong><small>{p.kind==='microsoft'?t('Microsoft (лицензия)','Microsoft (licensed)'):cloudUser&&p.nickname.toLowerCase()===cloudUser.username.toLowerCase()?t('Аккаунт Lumos','Lumos Account'):t('Игровой профиль','Game profile')}</small></span><Icon name={data.settings.selectedProfile===p.id?'check':'arrow'} size={17}/></button>{data.profiles.length>1&&<button type="button" className="icon-button" title={t('Удалить профиль','Remove profile')} aria-label={`Remove ${p.nickname}`} onClick={()=>void onRemove(p.id).catch(e=>setError(errorText(e)))}><Icon name="trash" size={15}/></button>}</div>)}</div><form className="local-profile-form" onSubmit={e=>{e.preventDefault();setSaving(true);void onAdd(nickname.trim()).then(()=>setNickname('')).catch(e=>setError(errorText(e))).finally(()=>setSaving(false))}}><label className="field">{t('Новый игровой ник','New nickname')}<input placeholder="LumosPlayer" minLength={3} maxLength={16} pattern="[A-Za-z0-9_]{3,16}" autoComplete="off" required value={nickname} onChange={e=>{setNickname(e.target.value);setError('')}}/></label>{error&&<p className="inline-error" role="alert">{error}</p>}<Button primary type="submit" icon="plus" disabled={saving||nickname.trim().length<3}>{saving?t('Добавляем…','Adding…'):t('Добавить профиль','Add Profile')}</Button></form><p className="form-hint">{t('Вход по нику и аккаунт Lumos не требуют лицензии. Вкладка Microsoft нужна только для официальных серверов.','Local nicknames and Lumos Accounts need no paid license. Use Microsoft only for online-mode servers.')}</p></>}
 </Modal>
}

function InstanceDetails({instance:i,onClose,notify,onDelete,onDuplicated,onRename,icon,onIcon,cover,onCover,bannerAscii,bannerColor,onBanner}:{instance:Instance;onClose:()=>void;notify:Notify;onDelete:()=>void;onDuplicated:()=>void;onRename:(name:string)=>Promise<void>;icon:string;onIcon:(icon:string)=>void;cover:string;onCover:(cover:string)=>void;bannerAscii?:string;bannerColor?:string;onBanner?:(a:string,c:string)=>Promise<void>}){
 const {t}=useI18n();
 const [name,setName]=useState(i.name),[check,setCheck]=useState<{issues:string[];scope:string}|null>(null),[items,setItems]=useState<{filename:string;projectId:string}[]>([]),[checking,setChecking]=useState(false),[includeWorlds,setIncludeWorlds]=useState(false),[sharing,setSharing]=useState(false);
 useEffect(()=>{void api<typeof items>('installed_content',{id:i.id}).then(setItems).catch(e=>notify(errorText(e),true))},[i.id]);
 return <Modal title={t('Настройки сборки','Instance Settings')} subtitle={`Minecraft ${i.version} · ${i.loader}`} onClose={onClose}><form onSubmit={e=>{e.preventDefault();void onRename(name).catch(e=>notify(errorText(e),true))}}><label className="field">{t('Название','Name')}<input maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label><Button type="submit" icon="check">{t('Сохранить название','Save Name')}</Button></form><details className="runtime-disclosure"><summary>{t('Память, Java и сеть','Memory, Java & Network')}</summary><RuntimeControls id={i.id} notify={notify}/></details>{onBanner&&<details className="runtime-disclosure"><summary>{t('ASCII-баннер сборки','Instance ASCII Banner')}</summary><InstanceBannerEditor asciiText={bannerAscii||''} color={bannerColor||'#c5d8bc'} onSave={onBanner} notify={notify}/></details>}<div className="detail-section"><h3>{t('Значок сборки','Instance Icon')}</h3><p className="form-hint">{t('Авто подбирает разные значки. Выбранный вручную значок сохраняется.','Auto picks distinct emblems. Manual choice stays locked.')}</p><InstanceIconPicker value={icon} onChange={onIcon}/></div><div className="detail-section"><h3>Lumos Check</h3><p className="muted">{t('Проверьте наличие основных файлов сборки.','Verify core instance files and hashes.')}</p><Button icon="shield" disabled={checking} onClick={()=>{setChecking(true);void api<{issues:string[];scope:string}>('check_instance',{id:i.id}).then(setCheck).catch(e=>notify(errorText(e),true)).finally(()=>setChecking(false))}}>{checking?t('Проверка…','Checking…'):t('Проверить сборку','Run Check')}</Button>{check&&<div className={check.issues.length?'check-result warning':'check-result'}><strong>{check.issues.length?t('Требует внимания','Attention needed'):t('Базовые файлы на месте','All core files OK')}</strong>{check.issues.slice(0,8).map((v,n)=><p key={n}>{v}</p>)}<small>{check.scope}</small></div>}</div><div className="detail-section"><h3>{t('Установленные дополнения','Installed Content')} <span className="count">{items.length}</span></h3>{items.length?items.map(c=><div className="content-file" key={c.projectId}><Icon name="instances" size={16}/>{c.filename}</div>):<p className="muted">{t('Дополнений из каталога пока нет.','No catalog content installed yet.')}</p>}</div><div className="detail-section"><h3>{t('Импорт, экспорт и копии','Import, Export & Backups')}</h3><label className="checkbox-field"><input type="checkbox" checked={includeWorlds} onChange={e=>setIncludeWorlds(e.target.checked)}/>{t('Включить миры в экспорт','Include saves in export')}</label><div className="sharing-actions"><Button icon="instances" disabled={sharing} onClick={()=>{setSharing(true);void api('duplicate_instance',{id:i.id}).then(()=>{notify(t('Копия сборки создана','Instance duplicated'));onClose();onDuplicated()}).catch(e=>notify(errorText(e),true)).finally(()=>setSharing(false))}}>{t('Дублировать','Duplicate')}</Button><Button icon="download" disabled={sharing} onClick={()=>{setSharing(true);void api<string|null>('export_mrpack',{id:i.id,includeWorlds}).then(p=>{if(p)notify(t('Модпак .mrpack сохранён','Exported .mrpack archive'))}).catch(e=>notify(errorText(e),true)).finally(()=>setSharing(false))}}>{t('Экспорт .mrpack','Export .mrpack')}</Button><Button icon="download" disabled={sharing} onClick={()=>{setSharing(true);void api<string|null>('export_instance',{id:i.id,includeWorlds}).then(p=>{if(p)notify(t('Архив сборки сохранён','Instance archive saved'))}).catch(e=>notify(errorText(e),true)).finally(()=>setSharing(false))}}>{t('Экспорт .zip','Export .zip')}</Button><Button icon="instances" disabled={sharing} onClick={()=>{setSharing(true);void api<string|null>('export_server_pack',{id:i.id,includeWorlds}).then(p=>{if(p)notify(t('Серверный архив собран (клиентские моды исключены)','Server pack exported (client-only mods skipped)'))}).catch(e=>notify(errorText(e),true)).finally(()=>setSharing(false))}}>{t('Серверный пакет (.zip)','Server pack (.zip)')}</Button></div><p className="form-hint">{t('Импортируются архивы Lumos (.zip) и Modrinth (.mrpack). После импорта установите игровые файлы для проверки метаданных.','Supports Lumos (.zip) and Modrinth (.mrpack) archives.')}</p></div><div className="modal-footer"><Button icon="folder" onClick={()=>void api('open_folder',{id:i.id}).catch(e=>notify(errorText(e),true))}>{t('Открыть папку','Open Folder')}</Button><Button className="danger subtle" icon="trash" onClick={onDelete}>{t('Удалить сборку','Delete Instance')}</Button></div></Modal>
}

function DatapackDialog({id,hit,busy,setBusy,notify,onClose}:{id:string;hit:Hit;busy:boolean;setBusy:(value:boolean)=>void;notify:Notify;onClose:()=>void}){
 const {t}=useI18n();
 const [worlds,setWorlds]=useState<string[]|null>(null),[world,setWorld]=useState(''),[error,setError]=useState('');
 useEffect(()=>{
  let active=true;
  void api<{folder:string;valid:boolean}[]>('list_worlds',{id}).then(items=>{
   if(!active)return;
   const available=items.filter(item=>item.valid).map(item=>item.folder);
   setWorlds(available);
   setWorld(available[0]||'');
  }).catch(e=>{if(active)setError(errorText(e))});
  return()=>{active=false};
 },[id]);
 const install=async()=>{
  setBusy(true);
  setError('');
  try{
   await api('install_datapack',{id,project:hit.project_id,world});
   notify(t(`Датапак добавлен в мир «${world}»`,`Datapack added to world "${world}"`));
   onClose();
  }catch(e){setError(errorText(e))}
  finally{setBusy(false)}
 };
 return <Modal title={t('Добавить датапак в мир','Add Datapack to World')} subtitle={hit.title} onClose={()=>{if(!busy)onClose()}}>
  {error&&<p className="inline-error" role="alert">{error}</p>}
  {worlds?.length?<label className="field">{t('Мир','World')}<select value={world} disabled={busy} onChange={e=>setWorld(e.target.value)}>{worlds.map(name=><option key={name}>{name}</option>)}</select></label>:worlds?<p>{t('Создайте мир в Minecraft или импортируйте его на вкладке «Миры» в сборке.','Create a world in Minecraft or import one under the Worlds tab.')}</p>:!error&&<p>{t('Загружаем список миров…','Loading worlds…')}</p>}
  <div className="modal-footer"><Button disabled={busy} onClick={onClose}>{t('Закрыть','Close')}</Button><Button primary icon="download" disabled={busy||!world} onClick={()=>void install()}>{busy?t('Устанавливаем…','Installing…'):t('Установить датапак','Install Datapack')}</Button></div>
 </Modal>
}

function ModIcon({url,title}:{url?:string;title:string}){
 return <CachedImage src={url} fallback={<div className="mod-placeholder" aria-hidden="true">{title.trim().slice(0,1).toUpperCase()||'?'}</div>}/>;
}

function Catalog({versions,instances,selected,notify,busy,setBusy,onCreate,onChanged,onCreated}:{preset?:BuildPreset|null;versions:Version[];instances:Instance[];selected:Instance|undefined;notify:Notify;busy:boolean;setBusy:(v:boolean)=>void;onCreate:()=>void;onChanged:()=>void;onCreated?:(i:Instance)=>void}){
 const {lang,t}=useI18n();
 const [source,setSource]=useState('modrinth');
 const [kind,setKind]=useState('mod'),[query,setQuery]=useState(''),[target,setTarget]=useState(selected?.id||''),[hits,setHits]=useState<Hit[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[total,setTotal]=useState(0),[offset,setOffset]=useState(0),[retry,setRetry]=useState(0);
 const [openProject,setOpenProject]=useState<Hit|null>(null),[compatibleOnly,setCompatibleOnly]=useState(true),[packConfirm,setPackConfirm]=useState<Hit|null>(null);
 const [sort,setSort]=useState('downloads'),[gameVersion,setGameVersion]=useState(''),[loaderFilter,setLoaderFilter]=useState('');
 const [datapack,setDatapack]=useState<Hit|null>(null);
 useEffect(()=>{if(target&&!instances.some(i=>i.id===target))setTarget(selected?.id||'');else if(!target&&selected?.id)setTarget(selected.id)},[instances,selected?.id,target]);
 const targetInstance=instances.find(i=>i.id===target);
 const [installedIds,setInstalledIds]=useState<string[]>([]);
 useEffect(()=>{if(!target){setInstalledIds([]);return;}void api<{projectId:string}[]>('installed_content',{id:target}).then(v=>setInstalledIds(v.map(i=>i.projectId))).catch(()=>{})},[target,busy]);
 const [plan,setPlan]=useState<{hit:Hit;items:{name:string;version:string}[]}|null>(null),[planning,setPlanning]=useState('');
 useEffect(()=>{let active=true;const args={query,kind,instanceId:compatibleOnly?(target||null):null,offset,sort,gameVersion:compatibleOnly&&target?null:gameVersion||null,loader:kind!=='mod'||(compatibleOnly&&target)?null:loaderFilter||null};const cached=peekSearch(args);if(cached){setHits(cached.hits);setTotal(cached.total_hits);setLoading(false)}else setLoading(true);setError('');const t=setTimeout(()=>{void cachedSearch(args,retry>0).then(r=>{if(active){setHits(r.hits);setTotal(r.total_hits)}}).catch(e=>{if(active)setError(errorText(e))}).finally(()=>{if(active)setLoading(false)})},query?180:0);return()=>{active=false;clearTimeout(t)}},[query,kind,compatibleOnly?target:'',offset,retry,compatibleOnly,sort,gameVersion,loaderFilter]);

 const prepare=(h:Hit)=>{if(kind==='modpack'){setPackConfirm(h);return;}if(!target){notify(t('Сначала выберите сборку для установки','Select a target instance first'),true);return;}if(kind==='datapack'){setDatapack(h);return;}setPlanning(h.project_id);void api<{name:string;version:string}[]>('plan_content',{id:target,project:h.project_id,kind}).then(async items=>{if(items.length===1){setBusy(true);try{await api('install_content',{id:target,project:h.project_id,kind});setInstalledIds(v=>[...v,h.project_id]);notify(t('Добавлено в сборку. Откройте её контент, чтобы настроить мод.','Added to instance. Open its Content tab to manage it.'))}finally{setBusy(false)}}else setPlan({hit:h,items})}).catch(e=>notify(errorText(e),true)).finally(()=>setPlanning(''))};
 const format=(n:number)=>Intl.NumberFormat(lang==='en'?'en-US':'ru',{notation:'compact',maximumFractionDigits:1}).format(n);
 return <><div className="provider-tabs"><button className="button" aria-pressed={source==='modrinth'} onClick={()=>setSource('modrinth')}>Modrinth</button><button className="button" aria-pressed={source==='curseforge'} onClick={()=>setSource('curseforge')}>CurseForge</button><button className="button" aria-pressed={source==='link'} onClick={()=>setSource('link')}>{t('По ссылке','By URL')}</button></div>{source==='link'?<LinkInstaller target={target} instances={instances} onTargetChange={setTarget} notify={notify} busy={busy} setBusy={setBusy} onCreated={onCreated}/>:source==='curseforge'?<><label className="field">{t('Сборка для CurseForge','Target instance for CurseForge')}<select value={target} onChange={e=>setTarget(e.target.value)}><option value="">{t('Выберите сборку','Select instance')}</option>{instances.map(i=><option key={i.id} value={i.id}>{i.name} · {i.version}</option>)}</select></label><CurseForgeCatalog target={target} installed={installedIds} busy={busy} onInstall={project=>{setBusy(true);void api('curseforge_install',{id:target,project}).then(()=>notify(t('Мод и обязательные зависимости установлены','Mod and required dependencies installed'))).catch(e=>notify(errorText(e),true)).finally(()=>setBusy(false))}}/></>:<><div className="page-heading"><div><h1>{t('Каталог дополнений','Content Catalog')}</h1><p className="muted">{t('Найдите дополнения для своей версии Minecraft','Browse mods, shaders, packs, and worlds for your Minecraft version')}</p></div><span className="source-badge"><span className="source-mark">m</span>{t('Контент с Modrinth','Powered by Modrinth')}</span></div><div className="catalog-toolbar"><div className="search-field"><Icon name="search" size={18}/><input aria-label={t('Поиск дополнений','Search content')} placeholder={t('Что добавим в Minecraft?','Search mods, shaders, packs…')} value={query} onChange={e=>{setQuery(e.target.value);setOffset(0)}}/>{query&&<button type="button" className="search-clear" aria-label={t('Очистить поиск','Clear search')} onClick={()=>{setQuery('');setOffset(0)}}><Icon name="close" size={14}/></button>}</div><select aria-label={t('Сборка для дополнений','Target instance')} value={target} onChange={e=>{setTarget(e.target.value);setOffset(0)}}><option value="">{t('Выбрать сборку для установки','Select target instance')}</option>{instances.map(i=><option key={i.id} value={i.id}>{i.name} · {i.version}</option>)}</select></div><div className="catalog-options">
 <select aria-label={t('Сортировка каталога','Sort')} value={sort} onChange={e=>{setSort(e.target.value);setOffset(0)}}><option value="downloads">{t('По загрузкам','Most downloaded')}</option><option value="relevance">{t('По соответствию запросу','Relevance')}</option><option value="updated">{t('Недавно обновлённые','Recently updated')}</option><option value="newest">{t('Новые проекты','Newest')}</option></select>
 <select aria-label="Minecraft" disabled={compatibleOnly&&!!target} value={compatibleOnly&&targetInstance?targetInstance.version:gameVersion} onChange={e=>{setGameVersion(e.target.value);setOffset(0)}}><option value="">{t('Все версии Minecraft','All Minecraft versions')}</option>{Array.from(new Set([...instances.map(i=>i.version),...versions.filter(v=>v.type==='release').map(v=>v.id)])).map(version=><option key={version}>{version}</option>)}</select>
 {kind==='mod'&&<select aria-label={t('Загрузчик','Loader')} disabled={compatibleOnly&&!!target} value={compatibleOnly&&targetInstance?targetInstance.loader:loaderFilter} onChange={e=>{setLoaderFilter(e.target.value);setOffset(0)}}><option value="">{t('Все загрузчики','All loaders')}</option>{['fabric','quilt','forge','neoforge',...(compatibleOnly&&targetInstance?.loader==='vanilla'?['vanilla']:[])].map(loader=><option key={loader}>{loader}</option>)}</select>}
 </div><div className="catalog-filterbar"><label className="checkbox-field"><input type="checkbox" checked={compatibleOnly} disabled={!target} onChange={e=>{setCompatibleOnly(e.target.checked);setOffset(0)}}/>{t('Только совместимые','Compatible only')} {targetInstance&&`${t('с','with')} ${targetInstance.version} / ${targetInstance.loader}`}</label><span>{compatibleOnly?t('Фильтр по версии и загрузчику включён','Filtering by version and loader'):t('Показаны все проекты. Совместимость проверяется при установке.','Showing all projects. Compatibility checked on install.')}</span></div>{kind==='mod'&&targetInstance?.loader==='vanilla'&&<div className="catalog-compat-notice"><Icon name="warning" size={17}/><p>{t(`Сборка «${targetInstance.name}» использует Vanilla. Для модов выберите Fabric, Forge, NeoForge или Quilt.`,`"${targetInstance.name}" uses Vanilla. Create a Fabric, Forge, NeoForge, or Quilt instance for mods.`)}</p><Button onClick={onCreate}>{t('Создать сборку с модами','Create modded instance')}</Button></div>}<div className="catalog-tabs">{[['mod',t('Моды','Mods')],['shader',t('Шейдеры','Shaders')],['resourcepack',t('Ресурспаки','Resource Packs')],['modpack',t('Модпаки','Modpacks')],['datapack',t('Датапаки','Datapacks')]].map(([k,label])=><button className={kind===k?'active':''} onClick={()=>{setKind(k);setOffset(0)}} key={k}>{label}</button>)}<span>{!loading&&!error&&`${format(total)} ${t('дополнений','results')}`}</span></div>
 {loading?<div className="catalog-grid">{Array.from({length:6},(_,i)=><div className="catalog-skeleton" key={i}><span/><div/><div/><div/></div>)}</div>:error?<Empty icon="warning" title={t('Каталог недоступен','Catalog unavailable')} text={error}><Button icon="refresh" onClick={()=>setRetry(n=>n+1)}>{t('Повторить загрузку','Retry')}</Button></Empty>:!hits.length?<Empty icon="search" title={t('Ничего не нашлось','Nothing found')} text={compatibleOnly?t('Для выбранной версии или загрузчика нет подходящих результатов.','No matching results for this version/loader.'):t('Попробуйте другое название или категорию.','Try another search query or category.')}>{compatibleOnly&&<Button onClick={()=>setCompatibleOnly(false)}>{t('Показать весь каталог','Show all results')}</Button>}</Empty>:<><div className="catalog-grid catalog-results">{hits.map(h=><article className="mod-card" key={h.project_id}><div className="mod-card-top"><ModIcon url={h.icon_url} title={h.title}/><div><h3><button className="project-title-button" onClick={()=>setOpenProject(h)}>{h.title}</button></h3><small>{t('от','by')} {h.author}</small></div><button className="button project-source" title="Modrinth" aria-label={`${h.title} on Modrinth`} onClick={()=>void api('open_project',{slug:h.slug}).catch(e=>notify(errorText(e),true))}><Icon name="external" size={16}/><span>{t('Открыть страницу','Open page')}</span></button></div><p>{h.description}</p><div className="mod-tags">{h.categories.slice(0,3).map(t=><span key={t}>{t}</span>)}</div><button className="details-link" onClick={()=>setOpenProject(h)}>{t('Описание и галерея','Description & gallery')} <Icon name="arrow" size={13}/></button><div className="mod-card-bottom"><span><Icon name="download" size={14}/>{format(h.downloads)}</span><Button className={installedIds.includes(h.project_id)?'installed-indicator':''} icon={installedIds.includes(h.project_id)?'check':'plus'} disabled={busy||!!planning||installedIds.includes(h.project_id)} onClick={()=>prepare(h)}>{installedIds.includes(h.project_id)?t('Установлено','Installed'):planning===h.project_id?t('Добавляем…','Adding…'):kind==='modpack'?t('Создать сборку','Install Pack'):kind==='datapack'?t('Для мира','Add to world'):t('Добавить','Install')}</Button></div></article>)}</div><div className="pagination"><Button disabled={offset===0} onClick={()=>setOffset(n=>Math.max(0,n-12))}>{t('Назад','Previous')}</Button><span>{offset+1}–{Math.min(offset+12,total)} / {total.toLocaleString(lang==='en'?'en-US':'ru')}</span><Button disabled={offset+12>=total} onClick={()=>setOffset(n=>n+12)}>{t('Далее','Next')}</Button></div></>}
 </>}
 {datapack&&targetInstance&&<DatapackDialog key={target} id={target} hit={datapack} busy={busy} setBusy={setBusy} notify={notify} onClose={()=>setDatapack(null)}/>}
 {packConfirm&&<Modal title={t('Установить модпак?','Install modpack?')} subtitle={packConfirm.title} onClose={()=>setPackConfirm(null)}><p>{t('Будет создана отдельная сборка с версией Minecraft и загрузчиком из манифеста модпака. Существующие сборки не изменятся.','A separate isolated instance will be created using the modpack version and loader.')}</p><div className="modal-footer"><Button onClick={()=>setPackConfirm(null)}>{t('Отмена','Cancel')}</Button><Button primary icon="download" onClick={()=>{const project=packConfirm.project_id;setPackConfirm(null);setBusy(true);void api<Instance>('install_modpack',{project}).then(i=>{notify(t(`Сборка «${i.name}» импортирована.`,`Pack "${i.name}" imported.`));onCreated?onCreated(i):onChanged()}).catch(e=>notify(errorText(e),true)).finally(()=>setBusy(false))}}>{t('Создать сборку','Create Instance')}</Button></div></Modal>}
 {openProject&&<React.Suspense fallback={null}><ProjectDrawer id={openProject.project_id} instanceId={target} onClose={()=>setOpenProject(null)} onInstall={()=>{prepare(openProject);setOpenProject(null)}} canInstall={(!!target||kind==='modpack')&&!busy&&!planning} notify={notify}/></React.Suspense>}
 {plan&&<Modal title={t('Добавить в сборку','Add to Instance')} subtitle={instances.find(i=>i.id===target)?.name} onClose={()=>setPlan(null)}><p>{t('Совместимые версии и обязательные зависимости:','Compatible releases and required dependencies:')}</p><img className="operation-art" src="/art/generated/17.webp" alt=""/><div className="install-plan">{plan.items.map((i,n)=><div key={n}><Icon name="check" size={17}/><span>{i.name}<small>{i.version}</small></span></div>)}</div><p className="form-hint">{t('Существующие версии дополнений будут сохранены в резервной папке. Каждый загруженный файл проверяется по SHA-512.','Existing versions are backed up first. Downloads are SHA-512 verified.')}</p><div className="modal-footer"><Button onClick={()=>setPlan(null)}>{t('Отмена','Cancel')}</Button><Button primary icon="download" disabled={busy} onClick={()=>{const project=plan.hit.project_id;setPlan(null);setBusy(true);void api('install_content',{id:target,project,kind}).then(()=>notify(t('Добавлено в сборку.','Added to instance.'))).catch(e=>notify(errorText(e),true)).finally(()=>setBusy(false))}}>{t('Установить','Install')} {plan.items.length>1?`(${plan.items.length})`:''}</Button></div></Modal>}
 </>
}

function Settings({data,setting,notify,action,wallpaperUrl,ascii,saveAscii,go,initialTab,preloadedUpdate}:{wallpaperUrl:string;data:Snapshot;setting:(k:string,v:string)=>Promise<void>;notify:Notify;action:(fn:()=>Promise<unknown>,success?:string)=>Promise<void>;ascii:AsciiConfigDto|null;saveAscii:(next:AsciiConfigDto)=>Promise<void>;go?:(p:string)=>void;initialTab?:string;preloadedUpdate?:{currentVersion:string;latestVersion:string;hasUpdate:boolean;releaseName:string;notes:string;htmlUrl:string;assetName?:string|null;assetUrl?:string|null;expectedSha256?:string|null}|null}){
 const lang:Lang=resolveLang(data.settings.lang);
 const t=(ru:string,en:string)=>tr(lang,ru,en);
 const [tab,setTab]=useState(initialTab||'appearance'),[javas,setJavas]=useState<{path:string;major:number}[]>([]),[detecting,setDetecting]=useState(false),[system,setSystem]=useState<{memoryMb:number;cpu:string;cores:number;os:string}|null>(null),[javaPath,setJavaPath]=useState(data.settings.javaPath||'');
 const [saving,setSaving]=useState(true),[egg,setEgg]=useState(false);
 const firstSettingsRender=useRef(true);
 const [updateInfo,setUpdateInfo]=useState<{currentVersion:string;latestVersion:string;hasUpdate:boolean;releaseName:string;notes:string;htmlUrl:string;assetName?:string|null;assetUrl?:string|null;expectedSha256?:string|null}|null>(preloadedUpdate||null);
 useEffect(()=>{if(initialTab)setTab(initialTab)},[initialTab]);
 useEffect(()=>{if(preloadedUpdate&&!updateInfo)setUpdateInfo(preloadedUpdate)},[preloadedUpdate,updateInfo]);
 const [updateBusy,setUpdateBusy]=useState<'check'|'install'|''>('');
 const [legalTab,setLegalTab]=useState<'terms'|'privacy'|null>(null);
 useEffect(()=>{void api<typeof system>('system_info').then(setSystem).catch(()=>{})},[]);
 useEffect(()=>{window.scrollTo(0,0);document.querySelector('.main-content')?.scrollTo(0,0)},[tab]);
 // Индикатор автосохранения: при изменении настроек галочка ненадолго превращается в спиннер.
 useEffect(()=>{if(firstSettingsRender.current){firstSettingsRender.current=false;return;}setSaving(false);const timer=setTimeout(()=>setSaving(true),600);return()=>clearTimeout(timer)},[data.settings]);
 useEffect(()=>{if(!egg)return;const timer=setTimeout(()=>setEgg(false),5000);return()=>clearTimeout(timer)},[egg]);
 const toggle=(key:string,on:boolean)=>void setting(key,on?'true':'false');
 return <><div className="page-heading"><div><h1><ScrambleText text={t('Настройки','Settings')} active={data.settings.motion!=='off'}/></h1><p className="settings-lead">{t('Выберите раздел слева. Изменения применяются к лаунчеру сразу.','Pick a section on the left. Changes apply immediately.')}</p></div><span className={`quiet-badge ${saving?'':'is-saving'}`} role="status">{saving?<><Icon name="check" size={15}/>{t('Изменения сохраняются автоматически','Saved automatically')}</>:<><span className="spinner" aria-hidden="true"/><span>{t('Сохраняем…','Saving…')}</span></>}</span></div>{egg&&<div className="ascii-easter" aria-hidden="true"><AsciiScene scene={ascii?.scene||'star-horizon'} cols={72} rows={22} cell={10}/></div>}<div className="settings-layout"><nav className="settings-nav" aria-label={t('Разделы настроек','Settings sections')}>{[['appearance','image',t('Внешний вид','Appearance')],['effects','spark',t('Эффекты и движение','Effects & Motion')],['fonts','edit',t('Шрифты и панель','Fonts & Layout')],['behavior','clock',t('Окно и запуск','Window & Launch')],['game','instances',t('Java и память','Java & Memory')],['storage','folder',t('Хранение данных','Storage & Cache')],['account','user',t('Аккаунт Lumos','Lumos Account')],['about','spark',t('О приложении','About & Specs')]].map(([id,icon,title])=><button className={tab===id?'active':''} key={id} aria-pressed={tab===id} onClick={()=>setTab(id)}><Icon name={icon} size={18}/>{title}</button>)}</nav><section className="settings-body" key={tab}>
 {tab==='appearance'&&<><h2>{t('Внешний вид','Appearance')}</h2><div className="appearance-ascii-showcase" aria-hidden="true"><AsciiScene scene={ascii?.scene||'northern-lights'} cols={56} rows={4} cell={6}/></div><Customization wallpaperUrl={wallpaperUrl} settings={data.settings} save={setting} notify={notify} ascii={ascii} saveAscii={saveAscii}/><div className="setting-row"><div><h3>{t('Акцентный цвет','Accent Color')}</h3><p>{t('Кнопки и активные элементы','Buttons and active highlights')}</p></div><div className="color-options">{['#ffffff','#d4d4d8','#a1a1aa','#c1ccd8','#d8bdc8'].map(c=><button key={c} title={c} aria-label={`Color ${c}`} className={(data.settings.accent||'#C5D8BC')===c?'selected':''} style={{background:c}} onClick={()=>void setting('accent',c).then(()=>setting('buttonColor',c))}>{(data.settings.accent||'#C5D8BC')===c&&<Icon name="check" size={17}/>}</button>)}<input aria-label="Custom accent color" type="color" value={data.settings.accent||'#C5D8BC'} onChange={e=>{const color=e.target.value;void setting('accent',color).then(()=>setting('buttonColor',color))}}/></div></div><button type="button" className="button appearance-effects-link" onClick={()=>setTab('effects')}><Icon name="spark" size={17}/>{t('Стекло, прозрачность и анимации','Glass, transparency & animations')}</button><div className="setting-row"><div><h3>{t('Компактные сборки','Compact instance list')}</h3><p>{t('Показывать сборки плотным списком вместо карточек.','Display instances as a dense list instead of cards.')}</p></div><button role="switch" aria-checked={data.settings.compact==='true'} aria-label={t('Компактные сборки','Compact instances')} className={`switch ${data.settings.compact==='true'?'on':''}`} onClick={()=>toggle('compact',data.settings.compact!=='true')}/></div><p className="form-hint">{t('Системная настройка уменьшения движения учитывается автоматически.','System reduced motion preference is respected automatically.')}</p><div className="magic-hint"><Icon name="spark" size={16}/>{t('Вдали от текстовых полей попробуйте набрать','Outside inputs try typing')} <kbd>lumos</kbd> / <kbd>nox</kbd>.</div></>}
 {tab==='effects'&&<AppearanceEffects settings={data.settings} save={setting} notify={notify} ascii={ascii} saveAscii={saveAscii}/>}
 {tab==='fonts'&&<Customization section="fonts" wallpaperUrl={wallpaperUrl} settings={data.settings} save={setting} notify={notify}/>}
 {tab==='behavior'&&<><div className="behavior-intro"><StateArt name="tray"/><div><h2>{t('Окно и запуск','Window & Launch')}</h2><p className="muted">{t('Lumos остаётся рядом, пока вы играете.','Lumos stays nearby while you play.')}</p></div></div><div className="setting-row"><div><h3>{t('Язык интерфейса / Language','Interface Language')}</h3><p>{t('Автоматически по системе или выбранный вручную.','Follow OS locale or switch between Russian and English.')}</p></div><select aria-label="Language" value={data.settings.lang||'auto'} onChange={e=>void setting('lang',e.target.value)}><option value="auto">{t('Авто (по системе)','Auto (OS)')}</option><option value="ru">Русский</option><option value="en">English</option></select></div><div className="setting-row"><div><h3>{t('Офлайн-режим','Offline mode')}</h3><p>{t('Отключает фоновые сетевые проверки обновлений и ускоряет старт кэшированных сборок без интернета.','Skips background update checks so cached instances launch fast without internet.')}</p></div><button className={`switch ${data.settings.offlineMode==='on'?'on':''}`} role="switch" aria-label={t('Офлайн-режим','Offline mode')} aria-checked={data.settings.offlineMode==='on'} onClick={()=>void setting('offlineMode',data.settings.offlineMode==='on'?'off':'on')}/></div><div className="setting-row"><div><h3>{t('Компактный режим запуска','Compact launch mode')}</h3><p>{t('Узкое окно с выбором сборки, кнопкой «Играть» и прогрессом запуска.','Narrow window with instance picker, Play button & progress bar.')}</p></div><button className={`switch ${data.settings.compactLaunch==='on'?'on':''}`} role="switch" aria-label={t('Компактный режим запуска','Compact launch mode')} aria-checked={data.settings.compactLaunch==='on'} onClick={()=>void setting('compactLaunch',data.settings.compactLaunch==='on'?'off':'on')}/></div><div className="setting-row"><div><h3>{t('Закрывать в трей','Close to tray')}</h3><p>{t('Крестик скрывает окно. Щёлкните по значку Lumos рядом с часами, чтобы вернуться.','Closing minimizes to the system tray. Use tray menu to quit.')}</p></div><button className={`switch ${data.settings.closeToTray==='on'?'on':''}`} role="switch" aria-label={t('Закрывать в трей','Close to tray')} aria-checked={data.settings.closeToTray==='on'} onClick={()=>void setting('closeToTray',data.settings.closeToTray==='on'?'off':'on')}/></div>
<div className="setting-row"><div><h3>{t('Автообновление лаунчера','Auto-update launcher')}</h3><p>{t('При выходе новой версии на GitHub автоматически скачивать установщик (с проверкой SHA-256) и запускать обновление.','Automatically downloads verified SHA-256 installers when a new GitHub release is available.')}</p></div><button className={`switch ${data.settings.autoUpdate!=='off'?'on':''}`} role="switch" aria-label={t('Автообновление лаунчера','Auto-update launcher')} aria-checked={data.settings.autoUpdate!=='off'} onClick={()=>void setting('autoUpdate',data.settings.autoUpdate==='off'?'on':'off')}/></div><div className="setting-row"><div><h3>{t('Спящий режим при запуске (Zero-RAM)','Sleep mode on launch (Zero-RAM)')}</h3><p>{t('Автоматически сворачивает окно в трей при старте Minecraft и возвращает обратно после выхода из игры.','Automatically hides window to tray while Minecraft runs and restores it on exit.')}</p></div><button className={`switch ${data.settings.sleepOnLaunch==='on'?'on':''}`} role="switch" aria-label={t('Спящий режим при запуске','Sleep mode on launch')} aria-checked={data.settings.sleepOnLaunch==='on'} onClick={()=>void setting('sleepOnLaunch',data.settings.sleepOnLaunch==='on'?'off':'on')}/></div><div className="setting-row"><div><h3>{t('Загрузочный экран','Startup screen')}</h3><p>{t('Свет звезды и статус подготовки при открытии Lumos.','Intro glow while Lumos initializes.')}</p></div><button className={`switch ${data.settings.startupAnimation!=='off'?'on':''}`} role="switch" aria-label={t('Загрузочный экран','Startup screen')} aria-checked={data.settings.startupAnimation!=='off'} onClick={()=>void setting('startupAnimation',data.settings.startupAnimation==='off'?'on':'off')}/></div><div className="health-actions"><Button icon="collapse" onClick={()=>void action(()=>api('hide_launcher'))}>{t('Свернуть в трей','Minimize to tray')}</Button><Button icon="close" onClick={()=>void action(()=>api('exit_launcher'))}>{t('Выйти из Lumos','Quit Lumos')}</Button></div><p className="form-hint">{t('Во время игры и установки крестик сохраняет Lumos в трее, чтобы не прервать операцию.','During active installs or gameplay, closing hides Lumos to tray cleanly.')}</p></>}
 {tab==='account'&&<><div className="settings-section-intro"><StateArt name="share"/><h2>{t('Аккаунт и скины','Account & Skins')}</h2></div><CloudAccount settings={data.settings} onSignedIn={()=>{}}/><details className="appearance-extra"><summary>{t('Свой сервер (для разработчиков)','Custom server (for developers)')}</summary><ServerSetup settings={data.settings} save={setting}/></details><div className="detail-section"><h3>{t('Свой скин','Your Skin')}</h3><p className="muted">{t('Локальный скин хранится в гардеробе и применяется к сборке. Общий скин друзьям публикует аккаунт Lumos.','Local skins live in your Wardrobe. Publish skins via Lumos Account to show friends.')}</p><Button icon="skins" onClick={()=>go?.('skins')}>{t('Открыть гардероб','Open Wardrobe')}</Button></div></>}{tab==='game'&&<><div className="settings-section-intro"><StateArt name="java"/><h2>{t('Игра и Java','Game & Java')}</h2></div><p className="muted">{t('Java подбирается под версию Minecraft. Память из настроек сборки имеет приоритет над глобальной.','Java is matched to the Minecraft version. Per-instance memory overrides global settings.')}</p><div className="memory-setting"><div><h3>{t('Оперативная память для игры','Default Game Memory')}</h3><strong>{data.settings.memory?`${Number(data.settings.memory)/1024} ${t('ГБ','GB')}`:t('Автоподбор','Automatic')}</strong></div><input aria-label={t('Память для игры','Game Memory')} type="range" min="1024" max={Math.min(32768,Math.max(2048,Math.floor((system?.memoryMb||8192)*0.8/512)*512))} step="512" value={data.settings.memory||4096} onChange={e=>void setting('memory',e.target.value)}/><p className="form-hint">{data.settings.memory?t('Глобальное значение применяется только к сборкам без собственной настройки памяти.','Applied to instances without custom memory settings.'):t('Автоподбор рассчитывает оптимальную память автоматически.','Automatic sizing is currently active.')}</p>{data.settings.memory&&<Button onClick={()=>void setting('memory','')}>{t('Вернуть автоподбор','Reset to auto')}</Button>}<div className="range-labels"><span>1 {t('ГБ','GB')}</span><span>{system?`${t('В системе','System RAM:')} ${(system.memoryMb/1024).toFixed(1)} ${t('ГБ','GB')}`:t('Определение оборудования…','Detecting hardware…')}</span></div></div><div className="detail-section"><h3>{t('Установленные Java Runtime','Installed Java Runtimes')}</h3><p className="muted">{t('Lumos использует совместимую Java или загружает Eclipse Temurin с SHA-256 проверкой.','Lumos picks a compatible JDK or fetches Eclipse Temurin with SHA-256 verification.')}</p><Button icon="refresh" disabled={detecting} onClick={()=>{setDetecting(true);void api<typeof javas>('detect_java').then(setJavas).catch(e=>notify(errorText(e),true)).finally(()=>setDetecting(false))}}>{detecting?t('Поиск…','Scanning…'):t('Найти установленную Java','Scan installed JDKs')}</Button>{javas.map((j,n)=><div className="java-result" key={n}><span>Java {j.major}</span><code>{j.path}</code></div>)}</div><label className="field">{t('Собственный путь к java.exe','Custom java.exe path')}<input value={javaPath} placeholder={t('Автоматический выбор','Auto-detect')} onChange={e=>setJavaPath(e.target.value)} onBlur={()=>void setting('javaPath',javaPath)}/></label><div className="detail-section"><h3>{t('Окно Minecraft при запуске','Game Window Size')}</h3><div className="form-row"><label className="field">{t('Ширина (px)','Width (px)')}<input type="number" min={320} max={7680} placeholder="1280" value={data.settings.gameWidth||''} onChange={e=>void setting('gameWidth',e.target.value)}/></label><label className="field">{t('Высота (px)','Height (px)')}<input type="number" min={240} max={4320} placeholder="720" value={data.settings.gameHeight||''} onChange={e=>void setting('gameHeight',e.target.value)}/></label></div><label className="checkbox-field"><input type="checkbox" checked={data.settings.gameFullscreen==='on'} onChange={e=>void setting('gameFullscreen',e.target.checked?'on':'off')}/>{t('Запускать в полноэкранном режиме','Launch in fullscreen mode')}</label></div></>}
 {tab==='storage'&&<><div className="settings-section-intro"><StateArt name="storage"/><h2>{t('Хранение данных','Storage & Data')}</h2></div><pre className="ascii-strip small" aria-hidden="true">✦ ─────────── ✦ ─────────── ✦</pre><p className="muted">{t('Сборки изолированы. Одинаковые .jar модов переиспользуются через общий пул.','Instances are isolated. Identical mod .jar files share disk space via hardlinks.')}</p><div className="storage-path"><Icon name="folder"/><code>{data.dataPath||t('Доступно в настольном приложении','Available in desktop app')}</code></div><Button icon="folder" onClick={()=>void action(()=>api('open_folder',{id:null}))}>{t('Открыть папку Lumos','Open Lumos folder')}</Button><StorageCleanupPanel notify={notify}/><div className="detail-section"><h3>{t('Безопасность миров','World Safety')}</h3><p className="muted">{t('Удалённые сборки сохраняются в папке backups. Замена дополнений также создаёт резервную копию.','Deleted packs and mod updates are backed up before replacement.')}</p></div><div className="detail-section"><h3>{t('Локальная база данных','Local Database')}</h3><p className="muted">{t('SQLite · транзакции · режим WAL · схема v4 · резервная копия перед обновлением','SQLite · WAL transactions · Schema v4 · Auto-backup before migrations')}</p></div></>}
 {tab==='about'&&<><div className="about-brand"><img src="/brand/logo.png" alt="Lumos"/><div><h2>Lumos Launcher</h2><p>{t('Версия','Version')} <button type="button" className="text-button" title="…" onClick={()=>setEgg(true)}>{__APP_VERSION__}</button></p></div><span className="about-scene-badge" aria-hidden="true"><AsciiScene scene="constellation" cols={14} rows={5} cell={6}/></span></div><p className="muted">{t('Лаунчер Minecraft: Java Edition для Windows. Создавайте отдельные сборки, устанавливайте игру и находите дополнения.','Fast, isolated Minecraft: Java Edition launcher for Windows.')}</p><pre className="ascii-strip small ascii-strip-slow" aria-hidden="true">˖ · ✦ · ˖ · ✦ · ˖</pre><div className="detail-section"><h3>{t('Обновления лаунчера','Launcher Updates')}</h3><p className="muted">{t('Проверка новых релизов на GitHub и загрузка установщика с проверкой SHA-256.','Check GitHub Releases and verify installer SHA-256.')}</p><label className="checkbox-field"><input type="checkbox" checked={data.settings.autoUpdate!=='off'} onChange={e=>void setting('autoUpdate',e.target.checked?'on':'off')}/>{t('Автоматически скачивать и устанавливать обновления при запуске','Automatically download and install updates on startup')}</label><div className="health-actions"><Button icon="refresh" disabled={!!updateBusy} onClick={()=>{setUpdateBusy('check');void api<NonNullable<typeof updateInfo>>('check_for_updates').then(info=>{setUpdateInfo(info);notify(info.hasUpdate?t(`Доступна версия ${info.latestVersion}`,`Update available: ${info.latestVersion}`):t('У вас установлена актуальная версия','You are on the latest version'))}).catch(e=>notify(errorText(e),true)).finally(()=>setUpdateBusy(''))}}>{updateBusy==='check'?t('Проверяем…','Checking…'):t('Проверить обновления','Check for updates')}</Button>{updateInfo?.hasUpdate&&updateInfo.assetUrl&&updateInfo.assetName&&<Button primary icon="download" disabled={!!updateBusy} onClick={()=>{setUpdateBusy('install');void api<string>('install_update',{url:updateInfo.assetUrl,assetName:updateInfo.assetName,expectedSha256:updateInfo.expectedSha256||null}).catch(e=>notify(errorText(e),true)).finally(()=>setUpdateBusy(''))}}>{updateBusy==='install'?t('Скачиваем…','Downloading…'):`${t('Установить','Install')} ${updateInfo.latestVersion}`}</Button>}</div>{updateInfo&&<div className="update-check-box"><strong>{updateInfo.hasUpdate?`${t('Вышла версия','Available')}: ${updateInfo.latestVersion}`:`${t('Версия актуальна','Up to date')}: ${updateInfo.currentVersion}`}</strong>{updateInfo.notes&&<p className="muted">{updateInfo.notes.slice(0,280)}</p>}</div>}</div><div className="system-card"><h3>{t('О сборке лаунчера','Build Info')}</h3><p>Lumos Launcher {__APP_VERSION__} · Windows (Tauri 2 + Rust + React)</p><p>{t('Профили: локальные ники, аккаунт Lumos и опциональный Microsoft OAuth','Profiles: Offline nicknames, Lumos Account & optional Microsoft OAuth')}</p><p>{t('Движок скинов: локальный Lumos Yggdrasil (работает и на Vanilla), Lumos Skins и CustomSkinLoader','Skin engine: local Lumos Yggdrasil (Vanilla + modded), Lumos Skins & CustomSkinLoader')}</p>{system&&<p>{t('Ваш ПК','Your PC')}: {(system.memoryMb/1024).toFixed(1)} {t('ГБ ОЗУ','GB RAM')} · {system.cpu} ({system.cores} {t('ядер','cores')})</p>}<div className="health-actions" style={{marginTop:10}}><Button icon="check" onClick={()=>{const info=`Lumos Launcher ${__APP_VERSION__}${system?` · ${(system.memoryMb/1024).toFixed(1)} GB RAM · ${system.cpu} (${system.cores} cores)`:''}`;void navigator.clipboard?.writeText(info).catch(()=>{});notify(t('Сводка о системе скопирована','System summary copied'))}}>{t('Скопировать сводку','Copy system info')}</Button></div></div><div className="detail-section"><h3>{t('Системные требования','System Requirements')}</h3><div className="sysreq-grid"><article className="sysreq-card"><strong>{t('Минимальные','Minimum')}</strong><p>Windows 10 / 11 (x64) · WebView2</p><p>{t('ОЗУ: 4 ГБ · CPU: 2 ядра (x86_64)','RAM: 4 GB · CPU: 2 cores (x86_64)')}</p><p>{t('Диск: от 2 ГБ для сборок и Java','Storage: 2+ GB free')}</p></article><article className="sysreq-card"><strong>{t('Рекомендуемые','Recommended')}</strong><p>Windows 10 / 11 (x64) · NTFS ({t('для hardlinks','for hardlinks')})</p><p>{t('ОЗУ: 8+ ГБ · CPU: 4+ ядра · OpenGL 3.3+','RAM: 8+ GB · CPU: 4+ cores · OpenGL 3.3+')}</p><p>{t('SSD: 10+ ГБ для сборок с модами и шейдерами','SSD: 10+ GB for modpacks & shaders')}</p></article></div></div><div className="detail-section"><h3>{t('Ссылки Lumos','Lumos Share Links')}</h3><p className="muted">{t('Открывать lumos://pack/… в этом приложении для текущего пользователя Windows.','Register lumos://pack/… links for this Windows user.')}</p><Button icon="external" onClick={()=>void action(()=>api('register_share_protocol'),t('Обработчик ссылок Lumos зарегистрирован','Share link handler registered'))}>{t('Включить открытие ссылок','Register protocol handler')}</Button></div><div className="detail-section"><h3>{t('Источники и лицензия (GPL-3.0 §5d)','Sources & License (GPL-3.0 §5d)')}</h3><p className="muted">{t('Copyright (C) 2026 roverWayDev · Лицензия GNU GPL-3.0-only. Программа поставляется «КАК ЕСТЬ» без каких-либо гарантий (WITHOUT ANY WARRANTY). Используются официальные API Mojang, Fabric/Quilt, Modrinth, CurseForge и Eclipse Adoptium. Не связано с Mojang или Microsoft.','Copyright (C) 2026 roverWayDev · GNU GPL-3.0-only License. Provided AS IS WITHOUT ANY WARRANTY. Uses official Mojang, Fabric/Quilt, Modrinth, CurseForge & Eclipse Adoptium APIs. Not affiliated with Mojang or Microsoft.')}</p><div className="health-actions"><Button icon="doc" onClick={()=>setLegalTab('terms')}>{t('Пользовательское соглашение','Terms of Use')}</Button><Button icon="shield" onClick={()=>setLegalTab('privacy')}>{t('Политика конфиденциальности','Privacy Policy')}</Button><Button icon="external" onClick={()=>void api('open_external',{url:'https://www.gnu.org/licenses/gpl-3.0.html'}).catch(()=>window.open('https://www.gnu.org/licenses/gpl-3.0.html','_blank'))}>{t('Текст лицензии GPL-3.0','GPL-3.0 License Text')}</Button><Button icon="external" onClick={()=>void api('open_external',{url:'https://boosty.to/lumos.launcher/donate'}).catch(()=>window.open('https://boosty.to/lumos.launcher/donate','_blank'))}>{t('Поддержать на Boosty','Support on Boosty')}</Button></div></div>{legalTab&&<React.Suspense fallback={null}><LegalModal initialTab={legalTab} onClose={()=>setLegalTab(null)}/></React.Suspense>}<div className="info-note"><Icon name="check"/><p>{t('Зимний финальный релиз 0.2.14: в ближайшее время новых обновлений не планируется — лаунчер полностью готов и работает автономно.','Winter stable release 0.2.14: no new updates are planned in the near future — the launcher is complete and works offline.')}</p></div></>}
 </section></div></>
}
function FeedbackModal({settings,onClose,notify}:{settings:Record<string,string>;onClose:()=>void;notify:(m:string,e?:boolean)=>void}){
 const {t}=useI18n();
 const [kind,setKind]=useState<'bug'|'idea'>('bug');
 const [title,setTitle]=useState('');
 const [message,setMessage]=useState('');
 const [attach,setAttach]=useState(true);
 const [sending,setSending]=useState(false);
 const [bundle,setBundle]=useState<{version:string;os:string;cpu:string;cores:number;memoryMb:number;redactedLogs:string}|null>(null);
 useEffect(()=>{if(!desktop)return;void api<NonNullable<typeof bundle>>('collect_feedback_bundle').then(setBundle).catch(()=>{})},[]);
 const summary=bundle?`Lumos ${bundle.version} · ${bundle.os} · ${(bundle.memoryMb/1024).toFixed(1)} GB RAM · ${bundle.cpu} (${bundle.cores} cores)`:`Lumos ${__APP_VERSION__} · Windows`;
 const submit=async(e:React.FormEvent)=>{
  e.preventDefault();
  if(!title.trim()||!message.trim())return;
  setSending(true);
  try{
   const client=await getCloud(settings).catch(()=>null);
   if(client){
    const {error}=await client.from('lumos_feedback').insert({
     kind,
     title:title.trim().slice(0,120),
     message:message.trim().slice(0,2000),
     app_version:bundle?.version||__APP_VERSION__,
     system_summary:attach?summary:'',
     redacted_logs:attach?(bundle?.redactedLogs||''):'',
    });
    if(!error){
     notify(t('Спасибо! Отчёт отправлен разработчику.','Thank you! Feedback sent to developer.'));
     onClose();
     return;
    }
   }
   const body=[message.trim(),'',attach?`System: ${summary}`:'',attach&&bundle?.redactedLogs?`\`\`\`\n${bundle.redactedLogs.slice(0,1200)}\n\`\`\``:''].filter(Boolean).join('\n');
   void navigator.clipboard.writeText(`${title.trim()}\n\n${body}`).catch(()=>{});
   const url=`https://github.com/roverWayDev/lumos-launcher/issues/new?title=${encodeURIComponent(`[${kind==='bug'?'Bug':'Idea'}] ${title.trim()}`)}&body=${encodeURIComponent(body)}`;
   void api('open_external',{url}).catch(()=>window.open(url,'_blank'));
   notify(t('Отчёт скопирован в буфер и открыт на GitHub Issues','Report copied to clipboard & opened on GitHub Issues'));
   onClose();
  }catch(err){notify(errorText(err),true)}
  finally{setSending(false)}
 };
 return <Modal title={t('Сообщить об ошибке или идее','Report a Bug or Idea')} subtitle={t('Без личных данных: пути, токены и ники автоматически очищаются','Privacy-safe: paths, tokens & usernames are automatically redacted')} onClose={onClose}>
  <form onSubmit={submit}>
   <div className="account-mode compact-tabs" role="group" aria-label={t('Тип обращения','Feedback type')}>
    <button type="button" aria-pressed={kind==='bug'} onClick={()=>setKind('bug')}>{t('Ошибка / Баг','Bug Report')}</button>
    <button type="button" aria-pressed={kind==='idea'} onClick={()=>setKind('idea')}>{t('Идея / Предложение','Feature Idea')}</button>
   </div>
   <label className="field">{t('Краткий заголовок','Short title')}<input required minLength={2} maxLength={120} placeholder={kind==='bug'?t('Например, вылетает сборка при запуске','e.g., crash on launch'):t('Например, добавить экспорт темы','e.g., add theme export')} value={title} onChange={e=>setTitle(e.target.value)}/></label>
   <label className="field">{t('Подробности','Details')}<textarea required minLength={5} maxLength={2000} rows={4} placeholder={t('Опишите, что произошло или что стоит добавить…','Describe what happened or what to add…')} value={message} onChange={e=>setMessage(e.target.value)}/></label>
   <label className="checkbox-field"><input type="checkbox" checked={attach} onChange={e=>setAttach(e.target.checked)}/>{t('Прикрепить характеристики ПК, версию Lumos и очищенный лог','Attach PC specs, Lumos version & redacted log')}</label>
   {attach&&<p className="form-hint">{summary}</p>}
   <div className="modal-footer">
    <Button onClick={onClose}>{t('Отмена','Cancel')}</Button>
    <Button primary type="submit" disabled={sending||!title.trim()||!message.trim()}>{sending?t('Отправка…','Sending…'):t('Отправить','Send')}</Button>
   </div>
  </form>
 </Modal>;
}
createRoot(document.getElementById('root')!).render(<App/>);













