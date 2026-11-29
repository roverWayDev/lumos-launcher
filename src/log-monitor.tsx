import {useEffect,useMemo,useRef,useState} from 'react';
import {Icon} from './icons';

type Level='ALL'|'INFO'|'WARN'|'ERROR';

function detectLevel(line:string):'INFO'|'WARN'|'ERROR'{
 const upper=line.toUpperCase();
 if(upper.includes('/ERROR')||upper.includes('[ERROR]')||upper.includes('ERROR:')||upper.includes('EXCEPTION')||upper.includes('FATAL')||upper.includes('ОШИБКА'))return 'ERROR';
 if(upper.includes('/WARN')||upper.includes('[WARN]')||upper.includes('WARNING')||upper.includes('ПРЕДУПРЕЖДЕНИЕ'))return 'WARN';
 return 'INFO';
}

export function LogMonitor({launcherLogs,gameLogs,onExport}:{launcherLogs:string[];gameLogs:string[];onExport:()=>void}){
 const [tab,setTab]=useState<'game'|'launcher'>(gameLogs.length?'game':'launcher');
 const [level,setLevel]=useState<Level>('ALL');
 const [search,setSearch]=useState('');
 const [autoScroll,setAutoScroll]=useState(true);
 const boxRef=useRef<HTMLDivElement>(null);

 const activeLines=tab==='game'?gameLogs:launcherLogs;
 const filtered=useMemo(()=>{
  const q=search.trim().toLowerCase();
  return activeLines.filter(line=>{
   const lvl=detectLevel(line);
   if(level!=='ALL'&&lvl!==level)return false;
   if(q&&!line.toLowerCase().includes(q))return false;
   return true;
  });
 },[activeLines,level,search]);

 useEffect(()=>{
  if(autoScroll&&boxRef.current){
   boxRef.current.scrollTop=boxRef.current.scrollHeight;
  }
 },[filtered.length,autoScroll,tab]);

 return <div className="log-monitor">
  <div className="log-monitor-toolbar">
   <div className="account-mode compact-tabs" role="group" aria-label="Источник логов">
    <button type="button" aria-pressed={tab==='game'} onClick={()=>setTab('game')}>Логи игры ({gameLogs.length})</button>
    <button type="button" aria-pressed={tab==='launcher'} onClick={()=>setTab('launcher')}>Логи лаунчера ({launcherLogs.length})</button>
   </div>
   <div className="log-levels" role="group" aria-label="Уровень логов">
    {(['ALL','INFO','WARN','ERROR'] as const).map(l=><button key={l} type="button" className={`button ${level===l?'primary':''}`} onClick={()=>setLevel(l)}>{l==='ALL'?'Все':l}</button>)}
   </div>
  </div>
  <div className="log-monitor-search">
   <div className="search-field"><Icon name="search" size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Поиск по строке лога…"/></div>
   <label className="checkbox-field"><input type="checkbox" checked={autoScroll} onChange={e=>setAutoScroll(e.target.checked)}/>Автопрокрутка</label>
  </div>
  <div className="logs log-monitor-view" role="log" ref={boxRef}>
   {filtered.length?filtered.map((line,i)=>{
    const lvl=detectLevel(line);
    return <div key={i} className={`log-row log-${lvl.toLowerCase()}`}>{line}</div>;
   }):<span>{activeLines.length?'Нет строк по выбранным фильтрам.':'Журнал пока пуст.'}<span className="ascii-cursor" aria-hidden="true">█</span></span>}
  </div>
  <div className="modal-footer">
   <span className="muted">Показано {filtered.length} из {activeLines.length}</span>
   <button type="button" className="button" onClick={onExport}><Icon name="download" size={16}/>Экспортировать отчёт</button>
  </div>
 </div>;
}
