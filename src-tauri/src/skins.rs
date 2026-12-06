// Встроенный jar собственного мода скинов (собирается из mod/).
const LUMOS_SKINS_JAR:&[u8]=include_bytes!("../resources/lumos-skins-0.1.0.jar");
use crate::store::{Store,Result,err,safe_name};
use serde_json::{json,Value};
use tauri::Manager;
pub fn validate(bytes:&[u8])->Result<()> {
    if bytes.len()>2*1024*1024 || bytes.len()<24 || &bytes[..8]!=b"\x89PNG\r\n\x1a\n" {return Err("Выберите PNG размером до 2 МБ".into());}
    let width=u32::from_be_bytes(bytes[16..20].try_into().map_err(err)?);let height=u32::from_be_bytes(bytes[20..24].try_into().map_err(err)?);
    if width!=64||![32,64].contains(&height){return Err("Скин должен иметь размер 64×64 или 64×32 пикселя".into());}
    let decoder=png::Decoder::new(std::io::Cursor::new(bytes));let mut reader=decoder.read_info().map_err(err)?;let mut buf=vec![0;reader.output_buffer_size()];reader.next_frame(&mut buf).map_err(err)?;Ok(())
}
/// Преобразует классический скин 64×32 в современный формат 64×64, чтобы руки и ноги не растягивались в игре.
pub fn normalize_skin_64x64(bytes:&[u8])->Result<Vec<u8>> {
    validate(bytes)?;
    let height=u32::from_be_bytes(bytes[20..24].try_into().map_err(err)?);
    if height==64 { return Ok(bytes.to_vec()); }
    let img=image::load_from_memory_with_format(bytes,image::ImageFormat::Png).map_err(err)?.to_rgba8();
    let mut out=image::RgbaImage::new(64,64);
    for y in 0..32 { for x in 0..64 { out.put_pixel(x,y,*img.get_pixel(x,y)); } }
    let copy_part=|src_x:u32,src_y:u32,dst_x:u32,dst_y:u32,w:u32,h:u32,dst:&mut image::RgbaImage|{
        for dy in 0..h { for dx in 0..w { dst.put_pixel(dst_x+dx,dst_y+dy,*img.get_pixel(src_x+dx,src_y+dy)); } }
    };
    // Копирование правой ноги (0..16,16..32) в левую ногу (16..32,48..64)
    copy_part(4,16,20,48,4,4,&mut out); copy_part(8,16,24,48,4,4,&mut out);
    copy_part(0,20,24,52,4,12,&mut out); copy_part(4,20,20,52,4,12,&mut out);
    copy_part(8,20,16,52,4,12,&mut out); copy_part(12,20,28,52,4,12,&mut out);
    // Копирование правой руки (40..56,16..32) в левую руку (32..48,48..64)
    copy_part(44,16,36,48,4,4,&mut out); copy_part(48,16,40,48,4,4,&mut out);
    copy_part(40,20,40,52,4,12,&mut out); copy_part(44,20,36,52,4,12,&mut out);
    copy_part(48,20,32,52,4,12,&mut out); copy_part(52,20,44,52,4,12,&mut out);
    let mut encoded=std::io::Cursor::new(Vec::new());
    image::DynamicImage::ImageRgba8(out).write_to(&mut encoded,image::ImageFormat::Png).map_err(err)?;
    Ok(encoded.into_inner())
}
#[tauri::command]pub fn list_skins(s:tauri::State<Store>)->Result<Value>{let mut list=Vec::new();for item in std::fs::read_dir(s.root.join("skins")).map_err(err)?.flatten(){let p=item.path();if p.extension().and_then(|x|x.to_str())==Some("png"){list.push(p.file_name().unwrap_or_default().to_string_lossy().to_string());}}list.sort();Ok(json!(list))}
#[tauri::command]pub async fn import_skin(app:tauri::AppHandle)->Result<Option<String>>{tauri::async_runtime::spawn_blocking(move||{let Some(path)=rfd::FileDialog::new().add_filter("Minecraft skin",&["png"]).pick_file()else{return Ok(None)};let bytes=normalize_skin_64x64(&std::fs::read(&path).map_err(err)?)?;let name=format!("{}.png",uuid::Uuid::new_v4());std::fs::write(app.state::<Store>().root.join("skins").join(&name),bytes).map_err(err)?;Ok(Some(name))}).await.map_err(err)?}
async fn fetch_skin_bytes(s:&Store,url:&str)->Result<Vec<u8>> {
    let parsed=reqwest::Url::parse(url).map_err(|_|"Некорректный адрес скина".to_string())?;
    if parsed.scheme()!="https"||!parsed.username().is_empty()||parsed.password().is_some(){return Err("Разрешены только HTTPS-адреса".into());}
    let mut response=s.client.get(parsed).timeout(std::time::Duration::from_secs(12)).send().await.map_err(err)?.error_for_status().map_err(err)?;
    if response.content_length().is_some_and(|n|n>2*1024*1024){return Err("Файл больше 2 МБ".into());}
    let mut bytes=Vec::new();
    while let Some(chunk)=response.chunk().await.map_err(err)?{bytes.extend_from_slice(&chunk);if bytes.len()>2*1024*1024{return Err("Файл больше 2 МБ".into());}}
    Ok(bytes)
}
fn store_skin(s:&Store,bytes:&[u8],model:&str)->Result<String> {
    let normalized=normalize_skin_64x64(bytes)?;
    let name=format!("{}.png",uuid::Uuid::new_v4());
    std::fs::write(s.root.join("skins").join(&name),normalized).map_err(err)?;
    s.conn()?.execute("INSERT INTO settings(key,value) VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=excluded.value",rusqlite::params![format!("skinModel:{name}"),model]).map_err(err)?;
    Ok(name)
}
#[tauri::command]pub async fn import_skin_from_url(s:tauri::State<'_,Store>,url:String)->Result<String> {
    let bytes=fetch_skin_bytes(&s,url.trim()).await?;
    store_skin(&s,&bytes,"default")
}
#[tauri::command]pub async fn import_skin_by_nickname(s:tauri::State<'_,Store>,nickname:String)->Result<String> {
    use base64::Engine;
    let nick=nickname.trim();
    if nick.len()<3||nick.len()>16||!nick.bytes().all(|b|b.is_ascii_alphanumeric()||b==b'_'){return Err("Ник Minecraft: 3–16 латинских букв, цифр или _".into());}
    let profile:Value=s.client.get(format!("https://api.mojang.com/users/profiles/minecraft/{nick}")).timeout(std::time::Duration::from_secs(12)).send().await.map_err(err)?
        .error_for_status().map_err(|_|"Игрок с таким ником не найден".to_string())?.json().await.map_err(err)?;
    let id=profile["id"].as_str().ok_or("Игрок с таким ником не найден")?.to_string();
    let session:Value=s.client.get(format!("https://sessionserver.mojang.com/session/minecraft/profile/{id}")).timeout(std::time::Duration::from_secs(12)).send().await.map_err(err)?
        .error_for_status().map_err(err)?.json().await.map_err(err)?;
    let encoded=session["properties"].as_array().and_then(|p|p.iter().find(|x|x["name"]=="textures")).and_then(|x|x["value"].as_str()).ok_or("У игрока нет скина")?;
    let textures:Value=serde_json::from_slice(&base64::engine::general_purpose::STANDARD.decode(encoded).map_err(err)?).map_err(err)?;
    let skin=&textures["textures"]["SKIN"];
    let url=skin["url"].as_str().ok_or("У игрока нет скина")?.replacen("http://","https://",1);
    let model=if skin["metadata"]["model"]=="slim"{"slim"}else{"default"};
    let bytes=fetch_skin_bytes(&s,&url).await?;
    store_skin(&s,&bytes,model)
}
#[tauri::command]pub fn delete_skin(s:tauri::State<Store>,name:String)->Result<()> {
    safe_name(&name)?;
    let backup=s.root.join("backups").join(format!("removed-skin-{}",uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&backup).map_err(err)?;
    std::fs::rename(s.root.join("skins").join(&name),backup.join(&name)).map_err(err)?;
    s.conn()?.execute("DELETE FROM settings WHERE key=?1",[format!("skinModel:{name}")]).map_err(err)?;
    Ok(())
}
#[tauri::command]pub fn read_skin(s:tauri::State<Store>,name:String)->Result<Vec<u8>>{safe_name(&name)?;std::fs::read(s.root.join("skins").join(name)).map_err(err)}
#[tauri::command]pub fn save_skin(s:tauri::State<Store>,bytes:Vec<u8>)->Result<String>{let normalized=normalize_skin_64x64(&bytes)?;let name=format!("{}.png",uuid::Uuid::new_v4());std::fs::write(s.root.join("skins").join(&name),normalized).map_err(err)?;Ok(name)}
#[tauri::command]pub fn import_default_skin(s:tauri::State<Store>,model:String)->Result<String>{
    let (name,paths)=match model.as_str(){"steve"=>("Steve",["assets/minecraft/textures/entity/player/wide/steve.png","assets/minecraft/textures/entity/steve.png"]),"alex"=>("Alex",["assets/minecraft/textures/entity/player/slim/alex.png","assets/minecraft/textures/entity/alex.png"]),_=>return Err("Неизвестная модель".into())};
    let versions=s.root.join("cache/versions");
    for entry in std::fs::read_dir(versions).map_err(|_|"Сначала установите современную версию Minecraft: стандартные скины берутся из официальных игровых файлов.")?.flatten(){let file=entry.path().join("client.jar");if let Ok(f)=std::fs::File::open(file){if let Ok(mut archive)=zip::ZipArchive::new(f){for path in paths{if let Ok(mut png)=archive.by_name(path){use std::io::Read;let mut bytes=Vec::new();png.read_to_end(&mut bytes).map_err(err)?;validate(&bytes)?;let filename=format!("{name}.png");std::fs::write(s.root.join("skins").join(&filename),bytes).map_err(err)?;s.conn()?.execute("INSERT INTO settings(key,value) VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=excluded.value",rusqlite::params![format!("skinModel:{filename}"),if model=="alex"{"slim"}else{"default"}]).map_err(err)?;return Ok(filename);}}}}}
    Err("В установленных версиях не найден стандартный скин. Установите современную Vanilla-сборку или импортируйте PNG.".into())
}
#[tauri::command]pub async fn export_skin(app:tauri::AppHandle,name:String)->Result<bool>{safe_name(&name)?;tauri::async_runtime::spawn_blocking(move||{let Some(path)=rfd::FileDialog::new().add_filter("PNG",&["png"]).set_file_name("lumos-skin.png").save_file()else{return Ok(false)};std::fs::copy(app.state::<Store>().root.join("skins").join(name),path).map_err(err)?;Ok(true)}).await.map_err(err)?}
fn skin_config(mut config:Value,model:&str,remote:Option<&str>)->Result<Value>{
 let object=config.as_object_mut().ok_or("Конфигурация CustomSkinLoader должна быть объектом JSON")?;
 object.insert("enableTransparentSkin".into(),json!(true));
 object.insert("enableCape".into(),json!(true));
 object.insert("enableDynamicSkull".into(),json!(true));
 object.insert("enableLocalProfileCache".into(),json!(false));
 object.insert("forceLoadAllTextures".into(),json!(true));
 object.insert("cacheExpiry".into(),json!(30));
 let list=object.entry("loadlist").or_insert_with(||json!([])).as_array_mut().ok_or("Повреждён loadlist CustomSkinLoader. Исходный файл не изменён.")?;
 // Providers we manage are always rebuilt so the order and roots stay under our control.
 let managed=["Lumos Local","Lumos Online","Mojang","ElyBy","TLauncher","LittleSkin"];
 list.retain(|item|!item["name"].as_str().is_some_and(|name|managed.contains(&name)));
 let mut entries=vec![json!({"name":"Lumos Local","type":"Legacy","checkPNG":true,"skin":"LocalSkin/skins/{USERNAME}.png","cape":"LocalSkin/capes/{USERNAME}.png","model":if model=="slim"{"slim"}else{"default"}})];
 if let Some(root)=remote{let url=reqwest::Url::parse(root).map_err(err)?;if url.scheme()!="https"||!url.host_str().unwrap_or("").ends_with(".supabase.co"){return Err("Недопустимый адрес сервиса скинов".into())}entries.push(json!({"name":"Lumos Online","type":"CustomSkinAPI","root":format!("{}/functions/v1/lumos-skin/",url.origin().ascii_serialization())}));}
 entries.push(json!({"name":"Mojang","type":"MojangAPI","apiRoot":"https://api.mojang.com/","sessionRoot":"https://sessionserver.mojang.com/"}));
 entries.push(json!({"name":"ElyBy","type":"ElyByAPI","root":"https://skinsystem.ely.by/textures/"}));
 entries.push(json!({"name":"TLauncher","type":"ElyByAPI","root":"https://auth.tlauncher.org/skin/profile/texture/login/"}));
 entries.push(json!({"name":"LittleSkin","type":"CustomSkinAPI","root":"https://littleskin.cn/csl/"}));
 for (index,entry) in entries.into_iter().enumerate(){list.insert(index.min(list.len()),entry);}
 Ok(config)
}
pub fn sync_local_skins_to_instance(store:&Store,folder:&std::path::Path){
 let index_path=store.root.join("skins/lumos-index.json");
 let Ok(raw)=std::fs::read(&index_path) else {return;};
 let Ok(Value::Object(map))=serde_json::from_slice::<Value>(&raw) else {return;};
 let local_dir=folder.join("CustomSkinLoader/LocalSkin/skins");
 if !folder.join("CustomSkinLoader").is_dir(){return;}
 let _=std::fs::create_dir_all(&local_dir);
 for (nick,entry) in map{
  if let Some(file)=entry["file"].as_str(){
   if safe_name(file).is_ok()&&safe_name(&nick).is_ok(){
    let src=store.root.join("skins").join(file);
    if src.is_file(){
     if let Ok(bytes)=std::fs::read(&src).and_then(|b|normalize_skin_64x64(&b).map_err(|e|std::io::Error::new(std::io::ErrorKind::Other,e))){
      let _=atomic_skin_write(&local_dir.join(format!("{nick}.png")),&bytes);
     }
    }
   }
  }
 }
 // Сбрасываем кеш CustomSkinLoader, чтобы изменённые или чужие скины подтягивались заново.
 let _=std::fs::remove_dir_all(folder.join("CustomSkinLoader/caches"));
}
fn atomic_skin_write(path:&std::path::Path,bytes:&[u8])->Result<()>{
 use std::io::Write;std::fs::create_dir_all(path.parent().ok_or("Нет папки для скина")?).map_err(err)?;let temp=path.with_extension(format!("{}.tmp",uuid::Uuid::new_v4()));let mut file=std::fs::File::options().write(true).create_new(true).open(&temp).map_err(err)?;file.write_all(bytes).map_err(err)?;file.sync_all().map_err(err)?;drop(file);std::fs::rename(temp,path).map_err(err)
}
fn configure_skin_files(store:&Store,id:&str,nick:Option<&str>,bytes:Option<&[u8]>,model:&str)->Result<()> {
 let folder=store.folder(id)?.join("CustomSkinLoader");let config_path=folder.join("CustomSkinLoader.json");
 let original=if config_path.exists(){Some(std::fs::read(&config_path).map_err(err)?)}else{None};
 let config=original.as_ref().map(|bytes|serde_json::from_slice::<Value>(bytes).map_err(|_|"Конфигурация CustomSkinLoader повреждена. Исходный файл сохранён без изменений.")).transpose()?.unwrap_or_else(||json!({"enableTransparentSkin":true,"enableCape":true,"loadlist":[{"name":"Mojang","type":"MojangAPI","apiRoot":"https://api.mojang.com/","sessionRoot":"https://sessionserver.mojang.com/"}]}));
 let remote=store.setting("socialUrl");let updated=skin_config(config,model,remote.as_deref().filter(|v|!v.is_empty()))?;
 let backup=store.root.join("backups").join(format!("skin-{}",uuid::Uuid::new_v4()));std::fs::create_dir_all(&backup).map_err(err)?;
 if let Some(original)=&original{std::fs::write(backup.join("CustomSkinLoader.json"),original).map_err(err)?;}
 let skin_path=nick.map(|nick|folder.join("LocalSkin/skins").join(format!("{nick}.png")));
 let old_skin=skin_path.as_ref().filter(|p|p.is_file()).map(std::fs::read).transpose().map_err(err)?;
 if let Some(old)=&old_skin{std::fs::write(backup.join("previous-skin.png"),old).map_err(err)?;}
 if let (Some(path),Some(bytes))=(&skin_path,bytes){atomic_skin_write(path,bytes)?;}
 if let Err(error)=atomic_skin_write(&config_path,&serde_json::to_vec_pretty(&updated).map_err(err)?){
  if let Some(path)=&skin_path{if let Some(old)=old_skin{atomic_skin_write(path,&old)?}else if bytes.is_some(){let _=std::fs::remove_file(path);}}
  return Err(error);
 }
 Ok(())
}
fn uses_native_lumos_skins(loader:&str,version:&str)->bool{
 if loader!="fabric"{return false;}
 let parts:Vec<u64>=version.split('.').filter_map(|p|p.parse().ok()).collect();
 parts.len()>=2&&parts[0]==1&&parts[1]==20&&parts.get(2).copied().unwrap_or(0)<=1
}
#[tauri::command]
pub async fn apply_skin(app:tauri::AppHandle,id:String,name:String)->Result<String>{
 safe_name(&name)?;let s=app.state::<Store>();let i=s.instance(&id)?;if s.running.lock().map_err(err)?.contains(&id){return Err("Закройте Minecraft перед применением скина, затем запустите сборку заново".into());}
 let bytes=normalize_skin_64x64(&std::fs::read(s.root.join("skins").join(&name)).map_err(err)?)?;
 let profile=s.setting("selectedProfile");let nick:String=if let Some(profile)=profile{s.conn()?.query_row("SELECT nickname FROM profiles WHERE id=?",[profile],|r|r.get(0)).map_err(err)?}else{s.conn()?.query_row("SELECT nickname FROM profiles ORDER BY rowid LIMIT 1",[],|r|r.get(0)).map_err(|_|"Сначала добавьте игровой профиль с ником")?};
 let model=s.setting(&format!("skinModel:{name}")).unwrap_or("default".into());
 let is_vanilla=i.loader=="vanilla";
 let native_lumos=uses_native_lumos_skins(&i.loader,&i.version);
 drop(s);
 if !is_vanilla{
  if !native_lumos{
   crate::content::install_content(app.clone(),id.clone(),"customskinloader".into(),"mod".into()).await?;
   configure_skin_files(&app.state::<Store>(),&id,Some(&nick),Some(&bytes),&model)?;
  }else{
   let s=app.state::<Store>();
   let folder=s.folder(&id)?;
   std::fs::create_dir_all(folder.join("mods")).map_err(err)?;
   std::fs::write(folder.join("mods").join("lumos-skins-0.1.0.jar"),LUMOS_SKINS_JAR).map_err(err)?;
   if folder.join("CustomSkinLoader").exists(){
    let _=configure_skin_files(&s,&id,Some(&nick),Some(&bytes),&model);
   }
  }
 }
 // Собственный индекс «ник → скин» для Lumos Yggdrasil (Vanilla/Forge/Fabric) и Lumos Skins.
 {
  let s=app.state::<Store>();
  let _=std::fs::create_dir_all(s.root.join("skins"));
  let index_path=s.root.join("skins").join("lumos-index.json");
  let mut index=std::fs::read(&index_path).ok().and_then(|b|serde_json::from_slice::<Value>(&b).ok()).and_then(|v|v.as_object().cloned()).unwrap_or_default();
  index.insert(nick.clone(),json!({"file":name,"model":model}));
  let _=std::fs::write(&index_path,Value::Object(index).to_string());
  if let Ok(folder)=s.folder(&id){sync_local_skins_to_instance(&s,&folder);}
 }
 Ok(if is_vanilla{
  format!("Скин назначен нику {nick} (Lumos Yggdrasil — работает даже на Vanilla без модов). Перезапустите игру.")
 }else if native_lumos{
  format!("Скин назначен нику {nick} через встроенный мод Lumos Skins и Lumos Yggdrasil. Перезапустите игру.")
 }else{
  format!("Скин назначен нику {nick} (Lumos Yggdrasil + CustomSkinLoader). Перезапустите игру.")
 })
}
#[tauri::command]
pub async fn skin_diagnostics(app:tauri::AppHandle,id:String)->Result<Value>{
 let s=app.state::<Store>();let instance=s.instance(&id)?;
 let native_lumos=uses_native_lumos_skins(&instance.loader,&instance.version);
 let mods=s.folder(&id)?.join("mods");
 let mut mod_installed=false;let mut mod_disabled=false;
 let mut lumos_mod_installed=false;let mut lumos_mod_disabled=false;
 if let Ok(entries)=std::fs::read_dir(&mods){for entry in entries.flatten(){let name=entry.file_name().to_string_lossy().to_lowercase();if name.contains("customskinloader"){if name.ends_with(".disabled"){mod_disabled=true}else{mod_installed=true}}if name.contains("lumos-skins"){if name.ends_with(".disabled"){lumos_mod_disabled=true}else{lumos_mod_installed=true}}}}
 let config_path=s.folder(&id)?.join("CustomSkinLoader/CustomSkinLoader.json");
 let mut providers:Vec<String>=Vec::new();let mut config_error:Option<String>=None;
 if config_path.is_file(){match std::fs::read(&config_path).ok().and_then(|b|serde_json::from_slice::<Value>(&b).ok()){Some(value)=>{if let Some(list)=value["loadlist"].as_array(){providers=list.iter().filter_map(|v|v["name"].as_str().map(str::to_string)).collect();}},None=>config_error=Some("Файл CustomSkinLoader.json повреждён".into())}}
 let nick=s.setting("selectedProfile").and_then(|profile|s.conn().ok()?.query_row("SELECT nickname FROM profiles WHERE id=?",[profile],|r|r.get::<_,String>(0)).ok());
 let index_ok=nick.as_ref().and_then(|nick|std::fs::read(s.root.join("skins/lumos-index.json")).ok().and_then(|b|serde_json::from_slice::<Value>(&b).ok()).map(|v|v.get(nick).is_some())).unwrap_or(false);
 let local_skin=if native_lumos{index_ok}else{nick.as_ref().map(|nick|s.folder(&id).map(|f|f.join("LocalSkin/skins").join(format!("{nick}.png")).is_file())).transpose()?.unwrap_or(false)};
 let remote=s.setting("socialUrl").filter(|v|!v.is_empty());
 let mut service=json!({"configured":false,"reachable":false,"status":0});
 if let Some(root)=&remote{
  if let Ok(url)=reqwest::Url::parse(root){
   if url.scheme()=="https"&&url.host_str().is_some_and(|h|h.ends_with(".supabase.co")){
    let endpoint=format!("{}/functions/v1/lumos-skin/{}.json",url.origin().ascii_serialization(),nick.as_deref().unwrap_or("Steve"));
    let response=s.client.get(&endpoint).timeout(std::time::Duration::from_secs(8)).send().await;
    let reachable=response.as_ref().map(|r|!r.status().is_server_error()).unwrap_or(false);
    let status=response.as_ref().map(|r|r.status().as_u16()).unwrap_or(0);
    let skin_published=response.as_ref().map(|r|r.status().is_success()).unwrap_or(false);
    service=json!({"configured":true,"reachable":reachable,"status":status,"skinPublished":skin_published,"nickname":nick});
   }
  }
 }
 let mut problems:Vec<String>=Vec::new();
 if instance.loader=="vanilla"{
  if !index_ok&&nick.is_some(){problems.push("Скин для выбранного ника не записан в lumos-index.json — нажмите «Применить к сборке».".into());}
 }else if native_lumos{
  if lumos_mod_disabled{problems.push("Встроенный мод Lumos Skins отключён (.disabled) — включите его или нажмите «Применить к сборке».".into());}
  if !lumos_mod_installed&&!lumos_mod_disabled{problems.push("Встроенный мод Lumos Skins ещё не добавлен — нажмите «Применить к сборке».".into());}
  if !local_skin&&nick.is_some(){problems.push("Скин для выбранного ника не записан в lumos-index.json — нажмите «Применить к сборке».".into());}
 }else{
  if mod_disabled{problems.push("Мод CustomSkinLoader отключён (.disabled) — включите его или нажмите «Применить к сборке».".into());}
  if !mod_installed&&!mod_disabled{problems.push("Мод CustomSkinLoader ещё не установлен — нажмите «Применить к сборке».".into());}
  if !config_path.is_file(){problems.push("Конфигурация CustomSkinLoader отсутствует — нажмите «Применить к сборке».".into());}
  if let Some(error)=config_error{problems.push(error);}
  if !local_skin&&nick.is_some(){problems.push("Файл скина для вашего ника ещё не записан в сборку — нажмите «Применить к сборке».".into());}
 }
 if remote.is_none(){problems.push("Сервис Lumos не подключён: скин видите только вы. Подключите его, чтобы скин видели друзья.".into());}
 if service["configured"]==json!(true)&&[401u64,403u64].contains(&service["status"].as_u64().unwrap_or(0)){problems.push("Сервис отвечает, но отклоняет запросы без авторизации (код 401): отключите «Verify JWT» для функции lumos-skin в дашборде Supabase (Edge Functions → lumos-skin → Settings).".into());}
 let engine=if instance.loader=="vanilla"{"lumos-yggdrasil"}else if native_lumos{"lumos-skins"}else{"customskinloader"};
 Ok(json!({"engine":engine,"loader":instance.loader,"nickname":nick,"modInstalled":if instance.loader=="vanilla"{true}else if native_lumos{lumos_mod_installed}else{mod_installed},"modDisabled":if instance.loader=="vanilla"{false}else if native_lumos{lumos_mod_disabled}else{mod_disabled},"config":instance.loader=="vanilla"||native_lumos||config_path.is_file(),"providers":if instance.loader=="vanilla"{vec!["Lumos Yggdrasil".to_string()]}else if native_lumos{vec!["Lumos Local".to_string(),"Lumos Cloud".to_string()]}else{providers},"localSkin":if instance.loader=="vanilla"{index_ok}else{local_skin},"service":service,"problems":problems}))
}
#[tauri::command]
pub async fn connect_skin_service(app:tauri::AppHandle,id:String)->Result<String>{
 let native_lumos={let s=app.state::<Store>();let instance=s.instance(&id)?;if instance.loader=="vanilla"{return Err("Нужна сборка с Fabric, Forge, Quilt или NeoForge".into())}if s.running.lock().map_err(err)?.contains(&id){return Err("Сначала закройте Minecraft".into())}if s.setting("socialUrl").filter(|v|!v.is_empty()).is_none(){return Err("Общий сервер Lumos ещё не подключён".into())}uses_native_lumos_skins(&instance.loader,&instance.version)};
 if native_lumos{
  let s=app.state::<Store>();let folder=s.folder(&id)?;std::fs::create_dir_all(folder.join("mods")).map_err(err)?;
  std::fs::write(folder.join("mods").join("lumos-skins-0.1.0.jar"),LUMOS_SKINS_JAR).map_err(err)?;
  if folder.join("CustomSkinLoader").exists(){let _=configure_skin_files(&s,&id,None,None,"default");}
  Ok("Облачный сервис скинов подключён к встроенному моду Lumos Skins. Перезапустите Minecraft.".into())
 }else{
  crate::content::install_content(app.clone(),id.clone(),"customskinloader".into(),"mod".into()).await?;
  configure_skin_files(&app.state::<Store>(),&id,None,None,"default")?;
  Ok("Общий сервис скинов подключён (CustomSkinLoader). Друзьям нужно подключить тот же сервис к своей сборке. Перезапустите Minecraft.".into())
 }
}

