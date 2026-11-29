import {useEffect,useState} from 'react';
import {api} from './api';
import {Icon} from './icons';

type Runtime={
 networkIssue?:string;
 memoryMb:number;
 renderDistance:number;
 totalMb:number;
 availableMb:number;
 currentMemoryMb:number;
 memorySource?:'instance'|'global'|'automatic';
 currentRenderDistance:number;
 preferIpv4:boolean;
};
type JavaCandidate={path:string;major:number};
type JavaCheck={ok:boolean;configuredPath:string;detectedMajor:number|null;requiredMajor:number;warning:string|null};

export function RuntimeControls({id,notify}:{id:string;notify:(s:string,e?:boolean)=>void}){
 const [data,setData]=useState<Runtime|null>(null);
 const [memory,setMemory]=useState(4096);
 const [distance,setDistance]=useState(12);
 const [ipv4,setIpv4]=useState(false);
 const [saving,setSaving]=useState(false);
 const [saved,setSaved]=useState(false);
 const [loadError,setLoadError]=useState('');

 const [javas,setJavas]=useState<JavaCandidate[]>([]);
 const [javaPath,setJavaPath]=useState('');
 const [jvmPreset,setJvmPreset]=useState<'default'|'aikar'|'zgc'|'shenandoah'>('default');
 const [jvmArgs,setJvmArgs]=useState('');
 const [javaCheck,setJavaCheck]=useState<JavaCheck|null>(null);
 const [javaSaving,setJavaSaving]=useState(false);

 const load=async()=>{
  setLoadError('');
  try{
   const [d,snap,check]=await Promise.all([
    api<Runtime>('adaptive_settings',{id}),
    api<{settings:Record<string,string>}>('snapshot'),
    api<JavaCheck>('check_instance_java',{id}).catch(()=>null),
   ]);
   setData(d);setMemory(d.currentMemoryMb);setDistance(d.currentRenderDistance);setIpv4(d.preferIpv4);setSaved(false);
   setJavaPath(snap.settings[`javaPath:${id}`]||'');
   setJvmPreset((snap.settings[`jvmPreset:${id}`] as 'default'|'aikar'|'zgc'|'shenandoah')||'default');
   setJvmArgs(snap.settings[`jvmArgs:${id}`]||'');
   if(check)setJavaCheck(check);
   void api<JavaCandidate[]>('detect_java').then(setJavas).catch(()=>{});
  }catch(e){setLoadError(String(e));throw e}
 };

 useEffect(()=>{void load().catch(e=>notify(String(e),true))},[id]);

 if(!data)return <div className="runtime-editor">{loadError?<><p role="alert">{loadError}</p><button className="button" onClick={()=>void load().catch(e=>notify(String(e),true))}>Повторить загрузку</button></>:<><span className="spinner"/> Загружаем параметры запуска…</>}</div>;
 const max=Math.min(32768,Math.floor(data.totalMb/256)*256);

 const saveJava=async(nextPath=javaPath,nextPreset=jvmPreset,nextArgs=jvmArgs)=>{
  setJavaSaving(true);
  try{
   await api('save_java_profile',{id,javaPath:nextPath,jvmPreset:nextPreset,jvmArgs:nextArgs});
   const check=await api<JavaCheck>('check_instance_java',{id});
   setJavaCheck(check);
   notify(check.warning?`Профиль Java сохранён с предупреждением: ${check.warning}`:'Профиль Java и флаги JVM сохранены');
  }catch(e){notify(String(e),true)}
  finally{setJavaSaving(false)}
 };

 return <section className="runtime-editor health-card" id={'runtime-'+id}>
  <div className="runtime-heading">
   <div><h2>Параметры этой сборки</h2><p>Приоритет: память сборки, затем глобальная настройка, затем автоматический подбор.</p></div>
   <span className="runtime-chip">{data.memorySource==='instance'?'Память сборки':data.memorySource==='global'?'Глобальная память':'Автоподбор памяти'}</span>
  </div>
  <form onChange={()=>setSaved(false)} onSubmit={e=>{e.preventDefault();setSaving(true);void api('save_runtime',{id,memoryMb:memory,renderDistance:distance,preferIpv4:ipv4}).then(()=>{setData(d=>d?{...d,currentMemoryMb:memory,memorySource:'instance'}:d);setSaved(true);notify('Параметры сохранены. Применятся при следующем запуске игры.')}).catch(e=>notify(String(e),true)).finally(()=>setSaving(false))}}>
   <div className="runtime-fields">
    <label><span>Память Java <strong>{(memory/1024).toFixed(1)} ГБ</strong></span><input type="range" aria-label="Память сборки" min={1024} max={max} step={256} value={memory} onChange={e=>setMemory(Number(e.target.value))}/><div className="runtime-number"><input type="number" aria-label="Память сборки в МБ" min={1024} max={32768} step={256} required value={memory} onChange={e=>setMemory(Number(e.target.value))}/><small>МБ · рекомендация {data.memoryMb} МБ</small></div></label>
    <label><span>Дальность прорисовки <strong>{distance} чанков</strong></span><input type="range" aria-label="Дальность прорисовки" min={2} max={32} value={distance} onChange={e=>setDistance(Number(e.target.value))}/><div className="runtime-number"><input type="number" aria-label="Прорисовка в чанках" min={2} max={32} required value={distance} onChange={e=>setDistance(Number(e.target.value))}/><small>Рекомендация {data.renderDistance} чанков</small></div></label>
   </div>
   {memory>data.totalMb-2048&&<p className="runtime-warning">Для Windows и других программ останется мало памяти. Снизьте значение или закройте лишние приложения.</p>}
   {data.networkIssue&&<p className="runtime-warning" role="status">{data.networkIssue}</p>}
   <label className="runtime-ipv4"><input type="checkbox" checked={ipv4} onChange={e=>setIpv4(e.target.checked)}/><span>Использовать IPv4 для Java<small>Использовать для Java только IPv4. Не изменяет настройки Windows и не заменяет проверку локального канала NIO.</small></span></label>
   <div className="runtime-actions">
    <button className="button primary" type="submit" disabled={saving}><Icon name="check" size={16}/>{saving?'Сохраняем…':'Сохранить параметры'}</button>
    <button className="button" type="button" onClick={()=>{setMemory(data.memoryMb);setDistance(data.renderDistance);setSaved(false)}}>Подставить рекомендацию</button>
    {data.memorySource==='instance'&&<button className="button" type="button" disabled={saving} onClick={()=>{setSaving(true);void api('clear_memory_override',{id}).then(()=>load()).then(()=>notify('Память сборки будет использовать глобальное значение или автоподбор.')).catch(e=>notify(String(e),true)).finally(()=>setSaving(false))}}>Использовать общую настройку</button>}
    <button className="button" type="button" disabled={saving} onClick={()=>{setSaving(true);void api<string>('test_java_network',{id}).then(m=>notify(m)).catch(e=>notify(String(e),true)).finally(()=>setSaving(false))}}>Проверить Java</button>
    <button className="text-button" type="button" onClick={()=>void load().catch(e=>notify(String(e),true))}>Отменить изменения</button>
    {saved&&<span role="status">Сохранено</span>}
   </div>
  </form>

  <div className="detail-section java-profile-section">
   <h3>Профиль Java и аргументы JVM</h3>
   <div className="java-profile-grid">
    <label className="field">Найденные JDK
     <select value={javas.some(j=>j.path===javaPath)?javaPath:''} onChange={e=>setJavaPath(e.target.value)}>
      <option value="">Автоподбор под версию Minecraft ({javaCheck?`нужна Java ${javaCheck.requiredMajor}`:'авто'})</option>
      {javas.map((j,i)=><option key={i} value={j.path}>Java {j.major} · {j.path}</option>)}
     </select>
    </label>
    <label className="field">Путь к java.exe (для этой сборки)
     <input value={javaPath} onChange={e=>setJavaPath(e.target.value)} placeholder="Пусто — автоподбор / глобальная Java"/>
    </label>
    <label className="field">Пресет флагов GC
     <select value={jvmPreset} onChange={e=>setJvmPreset(e.target.value as 'default'|'aikar'|'zgc'|'shenandoah')}>
      <option value="default">Стандартные флаги</option>
      <option value="aikar">Aikar (G1GC для модов)</option>
      <option value="zgc">ZGC (низкие задержки)</option>
      <option value="shenandoah">Shenandoah GC</option>
     </select>
    </label>
    <label className="field">Дополнительные флаги JVM
     <input value={jvmArgs} onChange={e=>setJvmArgs(e.target.value)} placeholder="Например, -XX:+UseStringDeduplication"/>
    </label>
   </div>
   {javaCheck?.warning&&<p className="runtime-warning" role="alert">{javaCheck.warning}</p>}
   <div className="runtime-actions">
    <button className="button" type="button" disabled={javaSaving} onClick={()=>void saveJava()}><Icon name="check" size={16}/>{javaSaving?'Сохраняем…':'Сохранить профиль Java'}</button>
    {javaPath&&<button className="text-button" type="button" disabled={javaSaving} onClick={()=>{setJavaPath('');void saveJava('',jvmPreset,jvmArgs)}}>Сбросить на автоподбор</button>}
   </div>
  </div>
  <p className="form-hint">Закройте игру перед сохранением. Предыдущий options.txt сохраняется в резервную папку.</p>
 </section>;
}
