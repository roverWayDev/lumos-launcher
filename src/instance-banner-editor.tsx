import {useState} from 'react';
import {Icon} from './icons';
import {useI18n} from './i18n';

const PALETTES=['#c5d8bc','#c1ccd8','#d8bdc8','#e2c993','#ffffff'];

export function InstanceBannerEditor({asciiText,color,onSave,notify}:{asciiText:string;color:string;onSave:(asciiText:string,color:string)=>Promise<void>;notify:(m:string,e?:boolean)=>void}){
 const {t}=useI18n();
 const presets=[
  {id:'none',label:t('Без баннера','No banner'),art:''},
  {id:'star',label:t('✦ Звезда','✦ Star'),art:'  ·  ✦  ·\n✦ ──◈── ✦\n  ·  ✦  ·'},
  {id:'owl',label:t('(O,O) Сова','(O,O) Owl'),art:'  ,___,\n  (O,O)\n  (   )'},
  {id:'peaks',label:t('▲ Горы','▲ Peaks'),art:'   /\\  /\\\n  /  \\/  \\\n ──────────'},
  {id:'portal',label:t('◈ Портал','◈ Portal'),art:' ╭── ✦ ──╮\n │ ▒▒▒▒▒ │\n ╰── ✦ ──╯'}
 ];
 const [draft,setDraft]=useState(asciiText);
 const [tint,setTint]=useState(color||'#c5d8bc');
 const [saving,setSaving]=useState(false);

 const save=async(nextArt=draft,nextColor=tint)=>{
  setSaving(true);
  try{
   await onSave(nextArt,nextColor);
   notify(nextArt.trim()?t('ASCII-баннер сборки сохранён','Instance ASCII banner saved'):t('ASCII-баннер убран','ASCII banner cleared'));
  }catch(e){notify(String(e),true)}
  finally{setSaving(false)}
 };

 return <div className="ascii-banner-editor">
  <div className="java-presets" role="group" aria-label={t('Готовые ASCII-баннеры','ASCII banner presets')}>
   {presets.map(p=><button type="button" key={p.id} className={`button ${draft===p.art?'primary':''}`} onClick={()=>setDraft(p.art)}>{p.label}</button>)}
  </div>
  <label className="field">{t('Собственный ASCII-баннер (до 5 строк)','Custom ASCII banner (up to 5 lines)')}
   <textarea rows={3} maxLength={240} value={draft} onChange={e=>setDraft(e.target.value)} placeholder={t('Введите символы ASCII…','Type ASCII characters…')}/>
  </label>
  <div className="color-options" aria-label={t('Палитра баннера','Banner palette')}>
   {PALETTES.map(c=><button type="button" key={c} title={c} className={tint===c?'selected':''} style={{background:c}} onClick={()=>setTint(c)}>{tint===c&&<Icon name="check" size={14}/>}</button>)}
  </div>
  {draft.trim()&&<pre className="instance-ascii-banner" style={{color:tint}}>{draft}</pre>}
  <div className="health-actions">
   <button type="button" className="button primary" disabled={saving} onClick={()=>void save()}><Icon name="check" size={16}/>{saving?t('Сохраняем…','Saving…'):t('Сохранить баннер','Save Banner')}</button>
  </div>
 </div>;
}
