use crate::{store::{Store,Result,err,safe_name},network::{Busy,progress,finish}};use tauri::Manager;use serde_json::{Value,json};
#[tauri::command]pub async fn import_local_content(app:tauri::AppHandle,id:String,kind:String)->Result<u32>{
 let filter=if kind=="mod"{vec!["jar"]}else{vec!["zip"]};let selected=tauri::async_runtime::spawn_blocking(move||rfd::FileDialog::new().add_filter("Дополнения Minecraft",&filter).pick_files()).await.map_err(err)?;let Some(files)=selected else{return Ok(0)};
 let s=app.state::<Store>();s.instance(&id)?;let _busy=Busy::acquire(&s)?;if s.running.lock().map_err(err)?.contains(&id){return Err("Закройте игру перед импортом файлов".into());}let target=match kind.as_str(){"mod"=>"mods","shader"=>"shaderpacks","resourcepack"=>"resourcepacks",_=>return Err("Неизвестная категория".into())};let folder=s.folder(&id)?.join(target);std::fs::create_dir_all(&folder).map_err(err)?;
 let mut backed_up:Vec<(std::path::PathBuf,std::path::PathBuf)>=Vec::new();
 let mut created:Vec<std::path::PathBuf>=Vec::new();
 let result=(||->Result<u32>{
  for path in &files{
   if std::fs::metadata(path).map_err(err)?.len()>1024*1024*1024{return Err("Файл превышает 1 ГБ".into());}
   let name=path.file_name().and_then(|n|n.to_str()).ok_or("Нет имени файла")?;safe_name(name)?;
   let f=std::fs::File::open(path).map_err(err)?;let mut archive=zip::ZipArchive::new(f).map_err(|_|format!("{name} — некорректный ZIP/JAR"))?;
   for n in 0..archive.len(){let e=archive.by_index(n).map_err(err)?;if e.enclosed_name().is_none(){return Err(format!("Небезопасные пути в {name}"));}}
   let dest=folder.join(name);
   if dest.exists(){let backup=s.root.join("backups").join(format!("local-import-{}",uuid::Uuid::new_v4()));std::fs::create_dir_all(&backup).map_err(err)?;let saved=backup.join(name);std::fs::rename(&dest,&saved).map_err(err)?;backed_up.push((dest.clone(),saved));}
   std::fs::copy(path,&dest).map_err(err)?;created.push(dest);
  }
  Ok(files.len() as u32)
 })();
 if let Err(error)=result{
  for p in created.into_iter().rev(){let _=std::fs::remove_file(p);}
  for (dest,saved) in backed_up.into_iter().rev(){let _=std::fs::rename(saved,dest);}
  return Err(error);
 }
 result
}
#[tauri::command]pub fn list_worlds(s:tauri::State<Store>,id:String)->Result<Value>{
    use base64::Engine;
    s.instance(&id)?;
    let root=s.folder(&id)?.join("saves");
    let mut worlds=Vec::new();
    if let Ok(list)=std::fs::read_dir(root){
        for e in list.flatten(){
            if e.file_type().map_err(err)?.is_dir(){
                let path=e.path();
                let icon_path=path.join("icon.png");
                let icon_data_url=std::fs::metadata(&icon_path).ok()
                    .filter(|m|m.is_file()&&m.len()<=512*1024)
                    .and_then(|_|std::fs::read(&icon_path).ok())
                    .map(|bytes|format!("data:image/png;base64,{}",base64::engine::general_purpose::STANDARD.encode(bytes)));
                worlds.push(json!({
                    "folder":e.file_name().to_string_lossy(),
                    "valid":path.join("level.dat").is_file(),
                    "iconDataUrl":icon_data_url
                }));
            }
        }
    }
    Ok(json!(worlds))
}
#[tauri::command]pub fn open_world(s:tauri::State<Store>,id:String,name:String)->Result<()>{s.instance(&id)?;safe_name(&name)?;let path=s.folder(&id)?.join("saves").join(name);if !path.is_dir(){return Err("Мир не найден".into());}std::process::Command::new("explorer.exe").arg(path).spawn().map_err(err)?;Ok(())}
#[tauri::command]pub async fn import_world(app:tauri::AppHandle,id:String)->Result<Option<String>>{
 let selected=tauri::async_runtime::spawn_blocking(||rfd::FileDialog::new().add_filter("Карта Minecraft ZIP",&["zip"]).pick_file()).await.map_err(err)?;let Some(path)=selected else{return Ok(None)};
 tauri::async_runtime::spawn_blocking(move||{let s=app.state::<Store>();let _busy=Busy::acquire(&s)?;s.instance(&id)?;if s.running.lock().map_err(err)?.contains(&id){return Err("Закройте игру перед импортом мира".into());}let mut zip=zip::ZipArchive::new(std::fs::File::open(&path).map_err(err)?).map_err(err)?;if zip.len()>100000{return Err("В карте слишком много файлов".into());}let mut roots=Vec::new();for n in 0..zip.len(){let e=zip.by_index(n).map_err(err)?;let p=e.enclosed_name().ok_or("Небезопасный путь в архиве карты")?;if p.file_name().and_then(|n|n.to_str())==Some("level.dat")&&p.components().count()<=3{roots.push(p.parent().unwrap_or(std::path::Path::new("")).to_path_buf());}}
 if roots.len()!=1{return Err("Архив должен содержать один мир с level.dat в корне или во вложенной папке".into());}let prefix=&roots[0];let stem=path.file_stem().and_then(|s|s.to_str()).unwrap_or("Карта").chars().filter(|c|c.is_alphanumeric()||*c==' '||*c=='-'||*c=='_').take(50).collect::<String>();let name=format!("{}-{}",stem,&uuid::Uuid::new_v4().to_string()[..8]);let destination=s.folder(&id)?.join("saves").join(&name);std::fs::create_dir_all(&destination).map_err(err)?;
 let count=zip.len();let result=(||{let mut total=0u64;for n in 0..count{s.check_cancel()?;let mut e=zip.by_index(n).map_err(err)?;let path=e.enclosed_name().ok_or("Небезопасный путь")?;let Ok(relative)=path.strip_prefix(prefix)else{continue};if relative.as_os_str().is_empty()||relative.file_name().and_then(|n|n.to_str())==Some("session.lock"){continue;}if !crate::store::inside(relative)||e.unix_mode().map(|m|m&0o170000==0o120000).unwrap_or(false){return Err("Небезопасный файл мира".into());}total+=e.size();if total>8*1024*1024*1024{return Err("Распакованный мир превышает 8 ГБ".into());}let out=destination.join(relative);if e.is_dir(){std::fs::create_dir_all(out).map_err(err)?;}else{if let Some(p)=out.parent(){std::fs::create_dir_all(p).map_err(err)?;}std::io::copy(&mut e,&mut std::fs::File::create(out).map_err(err)?).map_err(err)?;}if n%30==0{progress(&app,"Импорт мира",n as u64,count as u64,"running");}}Ok(())})();finish(&app,&result);if result.is_err(){let _=std::fs::remove_dir_all(&destination);}result?;Ok(Some(name))}).await.map_err(err)?
}

