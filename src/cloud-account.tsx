import {useEffect,useState} from 'react';
import type {Session,SupabaseClient} from '@supabase/supabase-js';
import {Icon} from './icons';
import {cloudError,getCloud,isNetworkError,type CloudProfile,cloudConfig,validateCloud} from './cloud';

export function CloudAccount({settings,onSignedIn}:{settings:Record<string,string>;onSignedIn?:(username:string)=>void}){
 const [client,setClient]=useState<SupabaseClient|null>(null);
 const [session,setSession]=useState<Session|null>(null);
 const [profile,setProfile]=useState<CloudProfile|null>(null);
 const [mode,setMode]=useState<'login'|'register'|'forgot'>('login');
 const [email,setEmail]=useState('');
 const [password,setPassword]=useState('');
 const [username,setUsername]=useState('');
 const [recoveryToken,setRecoveryToken]=useState('');
 const [newPassword,setNewPassword]=useState('');
 const [recoverySent,setRecoverySent]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [loading,setLoading]=useState(true);

 useEffect(()=>{
  let active=true,unsubscribe:(()=>void)|undefined;
  setLoading(true);
  void getCloud(settings).then(async c=>{
   if(!active)return;
   setClient(c);
   if(c){
    // Проба сервера: при недоступности проекта показываем состояние «не подключён», а не мёртвую форму.
    const {error:probe}=await c.from('lumos_profiles').select('id').limit(1);
    if(!active)return;
    if(probe&&isNetworkError(probe)){setClient(null);return}
    const {data,error}=await c.auth.getSession();
    if(error)throw error;
    if(active)setSession(data.session);
    const listener=c.auth.onAuthStateChange((_event,value)=>{if(active)setSession(value)});
    unsubscribe=()=>listener.data.subscription.unsubscribe();
   }
  }).catch(e=>active&&setError(cloudError(e))).finally(()=>active&&setLoading(false));
  return()=>{active=false;unsubscribe?.()};
 },[settings.socialUrl,settings.socialKey]);

 useEffect(()=>{
  if(!client||!session){setProfile(null);return}
  let active=true;
  void client.from('lumos_profiles').select('*').eq('id',session.user.id).single().then(({data,error})=>{
   if(!active)return;
   if(error)setError(cloudError(error));
   else{setProfile(data);onSignedIn?.(data.username)}
  });
  return()=>{active=false};
 },[client,session?.user.id]);

 const submit=async()=>{
  if(!client)return;
  setBusy(true);setError('');setNotice('');
  try{
   if(mode==='register'){
    const {data,error}=await client.auth.signUp({email:email.trim(),password,options:{data:{username:username.trim()}}});
    if(error)throw error;
    setPassword('');
    setNotice(data.session?'Аккаунт создан.':'Письмо отправлено. Подтвердите почту, затем вернитесь и войдите в Lumos.');
    if(!data.session)setMode('login');
   }else if(mode==='forgot'){
    if(!recoverySent){
     const {error}=await client.auth.resetPasswordForEmail(email.trim());
     if(error)throw error;
     setRecoverySent(true);
     setNotice('Письмо восстановления отправлено на указанную почту. Если в письме есть одноразовый код — введите его ниже вместе с новым паролем.');
    }else{
     const {error:verifyErr}=await client.auth.verifyOtp({email:email.trim(),token:recoveryToken.trim(),type:'recovery'});
     if(verifyErr)throw verifyErr;
     const {error:updErr}=await client.auth.updateUser({password:newPassword});
     if(updErr)throw updErr;
     setRecoveryToken('');setNewPassword('');setRecoverySent(false);setMode('login');
     setNotice('Пароль обновлён. Вы вошли в аккаунт Lumos.');
    }
   }else{
    const {error}=await client.auth.signInWithPassword({email:email.trim(),password});
    if(error)throw error;
    setPassword('');
   }
  }catch(e){setError(cloudError(e))}
  finally{setBusy(false)}
 };

 if(loading)return <div className="account-loading" role="status"><span className="spinner"/>Проверяем вход…</div>;

 return <section className="cloud-account">
  {session?<>
   <div className="signed-in-profile">
    <span className="account-avatar">{(profile?.username||'L')[0]}</span>
    <div>
     <strong>{profile?.username||'Аккаунт Lumos'}</strong>
     <p>{session.user.email}</p>
     <small>Друзья, переписка и общий скин</small>
    </div>
   </div>
   <button className="button" disabled={busy} onClick={()=>{setBusy(true);void client?.auth.signOut({scope:'local'}).then(({error})=>{if(error)throw error}).catch(e=>setError(cloudError(e))).finally(()=>setBusy(false))}}>Выйти из аккаунта</button>
  </>:<>
   <div className="account-hero">
    <img src="/art/states/owl-welcome.webp" alt=""/>
    <div>
     <h3>Вместе интереснее</h3>
     <p>Аккаунт Lumos объединяет друзей, сообщения и скин. Играть офлайн можно без регистрации.</p>
    </div>
   </div>
   {!client?<div className="account-service-note">
    <Icon name="clock" size={18}/>
    <div>
     <strong>Сервер Lumos ещё не подключён</strong>
     <p>Регистрация и переписка появятся после настройки общего проекта. Локальные профили уже доступны.</p>
    </div>
   </div>:<>
    <div className="account-mode" role="group" aria-label="Вход в Lumos">
     {([['login','Войти'],['register','Создать аккаунт']] as const).map(([id,label])=><button type="button" aria-pressed={mode===id} key={id} onClick={()=>{setMode(id);setError('');setNotice('');setRecoverySent(false)}}>{label}</button>)}
    </div>
    <form className="account-form" onSubmit={e=>{e.preventDefault();void submit()}}>
     {mode==='register'&&<label className="field">Ник Lumos<input autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)} minLength={3} maxLength={16} pattern="[A-Za-z0-9_]{3,16}" required placeholder="Как вас найдут друзья"/></label>}
     <label className="field">Почта<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} maxLength={254} required placeholder="you@example.com" disabled={mode==='forgot'&&recoverySent}/></label>
     {mode!=='forgot'&&<label className="field">Пароль<input type="password" autoComplete={mode==='register'?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)} minLength={8} maxLength={128} required placeholder="Не меньше 8 символов"/></label>}
     {mode==='forgot'&&recoverySent&&<>
      <label className="field">Код из письма<input value={recoveryToken} onChange={e=>setRecoveryToken(e.target.value)} minLength={6} maxLength={16} required placeholder="6–8 символов из письма" autoComplete="one-time-code"/></label>
      <label className="field">Новый пароль<input type="password" autoComplete="new-password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} minLength={8} maxLength={128} required placeholder="Не меньше 8 символов"/></label>
     </>}
     <button className="button primary" type="submit" disabled={busy}>
      {busy?<><span className="spinner"/>Подождите…</>:mode==='register'?'Создать аккаунт Lumos':mode==='forgot'?(recoverySent?'Подтвердить и сменить пароль':'Отправить письмо для сброса'):'Войти в Lumos'}
      <Icon name="arrow" size={17}/>
     </button>
    </form>
    <div className="account-secondary-actions">
     {mode==='login'&&<button type="button" className="text-button" onClick={()=>{setMode('forgot');setRecoverySent(false);setError('');setNotice('')}}>Забыли пароль?</button>}
     {mode==='forgot'&&<button type="button" className="text-button" onClick={()=>{setMode('login');setRecoverySent(false);setError('');setNotice('')}}>Вернуться ко входу</button>}
     {mode==='forgot'&&recoverySent&&<button type="button" className="text-button" onClick={()=>{setRecoverySent(false);setError('');setNotice('')}}>Указать другую почту</button>}
    </div>
    <p className="form-hint">Сессия сохраняется в зашифрованном хранилище Windows. Аккаунт Lumos не заменяет лицензию Minecraft.</p>
   </>}
  </>}
  {notice&&<p className="account-notice" role="status">{notice}</p>}
  {error&&<p className="inline-error" role="alert">{error}</p>}
 </section>;
}

