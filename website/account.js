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
 let isReg=mode==='register',isForgot=mode==='forgot',isReset=mode==='reset';
 document.querySelector('#username-field').hidden=!isReg;
 document.querySelector('#account-username').required=isReg;
 document.querySelector('#password-field').hidden=isForgot||isReset;
 document.querySelector('#account-password').required=!isForgot&&!isReset;
 document.querySelector('#account-password').autocomplete=isReg?'new-password':'current-password';
 document.querySelector('#account-email').closest('label').hidden=isReset;
 document.querySelector('#account-email').required=!isReset;
 document.querySelector('#recovery-fields').hidden=!isReset;
 document.querySelector('#account-recovery-token').closest('label').hidden=isReset;
 document.querySelector('#account-recovery-token').required=false;
 document.querySelector('#account-new-password').required=isReset;
 document.querySelector('#account-email').readOnly=false;
 document.querySelector('#legal-agree-field').hidden=!isReg;
 document.querySelector('#account-agree').required=isReg;
 const fBtn=document.querySelector('#forgot-trigger'),bBtn=document.querySelector('#back-login-trigger');
 if(fBtn)fBtn.hidden=mode!=='login';
 if(bBtn)bBtn.hidden=!isForgot&&!isReset;
 document.querySelector('#account-submit').textContent=isReg?'Создать аккаунт':isForgot?'Отправить ссылку сброса':isReset?'Сохранить новый пароль':'Войти';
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
  client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:true,detectSessionInUrl:true},global:{fetch:(input,init)=>fetch(input,{...init,signal:AbortSignal.timeout(15000)})}});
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

  if(mode==='reset'){
   const newPassword=document.querySelector('#account-new-password').value;
   const {data,error:uErr}=await c.auth.updateUser({password:newPassword});
   if(uErr)throw uErr;
   document.querySelector('#account-new-password').value='';
   form.hidden=true;
   modeButtons.forEach(b=>b.disabled=true);
   document.querySelector('#account-connected').hidden=false;
   document.querySelector('#connected-name').textContent=data.user?.user_metadata?.username||'Аккаунт Lumos';
   status.textContent='Пароль успешно обновлён, одноразовая ссылка использована.';
   syncReviewUser(data.user);
   return;
  }

  if(mode==='forgot'){
   if(!recoverySent){
    const redirectTo=`${location.origin}${location.pathname}`;
    const {error}=await c.auth.resetPasswordForEmail(email,{redirectTo});
    if(error)throw error;
    recoverySent=true;
    document.querySelector('#recovery-fields').hidden=false;
    document.querySelector('#account-recovery-token').closest('label').hidden=false;
    document.querySelector('#account-recovery-token').required=true;
    document.querySelector('#account-new-password').required=true;
    document.querySelector('#account-email').readOnly=true;
    submit.textContent='Сменить пароль и войти';
    status.textContent='Письмо отправлено! Перейдите по одноразовой ссылке из письма или введите одноразовый код ниже и новый пароль.';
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
    syncReviewUser(data.user);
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
   syncReviewUser(result.data.user);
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
  syncReviewUser(null);
 }catch(e){status.textContent=e.message;}
});

let currentUser=null,selectedRating=5;
const reviewGrid=document.querySelector('#reviews-grid'),
 reviewSummary=document.querySelector('#reviews-summary'),
 reviewAuthPrompt=document.querySelector('#review-auth-prompt'),
 reviewForm=document.querySelector('#review-form'),
 reviewAuthorName=document.querySelector('#review-author-name'),
 reviewBody=document.querySelector('#review-body'),
 reviewStatus=document.querySelector('#review-status'),
 starBtns=[...document.querySelectorAll('.review-stars button')];

function paintStars(val){
 selectedRating=val;
 starBtns.forEach(b=>{
  const r=Number(b.dataset.rating||0);
  b.classList.toggle('is-lit',r<=val);
  b.setAttribute('aria-pressed',String(r===val));
 });
}
starBtns.forEach(b=>b.addEventListener('click',()=>paintStars(Number(b.dataset.rating||5))));
paintStars(5);

function syncReviewUser(user){
 currentUser=user;
 if(!reviewAuthPrompt||!reviewForm)return;
 reviewAuthPrompt.hidden=Boolean(user);
 reviewForm.hidden=!user;
 if(user&&reviewAuthorName)reviewAuthorName.textContent=user.user_metadata?.username||'Игрок Lumos';
}

