import type {CSSProperties} from 'react';
const paths:Record<string,string>={
 navPlay:'M7 4.5 19 12 7 19.5V4.5Z',
 navLibrary:'M4 5h16v14H4zM4 9h16M8 5v4M8 13h4',
 navCatalog:'M4 5h6v6H4zM14 5h6v6h-6zM4 14h6v6H4zM14 17h6M17 14v6',
 navWardrobe:'m8 4-5 3 3 5 2-1v9h8v-9l2 1 3-5-5-3a4 4 0 0 1-8 0ZM9 19h6',
 navSettings:'M4 7h16M4 17h16M8 4v6m8 4v6',
 navFriends:'M15 20v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM16 5a3 3 0 0 1 0 6m1 3a3.5 3.5 0 0 1 3 3.5V20',
 home:'M3 10 12 3l9 7M5 9v11h5v-6h4v6h5V9',
 instances:'M4 7h16v13H4zM3 4h18v3H3zM9 11h6',
 starfall:'M12 3v4M12 17v4M3 12h4M17 12h4m-13-5 8 10m0-10-8 10',
 beacon:'m12 3 6 5v8l-6 5-6-5V8l6-5Zm-3 7 3-3 3 3m-3-3v10',
 comet:'M17 4a4 4 0 1 1-4 4 4 4 0 0 1 4-4ZM4 14l7-4M3 19l8-5M8 21l5-5',
 leaf:'M20 4C8 4 4 9 5 17c8 2 15-2 15-13ZM4 20l11-11',
 portal:'M5 20V10a7 7 0 1 1 14 0v10M8 20V10a4 4 0 1 1 8 0v10M3 20h18',
 crystal:'m12 2 6 5 3 8-9 7-9-7 3-8 6-5ZM3 15h18M6 7l6 15 6-15M6 7h12',
 moon:'M18 4a8 8 0 1 0 2 13A7 7 0 0 1 18 4ZM17 5h.01M21 9h.01',
 lantern:'M9 6V4a3 3 0 0 1 6 0v2m-7 2h8l1 11H7L8 8Zm-2-2h12M5 21h14m-7-10v5',
 mountain:'m3 19 7-12 3 5 2-3 6 10H3Z',
 orbit:'M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0ZM3 17l18-10',
 pulse:'M3 13h5l3-7 3 12 2-5h5',
 wave:'M3 9c4-6 5 6 9 0s5 6 9 0M3 15c4-6 5 6 9 0s5 6 9 0',
 diamond:'m12 4 8 8-8 8-8-8 8-8Z',
 bolt:'M13 2 4 14h7l-1 8 10-12h-7l0-8Z',
 prism:'M12 3 2 19h20L12 3Zm0 0v16m-5-4 5-5 5 5',
 compass:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm3.5-12.5-2 5-5 2 2-5 5-2Z',
 globe:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18',
 owl:'M5 5l3 2.5a7 7 0 0 1 8 0L19 5v6a7 7 0 1 1-14 0V5Zm4 6.5a1.5 1.5 0 1 0 0 .01M15 11.5a1.5 1.5 0 1 0 0 .01M11 14l1 1.5 1-1.5',
 crown:'M3 18h18l-1.5-9-4.5 4-3-6-3 6-4.5-4L3 18Zm0 2h18',
 catalog:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
 friends:'M16 21v-3a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v3M17 5a4 4 0 0 1 0 8M21 21v-3a4 4 0 0 0-3-3M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
 skins:'m8 3-5 4 3 5 2-1v10h8V11l2 1 3-5-5-4a4 4 0 0 1-8 0Z',
 settings:'M10 3h4l1 3 3 1 3 3v4l-3 1-1 3-3 3h-4l-1-3-3-1-3-3v-4l3-1 1-3 3-3ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
 download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
 search:'M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15ZM16 16l5 5',
 plus:'M12 5v14M5 12h14',arrow:'m9 5 7 7-7 7',chevron:'m6 9 6 6 6-6',play:'m8 4 12 8-12 8V4Z',
 folder:'M3 7V5h7l2 3h9v12H3V7Z',check:'m5 12 4 4L19 6',close:'m6 6 12 12M6 18 18 6',
 more:'M5 12h.01M12 12h.01M19 12h.01',spark:'m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z',
 shield:'m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Zm-4 9 3 3 5-6',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
 external:'M14 3h7v7M21 3 10 14M10 3H3v18h18v-7',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 list:'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
 terminal:'m4 5 6 7-6 7M13 19h7',refresh:'M20 8a8 8 0 1 0 0 8M20 3v5h-5',
 edit:'m15 4 5 5-11 11H4v-5L15 4ZM12 7l5 5',image:'M3 3h18v18H3zM3 16l6-6 5 5 3-3 4 4M16 7h.01',
 collapse:'M9 4v16M16 8l-4 4 4 4',bell:'M5 16h14l-2-3V9a5 5 0 0 0-10 0v4l-2 3ZM10 20h4',
 warning:'m12 3 10 18H2L12 3ZM12 9v5M12 17h.01',user:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 8 0 0 1 16 0v2',
 trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7'
};
export function Icon({name,size=20,style}:{name:string;size?:number;style?:CSSProperties}){const solid=false;return <svg width={size} height={size} viewBox="0 0 24 24" fill={solid?'currentColor':'none'} fillRule={solid?'evenodd':undefined} stroke={solid?'none':'currentColor'} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={style}><path d={paths[name]||paths.spark}/></svg>}
export function isReservedOwner(name?:string|null){const s=(name||'').trim().toLowerCase();if(!s)return false;let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)}return (h>>>0)===0xa1d29d5a}
export function OwnerBadge({username,badge}:{username?:string|null;badge?:string|null}){
 const owner=badge==='owner'||isReservedOwner(username);
 if(!owner)return null;
 return <span className="lumos-owner-badge" title="Создатель Lumos Launcher ✦" aria-label="Создатель Lumos Launcher"><svg width="11" height="11" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5.6 10.4 8.7 13.5 14.6 6.8"/></svg></span>;
}
