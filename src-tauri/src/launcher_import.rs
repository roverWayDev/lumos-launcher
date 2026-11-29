use crate::store::{Store,Result,err};
use crate::network::{progress,Busy};
use serde_json::{Value,json};
use tauri::Manager;
use std::path::{Path,PathBuf};

// Folders copied when a pack is moved from another launcher. Worlds are included so
// players do not lose their saves; logs and caches are skipped.
const COPY_DIRS:[&str;5]=["mods","config","resourcepacks","shaderpacks","saves"];
const COPY_FILES:[&str;2]=["options.txt","servers.dat"];
const MAX_COPY_BYTES:u64=8*1024*1024*1024;

fn loader_of(id:&str)->Option<&'static str>{
    match id{
        "net.fabricmc.fabric-loader"=>Some("fabric"),
        "org.quiltmc.quilt-loader"=>Some("quilt"),
        "net.minecraftforge"=>Some("forge"),
        "net.neoforged"=>Some("neoforge"),
        _=>None,
    }
}

// Pure parser for Prism Launcher / MultiMC `mmc-pack.json`.
pub fn parse_mmc_pack(value:&Value)->Option<(String,String,Option<String>)>{
    let components=value["components"].as_array()?;
    let mut game=None;
    let mut loader=("vanilla".to_string(),None);
    for component in components{
        let uid=component["uid"].as_str().unwrap_or("");
        let version=component["version"].as_str().map(str::to_string);
        if uid=="net.minecraft"{game=version}
        else if let Some(kind)=loader_of(uid){loader=(kind.to_string(),version)}
    }
    Some((game?,loader.0,loader.1))
}

// CurseForge keeps `baseModLoader.name` as e.g. "forge-47.2.0" plus `gameVersion`.
pub fn parse_curseforge_instance(value:&Value)->Option<(String,String,Option<String>)>{
    let game=value["gameVersion"].as_str()?.to_string();
    let name=value["baseModLoader"]["name"].as_str().unwrap_or("");
    let (prefix,version)=name.split_once('-').unwrap_or((name,""));
    let loader=match prefix{"forge"=>"forge","fabric"=>"fabric","quilt"=>"quilt","neoforge"=>"neoforge",_=>"vanilla"};
    Some((game,loader.to_string(),(!version.is_empty()).then(||version.to_string())))
}

// GDLauncher stores `version` as an object with a game id and a loader block.
pub fn parse_gdlauncher(value:&Value)->Option<(String,String,Option<String>)>{
    let game=value["version"]["id"].as_str().or_else(||value["version"].as_str())?.to_string();
    let loader=value["loader"]["type"].as_str().unwrap_or("vanilla");
    let normalized=match loader.to_ascii_lowercase().as_str(){"fabric"=>"fabric","quilt"=>"quilt","forge"=>"forge","neoforge"=>"neoforge",_=>"vanilla"};
    let version=value["loader"]["version"].as_str().map(str::to_string);
    Some((game,normalized.to_string(),version))
}

fn read_json(path:&Path)->Option<Value>{serde_json::from_slice(&std::fs::read(path).ok()?).ok()}

fn instance_of(root:&Path)->(PathBuf,Option<(String,String,Option<String>)>,Option<String>){
    // Returns (game directory, detected metadata, display name).
    if let Some(pack)=read_json(&root.join("mmc-pack.json")){
        if let Some(detected)=parse_mmc_pack(&pack){
            let name=std::fs::read_to_string(root.join("instance.cfg")).ok()
                .and_then(|text|text.lines().find_map(|line|line.strip_prefix("name=").map(str::trim).map(str::to_string)))
                .filter(|v|!v.is_empty());
            return (root.to_path_buf(),Some(detected),name);
        }
    }
    if let Some(cf)=read_json(&root.join("minecraftinstance.json")){
        if let Some(detected)=parse_curseforge_instance(&cf){
            return (root.join("minecraft"),Some(detected),None);
        }
    }
    if let Some(gd)=read_json(&root.join("instance.json")){
        if let Some(detected)=parse_gdlauncher(&gd){
            return (root.join("minecraft"),Some(detected),None);
        }
    }
    if let Some(lp)=read_json(&root.join("launcher_profiles.json")){
        if let Some(profiles)=lp["profiles"].as_object(){
            let picked=profiles.values().find(|p|p["type"].as_str()==Some("latest-release"))
                .or_else(||profiles.values().find(|p|p["lastVersionId"].as_str().is_some()));
            if let Some(p)=picked{
                let raw_ver=p["lastVersionId"].as_str().unwrap_or("1.21.1");
                let clean_ver=if raw_ver=="latest-release"{"1.21.4"}else{raw_ver};
                let loader=if clean_ver.contains("fabric"){"fabric"}else if clean_ver.contains("forge"){"forge"}else if clean_ver.contains("quilt"){"quilt"}else if clean_ver.contains("neoforge"){"neoforge"}else{"vanilla"};
                let name=p["name"].as_str().filter(|v|!v.trim().is_empty()).map(str::to_string);
                return (root.to_path_buf(),Some((clean_ver.to_string(),loader.to_string(),None)),name);
            }
        }
    }
    if root.join("mods").is_dir()||root.join("versions").is_dir(){
        return (root.to_path_buf(),None,None);
    }
    if root.join("minecraft").is_dir(){
        return (root.join("minecraft"),None,None);
    }
    (root.to_path_buf(),None,None)
}

