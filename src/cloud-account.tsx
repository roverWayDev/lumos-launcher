import {useEffect,useState} from 'react';
import type {Session,SupabaseClient} from '@supabase/supabase-js';
import {useI18n} from './i18n';
import {Icon,OwnerBadge} from './icons';
import {StateArt} from './state-art';
import {LegalModal} from './legal';
import {cloudError,getCloud,isNetworkError,type CloudProfile,cloudConfig,validateCloud} from './cloud';

export function CloudAccount({settings,onSignedIn}:{settings:Record<string,string>;onSignedIn?:(username:string)=>void}){
 const {t}=useI18n();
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
 const [legalTab,setLegalTab]=useState<'terms'|'privacy'|null>(null);
 const [agreed,setAgreed]=useState(false);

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
    setNotice(data.session?t('Аккаунт создан.','Account created.'):t('Письмо отправлено. Подтвердите почту, затем вернитесь и войдите в Lumos.','Confirmation email sent. Verify your email, then return to sign in.'));
    if(!data.session)setMode('login');
   }else if(mode==='forgot'){
    if(!recoverySent){
     const {error}=await client.auth.resetPasswordForEmail(email.trim());
     if(error)throw error;
     setRecoverySent(true);
     setNotice(t('Письмо восстановления отправлено на указанную почту. Если в письме есть одноразовый код — введите его ниже вместе с новым паролем.','Password reset email sent. Enter the one-time code from the email below along with your new password.'));
    }else{
     const {error:verifyErr}=await client.auth.verifyOtp({email:email.trim(),token:recoveryToken.trim(),type:'recovery'});
     if(verifyErr)throw verifyErr;
     const {error:updErr}=await client.auth.updateUser({password:newPassword});
     if(updErr)throw updErr;
     setRecoveryToken('');setNewPassword('');setRecoverySent(false);setMode('login');
     setNotice(t('Пароль обновлён. Вы вошли в аккаунт Lumos.','Password updated. You are signed in to Lumos.'));
    }
   }else{
    const {error}=await client.auth.signInWithPassword({email:email.trim(),password});
    if(error)throw error;
    setPassword('');
   }
  }catch(e){setError(cloudError(e))}
  finally{setBusy(false)}
 };

 if(loading)return <div className="account-loading" role="status"><span className="spinner"/>{t('Проверяем вход…','Checking session…')}</div>;

 return <section className="cloud-account">
  {session?<>
   <div className="signed-in-profile">
    <span className="account-avatar">{(profile?.username||'L')[0]}</span>
    <div>
     <strong>{profile?.username||t('Аккаунт Lumos','Lumos Account')}<OwnerBadge username={profile?.username} badge={profile?.badge}/></strong>
     <p>{session.user.email}</p>
     <small>{t('Друзья, переписка и общий скин','Friends, chat, and synced skin')}</small>
    </div>
   </div>
   <button className="button" disabled={busy} onClick={()=>{setBusy(true);void client?.auth.signOut({scope:'local'}).then(({error})=>{if(error)throw error}).catch(e=>setError(cloudError(e))).finally(()=>setBusy(false))}}>{t('Выйти из аккаунта','Sign out')}</button>
  </>:<>
   <div className="account-hero">
    <StateArt name="welcome"/>
    <div>
     <h3>{t('Вместе интереснее','Better together')}</h3>
     <p>{t('Аккаунт Lumos объединяет друзей, сообщения и скин. Играть офлайн можно без регистрации.','A Lumos account connects friends, chat, and skins. Offline play needs no account.')}</p>
    </div>
   </div>
   {!client?<div className="account-service-note">
    <Icon name="clock" size={18}/>
    <div>
     <strong>{t('Сервер Lumos ещё не подключён','Lumos server not connected yet')}</strong>
     <p>{t('Регистрация и переписка появятся после настройки общего проекта. Локальные профили уже доступны.','Sign-up and chat appear once a backend project is configured. Local profiles work offline right now.')}</p>
    </div>
   </div>:<>
    <div className="account-mode" role="group" aria-label={t('Вход в Lumos','Lumos sign in')}>
     {([['login',t('Войти','Sign in')],['register',t('Создать аккаунт','Create account')]] as const).map(([id,label])=><button type="button" aria-pressed={mode===id} key={id} onClick={()=>{setMode(id);setError('');setNotice('');setRecoverySent(false)}}>{label}</button>)}
    </div>
    <form className="account-form" onSubmit={e=>{e.preventDefault();void submit()}}>
     {mode==='register'&&<label className="field">{t('Ник Lumos','Lumos username')}<input autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)} minLength={3} maxLength={16} pattern="[A-Za-z0-9_]{3,16}" required placeholder={t('Как вас найдут друзья','How friends find you')}/></label>}
     <label className="field">{t('Почта','Email')}<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} maxLength={254} required placeholder="you@example.com" disabled={mode==='forgot'&&recoverySent}/></label>
     {mode!=='forgot'&&<label className="field">{t('Пароль','Password')}<input type="password" autoComplete={mode==='register'?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)} minLength={8} maxLength={128} required placeholder={t('Не меньше 8 символов','At least 8 characters')}/></label>}
     {mode==='forgot'&&recoverySent&&<>
      <label className="field">{t('Код из письма','Recovery code')}<input value={recoveryToken} onChange={e=>setRecoveryToken(e.target.value)} minLength={6} maxLength={16} required placeholder={t('6–8 символов из письма','6–8 chars from email')} autoComplete="one-time-code"/></label>
      <label className="field">{t('Новый пароль','New password')}<input type="password" autoComplete="new-password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} minLength={8} maxLength={128} required placeholder={t('Не меньше 8 символов','At least 8 characters')}/></label>
     </>}
     {mode==='register'&&<label className="checkbox-field"><input type="checkbox" checked={agreed} onChange={e=>setAgreed(e.target.checked)} required/><span>{t('Я принимаю Пользовательское соглашение и Политику конфиденциальности, и понимаю, что аккаунт Lumos не является лицензией Minecraft.','I accept the Terms of Use & Privacy Policy and understand a Lumos account is not a Minecraft license.')}</span></label>}
     <button className="button primary" type="submit" disabled={busy||(mode==='register'&&!agreed)}>
      {busy?<><span className="spinner"/>{t('Подождите…','Please wait…')}</>:mode==='register'?t('Создать аккаунт Lumos','Create Lumos Account'):mode==='forgot'?(recoverySent?t('Подтвердить и сменить пароль','Confirm & reset password'):t('Отправить письмо для сброса','Send reset email')):t('Войти в Lumos','Sign in to Lumos')}
      <Icon name="arrow" size={17}/>
     </button>
    </form>
    <div className="account-secondary-actions">
     {mode==='login'&&<button type="button" className="text-button" onClick={()=>{setMode('forgot');setRecoverySent(false);setError('');setNotice('')}}>{t('Забыли пароль?','Forgot password?')}</button>}
     {mode==='forgot'&&<button type="button" className="text-button" onClick={()=>{setMode('login');setRecoverySent(false);setError('');setNotice('')}}>{t('Вернуться ко входу','Back to sign in')}</button>}
     {mode==='forgot'&&recoverySent&&<button type="button" className="text-button" onClick={()=>{setRecoverySent(false);setError('');setNotice('')}}>{t('Указать другую почту','Use a different email')}</button>}
    </div>
    <p className="form-hint">{t('Сессия сохраняется в зашифрованном хранилище Windows. Аккаунт Lumos не заменяет лицензию Minecraft.','Session stays in encrypted Windows storage. A Lumos account does not replace a Minecraft license.')}</p>
    <div className="account-secondary-actions">
     <button type="button" className="text-button" onClick={()=>setLegalTab('terms')}>{t('Пользовательское соглашение','Terms of Use')}</button>
     <button type="button" className="text-button" onClick={()=>setLegalTab('privacy')}>{t('Политика конфиденциальности','Privacy Policy')}</button>
    </div>
   </>}
  </>}
  {notice&&<p className="account-notice" role="status">{notice}</p>}
  {error&&<p className="inline-error" role="alert">{error}</p>}
  {legalTab&&<LegalModal initialTab={legalTab} onClose={()=>setLegalTab(null)}/>}
 </section>;
}

