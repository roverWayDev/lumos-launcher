import {useEffect} from 'react';
export const originalThemePaths:Record<string,string>={moon:'moon/MonoNight',pulsar:'pulsar/MonoNight',spongebob:'gubka-bob/gybkabob'};
export function useOriginalTheme(){useEffect(()=>{const link=document.createElement('link');link.rel='stylesheet';link.href='/themes/lumos-adapter.css';document.head.append(link);return()=>link.remove()},[])}