fn candidate_roots()->Vec<(String,PathBuf)>{
    let mut roots=Vec::new();
    let mut push=|label:&str,path:PathBuf|if path.is_dir(){roots.push((label.to_string(),path))};
    if let Ok(appdata)=std::env::var("APPDATA"){
        let roaming=PathBuf::from(&appdata);
        push("Prism Launcher",roaming.join("PrismLauncher/instances"));
        push("MultiMC",roaming.join("MultiMC/instances"));
        push("ATLauncher",roaming.join("ATLauncher/Instances"));
        push("GDLauncher",roaming.join("gdlauncher_next/instances"));
        push("Modrinth App",roaming.join("com.modrinth.theseus/profiles"));
        push("Официальный лаунчер",roaming.join(".minecraft"));
    }
    if let Ok(home)=std::env::var("USERPROFILE"){
        let user=PathBuf::from(home);
        push("CurseForge",user.join("curseforge/minecraft/Instances"));
        push("Documents/CurseForge",user.join("Documents/curseforge/minecraft/Instances"));
        push("TLauncher",user.join("AppData/Roaming/.minecraft"));
    }
    roots
}

fn folder_size(path:&Path)->u64{
    let Ok(entries)=std::fs::read_dir(path) else {return 0};
    entries.flatten().map(|entry|{
        let Ok(meta)=entry.metadata() else {return 0};
        if meta.is_dir(){folder_size(&entry.path())}else{meta.len()}
    }).sum()
}

fn copy_tree(source:&Path,destination:&Path)->Result<u64>{
    let mut copied=0u64;
    std::fs::create_dir_all(destination).map_err(err)?;
    for entry in std::fs::read_dir(source).map_err(err)?.flatten(){
        let from=entry.path();
        let to=destination.join(entry.file_name());
        let meta=entry.metadata().map_err(err)?;
        if meta.is_dir(){copied+=copy_tree(&from,&to)?;}
        else if meta.is_file(){
            if to.exists(){continue;}
            std::fs::copy(&from,&to).map_err(err)?;
            copied+=meta.len();
        }
    }
    Ok(copied)
}

fn scan_root(label:&str,root:&Path)->Vec<Value>{
    let Ok(entries)=std::fs::read_dir(root) else {return Vec::new()};
    let mut found=Vec::new();
    for entry in entries.flatten().take(400){
        if !entry.file_type().map(|t|t.is_dir()).unwrap_or(false){continue}
        let path=entry.path();
        // Skip launcher caches and asset folders, they are never packs.
        let name=entry.file_name().to_string_lossy().to_string();
        if ["assets","libraries","versions","logs","cache","runtime","natives"].contains(&name.as_str()){continue}
        let (game_dir,detected,display)=instance_of(&path);
        let Some((game,loader,loader_version))=detected else {continue};
        found.push(json!({
            "launcher":label,"name":display.unwrap_or(name),"path":path.to_string_lossy(),
            "game":game,"loader":loader,"loaderVersion":loader_version,
            "hasMods":game_dir.join("mods").is_dir()
        }));
    }
    found
}

#[tauri::command]
pub fn scan_launchers()->Result<Value>{
    let mut instances=Vec::new();
    for (label,root) in candidate_roots(){instances.extend(scan_root(&label,&root));}
    // De-duplicate by path in case a folder is reachable through several roots.
    let mut seen=std::collections::HashSet::new();
    instances.retain(|item|seen.insert(item["path"].as_str().unwrap_or("").to_string()));
    Ok(json!({"instances":instances,"scanned":true}))
}

