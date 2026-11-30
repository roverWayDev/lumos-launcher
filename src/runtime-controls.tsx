import {useEffect,useState} from 'react';
import {api} from './api';
import {useI18n} from './i18n';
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
type GameOptions={fov:number;maxFps:number;guiScale:number;gamma:number;enableVsync:boolean;renderClouds:string;particles:number};

export function RuntimeControls({id,notify}:{id:string;notify:(s:string,e?:boolean)=>void}){
 const {t}=useI18n();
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
 const [opts,setOpts]=useState<GameOptions|null>(null);
 const [optsSaving,setOptsSaving]=useState(false);

 const load=async()=>{
  setLoadError('');
  try{
   const [d,snap,check,gameOpts]=await Promise.all([
    api<Runtime>('adaptive_settings',{id}),
    api<{settings:Record<string,string>}>('snapshot'),
    api<JavaCheck>('check_instance_java',{id}).catch(()=>null),
    api<GameOptions>('read_game_options',{id}).catch(()=>null),
   ]);
   setData(d);setMemory(d.currentMemoryMb);setDistance(d.currentRenderDistance);setIpv4(d.preferIpv4);setSaved(false);
   setJavaPath(snap.settings[`javaPath:${id}`]||'');
   setJvmPreset((snap.settings[`jvmPreset:${id}`] as 'default'|'aikar'|'zgc'|'shenandoah')||'default');
   setJvmArgs(snap.settings[`jvmArgs:${id}`]||'');
   if(check)setJavaCheck(check);
   if(gameOpts)setOpts(gameOpts);
   void api<JavaCandidate[]>('detect_java').then(setJavas).catch(()=>{});
  }catch(e){setLoadError(String(e));throw e}
 };

 useEffect(()=>{void load().catch(e=>notify(String(e),true))},[id]);

 if(!data)return <div className="runtime-editor">{loadError?<><p role="alert">{loadError}</p><button className="button" onClick={()=>void load().catch(e=>notify(String(e),true))}>{t('Повторить загрузку','Retry')}</button></>:<><span className="spinner"/> {t('Загружаем параметры запуска…','Loading launch settings…')}</>}</div>;
 const max=Math.min(32768,Math.floor(data.totalMb/256)*256);

 const saveJava=async(nextPath=javaPath,nextPreset=jvmPreset,nextArgs=jvmArgs)=>{
  setJavaSaving(true);
  try{
   await api('save_java_profile',{id,javaPath:nextPath,jvmPreset:nextPreset,jvmArgs:nextArgs});
   const check=await api<JavaCheck>('check_instance_java',{id});
   setJavaCheck(check);
   notify(check.warning?t(`Профиль Java сохранён с предупреждением: ${check.warning}`,`Java profile saved with warning: ${check.warning}`):t('Профиль Java и флаги JVM сохранены','Java profile & JVM flags saved'));
  }catch(e){notify(String(e),true)}
  finally{setJavaSaving(false)}
 };

 return <section className="runtime-editor health-card" id={'runtime-'+id}>
  <div className="runtime-heading">
   <div><h2>{t('Параметры этой сборки','Instance runtime settings')}</h2><p>{t('Приоритет: память сборки, затем глобальная настройка, затем автоматический подбор.','Priority: instance memory override, then global setting, then automatic sizing.')}</p></div>
   <span className="runtime-chip">{data.memorySource==='instance'?t('Память сборки','Instance memory'):data.memorySource==='global'?t('Глобальная память','Global memory'):t('Автоподбор памяти','Auto memory')}</span>
  </div>
  <form onChange={()=>setSaved(false)} onSubmit={e=>{e.preventDefault();setSaving(true);void api('save_runtime',{id,memoryMb:memory,renderDistance:distance,preferIpv4:ipv4}).then(()=>{setData(d=>d?{...d,currentMemoryMb:memory,memorySource:'instance'}:d);setSaved(true);notify(t('Параметры сохранены. Применятся при следующем запуске игры.','Settings saved. Applied on next game launch.'))}).catch(e=>notify(String(e),true)).finally(()=>setSaving(false))}}>
   <div className="runtime-fields">
    <label><span>{t('Память Java','Java memory')} <strong>{(memory/1024).toFixed(1)} {t('ГБ','GB')}</strong></span><input type="range" aria-label={t('Память сборки','Instance memory')} min={1024} max={max} step={256} value={memory} onChange={e=>setMemory(Number(e.target.value))}/><div className="runtime-number"><input type="number" aria-label={t('Память сборки в МБ','Instance memory in MB')} min={1024} max={32768} step={256} required value={memory} onChange={e=>setMemory(Number(e.target.value))}/><small>{t('МБ · рекомендация','MB · recommended')} {data.memoryMb} {t('МБ','MB')}</small></div></label>
    <label><span>{t('Дальность прорисовки','Render distance')} <strong>{distance} {t('чанков','chunks')}</strong></span><input type="range" aria-label={t('Дальность прорисовки','Render distance')} min={2} max={32} value={distance} onChange={e=>setDistance(Number(e.target.value))}/><div className="runtime-number"><input type="number" aria-label={t('Прорисовка в чанках','Render distance in chunks')} min={2} max={32} required value={distance} onChange={e=>setDistance(Number(e.target.value))}/><small>{t('Рекомендация','Recommended')} {data.renderDistance} {t('чанков','chunks')}</small></div></label>
   </div>
   {memory>data.totalMb-2048&&<p className="runtime-warning">{t('Для Windows и других программ останется мало памяти. Снизьте значение или закройте лишние приложения.','Very little RAM will remain for Windows and other apps. Lower this value or close background apps.')}</p>}
   {data.networkIssue&&<p className="runtime-warning" role="status">{data.networkIssue}</p>}
   <label className="runtime-ipv4"><input type="checkbox" checked={ipv4} onChange={e=>setIpv4(e.target.checked)}/><span>{t('Использовать IPv4 для Java','Prefer IPv4 for Java')}<small>{t('Использовать для Java только IPv4. Не изменяет настройки Windows и не заменяет проверку локального канала NIO.','Forces IPv4 stack inside Java only. Does not alter Windows settings or NIO local channel checks.')}</small></span></label>
   <div className="runtime-actions">
    <button className="button primary" type="submit" disabled={saving}><Icon name="check" size={16}/>{saving?t('Сохраняем…','Saving…'):t('Сохранить параметры','Save settings')}</button>
    <button className="button" type="button" onClick={()=>{setMemory(data.memoryMb);setDistance(data.renderDistance);setSaved(false)}}>{t('Подставить рекомендацию','Use recommended')}</button>
    {data.memorySource==='instance'&&<button className="button" type="button" disabled={saving} onClick={()=>{setSaving(true);void api('clear_memory_override',{id}).then(()=>load()).then(()=>notify(t('Память сборки будет использовать глобальное значение или автоподбор.','Instance will now use global or automatic memory.'))).catch(e=>notify(String(e),true)).finally(()=>setSaving(false))}}>{t('Использовать общую настройку','Use global setting')}</button>}
    <button className="button" type="button" disabled={saving} onClick={()=>{setSaving(true);void api<string>('test_java_network',{id}).then(m=>notify(m)).catch(e=>notify(String(e),true)).finally(()=>setSaving(false))}}>{t('Проверить Java','Test Java')}</button>
    <button className="text-button" type="button" onClick={()=>void load().catch(e=>notify(String(e),true))}>{t('Отменить изменения','Revert changes')}</button>
    {saved&&<span role="status">{t('Сохранено','Saved')}</span>}
   </div>
  </form>

  <div className="detail-section java-profile-section">
   <h3>{t('Профиль Java и аргументы JVM','Java profile & JVM arguments')}</h3>
   <div className="java-profile-grid">
    <label className="field">{t('Найденные JDK','Detected JDKs')}
     <select value={javas.some(j=>j.path===javaPath)?javaPath:''} onChange={e=>setJavaPath(e.target.value)}>
      <option value="">{t(`Автоподбор под версию Minecraft (${javaCheck?`нужна Java ${javaCheck.requiredMajor}`:'авто'})`,`Auto-select for Minecraft (${javaCheck?`needs Java ${javaCheck.requiredMajor}`:'auto'})`)}</option>
      {javas.map((j,i)=><option key={i} value={j.path}>Java {j.major} · {j.path}</option>)}
     </select>
    </label>
    <label className="field">{t('Путь к java.exe (для этой сборки)','Path to java.exe (instance override)')}
     <input value={javaPath} onChange={e=>setJavaPath(e.target.value)} placeholder={t('Пусто — автоподбор / глобальная Java','Empty — auto / global Java')}/>
    </label>
    <label className="field">{t('Пресет флагов GC','GC flag preset')}
     <select value={jvmPreset} onChange={e=>setJvmPreset(e.target.value as 'default'|'aikar'|'zgc'|'shenandoah')}>
      <option value="default">{t('Стандартные флаги','Standard flags')}</option>
      <option value="aikar">{t('Aikar (G1GC для модов)','Aikar (G1GC for modpacks)')}</option>
      <option value="zgc">{t('ZGC (низкие задержки)','ZGC (low latency)')}</option>
      <option value="shenandoah">Shenandoah GC</option>
     </select>
    </label>
    <label className="field">{t('Дополнительные флаги JVM','Extra JVM flags')}
     <input value={jvmArgs} onChange={e=>setJvmArgs(e.target.value)} placeholder={t('Например, -XX:+UseStringDeduplication','e.g. -XX:+UseStringDeduplication')}/>
    </label>
   </div>
   {javaCheck?.warning&&<p className="runtime-warning" role="alert">{javaCheck.warning}</p>}
   <div className="runtime-actions">
    <button className="button" type="button" disabled={javaSaving} onClick={()=>void saveJava()}><Icon name="check" size={16}/>{javaSaving?t('Сохраняем…','Saving…'):t('Сохранить профиль Java','Save Java profile')}</button>
    {javaPath&&<button className="text-button" type="button" disabled={javaSaving} onClick={()=>{setJavaPath('');void saveJava('',jvmPreset,jvmArgs)}}>{t('Сбросить на автоподбор','Reset to auto-select')}</button>}
   </div>
  </div>
  {opts&&<details className="detail-section options-editor-disclosure">
   <summary>{t('Графика и параметры игры (options.txt)','Game video & options.txt preset')}</summary>
   <div className="java-profile-grid">
    <label className="field">FOV ({opts.fov}°)
     <input type="range" min={30} max={110} step={1} value={opts.fov} onChange={e=>setOpts(o=>o?{...o,fov:Number(e.target.value)}:o)}/>
    </label>
    <label className="field">{t('Лимит FPS','Max FPS')} ({opts.maxFps===260?t('Без лимита','Unlimited'):opts.maxFps})
     <input type="range" min={30} max={260} step={10} value={opts.maxFps} onChange={e=>setOpts(o=>o?{...o,maxFps:Number(e.target.value)}:o)}/>
    </label>
    <label className="field">{t('Масштаб GUI','GUI Scale')}
     <select value={opts.guiScale} onChange={e=>setOpts(o=>o?{...o,guiScale:Number(e.target.value)}:o)}>
      <option value={0}>{t('Авто','Auto')}</option><option value={1}>1</option><option value={2}>2</option><option value={3}>3</option><option value={4}>4</option>
     </select>
    </label>
    <label className="field">{t('Яркость (Gamma)','Brightness (Gamma)')} ({Math.round(opts.gamma*100)}%)
     <input type="range" min={0} max={5} step={0.1} value={opts.gamma} onChange={e=>setOpts(o=>o?{...o,gamma:Number(e.target.value)}:o)}/>
    </label>
    <label className="field">{t('Облака','Clouds')}
     <select value={opts.renderClouds} onChange={e=>setOpts(o=>o?{...o,renderClouds:e.target.value}:o)}>
      <option value="true">{t('Красиво (Fancy)','Fancy')}</option><option value="fast">{t('Быстро (Fast)','Fast')}</option><option value="false">{t('Выкл','Off')}</option>
     </select>
    </label>
    <label className="field">{t('Частицы','Particles')}
     <select value={opts.particles} onChange={e=>setOpts(o=>o?{...o,particles:Number(e.target.value)}:o)}>
      <option value={0}>{t('Все','All')}</option><option value={1}>{t('Меньше','Decreased')}</option><option value={2}>{t('Минимум','Minimal')}</option>
     </select>
    </label>
   </div>
   <label className="checkbox-field"><input type="checkbox" checked={opts.enableVsync} onChange={e=>setOpts(o=>o?{...o,enableVsync:e.target.checked}:o)}/>{t('Вертикальная синхронизация (VSync)','Enable VSync')}</label>
   <div className="runtime-actions">
    <button type="button" className="button" disabled={optsSaving} onClick={()=>{
     if(!opts)return;setOptsSaving(true);
     void api('save_game_options',{id,...opts}).then(()=>notify(t('Настройки options.txt сохранены','Saved to options.txt'))).catch(e=>notify(String(e),true)).finally(()=>setOptsSaving(false));
    }}><Icon name="check" size={16}/>{optsSaving?t('Сохраняем…','Saving…'):t('Сохранить options.txt','Save options.txt')}</button>
   </div>
  </details>}
  <p className="form-hint">{t('Закройте игру перед сохранением. Предыдущий options.txt сохраняется в резервную папку.','Close the game before saving. Your previous options.txt is backed up automatically.')}</p>
 </section>;
}
