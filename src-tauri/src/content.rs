use crate::{store::{Store,Result,err,safe_name},network::*};
use serde_json::{Value,json};
use tauri::Manager;
use std::collections::HashSet;

#[tauri::command]pub async fn project_detail(s:tauri::State<'_,Store>,project:String,instance_id:Option<String>)->Result<Value>{
    safe_name(&project)?;let data=get_json(&s,&format!("https://api.modrinth.com/v2/project/{project}")).await?;
    let mut url=reqwest::Url::parse(&format!("https://api.modrinth.com/v2/project/{project}/version")).map_err(err)?;
    if let Some(id)=instance_id{let i=s.instance(&id)?;url.query_pairs_mut().append_pair("game_versions",&json!([i.version]).to_string());if data["project_type"]=="mod"{url.query_pairs_mut().append_pair("loaders",&json!([i.loader]).to_string());}}
    let versions=get_json(&s,url.as_str()).await?;Ok(json!({"project":data,"versions":versions.as_array().map(|v|v.iter().take(40).cloned().collect::<Vec<_>>()).unwrap_or_default()}))
}

#[tauri::command]pub async fn search_content(s:tauri::State<'_,Store>,query:String,kind:String,instance_id:Option<String>,offset:u32,sort:Option<String>,game_version:Option<String>,loader:Option<String>)->Result<Value>{
    if query.len()>200{return Err("Слишком длинный поисковый запрос".into());}
    if !["mod","resourcepack","shader","modpack","datapack"].contains(&kind.as_str()){return Err("Неизвестная категория".into());}
    let mut facets=vec![vec![format!("project_type:{kind}")]];
    if let Some(id)=instance_id{let i=s.instance(&id)?;facets.push(vec![format!("versions:{}",i.version)]);if kind=="mod"{facets.push(vec![format!("categories:{}",i.loader)]);}}
    let order=sort.as_deref().unwrap_or("downloads");
    if !["downloads","relevance","updated","newest","follows"].contains(&order){return Err("Неизвестная сортировка каталога".into());}
    if let Some(game)=game_version.as_deref(){safe_name(game)?;facets.push(vec![format!("versions:{game}")]);}
    if let Some(loader)=loader.as_deref(){
        if !["fabric","quilt","forge","neoforge"].contains(&loader){return Err("Неизвестный загрузчик".into());}
        if kind=="mod"{facets.push(vec![format!("categories:{loader}")]);}
    }
    let mut url=reqwest::Url::parse("https://api.modrinth.com/v2/search").map_err(err)?;
    url.query_pairs_mut().append_pair("query",&query).append_pair("limit","12").append_pair("offset",&offset.min(10000).to_string()).append_pair("index",order).append_pair("facets",&json!(facets).to_string());
    use std::hash::{Hash,Hasher};
    let mut hasher=std::collections::hash_map::DefaultHasher::new();url.as_str().hash(&mut hasher);
    let path=s.root.join("cache").join(format!("search-{:x}.json",hasher.finish()));
    let cached=std::fs::read(&path).ok().and_then(|bytes|serde_json::from_slice::<Value>(&bytes).ok());
    let fresh=std::fs::metadata(&path).ok().and_then(|m|m.modified().ok()).and_then(|t|t.elapsed().ok()).map(|a|a.as_secs()<300).unwrap_or(false);
    if fresh {if let Some(value)=cached.as_ref(){return Ok(value.clone());}}
    match get_json(&s,url.as_str()).await {Ok(value)=>{if let Ok(bytes)=serde_json::to_vec(&value){let _=std::fs::write(path,bytes);}Ok(value)},Err(error)=>cached.ok_or(error)}
}
async fn compatible(s:&Store,project:&str,instance:&crate::store::Instance,kind:&str)->Result<Value>{
    safe_name(project)?;let mut url=reqwest::Url::parse(&format!("https://api.modrinth.com/v2/project/{project}/version")).map_err(err)?;
    url.query_pairs_mut().append_pair("game_versions",&json!([instance.version]).to_string()).append_pair("include_changelog","false");
    if kind=="mod"{url.query_pairs_mut().append_pair("loaders",&json!([instance.loader]).to_string());}
    let list=get_json(s,url.as_str()).await?;list.as_array().and_then(|a|a.iter().find(|v|v["version_type"]=="release").or_else(||a.first())).cloned().ok_or("Нет совместимой версии дополнения для этой сборки".into())
}
fn validate_modrinth_version(version:&Value,instance:&crate::store::Instance,kind:&str,project:Option<&str>)->Result<()> {
    if project.is_some_and(|id|version["project_id"].as_str()!=Some(id)){return Err("Выбранная версия принадлежит другому проекту".into());}
    if !version["game_versions"].as_array().is_some_and(|versions|versions.iter().any(|v|v.as_str()==Some(instance.version.as_str()))){return Err("Дополнение несовместимо с версией Minecraft".into());}
    if kind=="mod"&&!version["loaders"].as_array().is_some_and(|loaders|loaders.iter().any(|v|v.as_str()==Some(instance.loader.as_str()))){return Err("Дополнение несовместимо с загрузчиком сборки".into());}
    Ok(())
}
async fn resolve(s:&Store,id:&str,project:&str,kind:&str,fixed_version:Option<&str>)->Result<Vec<Value>>{
    let i=s.instance(id)?;if kind=="mod"&&i.loader=="vanilla"{return Err("Моды требуют Fabric, Forge, NeoForge или Quilt. Выберите совместимую сборку.".into());}
    if !["mod","resourcepack","shader","datapack"].contains(&kind){return Err("Импорт модпаков ещё не поддерживается. Используйте обычные сборки.".into());}
    let first=if let Some(version)=fixed_version{safe_name(project)?;safe_name(version)?;let value=get_json(s,&format!("https://api.modrinth.com/v2/version/{version}")).await?;validate_modrinth_version(&value,&i,kind,Some(project))?;value}else{compatible(s,project,&i,kind).await?};let mut queue=vec![first];let mut result=Vec::new();let mut visited=HashSet::new();
    while let Some(v)=queue.pop(){let version=v["id"].as_str().ok_or("Некорректная версия дополнения")?.to_string();if !visited.insert(version){continue;}if visited.len()>100{return Err("Слишком много зависимостей".into());}
        if let Some(deps)=v["dependencies"].as_array(){for dep in deps{
            if dep["dependency_type"]=="incompatible"{if let Some(project)=dep["project_id"].as_str(){let count:u32=s.conn()?.query_row("SELECT COUNT(*) FROM content WHERE instance_id=?1 AND project_id=?2",rusqlite::params![id,project],|r|r.get(0)).map_err(err)?;if count>0{return Err("Обнаружен конфликт с уже установленным дополнением".into());}}}
            if dep["dependency_type"]!="required"{continue;}
            let d=if let Some(version)=dep["version_id"].as_str(){safe_name(version)?;get_json(s,&format!("https://api.modrinth.com/v2/version/{version}")).await?}else if let Some(project)=dep["project_id"].as_str(){compatible(s,project,&i,"mod").await?}else{return Err("Зависимость без идентификатора".into());};
            validate_modrinth_version(&d,&i,"mod",dep["project_id"].as_str())?;queue.push(d);
        }}result.push(v);
    }Ok(result)
}
#[tauri::command]pub async fn plan_content(s:tauri::State<'_,Store>,id:String,project:String,kind:String)->Result<Value>{let plan=resolve(&s,&id,&project,&kind,None).await?;Ok(json!(plan.iter().map(|v|json!({"name":v["name"],"version":v["version_number"],"id":v["id"]})).collect::<Vec<_>>()))}
#[tauri::command]pub async fn install_content(app:tauri::AppHandle,id:String,project:String,kind:String)->Result<()> {
    install_content_inner(app,id,project,kind,None).await
}
pub async fn install_content_version(app:tauri::AppHandle,id:String,project:String,kind:String,version:String)->Result<()> {
    install_content_inner(app,id,project,kind,Some(version)).await
}
fn install_directory(kind:&str,is_dependency:bool,project_type:Option<&str>)->Result<&'static str>{
    if is_dependency{
        return match project_type {
            Some("resourcepack") => Ok("resourcepacks"),
            Some("shader") => Ok("shaderpacks"),
            _ => Ok("mods"),
        };
    }
    match kind{"mod"=>Ok("mods"),"resourcepack"=>Ok("resourcepacks"),"shader"=>Ok("shaderpacks"),"datapack"=>Err("Датапаки устанавливаются в конкретный мир. Откройте папку сборки и выберите мир.".into()),_=>Err("Категория не поддерживается".into())}
}
async fn install_content_inner(app:tauri::AppHandle,id:String,project:String,kind:String,version:Option<String>)->Result<()> {
    let s=app.state::<Store>();let _busy=Busy::acquire(&s)?;if s.running.lock().map_err(err)?.contains(&id){return Err("Закройте Minecraft перед установкой дополнений".into());}
    let result=async{
        let plan=resolve(&s,&id,&project,&kind,version.as_deref()).await?;let folder=s.folder(&id)?;install_directory(&kind,false,None)?;
        let mut staged_files = Vec::new();
        for (n, v) in plan.iter().enumerate() {
            s.check_cancel()?;
            progress(&app, &format!("Установка {}", v["name"].as_str().unwrap_or("дополнения")), n as u64, plan.len() as u64, "running");
            let files = v["files"].as_array().ok_or("Нет файлов дополнения")?;
            let file = files.iter().find(|f| f["primary"] == true).or_else(|| files.first()).ok_or("Нет файлов")?;
            let filename = safe_name(file["filename"].as_str().ok_or("Нет имени файла")?)?;
            let hash = file["hashes"]["sha512"].as_str().filter(|h| h.len() == 128 && h.bytes().all(|b| b.is_ascii_hexdigit())).ok_or("Некорректная SHA-512 файла")?;
            let project = v["project_id"].as_str().ok_or("Нет ID проекта")?;
            let version = v["id"].as_str().ok_or("Нет ID версии")?;
            let cache = s.root.join("cache/content").join(hash).join(filename);
            download(&s, file["url"].as_str().ok_or("Нет адреса файла")?, &cache, hash).await?;
            let target_dir = if n > 0 {
                let ptype = get_json(&s, &format!("https://api.modrinth.com/v2/project/{project}")).await.ok().and_then(|p| p["project_type"].as_str().map(str::to_owned));
                install_directory(&kind, true, ptype.as_deref())?
            } else {
                install_directory(&kind, false, None)?
            };
            staged_files.push((project, version, filename, hash, cache, target_dir));
        }
        let backup = s.root.join("backups").join(format!("content-{}", uuid::Uuid::new_v4()));
        let mut db = s.conn()?;
        let tx = db.transaction().map_err(err)?;
        let mut moved = Vec::new();
        let mut published = Vec::new();
        let result = (|| -> Result<()> {
            use rusqlite::OptionalExtension;
            let mut filenames = HashSet::new();
            let mut projects = HashSet::new();
            for (project, version, filename, hash, cache, target) in staged_files {
                s.check_cancel()?;
                if !filenames.insert(format!("{target}/{}",filename.to_lowercase())) || !projects.insert(project) {
                    return Err("План установки содержит конфликт версий или имён файлов".into());
                }
                let directory=folder.join(target);
                std::fs::create_dir_all(&directory).map_err(err)?;
                let old: Option<String> = tx.query_row("SELECT filename FROM content WHERE instance_id=?1 AND project_id=?2",
                    rusqlite::params![id, project], |row| row.get(0)).optional().map_err(err)?;
                let dest = directory.join(filename);
                if dest.exists() && !old.as_deref().is_some_and(|name| name.eq_ignore_ascii_case(filename)) {
                    return Err(format!("Файл {filename} уже есть в сборке. Переместите его в резервную папку перед установкой."));
                }
                if let Some(old) = old {
                    safe_name(&old)?;
                    for name in [old.clone(), format!("{old}.disabled")] {
                        let source = directory.join(&name);
                        if source.exists() {
                            if !source.is_file() { return Err(format!("Путь {name} занят папкой")); }
                            std::fs::create_dir_all(&backup).map_err(err)?;
                            let saved = backup.join(format!("{}-{name}", moved.len()));
                            std::fs::rename(&source, &saved).map_err(err)?;
                            moved.push((source, saved));
                        }
                    }
                }
                published.push(dest.clone());
                if std::fs::hard_link(&cache, &dest).is_err() {
                    let mut input = std::fs::File::open(cache).map_err(err)?;
                    let mut output = std::fs::File::options().write(true).create_new(true).open(&dest).map_err(err)?;
                    std::io::copy(&mut input, &mut output).map_err(err)?;
                    output.sync_all().map_err(err)?;
                }
                tx.execute("INSERT INTO content(instance_id,project_id,version_id,filename,sha512) VALUES(?1,?2,?3,?4,?5) ON CONFLICT(instance_id,project_id) DO UPDATE SET version_id=excluded.version_id,filename=excluded.filename,sha512=excluded.sha512",
                    rusqlite::params![id, project, version, filename, hash]).map_err(err)?;
            }
            s.check_cancel()?;
            tx.commit().map_err(err)
        })();
        if let Err(error) = result {
            let mut rollback_failed = false;
            for path in published.into_iter().rev() {
                rollback_failed |= std::fs::remove_file(path).is_err();
            }
            for (source, saved) in moved.into_iter().rev() {
                rollback_failed |= source.exists() || std::fs::rename(saved, source).is_err();
            }
            if rollback_failed {
                return Err(format!("{error}. Не удалось полностью восстановить файлы. Резервные копии: {}", backup.display()));
            }
            return Err(error);
        }
        Ok(())
    }.await;finish(&app,&result);result
}
#[tauri::command]
pub async fn install_datapack(app: tauri::AppHandle, id: String, project: String, world: String) -> Result<()> {
    let s = app.state::<Store>();
    let _busy = Busy::acquire(&s)?;
    if s.running.lock().map_err(err)?.contains(&id) {
        return Err("Закройте Minecraft перед изменением мира".into());
    }
    safe_name(&world)?;
    let instance = s.instance(&id)?;
    let result = async {
        let saves = s.folder(&id)?.join("saves");
        let world_path = saves.join(world);
        if !world_path.join("level.dat").is_file() {
            return Err("В выбранной папке нет мира Minecraft".into());
        }
        let world_path = world_path.canonicalize().map_err(err)?;
        if world_path.parent() != Some(saves.canonicalize().map_err(err)?.as_path()) {
            return Err("Мир находится за пределами папки сохранений".into());
        }
        safe_name(&project)?;
        let metadata = get_json(&s, &format!("https://api.modrinth.com/v2/project/{project}")).await?;
        if metadata["project_type"] != "datapack" {
            return Err("Выбранный проект не является датапаком".into());
        }
        let version = compatible(&s, &project, &instance, "datapack").await?;
        if version["dependencies"].as_array().is_some_and(|deps| deps.iter().any(|dep| dep["dependency_type"] == "required")) {
            return Err("У этого датапака есть обязательные зависимости. Проверьте инструкцию автора на Modrinth.".into());
        }
        let files = version["files"].as_array().ok_or("Нет файлов датапака")?;
        let zip_files = || files.iter().filter(|f| f["filename"].as_str().is_some_and(|n| n.to_ascii_lowercase().ends_with(".zip")));
        let file = zip_files().find(|f| f["primary"] == true).or_else(|| zip_files().next()).ok_or("Нет ZIP-файла датапака")?;
        let filename = safe_name(file["filename"].as_str().ok_or("Нет имени файла")?)?;
        let hash = file["hashes"]["sha512"].as_str().filter(|h| h.len() == 128 && h.bytes().all(|b| b.is_ascii_hexdigit())).ok_or("Нет SHA-512 датапака")?;
        let dir = world_path.join("datapacks");
        std::fs::create_dir_all(&dir).map_err(err)?;
        if dir.canonicalize().map_err(err)?.parent() != Some(world_path.as_path()) {
            return Err("Папка датапаков находится за пределами мира".into());
        }
        let dest = dir.join(filename);
        if dest.exists() {
            return Err("Файл с таким именем уже есть в мире".into());
        }
        let staged = dir.join(format!(".lumos-{}.part", uuid::Uuid::new_v4()));
        download_progress(&s, file["url"].as_str().ok_or("Нет URL датапака")?, &staged, hash, Some((&app, "Загрузка датапака"))).await?;
        let publish = s.check_cancel().and_then(|_| std::fs::hard_link(&staged, dest).map_err(err));
        let _ = std::fs::remove_file(staged);
        publish
    }.await;
    finish(&app, &result);
    result
}
#[tauri::command]pub fn installed_content(s:tauri::State<Store>,id:String)->Result<Value>{s.instance(&id)?;let db=s.conn()?;let mut q=db.prepare("SELECT project_id,filename,version_id FROM content WHERE instance_id=?") .map_err(err)?;let values=q.query_map([id],|r|Ok(json!({"projectId":r.get::<_,String>(0)?,"filename":r.get::<_,String>(1)?,"versionId":r.get::<_,String>(2)?}))).map_err(err)?.collect::<std::result::Result<Vec<_>,_>>().map_err(err)?;Ok(json!(values))}