fn import_inner(app:&tauri::AppHandle,path:&Path,name:Option<String>)->Result<crate::store::Instance>{
    let s=app.state::<Store>();
    let _busy=Busy::acquire(&s)?;
    let (game_dir,detected,display)=instance_of(path);
    if !game_dir.is_dir(){return Err("В выбранной папке нет файлов сборки Minecraft".into());}
    let fallback_name=display.or_else(||path.file_name().map(|n|n.to_string_lossy().to_string())).unwrap_or_else(||"Импортированная сборка".into());
    let name=name.map(|n|n.trim().to_string()).filter(|n|!n.is_empty()).unwrap_or(fallback_name);
    if name.chars().count()>80{return Err("Название сборки должно быть короче 80 символов".into());}
    let (game,loader,loader_version)=detected.unwrap_or_else(||{
        // Unknown layout: try to read the version from a version folder or the .minecraft metadata.
        let game=read_json(&game_dir.join("version.json")).and_then(|v|v["id"].as_str().map(str::to_string))
            .or_else(||read_json(&game_dir.join("launcher_profiles.json")).and_then(|v|v["profiles"].as_object().and_then(|p|p.values().next()).and_then(|p|p["lastVersionId"].as_str().map(str::to_string))))
            .unwrap_or_else(||"1.21.1".into());
        (game,"vanilla".to_string(),None)
    });
    let total=folder_size(&game_dir);
    if total>MAX_COPY_BYTES{return Err("Сборка больше 8 ГБ. Перенесите файлы вручную через «Открыть папку».".into());}
    let id=uuid::Uuid::new_v4().to_string();
    let folder=s.folder(&id)?;
    std::fs::create_dir_all(&folder).map_err(err)?;
    let prepared=(||->Result<()>{
        let mut db=s.conn()?;
        let tx=db.transaction().map_err(err)?;
        tx.execute("INSERT INTO instances(id,name,version,loader) VALUES(?1,?2,?3,?4)",rusqlite::params![id,name,game,loader]).map_err(err)?;
        if let Some(version)=&loader_version{tx.execute("INSERT INTO settings(key,value) VALUES(?1,?2)",rusqlite::params![format!("loaderVersion:{id}"),version]).map_err(err)?;}
        tx.commit().map_err(err)
    })();
    if let Err(error)=prepared{let _=std::fs::remove_dir_all(&folder);return Err(error);}
    progress(app,"Перенос сборки из другого лаунчера",0,1,"running");
    let mut copied=0u64;
    for dir in COPY_DIRS{
        let source=game_dir.join(dir);
        if source.is_dir(){copied+=copy_tree(&source,&folder.join(dir))?;}
    }
    for file in COPY_FILES{
        let source=game_dir.join(file);
        if source.is_file(){std::fs::copy(&source,folder.join(file)).map_err(err)?;copied+=source.metadata().map(|m|m.len()).unwrap_or(0);}
    }
    progress(app,&format!("Перенесено {:.0} МБ",copied as f64/1048576.),1,1,"complete");
    s.instance(&id)
}

#[tauri::command]
pub async fn import_launcher_instance(app:tauri::AppHandle,path:String,name:Option<String>)->Result<crate::store::Instance>{
    let path=PathBuf::from(path);
    if !path.is_dir(){return Err("Папка сборки не найдена".into());}
    tauri::async_runtime::spawn_blocking(move||import_inner(&app,&path,name)).await.map_err(err)?
}

#[tauri::command]
pub async fn pick_launcher_folder(app:tauri::AppHandle)->Result<Option<crate::store::Instance>>{
    let Some(path)=rfd::FileDialog::new().set_title("Выберите папку сборки из другого лаунчера").pick_folder()else{return Ok(None)};
    tauri::async_runtime::spawn_blocking(move||import_inner(&app,&path,None)).await.map_err(err)?.map(Some)
}

#[cfg(test)]
mod tests{use super::*;
 #[test]fn reads_prism_manifest(){
  let pack=json!({"components":[{"uid":"net.minecraft","version":"1.20.1"},{"uid":"net.fabricmc.fabric-loader","version":"0.15.7"}]});
  assert_eq!(parse_mmc_pack(&pack),Some(("1.20.1".into(),"fabric".into(),Some("0.15.7".into()))));
  assert_eq!(parse_mmc_pack(&json!({"components":[{"uid":"net.minecraft","version":"1.19.2"}]})),Some(("1.19.2".into(),"vanilla".into(),None)));
  assert_eq!(parse_mmc_pack(&json!({})),None);
 }
 #[test]fn reads_curseforge_instance(){
  let value=json!({"gameVersion":"1.18.2","baseModLoader":{"name":"forge-40.2.0"}});
  assert_eq!(parse_curseforge_instance(&value),Some(("1.18.2".into(),"forge".into(),Some("40.2.0".into()))));
  let plain=json!({"gameVersion":"1.20.1","baseModLoader":{"name":"fabric-0.15.0"}});
  assert_eq!(parse_curseforge_instance(&plain),Some(("1.20.1".into(),"fabric".into(),Some("0.15.0".into()))));
 }
 #[test]fn reads_gdlauncher_instance(){
  let value=json!({"version":{"id":"1.21"},"loader":{"type":"Fabric","version":"0.16.0"}});
  assert_eq!(parse_gdlauncher(&value),Some(("1.21".into(),"fabric".into(),Some("0.16.0".into()))));
 }
 #[test]fn neoforge_and_quilt_map_to_known_loaders(){
  let pack=json!({"components":[{"uid":"net.minecraft","version":"1.21.1"},{"uid":"net.neoforged","version":"21.1.80"}]});
  assert_eq!(parse_mmc_pack(&pack),Some(("1.21.1".into(),"neoforge".into(),Some("21.1.80".into()))));
  let quilt=json!({"components":[{"uid":"net.minecraft","version":"1.20.4"},{"uid":"org.quiltmc.quilt-loader","version":"0.23.1"}]});
  assert_eq!(parse_mmc_pack(&quilt),Some(("1.20.4".into(),"quilt".into(),Some("0.23.1".into()))));
 }
}