#[tauri::command]
pub async fn backup_world(app: tauri::AppHandle, id: String, name: String) -> Result<String> {
    tauri::async_runtime::spawn_blocking(move || {
        let s = app.state::<Store>();
        let _busy = Busy::acquire(&s)?;
        s.instance(&id)?;
        safe_name(&name)?;
        if s.running.lock().map_err(err)?.contains(&id) {
            return Err("Закройте Minecraft перед резервным копированием мира".into());
        }
        let result = backup_world_inner(&s, &app, &id, &name);
        finish(&app, &result.as_ref().map(|_| ()).map_err(Clone::clone));
        result
    }).await.map_err(err)?
}

pub fn backup_world_inner(s: &Store, app: &tauri::AppHandle, id: &str, name: &str) -> Result<String> {
    use std::{io::{Read, Write}, path::PathBuf};
    let saves = s.folder(id)?.join("saves").canonicalize().map_err(err)?;
    let world = saves.join(name).canonicalize().map_err(err)?;
    if world.parent() != Some(saves.as_path()) || !world.join("level.dat").is_file() {
        return Err("Папка не является миром этой сборки".into());
    }
    let root = s.root.join("backups/worlds").join(id);
    std::fs::create_dir_all(&root).map_err(err)?;
    let uid = uuid::Uuid::new_v4();
    let temporary = root.join(format!("{uid}.part"));
    let destination = root.join(format!("{uid}.zip"));
    progress(app, &format!("Резервная копия мира «{name}»"), 0, 0, "running");
    let result = (|| -> Result<()> {
        let out = std::fs::File::options().write(true).create_new(true).open(&temporary).map_err(err)?;
        let mut zip = zip::ZipWriter::new(out);
        let options = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated).large_file(true);
        let mut stack = vec![world.clone()];
        let mut count = 0;
        let mut buffer = [0; 65536];
        while let Some(directory) = stack.pop() {
            for entry in std::fs::read_dir(directory).map_err(err)? {
                s.check_cancel()?;
                let entry = entry.map_err(err)?;
                let path: PathBuf = entry.path();
                let kind = entry.file_type().map_err(err)?;
                if kind.is_symlink() || !path.canonicalize().map_err(err)?.starts_with(&world) {
                    return Err("Резервное копирование мира со ссылками не поддерживается".into());
                }
                if kind.is_dir() { stack.push(path); continue; }
                if !kind.is_file() { continue; }
                let relative = path.strip_prefix(&world).map_err(err)?;
                if !crate::store::inside(relative) { return Err("Некорректный путь внутри мира".into()); }
                zip.start_file(format!("{name}/{}", relative.to_string_lossy().replace('\\', "/")), options).map_err(err)?;
                let mut input = std::fs::File::open(path).map_err(err)?;
                loop {
                    s.check_cancel()?;
                    let n = input.read(&mut buffer).map_err(err)?;
                    if n == 0 { break; }
                    zip.write_all(&buffer[..n]).map_err(err)?;
                }
                count += 1;
                progress(app, &format!("Резервная копия мира «{name}»"), count, 0, "running");
            }
        }
        zip.finish().map_err(err)?.sync_all().map_err(err)?;
        s.check_cancel()?;
        std::fs::rename(&temporary, &destination).map_err(err)
    })();
    if result.is_err() { let _ = std::fs::remove_file(temporary); }
    result?;
    Ok(destination.to_string_lossy().into())
}

