let client;
const dialog=document.querySelector('#account-dialog'),
 status=document.querySelector('#account-status'),
 form=document.querySelector('#account-form'),
 modeButtons=[...document.querySelectorAll('[data-auth-mode]')];
let mode='login',recoverySent=false;

function setMode(value){
 mode=value;
 recoverySent=false;
 modeButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.authMode===mode)));
 const isReg=mode==='register',isForgot=mode==='forgot';
 document.querySelector('#username-field').hidden=!isReg;
 document.querySelector('#account-username').required=isReg;
 document.querySelector('#password-field').hidden=isForgot;
 document.querySelector('#account-password').required=!isForgot;
 document.querySelector('#account-password').autocomplete=isReg?'new-password':'current-password';
 document.querySelector('#recovery-fields').hidden=true;
 document.querySelector('#account-recovery-token').required=false;
 document.querySelector('#account-new-password').required=false;
 document.querySelector('#account-email').readOnly=false;
 document.querySelector('#legal-agree-field').hidden=!isReg;
 document.querySelector('#account-agree').required=isReg;
 const fBtn=document.querySelector('#forgot-trigger'),bBtn=document.querySelector('#back-login-trigger');
 if(fBtn)fBtn.hidden=mode!=='login';
 if(bBtn)bBtn.hidden=!isForgot;
 document.querySelector('#account-submit').textContent=isReg?'Создать аккаунт':isForgot?'Отправить код на почту':'Войти';
 status.textContent='';
}

document.querySelector('#forgot-trigger')?.addEventListener('click',()=>setMode('forgot'));
document.querySelector('#back-login-trigger')?.addEventListener('click',()=>setMode('login'));

export function validateConfig(config){
 const url=new URL(config.url);
 if(url.protocol!=='https:'||!/^[-a-z0-9]+\.supabase\.co$/.test(url.hostname)||url.username||url.password||url.port||url.search||url.hash||url.pathname!=='/')throw Error('Нужен HTTPS-адрес проекта Supabase.');
 const key=config.publishableKey||'';
 if(key.startsWith('sb_secret_'))throw Error('Секретный ключ нельзя использовать на сайте.');
 if(!key.startsWith('sb_publishable_')){
  let payload;
  try{payload=JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')))}catch{}
  if(payload?.role!=='anon')throw Error('Используйте публичный publishable/anon key.');
 }
 return {url:url.origin,key};
}

async function getClient(){
 const config=window.LUMOS_CLOUD_CONFIG;
 if(!config?.url||!config?.publishableKey)throw Error('Сервер аккаунтов ещё не подключён. Регистрация и вход пока недоступны.');
 const {url,key}=validateConfig(config);
 if(!client){
  const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/+esm');
  client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:true,detectSessionInUrl:false},global:{fetch:(input,init)=>fetch(input,{...init,signal:AbortSignal.timeout(15000)})}});
 }
 return client;
}

const errors={
 invalid_credentials:'Неверная почта или пароль.',
 email_not_confirmed:'Подтвердите почту по ссылке в письме.',
 user_already_exists:'Этот адрес уже зарегистрирован. Нажмите «Сброс пароля», если забыли пароль.',
 over_email_send_rate_limit:'Сервис временно достиг лимита писем. Попробуйте позже.',
 email_address_not_authorized:'Почтовая служба ещё настраивается. Регистрация для этого адреса пока недоступна.',
 weak_password:'Выберите более надёжный пароль.',
 otp_expired:'Код подтверждения истёк или указан неверно. Запросите новое письмо.'
};

document.querySelectorAll('[data-open-account]').forEach(button=>button.addEventListener('click',()=>{
 setMode(button.dataset.openAccount||'login');
 dialog.showModal();
 if(!window.LUMOS_CLOUD_CONFIG?.url)status.textContent='Сервер аккаунтов ещё не подключён. Формы будут доступны после его настройки.';
}));
document.querySelector('#account-close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
modeButtons.forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.authMode)));

form.addEventListener('submit',async e=>{
 e.preventDefault();
 const submit=document.querySelector('#account-submit');
 submit.disabled=true;
 status.textContent='Соединяемся с сервером…';
 try{
  const c=await getClient(),
   email=document.querySelector('#account-email').value.trim(),
   password=document.querySelector('#account-password').value;

  if(mode==='forgot'){
   if(!recoverySent){
    const {error}=await c.auth.resetPasswordForEmail(email);
    if(error)throw error;
    recoverySent=true;
    document.querySelector('#recovery-fields').hidden=false;
    document.querySelector('#account-recovery-token').required=true;
    document.querySelector('#account-new-password').required=true;
    document.querySelector('#account-email').readOnly=true;
    submit.textContent='Сменить пароль и войти';
    status.textContent='Письмо отправлено! Введите 6–8 значный код из письма и новый пароль (или перейдите по ссылке из письма, если там ссылка).';
   }else{
    const token=document.querySelector('#account-recovery-token').value.trim();
    const newPassword=document.querySelector('#account-new-password').value;
    const {error:vErr}=await c.auth.verifyOtp({email,token,type:'recovery'});
    if(vErr)throw vErr;
    const {data,error:uErr}=await c.auth.updateUser({password:newPassword});
    if(uErr)throw uErr;
    document.querySelector('#account-recovery-token').value='';
    document.querySelector('#account-new-password').value='';
    form.hidden=true;
    modeButtons.forEach(b=>b.disabled=true);
    document.querySelector('#account-connected').hidden=false;
    document.querySelector('#connected-name').textContent=data.user?.user_metadata?.username||'Аккаунт Lumos';
    status.textContent='Пароль успешно обновлён, вы вошли в аккаунт.';
   }
   return;
  }

  const result=mode==='register'
   ?await c.auth.signUp({email,password,options:{data:{username:document.querySelector('#account-username').value.trim()}}})
   :await c.auth.signInWithPassword({email,password});
  if(result.error)throw result.error;
  document.querySelector('#account-password').value='';
  if(!result.data.session){
   status.textContent='Письмо отправлено. Подтвердите адрес, затем вернитесь и войдите.';
  }else{
   form.hidden=true;
   modeButtons.forEach(b=>b.disabled=true);
   document.querySelector('#account-connected').hidden=false;
   document.querySelector('#connected-name').textContent=result.data.user.user_metadata?.username||'Аккаунт Lumos';
   status.textContent='Вы вошли. Сессия хранится только до перезагрузки страницы.';
  }
 }catch(error){
  status.textContent=errors[error.code]||error.message||'Не удалось подключиться. Повторите позже.';
 }finally{
  submit.disabled=false;
 }
});

document.querySelector('#account-logout').addEventListener('click',async()=>{
 try{
  if(client){
   const {error}=await client.auth.signOut({scope:'local'});
   if(error)throw error;
  }
  form.hidden=false;
  document.querySelector('#account-connected').hidden=true;
  modeButtons.forEach(b=>b.disabled=false);
  setMode('login');
  status.textContent='Вы вышли из аккаунта.';
 }catch(e){status.textContent=e.message;}
});