fn newer_release(current:&Value,latest:&Value,project:&str)->bool{
 let Some(current_date)=current["date_published"].as_str() else{return false};
 let Some(latest_date)=latest["date_published"].as_str() else{return false};
 current["project_id"].as_str()==Some(project)&&latest["project_id"].as_str()==Some(project)
  && latest["version_type"]=="release" && current["id"]!=latest["id"] && latest_date>current_date
}

/// Checks only files recorded as Modrinth installations; no file is modified.
#[tauri::command]
pub async fn check_content_updates(app:tauri::AppHandle,id:String,kind:String)->Result<Value>{
 use futures_util::{stream,StreamExt};
 let s=app.state::<Store>();let _busy=Busy::acquire(&s)?;
 let result=async{
  let instance=s.instance(&id)?;let dir=s.folder(&id)?.join(content_folder(&kind)?);
  let rows:Vec<(String,String,String,String)>={let db=s.conn()?;let mut q=db.prepare("SELECT project_id,filename,version_id,sha512 FROM content WHERE instance_id=?1").map_err(err)?;let data=q.query_map([&id],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?))).map_err(err)?.collect::<std::result::Result<Vec<_>,_>>().map_err(err)?;data};
  let mut files=Vec::new();let mut skipped=0usize;
  for (project,filename,version,hash) in rows{safe_name(&filename)?;let disabled=format!("{filename}.disabled");let name=if dir.join(&filename).is_file(){filename.clone()}else if dir.join(&disabled).is_file(){disabled}else{continue};if project.starts_with("curseforge:")||safe_name(&project).is_err()||safe_name(&version).is_err(){skipped+=1;continue}files.push((project,name,version,hash));}
  let total=files.len();let mut done=0usize;let mut failed=0usize;let mut updates=Vec::new();progress(&app,"Проверяем обновления Modrinth",0,total as u64,"running");
  let mut tasks=stream::iter(files.into_iter().map(|(project,filename,version,hash)|{let instance=&instance;let s=&*s;let kind=&kind;let dir=&dir;async move{
   use sha2::{Digest,Sha512};use tokio::io::AsyncReadExt;
   let mut input=tokio::fs::File::open(dir.join(&filename)).await.map_err(err)?;let mut digest=Sha512::new();let mut buf=[0u8;65536];loop{s.check_cancel()?;let n=input.read(&mut buf).await.map_err(err)?;if n==0{break}digest.update(&buf[..n]);}if !format!("{:x}",digest.finalize()).eq_ignore_ascii_case(&hash){return Err("Файл изменён после установки".into())}
   let current=get_json(s,&format!("https://api.modrinth.com/v2/version/{version}")).await?;
   let latest=compatible(s,&project,instance,kind).await?;
   validate_modrinth_version(&latest,instance,kind,Some(&project))?;
   Ok::<_,String>((project,filename,current,latest))
  }})).buffered(4);
  while let Some(item)=tasks.next().await{s.check_cancel()?;done+=1;progress(&app,"Проверяем обновления Modrinth",done as u64,total as u64,"running");match item{Ok((project,filename,current,latest))=>{if newer_release(&current,&latest,&project){updates.push(json!({"projectId":project,"filename":filename,"currentVersion":current["version_number"],"latestVersion":latest["version_number"],"latestId":latest["id"]}));}},Err(_)=>failed+=1}}
  Ok(json!({"updates":updates,"checked":total-failed,"failed":failed,"skipped":skipped}))
 }.await;
 finish(&app,&result.as_ref().map(|_|()).map_err(Clone::clone));result
}
#[tauri::command]pub fn open_project(slug:String)->Result<()> {safe_name(&slug)?;std::process::Command::new("explorer.exe").arg(format!("https://modrinth.com/project/{slug}")).spawn().map_err(err)?;Ok(())}

