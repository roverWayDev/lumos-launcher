import {CommandPalette,type QuickAction} from './command-palette';
import {RuntimeControls} from './runtime-controls';
import {CurseForgeCatalog} from './curseforge';
import {LinkInstaller} from './link-installer';
import {LauncherImport} from './launcher-import';
import {cachedSearch,peekSearch} from './catalog-cache';
import {useOriginalTheme} from './original-theme';
import {visualThemes} from './visual-themes';
import React,{useState,useEffect,useRef,useCallback,useMemo} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {listen} from '@tauri-apps/api/event';
import {getCurrentWindow,LogicalSize} from '@tauri-apps/api/window';
import {api,desktop,type Instance,type Snapshot,type Version,type Task,type AsciiConfigDto} from './api';
import {Icon} from './icons';
const SkinStudio=React.lazy(()=>import('./skins').then(m=>({default:m.SkinStudio})));
import {ScenePicker,Atmosphere,scenes} from './themes';
import {Emblem,InstanceIconPicker,coverForIcon,emblemForLoader,instanceEmblems} from './instance-icons';
const ProjectDrawer=React.lazy(()=>import('./project').then(m=>({default:m.ProjectDrawer}))); 
import {InstanceWorkspace} from './instance-workspace';
import {Welcome} from './welcome';
import {CloudAccount,CloudPresence,ServerSetup} from './cloud-account';
import {MicrosoftAuthPanel} from './microsoft-auth';
import {LogMonitor} from './log-monitor';
import {StorageCleanupPanel} from './storage-panel';
import {ServerStatusPanel} from './server-status';
import {InstanceBannerEditor} from './instance-banner-editor';
import {resolveLang,tr,type Lang} from './i18n';
const FriendsPage=React.lazy(()=>import('./friends').then(m=>({default:m.FriendsPage})));
import {StartupScreen} from './startup';
import {AppearanceEffects} from './appearance-effects';
import {Customization,wallpapers} from './customization';
import {SharePanel,ImportLink} from './share';
import {AsciiScene} from './ui/ascii/AsciiScene';
import {applyAsciiSettings} from './ui/ascii/engine';
import {loaderScene} from './ui/ascii/registry';
import {InstallProgress} from './ui/install/InstallProgress';
import {useInstall,stageText} from './ui/install/useInstall';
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
type Hit={project_id:string;slug:string;title:string;author:string;description:string;icon_url:string;downloads:number;follows:number;versions:string[];categories:string[];date_modified:string};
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
 return <div className="modal-shade" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><div role="dialog" aria-modal="true" aria-label={title} className={`modal ${wide?'wide':''}`} ref={ref}><button className="icon-button modal-close" aria-label="Закрыть" onClick={onClose}><Icon name="close"/></button><h2>{title}</h2>{subtitle&&<p className="muted">{subtitle}</p>}{children}</div></div>
}
function Empty({icon,title,text,children}:{icon:string;title:string;text:string;children?:React.ReactNode}){const art=({search:'owl-inspect',instances:'pack-empty',download:'download-ready',warning:'conflict'} as Record<string,string>)[icon];return <div className="empty"><div className="empty-icon">{art?<img className="empty-illustration" src={`/art/states/${art}.webp`} alt="" decoding="async"/>:<Icon name={icon} size={28}/>}</div><h3>{title}</h3><p>{text}</p>{children}</div>}

function InstanceMenu({name,onSettings,onDelete}:{name:string;onSettings:()=>void;onDelete:()=>void}){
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
  <button ref={trigger} type="button" className="icon-button" aria-label={`Действия со сборкой ${name}`} aria-expanded={open} onClick={()=>setOpen(v=>!v)}><Icon name="more"/></button>
  {open&&<div className="instance-menu-popup" role="group" aria-label={`Действия со сборкой ${name}`}>
   <button type="button" onClick={()=>{setOpen(false);onSettings()}}><Icon name="settings" size={17}/>Настройки</button>
   <button type="button" onClick={()=>{setOpen(false);onDelete()}}><Icon name="trash" size={17}/>Удалить сборку</button>
  </div>}
 </div>;
}

function buildArtwork(variant:string){const art:Record<string,string>={forest:'08',leaf:'15',magic:'09',portal:'16',winter:'10',starfall:'17',classic:'11',crystal:'18',ocean:'12',moon:'19',copper:'13',lantern:'20',comet:'14',beacon:'21'};return `/art/generated/${art[variant]||'08'}.webp`}
// Декоративная сова в шапке: точная из заготовки, моргает '-' каждые 3.2с, на hover глаза '◉'.
// Поиск сборок: пока поле пусто и не в фокусе, плейсхолдер «печатается» по кругу.
// «Вернуться в игру»: человекочитаемое время последнего запуска (SQLite хранит UTC).
function humanizeLastPlayed(value:string|null){
 if(!value)return'';
 const ts=Date.parse(value.includes('T')?value:value.replace(' ','T')+'Z');
 if(Number.isNaN(ts))return'';
 const diff=Math.max(0,Date.now()-ts),min=Math.floor(diff/60000);
 if(min<1)return'только что';if(min<60)return`${min} мин назад`;
 const h=Math.floor(min/60);if(h<24)return`${h} ч назад`;
 const d=Math.floor(h/24);if(d===1)return'вчера';if(d<7)return`${d} дн назад`;
 return new Date(ts).toLocaleDateString('ru-RU',{day:'numeric',month:'long'});
}
// Часы на панели запуска: реальное время из play_sessions (Millïda-style).
function PlaytimeChip({id,refreshKey=0}:{id:string;refreshKey?:number}){
 const [text,setText]=useState('');
 useEffect(()=>{let alive=true;void api<{totalSeconds:number;sessions:number}>('playtime_stats',{id}).then(s=>{if(!alive)return;
  const h=Math.floor(s.totalSeconds/3600),m=Math.floor(s.totalSeconds/60)%60;
  setText(s.sessions?(h?`${h} ч `:'')+(m||!h?`${m} мин`:'').trim()+` в игре · сессий ${s.sessions}`:'Время игры появится после первого запуска')}).catch(()=>{});
 return()=>{alive=false}},[id,refreshKey]);
 return text?<small className="playtime-note">{text}</small>:null;
}
function SearchBox({query,onQuery}:{query:string;onQuery:(value:string)=>void}){
 const [focused,setFocused]=useState(false);
 const placeholder=useTypingPlaceholder(['Найти сборку…','Найти версию…','Найти загрузчик…'],!query&&!focused);
 return <input value={query} onChange={e=>onQuery(e.target.value)} placeholder={focused||query?'Найти сборку, версию или загрузчик':placeholder} aria-label="Поиск сборок" onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}/>;
}
// Пунктирная карточка «Создать сборку» с мерцающей ASCII-рябью.
function CreateCard({onCreate}:{onCreate:()=>void}){
 return <article className="instance-card create-card"><AsciiScene scene="create-ripple" cols={14} rows={7} cell={7}/><button type="button" className="create-card-inner" onClick={onCreate} aria-label="Создать сборку"><span className="create-card-label"><Icon name="plus" size={16}/>Создать сборку</span><span className="create-card-hint">Minecraft и загрузчик — в два шага</span></button></article>;
}
// Мета и действия карточки: прогресс читает события Rust, остальная карточка не перерисовывается.
function CardMeta({i}:{i:Instance}){
 const state=useInstall(i.id);
 const running=state.status==='running',done=state.status==='done',error=state.status==='error';
 return <span className={`status-pill ${i.installed||done?'ready':''} ${error?'pill-error':''}`}>{running?stageText[state.stage]:error?'Ошибка установки':i.installed?'Установлена':'Не установлена'}</span>;
}
function CardActions({i,disabled,onPlay,onInstall,onFolder,onSettings,onDelete,onCancel,onRetry}:{i:Instance;disabled:boolean;onPlay:()=>void;onInstall:()=>void;onFolder:()=>void;onSettings:()=>void;onDelete:()=>void;onCancel:(id:string)=>void;onRetry:()=>void}){
 const state=useInstall(i.id);
 const folder=<button className="icon-button" title="Открыть папку" aria-label={`Папка ${i.name}`} onClick={onFolder}><Icon name="folder"/></button>;
 const menu=<InstanceMenu name={i.name} onSettings={onSettings} onDelete={onDelete}/>;
 if(state.status!=='idle')return <div className="card-actions"><InstallProgress id={i.id} onCancel={state.status==='running'?()=>onCancel(i.id):undefined} onRetry={state.status==='error'?onRetry:undefined}/>{folder}{menu}</div>;
 return <div className="card-actions"><Button primary icon={i.installed?'play':'download'} disabled={disabled} onClick={i.installed?onPlay:onInstall}>{i.installed?'Играть':'Установить'}</Button>{folder}{menu}</div>;
}
function InstanceSymbol({loader,large=false,variant}:{loader:string;large?:boolean;variant?:string}){return <div className={`instance-symbol ${loader} ${large?'large':''}`}><Emblem variant={variant||emblemForLoader(loader)}/></div>}

const buildPresets=[
 {name:'Первое выживание',loader:'vanilla',icon:'forest',detail:'Чистый Minecraft для нового мира.'},
 {name:'Лёгкая сборка',loader:'fabric',icon:'ocean',detail:'Основа под Sodium и другие моды Fabric. Моды можно подобрать после создания.'},
 {name:'Мир с модами',loader:'neoforge',icon:'winter',detail:'Основа для модов NeoForge. Выберите версию игры, которую поддерживают нужные моды.'},
] as const;
type BuildPreset=(typeof buildPresets)[number];

