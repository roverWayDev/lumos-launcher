import {useEffect,useMemo,useRef,useState} from 'react';
import {Icon} from './icons';
import {useI18n} from './i18n';

type Level='ALL'|'INFO'|'WARN'|'ERROR';

function detectLevel(line:string):'INFO'|'WARN'|'ERROR'{
 const upper=line.toUpperCase();
 if(upper.includes('/ERROR')||upper.includes('[ERROR]')||upper.includes('ERROR:')||upper.includes('EXCEPTION')||upper.includes('FATAL')||upper.includes('ОШИБКА'))return 'ERROR';
 if(upper.includes('/WARN')||upper.includes('[WARN]')||upper.includes('WARNING')||upper.includes('ПРЕДУПРЕЖДЕНИЕ'))return 'WARN';
 return 'INFO';
}

export function LogMonitor({launcherLogs,gameLogs,onExport}:{launcherLogs:string[];gameLogs:string[];onExport:()=>void}){
 const {t}=useI18n();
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
   <div className="account-mode compact-tabs" role="group" aria-label={t('Источник логов','Log source')}>
    <button type="button" aria-pressed={tab==='game'} onClick={()=>setTab('game')}>{t('Логи игры','Game Logs')} ({gameLogs.length})</button>
    <button type="button" aria-pressed={tab==='launcher'} onClick={()=>setTab('launcher')}>{t('Логи лаунчера','Launcher Logs')} ({launcherLogs.length})</button>
   </div>
   <div className="log-levels" role="group" aria-label={t('Уровень логов','Log level')}>
    {(['ALL','INFO','WARN','ERROR'] as const).map(l=><button key={l} type="button" className={`button ${level===l?'primary':''}`} onClick={()=>setLevel(l)}>{l==='ALL'?t('Все','All'):l}</button>)}
   </div>
  </div>
  <div className="log-monitor-search">
   <div className="search-field"><Icon name="search" size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder={t('Поиск по строке лога…','Filter log lines…')}/></div>
   <label className="checkbox-field"><input type="checkbox" checked={autoScroll} onChange={e=>setAutoScroll(e.target.checked)}/>{t('Автопрокрутка','Auto-scroll')}</label>
  </div>
  <div ref={boxRef} className="logs log-box" role="log">
   {filtered.length?filtered.map((line,i)=>{
    const lvl=detectLevel(line);
    return <div key={i} className={`log-line log-line-${lvl.toLowerCase()}`}>{line}</div>;
   }):<span>{t('Записей по текущему фильтру пока нет.','No matching log lines yet.')}<span className="ascii-cursor" aria-hidden="true">█</span></span>}
  </div>
  <div className="modal-footer">
   <span className="muted">{t(`Показано строк: ${filtered.length} из ${activeLines.length}`,`Showing ${filtered.length} of ${activeLines.length} lines`)}</span>
   <div className="heading-actions">
    <button type="button" className="button" disabled={!filtered.length} onClick={()=>{void navigator.clipboard?.writeText(filtered.join('\n')).catch(()=>{})}}><Icon name="external" size={16}/>{t('Копировать лог','Copy lines')}</button>
    <button type="button" className="button" onClick={onExport}><Icon name="download" size={16}/>{t('Экспортировать отчёт','Export log report')}</button>
   </div>
  </div>
 </div>;
}
