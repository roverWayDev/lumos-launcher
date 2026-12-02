import {useEffect,useState} from 'react';
import {api,desktop} from './api';
import {Icon} from './icons';
import {tr,type Lang} from './i18n';

type PingResult={
 address:string;
 online:boolean;
 latencyMs?:number;
 playersOnline?:number;
 playersMax?:number;
 version?:string;
 motd?:string;
 error?:string;
};

export function ServerStatusPanel({lang='ru',savedServers,onSaveServers,notify,onJoin,canJoin=false}:{lang?:Lang;savedServers:string;onSaveServers:(next:string)=>Promise<void>;notify:(m:string,e?:boolean)=>void;onJoin?:(addr:string)=>void;canJoin?:boolean}){
 const t=(ru:string,en:string)=>tr(lang,ru,en);
 const list=savedServers.split(',').map(s=>s.trim()).filter(Boolean);
 const [statuses,setStatuses]=useState<PingResult[]>([]);
 const [loading,setLoading]=useState(false);
 const [draft,setDraft]=useState('');

 const refresh=async(addrs:string[])=>{
  if(!desktop||!addrs.length){setStatuses([]);return;}
  setLoading(true);
  try{setStatuses(await api<PingResult[]>('ping_servers',{addresses:addrs}))}
  catch{setStatuses([])}
  finally{setLoading(false)}
 };

 useEffect(()=>{void refresh(list)},[savedServers]);

 const addServer=()=>{
  const clean=draft.trim().replace(/,/g,'');
  if(!clean||list.includes(clean))return;
  const next=[...list,clean].slice(0,8).join(',');
  setDraft('');
  void onSaveServers(next).catch(e=>notify(String(e),true));
 };

 const removeServer=(addr:string)=>{
  const next=list.filter(s=>s!==addr).join(',');
  void onSaveServers(next).catch(e=>notify(String(e),true));
 };

 return <section className="home-servers" aria-label={t('Статус серверов Minecraft','Minecraft Server Status')}>
  <div className="home-servers-head">
   <div>
    <strong>{t('Серверы Minecraft','Minecraft Servers')}</strong>
    <small>{t('Пинг, онлайн и быстрый вход в один клик','Live ping, player count & 1-click join')}</small>
   </div>
   <div className="home-servers-actions">
    {!list.length&&<button type="button" className="button" onClick={()=>void onSaveServers('mc.hypixel.net,play.funtime.su,play.reallyworld.ru')}>{t('Добавить популярные серверы','Add popular servers')}</button>}
    {list.length>0&&<button type="button" className="icon-button" title={t('Обновить статус серверов','Refresh servers')} disabled={loading} onClick={()=>void refresh(list)}><Icon name="refresh" size={16}/></button>}
   </div>
  </div>
  <form className="home-servers-form" onSubmit={e=>{e.preventDefault();addServer()}}>
   <input aria-label={t('Адрес сервера','Server address')} value={draft} onChange={e=>setDraft(e.target.value)} placeholder={t('Добавить IP:порт (например, mc.example.net)','Add host:port (e.g., mc.hypixel.net)')} maxLength={120}/>
   <button type="submit" className="button" disabled={!draft.trim()}><Icon name="plus" size={15}/>{t('Добавить','Add')}</button>
  </form>
  {list.length>0?<div className="home-servers-grid">
   {list.map(addr=>{
    const st=statuses.find(x=>x.address===addr);
    const latClass=st?.latencyMs!==undefined?(st.latencyMs<80?'lat-good':st.latencyMs<180?'lat-warn':'lat-poor'):'';
    return <article key={addr} className={`server-ping-card ${st?.online?'is-online':st?'is-offline':''}`} title={st?.motd||addr}>
     <div className="server-ping-main">
      <span className="server-ping-dot" aria-hidden="true"/>
      <div>
       <div className="server-ping-title"><strong>{addr}</strong>{st?.online&&st.latencyMs!==undefined&&<span className={`server-latency-badge ${latClass}`}>{st.latencyMs} {t('мс','ms')}</span>}</div>
       <small>{loading&&!st?t('Проверяем…','Pinging…'):st?.online?`${st.playersOnline??0}/${st.playersMax??0} ${t('игроков','players')}${st.version?` · ${st.version}`:''}`:st?.error||t('Не в сети','Offline')}</small>
      </div>
     </div>
     <div className="server-ping-btns">
      {onJoin&&<button type="button" className="button" disabled={!canJoin} title={canJoin?t('Запустить выбранную сборку и сразу зайти на сервер','Launch selected instance and connect to server'):t('Выберите установленную сборку','Select an installed instance first')} onClick={()=>onJoin(addr)}><Icon name="play" size={13}/>{t('Войти','Join')}</button>}
      <button type="button" className="icon-button" title={t('Скопировать адрес','Copy address')} aria-label={`Copy ${addr}`} onClick={()=>{void navigator.clipboard.writeText(addr).then(()=>notify(t(`Адрес ${addr} скопирован`,`Copied ${addr}`))).catch(()=>{})}}><Icon name="external" size={14}/></button>
      <button type="button" className="icon-button" title={t('Удалить сервер','Remove server')} aria-label={`Remove ${addr}`} onClick={()=>removeServer(addr)}><Icon name="close" size={14}/></button>
     </div>
    </article>;
   })}
  </div>:<pre className="ascii-strip small" aria-hidden="true">{t('╭─ добавьте сервер, чтобы видеть пинг и онлайн ─╮','╭─ add a server address to monitor ping & players ─╮')}</pre>}
 </section>;
}
