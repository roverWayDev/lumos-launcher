import {useEffect,useState} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {api,desktop,type Instance} from './api';
import {cloudError,type CloudProfile} from './cloud';
import {useI18n} from './i18n';
import {Icon} from './icons';
import {AsciiScene} from './ui/ascii/AsciiScene';

type Room={id:string;code:string;host_id:string;title:string;mc_version:string;loader:string;address:string;share_link:string;is_open:boolean;created_at:string};
type RoomMember={room_id:string;user_id:string;joined_at:string};
type LanInfo={localIp:string;addresses?:{label:string;ip:string}[];worlds:{motd:string;port:number;address:string}[]};

function makeCode(){
 const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
 const buf=new Uint8Array(6);
 crypto.getRandomValues(buf);
 return Array.from(buf,b=>chars[b%chars.length]).join('');
}

export function RoomsPanel({client,uid,instances,selected,onImportShareLink,onJoinAddress,notify}:{client:SupabaseClient;uid:string;instances:Instance[];selected?:Instance;onImportShareLink:(link:string)=>void;onJoinAddress?:(address:string,mcVersion:string)=>void;notify:(m:string,e?:boolean)=>void}){
 const {t}=useI18n();
 const [rooms,setRooms]=useState<Room[]>([]);
 const [active,setActive]=useState<Room|null>(null);
 const [members,setMembers]=useState<RoomMember[]>([]);
 const [profiles,setProfiles]=useState<Record<string,CloudProfile>>({});
 const [joinCode,setJoinCode]=useState('');
 const [instanceId,setInstanceId]=useState(selected?.id||instances[0]?.id||'');
 const [title,setTitle]=useState(selected?`${t('Мир','World')} · ${selected.name}`:t('Совместный мир','Co-op world'));
 const [address,setAddress]=useState('');
 const [attachPack,setAttachPack]=useState(true);
 const [lan,setLan]=useState<LanInfo|null>(null);
 const [busy,setBusy]=useState('');
 const [error,setError]=useState('');

 const loadRooms=async()=>{
  const {data,error}=await client.from('lumos_rooms').select('*').eq('is_open',true).order('created_at',{ascending:false}).limit(20);
  if(error)throw error;
  const list=(data||[]) as Room[];
  setRooms(list);
  const hostIds=[...new Set(list.map(r=>r.host_id))];
  if(hostIds.length){
   const {data:profs}=await client.from('lumos_profiles').select('*').in('id',hostIds);
   const map:Record<string,CloudProfile>={};
   for(const p of (profs||[]) as CloudProfile[])map[p.id]=p;
   setProfiles(prev=>({...prev,...map}));
  }
 };

 const loadMembers=async(roomId:string)=>{
  const {data,error}=await client.from('lumos_room_members').select('*').eq('room_id',roomId);
  if(error)throw error;
  const rows=(data||[]) as RoomMember[];
  setMembers(rows);
  const ids=[...new Set(rows.map(m=>m.user_id))];
  if(ids.length){
   const {data:profs}=await client.from('lumos_profiles').select('*').in('id',ids);
   const map:Record<string,CloudProfile>={};
   for(const p of (profs||[]) as CloudProfile[])map[p.id]=p;
   setProfiles(prev=>({...prev,...map}));
  }
 };

 useEffect(()=>{
  void loadRooms().catch(e=>setError(cloudError(e)));
  const channel=client.channel('lumos-rooms-'+uid)
   .on('postgres_changes',{event:'*',schema:'public',table:'lumos_rooms'},()=>{void loadRooms().catch(()=>{})})
   .on('postgres_changes',{event:'*',schema:'public',table:'lumos_room_members'},()=>{if(active)void loadMembers(active.id).catch(()=>{})})
   .subscribe();
  return()=>{void client.removeChannel(channel)};
 },[client,uid,active?.id]);

 useEffect(()=>{
  if(active)void loadMembers(active.id).catch(e=>setError(cloudError(e)));
 },[active?.id]);

 const scanLan=async()=>{
  if(!desktop)return;
  setBusy('lan');setError('');
  try{
   const res=await api<LanInfo>('detect_lan_worlds');
   setLan(res);
   if(res.worlds[0]&&!address.trim()){setAddress(res.worlds[0].address)}
   if(!res.worlds.length)notify(t(`Локальный IP: ${res.localIp}. Откройте мир для сети (Open to LAN) в Minecraft, чтобы подставить порт автоматически.`,`Local IP: ${res.localIp}. Open a world to LAN in Minecraft to auto-fill its port.`));
  }catch(e){setError(String(e))}
  finally{setBusy('')}
 };

 const createRoom=async()=>{
  const inst=instances.find(i=>i.id===instanceId);
  if(!inst){setError(t('Сначала создайте сборку Minecraft.','Create a Minecraft instance first.'));return}
  setBusy('create');setError('');
  try{
   let shareLink='';
   if(attachPack&&desktop){
    try{const res=await api<{link:string}>('create_share_link',{id:inst.id});shareLink=res.link}catch{}
   }
   const code=makeCode();
   const {data,error}=await client.from('lumos_rooms').insert({
    code,host_id:uid,title:title.trim()||inst.name,mc_version:inst.version,loader:inst.loader,address:address.trim(),share_link:shareLink,is_open:true
   }).select('*').single();
   if(error)throw error;
   const room=data as Room;
   await client.from('lumos_room_members').upsert({room_id:room.id,user_id:uid});
   setActive(room);
   notify(t(`Комната ${room.code} создана`,`Room ${room.code} created`));
   await loadRooms();
  }catch(e){setError(cloudError(e))}
  finally{setBusy('')}
 };

 const joinByCode=async(rawCode:string)=>{
  const code=rawCode.trim().toUpperCase();
  if(!code)return;
  setBusy('join');setError('');
  try{
   const {data,error}=await client.from('lumos_rooms').select('*').eq('code',code).eq('is_open',true).maybeSingle();
   if(error)throw error;
   if(!data){setError(t('Комната с таким кодом не найдена или уже закрыта.','Room not found or already closed.'));return}
   const room=data as Room;
   const {error:memErr}=await client.from('lumos_room_members').upsert({room_id:room.id,user_id:uid});
   if(memErr)throw memErr;
   setActive(room);setJoinCode('');
   notify(t(`Вы вошли в комнату ${room.code}`,`Joined room ${room.code}`));
  }catch(e){setError(cloudError(e))}
  finally{setBusy('')}
 };

 const closeOrLeave=async()=>{
  if(!active)return;
  setBusy('leave');setError('');
  try{
   if(active.host_id===uid){
    await client.from('lumos_rooms').update({is_open:false}).eq('id',active.id);
    notify(t('Комната закрыта','Room closed'));
   }else{
    await client.from('lumos_room_members').delete().eq('room_id',active.id).eq('user_id',uid);
    notify(t('Вы вышли из комнаты','Left the room'));
   }
   setActive(null);setMembers([]);await loadRooms();
  }catch(e){setError(cloudError(e))}
  finally{setBusy('')}
 };

 return <section className="rooms-layout">
  <div className="rooms-grid">
   <div className="room-card">
    <div className="room-card-head">
     <div><h2>{t('Войти по коду','Join by code')}</h2><p className="muted">{t('Введите код комнаты от друга — увидите версию, адрес подключения и состав сборки.','Enter a friend’s room code to see its Minecraft version, server address, and modpack link.')}</p></div>
     <span className="room-beacon" aria-hidden="true"><AsciiScene scene="comet" cols={18} rows={3} cell={6}/></span>
    </div>
    <form className="room-join-form" onSubmit={e=>{e.preventDefault();void joinByCode(joinCode)}}>
     <input value={joinCode} onChange={e=>setJoinCode(e.target.value.toUpperCase())} placeholder={t('Код, например LUMO7A','Code, e.g. LUMO7A')} maxLength={10} required/>
     <button className="button primary" type="submit" disabled={!!busy||!joinCode.trim()}>{busy==='join'?t('Входим…','Joining…'):t('Войти в комнату','Join room')}</button>
    </form>
    {rooms.length>0&&<div className="room-list">
     <h3>{t('Открытые комнаты','Open rooms')} · {rooms.length}</h3>
     {rooms.map(r=><button type="button" key={r.id} className={`room-row ${active?.id===r.id?'active':''}`} onClick={()=>void joinByCode(r.code)}>
      <div><strong>{r.title}</strong><small>{profiles[r.host_id]?.username||t('Хост','Host')} · Minecraft {r.mc_version} ({r.loader})</small></div>
      <code>{r.code}</code>
     </button>)}
    </div>}
   </div>

   <div className="room-card">
    <div className="room-card-head">
     <div><h2>{t('Создать комнату','Create room')}</h2><p className="muted">{t('Поделитесь кодом и адресом (LAN / Radmin / ZeroTier / сервер), чтобы друзья зашли в один клик.','Share a room code and address (LAN / Radmin / ZeroTier / server) so friends can join fast.')}</p></div>
     <span className="room-beacon" aria-hidden="true"><AsciiScene scene="lantern" cols={12} rows={5} cell={6}/></span>
    </div>
    <form className="room-create-form" onSubmit={e=>{e.preventDefault();void createRoom()}}>
     <label className="field">{t('Сборка','Instance')}<select value={instanceId} onChange={e=>{const id=e.target.value;setInstanceId(id);const found=instances.find(i=>i.id===id);if(found)setTitle(`${t('Мир','World')} · ${found.name}`)}}>
      {instances.length?instances.map(i=><option key={i.id} value={i.id}>{i.name} · {i.version} ({i.loader})</option>):<option value="">{t('Нет сборок','No instances')}</option>}
     </select></label>
     <label className="field">{t('Название комнаты','Room title')}<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={80} required/></label>
     <div className="room-address-row">
      <label className="field">{t('Адрес / IP:порт (опционально)','Address / IP:port (optional)')}<input value={address} onChange={e=>setAddress(e.target.value)} maxLength={160} placeholder={lan?.localIp?`${lan.localIp}:25565`:t('Например, 26.14.88.10:51234','e.g. 26.14.88.10:51234')}/></label>
      {desktop&&<button type="button" className="button" disabled={!!busy} onClick={()=>void scanLan()}>{busy==='lan'?t('Ищем…','Scanning…'):t('Найти LAN-мир','Detect LAN world')}</button>}
     </div>
     {lan&&lan.addresses&&lan.addresses.length>0&&<div className="lan-detected">{lan.addresses.map(a=><button type="button" key={a.ip} className="text-button" onClick={()=>setAddress(address.includes(':')?`${a.ip}:${address.split(':')[1]}`:`${a.ip}:25565`)}>{a.label}: {a.ip}</button>)}</div>}
     {lan&&lan.worlds.length>0&&<div className="lan-detected">{lan.worlds.map(w=><button type="button" key={w.port} className="text-button" onClick={()=>setAddress(w.address)}>{t('Подставить:','Use:')} {w.motd} ({w.address})</button>)}</div>}
     <label className="checkbox-field"><input type="checkbox" checked={attachPack} onChange={e=>setAttachPack(e.target.checked)}/>{t('Приложить ссылку на моды сборки (lumos://pack/…)','Attach shareable modpack link (lumos://pack/…)')}</label>
     <div className="heading-actions">
      <button className="button primary" type="submit" disabled={!!busy||!instances.length}><Icon name="plus" size={17}/>{busy==='create'?t('Создаём…','Creating…'):t('Открыть комнату','Open room')}</button>
      {desktop&&instanceId&&<button type="button" className="button" disabled={!!busy} title={t('LAN World Plug-n-Play (mcwifipnp): автопроброс UPnP, работа без лицензии и VPN (1.15.2 – 26.x)','LAN World Plug-n-Play (mcwifipnp): UPnP hosting, offline-mode toggle & UUID fixer (1.15.2 – 26.x)')} onClick={()=>{setBusy('mcwifipnp');void api('install_content',{id:instanceId,project:'mcwifipnp',kind:'mod'}).then(()=>notify(t('LAN Plug-n-Play (mcwifipnp) установлен! Откройте мир для сети и включите Offline/UPnP в настройках LAN.','LAN World Plug-n-Play installed! Enable Offline/UPnP in the Open to LAN menu.'))).catch(e=>setError(String(e))).finally(()=>setBusy(''))}}><Icon name="download" size={15}/>{busy==='mcwifipnp'?t('Устанавливаем…','Installing…'):t('LAN Plug-n-Play (без VPN)','Install LAN Plug-n-Play')}</button>}
      {desktop&&instanceId&&<button type="button" className="button" disabled={!!busy} title={t('e4all: открывает локальный мир по ссылке без портов и без лицензии Microsoft (1.12.2 – 26.x)','e4all: share your LAN world by link with offline/local account support and no port forwarding')} onClick={()=>{setBusy('e4all');void api('install_content',{id:instanceId,project:'e4all',kind:'mod'}).then(()=>notify(t('Мод e4all установлен! Откройте мир для сети в игре, чтобы получить адрес без лицензии.','e4all installed! Open your world to LAN to get a shareable address (offline accounts supported).'))).catch(e=>setError(String(e))).finally(()=>setBusy(''))}}><Icon name="download" size={15}/>{busy==='e4all'?t('Устанавливаем…','Installing…'):t('e4all (без лицензии и портов)','Install e4all (Offline LAN)')}</button>}
     </div>
     {desktop&&<p className="form-hint">{t('Оба мода работают с локальными никами (без лицензии Microsoft). Для старых Forge-сборок 1.16.5–1.20.1 также подойдёт Open2Online (CurseForge).','Both work with local offline profiles (no Microsoft license required). For legacy 1.16.5–1.20.1 Forge packs, Open2Online (CurseForge) also works.')}</p>}
    </form>
   </div>
  </div>

  {active&&<section className="room-active-card" aria-label={t('Текущая комната','Active room')}>
   <header>
    <div>
     <span className="room-code-pill">{active.code}</span>
     <h3>{active.title}</h3>
     <small>Minecraft {active.mc_version} · {active.loader} · {t('Хост:','Host:')} {profiles[active.host_id]?.username||t('Игрок','Player')}</small>
    </div>
    <div className="heading-actions">
     <button type="button" className="button" onClick={()=>{void navigator.clipboard.writeText(active.code).then(()=>notify(t('Код комнаты скопирован','Room code copied'))).catch(()=>{})}}>{t('Скопировать код','Copy code')}</button>
     <button type="button" className="button danger subtle" disabled={!!busy} onClick={()=>void closeOrLeave()}>{active.host_id===uid?t('Закрыть комнату','Close room'):t('Выйти','Leave')}</button>
    </div>
   </header>
   <div className="room-details-grid">
    <div>
     <h4>{t('Подключение','Connection')}</h4>
     {active.address?<div className="room-address-copy"><code>{active.address}</code>{onJoinAddress&&<button type="button" className="button primary" onClick={()=>onJoinAddress(active.address,active.mc_version)}><Icon name="play" size={15}/>{t('Войти в мир','Join world')}</button>}<button type="button" className="button" onClick={()=>{void navigator.clipboard.writeText(active.address).then(()=>notify(t('Адрес скопирован для «Прямого подключения» в Minecraft','Address copied for Direct Connect in Minecraft'))).catch(()=>{})}}>{t('Скопировать IP','Copy IP')}</button></div>:<p className="muted">{t('Хост ещё не указал IP/порт. Уточните адрес в переписке.','Host has not entered an IP/port yet. Ask in chat.')}</p>}
     {active.share_link&&<button type="button" className="button primary" onClick={()=>onImportShareLink(active.share_link)}><Icon name="download" size={16}/>{t('Установить сборку комнаты','Install room modpack')}</button>}
    </div>
    <div>
     <h4>{t('Участники','Members')} · {members.length}</h4>
     <ul className="room-members">{members.map(m=><li key={m.user_id}><span>{profiles[m.user_id]?.username||t('Игрок','Player')}</span>{m.user_id===active.host_id&&<small>{t('хост','host')}</small>}</li>)}</ul>
    </div>
   </div>
  </section>}
  {error&&<p className="inline-error" role="alert">{error}</p>}
 </section>;
}