function WindowBar({notify,closeToTray,active}:{notify:Notify;closeToTray:boolean;active:boolean}){
 const [maximized,setMaximized]=useState(false);
 const run=(action:()=>Promise<void>)=>{if(desktop)void action().catch(e=>notify(errorText(e),true))};
 useEffect(()=>{if(!desktop)return;const window=getCurrentWindow();let alive=true;let unsubscribe:(()=>void)|undefined;const sync=()=>void window.isMaximized().then(value=>{if(alive)setMaximized(value)}).catch(()=>{});sync();void window.onResized(sync).then(unlisten=>{if(alive)unsubscribe=unlisten;else unlisten()}).catch(()=>{});return()=>{alive=false;unsubscribe?.()}},[]);
 return <header className="window-bar">
  <div className="window-drag" onMouseDown={e=>{if(e.button===0&&e.detail===1)run(()=>getCurrentWindow().startDragging())}} onDoubleClick={()=>run(()=>getCurrentWindow().toggleMaximize())}>
   <img src="/brand/logo.png" alt=""/><span>Lumos</span>
  </div>
  <div className="window-actions">
   <button type="button" title="Свернуть окно" aria-label="Свернуть окно" onClick={()=>run(()=>getCurrentWindow().minimize())}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 9h8"/></svg></button>
   <button type="button" title={maximized?'Восстановить окно':'Развернуть окно'} aria-label={maximized?'Восстановить окно':'Развернуть окно'} onClick={()=>run(()=>getCurrentWindow().toggleMaximize())}><svg viewBox="0 0 16 16" aria-hidden="true">{maximized?<path d="M5 6V3h8v8h-3M3 6h7v7H3z"/>:<rect x="4" y="4" width="8" height="8" rx="1"/>}</svg></button>
   <button type="button" className="window-close" title={closeToTray||active?'Скрыть в трей':'Закрыть Lumos'} aria-label={closeToTray||active?'Скрыть в трей':'Закрыть Lumos'} onClick={()=>run(()=>getCurrentWindow().close())}><Icon name="close" size={15}/></button>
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
 const [importOpen,setImportOpen]=useState(false);
 const [instanceOrder,setInstanceOrder]=useState('recent'),[instanceLoader,setInstanceLoader]=useState('all');
 useEffect(()=>{if(!desktop)setBoot(false)},[]);
 const [confirmDelete,setConfirmDelete]=useState<Instance|null>(null),[running,setRunning]=useState(false);
 const [launchWarn,setLaunchWarn]=useState<{instance:Instance;warnings:{modName:string;reason:string;severity:string}[]}|null>(null);
 const [asciiPulse,setAsciiPulse]=useState<''|'success'|'error'>('');
 const lang:Lang=resolveLang(data.settings.lang);
 const t=(ru:string,en:string)=>tr(lang,ru,en);
 useEffect(()=>{if(task?.status!=='complete')return;const tm=setTimeout(()=>setTask(cur=>cur?.status==='complete'?null:cur),4000);return()=>clearTimeout(tm)},[task?.status]);
 const [searchItems,setSearchItems]=useState<{mods:{name:string;instanceId:string;instanceName:string}[];worlds:{name:string;instanceId:string;instanceName:string}[];screenshots:{name:string;instanceId:string;instanceName:string}[]}>({mods:[],worlds:[],screenshots:[]});
 const triggerAsciiPulse=useCallback((kind:'success'|'error')=>{setAsciiPulse(kind);setTimeout(()=>setAsciiPulse(v=>v===kind?'':v),900)},[]);
 const notify:Notify=useCallback((message,error=false)=>{setToast({message,error});if(error)triggerAsciiPulse('error')},[triggerAsciiPulse]);
 const refresh=useCallback(async()=>{try{const next=await api<Snapshot>('snapshot');setData(next);setBusy(Boolean(next.busy));setRunning(Boolean(next.runningIds?.length));if(next.task)setTask(next.task);setLoaded(true)}catch(e){notify(errorText(e),true)}finally{setBoot(false)}},[notify]);
 useEffect(()=>{if(loaded&&!welcomeChecked.current){welcomeChecked.current=true;if(!data.profiles.length)setWelcome(true)}},[loaded,data.profiles.length]);
 useEffect(()=>{if(desktop)void cachedSearch({query:'',kind:'mod',instanceId:null,offset:0}).catch(()=>{})},[]);
 useEffect(()=>{if(commands&&desktop)void api<typeof searchItems>('global_search_items').then(setSearchItems).catch(()=>{})},[commands]);
 const loadVersions=useCallback(async()=>{if(versionsBusy.current||!desktop)return;versionsBusy.current=true;setVersionsLoading(true);setVersionError('');try{const v=await api<{versions:Version[];cached:boolean}>('fetch_versions');setVersions(v.versions);setVersionCached(v.cached)}catch(e){setVersionError(errorText(e))}finally{versionsBusy.current=false;setVersionsLoading(false)}},[]);
 useEffect(()=>{if(desktop){void refresh();void loadVersions();void api<string[]>('get_logs').then(setLogs)}},[refresh,loadVersions]);
 useEffect(()=>{if(modal==='create')void loadVersions()},[modal,loadVersions]);
 useEffect(()=>{if(!desktop)return;const timer=setInterval(()=>{if(document.visibilityState==='visible')void loadVersions()},30*60*1000);const onVisible=()=>{if(document.visibilityState==='visible')void loadVersions()};document.addEventListener('visibilitychange',onVisible);return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',onVisible)}},[loadVersions]);
 useEffect(()=>{if(!desktop)return;let disposed=false;const unsubs:Array<()=>void>=[];void listen<Task>('task-progress',e=>{setTask(e.payload);if(e.payload?.status==='complete')triggerAsciiPulse('success');else if(e.payload?.status==='error')triggerAsciiPulse('error')}).then(u=>disposed?u():unsubs.push(u));void listen<string>('log-line',e=>setLogs(l=>[...l.slice(-999),e.payload])).then(u=>disposed?u():unsubs.push(u));void listen<string>('game-log-line',e=>setGameLogs(l=>[...l.slice(-999),e.payload])).then(u=>disposed?u():unsubs.push(u));void listen<boolean>('lumos-window-visible',e=>setWindowVisible(e.payload)).then(u=>disposed?u():unsubs.push(u));void listen<string>('lumos-exit-blocked',e=>notify(e.payload,true)).then(u=>disposed?u():unsubs.push(u));void listen('game-exit',()=>{setRunning(false);void refresh()}).then(u=>disposed?u():unsubs.push(u));return()=>{disposed=true;unsubs.forEach(u=>u())}},[triggerAsciiPulse]);
 useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(null),6500);return()=>clearTimeout(t)},[toast]);
 const setting=async(key:string,value:string)=>{try{if(key==='memory'&&!value)await api('clear_memory_override',{id:null});else await api('save_setting',{key,value});setData(d=>({...d,settings:{...d.settings,[key]:value}}))}catch(e){notify(errorText(e),true)}};
 const selected=data.instances.find(i=>i.id===data.settings.selectedInstance)||data.instances[0];
 const instanceIcons=useMemo(()=>instanceEmblems(data.instances.map(i=>i.id),data.settings),[data.instances,data.settings]);
 const displayIcon=(i:Instance)=>instanceIcons.get(i.id)||emblemForLoader(i.loader);
 const recent=[...data.instances].sort((a,b)=>(b.lastPlayed??'').localeCompare(a.lastPlayed??''));
 const profile=data.profiles.find(p=>p.id===data.settings.selectedProfile)||data.profiles[0];
 const transitionRef=useRef<{skipTransition:()=>void;finished:Promise<void>}|null>(null);
 const changePage=(p:string,workspace='')=>{transitionRef.current?.skipTransition();const update=()=>{setPage(p);setWorkspaceId(workspace);setQuery('');window.scrollTo(0,0);document.querySelector('.main-content')?.scrollTo(0,0)};if(document.startViewTransition&&data.settings.motion!=='off'&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){const transition=document.startViewTransition(()=>flushSync(update));transitionRef.current=transition;void transition.finished.catch(()=>{}).finally(()=>{if(transitionRef.current===transition)transitionRef.current=null})}else update()};
 useEffect(()=>{const shortcut=(e:KeyboardEvent)=>{if(e.key==='Enter'&&!e.ctrlKey&&!e.altKey&&!e.shiftKey){const el=e.target as HTMLElement|null;if(!modal&&!commands&&!details&&!launchWarn&&!confirmDelete&&!importOpen&&!workspaceId&&(page==='home'||page==='instances')&&selected&&!busy&&!running&&(!el||!el.closest('input,textarea,select,button,a,[role="dialog"],summary'))){e.preventDefault();void primaryAction(selected)}return;}if(!e.ctrlKey||e.altKey)return;const key=e.key.toLowerCase();if(key==='k'){e.preventDefault();setCommands(v=>!v)}else if(key==='n'){e.preventDefault();setModal('create')}else if(key===','){e.preventDefault();changePage('settings')}else if(key==='f'){e.preventDefault();if(page!=='instances'&&page!=='catalog')changePage('instances');setTimeout(()=>document.querySelector<HTMLInputElement>('.main-content .search-field input')?.focus(),60)}};window.addEventListener('keydown',shortcut);return()=>window.removeEventListener('keydown',shortcut)},[page,data.settings.motion,modal,commands,details,launchWarn,confirmDelete,importOpen,workspaceId,selected,busy,running]);
 const action=async(fn:()=>Promise<unknown>,success?:string)=>{try{await fn();if(success)notify(success);await refresh()}catch(e){notify(errorText(e),true)}};
 const install=async(i:Instance)=>{setBusy(true);setTask({label:'Подготовка установки',done:0,total:1,status:'running'});try{await api('install_instance',{id:i.id});notify('Файлы сборки установлены и проверены');await refresh()}catch(e){notify(errorText(e),true)}finally{setBusy(false)}};
 const doLaunch=async(i:Instance)=>{if(!profile){setModal('profile');return;}setBusy(true);try{await api('launch_instance',{id:i.id,profileId:profile.id});setRunning(true);notify('Minecraft запущен. Логи доступны в журнале.');await refresh()}catch(e){notify(errorText(e),true)}finally{setBusy(false)}};
 const launch=async(i:Instance)=>{
  if(!profile){setModal('profile');return;}
  if(desktop){
   try{
    const [conf,jchk]=await Promise.all([
     api<{warnings:{modName:string;reason:string;severity:string}[]}>('mod_conflicts',{id:i.id}).catch(()=>({warnings:[]})),
     api<{ok:boolean;warning:string|null}>('check_instance_java',{id:i.id}).catch(()=>({ok:true,warning:null})),
    ]);
    const list=[...conf.warnings];
    if(jchk.warning)list.unshift({modName:'Профиль Java',reason:jchk.warning,severity:'error'});
    if(list.length){setLaunchWarn({instance:i,warnings:list});return;}
   }catch{}
  }
  await doLaunch(i);
 };
 const primaryAction=(i:Instance)=>i.installed?void launch(i):void install(i);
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
 const filtered=data.instances.filter(i=>`${i.name} ${i.version} ${i.loader}`.toLowerCase().includes(query.toLowerCase())&&(instanceLoader==='all'||i.loader===instanceLoader)).sort((a,b)=>instanceOrder==='name'?a.name.localeCompare(b.name,'ru',{numeric:true}):instanceOrder==='version'?b.version.localeCompare(a.version,'ru',{numeric:true}):instanceOrder==='loader'?a.loader.localeCompare(b.loader)||a.name.localeCompare(b.name,'ru',{numeric:true}):(b.lastPlayed??b.created??'').localeCompare(a.lastPlayed??a.created??''));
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
 return <div className={`app monochrome ${!windowVisible?'window-hidden':''} material-${data.settings.surfaceStyle||'matte'} motion-${data.settings.motionLevel||'expressive'} ${wallpaperUrl?'custom-wallpaper':''} ${data.settings.buttonColor?'custom-buttons':''} min-h-screen visual-${activeVisual.id} theme-${data.settings.themeMode||'dark'} shape-${data.settings.buttonShape||'stepped'} density-${data.settings.density||'comfortable'} nav-${data.settings.navPosition||'left'} ${data.settings.navLabels!=='on'?'icon-navigation':''} scene-${scene} ${data.settings.lumosMode==='on'?'lumos-lit':''} ${collapsed?'collapsed':''} ${data.settings.motion==='off'?'no-motion':''} ${data.settings.compact==='true'?'compact':''}`} style={{'--overlay-blur':`${data.settings.overlayBlur??6}px`,'--wallpaper-opacity':Number(data.settings.backgroundOpacity??15)/100,'--wallpaper-blur':(data.settings.backgroundBlur||'0')+'px','--canvas':activeVisual.bg,'--panel':activeVisual.panel,'--custom-canvas':data.settings.canvasColor||undefined,'--panel-opacity':Number(data.settings.panelOpacity??100)+'%','--glass-blur':(data.settings.panelBlur??0)+'px','--accent':themeColor(accent),'--button-color':themeColor(data.settings.buttonColor||accent),'--button-ink':(()=>{const h=(data.settings.buttonColor||accent).replace('#','');const n=parseInt(h,16);return (((n>>16)&255)*.299+((n>>8)&255)*.587+(n&255)*.114)<135?'#F3F4EE':'#20261D'})(),'--ui-scale':Number(data.settings.scale||'100')/100,'--font-family':data.settings.font||'Segoe UI','--panel-radius':`${data.settings.radius||10}px`,'--sidebar-width':`${data.settings.navWidth||222}px`} as React.CSSProperties}>
  <CloudPresence settings={data.settings} activity={running?'В Minecraft':'В лаунчере'}/><WindowBar notify={notify} closeToTray={data.settings.closeToTray==='on'} active={busy||running}/>
  {wallpaperUrl&&<div className="ambient-wallpaper" style={{backgroundImage:`url(${wallpaperUrl})`,opacity:Number(data.settings.backgroundOpacity??15)/100,filter:`blur(${data.settings.backgroundBlur||0}px)`,backgroundSize:data.settings.backgroundFit||'cover'}}/>}
  {commands&&<CommandPalette onClose={()=>setCommands(false)} actions={[...nav.map(([id,label])=>({id,label,detail:'Открыть раздел',icon:id==='home'?'play':id==='skins'?'skins':id==='catalog'?'catalog':'instances',run:()=>changePage(id)})),{id:'settings',label:'Настройки',detail:'Оформление, Java и данные',icon:'settings',run:()=>changePage('settings')},{id:'new',label:'Создать сборку',detail:'Minecraft и загрузчик',icon:'plus',run:()=>setModal('create')},...data.instances.map(i=>({id:i.id,label:i.name,detail:i.loader+' · Minecraft '+i.version,icon:'instances',run:()=>{changePage('instances',i.id);void setting('selectedInstance',i.id)}})),...searchItems.mods.map((m,n)=>({id:`mod-${n}-${m.instanceId}`,label:m.name.replace(/\.jar(\.disabled)?$/,''),detail:`Мод · ${m.instanceName}`,icon:'spark',run:()=>{changePage('instances',m.instanceId);void setting('selectedInstance',m.instanceId)}})),...searchItems.worlds.map((w,n)=>({id:`world-${n}-${w.instanceId}`,label:w.name,detail:`Мир · ${w.instanceName}`,icon:'folder',run:()=>{changePage('instances',w.instanceId);void setting('selectedInstance',w.instanceId)}})),...searchItems.screenshots.map((s,n)=>({id:`shot-${n}-${s.instanceId}`,label:s.name,detail:`Скриншот · ${s.instanceName}`,icon:'image',run:()=>{void api('open_folder',{id:s.instanceId})}}))] as QuickAction[]}/>}
  {shareId&&<SharePanel id={shareId} onClose={()=>setShareId('')} notify={notify}/>}
  {linkImport!==null&&<ImportLink initial={linkImport} onClose={()=>setLinkImport(null)} notify={notify} onImported={i=>{setLinkImport(null);void refresh();setPage('instances');setWorkspaceId(i.id)}}/>}
  {importOpen&&<Modal title="Перенос сборок из других лаунчеров" subtitle="Prism, MultiMC, CurseForge, GDLauncher, Modrinth, TLauncher" onClose={()=>setImportOpen(false)}>
   <LauncherImport notify={notify} onImported={async i=>{setImportOpen(false);await refresh();setPage('instances');setWorkspaceId(i.id)}}/>
  </Modal>}
  {welcome&&<Welcome lang={lang} onToggleLang={()=>void setting('lang',lang==='en'?'ru':'en')} onClose={()=>setWelcome(false)} onReady={refresh} hasProfile={data.profiles.length>0} settings={data.settings} scene={ascii?.scene||'star-horizon'}/>}
  {spell&&<div className="spell-reveal" aria-live="polite">{spell}</div>}
  {startupVisible&&<StartupScreen theme={data.settings.themeMode} ready={!boot} enabled={data.settings.startupAnimation!=='off'} motion={data.settings.motion!=='off'} onFinished={()=>setStartupVisible(false)}/>}
  {compactLaunch?<section className="compact-launcher" aria-label="Компактный режим запуска">
   <div className="compact-launcher-top">
    <img src="/brand/logo.png" alt="Lumos"/>
    <div><strong>Lumos Launcher</strong><small>{profile?.nickname||'Профиль не выбран'}</small></div>
    <button type="button" className="icon-button" title="Развернуть полный интерфейс" aria-label="Полный режим" onClick={()=>void setting('compactLaunch','off')}><Icon name="collapse" size={16}/></button>
   </div>
   <div className={`compact-launcher-sky ${running?'is-playing':''}`} aria-hidden="true">
    <AsciiScene scene={running?'home-playing':'home-sky'} cols={38} rows={6} cell={7}/>
   </div>
   <label className="field">Сборка
    <select value={selected?.id||''} onChange={e=>void setting('selectedInstance',e.target.value)}>
     {data.instances.length?data.instances.map(i=><option key={i.id} value={i.id}>{i.name} · {i.version} ({i.loader})</option>):<option value="">Нет сборок</option>}
    </select>
   </label>
   {selected?<div className="compact-launcher-actions">
    <Button primary icon={selected.installed?'play':'download'} disabled={busy||running} onClick={()=>primaryAction(selected)}>{data.runningIds?.includes(selected.id)?'Запущена':selected.installed?'Играть':'Установить'}</Button>
    <Button icon="terminal" onClick={()=>setModal('logs')}>Логи</Button>
   </div>:<Button primary icon="plus" onClick={()=>{void setting('compactLaunch','off');setModal('create')}}>Создать сборку</Button>}
   {task&&<div className="compact-launcher-progress"><small>{task.label}</small><progress max={task.total||1} value={task.total?task.done:undefined}/></div>}
  </section>:<>
  <div className="app-wordmark"><img src="/brand/logo.png" alt=""/><span>Lumos</span><small>0.2</small></div><aside className="sidebar"><button className="brand" onClick={()=>changePage('home')} aria-label={t('Lumos — главная','Lumos — Home')}><img src="/brand/logo.png" alt=""/><span>Lumos<span className="brand-small">Launcher</span></span></button><nav aria-label={t('Основная навигация','Main navigation')}>{([['home',t('Главная','Home')],['instances',t('Сборки','Instances')],['catalog',t('Каталог','Catalog')],['skins',t('Скины','Skins')],['friends',t('Друзья','Friends')]] as const).map(([id,title])=><button key={id} className={`nav-item ${page===id?'active':''}`} data-tooltip={title} aria-label={title} aria-current={page===id?'page':undefined} onClick={()=>changePage(id)}><Icon name={id==='home'?'navPlay':id==='instances'?'navLibrary':id==='catalog'?'navCatalog':id==='friends'?'navFriends':'navWardrobe'} size={21}/><span>{title}</span>{id==='instances'&&data.instances.length>0&&<small>{data.instances.length}</small>}</button>)}</nav>
   <div className="sidebar-bottom"><div className="local-note"><span className="status-dot"/>{t('Локальное пространство','Local space')}</div><button className={`nav-item ${page==='settings'?'active':''}`} onClick={()=>changePage('settings')} data-tooltip={t('Настройки','Settings')} aria-label={t('Настройки','Settings')} aria-current={page==='settings'?'page':undefined}><Icon name="navSettings" size={21}/><span>{t('Настройки','Settings')}</span></button><button className="nav-item collapse-control" onClick={()=>setCollapsed(v=>!v)} title={collapsed?t('Развернуть меню','Expand sidebar'):t('Свернуть меню','Collapse sidebar')}><Icon name="collapse"/><span>{t('Свернуть меню','Collapse')}</span></button><div className="sidebar-version"><span>Lumos 0.2.0</span><span>Windows</span></div></div>
  </aside>
  <div className="workspace"><header className="topbar">
  <div className="breadcrumb"><button onClick={()=>changePage('home')}>{t('Главная','Home')}</button>{page!=='home'&&<><Icon name="arrow" size={13}/><strong>{page==='settings'?t('Настройки','Settings'):page==='instances'?t('Сборки','Instances'):page==='catalog'?t('Каталог','Catalog'):page==='skins'?t('Скины','Skins'):page==='friends'?t('Друзья','Friends'):currentTitle}</strong></>}</div>
  <span className="topbar-owl" aria-hidden="true"><AsciiScene scene="owl" cols={9} rows={4} cell={5}/></span>
  <div className="header-actions"><button type="button" className="lang-pill" title={t('Switch language to English','Переключить язык на русский')} onClick={()=>void setting('lang',lang==='en'?'ru':'en')}>{lang.toUpperCase()}</button><button className="icon-button" title={t('Компактный режим запуска','Compact launch mode')} aria-label={t('Компактный режим запуска','Compact launch mode')} onClick={()=>void setting('compactLaunch','on')}><Icon name="play" size={16}/></button><button className="icon-button command-shortcut" title={t('Быстрые действия · Ctrl+K','Quick search · Ctrl+K')} aria-label={t('Быстрые действия','Quick search')} onClick={()=>setCommands(true)}><Icon name="search" size={17}/><kbd aria-hidden="true">Ctrl K</kbd></button><button className={`icon-button ${task?.status==='running'?'has-dot':''}`} title={t('Загрузки','Downloads')} aria-label={t('Загрузки','Downloads')} onClick={()=>setModal('downloads')}><Icon name="download"/></button><button className="icon-button" title={t('Журнал','Logs')} aria-label={t('Журнал','Logs')} onClick={()=>setModal('logs')}><Icon name="terminal"/></button><span className="header-divider"/><button className="profile-button" onClick={()=>setModal('profile')}><span className="avatar">{profile?.nickname.slice(0,1).toUpperCase()||<Icon name="user" size={17}/>}</span><span>{profile?.nickname||t('Добавить профиль','Add profile')}<small>{profile?(profile.kind==='microsoft'?t('Лицензия Microsoft','Microsoft Account'):t('Локальный профиль','Local profile')):t('Начать знакомство','Get started')}</small></span><Icon name="chevron" size={15}/></button></div></header>
  <main className={`main-content ${page==='home'?'play-screen':''}`} key={page}>
  {!desktop&&<div className="notice"><Icon name="warning"/>{t('Открыт браузерный просмотр. Для сохранения данных и запуска игры откройте приложение Lumos.','Browser preview mode. Open the desktop Lumos app to save data and launch Minecraft.')}</div>}
{page==='home'&&<div className="launch-dashboard">
  <section className={`home-sky-banner ${running?'is-playing':''} ${asciiPulse?`ascii-flash-${asciiPulse}`:''}`} aria-label={t('Атмосфера дня','Atmosphere')}>
   <AsciiScene scene={running?'home-playing':'home-sky'} cols={108} rows={7} cell={7}/>
   <div className="home-sky-caption"><span>{running?t('✦ Игровой сеанс активен','✦ Game session active'):new Date().getHours()<10&&new Date().getHours()>=5?t('☀ Утро в Lumos','☀ Morning in Lumos'):new Date().getHours()<18&&new Date().getHours()>=10?t('◈ День в Lumos','◈ Day in Lumos'):t('☾ Ночное небо Lumos','☾ Night sky in Lumos')}</span></div>
  </section>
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
      <div className="recent-grid">{recent.slice(0,6).map(i=><button key={i.id} className={`recent-card hero-${data.settings['instanceCover:'+i.id]||coverForIcon(data.settings['instanceIcon:'+i.id]||'forest')} ${selected?.id===i.id?'selected':''}`} aria-pressed={selected?.id===i.id} onClick={()=>void setting('selectedInstance',i.id)}>
        <InstanceSymbol loader={i.loader} variant={displayIcon(i)}/>
        <div className="recent-info"><strong>{i.name}</strong><small>Minecraft {i.version} · {i.loader}</small><span className="recent-status" data-ready={i.installed}><i aria-hidden="true"/>{data.runningIds?.includes(i.id)?t('Запущена','Running'):i.installed?t('Готова к запуску','Ready to play'):t('Требуется установка','Install required')}</span></div>
        {selected?.id===i.id&&<span className="recent-active-mark" aria-hidden="true"><Icon name="check" size={14}/></span>}
      </button>)}</div>
    </>}
  </div>}
  {page==='instances'&&workspaceId&&data.instances.find(i=>i.id===workspaceId)&&<InstanceWorkspace instance={data.instances.find(i=>i.id===workspaceId)!} icon={displayIcon(data.instances.find(i=>i.id===workspaceId)!)} bannerAscii={data.settings[`instanceBannerAscii:${workspaceId}`]} bannerColor={data.settings[`instanceBannerColor:${workspaceId}`]} onBack={()=>setWorkspaceId('')} onCatalog={()=>{void setting('selectedInstance',workspaceId).then(()=>setPage('catalog'))}} onPlay={()=>primaryAction(data.instances.find(i=>i.id===workspaceId)!)} onShare={()=>setShareId(workspaceId)} onSettings={()=>setDetails(data.instances.find(i=>i.id===workspaceId)!)} onRepair={()=>void install(data.instances.find(i=>i.id===workspaceId)!)} notify={notify}/>}
  {page==='instances'&&!workspaceId&&<><div className="page-heading"><div><h1><ScrambleText text={t('Мои сборки','My Instances')} active={data.settings.motion!=='off'}/><span className="count">{data.instances.length}</span></h1><p className="muted">{t('Управляйте версиями игры, модами и мирами','Manage game versions, mods, and worlds')}</p></div><div className="heading-actions"><Button icon="external" disabled={busy} onClick={()=>setLinkImport('')}>{t('По ссылке','From link')}</Button><Button icon="download" disabled={busy} onClick={()=>setImportOpen(true)}>{t('Перенос из лаунчеров','Import launcher')}</Button><Button icon="download" disabled={busy} onClick={()=>void action(()=>api('import_instance'),t('Импорт завершён','Import complete'))}>{t('Импорт архива','Import archive')}</Button><Button primary icon="plus" onClick={()=>setModal('create')}>{t('Создать сборку','Create Instance')}</Button></div></div><div className="toolbar"><button className="button auto-icons-toggle" type="button" aria-pressed={data.settings.autoInstanceIcons!=='off'} onClick={e=>{void setting('autoInstanceIcons',data.settings.autoInstanceIcons==='off'?'on':'off');const grid=document.querySelector('.instances-grid');if(grid){grid.classList.add('icons-wave');setTimeout(()=>grid.classList.remove('icons-wave'),950)}}} title={t('Автоматические значки можно выключить; сохранённые значки останутся прежними','Automatic icons can be toggled off; manual icons remain kept')}><Icon name="spark" size={16}/>{t('Автозначки','Auto icons')}</button><div className="search-field"><Icon name="search" size={18}/><SearchBox query={query} onQuery={setQuery}/></div><select aria-label={t('Загрузчик сборки','Loader')} value={instanceLoader} onChange={e=>setInstanceLoader(e.target.value)}><option value="all">{t('Все загрузчики','All loaders')}</option><option value="vanilla">Vanilla</option><option value="fabric">Fabric</option><option value="forge">Forge</option><option value="neoforge">NeoForge</option><option value="quilt">Quilt</option></select><select aria-label={t('Сортировка сборок','Sort instances')} value={instanceOrder} onChange={e=>setInstanceOrder(e.target.value)}><option value="recent">{t('По последнему запуску','Recently played')}</option><option value="name">{t('По названию','Name')}</option><option value="version">{t('По версии','Version')}</option><option value="loader">{t('По загрузчику','Loader')}</option></select><div className="segmented"><button className={data.settings.compact!=='true'?'active':''} aria-label="Grid" aria-pressed={data.settings.compact!=='true'} onClick={()=>void setting('compact','false')}><Icon name="grid" size={18}/></button><button className={data.settings.compact==='true'?'active':''} aria-label="List" aria-pressed={data.settings.compact==='true'} onClick={()=>void setting('compact','true')}><Icon name="list" size={18}/></button></div></div>{filtered.length?<div className="instances-grid">{filtered.map(i=><article key={i.id} data-instance-id={i.id} className="instance-card"><div data-emblem={displayIcon(i)} className={`card-cover ${i.loader} cover-${data.settings[`instanceCover:${i.id}`]||coverForIcon(data.settings[`instanceIcon:${i.id}`]||'forest')}`}><img className="build-illustration" src={buildArtwork(displayIcon(i))} alt="" loading="lazy"/><InstanceSymbol loader={i.loader} large variant={displayIcon(i)}/><span className="loader-label">{i.loader}</span></div><div className="card-body"><h3><button className="instance-open" onClick={()=>{setWorkspaceId(i.id);void setting('selectedInstance',i.id)}}>{i.name}</button></h3><div className="card-meta"><span className="card-version" title={`Minecraft ${i.version}`}>Minecraft {i.version}</span><CardMeta i={i}/></div><CardActions i={i} disabled={busy||running} onPlay={()=>primaryAction(i)} onInstall={()=>primaryAction(i)} onFolder={()=>void action(()=>api('open_folder',{id:i.id}))} onSettings={()=>setDetails(i)} onDelete={()=>setConfirmDelete(i)} onCancel={id=>{void api('cancel_install',{id}).catch(e=>notify(errorText(e),true))}} onRetry={()=>primaryAction(i)}/></div></article>)}{data.settings.compact!=='true'&&<CreateCard onCreate={()=>setModal('create')}/>}</div>:!query&&instanceLoader==='all'&&!data.instances.length?<section className="empty ascii-empty portal-empty"><AsciiScene scene="portal" cols={12} rows={14} cell={6}/><div className="portal-copy"><h3>{t('Создайте первую сборку','Create your first instance')}</h3><p>{t('Выберите версию Minecraft и загрузчик — остальное Lumos соберёт сам.','Choose a Minecraft version and mod loader — Lumos handles the rest.')}</p><Button primary icon="plus" onClick={()=>setModal('create')}>{t('Создать сборку','Create Instance')}</Button></div></section>:<Empty icon="instances" title={query||instanceLoader!=='all'?t('Сборки не найдены','No instances found'):t('Место для ваших миров','Space for your worlds')} text={query||instanceLoader!=='all'?t('Измените поиск или выберите другой загрузчик.','Adjust your search or loader filter.'):t('Каждая сборка хранит свои моды, настройки и миры отдельно.','Each instance keeps its own mods, settings, and worlds.')}>{query||instanceLoader!=='all'?<Button onClick={()=>{setQuery('');setInstanceLoader('all')}}>{t('Сбросить фильтры','Reset filters')}</Button>:<Button primary icon="plus" onClick={()=>setModal('create')}>{t('Создать сборку','Create Instance')}</Button>}</Empty>}</>}
  {page==='catalog'&&<Catalog versions={versions} instances={data.instances} selected={selected} notify={notify} busy={busy} setBusy={setBusy} onCreate={()=>setModal('create')} onChanged={()=>void refresh()} onCreated={i=>{void refresh();changePage('instances',i.id)}}/>}
  {page==='skins'&&<React.Suspense fallback={<Empty icon="skins" title={t('Открываем гардероб','Opening wardrobe')} text={t('Загрузка 3D-просмотра…','Loading 3D viewer…')}/>}><SkinStudio notify={notify}/></React.Suspense>}
  {page==='friends'&&<React.Suspense fallback={<Empty icon="friends" title={t('Открываем друзей','Opening friends')} text={t('Подготавливаем переписку…','Preparing chat…')}/>}><FriendsPage settings={data.settings} save={setting} instances={data.instances} selectedInstance={selected} onImportShareLink={link=>setLinkImport(link)} notify={notify}/></React.Suspense>}
  {page==='settings'&&<Settings wallpaperUrl={wallpaperUrl} data={data} setting={setting} notify={notify} action={action} ascii={ascii} saveAscii={saveAscii} go={(p:string)=>changePage(p)}/>}
  {page==='home'&&selected&&<section className={`home-playbar hero-${data.settings['instanceCover:'+selected.id]||coverForIcon(data.settings['instanceIcon:'+selected.id]||'forest')}`} aria-label={t('Выбранная сборка','Selected instance')}>
    <span className="home-playbar-ascii" aria-hidden="true">{data.settings[`instanceBannerAscii:${selected.id}`]?.trim()?<pre className="instance-ascii-banner" style={data.settings[`instanceBannerColor:${selected.id}`]?{color:data.settings[`instanceBannerColor:${selected.id}`]}:undefined}>{data.settings[`instanceBannerAscii:${selected.id}`]}</pre>:<AsciiScene scene={loaderScene(selected.loader)} cols={22} rows={7} cell={7}/>}</span>
    <InstanceSymbol large loader={selected.loader} variant={displayIcon(selected)}/><div className="home-play-info"><h1>{selected.name}</h1><div><span>{selected.loader}</span><span>Minecraft {selected.version}</span>{humanizeLastPlayed(selected.lastPlayed)&&<span>{t('Был в игре','Last played')} {humanizeLastPlayed(selected.lastPlayed)}</span>}</div><PlaytimeChip id={selected.id}/></div>
    <div className="home-play-actions">
      <Button icon="instances" onClick={()=>changePage('instances',selected.id)}>{t('Контент','Content')}</Button>
      <Button icon="folder" onClick={()=>void action(()=>api('open_folder',{id:selected.id}))}>{t('Папка','Folder')}</Button>
      <Button icon="settings" onClick={()=>setDetails(selected)}>{t('Настроить','Settings')}</Button>
      <Button primary icon={selected.installed?'play':'download'} disabled={busy||running} onClick={()=>primaryAction(selected)}>{data.runningIds?.includes(selected.id)?t('Запущена','Running'):selected.installed?t('Играть','Play'):t('Установить','Install')}</Button>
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
  {page==='home'&&<ServerStatusPanel lang={lang} savedServers={data.settings.savedServers||''} onSaveServers={v=>setting('savedServers',v)} notify={notify}/>}
  </main>{selected&&page==='instances'&&!workspaceId&&<section className="launch-dock" aria-label={t('Выбранная сборка','Selected instance')}><InstanceSymbol loader={selected.loader} variant={displayIcon(selected)}/><div className="dock-name"><strong>{selected.name}</strong><small>{selected.loader} · Minecraft {selected.version}</small></div><div className="dock-tools"><Button icon="catalog" onClick={()=>{setWorkspaceId(selected.id);setPage('instances')}}>{t('Контент','Content')}</Button><Button icon="terminal" onClick={()=>setModal('logs')}>{t('Логи','Logs')}</Button><Button icon="folder" onClick={()=>void action(()=>api('open_folder',{id:selected.id}))}>{t('Папка','Folder')}</Button><Button icon="settings" onClick={()=>setDetails(selected)}>{t('Настройки','Settings')}</Button></div><Button primary icon={selected.installed?'play':'download'} disabled={busy||running} onClick={()=>primaryAction(selected)}>{running?t('Запущена','Running'):selected.installed?t('Играть','Play'):t('Установить','Install')}</Button></section>}
</div></>}
  {task&&<div className={`task-tray ${task.status}`} role="status"><button className="task-summary" onClick={()=>setModal('downloads')}><span className={task.status==='running'?'spinner':'task-symbol'}>{task.status!=='running'&&<Icon name={task.status==='error'?'warning':'check'} size={18}/>}</span><span><strong>{task.status==='error'?'Не удалось завершить операцию':task.label}</strong><small>{task.status==='running'?task.total?`${task.done.toLocaleString('ru')} / ${task.total.toLocaleString('ru')}`:`${task.done.toLocaleString('ru')} обработано`:task.status==='error'?'Открыть подробности':'Готово'}</small></span></button>{task.status==='running'?<button className="icon-button" aria-label="Отменить" onClick={()=>void api('cancel_task')}><Icon name="close" size={16}/></button>:<button className="icon-button" aria-label="Скрыть" onClick={()=>setTask(null)}><Icon name="close" size={16}/></button>}<div className="task-bar" style={{width:`${task.total?Math.round(task.done/task.total*100):0}%`}}/></div>}
  {toast&&<div className={`toast ${toast.error?'error':''}`} role={toast.error?'alert':'status'}><code className="toast-tag" aria-hidden="true">{toast.error?'[ !! ]':'[ OK ]'}</code><span>{toast.message}</span><button className="icon-button" aria-label="Скрыть сообщение" onClick={()=>setToast(null)}><Icon name="close" size={16}/></button></div>}
  {modal==='create'&&<CreateModal lang={lang} preset={buildPreset} versions={versions} loading={versionsLoading} cached={versionCached} error={versionError} reload={loadVersions} onClose={()=>setModal(null)} onCreate={async(name,version,loader,icon,loaderVersion,modPreset)=>{const i=await api<Instance>('create_instance',{name,version,loader,loaderVersion:loaderVersion||null});if(icon!=='auto'){await api('save_setting',{key:`instanceIcon:${i.id}`,value:icon});await api('save_setting',{key:`instanceIconManual:${i.id}`,value:'on'})}let presetMsg=t('Сборка создана. Теперь можно установить игровые файлы.','Instance created. You can now install game files.');if(modPreset&&modPreset!=='none'&&loader!=='vanilla'){try{const res=await api<{installed:string[];failed:{project:string;reason:string}[]}>('apply_instance_preset',{id:i.id,preset:modPreset});if(res.failed.length){const skipped=res.failed.map(f=>`${f.project} (${f.reason})`).join(', ');presetMsg=t(`Сборка создана. Установлено: ${res.installed.join(', ')||'0'}. Пропущено: ${skipped}`,`Created. Installed: ${res.installed.join(', ')||'0'}. Skipped: ${skipped}`)}else if(res.installed.length){presetMsg=t(`Сборка создана с набором модов: ${res.installed.join(', ')}`,`Instance created with mods: ${res.installed.join(', ')}`)}}catch(e){presetMsg=t(`Сборка создана, но пресет не установился: ${errorText(e)}`,`Instance created, preset failed: ${errorText(e)}`)}}await refresh();void setting('selectedInstance',i.id);setModal(null);changePage('instances');notify(presetMsg)}}/>}
  {modal==='profile'&&<ProfileModal data={data} onClose={()=>setModal(null)} select={id=>void setting('selectedProfile',id)} onRefresh={refresh} onAdd={async nickname=>{await api('add_profile',{nickname});await refresh();notify('Локальный профиль добавлен')}} onRemove={async id=>{await api('remove_profile',{id});await refresh();notify('Профиль удалён')}}/>}
  {modal==='downloads'&&<Modal title="Загрузки и операции" subtitle="Настоящий прогресс текущей задачи" onClose={()=>setModal(null)}>{task?<div className="download-detail"><img className="operation-art" src={task.status==='running'?'/art/generated/30.webp':task.status==='error'?'/art/generated/24.webp':'/art/generated/04.webp'} alt=""/><div className="download-title"><Icon name={task.status==='error'?'warning':'download'}/><strong>{task.label}</strong></div><progress max={task.total||1} value={task.total?task.done:undefined}/><p className="muted">{task.total?`${task.done} из ${task.total}`:`${task.done} обработано`} · {task.status==='running'?'Выполняется':task.status==='error'?'Ошибка':'Завершено'}</p>{task.status==='running'&&<Button onClick={()=>void api('cancel_task')}>Отменить операцию</Button>}{task.status==='error'&&<p>Проверьте подключение к сети. Повторная установка использует проверенные файлы из кеша.</p>}</div>:<Empty icon="download" title="Пока ничего не загружается" text="Прогресс установки игры и дополнений появится здесь."/>}</Modal>}
  {modal==='logs'&&<Modal wide title="Монитор логов" subtitle="Логи игры, установка и системные события" onClose={()=>setModal(null)}><LogMonitor launcherLogs={logs} gameLogs={gameLogs} onExport={()=>void action(()=>api('export_logs'),'Отчёт экспортирован')}/></Modal>}
  {details&&<InstanceDetails instance={data.instances.find(i=>i.id===details.id)||details} onClose={()=>setDetails(null)} notify={notify} icon={data.settings[`instanceIconManual:${details.id}`]==='on'||data.settings.autoInstanceIcons==='off'?(data.settings[`instanceIcon:${details.id}`]||'auto'):'auto'} cover={data.settings[`instanceCover:${details.id}`]||coverForIcon(data.settings[`instanceIcon:${details.id}`]||'forest')} bannerAscii={data.settings[`instanceBannerAscii:${details.id}`]||''} bannerColor={data.settings[`instanceBannerColor:${details.id}`]||''} onBanner={async(asciiText,color)=>{await setting(`instanceBannerAscii:${details.id}`,asciiText);await setting(`instanceBannerColor:${details.id}`,color)}} onCover={cover=>void setting(`instanceCover:${details.id}`,cover)} onIcon={icon=>void (async()=>{if(icon!=='auto')await setting(`instanceIcon:${details.id}`,icon);await setting(`instanceIconManual:${details.id}`,icon==='auto'?'off':'on')})()} onDelete={()=>{setConfirmDelete(details);setDetails(null)}} onDuplicated={()=>void refresh()} onRename={async name=>{await api('rename_instance',{id:details.id,name});await refresh();notify('Название сохранено')}}/>}
  {confirmDelete&&<Modal title="Удалить сборку?" subtitle={confirmDelete.name} onClose={()=>setConfirmDelete(null)}><p>Сборка исчезнет из списка. Её файлы и миры сохранятся в резервной папке Lumos.</p><div className="modal-footer"><Button onClick={()=>setConfirmDelete(null)}>Отмена</Button><Button icon="trash" className="danger" onClick={()=>void action(async()=>{await api('delete_instance',{id:confirmDelete.id});setConfirmDelete(null)},'Сборка перемещена в резервную папку')}>Удалить сборку</Button></div></Modal>}
  {launchWarn&&<Modal title="Предупреждения перед запуском" subtitle={launchWarn.instance.name} onClose={()=>setLaunchWarn(null)}>
   <p className="muted">Найдены потенциальные конфликты модов или несовместимость Java:</p>
   <div className="audit-issues">{launchWarn.warnings.map((w,idx)=><article key={idx} className={`audit-issue ${w.severity||'warning'}`}><Icon name="warning" size={17}/><div><h3>{w.modName}</h3><p>{w.reason}</p></div></article>)}</div>
   <div className="modal-footer"><Button onClick={()=>setLaunchWarn(null)}>Отмена</Button><Button primary icon="play" onClick={()=>{const target=launchWarn.instance;setLaunchWarn(null);void doLaunch(target)}}>Всё равно запустить</Button></div>
  </Modal>}
 </div>
}