fn backup_archive_path(s:&Store,id:&str,archive:&str)->Result<std::path::PathBuf>{
 s.instance(id)?;let stem=archive.strip_suffix(".zip").ok_or("Некорректное имя копии")?;uuid::Uuid::parse_str(stem).map_err(|_|"Некорректное имя копии")?;
 let root=s.root.join("backups/worlds").join(id).canonicalize().map_err(err)?;let path=root.join(archive);
 let meta=std::fs::symlink_metadata(&path).map_err(err)?;if meta.file_type().is_symlink()||!meta.is_file(){return Err("Резервная копия должна быть обычным файлом".into())}let canonical=path.canonicalize().map_err(err)?;if canonical.parent()!=Some(root.as_path()){return Err("Резервная копия вне папки сборки".into())}Ok(canonical)
}
fn backup_world_name(zip:&mut zip::ZipArchive<std::fs::File>)->Result<String>{
 if zip.len()>100_000{return Err("В архиве слишком много файлов".into())}
 let mut name=None;
 for i in 0..zip.len(){let e=zip.by_index(i).map_err(err)?;let path=e.enclosed_name().ok_or("Небезопасный путь в архиве")?;if e.unix_mode().is_some_and(|m|m&0o170000==0o120000){return Err("Ссылки в архиве не поддерживаются".into())}
  if path.file_name().and_then(|n|n.to_str())==Some("level.dat")&&path.components().count()==2{let root=path.components().next().and_then(|c|c.as_os_str().to_str()).ok_or("Некорректное имя мира")?;safe_name(root)?;if name.replace(root.to_owned()).is_some(){return Err("В копии найдено несколько миров".into())}}
 }
 name.ok_or_else(||"В копии не найден level.dat".into())
}
#[tauri::command]
pub async fn list_world_backups(app:tauri::AppHandle,id:String)->Result<Value>{
 tauri::async_runtime::spawn_blocking(move||{let s=app.state::<Store>();s.instance(&id)?;let dir=s.root.join("backups/worlds").join(&id);let mut list=Vec::new();if !dir.exists(){return Ok(json!(list))}
 for entry in std::fs::read_dir(dir).map_err(err)?{let entry=entry.map_err(err)?;if !entry.file_type().map_err(err)?.is_file(){continue}let filename=entry.file_name().to_string_lossy().to_string();if filename.strip_suffix(".zip").and_then(|stem|uuid::Uuid::parse_str(stem).ok()).is_none(){continue}let world=backup_archive_path(&s,&id,&filename).ok().and_then(|path|std::fs::File::open(path).ok()).and_then(|file|zip::ZipArchive::new(file).ok()).and_then(|mut zip|backup_world_name(&mut zip).ok());let metadata=entry.metadata().map_err(err)?;let modified=metadata.modified().ok().and_then(|v|v.duration_since(std::time::UNIX_EPOCH).ok()).map(|v|v.as_secs()).unwrap_or(0);list.push(json!({"archive":filename,"valid":world.is_some(),"world":world.unwrap_or_else(||"Копия не распознана".into()),"size":metadata.len(),"modified":modified}));}
 list.sort_by_key(|v|std::cmp::Reverse(v["modified"].as_u64().unwrap_or(0)));Ok(json!(list))}).await.map_err(err)?
}
fn restore_world_data(zip:&mut zip::ZipArchive<std::fs::File>,world:&str,destination:&std::path::Path,mut check:impl FnMut()->Result<()>,mut report:impl FnMut(u64,u64))->Result<()> {
 use std::io::{Read,Write};let count=zip.len();let mut total=0u64;let mut buf=[0u8;65536];
 for n in 0..count{check()?;report(n as u64,count as u64);let mut entry=zip.by_index(n).map_err(err)?;let path=entry.enclosed_name().ok_or("Небезопасный путь в архиве")?;if entry.unix_mode().is_some_and(|m|m&0o170000==0o120000){return Err("Ссылки в архиве не поддерживаются".into())}
 let relative=path.strip_prefix(world).map_err(|_|"В архиве найдены файлы другого мира")?;if relative.as_os_str().is_empty(){continue}if !crate::store::inside(relative){return Err("Небезопасный путь в архиве".into())}total=total.checked_add(entry.size()).ok_or("Архив слишком большой")?;if total>20*1024*1024*1024{return Err("Мир превышает 20 ГБ".into())}
 let out=destination.join(relative);if entry.is_dir(){std::fs::create_dir_all(out).map_err(err)?;}else{if let Some(parent)=out.parent(){std::fs::create_dir_all(parent).map_err(err)?;}let mut file=std::fs::File::options().write(true).create_new(true).open(out).map_err(err)?;loop{check()?;let size=entry.read(&mut buf).map_err(err)?;if size==0{break}file.write_all(&buf[..size]).map_err(err)?;}}}
 check()?;if !destination.join("level.dat").is_file(){return Err("В копии отсутствует level.dat".into())}Ok(())
}
#[tauri::command]
pub async fn restore_world_backup(app:tauri::AppHandle,id:String,archive:String)->Result<String>{
 tauri::async_runtime::spawn_blocking(move||{
  let s=app.state::<Store>();let _busy=Busy::acquire(&s)?;if s.running.lock().map_err(err)?.contains(&id){return Err("Закройте Minecraft перед восстановлением мира".into())}
  let path=backup_archive_path(&s,&id,&archive)?;let mut zip=zip::ZipArchive::new(std::fs::File::open(path).map_err(err)?).map_err(err)?;let world=backup_world_name(&mut zip)?;
  let saves=s.folder(&id)?.join("saves");std::fs::create_dir_all(&saves).map_err(err)?;if std::fs::symlink_metadata(&saves).map_err(err)?.file_type().is_symlink(){return Err("Папка миров не должна быть ссылкой".into())}let saves=saves.canonicalize().map_err(err)?;
  let name=format!("{} - копия {}",world.chars().take(60).collect::<String>(),&uuid::Uuid::new_v4().to_string()[..8]);safe_name(&name)?;let destination=saves.join(&name);std::fs::create_dir(&destination).map_err(err)?;
  let result=restore_world_data(&mut zip,&world,&destination,||s.check_cancel(),|n,count|progress(&app,"Восстанавливаем копию мира",n,count,"running"));
  if result.is_err(){let _=std::fs::remove_dir_all(&destination);}finish(&app,&result);result?;Ok(name)
 }).await.map_err(err)?
}
#[cfg(test)]
mod backup_tests{
 use super::*;use std::io::Write;
 #[test]fn identifies_single_world_and_rejects_ambiguous_archives(){
  let path=std::env::temp_dir().join(format!("lumos-test-{}.zip",uuid::Uuid::new_v4()));
  {let mut zip=zip::ZipWriter::new(std::fs::File::create(&path).unwrap());zip.start_file("World/level.dat",zip::write::SimpleFileOptions::default()).unwrap();zip.write_all(b"world data").unwrap();zip.finish().unwrap();}
  {let mut zip=zip::ZipArchive::new(std::fs::File::open(&path).unwrap()).unwrap();assert_eq!(backup_world_name(&mut zip).unwrap(),"World");}
  {let mut zip=zip::ZipWriter::new(std::fs::File::create(&path).unwrap());for n in ["World/level.dat","Other/level.dat"]{zip.start_file(n,zip::write::SimpleFileOptions::default()).unwrap();zip.write_all(b"x").unwrap();}zip.finish().unwrap();}
  {let mut zip=zip::ZipArchive::new(std::fs::File::open(&path).unwrap()).unwrap();assert!(backup_world_name(&mut zip).is_err());}
  std::fs::remove_file(path).unwrap();
 }
 #[test]fn restores_copy_without_overwriting_existing_world(){
  let root=std::env::temp_dir().join(format!("lumos-restore-{}",uuid::Uuid::new_v4()));std::fs::create_dir(&root).unwrap();let original=root.join("World");let restored=root.join("new-world");std::fs::create_dir(&original).unwrap();std::fs::create_dir(&restored).unwrap();std::fs::write(original.join("level.dat"),b"original").unwrap();
  let path=root.join("backup.zip");{let mut zip=zip::ZipWriter::new(std::fs::File::create(&path).unwrap());zip.start_file("World/level.dat",zip::write::SimpleFileOptions::default()).unwrap();zip.write_all(b"backup").unwrap();zip.start_file("World/region/r.0.0.mca",zip::write::SimpleFileOptions::default()).unwrap();zip.write_all(b"region").unwrap();zip.finish().unwrap();}
  {let mut zip=zip::ZipArchive::new(std::fs::File::open(&path).unwrap()).unwrap();assert_eq!(backup_world_name(&mut zip).unwrap(),"World");restore_world_data(&mut zip,"World",&restored,||Ok(()),|_,_|{}).unwrap();}
  assert_eq!(std::fs::read(original.join("level.dat")).unwrap(),b"original");assert_eq!(std::fs::read(restored.join("level.dat")).unwrap(),b"backup");assert_eq!(std::fs::read(restored.join("region/r.0.0.mca")).unwrap(),b"region");
  {let mut zip=zip::ZipArchive::new(std::fs::File::open(&path).unwrap()).unwrap();assert!(restore_world_data(&mut zip,"World",&restored,||Ok(()),|_,_|{}).is_err());}
  assert_eq!(std::fs::read(restored.join("level.dat")).unwrap(),b"backup");std::fs::remove_dir_all(root).unwrap();
 }
 #[test]fn rejects_unsafe_archive_paths(){let path=std::env::temp_dir().join(format!("lumos-unsafe-{}.zip",uuid::Uuid::new_v4()));{let mut zip=zip::ZipWriter::new(std::fs::File::create(&path).unwrap());for n in ["World/level.dat","World/../../escape.txt"]{zip.start_file(n,zip::write::SimpleFileOptions::default()).unwrap();zip.write_all(b"x").unwrap();}zip.finish().unwrap();}{let mut zip=zip::ZipArchive::new(std::fs::File::open(&path).unwrap()).unwrap();assert!(backup_world_name(&mut zip).is_err());}std::fs::remove_file(path).unwrap();}
}

