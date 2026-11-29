import type {CSSProperties} from 'react';
const rows=['home','instances','catalog','friends','skins','settings'];
export function NavigationArt({page,scene}:{page:string;scene:string}){const column=['winter','alpine'].includes(scene)?1:scene==='hogwarts'?2:0;const row=Math.max(0,rows.indexOf(page));return <span aria-hidden="true" className={`navigation-art theme-art-${scene}`} style={{backgroundPosition:`${column*50}% ${row*20}%`} as CSSProperties}/>}
