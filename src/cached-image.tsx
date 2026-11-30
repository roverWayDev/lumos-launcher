import {useEffect,useState,type ReactNode} from 'react';
import {api,desktop} from './api';

const memCache=new Map<string,string>();
const inflight=new Map<string,Promise<string>>();

function loadViaRust(url:string):Promise<string>{
 const hit=memCache.get(url);
 if(hit)return Promise.resolve(hit);
 const pending=inflight.get(url);
 if(pending)return pending;
 const p=api<string>('fetch_cached_image',{url}).then(data=>{
  if(data&&data.startsWith('data:image/'))memCache.set(url,data);
  inflight.delete(url);
  return data;
 }).catch(e=>{
  inflight.delete(url);
  throw e;
 });
 inflight.set(url,p);
 return p;
}

export function CachedImage({src,alt='',className,fallback=null,onClick}:{src?:string;alt?:string;className?:string;fallback?:ReactNode;onClick?:()=>void}){
 const [resolved,setResolved]=useState(()=>src?memCache.get(src)||src:'');
 const [failed,setFailed]=useState(false);

 useEffect(()=>{
  setFailed(false);
  if(!src){setResolved('');return;}
  setResolved(memCache.get(src)||src);
 },[src]);

 if(!src||failed)return <>{fallback}</>;

 return <img
  src={resolved}
  alt={alt}
  className={className}
  decoding="async"
  onClick={onClick}
  onError={()=>{
   if(!desktop||!src.startsWith('https://')||resolved.startsWith('data:')){setFailed(true);return;}
   void loadViaRust(src).then(data=>setResolved(data)).catch(()=>setFailed(true));
  }}
 />;
}