#[tauri::command]pub async fn install_modpack(app:tauri::AppHandle,project:String)->Result<crate::store::Instance>{
    let s=app.state::<Store>();let _busy=Busy::acquire(&s)?;safe_name(&project)?;
    let result=async{let versions=get_json(&s,&format!("https://api.modrinth.com/v2/project/{project}/version")).await?;let version=versions.as_array().and_then(|v|v.first()).ok_or("Нет версий модпака")?;let files=version["files"].as_array().ok_or("Нет файлов модпака")?;let file=files.iter().find(|f|f["primary"]==true&&f["filename"].as_str().unwrap_or("").ends_with(".mrpack")).or_else(||files.iter().find(|f|f["filename"].as_str().unwrap_or("").ends_with(".mrpack"))).ok_or("Нет архива Modrinth .mrpack")?;
        let archive=s.root.join(format!("cache/pack-{}.mrpack",uuid::Uuid::new_v4()));let hash=file["hashes"]["sha512"].as_str().ok_or("Нет SHA512 модпака")?;
        download_progress(&s,file["url"].as_str().ok_or("Нет адреса архива")?,&archive,hash,Some((&app,"Загрузка модпака"))).await?;crate::sharing::import_path(&s,&app,archive).await
    }.await;finish(&app,&result.as_ref().map(|_|()).map_err(Clone::clone));result
}
#[tauri::command]
pub fn instance_files(s:tauri::State<Store>,id:String,kind:String)->Result<Value>{
 s.instance(&id)?;let folder=content_folder(&kind)?;let dir=s.folder(&id)?.join(folder);let mut result=Vec::new();
 if dir.exists(){for e in std::fs::read_dir(dir).map_err(err)?.flatten(){if !e.file_type().map_err(err)?.is_file(){continue;}let filename=e.file_name().to_string_lossy().to_string();let disabled=filename.ends_with(".disabled");let base=filename.strip_suffix(".disabled").unwrap_or(&filename);let project:Option<String>=s.conn()?.query_row("SELECT project_id FROM content WHERE instance_id=?1 AND filename=?2",rusqlite::params![id,base],|r|r.get(0)).ok();result.push(json!({"filename":filename,"enabled":!disabled,"size":e.metadata().map_err(err)?.len(),"projectId":project}));}}
 result.sort_by_key(|v|v["filename"].as_str().unwrap_or("").to_lowercase());Ok(json!(result))
}
fn content_folder(kind:&str)->Result<&str>{match kind{"mod"=>Ok("mods"),"resourcepack"=>Ok("resourcepacks"),"shader"=>Ok("shaderpacks"),_=>Err("Неизвестный тип контента".into())}}
#[tauri::command]
pub fn toggle_content(s:tauri::State<Store>,id:String,kind:String,filename:String,enabled:bool)->Result<()>{let _busy=Busy::acquire(&s)?;s.instance(&id)?;if s.running.lock().map_err(err)?.contains(&id){return Err("Закройте игру перед изменением модов".into());}safe_name(&filename)?;let dir=s.folder(&id)?.join(content_folder(&kind)?);let source=dir.join(&filename);let next=if enabled{filename.strip_suffix(".disabled").unwrap_or(&filename).to_string()}else if filename.ends_with(".disabled"){filename.clone()}else{format!("{filename}.disabled")};if next!=filename{if dir.join(&next).exists(){return Err("Файл с таким именем уже существует".into());}std::fs::rename(source,dir.join(next)).map_err(err)?;}Ok(())}
#[tauri::command]
pub fn remove_content(s:tauri::State<Store>,id:String,kind:String,filename:String)->Result<()>{
    let _busy=Busy::acquire(&s)?;s.instance(&id)?;
    if s.running.lock().map_err(err)?.contains(&id){return Err("Закройте игру перед удалением дополнения".into());}
    safe_name(&filename)?;
    let source=s.folder(&id)?.join(content_folder(&kind)?).join(&filename);
    let backup=s.root.join("backups").join(format!("removed-content-{}",uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&backup).map_err(err)?;
    let saved=backup.join(&filename);
    std::fs::rename(&source,&saved).map_err(err)?;
    if let Err(e)=s.conn().and_then(|db|db.execute("DELETE FROM content WHERE instance_id=?1 AND filename=?2",rusqlite::params![id,filename.strip_suffix(".disabled").unwrap_or(&filename)]).map_err(err)){
        let _=std::fs::rename(&saved,&source);
        return Err(e);
    }
    Ok(())
}
const MAX_UPDATE_SNAPSHOTS: usize = 5;

fn copy_dir_recursive(src: &std::path::Path, dst: &std::path::Path) -> Result<()> {
    if !src.is_dir() { return Ok(()); }
    std::fs::create_dir_all(dst).map_err(err)?;
    for entry in std::fs::read_dir(src).map_err(err)? {
        let entry = entry.map_err(err)?;
        let kind = entry.file_type().map_err(err)?;
        if kind.is_symlink() { continue; }
        let out = dst.join(entry.file_name());
        if kind.is_dir() { copy_dir_recursive(&entry.path(), &out)?; }
        else if kind.is_file() {
            if std::fs::hard_link(entry.path(), &out).is_err() {
                std::fs::copy(entry.path(), &out).map_err(err)?;
            }
        }
    }
    Ok(())
}

fn create_update_snapshot(s: &Store, id: &str) -> Result<String> {
    let folder = s.folder(id)?;
    let snapshots_root = s.root.join("backups/mod-updates").join(id);
    std::fs::create_dir_all(&snapshots_root).map_err(err)?;
    let ts = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs();
    let snap_id = format!("{ts}-{}", &uuid::Uuid::new_v4().to_string()[..8]);
    let snap_dir = snapshots_root.join(&snap_id);
    std::fs::create_dir_all(&snap_dir).map_err(err)?;

    let mods_src = folder.join("mods");
    if mods_src.is_dir() { copy_dir_recursive(&mods_src, &snap_dir.join("mods"))?; }
    let cfg_src = folder.join("config");
    if cfg_src.is_dir() { copy_dir_recursive(&cfg_src, &snap_dir.join("config"))?; }

    let records = {
        let db = s.conn()?;
        let mut q = db.prepare("SELECT project_id,version_id,filename,sha512 FROM content WHERE instance_id=?1").map_err(err)?;
        let rows = q.query_map([id], |r| Ok(json!({
            "projectId": r.get::<_,String>(0)?,
            "versionId": r.get::<_,String>(1)?,
            "filename": r.get::<_,String>(2)?,
            "sha512": r.get::<_,String>(3)?
        }))).map_err(err)?.collect::<std::result::Result<Vec<_>,_>>().map_err(err)?;
        rows
    };
    let mod_count = std::fs::read_dir(&mods_src).map(|r| r.flatten().filter(|e| e.path().is_file()).count()).unwrap_or(0);
    let manifest = json!({
        "id": snap_id,
        "createdAt": ts,
        "modCount": mod_count,
        "contentRecords": records
    });
    std::fs::write(snap_dir.join("manifest.json"), serde_json::to_vec_pretty(&manifest).map_err(err)?).map_err(err)?;

    // Оставляем только последние MAX_UPDATE_SNAPSHOTS снимков.
    let mut dirs: Vec<_> = std::fs::read_dir(&snapshots_root).map_err(err)?.flatten()
        .filter(|e| e.path().is_dir() && e.path().join("manifest.json").is_file())
        .filter_map(|e| {
            let m = e.metadata().ok()?.modified().ok()?;
            Some((m, e.path()))
        }).collect();
    dirs.sort_by_key(|(m, _)| std::cmp::Reverse(*m));
    for (_, old_dir) in dirs.into_iter().skip(MAX_UPDATE_SNAPSHOTS) {
        let _ = std::fs::remove_dir_all(old_dir);
    }
    Ok(snap_id)
}

#[tauri::command]
pub fn list_update_snapshots(s: tauri::State<Store>, id: String) -> Result<Value> {
    s.instance(&id)?;
    let root = s.root.join("backups/mod-updates").join(&id);
    if !root.is_dir() { return Ok(json!([])); }
    let mut list = Vec::new();
    for entry in std::fs::read_dir(&root).map_err(err)?.flatten() {
        let manifest_path = entry.path().join("manifest.json");
        if !manifest_path.is_file() { continue; }
        if let Ok(bytes) = std::fs::read(&manifest_path) {
            if let Ok(val) = serde_json::from_slice::<Value>(&bytes) {
                list.push(json!({
                    "id": val["id"],
                    "createdAt": val["createdAt"],
                    "modCount": val["modCount"]
                }));
            }
        }
    }
    list.sort_by_key(|v| std::cmp::Reverse(v["createdAt"].as_u64().unwrap_or(0)));
    Ok(json!(list))
}

#[tauri::command]
pub fn rollback_update_snapshot(s: tauri::State<Store>, id: String, snapshot_id: Option<String>) -> Result<String> {
    let _busy = Busy::acquire(&s)?;
    s.instance(&id)?;
    if s.running.lock().map_err(err)?.contains(&id) {
        return Err("Закройте Minecraft перед откатом снимка модов".into());
    }
    let snapshots_root = s.root.join("backups/mod-updates").join(&id);
    let snap_dir = if let Some(ref sid) = snapshot_id {
        safe_name(sid)?;
        snapshots_root.join(sid)
    } else {
        let list = list_update_snapshots(s.clone(), id.clone())?;
        let first_id = list.as_array().and_then(|a| a.first()).and_then(|v| v["id"].as_str()).ok_or("Нет сохранённых снимков перед обновлением")?;
        snapshots_root.join(first_id)
    };
    let manifest: Value = serde_json::from_slice(&std::fs::read(snap_dir.join("manifest.json")).map_err(|_| "Снимок не найден".to_string())?).map_err(err)?;
    let folder = s.folder(&id)?;

    let stash = s.root.join("backups").join(format!("pre-rollback-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&stash).map_err(err)?;
    let mods_dir = folder.join("mods");
    let cfg_dir = folder.join("config");
    if mods_dir.exists() { std::fs::rename(&mods_dir, stash.join("mods")).map_err(err)?; }
    if cfg_dir.exists() { std::fs::rename(&cfg_dir, stash.join("config")).map_err(err)?; }

    let restore_res = (|| -> Result<()> {
        if snap_dir.join("mods").is_dir() { copy_dir_recursive(&snap_dir.join("mods"), &mods_dir)?; }
        else { std::fs::create_dir_all(&mods_dir).map_err(err)?; }
        if snap_dir.join("config").is_dir() { copy_dir_recursive(&snap_dir.join("config"), &cfg_dir)?; }
        if let Some(records) = manifest["contentRecords"].as_array() {
            let mut db = s.conn()?;
            let tx = db.transaction().map_err(err)?;
            tx.execute("DELETE FROM content WHERE instance_id=?1", [&id]).map_err(err)?;
            for r in records {
                tx.execute(
                    "INSERT INTO content(instance_id,project_id,version_id,filename,sha512) VALUES(?1,?2,?3,?4,?5)",
                    rusqlite::params![
                        id,
                        r["projectId"].as_str().unwrap_or(""),
                        r["versionId"].as_str().unwrap_or(""),
                        r["filename"].as_str().unwrap_or(""),
                        r["sha512"].as_str().unwrap_or("")
                    ],
                ).map_err(err)?;
            }
            tx.commit().map_err(err)?;
        }
        Ok(())
    })();
    if let Err(e) = restore_res {
        let _ = std::fs::remove_dir_all(&mods_dir);
        let _ = std::fs::remove_dir_all(&cfg_dir);
        if stash.join("mods").exists() { let _ = std::fs::rename(stash.join("mods"), &mods_dir); }
        if stash.join("config").exists() { let _ = std::fs::rename(stash.join("config"), &cfg_dir); }
        return Err(e);
    }
    Ok("Моды и папка config/ восстановлены из снимка".into())
}

#[tauri::command]
pub async fn project_versions(s: tauri::State<'_, Store>, id: String, project: String, kind: String) -> Result<Value> {
    let i = s.instance(&id)?;
    safe_name(&project)?;
    let mut url = reqwest::Url::parse(&format!("https://api.modrinth.com/v2/project/{project}/version")).map_err(err)?;
    url.query_pairs_mut().append_pair("game_versions", &json!([i.version]).to_string()).append_pair("include_changelog", "false");
    if kind == "mod" {
        url.query_pairs_mut().append_pair("loaders", &json!([i.loader]).to_string());
    }
    let list = get_json(&s, url.as_str()).await?;
    let mapped: Vec<Value> = list.as_array().cloned().unwrap_or_default().into_iter().take(30).map(|v| {
        json!({
            "id": v["id"],
            "versionNumber": v["version_number"],
            "name": v["name"],
            "versionType": v["version_type"],
            "datePublished": v["date_published"]
        })
    }).collect();
    Ok(json!(mapped))
}

#[tauri::command]
pub async fn switch_content_version(app: tauri::AppHandle, id: String, project: String, kind: String, version_id: String) -> Result<()> {
    install_content_version(app, id, project, kind, version_id).await
}

#[tauri::command]
pub async fn update_all_content(app:tauri::AppHandle,id:String,kind:String)->Result<Value>{
    let report=check_content_updates(app.clone(),id.clone(),kind.clone()).await?;
    let updates=report["updates"].as_array().cloned().unwrap_or_default();
    if updates.is_empty(){return Ok(json!({"updated":0,"failed":0,"checked":report["checked"],"message":"Обновлять нечего: установлены последние версии"}));}
    let snap_id=create_update_snapshot(&app.state::<Store>(),&id)?;
    let mut updated=0usize;let mut failures=Vec::new();
    for (index,item) in updates.iter().enumerate(){
        let Some(project)=item["projectId"].as_str() else {continue};
        let Some(latest)=item["latestId"].as_str() else {continue};
        progress(&app,&format!("Обновление {}",index+1),index as u64,updates.len() as u64,"running");
        match crate::content::install_content_version(app.clone(),id.clone(),project.to_string(),kind.clone(),latest.to_string()).await{
            Ok(())=>updated+=1,
            Err(error)=>{failures.push(format!("{}: {error}",item["filename"].as_str().unwrap_or(project)));
                // Stop at the first failure so later mods are not changed on top of a broken state.
                break}
        }
    }
    let result=json!({"updated":updated,"failed":failures.len(),"total":updates.len(),"snapshotId":snap_id,"failures":failures,"message":if failures.is_empty(){format!("Обновлено дополнений: {updated}. Снимок до обновления сохранён.")}else{format!("Обновлено: {updated}. Ошибки: {}. Можно откатить обновление.",failures.join("; "))}});
    if failures.is_empty(){finish(&app,&Ok(()));}else{finish(&app,&Err::<(),_>(failures.join("; ")));}
    Ok(result)
}
#[cfg(test)]
mod compatibility_tests {
    use super::*;
    #[test]fn update_requires_newer_release_from_same_project(){let current=json!({"project_id":"project","id":"one","date_published":"2025-01-01T00:00:00Z"});let mut latest=json!({"project_id":"project","id":"two","date_published":"2025-02-01T00:00:00Z","version_type":"release"});assert!(newer_release(&current,&latest,"project"));latest["project_id"]=json!("other");assert!(!newer_release(&current,&latest,"project"));latest["project_id"]=json!("project");latest["version_type"]=json!("beta");assert!(!newer_release(&current,&latest,"project"));latest["version_type"]=json!("release");latest["date_published"]=json!("2024-01-01T00:00:00Z");assert!(!newer_release(&current,&latest,"project"));latest["date_published"]=Value::Null;assert!(!newer_release(&current,&latest,"project"));}
    #[test]fn required_mods_go_to_mods_for_each_supported_content_type(){
        for kind in ["mod","shader","resourcepack"] {assert_eq!(install_directory(kind,true,None).unwrap(),"mods");}
        assert_eq!(install_directory("mod",true,Some("resourcepack")).unwrap(),"resourcepacks");
        assert_eq!(install_directory("shader",false,None).unwrap(),"shaderpacks");
        assert_eq!(install_directory("resourcepack",false,None).unwrap(),"resourcepacks");
    }
    fn instance()->crate::store::Instance {crate::store::Instance{id:"test".into(),name:"Test".into(),version:"1.19.2".into(),loader:"fabric".into(),installed:false,created:String::new(),last_played:None}}
    #[test]fn exact_dependency_rejects_wrong_loader(){
        let version=json!({"project_id":"dependency","game_versions":["1.19.2"],"loaders":["forge"]});
        assert!(validate_modrinth_version(&version,&instance(),"mod",Some("dependency")).unwrap_err().contains("загрузчиком"));
    }
    #[test]fn exact_version_requires_project_game_and_loader(){
        let version=json!({"project_id":"dependency","game_versions":["1.19.2"],"loaders":["fabric","quilt"]});
        assert!(validate_modrinth_version(&version,&instance(),"mod",Some("dependency")).is_ok());
        assert!(validate_modrinth_version(&version,&instance(),"mod",Some("other")).is_err());
        let mut wrong=version.clone();wrong["game_versions"]=json!(["1.20.1"]);
        assert!(validate_modrinth_version(&wrong,&instance(),"mod",None).is_err());
        let mut missing=version;missing.as_object_mut().unwrap().remove("loaders");
        assert!(validate_modrinth_version(&missing,&instance(),"mod",None).is_err());
    }
    #[test]fn resourcepack_does_not_require_mod_loader(){
        assert!(validate_modrinth_version(&json!({"game_versions":["1.19.2"],"loaders":["minecraft"]}),&instance(),"resourcepack",None).is_ok());
    }
}
#[tauri::command]pub async fn decorated_files(s:tauri::State<'_,Store>,id:String,kind:String)->Result<Value>{
 let mut values=instance_files(s.clone(),id,kind)?.as_array().cloned().unwrap_or_default();
 for file in &mut values{if let Some(project)=file["projectId"].as_str().map(str::to_string){if project.starts_with("curseforge:"){continue;}let cached:Option<String>=s.conn()?.query_row("SELECT json FROM project_cache WHERE id=?",[&project],|r|r.get(0)).ok();let metadata=if let Some(text)=cached{serde_json::from_str::<Value>(&text).ok()}else{match get_json(&s,&format!("https://api.modrinth.com/v2/project/{project}")).await{Ok(v)=>{s.conn()?.execute("INSERT OR REPLACE INTO project_cache(id,json) VALUES(?1,?2)",rusqlite::params![project,v.to_string()]).map_err(err)?;Some(v)},Err(_)=>None}};
  if let Some(p)=metadata{file["title"]=p["title"].clone();file["iconUrl"]=p["icon_url"].clone();file["description"]=p["description"].clone();file["slug"]=p["slug"].clone();}
 }}Ok(json!(values))
}

