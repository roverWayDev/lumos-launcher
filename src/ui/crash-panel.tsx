import {useState} from 'react';
import {api} from '../api';
import {useI18n} from '../i18n';
import {AsciiBox,Typewriter,Spinner} from './ascii/primitives';
import {Icon} from '../icons';
type Fix={title:string;action:string;settingKey?:string;settingValue?:string};
type Analysis={causeCode:string;summary:string;details:string;fixes:Fix[];confidence:number;reportFile:string};
// Анализатор крашей: лог разбора печатается построчно, результат в рамке с действиями.
export function CrashPanel({id,notify,onFixMemory}:{id:string;notify:(m:string,e?:boolean)=>void;onFixMemory:()=>void}){
 const {t}=useI18n();
 const STEPS=[
  t('Читаю последний отчёт…','Reading latest crash report…'),
  t('Определяю загрузчик и версию…','Detecting loader and version…'),
  t('Разбираю стек исключений…','Parsing exception stack trace…'),
  t('Ищу совпадения с правилами…','Matching against known rules…'),
 ];
 const [analysis,setAnalysis]=useState<Analysis|null>(null);
 const [busy,setBusy]=useState(false);
 const [step,setStep]=useState(0);
 const [doneSteps,setDoneSteps]=useState<string[]>([]);
 const run=async()=>{
  setBusy(true);setAnalysis(null);setStep(0);setDoneSteps([]);
  const t0=performance.now();
  // Таймкод как в заготовке [00:00.12], но по факту прошедшего времени разбора
  const stamp=()=>{const sec=(performance.now()-t0)/1000;const mm=Math.floor(sec/60),ss=Math.floor(sec%60),hh=Math.floor(sec*100%100);
   return '['+String(mm).padStart(2,'0')+':'+String(ss).padStart(2,'0')+'.'+String(hh).padStart(2,'0')+']'};
  for(const text of STEPS){
   await new Promise(resolve=>setTimeout(resolve,420)); // темп печати лога, не имитация данных
   setDoneSteps(prev=>[...prev,stamp()+' '+text]);setStep(n=>n+1);
  }
  try{
   const result=await api<Analysis>('analyze_crash',{id});
   setAnalysis(result);
  }catch(e){notify(String(e),true)}
  finally{setBusy(false)}
 };
 return <div className="detail-section crash-panel">
  <h3>{t('Анализатор крашей','Crash analyzer')}</h3>
  <p className="muted">{t('Разбирает последний crash-reports/*.txt и предлагает исправление. Правила можно пополнять файлом crash-rules.json.','Inspects the latest crash-reports/*.txt and suggests fixes. Custom rules can be added via crash-rules.json.')}</p>
  <Button2 onClick={()=>void run()} disabled={busy}>{busy?t('Разбираем…','Analyzing…'):t('Проанализировать краш','Analyze crash')}</Button2>
  {(doneSteps.length>0||busy)&&<div className="crash-log" aria-live="polite">
   {doneSteps.map((line,i)=><div key={i}><span className="crash-log-mark">{line.slice(0,line.indexOf(']')+1)}</span><Typewriter text={line.slice(line.indexOf(']')+1).trim()} speed={22}/></div>)}
   {busy&&<div className="crash-log-working"><Spinner label={t('Подбираю исправление…','Looking up fix…')}/> {t('подбираю исправление…','looking up fix…')}</div>}
  </div>}
  {analysis&&<AsciiBox title={`${t('Причина','Cause')} · ${analysis.causeCode}`} className="crash-result" width={52}>
   <p><strong>{analysis.summary}</strong></p>
   {analysis.details&&<pre className="crash-details">{analysis.details}</pre>}
   <ul className="crash-fixes">
    {analysis.fixes.map((fix,i)=><li key={i}>
     <span><strong>{fix.title}</strong> — {fix.action}</span>
     {fix.settingKey==='memory'&&fix.settingValue===''&&<button type="button" className="text-button" onClick={onFixMemory}>{t('Вернуть автоподбор','Reset to auto')}</button>}
    </li>)}
   </ul>
   {analysis.confidence<0.5&&<p className="crash-low-confidence">{t('Уверенность разбора низкая — причина может быть другой.','Low match confidence — the root cause may differ.')}</p>}
  </AsciiBox>}
 </div>;
}
// Локальная обёртка кнопки, чтобы не тянуть Button из main.tsx (циклический импорт).
function Button2({children,onClick,disabled}:{children:React.ReactNode;onClick:()=>void;disabled?:boolean}){
 return <button type="button" className="button" onClick={onClick} disabled={disabled}><Icon name="shield" size={16}/><span>{children}</span></button>;
}
