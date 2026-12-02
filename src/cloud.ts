import type {SupabaseClient} from '@supabase/supabase-js';
import {api,desktop} from './api';
export type CloudProfile={id:string;username:string;skin_hash:string|null;skin_model:'default'|'slim';badge?:string|null};
let connection:{key:string;value:Promise<SupabaseClient>}|null=null;
export function cloudConfig(settings:Record<string,string>){const env=(import.meta as unknown as {env:Record<string,string>}).env;return {url:settings.socialUrl||env.VITE_LUMOS_SUPABASE_URL||'',key:settings.socialKey||env.VITE_LUMOS_SUPABASE_KEY||''}}
export function validateCloud(url:string,key:string){
 const u=new URL(url);if(u.protocol!=='https:'||!/^[-a-z0-9]+\.supabase\.co$/.test(u.hostname)||u.username||u.password||u.port||u.search||u.hash||u.pathname!=='/')throw new Error('Нужен адрес проекта https://….supabase.co');
 if(key.startsWith('sb_secret_'))throw new Error('Нужен публичный publishable/anon key, не секретный ключ сервера.');
 if(!key.startsWith('sb_publishable_')){try{const part=key.split('.')[1];const data=JSON.parse(atob(part.replace(/-/g,'+').replace(/_/g,'/')));if(data.role!=='anon')throw new Error()}catch{throw new Error('Нужен публичный publishable/anon key проекта.')}}
 return u.origin;
}
export async function getCloud(settings?:Record<string,string>):Promise<SupabaseClient|null>{
 if(!settings)settings=(await api<{settings:Record<string,string>}>('snapshot')).settings;
 const config=cloudConfig(settings);if(!config.url||!config.key)return null;
 const url=validateCloud(config.url,config.key),key=url+'|'+config.key;
 if(connection?.key===key)return connection.value;
 const value=import('@supabase/supabase-js').then(({createClient})=>createClient(url,config.key,{
  auth:{persistSession:desktop,autoRefreshToken:true,detectSessionInUrl:false,storage:desktop?{getItem:async key=>api<string|null>('account_session_get',{key}).catch(()=>null),setItem:async(key,value)=>{await api('account_session_set',{key,value})},removeItem:async key=>{await api('account_session_remove',{key})}}:undefined},
  global:{fetch:async(input,init)=>{const timeout=AbortSignal.timeout(15000);return fetch(input,{...init,signal:init?.signal?AbortSignal.any([init.signal,timeout]):timeout})}},realtime:{params:{eventsPerSecond:5}}
 }));
 connection={key,value};return value;
}
export function isNetworkError(error:unknown){const m=String((error as {message?:string})?.message||error||'');return /failed to fetch|fetch failed|networkerror|name_not_resolved|err_name|dns|load failed/i.test(m)}
export function cloudError(error:unknown){const e=error as {code?:string;message?:string};const messages:Record<string,string>={invalid_credentials:'Неверная почта или пароль.',email_not_confirmed:'Подтвердите почту по ссылке в письме.',email_address_not_authorized:'Почтовая служба ещё настраивается. Регистрация для этого адреса пока недоступна.',user_already_exists:'Этот адрес уже зарегистрирован.',weak_password:'Пароль слишком простой. Используйте минимум 8 символов.',otp_expired:'Код подтверждения истёк или неверен. Запросите новое письмо.',over_email_send_rate_limit:'Лимит писем сервиса исчерпан. Попробуйте позже.',over_request_rate_limit:'Слишком много запросов. Подождите немного.',23505:'Такой ник уже занят или заявка уже отправлена.',42501:'Действие недоступно: проверьте вход, принятие заявки и блокировки.',PGRST205:'Сервер Lumos ещё не подготовлен. Нужна миграция базы.'};if(messages[e?.code||''])return messages[e?.code||''];if(isNetworkError(error))return 'Сервер Lumos недоступен. Проверьте интернет или подключите свой проект в разделе «Настройка сервера».';return e?.message||String(error)}
export async function publishSkin(name:string,model:'default'|'slim'){
 const client=await getCloud();if(!client)throw new Error('Сервер скинов Lumos ещё не подключён. Локальный скин можно применить к сборке.');
 const {data:session}=await client.auth.getSession();if(!session.session)throw new Error('Войдите в аккаунт Lumos в разделе «Друзья».');
 const bytes=new Uint8Array(await api<number[]>('read_skin',{name}));
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(n=>n.toString(16).padStart(2,'0')).join('');
 const path=`${session.session.user.id}/${hash}.png`;
 const {error:uploadError}=await client.storage.from('lumos-skins').upload(path,bytes,{contentType:'image/png',cacheControl:'31536000',upsert:false});
 if(uploadError&&uploadError.statusCode!=='409')throw uploadError;
 const {data:profile,error}=await client.from('lumos_profiles').update({skin_hash:hash,skin_model:model}).eq('id',session.session.user.id).select('username').single();if(error)throw error;
 return profile.username as string;
}
