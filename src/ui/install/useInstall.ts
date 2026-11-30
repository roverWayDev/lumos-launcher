import {useSyncExternalStore} from 'react';
import {listen} from '@tauri-apps/api/event';
import {desktop} from '../../api';
import type {Lang} from '../../i18n';
export type InstallStatus='idle'|'running'|'done'|'error';
export type InstallStageName='Client'|'Libraries'|'Loader'|'Verify'|'Done';
export const stageText:Record<InstallStageName,string>={
 Client:'Скачивание клиента',Libraries:'Загрузка библиотек',Loader:'Установка загрузчика',Verify:'Проверка файлов',Done:'Готово',
};
export const stageTextEn:Record<InstallStageName,string>={
 Client:'Downloading client',Libraries:'Downloading libraries',Loader:'Installing loader',Verify:'Verifying files',Done:'Done',
};
export function stageLabel(stage:InstallStageName,lang:Lang='ru'):string{
 return lang==='en'?stageTextEn[stage]:stageText[stage];
}
export interface InstallState{status:InstallStatus;stage:InstallStageName;percent:number;bytesDone:number;bytesTotal:number;message?:string}
const states=new Map<string,InstallState>();
const listeners=new Set<()=>void>();
const doneTimers=new Map<string,ReturnType<typeof setTimeout>>();
let attached=false;
function emit(){for(const l of listeners)l()}
function set(id:string,patch:Partial<InstallState>){
 const current=states.get(id);
 const base:InstallState=current??{status:'idle',stage:'Client',percent:0,bytesDone:0,bytesTotal:0};
 const next={...base,...patch};
 // percent монотонно не убывает в рамках запуска
 if(current?.status==='running'&&next.status==='running')next.percent=Math.max(current.percent,next.percent);
 states.set(id,next);emit();
 if(next.status==='done'&&!doneTimers.has(id)){ // ✓ показывается недолго, затем карточка возвращается в idle
  doneTimers.set(id,setTimeout(()=>{doneTimers.delete(id);set(id,{status:'idle'})},2600));
 }
}
async function attachOnce(){
 if(attached||!desktop)return;
 attached=true;
 void listen<{instanceId:string;stage:InstallStageName;percent:number;bytesDone:number;bytesTotal:number}>('instance://install-progress',e=>{
  const p=e.payload;
  set(p.instanceId,{status:p.stage==='Done'?'done':'running',stage:p.stage,percent:Math.min(100,Math.max(0,p.percent)),bytesDone:p.bytesDone,bytesTotal:p.bytesTotal});
 });
 void listen<{instanceId:string;message:string}>('instance://install-error',e=>{
  const cancelled=/отмен/i.test(e.payload.message);
  set(e.payload.instanceId,cancelled?{status:'idle'}:{status:'error',message:e.payload.message});
 });
}
// Пустое состояние — общий объект: useSyncExternalStore сравнивает снимок по ссылке.
const EMPTY:InstallState={status:'idle',stage:'Client',percent:0,bytesDone:0,bytesTotal:0};
export function subscribeInstall(cb:()=>void){listeners.add(cb);void attachOnce();return()=>listeners.delete(cb)}
export function installState(id:string):InstallState{return states.get(id)??EMPTY}
export function useInstall(id:string):InstallState{
 return useSyncExternalStore(subscribeInstall,()=>installState(id),()=>installState(id));
}