pub fn backup_worlds_after_game(app: &tauri::AppHandle, id: &str) {
    use crate::network::log;
    let s = app.state::<Store>();
    if s.setting(&format!("autoWorldBackup:{id}")).as_deref() != Some("on") { return; }
    let result = (|| -> Result<()> {
        let mut guard = None;
        for _ in 0..12 {
            match Busy::acquire(&s) {
                Ok(b) => { guard = Some(b); break; }
                Err(_) => std::thread::sleep(std::time::Duration::from_millis(300)),
            }
        }
        let _busy = guard.ok_or("Уже выполняется другая операция")?;
        let saves = s.folder(id)?.join("saves");
        if !saves.try_exists().map_err(err)? { return Ok(()); }
        let mut started = false;
        let result = (|| -> Result<()> {
            for entry in std::fs::read_dir(saves).map_err(err)? {
                s.check_cancel()?;
                let entry = entry.map_err(err)?;
                if !entry.file_type().map_err(err)?.is_dir() || !entry.path().join("level.dat").is_file() { continue; }
                let name = entry.file_name();
                let name = safe_name(name.to_str().ok_or("Некорректное имя мира")?)?;
                started = true;
                backup_world_inner(&s, app, id, name)?;
            }
            Ok(())
        })();
        if started { finish(app, &result); }
        result
    })();
    if let Err(error) = result { log(app, &format!("Автоматическое копирование миров: {error}")); }
}

