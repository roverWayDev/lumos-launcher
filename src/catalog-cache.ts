import {api} from './api';
type SearchResult={hits:any[];total_hits:number};
const cache=new Map<string,{at:number;value:SearchResult}>();const pending=new Map<string,Promise<SearchResult>>();
export function cachedSearch(args:Record<string,unknown>,force=false):Promise<SearchResult>{const key=JSON.stringify(args);const hit=cache.get(key);if(!force&&hit&&Date.now()-hit.at<300000)return Promise.resolve(hit.value);const existing=pending.get(key);if(existing)return existing;const request=api<SearchResult>('search_content',args).then(value=>{cache.set(key,{at:Date.now(),value});if(cache.size>60)cache.delete(cache.keys().next().value!);return value}).finally(()=>pending.delete(key));pending.set(key,request);return request}
export function peekSearch(args:Record<string,unknown>){return cache.get(JSON.stringify(args))?.value}
