import {useState} from 'react';
import {Icon} from './icons';

const PRESET_BANNERS:{id:string;label:string;art:string}[]=[
 {id:'none',label:'Без баннера',art:''},
 {id:'star',label:'✦ Звезда',art:'  ·  ✦  ·\n✦ ──◈── ✦\n  ·  ✦  ·'},
 {id:'owl',label:'(O,O) Сова',art:'  ,___,\n  (O,O)\n  (   )'},
 {id:'peaks',label:'▲ Горы',art:'   /\\  /\\\n  /  \\/  \\\n ──────────'},
 {id:'portal',label:'◈ Портал',art:' ╭── ✦ ──╮\n │ ▒▒▒▒▒ │\n ╰── ✦ ──╯'}
];

const PALETTES=['#c5d8bc','#c1ccd8','#d8bdc8','#e2c993','#ffffff'];

export function InstanceBannerEditor({asciiText,color,onSave,notify}:{asciiText:string;color:string;onSave:(asciiText:string,color:string)=>Promise<void>;notify:(m:string,e?:boolean)=>void}){
 const [draft,setDraft]=useState(asciiText);
 const [tint,setTint]=useState(color||'#c5d8bc');
 const [saving,setSaving]=useState(false);

 const save=async(nextArt=draft,nextColor=tint)=>{
  setSaving(true);
  try{
   await onSave(nextArt,nextColor);
   notify(nextArt.trim()?'ASCII-баннер сборки сохранён':'ASCII-баннер убран');
  }catch(e){notify(String(e),true)}
  finally{setSaving(false)}
 };

 return <div className="ascii-banner-editor">
  <div className="java-presets" role="group" aria-label="Готовые ASCII-баннеры">
   {PRESET_BANNERS.map(p=><button type="button" key={p.id} className={`button ${draft===p.art?'primary':''}`} onClick={()=>setDraft(p.art)}>{p.label}</button>)}
  </div>
  <label className="field">Собственный ASCII-баннер (до 5 строк)
   <textarea rows={3} maxLength={240} value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Введите символы ASCII…"/>
  </label>
  <div className="color-options" aria-label="Палитра баннера">
   {PALETTES.map(c=><button type="button" key={c} title={c} className={tint===c?'selected':''} style={{background:c}} onClick={()=>setTint(c)}>{tint===c&&<Icon name="check" size={14}/>}</button>)}
  </div>
  {draft.trim()&&<pre className="instance-ascii-banner" style={{color:tint}}>{draft}</pre>}
  <div className="health-actions">
   <button type="button" className="button primary" disabled={saving} onClick={()=>void save()}><Icon name="check" size={16}/>{saving?'Сохраняем…':'Сохранить баннер'}</button>
  </div>
 </div>;
}