#[tauri::command]
pub async fn import_cape(app:tauri::AppHandle)->Result<Option<String>>{
 tauri::async_runtime::spawn_blocking(move||{
  let Some(path)=rfd::FileDialog::new().add_filter("PNG плащ",&["png"]).pick_file() else {return Ok(None)};
  let bytes=std::fs::read(path).map_err(err)?;
  if bytes.len()>5*1024*1024{return Err("Файл плаща не должен превышать 5 МБ".into());}
  let format=image::guess_format(&bytes).map_err(err)?;
  if format!=image::ImageFormat::Png{return Err("Плащ должен быть в формате PNG".into());}
  let(w,h)=image::ImageReader::with_format(std::io::Cursor::new(&bytes),format).into_dimensions().map_err(err)?;
  if w==0||h==0||w>1024||h>1024{return Err("Некорректный размер плаща (максимум 1024×1024)".into());}
  let name=format!("{}.png",uuid::Uuid::new_v4());
  let dir=app.state::<Store>().root.join("capes");
  std::fs::create_dir_all(&dir).map_err(err)?;
  std::fs::write(dir.join(&name),bytes).map_err(err)?;
  Ok(Some(name))
 }).await.map_err(err)?
}
#[tauri::command]
pub fn list_capes(s:tauri::State<Store>)->Result<Vec<String>>{
 let dir=s.root.join("capes");
 if !dir.exists(){return Ok(Vec::new());}
 let mut out=Vec::new();
 for e in std::fs::read_dir(dir).map_err(err)?{
  let p=e.map_err(err)?.path();
  if p.extension().and_then(|x|x.to_str())==Some("png"){
   if let Some(n)=p.file_name().and_then(|x|x.to_str()){out.push(n.to_string());}
  }
 }
 out.sort();
 Ok(out)
}
#[tauri::command]
pub fn read_cape(s:tauri::State<Store>,name:String)->Result<Vec<u8>>{
 safe_name(&name)?;
 std::fs::read(s.root.join("capes").join(name)).map_err(err)
}
#[tauri::command]
pub fn apply_cape(s:tauri::State<Store>,cape:Option<String>)->Result<String>{
 if let Some(ref c)=cape{safe_name(c)?;}
 let profile=s.setting("selectedProfile");
 let nick:String=if let Some(profile)=profile{s.conn()?.query_row("SELECT nickname FROM profiles WHERE id=?",[profile],|r|r.get(0)).map_err(err)?}else{s.conn()?.query_row("SELECT nickname FROM profiles ORDER BY rowid LIMIT 1",[],|r|r.get(0)).map_err(|_|"Сначала добавьте игровой профиль с ником")?};
 let _=std::fs::create_dir_all(s.root.join("skins"));
 let index_path=s.root.join("skins").join("lumos-index.json");
 let mut index=std::fs::read(&index_path).ok().and_then(|b|serde_json::from_slice::<Value>(&b).ok()).and_then(|v|v.as_object().cloned()).unwrap_or_default();
 let entry=index.entry(nick.clone()).or_insert_with(||json!({}));
 if let Some(obj)=entry.as_object_mut(){
  if let Some(c)=cape{obj.insert("cape".into(),json!(c));}else{obj.remove("cape");}
 }
 let _=std::fs::write(&index_path,Value::Object(index).to_string());
 Ok(format!("Плащ обновлён для ника {nick} (виден в игре через Lumos Yggdrasil)."))
}

