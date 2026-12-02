import React from 'react';

export type StateArtName=
 |'welcome'
 |'wave'
 |'inspect'
 |'repair'
 |'tray'
 |'empty-pack'
 |'download'
 |'warning'
 |'memory'
 |'verified'
 |'mods'
 |'share'
 |'java'
 |'storage';

/**
 * Monochrome + accent vector illustrations matching Lumos Launcher's dark/light glass aesthetic.
 * Replaces the legacy 3D glossy sticker pack with crisp, theme-aware SVG art.
 */
export function StateArt({name,className=''}:{name:StateArtName;className?:string}){
 const cls=`lumos-state-art ${className}`.trim();
 switch(name){
  case 'welcome':
   return <svg className={cls} viewBox="0 0 96 96" fill="none" aria-hidden="true">
    <rect x="8" y="8" width="80" height="80" rx="22" className="lsa-card"/>
    <path d="M48 16L50.8 23.2L58 26L50.8 28.8L48 36L45.2 28.8L38 26L45.2 23.2Z" className="lsa-accent-fill"/>
    <path d="M28 48C28 36.954 36.954 28 48 28C59.046 28 68 36.954 68 48V64C68 68.418 64.418 72 60 72H36C31.582 72 28 68.418 28 64V48Z" className="lsa-surface"/>
    <circle cx="39" cy="48" r="6" className="lsa-accent-ring"/>
    <circle cx="57" cy="48" r="6" className="lsa-accent-ring"/>
    <circle cx="39" cy="48" r="2" className="lsa-ink-fill"/>
    <circle cx="57" cy="48" r="2" className="lsa-ink-fill"/>
    <path d="M45 55L48 59L51 55" className="lsa-stroke" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M24 38L33 41M72 38L63 41" className="lsa-muted-stroke" strokeLinecap="round"/>
    <circle cx="24" cy="24" r="1.5" className="lsa-accent-fill"/>
    <circle cx="72" cy="26" r="1.5" className="lsa-muted-fill"/>
   </svg>;

  case 'wave':
   return <svg className={cls} viewBox="0 0 96 96" fill="none" aria-hidden="true">
    <rect x="8" y="8" width="80" height="80" rx="22" className="lsa-card"/>
    <rect x="20" y="24" width="40" height="26" rx="9" className="lsa-surface"/>
    <path d="M28 50L24 58L35 50" className="lsa-surface"/>
    <circle cx="33" cy="37" r="2.2" className="lsa-accent-fill"/>
    <circle cx="40" cy="37" r="2.2" className="lsa-accent-fill"/>
    <circle cx="47" cy="37" r="2.2" className="lsa-accent-fill"/>
    <rect x="38" y="44" width="38" height="24" rx="9" className="lsa-surface-alt"/>
    <path d="M46 54H68M46 60H60" className="lsa-stroke" strokeLinecap="round"/>
    <path d="M72 20L73.6 24.4L78 26L73.6 27.6L72 32L70.4 27.6L66 26L70.4 24.4Z" className="lsa-accent-fill"/>
   </svg>;

  case 'inspect':
   return <svg className={cls} viewBox="0 0 96 96" fill="none" aria-hidden="true">
    <rect x="8" y="8" width="80" height="80" rx="22" className="lsa-card"/>
    <circle cx="44" cy="44" r="18" className="lsa-surface"/>
    <circle cx="44" cy="44" r="18" className="lsa-accent-ring"/>
    <path d="M57 57L71 71" className="lsa-stroke-thick" strokeLinecap="round"/>
    <path d="M44 35L45.8 40.2L51 42L45.8 43.8L44 49L42.2 43.8L37 42L42.2 40.2Z" className="lsa-accent-fill"/>
    <path d="M24 26H32M24 70H38" className="lsa-muted-stroke" strokeLinecap="round"/>
   </svg>;

  case 'repair':
   return <svg className={cls} viewBox="0 0 96 96" fill="none" aria-hidden="true">
    <rect x="8" y="8" width="80" height="80" rx="22" className="lsa-card"/>
    <path d="M48 18L72 28V46C72 61 61.5 72.5 48 77C34.5 72.5 24 61 24 46V28L48 18Z" className="lsa-surface"/>
    <path d="M34 48H41L45 38L51 56L55 46H62" className="lsa-accent-stroke" strokeLinecap="round" strokeLinejoin="round"/>
    <circle cx="67" cy="24" r="2" className="lsa-accent-fill"/>
   </svg>;

  case 'tray':
   return <svg className={cls} viewBox="0 0 96 96" fill="none" aria-hidden="true">
    <rect x="8" y="8" width="80" height="80" rx="22" className="lsa-card"/>
    <rect x="20" y="24" width="56" height="40" rx="8" className="lsa-surface"/>
    <path d="M20 34H76" className="lsa-muted-stroke"/>
    <circle cx="27" cy="29" r="1.8" className="lsa-muted-fill"/>
    <circle cx="33" cy="29" r="1.8" className="lsa-muted-fill"/>
    <circle cx="68" cy="68" r="10" className="lsa-surface-alt"/>
    <path d="M68 62L69.5 66.5L74 68L69.5 69.5L68 74L66.5 69.5L62 68L66.5 66.5Z" className="lsa-accent-fill"/>
    <path d="M30 46H54M30 53H44" className="lsa-stroke" strokeLinecap="round"/>
   </svg>;

  case 'empty-pack':
   return <svg className={cls} viewBox="0 0 96 96" fill="none" aria-hidden="true">
    <rect x="8" y="8" width="80" height="80" rx="22" className="lsa-card"/>
    <path d="M48 22L72 34V62L48 74L24 62V34L48 22Z" className="lsa-surface"/>
    <path d="M24 34L48 46L72 34M48 46V74" className="lsa-muted-stroke" strokeLinejoin="round"/>
    <path d="M48 29L49.5 33L53.5 34.5L49.5 36L48 40L46.5 36L42.5 34.5L46.5 33Z" className="lsa-accent-fill"/>
   </svg>;

  case 'download':
   return <svg className={cls} viewBox="0 0 96 96" fill="none" aria-hidden="true">
    <rect x="8" y="8" width="80" height="80" rx="22" className="lsa-card"/>
    <circle cx="48" cy="44" r="20" className="lsa-surface"/>
    <path d="M48 31V53M40 46L48 54L56 46" className="lsa-accent-stroke" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M28 69H68" className="lsa-stroke" strokeLinecap="round"/>
   </svg>;

  case 'warning':
   return <svg className={cls} viewBox="0 0 96 96" fill="none" aria-hidden="true">
    <rect x="8" y="8" width="80" height="80" rx="22" className="lsa-card"/>
    <path d="M48 23L73 67H23L48 23Z" className="lsa-surface"/>
    <path d="M48 39V52" className="lsa-accent-stroke" strokeLinecap="round"/>
    <circle cx="48" cy="59" r="2.2" className="lsa-accent-fill"/>
   </svg>;

  case 'memory':
   return <svg className={cls} viewBox="0 0 96 96" fill="none" aria-hidden="true">
    <rect x="8" y="8" width="80" height="80" rx="22" className="lsa-card"/>
    <rect x="20" y="31" width="56" height="30" rx="7" className="lsa-surface"/>
    <rect x="27" y="38" width="10" height="16" rx="2.5" className="lsa-surface-alt"/>
    <rect x="43" y="38" width="10" height="16" rx="2.5" className="lsa-accent-soft"/>
    <rect x="59" y="38" width="10" height="16" rx="2.5" className="lsa-surface-alt"/>
    <path d="M28 66V71M36 66V71M44 66V71M52 66V71M60 66V71M68 66V71" className="lsa-muted-stroke" strokeLinecap="round"/>
    <path d="M28 24H68" className="lsa-accent-stroke" strokeLinecap="round"/>
   </svg>;

  case 'verified':
   return <svg className={cls} viewBox="0 0 96 96" fill="none" aria-hidden="true">
    <rect x="8" y="8" width="80" height="80" rx="22" className="lsa-card"/>
    <path d="M48 19L71 29V46C71 60.5 61 72 48 77C35 72 25 60.5 25 46V29L48 19Z" className="lsa-surface"/>
    <path d="M37 48L45 56L60 40" className="lsa-accent-stroke" strokeLinecap="round" strokeLinejoin="round"/>
   </svg>;

  case 'mods':
   return <svg className={cls} viewBox="0 0 96 96" fill="none" aria-hidden="true">
    <rect x="8" y="8" width="80" height="80" rx="22" className="lsa-card"/>
    <rect x="22" y="24" width="22" height="22" rx="6" className="lsa-surface"/>
    <rect x="52" y="24" width="22" height="22" rx="6" className="lsa-accent-soft"/>
    <rect x="22" y="52" width="22" height="22" rx="6" className="lsa-surface-alt"/>
    <rect x="52" y="52" width="22" height="22" rx="6" className="lsa-surface"/>
    <path d="M63 30L64.3 33.7L68 35L64.3 36.3L63 40L61.7 36.3L58 35L61.7 33.7Z" className="lsa-accent-fill"/>
   </svg>;

  case 'share':
   return <svg className={cls} viewBox="0 0 96 96" fill="none" aria-hidden="true">
    <rect x="8" y="8" width="80" height="80" rx="22" className="lsa-card"/>
    <path d="M48 28L29 60H67L48 28Z" className="lsa-muted-stroke" strokeLinejoin="round"/>
    <circle cx="48" cy="27" r="8" className="lsa-surface"/>
    <circle cx="29" cy="61" r="8" className="lsa-surface"/>
    <circle cx="67" cy="61" r="8" className="lsa-surface"/>
    <circle cx="48" cy="27" r="3" className="lsa-accent-fill"/>
    <circle cx="29" cy="61" r="2.5" className="lsa-ink-fill"/>
    <circle cx="67" cy="61" r="2.5" className="lsa-ink-fill"/>
   </svg>;

  case 'java':
   return <svg className={cls} viewBox="0 0 96 96" fill="none" aria-hidden="true">
    <rect x="8" y="8" width="80" height="80" rx="22" className="lsa-card"/>
    <rect x="21" y="24" width="54" height="48" rx="10" className="lsa-surface"/>
    <path d="M33 42L41 48L33 54" className="lsa-accent-stroke" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M47 54H61" className="lsa-stroke" strokeLinecap="round"/>
    <circle cx="30" cy="32" r="1.8" className="lsa-muted-fill"/>
    <circle cx="36" cy="32" r="1.8" className="lsa-muted-fill"/>
   </svg>;

  case 'storage':
   return <svg className={cls} viewBox="0 0 96 96" fill="none" aria-hidden="true">
    <rect x="8" y="8" width="80" height="80" rx="22" className="lsa-card"/>
    <rect x="22" y="25" width="52" height="14" rx="5" className="lsa-surface"/>
    <rect x="22" y="42" width="52" height="14" rx="5" className="lsa-surface"/>
    <rect x="22" y="59" width="52" height="14" rx="5" className="lsa-surface-alt"/>
    <circle cx="64" cy="32" r="2" className="lsa-accent-fill"/>
    <circle cx="64" cy="49" r="2" className="lsa-accent-fill"/>
    <path d="M30 32H46M30 49H50M30 66H42" className="lsa-muted-stroke" strokeLinecap="round"/>
   </svg>;
 }
}