function CreateModal({lang='ru',preset,versions,loading,cached,error,reload,onClose,onCreate}:{lang?:Lang;preset?:BuildPreset|null;versions:Version[];loading:boolean;cached:boolean;error:string;reload:()=>Promise<void>;onClose:()=>void;onCreate:(name:string,version:string,loader:string,icon:string,loaderVersion:string,modPreset:string)=>Promise<void>}){
 const t=(ru:string,en:string)=>tr(lang,ru,en);
 const [name,setName]=useState<string>(preset?.name||''),[version,setVersion]=useState(''),[loader,setLoader]=useState<string>(preset?.loader||'fabric'),[type,setType]=useState('release'),[filter,setFilter]=useState(''),[saving,setSaving]=useState(false),[localError,setLocalError]=useState('');
 const [modPreset,setModPreset]=useState<string>('maxfps');
 const [template,setTemplate]=useState<string>('fps-121');
 const list=versions.filter(v=>(type==='all'||v.type===type)&&v.id.toLowerCase().includes(filter.toLowerCase()));
 const selected=list.some(v=>v.id===version)?version:list[0]?.id||'';
 const [chosenLoader,setChosenLoader]=useState('');
 const [icon,setIcon]=useState<string>(preset?.icon||'auto'),[loaderVersions,setLoaderVersions]=useState<string[]>([]),[loaderLoading,setLoaderLoading]=useState(false),[loaderError,setLoaderError]=useState('');
 const applyQuickTemplate=(id:string,tplName:string,tplVer:string,tplLoader:string,tplPreset:string,tplIcon:string)=>{
  setTemplate(id);setName(tplName);setType('release');setFilter('');
  if(versions.some(v=>v.id===tplVer))setVersion(tplVer);
  setLoader(tplLoader);setModPreset(tplPreset);setIcon(tplIcon);
 };
 useEffect(()=>{setChosenLoader('');if(!selected||loader==='vanilla'){setLoaderError('');setLoaderVersions([]);return;}let active=true;setLoaderLoading(true);setLoaderError('');void api<string[]>('loader_versions',{version:selected,loader}).then(v=>{if(active){setLoaderVersions(v);if(!v.length)setLoaderError(t('Нет совместимого загрузчика для этой версии Minecraft','No compatible loader version for this release'))}}).catch(e=>{if(active)setLoaderError(errorText(e))}).finally(()=>{if(active)setLoaderLoading(false)});return()=>{active=false}},[selected,loader]);
 return <Modal title={t('Новая сборка','New Instance')} subtitle={t('Готовые стартовые шаблоны или ручная настройка с нуля.','Starter pack templates or full manual setup.')} onClose={onClose}><form className="create-form" onSubmit={e=>{e.preventDefault();setSaving(true);setLocalError('');void onCreate(name.trim()||`Minecraft ${selected}`,selected,loader,icon,chosenLoader||loaderVersions.find(v=>!v.includes('beta'))||loaderVersions[0]||'',modPreset).catch(e=>setLocalError(errorText(e))).finally(()=>setSaving(false))}}>
  <label className="field">{t('Быстрый старт (вариации сборок)','Starter pack templates')}</label>
  <div className="starter-templates" role="group" aria-label={t('Стартовые шаблоны','Starter templates')}>
   {[
    ['fps-121',t('⚡ Максимум FPS','⚡ Max FPS Pack'),'1.21.4','fabric','maxfps','ocean',t('Fabric · Sodium, Lithium, EntityCulling','Fabric · Sodium, Lithium, EntityCulling')],
    ['skins-120',t('🧍 1.20.1 + Lumos Skins','🧍 1.20.1 + Lumos Skins'),'1.20.1','fabric','vanilla-plus','forest',t('Fabric · Встроенный мод скинов + Ванилла+','Fabric · Native Lumos Skins + Vanilla+')],
    ['shaders',t('✨ Шейдеры Iris','✨ Shaders Ready'),'1.21.4','fabric','shaders','starfall',t('Fabric · Iris + совместимый Sodium','Fabric · Iris + matched Sodium')],
    ['coop',t('🎙 Кооп с друзьями','🎙 Co-op & Voice'),'1.21.4','fabric','coop','lantern',t('Fabric · Simple Voice Chat + FPS','Fabric · Simple Voice Chat + FPS')],
    ['rpg-forge',t('⚔ Приключения (Forge)','⚔ Adventure Forge'),'1.20.1','forge','rpg','copper',t('Forge · Minimap, Jade, JEI, Embeddium','Forge · Minimap, Jade, JEI, Embeddium')],
    ['clean',t('🧱 Чистая Vanilla','🧱 Clean Vanilla'),'','vanilla','none','classic',t('Без модов, последний релиз Mojang','Unmodded latest Mojang release')]
   ].map(([id,title,ver,ldr,pr,ic,desc])=><button type="button" key={id} className={`starter-template-btn ${template===id?'selected':''}`} onClick={()=>applyQuickTemplate(id,title.replace(/^[^\s]+\s/,''),ver,ldr,pr,ic)}><strong>{title}</strong><small>{desc}</small></button>)}
  </div>
  <div className="create-name"><span className="create-icon"><Emblem variant={icon==='auto'?'starfall':icon}/></span><label className="field">{t('Название сборки','Instance name')}<input maxLength={80} autoFocus placeholder={t('Например, Мой уютный мир','e.g., Cozy Survival')} value={name} onChange={e=>setName(e.target.value)}/></label></div><details className="create-icon-options"><summary>{t('Выбрать значок сборки','Choose instance icon')}</summary><InstanceIconPicker value={icon} onChange={setIcon}/></details>
  <div className="form-row"><label className="field">{t('Тип версии','Release channel')}<select value={type} onChange={e=>{setType(e.target.value);setVersion('')}}><option value="release">{t('Релизы','Releases')}</option><option value="snapshot">{t('Снапшоты','Snapshots')}</option><option value="old_beta">{t('Старые бета','Old Beta')}</option><option value="old_alpha">{t('Старые альфа','Old Alpha')}</option><option value="all">{t('Все версии','All versions')}</option></select></label><label className="field">{t('Поиск версии','Filter versions')}<input value={filter} placeholder={t('Например, 1.20.1','e.g., 1.20.1')} onChange={e=>{setFilter(e.target.value);setVersion('')}}/></label></div>
  <label className="field">Minecraft<select value={selected} onChange={e=>setVersion(e.target.value)} disabled={!list.length}>{list.map(v=><option key={v.id} value={v.id}>{v.id} — {new Date(v.releaseTime).toLocaleDateString(lang==='en'?'en-US':'ru-RU')}</option>)}{!list.length&&<option>{loading?t('Получение списка…','Loading manifest…'):t('Нет версий','No versions available')}</option>}</select></label>
  <div className="version-refresh" role="status"><span>{loading?t('Проверяем версии Mojang…','Fetching Mojang manifest…'):error?t('Не удалось обновить список','Failed to refresh list'):cached?t('Нет соединения: показан кеш','Offline: showing cached list'):t('Список обновляется из Mojang','Synced with Mojang manifest')}</span><button type="button" className="text-button" disabled={loading} onClick={()=>void reload()}>{t('Обновить список','Refresh')}</button></div>
  {error&&<div className="inline-error">{error}<button type="button" className="text-button" onClick={()=>void reload()}>{t('Повторить','Retry')}</button></div>}
  <label className="field">{t('Загрузчик','Mod Loader')}</label><div className="loader-options">{['vanilla','fabric','quilt','forge','neoforge'].map(l=><button type="button" key={l} className={loader===l?'selected':''} onClick={()=>{setLoader(l);if(l==='vanilla')setModPreset('none')}}><Icon name={l==='vanilla'?'instances':l==='fabric'?'skins':'spark'}/><strong>{l==='vanilla'?'Vanilla':l==='fabric'?'Fabric':l==='quilt'?'Quilt':l==='forge'?'Forge':'NeoForge'}</strong><small>{l==='vanilla'?t('Чистая игра','Unmodded'):l==='fabric'?t('Лёгкий и быстрый','Fast & light'):l==='quilt'?t('Экосистема Quilt','Quilt mods'):l==='forge'?t('Классика','Classic mods'):t('Современный Forge','Modern Forge')}</small></button>)}</div>
  <label className="field">{t('Набор модов под загрузчик','Loader-matched mod preset')}</label>
  <div className="loader-options" role="group" aria-label={t('Стартовый набор модов','Mod preset')}>{[['none',t('Без модов','None'),t('Чистый профиль','Clean profile')],['maxfps',t('Максимум FPS','Max FPS'),loader==='forge'?'Embeddium, FerriteCore':'Sodium, Lithium, EntityCulling'],['shaders',t('Шейдеры','Shaders'),loader==='forge'?'Oculus + Embeddium':'Iris + compatible Sodium'],['vanilla-plus',t('Ванилла+','Vanilla+'),t('AppleSkin, Jade, Zoomify','AppleSkin, Jade, Zoomify')],['coop',t('Кооп','Co-op'),'Voice Chat + FPS'],['rpg',t('Приключения','Adventure'),'Minimap, Jade, JEI']].map(([id,title,desc])=><button type="button" key={id} className={modPreset===id?'selected':''} onClick={()=>{setModPreset(id);if(id!=='none'&&loader==='vanilla')setLoader('fabric')}}><strong>{title}</strong><small>{desc}</small></button>)}</div>
  <div className={`loader-status ${loaderError?'error':''}`}>{loaderLoading?<><span className="spinner"/>{t('Проверяем совместимость…','Checking compatibility…')}</>:loaderError?<><Icon name="warning" size={15}/>{loaderError}</>:loader!=='vanilla'?<><Icon name="check" size={15}/>{t(`Доступно версий: ${loaderVersions.length}. Установится: ${loaderVersions.find(v=>!v.includes('beta'))||loaderVersions[0]}`,`${loaderVersions.length} versions available. Selected: ${loaderVersions.find(v=>!v.includes('beta'))||loaderVersions[0]}`)}</>:null}</div>{loader!=='vanilla'&&loaderVersions.length>0&&<label className="field">{t('Версия загрузчика','Loader version')}<select value={chosenLoader||loaderVersions.find(v=>!v.includes('beta'))||loaderVersions[0]} onChange={e=>setChosenLoader(e.target.value)}>{loaderVersions.map(v=><option key={v} value={v}>{v}</option>)}</select></label>}<p className="form-hint">{t('Java подбирается по метаданным игры. Пресеты ставят только совместимые версии под выбранный загрузчик.','Java is picked automatically. Presets strictly resolve compatible versions for your chosen loader & Minecraft release.')}</p>
  {localError&&<div className="inline-error" role="alert">{localError}</div>}<div className="modal-footer"><Button onClick={onClose}>{t('Отмена','Cancel')}</Button><Button primary type="submit" icon="plus" disabled={!selected||saving||loaderLoading||!!loaderError}>{saving?t('Создаём и ставим моды…','Creating & installing…'):t('Создать сборку','Create Instance')}</Button></div>
 </form></Modal>
}
function ProfileModal({data,onClose,select,onAdd,onRemove,onRefresh}:{data:Snapshot;onClose:()=>void;select:(id:string)=>void;onAdd:(nickname:string)=>Promise<void>;onRemove:(id:string)=>Promise<void>;onRefresh:()=>Promise<void>}){
 const [nickname,setNickname]=useState(''),[error,setError]=useState(''),[saving,setSaving]=useState(false),[tab,setTab]=useState<'local'|'lumos'|'microsoft'>('local');
 return <Modal title="Ваш профиль" subtitle="Ник без лицензии, аккаунт Lumos и опциональный Microsoft" onClose={onClose}><div className="account-mode" role="group" aria-label="Тип профиля"><button type="button" aria-pressed={tab==='local'} onClick={()=>setTab('local')}><Icon name="user" size={16}/>Игровые ники</button><button type="button" aria-pressed={tab==='lumos'} onClick={()=>setTab('lumos')}><Icon name="friends" size={16}/>Аккаунт Lumos</button><button type="button" aria-pressed={tab==='microsoft'} onClick={()=>setTab('microsoft')}><Icon name="shield" size={16}/>Microsoft</button></div>
 {tab==='lumos'?<CloudAccount settings={data.settings}/>:tab==='microsoft'?<MicrosoftAuthPanel settings={data.settings} onAuthorized={async()=>{await onRefresh()}}/>:<><div className="local-account-intro"><span className="account-avatar"><Icon name="user" size={24}/></span><div><h3>Ник для ваших миров</h3><p>Основной режим Lumos: работает без лицензии, регистрации и интернета.</p></div></div><div className="profile-list">{data.profiles.map(p=><div key={p.id} className="profile-row"><button className="profile-pick" aria-pressed={data.settings.selectedProfile===p.id} onClick={()=>{select(p.id);onClose()}}><span className="avatar">{p.nickname[0].toUpperCase()}</span><span><strong>{p.nickname}</strong><small>{p.kind==='microsoft'?'Microsoft (лицензия)':'Игровой профиль'}</small></span><Icon name={data.settings.selectedProfile===p.id?'check':'arrow'} size={17}/></button>{data.profiles.length>1&&<button type="button" className="icon-button" title="Удалить профиль" aria-label={`Удалить профиль ${p.nickname}`} onClick={()=>void onRemove(p.id).catch(e=>setError(errorText(e)))}><Icon name="trash" size={15}/></button>}</div>)}</div><form className="local-profile-form" onSubmit={e=>{e.preventDefault();setSaving(true);void onAdd(nickname.trim()).then(()=>setNickname('')).catch(e=>setError(errorText(e))).finally(()=>setSaving(false))}}><label className="field">Новый игровой ник<input placeholder="Например, LumosPlayer" minLength={3} maxLength={16} pattern="[A-Za-z0-9_]{3,16}" autoComplete="off" required value={nickname} onChange={e=>{setNickname(e.target.value);setError('')}}/></label>{error&&<p className="inline-error" role="alert">{error}</p>}<Button primary type="submit" icon="plus" disabled={saving||nickname.trim().length<3}>{saving?'Добавляем…':'Добавить профиль'}</Button></form><p className="form-hint">Вход по нику и аккаунт Lumos не требуют лицензии. Вкладка Microsoft нужна только для официальных серверов.</p></>}
 </Modal>
}