#[tauri::command]
pub async fn import_wallpaper(app:tauri::AppHandle)->Result<Option<String>>{tauri::async_runtime::spawn_blocking(move||{let Some(path)=rfd::FileDialog::new().add_filter("Изображение",&["png","jpg","jpeg","webp"]).pick_file()else{return Ok(None)};let mut bytes=std::fs::read(path).map_err(err)?;if bytes.len()>50*1024*1024{return Err("Обои должны быть размером до 50 МБ".into());}let format=image::guess_format(&bytes).map_err(err)?;if ![image::ImageFormat::Png,image::ImageFormat::Jpeg,image::ImageFormat::WebP].contains(&format){return Err("Поддерживаются PNG, JPEG и WebP".into());}let reader=image::ImageReader::with_format(std::io::Cursor::new(&bytes),format);let(width,height)=reader.into_dimensions().map_err(err)?;if width>8192||height>8192||width as u64*height as u64>32_000_000{return Err("Максимум 8192 пикселя по стороне и 32 млн пикселей".into());}if format!=image::ImageFormat::Png{let decoded=image::load_from_memory_with_format(&bytes,format).map_err(err)?;let mut output=std::io::Cursor::new(Vec::new());decoded.write_to(&mut output,image::ImageFormat::Png).map_err(err)?;bytes=output.into_inner();}let name=format!("{}.png",uuid::Uuid::new_v4());let folder=app.state::<Store>().root.join("wallpapers");std::fs::create_dir_all(&folder).map_err(err)?;std::fs::write(folder.join(&name),bytes).map_err(err)?;Ok(Some(name))}).await.map_err(err)?}
#[tauri::command]
pub fn read_wallpaper(s:tauri::State<Store>,name:String)->Result<Vec<u8>>{safe_name(&name)?;std::fs::read(s.root.join("wallpapers").join(name)).map_err(err)}

