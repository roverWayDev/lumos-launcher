use crate::{store::{Store,Result,err,Instance,inside},network::*};
use serde_json::{Value,json};
use tauri::Manager;
use std::{path::{Path,PathBuf},io::{Read,Write}};
const INSTANCE_SETTINGS: [&str; 12] = ["loaderVersion", "memory", "preferIpv4", "autoWorldBackup", "instanceIcon", "instanceIconManual", "instanceCover", "instanceBannerAscii", "instanceBannerColor", "javaPath", "jvmPreset", "jvmArgs"];
fn saved_settings(s:&Store,id:&str)->Vec<(String,String)> {
    INSTANCE_SETTINGS.iter().filter_map(|key|s.setting(&format!("{key}:{id}")).map(|value|((*key).to_string(),value))).collect()
}
fn write_settings(tx:&rusqlite::Transaction<'_>,id:&str,settings:&[(String,String)])->Result<()> {
    for (key,value) in settings {tx.execute("INSERT INTO settings(key,value) VALUES(?1,?2)",rusqlite::params![format!("{key}:{id}"),value]).map_err(err)?;}
    Ok(())
}
fn export_manifest(i:&Instance,settings:&[(String,String)])->Value {
    let values:serde_json::Map<String,Value>=settings.iter().map(|(key,value)|(key.clone(),json!(value))).collect();
    json!({"formatVersion":1,"name":i.name,"version":i.version,"loader":i.loader,"icon":values.get("instanceIcon"),"loaderVersion":values.get("loaderVersion"),"settings":values})
}
fn imported_settings(manifest:&Value,mrpack:bool,loader:&str)->Result<Vec<(String,String)>> {
    let mut settings=Vec::new();
    let loader_key=match loader {"fabric"=>"fabric-loader","quilt"=>"quilt-loader",other=>other};
    let exact=if mrpack{manifest["dependencies"].get(loader_key)}else{manifest.get("loaderVersion").filter(|v|!v.is_null()).or_else(||manifest["settings"].get("loaderVersion"))};
    if loader!="vanilla" {if let Some(value)=exact {let value=value.as_str().ok_or("Некорректная версия загрузчика в архиве")?;crate::store::safe_name(value)?;settings.push(("loaderVersion".into(),value.into()));}}
    if !mrpack {for key in INSTANCE_SETTINGS.into_iter().filter(|key|*key!="loaderVersion") {
        let value=manifest["settings"].get(key).or_else(||if key=="instanceIcon"{manifest.get("icon").filter(|v|!v.is_null())}else{None});
        if let Some(value)=value {let value=value.as_str().ok_or("Некорректная настройка сборки в архиве")?;
            let valid=match key {"memory"=>value.parse::<u64>().is_ok_and(|v|(1024..=32768).contains(&v)),"preferIpv4"|"autoWorldBackup"|"instanceIconManual"=>["on","off"].contains(&value),_=>value.len()<=2048};
            if !valid{return Err(format!("Недопустимое значение настройки {key} в архиве"));}settings.push((key.into(),value.into()));
        }
    }}Ok(settings)
}
fn copy_checked<R:Read,W:Write>(input:&mut R,output:&mut W,mut check:impl FnMut()->Result<()>,mut advanced:impl FnMut(u64))->Result<()> {
    let mut buffer=[0u8;65536];loop{check()?;let n=input.read(&mut buffer).map_err(err)?;if n==0{break}output.write_all(&buffer[..n]).map_err(err)?;advanced(n as u64);}check()
}
fn copy_tree(source:&Path,dest:&Path,total:&mut u64,s:&Store,app:&tauri::AppHandle)->Result<()> {
    std::fs::create_dir_all(dest).map_err(err)?;
    for e in std::fs::read_dir(source).map_err(err)?{s.check_cancel()?;let e=e.map_err(err)?;let kind=e.file_type().map_err(err)?;if kind.is_symlink(){return Err("Символические ссылки в сборке не поддерживаются".into());}let out=dest.join(e.file_name());if kind.is_dir(){copy_tree(&e.path(),&out,total,s,app)?;}else if kind.is_file(){let size=e.metadata().map_err(err)?.len();if total.saturating_add(size)>20*1024*1024*1024{return Err("Сборка превышает лимит копирования 20 ГБ".into());}let mut input=std::fs::File::open(e.path()).map_err(err)?;let mut output=std::fs::File::options().write(true).create_new(true).open(out).map_err(err)?;let mut last=*total;copy_checked(&mut input,&mut output,||s.check_cancel(),|n|{*total+=n;if *total-last>=4*1024*1024{progress(app,"Копирование сборки · байт",*total,0,"running");last=*total}})?;progress(app,"Копирование сборки · байт",*total,0,"running");}}Ok(())
}
#[tauri::command]pub async fn duplicate_instance(app:tauri::AppHandle,id:String)->Result<Instance>{
    tauri::async_runtime::spawn_blocking(move||{let s=app.state::<Store>();let _busy=Busy::acquire(&s)?;let original=s.instance(&id)?;if s.running.lock().map_err(err)?.contains(&id){return Err("Закройте игру перед копированием сборки".into());}
        let new_id=uuid::Uuid::new_v4().to_string();let dest=s.folder(&new_id)?;progress(&app,"Копирование сборки · байт",0,0,"running");let result=copy_tree(&s.folder(&id)?,&dest,&mut 0,&s,&app);if let Err(e)=result{let _=std::fs::remove_dir_all(&dest);finish(&app,&Err(e.clone()));return Err(e);}
        if let Err(error)=s.check_cancel(){let _=std::fs::remove_dir_all(&dest);finish(&app,&Err(error.clone()));return Err(error);}
        let settings=saved_settings(&s,&id);
        let persisted=(||->Result<()>{let mut db=s.conn()?;let tx=db.transaction().map_err(err)?;
            tx.execute("INSERT INTO instances(id,name,version,loader,installed) VALUES(?1,?2,?3,?4,?5)",rusqlite::params![new_id,format!("{} — копия",original.name),original.version,original.loader,original.installed]).map_err(err)?;
            tx.execute("INSERT INTO content(instance_id,project_id,version_id,filename,sha512) SELECT ?1,project_id,version_id,filename,sha512 FROM content WHERE instance_id=?2",rusqlite::params![new_id,id]).map_err(err)?;
            write_settings(&tx,&new_id,&settings)?;tx.commit().map_err(err)})();
        if let Err(error)=persisted{let _=std::fs::remove_dir_all(&dest);finish(&app,&Err(error.clone()));return Err(error);}
        let result=s.instance(&new_id);finish(&app,&result.as_ref().map(|_|()).map_err(Clone::clone));result
    }).await.map_err(err)?
}
fn zip_tree(zip:&mut zip::ZipWriter<std::fs::File>,source:&Path,root:&Path,include_worlds:bool,total:&mut u64,s:&Store,app:&tauri::AppHandle)->Result<()> {
    for e in std::fs::read_dir(source).map_err(err)?{s.check_cancel()?;let e=e.map_err(err)?;let kind=e.file_type().map_err(err)?;if kind.is_symlink(){continue;}let path=e.path();let relative=path.strip_prefix(root).map_err(err)?;let first=relative.components().next().map(|s|s.as_os_str().to_string_lossy().to_string()).unwrap_or_default();if ["natives","logs","crash-reports"].contains(&first.as_str())||(!include_worlds&&first=="saves"){continue;}
        if kind.is_dir(){zip_tree(zip,&path,root,include_worlds,total,s,app)?;}else if kind.is_file(){let size=e.metadata().map_err(err)?.len();if total.saturating_add(size)>20*1024*1024*1024{return Err("Экспорт превышает лимит 20 ГБ".into());}zip.start_file(format!("instance/{}",relative.to_string_lossy().replace('\\',"/")),zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated)).map_err(err)?;let mut input=std::fs::File::open(path).map_err(err)?;let mut last=*total;copy_checked(&mut input,zip,||s.check_cancel(),|n|{*total+=n;if *total-last>=4*1024*1024{progress(app,"Экспорт сборки · байт",*total,0,"running");last=*total}})?;progress(app,"Экспорт сборки · байт",*total,0,"running");}
    }Ok(())
}
fn replace_export(temp:&Path,path:&Path)->Result<()> {
    let backup=if path.exists(){
        let backup=path.with_extension(format!("backup-{}.zip",uuid::Uuid::new_v4()));
        std::fs::rename(path,&backup).map_err(err)?;
        Some(backup)
    }else{None};
    if let Err(error)=std::fs::rename(temp,path){
        if let Some(ref backup)=backup {if let Err(restore)=std::fs::rename(backup,path){return Err(format!("Не удалось завершить экспорт: {error}. Резервная копия сохранена в {}: {restore}",backup.display()));}}
        return Err(err(error));
    }
    Ok(())
}
#[tauri::command]pub async fn export_instance(app:tauri::AppHandle,id:String,include_worlds:bool)->Result<Option<String>>{
    tauri::async_runtime::spawn_blocking(move||{let s=app.state::<Store>();let _busy=Busy::acquire(&s)?;let i=s.instance(&id)?;if s.running.lock().map_err(err)?.contains(&id){return Err("Закройте игру перед экспортом, чтобы сохранить согласованные файлы".into());}
        let Some(path)=rfd::FileDialog::new().set_file_name("Lumos-сборка.lumos.zip").add_filter("Lumos archive",&["zip"]).save_file()else{return Ok(None)};
        progress(&app,"Экспорт сборки · байт",0,0,"running");let temp=path.with_extension(format!("{}.zip.part",uuid::Uuid::new_v4()));let result=(||{let file=std::fs::File::create(&temp).map_err(err)?;let mut zip=zip::ZipWriter::new(file);
            zip.start_file("lumos.json",zip::write::SimpleFileOptions::default()).map_err(err)?;zip.write_all(export_manifest(&i,&saved_settings(&s,&id)).to_string().as_bytes()).map_err(err)?;
            let folder=s.folder(&id)?;zip_tree(&mut zip,&folder,&folder,include_worlds,&mut 0,&s,&app)?;s.check_cancel()?;zip.finish().map_err(err)?;s.check_cancel()?;replace_export(&temp,&path)?;Ok(Some(path.to_string_lossy().to_string()))})();if result.is_err(){let _=std::fs::remove_file(&temp);}finish(&app,&result.as_ref().map(|_|()).map_err(Clone::clone));result
    }).await.map_err(err)?
}
fn read_manifest(path:&Path)->Result<(Value,bool)> {let mut zip=zip::ZipArchive::new(std::fs::File::open(path).map_err(err)?).map_err(err)?;
    for(name,mrpack)in [("lumos.json",false),("modrinth.index.json",true)]{if let Ok(mut file)=zip.by_name(name){if file.size()>4*1024*1024{return Err("Манифест слишком большой".into());}let mut text=String::new();file.read_to_string(&mut text).map_err(err)?;return Ok((serde_json::from_str(&text).map_err(err)?,mrpack));}}Err("Архив не содержит lumos.json или modrinth.index.json. Выберите архив Lumos или Modrinth .mrpack.".into())
}
fn extract_overrides(path:&Path,dest:&Path,mrpack:bool,s:&Store,app:&tauri::AppHandle)->Result<()> {let mut zip=zip::ZipArchive::new(std::fs::File::open(path).map_err(err)?).map_err(err)?;if zip.len()>100_000{return Err("В архиве слишком много файлов".into());}let mut total=0u64;let count=zip.len();for n in 0..count{s.check_cancel()?;if n%20==0{progress(app,"Распаковка файлов сборки",n as u64,count as u64,"running");}let mut e=zip.by_index(n).map_err(err)?;let relative=e.enclosed_name().ok_or("Архив содержит небезопасный путь")?;if !inside(&relative)||e.unix_mode().map(|m|m&0o170000==0o120000).unwrap_or(false){return Err("Небезопасный файл в архиве".into());}
        let rel=if mrpack{relative.strip_prefix("overrides").or_else(|_|relative.strip_prefix("client-overrides")).ok()}else{relative.strip_prefix("instance").ok()};let Some(rel)=rel else{continue};if rel.as_os_str().is_empty(){continue;}total+=e.size();if total>20*1024*1024*1024{return Err("Распакованная сборка превышает 20 ГБ".into());}let out=dest.join(rel);if e.is_dir(){std::fs::create_dir_all(out).map_err(err)?;}else{if let Some(p)=out.parent(){std::fs::create_dir_all(p).map_err(err)?;}let mut out_file=std::fs::File::create(out).map_err(err)?;copy_checked(&mut e,&mut out_file,||s.check_cancel(),|_|{})?;}}
    Ok(())
}
pub async fn import_path(s:&Store,app:&tauri::AppHandle,path:PathBuf)->Result<Instance>{
    let (manifest,mrpack)=read_manifest(&path)?;let name=manifest["name"].as_str().unwrap_or("Импортированная сборка").chars().take(80).collect::<String>();let version=if mrpack{manifest["dependencies"]["minecraft"].as_str()}else{manifest["version"].as_str()}.ok_or("В архиве не указана версия Minecraft")?;crate::store::safe_name(version)?;
    let loader=if mrpack{if !manifest["dependencies"]["fabric-loader"].is_null(){"fabric"}else if !manifest["dependencies"]["quilt-loader"].is_null(){"quilt"}else if !manifest["dependencies"]["neoforge"].is_null(){"neoforge"}else if !manifest["dependencies"]["forge"].is_null(){"forge"}else{"vanilla"}}else{manifest["loader"].as_str().unwrap_or("vanilla")};
    if !["vanilla","fabric","quilt","forge","neoforge"].contains(&loader){return Err("Неизвестный загрузчик в архиве".into());}
    let settings=imported_settings(&manifest,mrpack,loader)?;
    let id=uuid::Uuid::new_v4().to_string();let folder=s.folder(&id)?;std::fs::create_dir_all(&folder).map_err(err)?;
    let result=async {extract_overrides(&path,&folder,mrpack,s,app)?;
        if mrpack{let files=manifest["files"].as_array().ok_or("Нет списка файлов модпака")?;if files.len()>20000{return Err("Слишком много файлов в модпаке".into());}for(n,file)in files.iter().enumerate(){s.check_cancel()?;if file["env"]["client"]=="unsupported"{continue;}let relative=Path::new(file["path"].as_str().ok_or("Нет пути файла")?);if !inside(relative){return Err("Небезопасный путь файла модпака".into());}let url=file["downloads"].as_array().and_then(|v|v.iter().filter_map(Value::as_str).find(|u|trusted(u).is_ok())).ok_or("Модпак содержит файл из неподдерживаемого источника. Доступны официальные источники и CDN Modrinth.")?;let hash=file["hashes"]["sha512"].as_str().or_else(||file["hashes"]["sha1"].as_str()).ok_or("Нет хеша файла модпака")?;progress(app,"Импорт Modrinth-модпака",n as u64,files.len() as u64,"running");download(s,url,&folder.join(relative),hash).await?;}}
        // Runtime metadata is rebuilt on installation; imports never trust an arbitrary mainClass.
        let runtime=folder.join("version.json");if runtime.exists(){std::fs::remove_file(runtime).map_err(err)?;}
        {let mut db=s.conn()?;let tx=db.transaction().map_err(err)?;
        tx.execute("INSERT INTO instances(id,name,version,loader) VALUES(?1,?2,?3,?4)",rusqlite::params![id,name,version,loader]).map_err(err)?;
        write_settings(&tx,&id,&settings)?;tx.commit().map_err(err)?;}s.instance(&id)
    }.await;
    if result.is_err(){let _=std::fs::remove_dir_all(folder);}result
}
#[tauri::command]pub async fn import_instance(app:tauri::AppHandle)->Result<Option<Instance>>{
    let path=tauri::async_runtime::spawn_blocking(||rfd::FileDialog::new().add_filter("Сборки Lumos и Modrinth",&["zip","mrpack"]).pick_file()).await.map_err(err)?;let Some(path)=path else{return Ok(None)};let s=app.state::<Store>();let _busy=Busy::acquire(&s)?;let result=import_path(&s,&app,path).await;finish(&app,&result.as_ref().map(|_|()).map_err(Clone::clone));result.map(Some)
}
#[tauri::command]pub async fn import_instance_file(app:tauri::AppHandle,path:String)->Result<Instance>{
    let path_buf=PathBuf::from(path);
    if !path_buf.is_file(){return Err("Файл сборки не найден".into());}
    let s=app.state::<Store>();let _busy=Busy::acquire(&s)?;let result=import_path(&s,&app,path_buf).await;finish(&app,&result.as_ref().map(|_|()).map_err(Clone::clone));result
}
fn mrpack_dependencies(instance:&Instance,loader_version:Option<&str>)->Value{
    let mut deps=serde_json::Map::new();
    deps.insert("minecraft".into(),json!(instance.version));
    if instance.loader!="vanilla"{
        let key=match instance.loader.as_str(){"fabric"=>"fabric-loader","quilt"=>"quilt-loader",other=>other};
        if let Some(v)=loader_version.filter(|s|!s.is_empty()){deps.insert(key.into(),json!(v));}
    }
    Value::Object(deps)
}
fn zip_overrides_tree(zip:&mut zip::ZipWriter<std::fs::File>,source:&Path,root:&Path,include_worlds:bool,skipped:&std::collections::HashSet<String>,total:&mut u64,s:&Store,app:&tauri::AppHandle)->Result<()>{
    for e in std::fs::read_dir(source).map_err(err)?{
        s.check_cancel()?;let e=e.map_err(err)?;let kind=e.file_type().map_err(err)?;if kind.is_symlink(){continue;}
        let path=e.path();let relative=path.strip_prefix(root).map_err(err)?;
        let rel_norm=relative.to_string_lossy().replace('\\',"/");
        let first=relative.components().next().map(|c|c.as_os_str().to_string_lossy().to_string()).unwrap_or_default();
        if ["natives","logs","crash-reports","CustomSkinLoader"].contains(&first.as_str())||rel_norm=="version.json"||(!include_worlds&&first=="saves"){continue;}
        if kind.is_dir(){zip_overrides_tree(zip,&path,root,include_worlds,skipped,total,s,app)?;}
        else if kind.is_file(){
            if skipped.contains(&rel_norm){continue;}
            let size=e.metadata().map_err(err)?.len();
            if total.saturating_add(size)>20*1024*1024*1024{return Err("Экспорт .mrpack превышает лимит 20 ГБ".into());}
            zip.start_file(format!("overrides/{rel_norm}"),zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated)).map_err(err)?;
            let mut input=std::fs::File::open(path).map_err(err)?;
            let mut last=*total;
            copy_checked(&mut input,zip,||s.check_cancel(),|n|{*total+=n;if *total-last>=4*1024*1024{progress(app,"Экспорт .mrpack · байт",*total,0,"running");last=*total}})?;
        }
    }
    Ok(())
}
#[tauri::command]pub async fn export_mrpack(app:tauri::AppHandle,id:String,include_worlds:bool)->Result<Option<String>>{
    let s=app.state::<Store>();
    let _busy=Busy::acquire(&s)?;
    let i=s.instance(&id)?;
    if s.running.lock().map_err(err)?.contains(&id){return Err("Закройте игру перед экспортом .mrpack".into());}
    let default_name=format!("{}.mrpack",i.name.chars().map(|c|if "/\\:<>|\"?*".contains(c){'-'}else{c}).collect::<String>());
    let dest=tauri::async_runtime::spawn_blocking(move||rfd::FileDialog::new().set_file_name(&default_name).add_filter("Modrinth Modpack",&["mrpack"]).save_file()).await.map_err(err)?;
    let Some(path)=dest else{return Ok(None)};
    let records:Vec<(String,String,String,String)>={let db=s.conn()?;let mut q=db.prepare("SELECT project_id,version_id,filename,sha512 FROM content WHERE instance_id=?1 AND project_id NOT LIKE 'curseforge:%'").map_err(err)?;let rows=q.query_map([&id],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?))).map_err(err)?.collect::<std::result::Result<Vec<_>,_>>().map_err(err)?;rows};
    let folder=s.folder(&id)?;
    let loader_ver=s.setting(&format!("loaderVersion:{id}"));
    let mut mrpack_files=Vec::<Value>::new();
    let mut exported_rel=std::collections::HashSet::<String>::new();
    progress(&app,"Собираем манифест .mrpack",0,records.len() as u64,"running");
    for (n,(_,version_id,filename,hash512)) in records.iter().enumerate(){
        s.check_cancel()?;
        progress(&app,"Собираем манифест .mrpack",n as u64,records.len() as u64,"running");
        let mut found_rel=None;
        for dir in ["mods","resourcepacks","shaderpacks"]{
            if folder.join(dir).join(filename).is_file(){found_rel=Some(format!("{dir}/{filename}"));break;}
        }
        let Some(rel_path)=found_rel else{continue;};
        if let Ok(ver)=get_json(&s,&format!("https://api.modrinth.com/v2/version/{version_id}")).await{
            if let Some(file)=ver["files"].as_array().and_then(|arr|arr.iter().find(|f|f["filename"].as_str()==Some(filename.as_str())).or_else(||arr.first())){
                if let (Some(url),Some(sha1),Some(sha512),Some(size))=(file["url"].as_str(),file["hashes"]["sha1"].as_str(),file["hashes"]["sha512"].as_str(),file["size"].as_u64()){
                    if sha512.eq_ignore_ascii_case(hash512){
                        mrpack_files.push(json!({"path":rel_path,"hashes":{"sha1":sha1,"sha512":sha512},"env":{"client":"required","server":"optional"},"downloads":[url],"fileSize":size}));
                        exported_rel.insert(rel_path);
                    }
                }
            }
        }
    }
    let manifest=json!({"formatVersion":1,"game":"minecraft","versionId":format!("{}-lumos",i.version),"name":i.name,"summary":"Exported from Lumos Launcher","dependencies":mrpack_dependencies(&i,loader_ver.as_deref()),"files":mrpack_files});
    let app_clone=app.clone();
    let result=tauri::async_runtime::spawn_blocking(move||{
        let st=app_clone.state::<Store>();
        let temp=path.with_extension(format!("{}.mrpack.part",uuid::Uuid::new_v4()));
        let res=(||{
            let file=std::fs::File::create(&temp).map_err(err)?;
            let mut zip=zip::ZipWriter::new(file);
            zip.start_file("modrinth.index.json",zip::write::SimpleFileOptions::default()).map_err(err)?;
            zip.write_all(serde_json::to_string_pretty(&manifest).map_err(err)?.as_bytes()).map_err(err)?;
            zip_overrides_tree(&mut zip,&folder,&folder,include_worlds,&exported_rel,&mut 0,&st,&app_clone)?;
            st.check_cancel()?;
            zip.finish().map_err(err)?;
            replace_export(&temp,&path)?;
            Ok(Some(path.to_string_lossy().to_string()))
        })();
        if res.is_err(){let _=std::fs::remove_file(&temp);}
        res
    }).await.map_err(err)?;
    finish(&app,&result.as_ref().map(|_|()).map_err(Clone::clone));
    result
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]fn copying_can_be_cancelled_without_finishing_input(){let data=vec![7u8;200_000];let mut reader=std::io::Cursor::new(data);let mut writer=Vec::new();let mut calls=0;let result=copy_checked(&mut reader,&mut writer,||{calls+=1;if calls>2{Err("Отменено".into())}else{Ok(())}},|_|{});assert!(result.is_err());assert!(!writer.is_empty());assert!(writer.len()<200_000);}
    #[test]fn mrpack_preserves_exact_loader_versions(){
        for (loader,key) in [("fabric","fabric-loader"),("quilt","quilt-loader"),("forge","forge"),("neoforge","neoforge")] {
            let manifest=json!({"dependencies":{(key):"0.16.10"}});
            assert_eq!(imported_settings(&manifest,true,loader).unwrap(),vec![("loaderVersion".into(),"0.16.10".into())]);
        }
    }
    #[test]fn lumos_manifest_roundtrips_runtime_and_appearance(){
        let i=Instance{id:"original".into(),name:"Сборка".into(),version:"1.19.2".into(),loader:"fabric".into(),installed:true,created:String::new(),last_played:None};
        let settings=vec![("loaderVersion".into(),"0.16.10".into()),("memory".into(),"4096".into()),("preferIpv4".into(),"on".into()),("autoWorldBackup".into(),"off".into()),("instanceIcon".into(),"mountain".into()),("instanceCover".into(),"moon".into())];
        assert_eq!(imported_settings(&export_manifest(&i,&settings),false,"fabric").unwrap(),settings);
        assert!(imported_settings(&json!({"name":"Legacy","icon":"star"}),false,"fabric").unwrap().contains(&("instanceIcon".into(),"star".into())));
    }
    #[test]fn import_rejects_unsafe_settings_and_ignores_global_keys(){
        for settings in [json!({"memory":"999999"}),json!({"preferIpv4":"invalid"}),json!({"loaderVersion":"../escape"})] {
            assert!(imported_settings(&json!({"settings":settings}),false,"fabric").is_err());
        }
        assert!(imported_settings(&json!({"settings":{"removedLegacyKey":"private","profile":"other"}}),false,"fabric").unwrap().is_empty());
    }
    #[test]fn duplicated_settings_are_isolated_and_transactional(){
        let mut db=rusqlite::Connection::open_in_memory().unwrap();
        db.execute_batch("CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT NOT NULL); INSERT INTO settings VALUES('memory:original','4096');").unwrap();
        let values=vec![("loaderVersion".into(),"0.16.10".into()),("memory".into(),"4096".into()),("preferIpv4".into(),"on".into())];
        {let tx=db.transaction().unwrap();write_settings(&tx,"copy",&values).unwrap();tx.commit().unwrap();}
        assert_eq!(db.query_row("SELECT value FROM settings WHERE key='memory:copy'",[],|r|r.get::<_,String>(0)).unwrap(),"4096");
        {let tx=db.transaction().unwrap();let conflicting=vec![("instanceCover".into(),"moon".into()),("memory".into(),"8192".into())];assert!(write_settings(&tx,"copy",&conflicting).is_err());}
        assert_eq!(db.query_row("SELECT COUNT(*) FROM settings WHERE key='instanceCover:copy'",[],|r|r.get::<_,u32>(0)).unwrap(),0);
        assert_eq!(db.query_row("SELECT value FROM settings WHERE key='memory:original'",[],|r|r.get::<_,String>(0)).unwrap(),"4096");
    }
    #[test]fn mrpack_export_uses_standard_dependency_keys(){
        let i=Instance{id:"x".into(),name:"Test".into(),version:"1.21.4".into(),loader:"fabric".into(),installed:true,created:String::new(),last_played:None};
        let deps=mrpack_dependencies(&i,Some("0.16.10"));
        assert_eq!(deps["minecraft"],"1.21.4");
        assert_eq!(deps["fabric-loader"],"0.16.10");
    }
}