export function CloudPresence({settings,activity,onProfile}:{settings:Record<string,string>;activity:string;onProfile?:(p:{username:string;badge?:string|null}|null)=>void}){
 useEffect(()=>{
  let alive=true,stop:(()=>void)|undefined,timer:ReturnType<typeof setInterval>|undefined;
  void getCloud(settings).then(client=>{
   if(!client||!alive)return;
   let id:string|null=null;
   const update=()=>{if(id)void client.from('lumos_presence').upsert({user_id:id,last_seen:new Date().toISOString(),activity}).then(()=>{})};
   const syncProfile=(uid:string|null)=>{
    if(!onProfile)return;
    if(!uid){onProfile(null);return;}
    void client.from('lumos_profiles').select('username,badge').eq('id',uid).single().then(({data})=>{
     if(alive&&data?.username)onProfile({username:data.username,badge:data.badge});
    });
   };
   const set=(session:Session|null)=>{id=session?.user.id||null;queueMicrotask(update);syncProfile(id)};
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
 const {t}=useI18n();
 const hasCustom=Boolean(settings.socialUrl?.trim());
 const [url,setUrl]=useState(settings.socialUrl||''),[key,setKey]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 return <form className="server-setup" onSubmit={e=>{e.preventDefault();setError('');try{validateCloud(url,key);setBusy(true);void save('socialUrl',new URL(url).origin).then(()=>save('socialKey',key.trim())).catch(e=>setError(cloudError(e))).finally(()=>setBusy(false))}catch(e){setError(cloudError(e))}}}>
  <p>{t('По умолчанию используется встроенный сервер Lumos. Указывайте свой URL и ключ только если поднимаете собственный бэкенд.','Built-in Lumos cloud server is active by default. Only enter a custom URL and key if hosting your own backend.')}</p>
  <label className="field">{t('URL своего проекта','Custom project URL')}<input type="url" value={url} onChange={e=>setUrl(e.target.value)} required placeholder="https://your-project.supabase.co"/></label>
  <label className="field">{t('Публичный publishable / anon key','Public publishable / anon key')}<input type="password" value={key} onChange={e=>setKey(e.target.value)} required maxLength={2048} autoComplete="off" placeholder={hasCustom?t('Введите новый ключ','Enter new key'):t('Используется встроенный ключ','Built-in key active')}/></label>
  {error&&<p className="inline-error" role="alert">{error}</p>}
  <div className="health-actions">
   <button className="button" type="submit" disabled={busy}>{t('Сохранить свой сервер','Save custom server')}</button>
   {hasCustom&&<button className="button" type="button" disabled={busy} onClick={()=>{setBusy(true);void save('socialUrl','').then(()=>save('socialKey','')).then(()=>{setUrl('');setKey('')}).catch(e=>setError(cloudError(e))).finally(()=>setBusy(false))}}>{t('Вернуть встроенный','Use built-in server')}</button>}
  </div>
 </form>;
}
