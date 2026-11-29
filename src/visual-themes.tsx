import type {CSSProperties} from 'react';
export const visualThemes=[
 {id:'lumos',name:'Lumos',note:'Графит',accent:'#ffffff',bg:'#0b0b0d',panel:'#18181c'},
 {id:'moon',name:'Moon',note:'Холодный тёмный',accent:'#ffffff',bg:'#08090c',panel:'#1c2028'},
 {id:'pulsar',name:'Pulsar',note:'Контрастный',accent:'#ffffff',bg:'#060607',panel:'#242429'},
 {id:'spongebob',name:'Тёплый',note:'Мягкий тёмный',accent:'#ffffff',bg:'#11100f',panel:'#25221e'},
];
export function ThemeGallery({value,onChange}:{value:string;onChange:(id:string)=>void}){
 return <section className="visual-theme-gallery"><h3>Темы Lumos</h3><p className="muted">Цвет поверхностей. Режим и обои настраиваются отдельно.</p>
 <div className="visual-theme-grid">{visualThemes.map(theme=><button type="button" aria-pressed={value===theme.id} key={theme.id} onClick={()=>onChange(theme.id)} style={{borderColor:value===theme.id?'var(--ink)':'var(--edge)',color:'var(--ink)',background:'var(--surface)'}}>
 <span className="theme-swatch" aria-hidden="true" style={{'--swatch-bg':theme.bg,'--swatch-panel':theme.panel} as CSSProperties}/>
 <strong>{theme.name}</strong><small>{theme.note}</small></button>)}</div></section>
}