function renderReviews(rows){
 if(!reviewGrid)return;
 reviewGrid.textContent='';
 if(!rows||!rows.length){
  const empty=document.createElement('p');
  empty.className='muted';
  empty.textContent='Отзывов пока нет — станьте первым, кто поделится впечатлением!';
  reviewGrid.appendChild(empty);
  if(reviewSummary)reviewSummary.textContent='Оставить отзыв могут авторизованные пользователи Lumos.';
  return;
 }
 const avg=(rows.reduce((s,r)=>s+Number(r.rating||5),0)/rows.length).toFixed(1);
 if(reviewSummary)reviewSummary.textContent=`Средняя оценка: ${avg} ★ · Отзывов: ${rows.length}`;
 rows.forEach(r=>{
  const card=document.createElement('article');
  card.className='review-card';
  const head=document.createElement('div');
  head.className='review-card-head';
  const name=document.createElement('strong');
  const uname=r.lumos_profiles?.username||'Игрок Lumos';
  name.textContent=uname;
  if(r.lumos_profiles?.badge==='owner'){
   const b=document.createElement('span');
   b.className='review-owner-badge';
   b.title='Владелец Lumos Launcher';
   b.textContent='✓';
   name.appendChild(b);
  }
  const stars=document.createElement('span');
  stars.className='review-card-stars';
  stars.textContent='★'.repeat(Math.max(1,Math.min(5,Number(r.rating||5))));
  head.append(name,stars);
  const body=document.createElement('p');
  body.textContent=r.body||'';
  const date=document.createElement('small');
  date.textContent=r.created_at?new Date(r.created_at).toLocaleDateString('ru-RU'):'';
  card.append(head,body,date);
  reviewGrid.appendChild(card);
 });
}

async function loadReviews(){
 if(!reviewGrid||location.hostname==='lumos-site.test')return;
 try{
  const c=await getClient();
  const {data,error}=await c.from('lumos_reviews').select('id,rating,body,created_at,lumos_profiles(username,badge)').order('created_at',{ascending:false}).limit(12);
  if(!error&&Array.isArray(data))renderReviews(data);
 }catch{}
}

reviewForm?.addEventListener('submit',async e=>{
 e.preventDefault();
 if(!currentUser)return;
 const text=(reviewBody?.value||'').trim();
 if(text.length<5){if(reviewStatus)reviewStatus.textContent='Минимум 5 символов.';return;}
 const btn=document.querySelector('#review-submit');
 if(btn)btn.disabled=true;
 if(reviewStatus)reviewStatus.textContent='Публикуем…';
 try{
  const c=await getClient();
  const {error}=await c.from('lumos_reviews').upsert({user_id:currentUser.id,rating:selectedRating,body:text},{onConflict:'user_id'});
  if(error)throw error;
  if(reviewStatus)reviewStatus.textContent='Отзыв опубликован!';
  await loadReviews();
 }catch(err){
  if(reviewStatus)reviewStatus.textContent=errors[err?.code]||err?.message||'Не удалось сохранить отзыв.';
 }finally{
  if(btn)btn.disabled=false;
 }
});

async function handleRecoveryFromUrl(){
 if(location.hostname==='lumos-site.test')return;
 const hasRecoveryHash=location.hash.includes('type=recovery')||location.hash.includes('access_token=');
 const hasAuthCode=new URLSearchParams(location.search).has('code');
 if(!hasRecoveryHash&&!hasAuthCode)return;
 try{
  const c=await getClient();
  const {data,error}=await c.auth.getSession();
  // Remove one-time token/code from address bar & history immediately after exchange
  history.replaceState(null,'',location.pathname);
  if(error||!data?.session){
   setMode('forgot');
   dialog.showModal();
   status.textContent='Одноразовая ссылка устарела или уже использована. Запросите новую.';
   return;
  }
  setMode('reset');
  dialog.showModal();
  status.textContent='Ссылка подтверждена. Придумайте новый пароль (минимум 8 символов).';
 }catch{
  history.replaceState(null,'',location.pathname);
 }
}

void handleRecoveryFromUrl();
void loadReviews();
