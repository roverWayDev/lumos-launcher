import {invoke,isTauri} from '@tauri-apps/api/core';
export type Instance={id:string;name:string;version:string;loader:string;installed:boolean;created:string;lastPlayed:string|null};
export type Profile={id:string;nickname:string;kind?:string;mcUuid?:string|null};
export type Snapshot={instances:Instance[];profiles:Profile[];settings:Record<string,string>;dataPath:string;busy?:boolean;runningIds?:string[];task?:Task|null};
export type Version={id:string;type:string;releaseTime:string};
export type Task={label:string;done:number;total:number;status:string};
export type AsciiConfigDto={enabled:boolean;density:number;speed:number;fps:number;charset:'dots'|'blocks'|'minimal';onlyWhenFocused:boolean;scene:string|null};
export const desktop=isTauri();
export async function api<T>(command:string,args?:Record<string,unknown>):Promise<T>{
  if(!desktop) throw new Error('Откройте Lumos Launcher: эта функция доступна в приложении для Windows.');
  return invoke<T>(command,args);
}

