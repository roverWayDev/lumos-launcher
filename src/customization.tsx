import {useEffect,useRef,useState} from 'react';
import {ThemeGallery} from './visual-themes';
import {api,type AsciiConfigDto} from './api';
import {useI18n} from './i18n';
import {Icon} from './icons';
import {exportThemeCode,parseThemeCode,type ThemeBundle} from './theme-share';
export const wallpapers=[
 {id:'builtin:4k-dark-fjord',name:'Северный фьорд (4K)',en:'Nordic Fjord (4K)',url:'/art/lumos-4k-dark-fjord.jpg'},
 {id:'builtin:4k-dark-canyon',name:'Звёздный каньон (4K)',en:'Starry Canyon (4K)',url:'/art/lumos-4k-dark-canyon.jpg'},
 {id:'builtin:4k-light-river',name:'Золотая река (4K)',en:'Golden River (4K)',url:'/art/lumos-4k-light-river.jpg'},
 {id:'builtin:4k-light-coast',name:'Туманный берег (4K)',en:'Misty Coast (4K)',url:'/art/lumos-4k-light-coast.jpg'},
 {id:'builtin:horizon-night',name:'Звёздный горизонт',en:'Starlit Horizon',url:'/art/lumos-horizon-night.webp'},
 {id:'builtin:horizon-day',name:'Светлое озеро',en:'Clear Lake',url:'/art/lumos-horizon-day.webp'},
 {id:'builtin:night-v2',name:'Ночная тишина',en:'Night Stillness',url:'/art/lumos-night-v2.png'},
 {id:'builtin:day-v2',name:'Серебряный горизонт',en:'Silver Horizon',url:'/art/lumos-day-v2.png'},
 {id:'builtin:north-star',name:'Полярная звезда',en:'North Star',url:'/art/lumos-north-star.png'},
 {id:'builtin:eclipse',name:'Затмение',en:'Eclipse',url:'/art/lumos-eclipse.png'},
 {id:'builtin:silver-lake',name:'Серебряное озеро',en:'Silver Lake',url:'/art/lumos-silver-lake.png'},
 {id:'builtin:mist',name:'Туманный рассвет',en:'Misty Dawn',url:'/art/lumos-mist.png'},
 {id:'builtin:light-valley',name:'Светлая долина (HD)',en:'Bright Valley (HD)',url:'/art/lumos-light-valley.png'},
 {id:'builtin:light-mistlake',name:'Утренний туман (HD)',en:'Morning Mist (HD)',url:'/art/lumos-light-mistlake.png'},
 {id:'builtin:dark-moonlake',name:'Лунное озеро (HD)',en:'Moonlit Lake (HD)',url:'/art/lumos-dark-moonlake.png'},
 {id:'builtin:dark-alpine',name:'Звёздные Альпы (HD)',en:'Starry Alps (HD)',url:'/art/lumos-dark-alpine.png'},
 {id:'builtin:winter',name:'Зимний лес',en:'Winter Woods',url:'/art/winter.jpg'},
 {id:'builtin:alpine',name:'Горный хребет',en:'Alpine Ridge',url:'/art/alpine.jpg'},
];
function CustomizationRange({label,value,min,max,step,suffix,onSave}:{label:string;value:number;min:number;max:number;step:number;suffix:string;onSave:(value:number)=>Promise<void>}){
 const [draft,setDraft]=useState(value),timer=useRef<ReturnType<typeof setTimeout>|null>(null),pending=useRef(value),save=useRef(onSave);save.current=onSave;
 useEffect(()=>{if(!timer.current)setDraft(value)},[value]);
 const commit=()=>{if(timer.current){clearTimeout(timer.current);timer.current=null;void save.current(pending.current)}};
 useEffect(()=>()=>{if(timer.current){clearTimeout(timer.current);void save.current(pending.current)}},[]);
 return <label className="custom-range"><span>{label}<strong>{draft}{suffix}</strong></span><input aria-label={label} type="range" min={min} max={max} step={step} value={draft} onChange={e=>{const next=Number(e.target.value);pending.current=next;setDraft(next);if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(()=>{timer.current=null;void save.current(next)},160)}} onPointerUp={commit} onBlur={commit}/></label>;
}
export function Customization({settings:s,save,notify,wallpaperUrl,section='appearance',ascii,saveAscii}:{section?:'appearance'|'fonts';wallpaperUrl:string;settings:Record<string,string>;save:(k:string,v:string)=>Promise<void>;notify:(m:string,e?:boolean)=>void;ascii?:AsciiConfigDto|null;saveAscii?:(next:AsciiConfigDto)=>Promise<void>}){
 const {lang,t}=useI18n();
 const [resetConfirm,setResetConfirm]=useState(false),[resetting,setResetting]=useState(false);
 const [shareCode,setShareCode]=useState(''),[importInput,setImportInput]=useState(''),[preview,setPreview]=useState<ThemeBundle|null>(null),[shareError,setShareError]=useState(''),[applyingTheme,setApplyingTheme]=useState(false);
 const select=(key:string,label:string,values:string[][],fallback:string)=><label className="custom-field"><span>{label}</span><select aria-label={label} value={s[key]||fallback} onChange={e=>void save(key,e.target.value)}>{values.map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>;
 const range=(key:string,label:string,min:number,max:number,step:number,fallback:string,suffix:string)=><CustomizationRange key={key} label={label} value={Number(s[key]??fallback)} min={min} max={max} step={step} suffix={suffix} onSave={value=>save(key,String(value))}/>;
 if(section==='fonts')return <section className="customization"><h2>{t('Шрифты и размеры','Fonts & scale')}</h2><p className="muted">{t('Масштаб, плотность и форма элементов интерфейса.','UI scale, density, and button corner shape.')}</p><div className="custom-grid">{select('font',t('Шрифт','Font'),[['Segoe UI','Segoe UI'],['Segoe UI Variable','Segoe UI Variable'],['Inter, Segoe UI Variable, sans-serif','Inter (Modern)'],['JetBrains Mono, Cascadia Code, Consolas, monospace','JetBrains Mono'],['Minecraft, Cascadia Mono, Consolas, monospace',t('Minecraft / Пиксельный','Minecraft / Pixel')],['Cascadia Mono, Consolas, monospace','Cascadia Mono'],['Trebuchet MS','Trebuchet MS'],['Georgia, serif','Georgia (Serif)'],['Tahoma','Tahoma'],['Arial','Arial']],'Segoe UI')}{select('density',t('Плотность','Density'),[['comfortable',t('Комфортная','Comfortable')],['compact',t('Компактная','Compact')]],'comfortable')}{select('buttonShape',t('Форма кнопок','Button shape'),[['stepped',t('Ступенчатая','Stepped')],['rounded',t('Скруглённая','Rounded')],['square',t('Прямая','Square')]],'stepped')}</div>{range('scale',t('Масштаб интерфейса','UI scale'),85,120,5,'100','%')}{range('radius',t('Скругление панелей','Panel radius'),0,18,2,'10',' px')}<h3>{t('Навигация','Navigation')}</h3><div className="custom-grid">{select('navPosition',t('Расположение панели','Sidebar position'),[['left',t('Слева','Left')],['right',t('Справа','Right')]],'left')}{select('navLabels',t('Подписи в панели','Sidebar labels'),[['on',t('Показывать','Show')],['off',t('Только иконки','Icons only')]],'off')}</div>{range('navWidth',t('Ширина панели с подписями','Sidebar width with labels'),180,260,10,'222',' px')}</section>;
 return <section className="customization">
  <section className="wallpaper-studio">
   <div className="appearance-mode">
    <div><h3>{t('Цветовой режим','Color mode')}</h3><p className="muted">{t('Изменения сразу видны в лаунчере.','Changes apply across the launcher immediately.')}</p></div>
    <div className="mode-options" role="group" aria-label={t('Цветовой режим','Color mode')}>
     {([['light',t('Светлый','Light'),'☀'],['dark',t('Тёмный','Dark'),'☾']] as const).map(([id,label,symbol])=><button type="button" key={id} aria-pressed={(s.themeMode==='light'?'light':'dark')===id} onClick={()=>void save('themeMode',id)}><span aria-hidden="true">{symbol}</span>{label}</button>)}
    </div>
   </div>
   <div className="wallpaper-preview" style={{borderRadius:Number(s.radius??10)}}>
    {wallpaperUrl&&<div className="wallpaper-preview-art" style={{backgroundImage:`url("${wallpaperUrl}")`,backgroundSize:s.backgroundFit||'cover',filter:`blur(${Number(s.backgroundBlur||0)}px)`,opacity:Number(s.backgroundOpacity??15)/100}}/>}
    <div className={`wallpaper-preview-layout ${s.navPosition==='right'?'preview-nav-right':''}`} style={{fontFamily:s.font||'Segoe UI',fontSize:`${Number(s.scale||100)*.14}px`}}>
     <span className="preview-rail" aria-hidden="true"><Icon name="play" size={17}/><Icon name="instances" size={17}/><Icon name="catalog" size={17}/></span>
     <div className="preview-copy"><span>{t('Предпросмотр оформления','Theme preview')}</span><strong>{t('Мои сборки','My instances')}</strong><span className="preview-play" style={{borderRadius:s.buttonShape==='square'?0:s.buttonShape==='rounded'?Number(s.radius??10):6}}><Icon name="play" size={14}/>{t('Играть','Play')}</span></div>
    </div>
   </div>
   <div className="wallpaper-choice">
    <div className="wallpaper-choice-heading"><h3>{t('Встроенные обои','Built-in wallpapers')}</h3>{s.backgroundImage&&<button type="button" className="text-button" onClick={()=>void save('backgroundImage','')}>{t('Без фона','No wallpaper')}</button>}</div>
    <div className="wallpaper-grid">{wallpapers.map(item=><button type="button" key={item.id} aria-pressed={s.backgroundImage===item.id} onClick={()=>void save('backgroundImage',item.id)}><WallpaperThumb name={lang==='en'?item.en:item.name} url={item.url}/><span>{lang==='en'?item.en:item.name}</span>{s.backgroundImage===item.id&&<Icon name="check" size={16}/>}</button>)}</div>
   </div>
  </section>
  <details className="appearance-extra"><summary>{t('Цвета интерфейса и кнопок','Canvas & button colors')}</summary><div className="appearance-colors">
    <label className="custom-field"><span>{t('Цвет фона интерфейса','Canvas background color')}</span><input type="color" value={s.canvasColor||(s.themeMode==='light'?'#f0f1f3':'#101012')} onChange={e=>void save('canvasColor',e.target.value)}/></label>
    <div><button type="button" className="button" onClick={()=>void save('canvasColor','')}>{t('Фон темы','Theme default')}</button><p className="form-hint">{t('Вернуть цвет фона выбранной темы.','Restore the selected theme background color.')}</p></div>
  </div></details><ThemeGallery value={s.visualTheme==='liquidmine'?'lumos':s.visualTheme||'lumos'} onChange={id=>void save('visualTheme',id)}/><details className="appearance-extra"><summary>{t('Настроить цвет кнопок','Customize button color')}</summary><div className="custom-color-row"><div><h3>{t('Цвет кнопок','Button color')}</h3><p>{t('Независимо от обоев и выбранной темы','Independent from wallpapers and visual theme')}</p></div><input type="color" aria-label={t('Цвет кнопок','Button color')} value={s.buttonColor||s.accent||'#c5d8bc'} onChange={e=>void save('buttonColor',e.target.value)}/><button className="button" onClick={()=>void save('buttonColor','#ffffff')}>{t('Белые','White')}</button><button className="button" onClick={()=>void save('buttonColor',s.accent||'#ffffff')}>{t('По акценту','Match accent')}</button></div></details><details className="appearance-extra"><summary>{t('Свои обои, прозрачность и размытие','Custom wallpaper, opacity & blur')}</summary><div className="detail-section"><h3>{t('Собственные обои','Custom wallpaper')}</h3><p className="muted">{t('PNG, JPEG или WebP до 50 МБ (подходит для 4K/8K). Настройте размытие и видимость изображения.','PNG, JPEG, or WebP up to 50 MB (supports 4K/8K). Adjust blur and opacity below.')}</p><div className="health-actions"><button className="button" onClick={()=>void api<string|null>('import_wallpaper').then(name=>{if(name)return save('backgroundImage',name)}).catch(e=>notify(String(e),true))}><Icon name="image" size={17}/>{t('Выбрать картинку','Choose image')}</button><button className="button" onClick={()=>void save('backgroundImage','')}>{t('Убрать обои','Clear wallpaper')}</button></div><p className="form-hint">{t('Прозрачность панелей и стекло — в разделе «Эффекты и движение».','Panel opacity and glass blur live under Effects & Motion.')}</p>{select('backgroundFit',t('Заполнение','Image fit'),[['cover',t('Заполнить','Cover')],['contain',t('Вписать','Contain')]],'cover')}{range('backgroundOpacity',t('Видимость изображения','Wallpaper opacity'),0,60,5,'15','%')}{range('backgroundDim',t('Затемнение фона (Dim)','Background dim'),0,80,5,'25','%')}{range('backgroundBlur',t('Размытие изображения','Wallpaper blur'),0,24,2,'0',' px')}</div></details>
  <details className="appearance-extra"><summary>{t('Экспорт и импорт темы одной строкой','Share or import theme code')}</summary><div className="detail-section theme-share-box">
   <p className="muted">{t('Поделитесь своим оформлением с друзьями или вставьте чужой код темы Lumos.','Share your theme setup with friends or paste someone else’s Lumos theme code.')}</p>
   <div className="health-actions">
    <button type="button" className="button" onClick={()=>{void exportThemeCode(s,ascii).then(code=>{setShareCode(code);void navigator.clipboard.writeText(code).catch(()=>{});notify(t('Код темы сформирован и скопирован','Theme code generated and copied'))}).catch(e=>notify(String(e),true))}}><Icon name="external" size={16}/>{t('Экспортировать тему','Export theme')}</button>
   </div>
   {shareCode&&<label className="field">{t('Код вашей темы','Your theme code')}<textarea readOnly rows={2} value={shareCode} onFocus={e=>e.currentTarget.select()}/></label>}
   <label className="field">{t('Вставить код темы для импорта','Paste theme code to import')}<textarea rows={2} value={importInput} onChange={e=>{setImportInput(e.target.value);setPreview(null);setShareError('')}} placeholder="LUMOS1:..."/></label>
   <div className="health-actions">
    <button type="button" className="button" disabled={!importInput.trim()} onClick={()=>{setShareError('');void parseThemeCode(importInput).then(setPreview).catch(e=>setShareError(e instanceof Error?e.message:String(e)))}}>{t('Предпросмотр темы','Preview theme')}</button>
   </div>
   {shareError&&<p className="inline-error" role="alert">{shareError}</p>}
   {preview&&<div className="theme-preview-card">
    <div className="theme-preview-swatches">
     <span style={{background:preview.settings.canvasColor||'#101012'}} title={t('Фон','Background')}/>
     <span style={{background:preview.settings.accent||'#c5d8bc'}} title={t('Акцент','Accent')}/>
     <span style={{background:preview.settings.buttonColor||preview.settings.accent||'#c5d8bc'}} title={t('Кнопки','Buttons')}/>
    </div>
    <div className="theme-preview-meta">
     <strong>{t('Тема:','Theme:')} {preview.settings.visualTheme||'lumos'} · {preview.settings.themeMode||'dark'}</strong>
     <small>{t('Шрифт:','Font:')} {preview.settings.font||'Segoe UI'} · ASCII: {preview.ascii?.scene||t('по умолчанию','default')} · {t('параметров:','keys:')} {Object.keys(preview.settings).length}</small>
    </div>
    <button type="button" className="button primary" disabled={applyingTheme} onClick={()=>{setApplyingTheme(true);void (async()=>{try{for(const [k,v] of Object.entries(preview.settings))await save(k,v);if(preview.ascii&&saveAscii&&ascii)await saveAscii({...ascii,...preview.ascii});setPreview(null);setImportInput('');notify(t('Тема применена','Theme applied'))}catch(e){notify(String(e),true)}finally{setApplyingTheme(false)}})()}}>{applyingTheme?t('Применяем…','Applying…'):t('Применить тему','Apply theme')}</button>
   </div>}
  </div></details>
  <button className="button" onClick={()=>setResetConfirm(true)}>{t('Сбросить оформление','Reset appearance')}</button>
 {resetConfirm&&<div className="inline-confirm" role="group" aria-label={t('Подтверждение сброса оформления','Confirm appearance reset')}><p>{t('Сбросить тему, обои и параметры оформления?','Reset visual theme, wallpaper, and layout settings?')}</p><button className="button" onClick={()=>setResetConfirm(false)}>{t('Отмена','Cancel')}</button><button className="button primary" disabled={resetting} onClick={()=>{setResetting(true);const section=document.querySelector('.customization');section?.classList.add('dissolve-out');setTimeout(()=>{void (async()=>{try{for(const[k,v]of Object.entries({visualTheme:'lumos',themeMode:'dark',font:'Segoe UI',density:'comfortable',buttonShape:'stepped',navPosition:'left',navLabels:'off',scale:'100',radius:'10',navWidth:'222',backgroundImage:'',buttonColor:'',canvasColor:'',surfaceStyle:'matte',motion:'on',motionLevel:'expressive',overlayBlur:'6',panelOpacity:'100',panelBlur:'0'}))await save(k,v);setResetConfirm(false);notify(t('Оформление сброшено','Appearance reset'))}catch(e){notify(String(e),true)}finally{setResetting(false);section?.classList.remove('dissolve-out')}})()},400)}}>{resetting?t('Сбрасываем…','Resetting…'):t('Подтвердить сброс','Confirm reset')}</button></div>}</section>
}


function WallpaperThumb({name,url}:{name:string;url:string}){
 const [failed,setFailed]=useState(false);
 return failed?<span className="wallpaper-placeholder"><Icon name="image" size={22}/>{name}</span>:<img src={url} alt="" decoding="async" onError={()=>setFailed(true)}/>;
}