#[tauri::command]
pub async fn verify_content_integrity(app:tauri::AppHandle,id:String)->Result<Value>{
 use sha2::{Digest,Sha512};use std::io::Read;
 let s=app.state::<Store>();
 let _busy=Busy::acquire(&s)?;
 s.instance(&id)?;
 if s.running.lock().map_err(err)?.contains(&id){return Err("Закройте Minecraft перед проверкой модов".into());}
 let records:Vec<(String,String,String,String)>={
  let db=s.conn()?;
  let mut q=db.prepare("SELECT project_id,version_id,filename,sha512 FROM content WHERE instance_id=?1").map_err(err)?;
  let rows=q.query_map([&id],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?))).map_err(err)?.collect::<std::result::Result<Vec<_>,_>>().map_err(err)?;
  rows
 };
 let mut checked=0u32;let mut repaired=Vec::<String>::new();let mut failed=Vec::<String>::new();
 let inst_dir=s.folder(&id)?;
 for (proj,version_id,filename,expected) in records{
  if expected.is_empty()||proj.starts_with("curseforge:"){continue;}
  let mut found=None;
  for sub in ["mods","resourcepacks","shaderpacks"]{
   let d=inst_dir.join(sub);
   let disabled=d.join(format!("{filename}.disabled"));
   let active=d.join(&filename);
   if disabled.is_file(){found=Some(disabled);break;}
   if active.is_file(){found=Some(active);break;}
  }
  let target=found.unwrap_or_else(||inst_dir.join("mods").join(&filename));
  checked+=1;
  let valid=if target.is_file(){
   let mut hasher=Sha512::new();let mut buf=[0u8;65536];
   let ok=(||->std::io::Result<String>{
    let mut f=std::fs::File::open(&target)?;
    loop{let n=f.read(&mut buf)?;if n==0{break;}hasher.update(&buf[..n]);}
    Ok(format!("{:x}",hasher.finalize()))
   })();
   ok.map(|h|h.eq_ignore_ascii_case(&expected)).unwrap_or(false)
  }else{false};
  if !valid{
   match get_json(&s,&format!("https://api.modrinth.com/v2/version/{version_id}")).await{
    Ok(ver)=>{
     let f=ver["files"].as_array().and_then(|arr|arr.iter().find(|x|x["filename"].as_str()==Some(filename.as_str())).or_else(||arr.first()));
     if let Some(file_obj)=f{
      if let (Some(url),Some(hash))=(file_obj["url"].as_str(),file_obj["hashes"]["sha512"].as_str()){
       if safe_name(&filename).is_ok()&&hash.len()==128&&hash.bytes().all(|b|b.is_ascii_hexdigit()){
        let cache=s.root.join("cache/content").join(hash).join(&filename);
        if download(&s,url,&cache,hash).await.is_ok(){
         if let Some(p)=target.parent(){let _=std::fs::create_dir_all(p);}
         let _=std::fs::remove_file(&target);
         if std::fs::hard_link(&cache,&target).is_err(){let _=std::fs::copy(&cache,&target);}
         repaired.push(filename);
         continue;
        }
       }
      }
     }
     failed.push(filename);
    }
    Err(_)=>failed.push(filename),
   }
  }
 }
 Ok(json!({"checked":checked,"repaired":repaired,"failed":failed}))
}