function InstanceDetails({instance:i,onClose,notify,onDelete,onDuplicated,onRename,icon,onIcon,cover,onCover,bannerAscii,bannerColor,onBanner}:{instance:Instance;onClose:()=>void;notify:Notify;onDelete:()=>void;onDuplicated:()=>void;onRename:(name:string)=>Promise<void>;icon:string;onIcon:(icon:string)=>void;cover:string;onCover:(cover:string)=>void;bannerAscii?:string;bannerColor?:string;onBanner?:(a:string,c:string)=>Promise<void>}){
 const [name,setName]=useState(i.name),[check,setCheck]=useState<{issues:string[];scope:string}|null>(null),[items,setItems]=useState<{filename:string;projectId:string}[]>([]),[checking,setChecking]=useState(false),[includeWorlds,setIncludeWorlds]=useState(false),[sharing,setSharing]=useState(false);
 useEffect(()=>{void api<typeof items>('installed_content',{id:i.id}).then(setItems).catch(e=>notify(errorText(e),true))},[i.id]);
 return <Modal title="Настройки сборки" subtitle={`Minecraft ${i.version} · ${i.loader}`} onClose={onClose}><form onSubmit={e=>{e.preventDefault();void onRename(name).catch(e=>notify(errorText(e),true))}}><label className="field">Название<input maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label><Button type="submit" icon="check">Сохранить название</Button></form><details className="runtime-disclosure"><summary>Память, прорисовка и сеть</summary><RuntimeControls id={i.id} notify={notify}/></details>{onBanner&&<details className="runtime-disclosure"><summary>ASCII-баннер сборки</summary><InstanceBannerEditor asciiText={bannerAscii||''} color={bannerColor||'#c5d8bc'} onSave={onBanner} notify={notify}/></details>}<div className="detail-section"><h3>Значок сборки</h3><p className="form-hint">Авто подбирает разные значки. Выбранный вручную значок сохраняется.</p><InstanceIconPicker value={icon} onChange={onIcon}/></div><div className="detail-section"><h3>Lumos Check</h3><p className="muted">Проверьте наличие основных файлов сборки.</p><Button icon="shield" disabled={checking} onClick={()=>{setChecking(true);void api<{issues:string[];scope:string}>('check_instance',{id:i.id}).then(setCheck).catch(e=>notify(errorText(e),true)).finally(()=>setChecking(false))}}>{checking?'Проверка…':'Проверить сборку'}</Button>{check&&<div className={check.issues.length?'check-result warning':'check-result'}><strong>{check.issues.length?'Требует внимания':'Базовые файлы на месте'}</strong>{check.issues.slice(0,8).map((v,n)=><p key={n}>{v}</p>)}<small>{check.scope}</small></div>}</div><div className="detail-section"><h3>Установленные дополнения <span className="count">{items.length}</span></h3>{items.length?items.map(c=><div className="content-file" key={c.projectId}><Icon name="instances" size={16}/>{c.filename}</div>):<p className="muted">Дополнений из каталога пока нет.</p>}</div><div className="detail-section"><h3>Импорт, экспорт и копии</h3><label className="checkbox-field"><input type="checkbox" checked={includeWorlds} onChange={e=>setIncludeWorlds(e.target.checked)}/>Включить миры в экспорт</label><div className="sharing-actions"><Button icon="instances" disabled={sharing} onClick={()=>{setSharing(true);void api('duplicate_instance',{id:i.id}).then(()=>{notify('Копия сборки создана');onClose();onDuplicated()}).catch(e=>notify(errorText(e),true)).finally(()=>setSharing(false))}}>Дублировать</Button><Button icon="download" disabled={sharing} onClick={()=>{setSharing(true);void api<string|null>('export_instance',{id:i.id,includeWorlds}).then(p=>{if(p)notify('Архив сборки сохранён')}).catch(e=>notify(errorText(e),true)).finally(()=>setSharing(false))}}>Экспорт .zip</Button></div><p className="form-hint">Импортируются архивы Lumos (.zip) и Modrinth (.mrpack). После импорта установите игровые файлы для проверки метаданных.</p></div><div className="modal-footer"><Button icon="folder" onClick={()=>void api('open_folder',{id:i.id}).catch(e=>notify(errorText(e),true))}>Открыть папку</Button><Button className="danger subtle" icon="trash" onClick={onDelete}>Удалить сборку</Button></div></Modal>
}

