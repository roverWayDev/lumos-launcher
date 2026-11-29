import {useEffect,useRef,useState} from 'react';
import {api,type Profile} from './api';
import {Icon} from './icons';

type DeviceSession={deviceCode:string;userCode:string;verificationUri:string;expiresIn:number;interval:number;message?:string};

export function MicrosoftAuthPanel({settings,onAuthorized}:{settings:Record<string,string>;onAuthorized:()=>Promise<void>}){
 const [clientId,setClientId]=useState(settings.msClientId||'');
 const [flow,setFlow]=useState<DeviceSession|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [status,setStatus]=useState('');
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const cancelled=useRef(false);

 useEffect(()=>{
  cancelled.current=false;
  return()=>{
   cancelled.current=true;
   if(timer.current)clearTimeout(timer.current);
  };
 },[]);

 const poll=(deviceCode:string,cid:string,delaySec:number)=>{
  if(cancelled.current)return;
  timer.current=setTimeout(async()=>{
   if(cancelled.current)return;
   try{
    const res=await api<{status:string;profile?:Profile}>('ms_auth_poll',{deviceCode,clientId:cid||null});
    if(cancelled.current)return;
    if(res.status==='authorized'){
     setFlow(null);setBusy(false);setStatus(`Вы вошли как ${res.profile?.nickname||'игрок Minecraft'}.`);
     await onAuthorized();
     return;
    }
    const nextDelay=res.status==='slow_down'?delaySec+5:delaySec;
    poll(deviceCode,cid,nextDelay);
   }catch(e){
    if(cancelled.current)return;
    setFlow(null);setBusy(false);setError(e instanceof Error?e.message:String(e));
   }
  },Math.max(3,delaySec)*1000);
 };

 const start=async()=>{
  setBusy(true);setError('');setStatus('');
  if(timer.current)clearTimeout(timer.current);
  try{
   const next=await api<DeviceSession>('ms_auth_start',{clientId:clientId.trim()||null});
   setFlow(next);
   if(next.userCode){
    void navigator.clipboard.writeText(next.userCode).catch(()=>{});
   }
   poll(next.deviceCode,clientId.trim(),next.interval||5);
  }catch(e){
   setBusy(false);setError(e instanceof Error?e.message:String(e));
  }
 };

 const cancel=()=>{
  if(timer.current)clearTimeout(timer.current);
  setFlow(null);setBusy(false);setStatus('');
 };

 return <section className="ms-auth-panel">
  <div className="local-account-intro">
   <span className="account-avatar"><Icon name="shield" size={24}/></span>
   <div>
    <h3>Вход Microsoft (опционально)</h3>
    <p>Нужен только для официальных online-серверов. Основной режим Lumos — локальный ник и аккаунт Lumos.</p>
   </div>
  </div>
  {!flow?<>
   <details className="ms-client-details" open={!settings.msClientId}>
    <summary>Azure Client ID (для Device Code Flow)</summary>
    <label className="field">Client ID приложения Microsoft
     <input value={clientId} onChange={e=>setClientId(e.target.value)} placeholder="00000000-0000-0000-0000-000000000000" autoComplete="off"/>
    </label>
    <p className="form-hint">Если сборка без встроенного Client ID, укажите свой публичный Client ID из Azure App Registration (Mobile and desktop / Public client flows).</p>
   </details>
   <button type="button" className="button primary" disabled={busy} onClick={()=>void start()}>
    <Icon name="external" size={17}/>{busy?'Подготовка кода…':'Войти через Microsoft'}
   </button>
  </>:<div className="ms-device-box">
   <p className="muted">Откройте страницу входа Microsoft и введите код (он уже скопирован в буфер, если доступно):</p>
   <div className="ms-code-row">
    <code className="ms-user-code">{flow.userCode}</code>
    <button type="button" className="button" onClick={()=>{void navigator.clipboard.writeText(flow.userCode).catch(()=>{});window.open(flow.verificationUri,'_blank','noopener')}}>Открыть {flow.verificationUri}</button>
   </div>
   <div className="account-loading" role="status"><span className="spinner"/>Ожидаем подтверждение входа в браузере…</div>
   <button type="button" className="text-button" onClick={cancel}>Отмена</button>
  </div>}
  {status&&<p className="account-notice" role="status">{status}</p>}
  {error&&<p className="inline-error" role="alert">{error}</p>}
  <p className="form-hint">Токены шифруются через Windows DPAPI и не попадают в логи.</p>
 </section>;
}