#[tauri::command]
pub async fn fetch_cached_image(s:tauri::State<'_,Store>,url:String)->Result<String>{
 let parsed=reqwest::Url::parse(url.trim()).map_err(|_|"Некорректный URL изображения".to_string())?;
 if parsed.scheme()!="https"||!parsed.username().is_empty()||parsed.password().is_some(){return Err("Разрешены только публичные HTTPS-изображения".into());}
 let host=parsed.host_str().unwrap_or_default().to_ascii_lowercase();
 let allowed=matches!(host.as_str(),"cdn.modrinth.com"|"cdn-raw.modrinth.com"|"media.forgecdn.net"|"edge.forgecdn.net"|"raw.githubusercontent.com"|"i.imgur.com"|"avatars.githubusercontent.com");
 if !allowed{return Err("Хост изображения не поддерживается".into());}

 use sha2::{Digest,Sha256};
 use base64::Engine;
 let key=format!("{:x}",Sha256::digest(url.as_bytes()));
 let dir=s.root.join("cache").join("images");
 let _=std::fs::create_dir_all(&dir);
 for ext in ["webp","png","jpg"]{
  let p=dir.join(format!("{key}.{ext}"));
  if let Ok(bytes)=std::fs::read(&p){
   if !bytes.is_empty(){
    let mime=if ext=="png"{"image/png"}else if ext=="webp"{"image/webp"}else{"image/jpeg"};
    return Ok(format!("data:{mime};base64,{}",base64::engine::general_purpose::STANDARD.encode(bytes)));
   }
  }
 }

 let res=s.client.get(parsed).send().await.map_err(err)?;
 if !res.status().is_success(){return Err(format!("Ошибка загрузки изображения: {}",res.status()));}
 let ct=res.headers().get(reqwest::header::CONTENT_TYPE).and_then(|v|v.to_str().ok()).unwrap_or("").to_ascii_lowercase();
 if let Some(len)=res.content_length(){if len>4*1024*1024{return Err("Изображение больше 4 МБ".into());}}
 let bytes=res.bytes().await.map_err(err)?;
 if bytes.is_empty()||bytes.len()>4*1024*1024{return Err("Некорректный размер изображения".into());}

 let (ext,mime)=if ct.contains("png")||bytes.starts_with(b"\x89PNG"){("png","image/png")}else if ct.contains("webp")||(bytes.len()>12&&&bytes[..4]==b"RIFF"&&&bytes[8..12]==b"WEBP"){("webp","image/webp")}else if ct.contains("jpeg")||ct.contains("jpg")||bytes.starts_with(b"\xff\xd8\xff"){("jpg","image/jpeg")}else{return Err("Файл не является поддерживаемым изображением".into());};
 let _=std::fs::write(dir.join(format!("{key}.{ext}")),&bytes);
 Ok(format!("data:{mime};base64,{}",base64::engine::general_purpose::STANDARD.encode(bytes)))
}