export function CloudPresence({settings,activity}:{settings:Record<string,string>;activity:string}){
 useEffect(()=>{
  let alive=true,stop:(()=>void)|undefined,timer:ReturnType<typeof setInterval>|undefined;
  void getCloud(settings).then(client=>{
   if(!client||!alive)return;
   let id:string|null=null;
   const update=()=>{if(id)void client.from('lumos_presence').upsert({user_id:id,last_seen:new Date().toISOString(),activity}).then(()=>{})};
   const set=(session:Session|null)=>{id=session?.user.id||null;queueMicrotask(update)};
   void client.auth.getSession().then(({data})=>{if(alive)set(data.session)});
   const sub=client.auth.onAuthStateChange((_event,s)=>{if(alive)set(s)});
   stop=()=>sub.data.subscription.unsubscribe();
   timer=setInterval(update,60000);
  }).catch(()=>{});
  return()=>{alive=false;stop?.();if(timer)clearInterval(timer)};
 },[settings.socialUrl,settings.socialKey,activity]);
 return null;
}

export function ServerSetup({settings,save}:{settings:Record<string,string>;save:(key:string,value:string)=>Promise<void>}){
 const config=cloudConfig(settings),[url,setUrl]=useState(config.url),[key,setKey]=useState(config.key),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 return <form className="server-setup" onSubmit={e=>{e.preventDefault();setError('');try{validateCloud(url,key);setBusy(true);void save('socialUrl',new URL(url).origin).then(()=>save('socialKey',key.trim())).catch(e=>setError(cloudError(e))).finally(()=>setBusy(false))}catch(e){setError(cloudError(e))}}}>
  <p>Подготовьте проект миграцией Lumos, затем укажите его публичное подключение. Пароль PostgreSQL и service_role здесь не используются.</p>
  <label className="field">URL проекта<input type="url" value={url} onChange={e=>setUrl(e.target.value)} required placeholder="https://project.supabase.co"/></label>
  <label className="field">Публичный publishable / anon key<input value={key} onChange={e=>setKey(e.target.value)} required maxLength={2048} autoComplete="off"/></label>
  {error&&<p className="inline-error" role="alert">{error}</p>}
  <button className="button" type="submit" disabled={busy}>Сохранить подключение</button>
 </form>;
}