function DatapackDialog({id,hit,busy,setBusy,notify,onClose}:{id:string;hit:Hit;busy:boolean;setBusy:(value:boolean)=>void;notify:Notify;onClose:()=>void}){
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
   notify(`Датапак добавлен в мир «${world}»`);
   onClose();
  }catch(e){setError(errorText(e))}
  finally{setBusy(false)}
 };
 return <Modal title="Добавить датапак в мир" subtitle={hit.title} onClose={()=>{if(!busy)onClose()}}>
  {error&&<p className="inline-error" role="alert">{error}</p>}
  {worlds?.length?<label className="field">Мир<select value={world} disabled={busy} onChange={e=>setWorld(e.target.value)}>{worlds.map(name=><option key={name}>{name}</option>)}</select></label>:worlds?<p>Создайте мир в Minecraft или импортируйте его на вкладке «Миры» в сборке.</p>:!error&&<p>Загружаем список миров…</p>}
  <div className="modal-footer"><Button disabled={busy} onClick={onClose}>Закрыть</Button><Button primary icon="download" disabled={busy||!world} onClick={()=>void install()}>{busy?'Устанавливаем…':'Установить датапак'}</Button></div>
 </Modal>
}

function Catalog({versions,instances,selected,notify,busy,setBusy,onCreate,onChanged,onCreated}:{preset?:BuildPreset|null;versions:Version[];instances:Instance[];selected:Instance|undefined;notify:Notify;busy:boolean;setBusy:(v:boolean)=>void;onCreate:()=>void;onChanged:()=>void;onCreated?:(i:Instance)=>void}){
 const [source,setSource]=useState('modrinth');
 const [kind,setKind]=useState('mod'),[query,setQuery]=useState(''),[target,setTarget]=useState(selected?.id||''),[hits,setHits]=useState<Hit[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[total,setTotal]=useState(0),[offset,setOffset]=useState(0),[retry,setRetry]=useState(0);
 const [openProject,setOpenProject]=useState<Hit|null>(null),[compatibleOnly,setCompatibleOnly]=useState(true),[packConfirm,setPackConfirm]=useState<Hit|null>(null);
 const [sort,setSort]=useState('downloads'),[gameVersion,setGameVersion]=useState(''),[loaderFilter,setLoaderFilter]=useState('');
 const [datapack,setDatapack]=useState<Hit|null>(null);
 const targetInstance=instances.find(i=>i.id===target);
 const [installedIds,setInstalledIds]=useState<string[]>([]);
 useEffect(()=>{if(!target){setInstalledIds([]);return;}void api<{projectId:string}[]>('installed_content',{id:target}).then(v=>setInstalledIds(v.map(i=>i.projectId))).catch(()=>{})},[target,busy]);
 const [plan,setPlan]=useState<{hit:Hit;items:{name:string;version:string}[]}|null>(null),[planning,setPlanning]=useState('');
 useEffect(()=>{let active=true;const args={query,kind,instanceId:compatibleOnly?(target||null):null,offset,sort,gameVersion:compatibleOnly&&target?null:gameVersion||null,loader:kind!=='mod'||(compatibleOnly&&target)?null:loaderFilter||null};const cached=peekSearch(args);if(cached){setHits(cached.hits);setTotal(cached.total_hits);setLoading(false)}else setLoading(true);setError('');const t=setTimeout(()=>{void cachedSearch(args,retry>0).then(r=>{if(active){setHits(r.hits);setTotal(r.total_hits)}}).catch(e=>{if(active)setError(errorText(e))}).finally(()=>{if(active)setLoading(false)})},query?180:0);return()=>{active=false;clearTimeout(t)}},[query,kind,compatibleOnly?target:'',offset,retry,compatibleOnly,sort,gameVersion,loaderFilter]);

 const prepare=(h:Hit)=>{if(kind==='modpack'){setPackConfirm(h);return;}if(!target){notify('Сначала выберите сборку для установки',true);return;}if(kind==='datapack'){setDatapack(h);return;}setPlanning(h.project_id);void api<{name:string;version:string}[]>('plan_content',{id:target,project:h.project_id,kind}).then(async items=>{if(items.length===1){setBusy(true);try{await api('install_content',{id:target,project:h.project_id,kind});setInstalledIds(v=>[...v,h.project_id]);notify('Добавлено в сборку. Откройте её контент, чтобы настроить мод.')}finally{setBusy(false)}}else setPlan({hit:h,items})}).catch(e=>notify(errorText(e),true)).finally(()=>setPlanning(''))};
 const format=(n:number)=>Intl.NumberFormat('ru',{notation:'compact',maximumFractionDigits:1}).format(n);
 return <><div className="provider-tabs"><button className="button" aria-pressed={source==='modrinth'} onClick={()=>setSource('modrinth')}>Modrinth</button><button className="button" aria-pressed={source==='curseforge'} onClick={()=>setSource('curseforge')}>CurseForge</button><button className="button" aria-pressed={source==='link'} onClick={()=>setSource('link')}>По ссылке</button></div>{source==='link'?<LinkInstaller target={target} instances={instances} onTargetChange={setTarget} notify={notify} busy={busy} setBusy={setBusy} onCreated={onCreated}/>:source==='curseforge'?<><label className="field">Сборка для CurseForge<select value={target} onChange={e=>setTarget(e.target.value)}><option value="">Выберите сборку</option>{instances.map(i=><option key={i.id} value={i.id}>{i.name} · {i.version}</option>)}</select></label><CurseForgeCatalog target={target} installed={installedIds} busy={busy} onInstall={project=>{setBusy(true);void api('curseforge_install',{id:target,project}).then(()=>notify('Мод и обязательные зависимости установлены')).catch(e=>notify(errorText(e),true)).finally(()=>setBusy(false))}}/></>:<><div className="page-heading"><div><h1>Каталог дополнений</h1><p className="muted">Найдите дополнения для своей версии Minecraft</p></div><span className="source-badge"><span className="source-mark">m</span>Контент с Modrinth</span></div><div className="catalog-toolbar"><div className="search-field"><Icon name="search" size={18}/><input aria-label="Поиск дополнений" placeholder="Что добавим в Minecraft?" value={query} onChange={e=>{setQuery(e.target.value);setOffset(0)}}/></div><select aria-label="Сборка для дополнений" value={target} onChange={e=>{setTarget(e.target.value);setOffset(0)}}><option value="">Выбрать сборку для установки</option>{instances.map(i=><option key={i.id} value={i.id}>{i.name} · {i.version}</option>)}</select></div><div className="catalog-options">
 <select aria-label="Сортировка каталога" value={sort} onChange={e=>{setSort(e.target.value);setOffset(0)}}><option value="downloads">По загрузкам</option><option value="relevance">По соответствию запросу</option><option value="updated">Недавно обновлённые</option><option value="newest">Новые проекты</option></select>
 <select aria-label="Версия Minecraft" disabled={compatibleOnly&&!!target} value={compatibleOnly&&targetInstance?targetInstance.version:gameVersion} onChange={e=>{setGameVersion(e.target.value);setOffset(0)}}><option value="">Все версии Minecraft</option>{Array.from(new Set([...instances.map(i=>i.version),...versions.filter(v=>v.type==='release').map(v=>v.id)])).map(version=><option key={version}>{version}</option>)}</select>
 {kind==='mod'&&<select aria-label="Загрузчик" disabled={compatibleOnly&&!!target} value={compatibleOnly&&targetInstance?targetInstance.loader:loaderFilter} onChange={e=>{setLoaderFilter(e.target.value);setOffset(0)}}><option value="">Все загрузчики</option>{['fabric','quilt','forge','neoforge',...(compatibleOnly&&targetInstance?.loader==='vanilla'?['vanilla']:[])].map(loader=><option key={loader}>{loader}</option>)}</select>}
 </div><div className="catalog-filterbar"><label className="checkbox-field"><input type="checkbox" checked={compatibleOnly} disabled={!target} onChange={e=>{setCompatibleOnly(e.target.checked);setOffset(0)}}/>Только совместимые {targetInstance&&`с ${targetInstance.version} / ${targetInstance.loader}`}</label><span>{compatibleOnly?'Фильтр по версии и загрузчику включён':'Показаны все проекты. Совместимость проверяется при установке.'}</span></div>{kind==='mod'&&targetInstance?.loader==='vanilla'&&<div className="catalog-compat-notice"><Icon name="warning" size={17}/><p>Сборка «{targetInstance.name}» использует Vanilla. Для модов выберите Fabric, Forge, NeoForge или Quilt.</p><Button onClick={onCreate}>Создать сборку с модами</Button></div>}<div className="catalog-tabs">{[['mod','Моды'],['shader','Шейдеры'],['resourcepack','Ресурспаки'],['modpack','Модпаки'],['datapack','Датапаки']].map(([k,label])=><button className={kind===k?'active':''} onClick={()=>{setKind(k);setOffset(0)}} key={k}>{label}</button>)}<span>{!loading&&!error&&`${format(total)} дополнений`}</span></div>
 {loading?<div className="catalog-grid">{Array.from({length:6},(_,i)=><div className="catalog-skeleton" key={i}><span/><div/><div/><div/></div>)}</div>:error?<Empty icon="warning" title="Каталог недоступен" text={error}><Button icon="refresh" onClick={()=>setRetry(n=>n+1)}>Повторить загрузку</Button></Empty>:!hits.length?<Empty icon="search" title="Ничего не нашлось" text={compatibleOnly?'Для выбранной версии или загрузчика нет подходящих результатов.':'Попробуйте другое название или категорию.'}>{compatibleOnly&&<Button onClick={()=>setCompatibleOnly(false)}>Показать весь каталог</Button>}</Empty>:<><div className="catalog-grid catalog-results">{hits.map(h=><article className="mod-card" key={h.project_id}><div className="mod-card-top">{h.icon_url?<img src={h.icon_url} alt="" loading="lazy" onError={e=>{e.currentTarget.style.visibility='hidden'}}/>:<div className="mod-placeholder"><Icon name="instances" size={25}/></div>}<div><h3><button className="project-title-button" onClick={()=>setOpenProject(h)}>{h.title}</button></h3><small>от {h.author}</small></div><button className="button project-source" title="Открыть на Modrinth" aria-label={`${h.title} на Modrinth`} onClick={()=>void api('open_project',{slug:h.slug}).catch(e=>notify(errorText(e),true))}><Icon name="external" size={16}/><span>Открыть страницу</span></button></div><p>{h.description}</p><div className="mod-tags">{h.categories.slice(0,3).map(t=><span key={t}>{t}</span>)}</div><button className="details-link" onClick={()=>setOpenProject(h)}>Описание и галерея <Icon name="arrow" size={13}/></button><div className="mod-card-bottom"><span><Icon name="download" size={14}/>{format(h.downloads)}</span><Button className={installedIds.includes(h.project_id)?'installed-indicator':''} icon={installedIds.includes(h.project_id)?'check':'plus'} disabled={busy||!!planning||installedIds.includes(h.project_id)} onClick={()=>prepare(h)}>{installedIds.includes(h.project_id)?'Установлено':planning===h.project_id?'Добавляем…':kind==='modpack'?'Создать сборку':kind==='datapack'?'Для мира':'Добавить'}</Button></div></article>)}</div><div className="pagination"><Button disabled={offset===0} onClick={()=>setOffset(n=>Math.max(0,n-12))}>Назад</Button><span>{offset+1}–{Math.min(offset+12,total)} из {total.toLocaleString('ru')}</span><Button disabled={offset+12>=total} onClick={()=>setOffset(n=>n+12)}>Далее</Button></div></>}
 </>}
 {datapack&&targetInstance&&<DatapackDialog key={target} id={target} hit={datapack} busy={busy} setBusy={setBusy} notify={notify} onClose={()=>setDatapack(null)}/>}
 {packConfirm&&<Modal title="Установить модпак?" subtitle={packConfirm.title} onClose={()=>setPackConfirm(null)}><p>Будет создана отдельная сборка с версией Minecraft и загрузчиком из манифеста модпака. Существующие сборки не изменятся.</p><div className="modal-footer"><Button onClick={()=>setPackConfirm(null)}>Отмена</Button><Button primary icon="download" onClick={()=>{const project=packConfirm.project_id;setPackConfirm(null);setBusy(true);void api<Instance>('install_modpack',{project}).then(i=>{notify(`Сборка «${i.name}» импортирована. Установите игровые файлы в разделе сборок.`);onCreated?onCreated(i):onChanged()}).catch(e=>notify(errorText(e),true)).finally(()=>setBusy(false))}}>Создать сборку</Button></div></Modal>}
 {openProject&&<React.Suspense fallback={null}><ProjectDrawer id={openProject.project_id} instanceId={target} onClose={()=>setOpenProject(null)} onInstall={()=>{prepare(openProject);setOpenProject(null)}} canInstall={(!!target||kind==='modpack')&&!busy&&!planning} notify={notify}/></React.Suspense>}
 {plan&&<Modal title="Добавить в сборку" subtitle={instances.find(i=>i.id===target)?.name} onClose={()=>setPlan(null)}><p>Совместимые версии и обязательные зависимости:</p><img className="operation-art" src="/art/generated/17.webp" alt=""/><div className="install-plan">{plan.items.map((i,n)=><div key={n}><Icon name="check" size={17}/><span>{i.name}<small>{i.version}</small></span></div>)}</div><p className="form-hint">Существующие версии дополнений будут сохранены в резервной папке. Каждый загруженный файл проверяется по SHA-512.</p><div className="modal-footer"><Button onClick={()=>setPlan(null)}>Отмена</Button><Button primary icon="download" disabled={busy} onClick={()=>{const project=plan.hit.project_id;setPlan(null);setBusy(true);void api('install_content',{id:target,project,kind}).then(()=>notify('Добавлено в сборку. Файлы установлены автоматически.')).catch(e=>notify(errorText(e),true)).finally(()=>setBusy(false))}}>Установить {plan.items.length>1?`(${plan.items.length})`:''}</Button></div></Modal>}
 </>
}

function Settings({data,setting,notify,action,wallpaperUrl,ascii,saveAscii,go}:{wallpaperUrl:string;data:Snapshot;setting:(k:string,v:string)=>Promise<void>;notify:Notify;action:(fn:()=>Promise<unknown>,success?:string)=>Promise<void>;ascii:AsciiConfigDto|null;saveAscii:(next:AsciiConfigDto)=>Promise<void>;go?:(p:string)=>void}){
 const lang:Lang=resolveLang(data.settings.lang);
 const t=(ru:string,en:string)=>tr(lang,ru,en);
 const [tab,setTab]=useState('appearance'),[javas,setJavas]=useState<{path:string;major:number}[]>([]),[detecting,setDetecting]=useState(false),[system,setSystem]=useState<{memoryMb:number;cpu:string;cores:number;os:string}|null>(null),[javaPath,setJavaPath]=useState(data.settings.javaPath||'');
 const [saving,setSaving]=useState(true),[egg,setEgg]=useState(false);
 const [updateInfo,setUpdateInfo]=useState<{currentVersion:string;latestVersion:string;hasUpdate:boolean;releaseName:string;notes:string;htmlUrl:string;assetName?:string|null;assetUrl?:string|null;expectedSha256?:string|null}|null>(null);
 const [updateBusy,setUpdateBusy]=useState<'check'|'install'|''>('');
 useEffect(()=>{void api<typeof system>('system_info').then(setSystem).catch(()=>{})},[]);
 useEffect(()=>{window.scrollTo(0,0);document.querySelector('.main-content')?.scrollTo(0,0)},[tab]);
 // Индикатор автосохранения: при изменении настроек галочка ненадолго превращается в спиннер.
 useEffect(()=>{setSaving(false);const timer=setTimeout(()=>setSaving(true),600);return()=>clearTimeout(timer)},[data.settings]);
 useEffect(()=>{if(!egg)return;const timer=setTimeout(()=>setEgg(false),5000);return()=>clearTimeout(timer)},[egg]);
 const toggle=(key:string,on:boolean)=>void setting(key,on?'true':'false');
 return <><div className="page-heading"><div><h1><ScrambleText text={t('Настройки','Settings')} active={data.settings.motion!=='off'}/></h1><p className="settings-lead">{t('Выберите раздел слева. Изменения применяются к лаунчеру сразу.','Pick a section on the left. Changes apply immediately.')}</p></div><span className={`quiet-badge ${saving?'':'is-saving'}`} role="status">{saving?<><Icon name="check" size={15}/>{t('Изменения сохраняются автоматически','Saved automatically')}</>:<><span className="spinner" aria-hidden="true"/><span>{t('Сохраняем…','Saving…')}</span></>}</span></div>{egg&&<div className="ascii-easter" aria-hidden="true"><AsciiScene scene={ascii?.scene||'star-horizon'} cols={72} rows={22} cell={10}/></div>}<div className="settings-layout"><nav className="settings-nav" aria-label={t('Разделы настроек','Settings sections')}>{[['appearance','image',t('Внешний вид','Appearance')],['effects','spark',t('Эффекты и движение','Effects & Motion')],['fonts','edit',t('Шрифты и панель','Fonts & Layout')],['behavior','clock',t('Окно и запуск','Window & Launch')],['game','instances',t('Java и память','Java & Memory')],['storage','folder',t('Хранение данных','Storage & Cache')],['account','user',t('Аккаунт Lumos','Lumos Account')],['about','spark',t('О приложении','About & Specs')]].map(([id,icon,title])=><button className={tab===id?'active':''} key={id} aria-pressed={tab===id} onClick={()=>setTab(id)}><Icon name={icon} size={18}/>{title}</button>)}</nav><section className="settings-body" key={tab}>
 {tab==='appearance'&&<><h2>Внешний вид</h2><Customization wallpaperUrl={wallpaperUrl} settings={data.settings} save={setting} notify={notify} ascii={ascii} saveAscii={saveAscii}/><div className="setting-row"><div><h3>Акцентный цвет</h3><p>Кнопки и активные элементы</p></div><div className="color-options">{['#ffffff','#d4d4d8','#a1a1aa','#c1ccd8','#d8bdc8'].map(c=><button key={c} title={c} aria-label={`Цвет ${c}`} className={(data.settings.accent||'#C5D8BC')===c?'selected':''} style={{background:c}} onClick={()=>void setting('accent',c).then(()=>setting('buttonColor',c))}>{(data.settings.accent||'#C5D8BC')===c&&<Icon name="check" size={17}/>}</button>)}<input aria-label="Свой акцентный цвет" type="color" value={data.settings.accent||'#C5D8BC'} onChange={e=>{const color=e.target.value;void setting('accent',color).then(()=>setting('buttonColor',color))}}/></div></div><button type="button" className="button appearance-effects-link" onClick={()=>setTab('effects')}><Icon name="spark" size={17}/>Стекло, прозрачность и анимации</button><div className="setting-row"><div><h3>Компактные сборки</h3><p>Показывать сборки плотным списком вместо карточек.</p></div><button role="switch" aria-checked={data.settings.compact==='true'} aria-label="Компактные сборки" className={`switch ${data.settings.compact==='true'?'on':''}`} onClick={()=>toggle('compact',data.settings.compact!=='true')}/></div><p className="form-hint">Системная настройка уменьшения движения учитывается автоматически.</p><div className="magic-hint"><Icon name="spark" size={16}/>Вдали от текстовых полей попробуйте набрать <kbd>lumos</kbd>. Погасить свет — <kbd>nox</kbd>.</div></>}
 {tab==='effects'&&<AppearanceEffects settings={data.settings} save={setting} notify={notify} ascii={ascii} saveAscii={saveAscii}/>}
 {tab==='fonts'&&<Customization section="fonts" wallpaperUrl={wallpaperUrl} settings={data.settings} save={setting} notify={notify}/>}
 {tab==='behavior'&&<><div className="behavior-intro"><img src="/art/states/owl-tray.webp" alt=""/><div><h2>{t('Окно и запуск','Window & Launch')}</h2><p className="muted">{t('Lumos остаётся рядом, пока вы играете.','Lumos stays nearby while you play.')}</p></div></div><div className="setting-row"><div><h3>{t('Язык интерфейса / Language','Interface Language')}</h3><p>{t('Автоматически по системе или выбранный вручную.','Follow OS locale or switch between Russian and English.')}</p></div><select aria-label="Language" value={data.settings.lang||'auto'} onChange={e=>void setting('lang',e.target.value)}><option value="auto">{t('Авто (по системе)','Auto (OS)')}</option><option value="ru">Русский</option><option value="en">English</option></select></div><div className="setting-row"><div><h3>{t('Компактный режим запуска','Compact launch mode')}</h3><p>{t('Узкое окно с выбором сборки, кнопкой «Играть» и прогрессом запуска.','Narrow window with instance picker, Play button & progress bar.')}</p></div><button className={`switch ${data.settings.compactLaunch==='on'?'on':''}`} role="switch" aria-label={t('Компактный режим запуска','Compact launch mode')} aria-checked={data.settings.compactLaunch==='on'} onClick={()=>void setting('compactLaunch',data.settings.compactLaunch==='on'?'off':'on')}/></div><div className="setting-row"><div><h3>Закрывать в трей</h3><p>Крестик скрывает окно. Щёлкните по значку Lumos рядом с часами, чтобы вернуться. Выход — через меню этого значка.</p></div><button className={`switch ${data.settings.closeToTray==='on'?'on':''}`} role="switch" aria-label="Закрывать в трей" aria-checked={data.settings.closeToTray==='on'} onClick={()=>void setting('closeToTray',data.settings.closeToTray==='on'?'off':'on')}/></div><div className="setting-row"><div><h3>Загрузочный экран</h3><p>Свет звезды и статус подготовки при открытии Lumos.</p></div><button className={`switch ${data.settings.startupAnimation!=='off'?'on':''}`} role="switch" aria-label="Загрузочный экран" aria-checked={data.settings.startupAnimation!=='off'} onClick={()=>void setting('startupAnimation',data.settings.startupAnimation==='off'?'on':'off')}/></div><div className="health-actions"><Button icon="collapse" onClick={()=>void action(()=>api('hide_launcher'))}>Свернуть в трей</Button><Button icon="close" onClick={()=>void action(()=>api('exit_launcher'))}>Выйти из Lumos</Button></div><p className="form-hint">Во время игры и установки крестик сохраняет Lumos в трее, чтобы не прервать операцию. Экран запуска можно отключить.</p></>}
 {tab==='account'&&<><div className="settings-section-intro"><img src="/art/states/share-pack.webp" alt=""/><h2>Аккаунт и скины</h2></div><CloudAccount settings={data.settings} onSignedIn={()=>{}}/><ServerSetup settings={data.settings} save={setting}/><div className="detail-section"><h3>Свой скин</h3><p className="muted">Локальный скин хранится в гардеробе и применяется к сборке. Общий скин друзьям публикует аккаунт Lumos.</p><Button icon="skins" onClick={()=>go?.('skins')}>Открыть гардероб</Button></div></>}{tab==='game'&&<><div className="settings-section-intro"><img src="/art/states/java-runtime.webp" alt=""/><h2>Игра и Java</h2></div><p className="muted">Java подбирается под версию Minecraft. Память из настроек сборки имеет приоритет над глобальной. Если оба значения не заданы, Lumos подбирает память автоматически.</p><div className="memory-setting"><div><h3>Оперативная память для игры</h3><strong>{data.settings.memory?`${Number(data.settings.memory)/1024} ГБ`:'Автоподбор'}</strong></div><input aria-label="Память для игры" type="range" min="1024" max={Math.min(32768,Math.max(2048,Math.floor((system?.memoryMb||8192)*0.8/512)*512))} step="512" value={data.settings.memory||4096} onChange={e=>void setting('memory',e.target.value)}/><p className="form-hint">{data.settings.memory?'Глобальное значение применяется только к сборкам без собственной настройки памяти.':'Глобальное значение не задано. Ползунок показывает 4 ГБ для начала настройки; до изменения действует автоподбор.'}</p>{data.settings.memory&&<Button onClick={()=>void setting('memory','')}>Вернуть автоподбор</Button>}<div className="range-labels"><span>1 ГБ</span><span>{system?`В системе ${(system.memoryMb/1024).toFixed(1)} ГБ`:'Определение оборудования…'}</span></div></div><div className="detail-section"><h3>Установленные Java Runtime</h3><p className="muted">Lumos использует совместимую Java. Если её нет, загрузит Eclipse Temurin с проверкой контрольной суммы.</p><Button icon="refresh" disabled={detecting} onClick={()=>{setDetecting(true);void api<typeof javas>('detect_java').then(setJavas).catch(e=>notify(errorText(e),true)).finally(()=>setDetecting(false))}}>{detecting?'Поиск…':'Найти установленную Java'}</Button>{javas.map((j,n)=><div className="java-result" key={n}><span>Java {j.major}</span><code>{j.path}</code></div>)}</div><label className="field">Собственный путь к java.exe<input value={javaPath} placeholder="Автоматический выбор" onChange={e=>setJavaPath(e.target.value)} onBlur={()=>void setting('javaPath',javaPath)}/></label></>}
 {tab==='storage'&&<><div className="settings-section-intro"><img src="/art/states/world-backup.webp" alt=""/><h2>Хранение данных</h2></div><pre className="ascii-strip small" aria-hidden="true">✦ ─────────── ✦ ─────────── ✦</pre><p className="muted">Сборки изолированы. Одинаковые .jar модов переиспользуются через общий пул.</p><div className="storage-path"><Icon name="folder"/><code>{data.dataPath||'Доступно в настольном приложении'}</code></div><Button icon="folder" onClick={()=>void action(()=>api('open_folder',{id:null}))}>Открыть папку Lumos</Button><StorageCleanupPanel notify={notify}/><div className="detail-section"><h3>Безопасность миров</h3><p className="muted">Удалённые сборки сохраняются в папке backups. Замена дополнений также создаёт резервную копию.</p></div><div className="detail-section"><h3>Локальная база данных</h3><p className="muted">SQLite · транзакции · режим WAL · схема v4 · резервная копия перед обновлением</p></div></>}
 {tab==='about'&&<><div className="about-brand"><img src="/brand/logo.png" alt="Логотип Lumos"/><div><h2>Lumos Launcher</h2><p>Версия <button type="button" className="text-button" title="…" onClick={()=>setEgg(true)}>0.2.0</button></p></div><span className="about-scene-badge" aria-hidden="true"><AsciiScene scene="owl" cols={9} rows={4} cell={6}/></span></div><p className="muted">Лаунчер Minecraft: Java Edition для Windows. Создавайте отдельные сборки, устанавливайте игру и находите дополнения.</p><pre className="ascii-strip small ascii-strip-slow" aria-hidden="true">˖ · ✦ · ˖ · ✦ · ˖</pre><div className="detail-section"><h3>Обновления лаунчера</h3><p className="muted">Проверка новых релизов на GitHub и загрузка установщика с проверкой SHA-256.</p><div className="health-actions"><Button icon="refresh" disabled={!!updateBusy} onClick={()=>{setUpdateBusy('check');void api<NonNullable<typeof updateInfo>>('check_for_updates').then(info=>{setUpdateInfo(info);notify(info.hasUpdate?`Доступна версия ${info.latestVersion}`:'У вас установлена актуальная версия')}).catch(e=>notify(errorText(e),true)).finally(()=>setUpdateBusy(''))}}>{updateBusy==='check'?'Проверяем…':'Проверить обновления'}</Button>{updateInfo?.hasUpdate&&updateInfo.assetUrl&&updateInfo.assetName&&<Button primary icon="download" disabled={!!updateBusy} onClick={()=>{setUpdateBusy('install');void api<string>('install_update',{url:updateInfo.assetUrl,assetName:updateInfo.assetName,expectedSha256:updateInfo.expectedSha256||null}).catch(e=>notify(errorText(e),true)).finally(()=>setUpdateBusy(''))}}>{updateBusy==='install'?'Скачиваем…':`Установить ${updateInfo.latestVersion}`}</Button>}</div>{updateInfo&&<div className="update-check-box"><strong>{updateInfo.hasUpdate?`Вышла версия ${updateInfo.latestVersion}`:`Версия ${updateInfo.currentVersion} актуальна`}</strong>{updateInfo.notes&&<p className="muted">{updateInfo.notes.slice(0,280)}</p>}</div>}</div><div className="system-card"><h3>О сборке лаунчера</h3><p>Lumos Launcher 0.2.0 · Windows (Tauri 2 + Rust + React)</p><p>Профили: локальные ники, аккаунт Lumos и опциональный Microsoft OAuth</p><p>Мод скинов: встроенный Lumos Skins (Fabric 1.20.1) и CustomSkinLoader</p>{system&&<p>Ваш ПК: {(system.memoryMb/1024).toFixed(1)} ГБ ОЗУ · {system.cpu} ({system.cores} ядер)</p>}</div><div className="detail-section"><h3>Системные требования</h3><div className="sysreq-grid"><article className="sysreq-card"><strong>Минимальные</strong><p>Windows 10 / 11 (x64) · WebView2</p><p>ОЗУ: 4 ГБ · CPU: 2 ядра (x86_64)</p><p>Диск: от 2 ГБ для сборок и Java</p></article><article className="sysreq-card"><strong>Рекомендуемые</strong><p>Windows 10 / 11 (x64) · NTFS (для hardlinks)</p><p>ОЗУ: 8+ ГБ · CPU: 4+ ядра · OpenGL 3.3+</p><p>SSD: 10+ ГБ для сборок с модами и шейдерами</p></article></div></div><div className="detail-section"><h3>Ссылки Lumos</h3><p className="muted">Открывать lumos://pack/… в этом приложении для текущего пользователя Windows.</p><Button icon="external" onClick={()=>void action(()=>api('register_share_protocol'),'Обработчик ссылок Lumos зарегистрирован')}>Включить открытие ссылок</Button></div><div className="detail-section"><h3>Источники</h3><p className="muted">Официальные метаданные Mojang, Fabric / Quilt, Modrinth, Eclipse Adoptium. Lumos не является официальным продуктом Minecraft и не связан с Mojang или Microsoft.</p></div><div className="info-note"><Icon name="check"/><p>Доступны локальные профили, аккаунт Lumos (восстановление пароля, друзья, чат, комнаты), вход Microsoft для лицензионных серверов и встроенный мод Lumos Skins.</p></div></>}
 </section></div></>
}
createRoot(document.getElementById('root')!).render(<App/>);













