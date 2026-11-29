import {useEffect,useRef,useState} from 'react';
import {ThemeGallery} from './visual-themes';
import {api,type AsciiConfigDto} from './api';
import {Icon} from './icons';
import {exportThemeCode,parseThemeCode,type ThemeBundle} from './theme-share';
export const wallpapers=[
 {id:'builtin:horizon-night',name:'Звёздный горизонт',url:'/art/lumos-horizon-night.webp'},
 {id:'builtin:horizon-day',name:'Светлое озеро',url:'/art/lumos-horizon-day.webp'},
 {id:'builtin:night-v2',name:'Ночная тишина',url:'/art/lumos-night-v2.png'},
 {id:'builtin:day-v2',name:'Серебряный горизонт',url:'/art/lumos-day-v2.png'},
 {id:'builtin:north-star',name:'Полярная звезда',url:'/art/lumos-north-star.png'},
 {id:'builtin:eclipse',name:'Затмение',url:'/art/lumos-eclipse.png'},
 {id:'builtin:silver-lake',name:'Серебряное озеро',url:'/art/lumos-silver-lake.png'},
 {id:'builtin:mist',name:'Туманный рассвет',url:'/art/lumos-mist.png'},
];
function CustomizationRange({label,value,min,max,step,suffix,onSave}:{label:string;value:number;min:number;max:number;step:number;suffix:string;onSave:(value:number)=>Promise<void>}){
 const [draft,setDraft]=useState(value),timer=useRef<ReturnType<typeof setTimeout>|null>(null),pending=useRef(value),save=useRef(onSave);save.current=onSave;
 useEffect(()=>{if(!timer.current)setDraft(value)},[value]);
 const commit=()=>{if(timer.current){clearTimeout(timer.current);timer.current=null;void save.current(pending.current)}};
 useEffect(()=>()=>{if(timer.current){clearTimeout(timer.current);void save.current(pending.current)}},[]);
 return <label className="custom-range"><span>{label}<strong>{draft}{suffix}</strong></span><input aria-label={label} type="range" min={min} max={max} step={step} value={draft} onChange={e=>{const next=Number(e.target.value);pending.current=next;setDraft(next);if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(()=>{timer.current=null;void save.current(next)},160)}} onPointerUp={commit} onBlur={commit}/></label>;
}
export function Customization({settings:s,save,notify,wallpaperUrl,section='appearance',ascii,saveAscii}:{section?:'appearance'|'fonts';wallpaperUrl:string;settings:Record<string,string>;save:(k:string,v:string)=>Promise<void>;notify:(m:string,e?:boolean)=>void;ascii?:AsciiConfigDto|null;saveAscii?:(next:AsciiConfigDto)=>Promise<void>}){
 const [resetConfirm,setResetConfirm]=useState(false),[resetting,setResetting]=useState(false);
 const [shareCode,setShareCode]=useState(''),[importInput,setImportInput]=useState(''),[preview,setPreview]=useState<ThemeBundle|null>(null),[shareError,setShareError]=useState(''),[applyingTheme,setApplyingTheme]=useState(false);
 const select=(key:string,label:string,values:string[][],fallback:string)=><label className="custom-field"><span>{label}</span><select aria-label={label} value={s[key]||fallback} onChange={e=>void save(key,e.target.value)}>{values.map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>;
 const range=(key:string,label:string,min:number,max:number,step:number,fallback:string,suffix:string)=><CustomizationRange key={key} label={label} value={Number(s[key]??fallback)} min={min} max={max} step={step} suffix={suffix} onSave={value=>save(key,String(value))}/>;
 if(section==='fonts')return <section className="customization"><h2>Шрифты и размеры</h2><p className="muted">Масштаб, плотность и форма элементов интерфейса.</p><div className="custom-grid">{select('font','Шрифт',[['Segoe UI','Segoe UI'],['Segoe UI Variable','Segoe UI Variable'],['Tahoma','Tahoma'],['Arial','Arial']],'Segoe UI')}{select('density','Плотность',[['comfortable','Комфортная'],['compact','Компактная']],'comfortable')}{select('buttonShape','Форма кнопок',[['stepped','Ступенчатая'],['rounded','Скруглённая'],['square','Прямая']],'stepped')}</div>{range('scale','Масштаб интерфейса',85,120,5,'100','%')}{range('radius','Скругление панелей',0,18,2,'10',' px')}<h3>Навигация</h3><div className="custom-grid">{select('navPosition','Расположение панели',[['left','Слева'],['right','Справа']],'left')}{select('navLabels','Подписи в панели',[['on','Показывать'],['off','Только иконки']],'off')}</div>{range('navWidth','Ширина панели с подписями',180,260,10,'222',' px')}</section>;
 return <section className="customization">
  <section className="wallpaper-studio">
   <div className="appearance-mode">
    <div><h3>Цветовой режим</h3><p className="muted">Изменения сразу видны в лаунчере.</p></div>
    <div className="mode-options" role="group" aria-label="Цветовой режим">
     {([['light','Светлый','☀'],['dark','Графит','◐'],['deep','Тёмный','☾']] as const).map(([id,label,symbol])=><button type="button" key={id} aria-pressed={(s.themeMode||'dark')===id} onClick={()=>void save('themeMode',id)}><span aria-hidden="true">{symbol}</span>{label}</button>)}
    </div>
   </div>
   <div className="wallpaper-preview" style={{borderRadius:Number(s.radius??10)}}>
    {wallpaperUrl&&<div className="wallpaper-preview-art" style={{backgroundImage:`url("${wallpaperUrl}")`,backgroundSize:s.backgroundFit||'cover',filter:`blur(${Number(s.backgroundBlur||0)}px)`,opacity:Number(s.backgroundOpacity??15)/100}}/>}
    <div className={`wallpaper-preview-layout ${s.navPosition==='right'?'preview-nav-right':''}`} style={{fontFamily:s.font||'Segoe UI',fontSize:`${Number(s.scale||100)*.14}px`}}>
     <span className="preview-rail" aria-hidden="true"><Icon name="play" size={17}/><Icon name="instances" size={17}/><Icon name="catalog" size={17}/></span>
     <div className="preview-copy"><span>Предпросмотр оформления</span><strong>Мои сборки</strong><span className="preview-play" style={{borderRadius:s.buttonShape==='square'?0:s.buttonShape==='rounded'?Number(s.radius??10):6}}><Icon name="play" size={14}/>Играть</span></div>
    </div>
   </div>
   <div className="wallpaper-choice">
    <div className="wallpaper-choice-heading"><h3>Встроенные обои</h3>{s.backgroundImage&&<button type="button" className="text-button" onClick={()=>void save('backgroundImage','')}>Без фона</button>}</div>
    <div className="wallpaper-grid">{wallpapers.map(item=><button type="button" key={item.id} aria-pressed={s.backgroundImage===item.id} onClick={()=>void save('backgroundImage',item.id)}><WallpaperThumb name={item.name} url={item.url}/><span>{item.name}</span>{s.backgroundImage===item.id&&<Icon name="check" size={16}/>}</button>)}</div>
   </div>
  </section>
  <details className="appearance-extra"><summary>Цвета интерфейса и кнопок</summary><div className="appearance-colors">
    <label className="custom-field"><span>Цвет фона интерфейса</span><input type="color" value={s.canvasColor||(s.themeMode==='light'?'#f0f1f3':'#101012')} onChange={e=>void save('canvasColor',e.target.value)}/></label>
    <div><button type="button" className="button" onClick={()=>void save('canvasColor','')}>Фон темы</button><p className="form-hint">Вернуть цвет фона выбранной темы.</p></div>
  </div></details><ThemeGallery value={s.visualTheme==='liquidmine'?'lumos':s.visualTheme||'lumos'} onChange={id=>void save('visualTheme',id)}/><details className="appearance-extra"><summary>Настроить цвет кнопок</summary><div className="custom-color-row"><div><h3>Цвет кнопок</h3><p>Независимо от обоев и выбранной темы</p></div><input type="color" aria-label="Цвет кнопок" value={s.buttonColor||s.accent||'#c5d8bc'} onChange={e=>void save('buttonColor',e.target.value)}/><button className="button" onClick={()=>void save('buttonColor','#ffffff')}>Белые</button><button className="button" onClick={()=>void save('buttonColor',s.accent||'#ffffff')}>По акценту</button></div></details><details className="appearance-extra"><summary>Свои обои, прозрачность и размытие</summary><div className="detail-section"><h3>Собственные обои</h3><p className="muted">PNG, JPEG или WebP до 12 МБ. Настройте размытие и видимость изображения.</p><div className="health-actions"><button className="button" onClick={()=>void api<string|null>('import_wallpaper').then(name=>{if(name)return save('backgroundImage',name)}).catch(e=>notify(String(e),true))}><Icon name="image" size={17}/>Выбрать картинку</button><button className="button" onClick={()=>void save('backgroundImage','')}>Убрать обои</button></div><p className="form-hint">Прозрачность панелей и стекло — в разделе «Эффекты и движение».</p>{select('backgroundFit','Заполнение',[['cover','Заполнить'],['contain','Вписать']],'cover')}{range('backgroundOpacity','Видимость изображения',0,60,5,'15','%')}{range('backgroundBlur','Размытие изображения',0,24,2,'0',' px')}</div></details>
  <details className="appearance-extra"><summary>Экспорт и импорт темы одной строкой</summary><div className="detail-section theme-share-box">
   <p className="muted">Поделитесь своим оформлением с друзьями или вставьте чужой код темы Lumos.</p>
   <div className="health-actions">
    <button type="button" className="button" onClick={()=>{void exportThemeCode(s,ascii).then(code=>{setShareCode(code);void navigator.clipboard.writeText(code).catch(()=>{});notify('Код темы сформирован и скопирован')}).catch(e=>notify(String(e),true))}}><Icon name="external" size={16}/>Экспортировать тему</button>
   </div>
   {shareCode&&<label className="field">Код вашей темы<textarea readOnly rows={2} value={shareCode} onFocus={e=>e.currentTarget.select()}/></label>}
   <label className="field">Вставить код темы для импорта<textarea rows={2} value={importInput} onChange={e=>{setImportInput(e.target.value);setPreview(null);setShareError('')}} placeholder="LUMOS1:..."/></label>
   <div className="health-actions">
    <button type="button" className="button" disabled={!importInput.trim()} onClick={()=>{setShareError('');void parseThemeCode(importInput).then(setPreview).catch(e=>setShareError(e instanceof Error?e.message:String(e)))}}>Предпросмотр темы</button>
   </div>
   {shareError&&<p className="inline-error" role="alert">{shareError}</p>}
   {preview&&<div className="theme-preview-card">
    <div className="theme-preview-swatches">
     <span style={{background:preview.settings.canvasColor||'#101012'}} title="Фон"/>
     <span style={{background:preview.settings.accent||'#c5d8bc'}} title="Акцент"/>
     <span style={{background:preview.settings.buttonColor||preview.settings.accent||'#c5d8bc'}} title="Кнопки"/>
    </div>
    <div className="theme-preview-meta">
     <strong>Тема: {preview.settings.visualTheme||'lumos'} · {preview.settings.themeMode||'dark'}</strong>
     <small>Шрифт: {preview.settings.font||'Segoe UI'} · ASCII: {preview.ascii?.scene||'по умолчанию'} · параметров: {Object.keys(preview.settings).length}</small>
    </div>
    <button type="button" className="button primary" disabled={applyingTheme} onClick={()=>{setApplyingTheme(true);void (async()=>{try{for(const [k,v] of Object.entries(preview.settings))await save(k,v);if(preview.ascii&&saveAscii&&ascii)await saveAscii({...ascii,...preview.ascii});setPreview(null);setImportInput('');notify('Тема применена')}catch(e){notify(String(e),true)}finally{setApplyingTheme(false)}})()}}>{applyingTheme?'Применяем…':'Применить тему'}</button>
   </div>}
  </div></details>
  <button className="button" onClick={()=>setResetConfirm(true)}>Сбросить оформление</button>
 {resetConfirm&&<div className="inline-confirm" role="group" aria-label="Подтверждение сброса оформления"><p>Сбросить тему, обои и параметры оформления?</p><button className="button" onClick={()=>setResetConfirm(false)}>Отмена</button><button className="button primary" disabled={resetting} onClick={()=>{setResetting(true);const section=document.querySelector('.customization');section?.classList.add('dissolve-out');setTimeout(()=>{void (async()=>{try{for(const[k,v]of Object.entries({visualTheme:'lumos',themeMode:'dark',font:'Segoe UI',density:'comfortable',buttonShape:'stepped',navPosition:'left',navLabels:'off',scale:'100',radius:'10',navWidth:'222',backgroundImage:'',buttonColor:'',canvasColor:'',surfaceStyle:'matte',motion:'on',motionLevel:'expressive',overlayBlur:'6',panelOpacity:'100',panelBlur:'0'}))await save(k,v);setResetConfirm(false);notify('Оформление сброшено')}catch(e){notify(String(e),true)}finally{setResetting(false);section?.classList.remove('dissolve-out')}})()},400)}}>{resetting?'Сбрасываем…':'Подтвердить сброс'}</button></div>}</section>
}


function WallpaperThumb({name,url}:{name:string;url:string}){
 const [failed,setFailed]=useState(false);
 return failed?<span className="wallpaper-placeholder"><Icon name="image" size={22}/>{name}</span>:<img src={url} alt="" decoding="async" onError={()=>setFailed(true)}/>;
}