#[cfg(test)]mod skin_tests{use super::*;
 #[test]fn rejects_non_png(){assert!(validate(b"not a PNG").is_err());}
 #[test]fn validates_skin_png(){let mut bytes=Vec::new();{let encoder=png::Encoder::new(&mut bytes,64,64);let mut writer=encoder.write_header().unwrap();writer.write_image_data(&vec![0;4096]).unwrap();}assert!(validate(&bytes).is_ok());}
}

#[cfg(test)]mod config_tests{use super::*;
 #[test]fn local_skin_precedes_external_sites(){let original=json!({"extra":42,"loadlist":[{"name":"Other","type":"Legacy"},{"name":"Lumos Local","type":"Legacy"},{"name":"ElyBy","type":"ElyByAPI"}]});let config=skin_config(original,"slim",Some("https://test.supabase.co")).unwrap();assert_eq!(config["loadlist"][0]["name"],"Lumos Local");assert_eq!(config["loadlist"][0]["model"],"slim");assert_eq!(config["loadlist"][1]["name"],"Lumos Online");assert_eq!(config["loadlist"][2]["name"],"Mojang");assert_eq!(config["loadlist"].as_array().unwrap().iter().filter(|v|v["name"]=="ElyBy").count(),1);assert_eq!(config["loadlist"].as_array().unwrap().last().unwrap()["name"],"Other");assert_eq!(config["extra"],42);assert_eq!(skin_config(config.clone(),"slim",Some("https://test.supabase.co")).unwrap(),config);}
 #[test]fn rejects_broken_configs_and_insecure_roots(){assert!(skin_config(json!({"loadlist":"broken"}),"default",None).is_err());assert!(skin_config(json!({}),"default",Some("http://example.com")).is_err());}
}

