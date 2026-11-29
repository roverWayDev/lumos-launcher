import {useEffect,useState} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {api,desktop,type Instance} from './api';
import {cloudError,type CloudProfile} from './cloud';
import {Icon} from './icons';
import {AsciiScene} from './ui/ascii/AsciiScene';

type Room={id:string;code:string;host_id:string;title:string;mc_version:string;loader:string;address:string;share_link:string;is_open:boolean;created_at:string};
type RoomMember={room_id:string;user_id:string;joined_at:string};
type LanInfo={localIp:string;worlds:{motd:string;port:number;address:string}[]};

function makeCode(){
 const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
 const buf=new Uint8Array(6);
 crypto.getRandomValues(buf);
 return Array.from(buf,b=>chars[b%chars.length]).join('');
}

export function RoomsPanel({client,uid,instances,selected,onImportShareLink,notify}:{client:SupabaseClient;uid:string;instances:Instance[];selected?:Instance;onImportShareLink:(link:string)=>void;notify:(m:string,e?:boolean)=>void}){
 const [rooms,setRooms]=useState<Room[]>([]);
 const [active,setActive]=useState<Room|null>(null);
 const [members,setMembers]=useState<RoomMember[]>([]);
 const [profiles,setProfiles]=useState<Record<string,CloudProfile>>({});
 const [joinCode,setJoinCode]=useState('');
 const [instanceId,setInstanceId]=useState(selected?.id||instances[0]?.id||'');
 const [title,setTitle]=useState(selected?`Мир · ${selected.name}`:'Совместный мир');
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
   if(!res.worlds.length)notify(`Локальный IP: ${res.localIp}. Откройте мир для сети (Open to LAN) в Minecraft, чтобы подставить порт автоматически.`);
  }catch(e){setError(String(e))}
  finally{setBusy('')}
 };

 const createRoom=async()=>{
  const inst=instances.find(i=>i.id===instanceId);
  if(!inst){setError('Сначала создайте сборку Minecraft.');return}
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
   notify(`Комната ${room.code} создана`);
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
   if(!data){setError('Комната с таким кодом не найдена или уже закрыта.');return}
   const room=data as Room;
   const {error:memErr}=await client.from('lumos_room_members').upsert({room_id:room.id,user_id:uid});
   if(memErr)throw memErr;
   setActive(room);setJoinCode('');
   notify(`Вы вошли в комнату ${room.code}`);
  }catch(e){setError(cloudError(e))}
  finally{setBusy('')}
 };

 const closeOrLeave=async()=>{
  if(!active)return;
  setBusy('leave');setError('');
  try{
   if(active.host_id===uid){
    await client.from('lumos_rooms').update({is_open:false}).eq('id',active.id);
    notify('Комната закрыта');
   }else{
    await client.from('lumos_room_members').delete().eq('room_id',active.id).eq('user_id',uid);
    notify('Вы вышли из комнаты');
   }
   setActive(null);setMembers([]);await loadRooms();
  }catch(e){setError(cloudError(e))}
  finally{setBusy('')}
 };

 return <section className="rooms-layout">
  <div className="rooms-grid">
   <div className="room-card">
    <div className="room-card-head">
     <div><h2>Войти по коду</h2><p className="muted">Введите код комнаты от друга — увидите версию, адрес подключения и состав сборки.</p></div>
     <span className="room-beacon" aria-hidden="true"><AsciiScene scene="comet" cols={18} rows={3} cell={6}/></span>
    </div>
    <form className="room-join-form" onSubmit={e=>{e.preventDefault();void joinByCode(joinCode)}}>
     <input value={joinCode} onChange={e=>setJoinCode(e.target.value.toUpperCase())} placeholder="Код, например LUMO7A" maxLength={10} required/>
     <button className="button primary" type="submit" disabled={!!busy||!joinCode.trim()}>{busy==='join'?'Входим…':'Войти в комнату'}</button>
    </form>
    {rooms.length>0&&<div className="room-list">
     <h3>Открытые комнаты · {rooms.length}</h3>
     {rooms.map(r=><button type="button" key={r.id} className={`room-row ${active?.id===r.id?'active':''}`} onClick={()=>void joinByCode(r.code)}>
      <div><strong>{r.title}</strong><small>{profiles[r.host_id]?.username||'Хост'} · Minecraft {r.mc_version} ({r.loader})</small></div>
      <code>{r.code}</code>
     </button>)}
    </div>}
   </div>

   <div className="room-card">
    <div className="room-card-head">
     <div><h2>Создать комнату</h2><p className="muted">Поделитесь кодом и адресом (LAN / Radmin / ZeroTier / сервер), чтобы друзья зашли в один клик.</p></div>
     <span className="room-beacon" aria-hidden="true"><AsciiScene scene="lantern" cols={12} rows={5} cell={6}/></span>
    </div>
    <form className="room-create-form" onSubmit={e=>{e.preventDefault();void createRoom()}}>
     <label className="field">Сборка<select value={instanceId} onChange={e=>{const id=e.target.value;setInstanceId(id);const found=instances.find(i=>i.id===id);if(found)setTitle(`Мир · ${found.name}`)}}>
      {instances.length?instances.map(i=><option key={i.id} value={i.id}>{i.name} · {i.version} ({i.loader})</option>):<option value="">Нет сборок</option>}
     </select></label>
     <label className="field">Название комнаты<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={80} required/></label>
     <div className="room-address-row">
      <label className="field">Адрес / IP:порт (опционально)<input value={address} onChange={e=>setAddress(e.target.value)} maxLength={160} placeholder={lan?.localIp?`${lan.localIp}:25565`:'Например, 26.14.88.10:51234'}/></label>
      {desktop&&<button type="button" className="button" disabled={!!busy} onClick={()=>void scanLan()}>{busy==='lan'?'Ищем…':'Найти LAN-мир'}</button>}
     </div>
     {lan&&lan.worlds.length>0&&<div className="lan-detected">{lan.worlds.map(w=><button type="button" key={w.port} className="text-button" onClick={()=>setAddress(w.address)}>Подставить: {w.motd} ({w.address})</button>)}</div>}
     <label className="checkbox-field"><input type="checkbox" checked={attachPack} onChange={e=>setAttachPack(e.target.checked)}/>Приложить ссылку на моды сборки (lumos://pack/…)</label>
     <button className="button primary" type="submit" disabled={!!busy||!instances.length}><Icon name="plus" size={17}/>{busy==='create'?'Создаём…':'Открыть комнату'}</button>
    </form>
   </div>
  </div>

  {active&&<section className="room-active-card" aria-label="Текущая комната">
   <header>
    <div>
     <span className="room-code-pill">{active.code}</span>
     <h3>{active.title}</h3>
     <small>Minecraft {active.mc_version} · {active.loader} · Хост: {profiles[active.host_id]?.username||'Игрок'}</small>
    </div>
    <div className="heading-actions">
     <button type="button" className="button" onClick={()=>{void navigator.clipboard.writeText(active.code).then(()=>notify('Код комнаты скопирован')).catch(()=>{})}}>Скопировать код</button>
     <button type="button" className="button danger subtle" disabled={!!busy} onClick={()=>void closeOrLeave()}>{active.host_id===uid?'Закрыть комнату':'Выйти'}</button>
    </div>
   </header>
   <div className="room-details-grid">
    <div>
     <h4>Подключение</h4>
     {active.address?<div className="room-address-copy"><code>{active.address}</code><button type="button" className="button" onClick={()=>{void navigator.clipboard.writeText(active.address).then(()=>notify('Адрес скопирован для «Прямого подключения» в Minecraft')).catch(()=>{})}}>Скопировать IP</button></div>:<p className="muted">Хост ещё не указал IP/порт. Уточните адрес в переписке.</p>}
     {active.share_link&&<button type="button" className="button primary" onClick={()=>onImportShareLink(active.share_link)}><Icon name="download" size={16}/>Установить сборку комнаты</button>}
    </div>
    <div>
     <h4>Участники · {members.length}</h4>
     <ul className="room-members">{members.map(m=><li key={m.user_id}><span>{profiles[m.user_id]?.username||'Игрок'}</span>{m.user_id===active.host_id&&<small>хост</small>}</li>)}</ul>
    </div>
   </div>
  </section>}
  {error&&<p className="inline-error" role="alert">{error}</p>}
 </section>;
}