fn screenshot_mime(name: &str) -> Option<&'static str> {
    let lower = name.to_ascii_lowercase();
    if lower.ends_with(".png") {
        Some("image/png")
    } else if lower.ends_with(".jpg") || lower.ends_with(".jpeg") {
        Some("image/jpeg")
    } else if lower.ends_with(".webp") {
        Some("image/webp")
    } else {
        None
    }
}

#[tauri::command]
pub fn list_screenshots(s: tauri::State<Store>, id: String) -> Result<Value> {
    s.instance(&id)?;
    let root = s.folder(&id)?.join("screenshots");
    let mut list = Vec::new();
    if let Ok(entries) = std::fs::read_dir(&root) {
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let name = entry.file_name().to_string_lossy().to_string();
            if screenshot_mime(&name).is_none() || safe_name(&name).is_err() {
                continue;
            }
            if let Ok(meta) = entry.metadata() {
                let modified = meta
                    .modified()
                    .ok()
                    .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                    .map(|d| d.as_secs())
                    .unwrap_or(0);
                list.push((modified, json!({"name": name, "size": meta.len(), "modified": modified})));
            }
        }
    }
    list.sort_by(|a, b| b.0.cmp(&a.0));
    Ok(json!(list.into_iter().map(|(_, v)| v).collect::<Vec<_>>()))
}

