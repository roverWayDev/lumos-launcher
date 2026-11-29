import {useSyncExternalStore} from 'react';
import {listen} from '@tauri-apps/api/event';
import {desktop} from '../api';
// Состояние игровой сессии: только реальные события game://started|stopped из Rust.
export type LiveSession={instanceId:string;startedAt:number};
export type EndedSession={instanceId:string;seconds:number};
type Snapshot={live:LiveSession|null;last:EndedSession|null};
let live:LiveSession|null=null;
let last:EndedSession|null=null;
const listeners=new Set<()=>void>();
let attached=false;
function emit(){commit();for(const l of listeners)l()}
async function attachOnce(){
 if(attached||!desktop)return;
 attached=true;
 void listen<{instanceId:string;startedAt:number}>('game://started',e=>{live={instanceId:e.payload.instanceId,startedAt:e.payload.startedAt};emit()});
 void listen<{instanceId:string;seconds:number}>('game://stopped',e=>{last={instanceId:e.payload.instanceId,seconds:e.payload.seconds};live=null;emit()});
}
let snapshot:Snapshot={live:null,last:null};
export function subscribeSession(cb:()=>void){listeners.add(cb);void attachOnce();return()=>listeners.delete(cb)}
// Снимок кешируется: новый объект создаётся только при изменении состояния.
function commit(){snapshot={live,last}}
export function sessionSnapshot():Snapshot{return snapshot}
export function useSession():Snapshot{return useSyncExternalStore(subscribeSession,sessionSnapshot,sessionSnapshot)}