#[tauri::command]
pub fn read_screenshot(s: tauri::State<Store>, id: String, name: String) -> Result<String> {
    use base64::Engine;
    s.instance(&id)?;
    safe_name(&name)?;
    let mime = screenshot_mime(&name).ok_or("Неподдерживаемый формат изображения")?;
    let folder = s.folder(&id)?.join("screenshots").canonicalize().map_err(err)?;
    let file = folder.join(&name).canonicalize().map_err(err)?;
    if file.parent() != Some(folder.as_path()) || !file.is_file() {
        return Err("Скриншот не найден".into());
    }
    let meta = std::fs::metadata(&file).map_err(err)?;
    if meta.len() > 16 * 1024 * 1024 {
        return Err("Файл скриншота превышает 16 МБ".into());
    }
    let bytes = std::fs::read(&file).map_err(err)?;
    Ok(format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes)))
}

#[tauri::command]
pub fn open_screenshots_folder(s: tauri::State<Store>, id: String) -> Result<()> {
    s.instance(&id)?;
    let dir = s.folder(&id)?.join("screenshots");
    std::fs::create_dir_all(&dir).map_err(err)?;
    std::process::Command::new("explorer.exe").arg(dir).spawn().map_err(err)?;
    Ok(())
}

#[cfg(test)]
mod screenshot_tests {
    use super::screenshot_mime;

    #[test]
    fn filters_supported_screenshot_extensions() {
        assert_eq!(screenshot_mime("2026-11-30.png"), Some("image/png"));
        assert_eq!(screenshot_mime("shot.WEBP"), Some("image/webp"));
        assert_eq!(screenshot_mime("script.ps1"), None);
    }
}
