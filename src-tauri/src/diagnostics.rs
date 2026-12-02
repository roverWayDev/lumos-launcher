use crate::{store::{Store,Result,err},network::*};
use serde_json::{Value,json};
use tauri::Manager;
use sha2::{Digest,Sha512};
use std::collections::HashMap;
fn recommend(total:u64,available:u64,mods:u64,loader:&str)->u64{
 let desired=if mods>180{8192}else if mods>80{6144}else if mods>20{4096}else if loader=="vanilla"{2048}else{3072};
 let budget=(total.saturating_sub(3072)).min(available.saturating_sub(1024)).max(1024);
 (desired.min(budget)/512*512).clamp(1024,12288)
}
fn memory_choice(s: &Store, id: &str, recommended: u64) -> (u64, &'static str) {
 for (key, source) in [(format!("memory:{id}"), "instance"), ("memory".to_owned(), "global")] {
  if let Some(memory) = s.setting(&key).and_then(|value| value.parse::<u64>().ok()).filter(|value| (1024..=32768).contains(value)) {
   return (memory, source);
  }
 }
 (recommended, "automatic")
}
#[tauri::command]
pub fn clear_memory_override(s:tauri::State<Store>,id:Option<String>)->Result<()> {
 let _busy=Busy::acquire(&s)?;clear_memory_override_inner(&s,id)
}
fn clear_memory_override_inner(s:&Store,id:Option<String>)->Result<()> {
 let key=if let Some(id)=id{ s.instance(&id)?;format!("memory:{id}") }else{"memory".to_owned()};
 if let Some(previous)=s.setting(&key){let path=s.root.join("backups").join(format!("memory-setting-{}.json",uuid::Uuid::new_v4()));let bytes=serde_json::to_vec(&json!({"key":key,"value":previous})).map_err(err)?;let mut file=std::fs::File::options().write(true).create_new(true).open(path).map_err(err)?;use std::io::Write;file.write_all(&bytes).map_err(err)?;file.sync_all().map_err(err)?;}
 s.conn()?.execute("DELETE FROM settings WHERE key=?1",[key]).map_err(err)?;Ok(())
}
#[tauri::command]
pub fn adaptive_settings(s:tauri::State<Store>,id:String)->Result<Value>{
 let i=s.instance(&id)?;let mut system=sysinfo::System::new();system.refresh_memory();let total=system.total_memory()/1048576;let available=system.available_memory()/1048576;
 let mods=std::fs::read_dir(s.folder(&id)?.join("mods")).map(|r|r.flatten().filter(|e|e.path().extension().and_then(|x|x.to_str())==Some("jar")).count() as u64).unwrap_or(0);
 let memory=recommend(total,available,mods,&i.loader);let render_distance=if total<6000||available<3000{6}else if mods>100{8}else if total>=16000{12}else{8};
 let (current_memory, memory_source)=memory_choice(&s,&id,memory);
 let current_render=std::fs::read_to_string(s.folder(&id)?.join("options.txt")).unwrap_or_default().lines().find_map(|l|l.strip_prefix("renderDistance:").and_then(|v|v.parse::<u64>().ok())).unwrap_or(12);
 let latest=std::fs::read_to_string(s.folder(&id)?.join("logs/latest.log")).unwrap_or_default();let loopback=latest.contains("Unable to establish loopback connection");
 Ok(json!({"networkIssue":if loopback{Some("В последнем логе: Java не смогла открыть локальное соединение (loopback). Для локального канала Java используется временная папка Lumos. Нажмите «Проверить Java»; увеличение ОЗУ эту ошибку не исправляет.")}else{None},"currentMemoryMb":current_memory,"memorySource":memory_source,"currentRenderDistance":current_render,"preferIpv4":s.setting(&format!("preferIpv4:{id}")).as_deref()==Some("on"),"memoryOverride":s.setting(&format!("memory:{id}")).is_some(),"memoryMb":memory,"totalMb":total,"availableMb":available,"mods":mods,"renderDistance":render_distance,"warning":if total<4096{Some("Меньше 4 ГБ ОЗУ: современные версии и большие модпаки могут не запуститься")}else if available<2048{Some("Сейчас мало свободной памяти. Закройте тяжёлые программы перед игрой")}else{None},"explanation":"Оставляем память Windows и текущим программам. Рекомендация учитывает число активных модов, но не заменяет измерение нагрузки в игре.","fps":"FPS не измерен. Без запуска конкретного мира достоверный прогноз невозможен."}))
}
#[tauri::command]
pub fn apply_adaptive(s:tauri::State<Store>,id:String)->Result<Value>{
 if s.running.lock().map_err(err)?.contains(&id){return Err("Закройте Minecraft перед изменением настроек".into());}
 let recommendation=adaptive_settings(s.clone(),id.clone())?;let memory=recommendation["memoryMb"].as_u64().unwrap_or(2048);
 s.conn()?.execute("INSERT INTO settings(key,value) VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=excluded.value",rusqlite::params![format!("memory:{id}"),memory.to_string()]).map_err(err)?;
 let folder=s.folder(&id)?;let options=folder.join("options.txt");let text=std::fs::read_to_string(&options).unwrap_or_default();
 let backup_copy=if options.exists(){let backup=s.root.join("backups").join(format!("options-{}.txt",uuid::Uuid::new_v4()));std::fs::copy(&options,&backup).map_err(err)?;Some(backup)}else{None};
 let value=recommendation["renderDistance"].as_u64().unwrap_or(8);let mut lines:Vec<String>=text.lines().filter(|l|!l.starts_with("renderDistance:")).map(str::to_string).collect();lines.push(format!("renderDistance:{value}"));
 let temp=folder.join(format!("options.lumos.{}.tmp",uuid::Uuid::new_v4()));std::fs::write(&temp,lines.join("\n")+"\n").map_err(err)?;
 if let Err(error)=std::fs::rename(&temp,&options){let _=std::fs::remove_file(&temp);if let Some(ref b)=backup_copy{let _=std::fs::copy(b,&options);}return Err(err(error));}
 Ok(recommendation)
}
#[tauri::command]
pub async fn audit_instance(app:tauri::AppHandle,id:String)->Result<Value>{
 let s=app.state::<Store>();let _busy=Busy::acquire(&s)?;let result=async{let i=s.instance(&id)?;let folder=s.folder(&id)?;let mut issues=Vec::<Value>::new();let mut checked=0;let mut ids=HashMap::<String,String>::new();
 if !i.installed{issues.push(json!({"level":"error","code":"game","title":"Игровые файлы не установлены","detail":"Установите Minecraft, Java и библиотеки для этой сборки.","fix":"install"}));}
 let records={let db=s.conn()?;let mut q=db.prepare("SELECT project_id,version_id,filename,sha512 FROM content WHERE instance_id=?").map_err(err)?;let r=q.query_map([&id],|r|Ok((r.get::<_,String>(0)?,r.get::<_,String>(1)?,r.get::<_,String>(2)?,r.get::<_,String>(3)?))).map_err(err)?.collect::<std::result::Result<Vec<_>,_>>().map_err(err)?;r};
 let active=std::fs::read_dir(folder.join("mods")).map(|r|r.flatten().map(|e|e.path()).filter(|p|p.extension().and_then(|x|x.to_str())==Some("jar")).collect::<Vec<_>>()).unwrap_or_default();
 let total=(active.len()+records.len()) as u64;let mut done=0u64;progress(&app,"Проверяем сборку",done,total,"running");
 for path in &active{s.check_cancel()?;checked+=1;done+=1;progress(&app,"Проверяем JAR",done-1,total,"running");let name=path.file_name().unwrap_or_default().to_string_lossy().to_string();let file=std::fs::File::open(path).map_err(err)?;let mut archive=match zip::ZipArchive::new(file){Ok(z)=>z,Err(_)=>{issues.push(json!({"level":"error","code":"archive","title":format!("Повреждённый JAR: {name}"),"detail":"Файл не является корректным ZIP/JAR. Замените его из исходного каталога."}));continue;}};
  let mut has_fabric=false;let mut has_forge=false;let mut unsafe_path=false;
  for n in 0..archive.len(){if n%256==0{s.check_cancel()?;}let entry=archive.by_index(n).map_err(err)?;if entry.enclosed_name().is_none(){unsafe_path=true;}let entryname=entry.name();if entryname=="fabric.mod.json"{has_fabric=true;}if ["META-INF/mods.toml","META-INF/neoforge.mods.toml","mcmod.info"].contains(&entryname){has_forge=true;}}
  if unsafe_path{issues.push(json!({"level":"error","code":"path","title":format!("Небезопасные пути в {name}"),"detail":"Архив содержит выход за пределы каталога. Такой файл не следует запускать."}));}
  if has_fabric&&!has_forge&&["forge","neoforge"].contains(&i.loader.as_str()){issues.push(json!({"level":"error","code":"loader","title":format!("Fabric-мод в {}: {name}",i.loader),"detail":"Установите вариант дополнения для загрузчика этой сборки."}));}
  if has_forge&&!has_fabric&&["fabric","quilt"].contains(&i.loader.as_str()){issues.push(json!({"level":"error","code":"loader","title":format!("Forge-мод в {}: {name}",i.loader),"detail":"Установите вариант дополнения для загрузчика этой сборки."}));}
  if let Ok(mut entry)=archive.by_name("fabric.mod.json"){if entry.size()<2*1024*1024{use std::io::Read;let mut text=String::new();if entry.read_to_string(&mut text).is_ok(){if let Ok(meta)=serde_json::from_str::<Value>(&text){if let Some(mod_id)=meta["id"].as_str(){if let Some(previous)=ids.insert(mod_id.into(),name.clone()){issues.push(json!({"level":"error","code":"duplicate","title":format!("Дубликат мода {mod_id}"),"detail":format!("Одновременно включены {previous} и {name}")}));}}}}}};
 }
 if i.loader=="vanilla"&&!active.is_empty(){issues.push(json!({"level":"error","code":"loader","title":"Vanilla не загружает моды из папки mods","detail":"Создайте сборку с совместимым загрузчиком."}));}
 for(project,version,filename,hash)in &records{s.check_cancel()?;done+=1;progress(&app,"Проверяем файлы и зависимости",done-1,total,"running");
  let found=[("mods","mod"),("resourcepacks","resourcepack"),("shaderpacks","shader")].into_iter().map(|(dir,kind)|(folder.join(dir).join(filename),kind)).find(|(p,_)|p.is_file());let disabled=["mods","resourcepacks","shaderpacks"].iter().any(|d|folder.join(d).join(format!("{filename}.disabled")).is_file());if disabled&&found.is_none(){continue;}
  let from_curseforge = project.starts_with("curseforge:");
 if let Some((path,kind))=found{use tokio::io::AsyncReadExt;let mut file=tokio::fs::File::open(path).await.map_err(err)?;let mut digest=Sha512::new();let mut bytes=[0u8;65536];loop{s.check_cancel()?;let n=file.read(&mut bytes).await.map_err(err)?;if n==0{break}digest.update(&bytes[..n]);}if !format!("{:x}",digest.finalize()).eq_ignore_ascii_case(hash){issues.push(json!({"level":"error","code":"checksum","title":format!("Файл изменён: {filename}"),"detail":"SHA-512 отличается от установленной версии. Это может быть ручное изменение или повреждение; причина не определена.","project":project,"kind":(!from_curseforge).then_some(kind)}));}}
  else {
   let kind = if !project.starts_with("curseforge:") && crate::store::safe_name(project).is_ok() {
    get_json(&s, &format!("https://api.modrinth.com/v2/project/{project}")).await.ok()
      .and_then(|value| value["project_type"].as_str().filter(|kind| ["mod","resourcepack","shader"].contains(kind)).map(str::to_owned))
   } else { None };
   issues.push(json!({"level":"error","code":"missing-file","title":format!("Отсутствует {filename}"),"detail":"Файл зарегистрирован в сборке, но не найден.","project":project,"kind":kind}));
   continue;
  }
  if from_curseforge { continue; }
  match get_json(&s,&format!("https://api.modrinth.com/v2/version/{version}")).await{Ok(v)=>{if !v["game_versions"].as_array().map(|vs|vs.iter().any(|v|v==i.version.as_str())).unwrap_or(false){issues.push(json!({"level":"error","code":"game-version","title":format!("Несовместимая версия: {filename}"),"detail":format!("Дополнение не заявляет поддержку Minecraft {}",i.version)}));}if let Some(deps)=v["dependencies"].as_array(){for dep in deps{if dep["dependency_type"]!="required"{continue;}if let Some(project_id)=dep["project_id"].as_str(){let present=records.iter().any(|r|r.0==project_id&&["mods","resourcepacks","shaderpacks"].iter().any(|d|folder.join(d).join(&r.2).is_file()));if !present{issues.push(json!({"level":"error","code":"dependency","title":format!("Не хватает зависимости для {filename}"),"detail":format!("Необходим проект Modrinth {project_id}. Нажмите, чтобы установить совместимую версию с зависимостями."),"fix":"dependency","project":project_id,"kind":"mod"}));}}}}},Err(e)=>issues.push(json!({"level":"unknown","code":"network","title":format!("Не удалось проверить зависимости {filename}"),"detail":e}))}
 }
 s.check_cancel()?;
 for w in collect_mod_conflicts(&folder){
  issues.push(json!({"level":w["severity"],"code":"conflict","title":w["modName"],"detail":w["reason"]}));
 }
 Ok(json!({"issues":issues,"checked":checked,"limitations":"Проверены структура JAR, известные метаданные, дубликаты Fabric ID, SHA-512 и заявленные зависимости Modrinth. Это не антивирус и не гарантия запуска или отсутствия вредоносного кода."}))}.await;
 finish(&app,&result.as_ref().map(|_|()).map_err(Clone::clone));result
}
#[tauri::command]
pub async fn optimize_instance(app:tauri::AppHandle,id:String)->Result<String>{
 let i=app.state::<Store>().instance(&id)?;
 let projects:Vec<&str>=match i.loader.as_str(){"fabric"=>vec!["sodium","lithium","ferrite-core"],"quilt"=>vec!["lithium","ferrite-core"],"neoforge"=>vec!["sodium","ferrite-core"],"forge"=>vec!["ferrite-core"],_=>return Err("Для модов оптимизации нужна сборка Fabric, Forge, NeoForge или Quilt".into())};
 let mut installed=Vec::new();let mut skipped=Vec::new();for project in projects{match crate::content::install_content(app.clone(),id.clone(),project.into(),"mod".into()).await{Ok(())=>installed.push(project),Err(e)=>skipped.push(format!("{project}: {e}"))}}
 if installed.is_empty(){return Err(skipped.join("\n"));}Ok(format!("Установлено: {}. {}",installed.join(", "),if skipped.is_empty(){"Все выбранные дополнения совместимы.".into()}else{format!("Пропущено: {}",skipped.join("; "))}))
}
#[cfg(test)]mod tests{use super::*;#[test]fn memory_budget(){assert_eq!(recommend(4096,1800,200,"fabric"),1024);assert_eq!(recommend(16384,12000,100,"fabric"),6144);assert!(recommend(8192,4000,90,"forge")<=3072);}#[test]fn clear_global_memory_saves_previous_value(){let root=std::env::temp_dir().join(format!("lumos-memory-{}",uuid::Uuid::new_v4()));{let store=Store::new(root.clone()).unwrap();store.conn().unwrap().execute("INSERT INTO settings(key,value) VALUES('memory','4096')",[]).unwrap();clear_memory_override_inner(&store,None).unwrap();assert_eq!(store.setting("memory"),None);let backup=std::fs::read_dir(root.join("backups")).unwrap().next().unwrap().unwrap().path();let data:Value=serde_json::from_slice(&std::fs::read(backup).unwrap()).unwrap();assert_eq!(data["key"],"memory");assert_eq!(data["value"],"4096");}std::fs::remove_dir_all(root).unwrap();}}

#[tauri::command]
pub fn save_runtime(s:tauri::State<Store>,id:String,memory_mb:u64,render_distance:u32,prefer_ipv4:bool)->Result<()> {
 let _busy=Busy::acquire(&s)?;s.instance(&id)?;
 if s.running.lock().map_err(err)?.contains(&id){return Err("Закройте игру этой сборки перед сохранением настроек".into());}
 if !(1024..=32768).contains(&memory_mb)||!(2..=32).contains(&render_distance){return Err("Допустимо: память 1024–32768 МБ; прорисовка 2–32 чанка".into());}
 let folder=s.folder(&id)?;std::fs::create_dir_all(&folder).map_err(err)?;let options=folder.join("options.txt");let text=std::fs::read_to_string(&options).unwrap_or_default();
 let backup_copy=if options.exists(){let b=s.root.join("backups").join(format!("options-{}.txt",uuid::Uuid::new_v4()));std::fs::copy(&options,&b).map_err(err)?;Some(b)}else{None};
 let mut lines:Vec<String>=text.lines().filter(|l|!l.starts_with("renderDistance:")).map(str::to_string).collect();lines.push(format!("renderDistance:{render_distance}"));
 let temp=folder.join(format!("options.lumos.{}.tmp",uuid::Uuid::new_v4()));std::fs::write(&temp,lines.join("\n")+"\n").map_err(err)?;
 if let Err(error)=std::fs::rename(&temp,&options){let _=std::fs::remove_file(&temp);if let Some(ref b)=backup_copy{let _=std::fs::copy(b,&options);}return Err(err(error));}
 let mut db=s.conn()?;let tx=db.transaction().map_err(err)?;
 for (key,value) in [(format!("memory:{id}"),memory_mb.to_string()),(format!("preferIpv4:{id}"),if prefer_ipv4{"on"}else{"off"}.to_string())]{tx.execute("INSERT INTO settings(key,value) VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=excluded.value",rusqlite::params![key,value]).map_err(err)?;}
 if let Err(error)=tx.commit().map_err(err){if let Some(ref b)=backup_copy{let _=std::fs::copy(b,&options);}return Err(error);}
 Ok(())
}

#[tauri::command]
pub fn save_java_profile(s:tauri::State<Store>,id:String,java_path:String,jvm_preset:String,jvm_args:String)->Result<()>{
    s.instance(&id)?;
    if !["default","aikar","zgc","shenandoah"].contains(&jvm_preset.as_str()){
        return Err("Неизвестный пресет JVM-флагов".into());
    }
    if java_path.len()>2048 || jvm_args.len()>2048 || jvm_args.chars().any(|c|c.is_control()){
        return Err("Некорректные параметры профиля Java".into());
    }
    let trimmed_path=java_path.trim();
    if !trimmed_path.is_empty() && !std::path::Path::new(trimmed_path).is_file(){
        return Err(format!("Файл Java не найден: {trimmed_path}"));
    }
    let mut db=s.conn()?;
    let tx=db.transaction().map_err(err)?;
    for (key,value) in [
        (format!("javaPath:{id}"),trimmed_path.to_string()),
        (format!("jvmPreset:{id}"),jvm_preset),
        (format!("jvmArgs:{id}"),jvm_args.trim().to_string()),
    ]{
        if value.is_empty(){
            tx.execute("DELETE FROM settings WHERE key=?1",[key]).map_err(err)?;
        }else{
            tx.execute("INSERT INTO settings(key,value) VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=excluded.value",rusqlite::params![key,value]).map_err(err)?;
        }
    }
    tx.commit().map_err(err)
}

#[derive(Default)]
struct ModMeta {
    id: String,
    name: String,
    filename: String,
    depends: Vec<String>,
    conflicts: Vec<String>,
}

fn parse_toml_value(raw:&str)->String{
    raw.split('#').next().unwrap_or("").trim().trim_matches('"').trim_matches('\'').to_string()
}

fn parse_mods_toml(text:&str,filename:&str)->Vec<ModMeta>{
    let mut mods=Vec::new();
    let mut deps:Vec<(String,bool,bool)>=Vec::new();
    enum Sec{None,Mod,Dep}
    let mut sec=Sec::None;
    let mut cur_id=String::new();
    let mut cur_name=String::new();
    let mut dep_id=String::new();
    let mut dep_req=false;
    let mut dep_inc=false;
    let flush_mod=|id:&mut String,name:&mut String,out:&mut Vec<ModMeta>|{
        if !id.is_empty(){
            out.push(ModMeta{id:id.clone(),name:if name.is_empty(){id.clone()}else{name.clone()},filename:filename.to_string(),..Default::default()});
            id.clear();name.clear();
        }
    };
    let flush_dep=|id:&mut String,req:&mut bool,inc:&mut bool,out:&mut Vec<(String,bool,bool)>|{
        if !id.is_empty(){out.push((id.clone(),*req,*inc));id.clear();*req=false;*inc=false;}
    };
    for line in text.lines(){
        let t=line.trim();
        if t.is_empty()||t.starts_with('#'){continue;}
        if t=="[[mods]]"{
            flush_mod(&mut cur_id,&mut cur_name,&mut mods);
            flush_dep(&mut dep_id,&mut dep_req,&mut dep_inc,&mut deps);
            sec=Sec::Mod;continue;
        }
        if t.starts_with("[[dependencies.")&&t.ends_with("]]"){
            flush_mod(&mut cur_id,&mut cur_name,&mut mods);
            flush_dep(&mut dep_id,&mut dep_req,&mut dep_inc,&mut deps);
            sec=Sec::Dep;continue;
        }
        if t.starts_with('['){
            flush_mod(&mut cur_id,&mut cur_name,&mut mods);
            flush_dep(&mut dep_id,&mut dep_req,&mut dep_inc,&mut deps);
            sec=Sec::None;continue;
        }
        if let Some((k,v))=t.split_once('='){
            let k=k.trim();let val=parse_toml_value(v);
            match sec{
                Sec::Mod=>{
                    if k=="modId"{cur_id=val;}else if k=="displayName"{cur_name=val;}
                }
                Sec::Dep=>{
                    if k=="modId"{dep_id=val;}
                    else if k=="mandatory"&&val=="true"{dep_req=true;}
                    else if k=="type"&&val.eq_ignore_ascii_case("required"){dep_req=true;}
                    else if k=="type"&&val.eq_ignore_ascii_case("incompatible"){dep_inc=true;}
                }
                Sec::None=>{}
            }
        }
    }
    flush_mod(&mut cur_id,&mut cur_name,&mut mods);
    flush_dep(&mut dep_id,&mut dep_req,&mut dep_inc,&mut deps);
    if let Some(first)=mods.first_mut(){
        for (d,req,inc) in deps{
            if inc{first.conflicts.push(d);}
            else if req{first.depends.push(d);}
        }
    }
    mods
}

pub fn collect_mod_conflicts(folder:&std::path::Path)->Vec<Value>{
    let mut parsed:Vec<ModMeta>=Vec::new();
    let Ok(entries)=std::fs::read_dir(folder.join("mods")) else {return Vec::new();};
    for entry in entries.flatten(){
        let path=entry.path();
        if path.extension().and_then(|e|e.to_str())!=Some("jar"){continue;}
        let filename=path.file_name().unwrap_or_default().to_string_lossy().to_string();
        let Ok(file)=std::fs::File::open(&path) else {continue;};
        let Ok(mut zip)=zip::ZipArchive::new(file) else {continue;};
        if let Ok(mut f)=zip.by_name("fabric.mod.json"){
            if f.size()<2*1024*1024{
                use std::io::Read;let mut s=String::new();
                if f.read_to_string(&mut s).is_ok(){
                    if let Ok(v)=serde_json::from_str::<Value>(&s){
                        if let Some(id)=v["id"].as_str(){
                            let name=v["name"].as_str().unwrap_or(id).to_string();
                            let mut depends=Vec::new();
                            if let Some(obj)=v["depends"].as_object(){depends.extend(obj.keys().cloned());}
                            let mut conflicts=Vec::new();
                            for key in ["breaks","conflicts"]{
                                if let Some(obj)=v[key].as_object(){conflicts.extend(obj.keys().cloned());}
                            }
                            parsed.push(ModMeta{id:id.to_string(),name,filename,depends,conflicts});
                            continue;
                        }
                    }
                }
            }
        }
        for toml_path in ["META-INF/neoforge.mods.toml","META-INF/mods.toml"]{
            if let Ok(mut f)=zip.by_name(toml_path){
                if f.size()<2*1024*1024{
                    use std::io::Read;let mut s=String::new();
                    if f.read_to_string(&mut s).is_ok(){
                        parsed.extend(parse_mods_toml(&s,&filename));
                        break;
                    }
                }
            }
        }
    }
    let builtins:std::collections::HashSet<&str>=["minecraft","java","fabricloader","fabric","fabric-api","fabric-api-base","quilt_loader","quilted_fabric_loader","forge","neoforge","mixinextras"].into_iter().collect();
    let present:std::collections::HashMap<String,String>=parsed.iter().map(|m|(m.id.to_lowercase(),m.name.clone())).collect();
    let mut warnings=Vec::new();
    for m in &parsed{
        for dep in &m.depends{
            let dl=dep.to_lowercase();
            if builtins.contains(dl.as_str()) || dl.starts_with("fabric-"){continue;}
            if !present.contains_key(&dl){
                warnings.push(json!({"modName":m.name,"modId":m.id,"filename":m.filename,"severity":"warning","reason":format!("Отсутствует обязательная зависимость «{dep}»")}));
            }
        }
        for conf in &m.conflicts{
            let cl=conf.to_lowercase();
            if cl==m.id.to_lowercase() || builtins.contains(cl.as_str()){continue;}
            if let Some(other_name)=present.get(&cl){
                warnings.push(json!({"modName":m.name,"modId":m.id,"filename":m.filename,"severity":"error","reason":format!("Конфликт с установленным модом «{other_name}» ({conf})")}));
            }
        }
    }
    warnings
}

#[tauri::command]
pub fn mod_conflicts(s:tauri::State<Store>,id:String)->Result<Value>{
    s.instance(&id)?;
    let folder=s.folder(&id)?;
    let warnings=collect_mod_conflicts(&folder);
    Ok(json!({"warnings":warnings}))
}


fn crash_reason(text: &str) -> (&'static str, &'static str) {
    let text = text.to_ascii_lowercase();
    if text.contains("outofmemoryerror: java heap space") || text.contains("gc overhead limit exceeded") {
        ("Закончилась память Java", "Закройте лишние программы и проверьте рекомендуемый объём ОЗУ во вкладке «Запуск и память».")
    } else if text.contains("could not reserve enough space") || text.contains("insufficient memory for the java runtime environment") || text.contains("paging file is too small") {
        ("Java не удалось зарезервировать память", "Возможно, системе не хватает свободной памяти. Закройте тяжёлые программы, проверьте файл подкачки и попробуйте уменьшить выделенную игре память.")
    } else if text.contains("unsupportedclassversionerror") {
        ("Java не поддерживает версию классов", "Уберите пользовательский путь к Java в настройках лаунчера и повторите запуск.")
    } else if text.contains("pixel format not accelerated") || text.contains("glfw error 65542") {
        ("Не удалось запустить графику OpenGL", "Проверьте драйвер видеокарты и убедитесь, что Minecraft использует подходящий графический адаптер.")
    } else if text.contains("mixin apply failed") || text.contains("mixinapplyerror") {
        ("Возможен конфликт модов", "Один из модов не смог применить изменение игры. Проверьте совместимость версий и зависимости; точный мод указан в исходном отчёте не всегда.")
    } else if text.contains("nospaceleftondevice") || text.contains("no space left on device") || text.contains("there is not enough space on the disk") {
        ("Не хватает места на диске", "Освободите место на диске с папкой Lumos и повторите запуск или установку.")
    } else if text.contains("incompatible mod set") || text.contains("modresolutionexception") || text.contains("missing mandatory dependencies") {
        ("Загрузчик сообщил о конфликте модов", "Запустите проверку сборки. В исходном журнале загрузчик обычно указывает несовместимые моды или отсутствующие зависимости.")
    } else {
        ("Причина не определена", "Откройте исходный журнал и последние строки отчёта о сбое.")
    }
}

#[tauri::command]
pub fn crash_doctor(s: tauri::State<Store>, id: String) -> Result<Value> {
    use std::io::{Read, Seek, SeekFrom};
    s.instance(&id)?;
    let folder = s.folder(&id)?;
    let report = std::fs::read_dir(folder.join("crash-reports")).ok().and_then(|entries| entries
        .filter_map(|entry| entry.ok())
        .filter_map(|entry| {
            let metadata = entry.metadata().ok()?;
            let path = entry.path();
            (entry.file_type().ok()?.is_file() && path.extension().is_some_and(|e| e == "txt"))
                .then(|| (metadata.modified().ok(), path))
        }).max_by_key(|(modified, _)| *modified).map(|(_, path)| path));
    let log = folder.join("logs/latest.log");
    let path = match report {
        Some(report) if std::fs::metadata(&report).and_then(|m| m.modified()).ok()
            >= std::fs::metadata(&log).and_then(|m| m.modified()).ok() => report,
        _ => log,
    };
    let mut file = std::fs::File::open(&path).map_err(|_| "У сборки пока нет журнала или отчёта о сбое")?;
    let length = file.metadata().map_err(err)?.len();
    let mut bytes = Vec::new();
    file.seek(SeekFrom::Start(length.saturating_sub(256 * 1024))).map_err(err)?;
    file.take(256 * 1024).read_to_end(&mut bytes).map_err(err)?;
    let text = String::from_utf8_lossy(&bytes);
    let (title, detail) = crash_reason(&text);
    Ok(json!({"title":title,"detail":detail,"source":path.file_name().unwrap_or_default().to_string_lossy()}))
}

#[tauri::command]
pub fn read_game_options(s: tauri::State<Store>, id: String) -> Result<Value> {
    s.instance(&id)?;
    let path = s.folder(&id)?.join("options.txt");
    let text = std::fs::read_to_string(path).unwrap_or_default();
    let mut map = HashMap::<String, String>::new();
    for line in text.lines() {
        if let Some((k, v)) = line.split_once(':') {
            map.insert(k.trim().to_string(), v.trim().to_string());
        }
    }
    let fov = map.get("fov").and_then(|v| v.parse::<f64>().ok()).map(|v| (v * 40.0 + 70.0).round() as i64).unwrap_or(70).clamp(30, 110);
    let max_fps = map.get("maxFps").and_then(|v| v.parse::<i64>().ok()).unwrap_or(120).clamp(10, 260);
    let gui_scale = map.get("guiScale").and_then(|v| v.parse::<i64>().ok()).unwrap_or(0).clamp(0, 4);
    let gamma = map.get("gamma").and_then(|v| v.parse::<f64>().ok()).unwrap_or(0.5).clamp(0.0, 5.0);
    let vsync = map.get("enableVsync").map(|v| v != "false").unwrap_or(true);
    let clouds = map.get("renderClouds").cloned().unwrap_or_else(|| "true".into());
    let particles = map.get("particles").and_then(|v| v.parse::<i64>().ok()).unwrap_or(0).clamp(0, 2);
    Ok(json!({
        "fov": fov,
        "maxFps": max_fps,
        "guiScale": gui_scale,
        "gamma": gamma,
        "enableVsync": vsync,
        "renderClouds": clouds,
        "particles": particles
    }))
}

fn merge_options_txt(existing: &str, updates: &[(&str, String)]) -> String {
    let mut keys: Vec<String> = existing.lines().filter(|l| !l.trim().is_empty()).map(str::to_string).collect();
    for (k, val) in updates {
        let prefix = format!("{k}:");
        keys.retain(|line| !line.starts_with(&prefix));
        keys.push(format!("{prefix}{val}"));
    }
    keys.join("\n") + "\n"
}

#[tauri::command]
pub fn save_game_options(
    s: tauri::State<Store>,
    id: String,
    fov: i64,
    max_fps: i64,
    gui_scale: i64,
    gamma: f64,
    enable_vsync: bool,
    render_clouds: String,
    particles: i64,
) -> Result<()> {
    s.instance(&id)?;
    if s.running.lock().map_err(err)?.contains(&id) {
        return Err("Закройте Minecraft перед изменением options.txt".into());
    }
    let fov_norm = ((fov.clamp(30, 110) as f64) - 70.0) / 40.0;
    let clouds = match render_clouds.as_str() {
        "true" | "fast" | "false" => render_clouds,
        _ => "true".into(),
    };
    let updates = [
        ("fov", format!("{fov_norm:.4}")),
        ("maxFps", max_fps.clamp(10, 260).to_string()),
        ("guiScale", gui_scale.clamp(0, 4).to_string()),
        ("gamma", format!("{:.2}", gamma.clamp(0.0, 5.0))),
        ("enableVsync", enable_vsync.to_string()),
        ("renderClouds", clouds),
        ("particles", particles.clamp(0, 2).to_string()),
    ];
    let folder = s.folder(&id)?;
    std::fs::create_dir_all(&folder).map_err(err)?;
    let options = folder.join("options.txt");
    let existing = std::fs::read_to_string(&options).unwrap_or_default();
    if options.exists() {
        let backup = s.root.join("backups").join(format!("options-{}.txt", uuid::Uuid::new_v4()));
        let _ = std::fs::copy(&options, backup);
    }
    let next = merge_options_txt(&existing, &updates);
    let temp = folder.join(format!("options.lumos.{}.tmp", uuid::Uuid::new_v4()));
    std::fs::write(&temp, next).map_err(err)?;
    std::fs::rename(&temp, &options).map_err(|e| {
        let _ = std::fs::remove_file(&temp);
        err(e)
    })
}

#[derive(Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BisectState {
    pub active: Vec<String>,
    pub sidelined: Vec<String>,
    pub originally_enabled: Vec<String>,
    pub step: u32,
    pub culprit: Option<String>,
}

fn set_mod_enabled(mods_dir: &std::path::Path, jar_name: &str, enabled: bool) -> Result<()> {
    let on = mods_dir.join(jar_name);
    let off = mods_dir.join(format!("{jar_name}.disabled"));
    if enabled {
        if off.is_file() && !on.exists() {
            std::fs::rename(&off, &on).map_err(err)?;
        }
    } else if on.is_file() && !off.exists() {
        std::fs::rename(&on, &off).map_err(err)?;
    }
    Ok(())
}

fn split_bisect_pool(mut pool: Vec<String>) -> (Vec<String>, Vec<String>) {
    pool.sort();
    let mid = pool.len() / 2;
    let keep = pool[..mid].to_vec();
    let disable = pool[mid..].to_vec();
    (keep, disable)
}

#[tauri::command]
pub fn mod_bisect_status(s: tauri::State<'_, Store>, id: String) -> Result<Option<BisectState>> {
    s.instance(&id)?;
    let path = s.folder(&id)?.join("lumos-bisect.json");
    if !path.is_file() {
        return Ok(None);
    }
    let state: BisectState = serde_json::from_slice(&std::fs::read(&path).map_err(err)?).map_err(err)?;
    Ok(Some(state))
}

#[tauri::command]
pub fn mod_bisect_start(s: tauri::State<'_, Store>, id: String) -> Result<BisectState> {
    if s.running.lock().map_err(err)?.contains(&id) {
        return Err("Закройте Minecraft перед началом бисекции модов".into());
    }
    s.instance(&id)?;
    let folder = s.folder(&id)?;
    let mods_dir = folder.join("mods");
    if !mods_dir.is_dir() {
        return Err("В этой сборке нет папки mods".into());
    }
    let mut enabled = Vec::new();
    for entry in std::fs::read_dir(&mods_dir).map_err(err)?.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if name.to_ascii_lowercase().ends_with(".jar") && entry.path().is_file() {
            enabled.push(name);
        }
    }
    if enabled.len() < 2 {
        return Err("Для бисекции нужно хотя бы 2 активных мода".into());
    }
    enabled.sort();
    let (active, sidelined) = split_bisect_pool(enabled.clone());
    for m in &sidelined {
        set_mod_enabled(&mods_dir, m, false)?;
    }
    let state = BisectState {
        active,
        sidelined,
        originally_enabled: enabled,
        step: 1,
        culprit: None,
    };
    std::fs::write(folder.join("lumos-bisect.json"), serde_json::to_vec_pretty(&state).map_err(err)?).map_err(err)?;
    Ok(state)
}

#[tauri::command]
pub fn mod_bisect_step(s: tauri::State<'_, Store>, id: String, crashed: bool) -> Result<BisectState> {
    if s.running.lock().map_err(err)?.contains(&id) {
        return Err("Закройте Minecraft перед следующим шагом бисекции".into());
    }
    s.instance(&id)?;
    let folder = s.folder(&id)?;
    let mods_dir = folder.join("mods");
    let path = folder.join("lumos-bisect.json");
    let mut state: BisectState = serde_json::from_slice(&std::fs::read(&path).map_err(err)?).map_err(err)?;
    let pool = if crashed { state.active.clone() } else { state.sidelined.clone() };
    if pool.len() <= 1 {
        let culprit = pool.into_iter().next();
        for m in &state.originally_enabled {
            let keep_enabled = culprit.as_deref() != Some(m.as_str());
            set_mod_enabled(&mods_dir, m, keep_enabled)?;
        }
        state.active = culprit.iter().cloned().collect();
        state.sidelined.clear();
        state.culprit = culprit;
        std::fs::write(&path, serde_json::to_vec_pretty(&state).map_err(err)?).map_err(err)?;
        return Ok(state);
    }
    let (next_active, next_sidelined) = split_bisect_pool(pool);
    for m in &state.originally_enabled {
        set_mod_enabled(&mods_dir, m, next_active.contains(m))?;
    }
    state.active = next_active;
    state.sidelined = next_sidelined;
    state.step += 1;
    std::fs::write(&path, serde_json::to_vec_pretty(&state).map_err(err)?).map_err(err)?;
    Ok(state)
}

#[tauri::command]
pub fn mod_bisect_reset(s: tauri::State<'_, Store>, id: String, keep_culprit_disabled: bool) -> Result<()> {
    if s.running.lock().map_err(err)?.contains(&id) {
        return Err("Закройте Minecraft перед восстановлением модов".into());
    }
    s.instance(&id)?;
    let folder = s.folder(&id)?;
    let mods_dir = folder.join("mods");
    let path = folder.join("lumos-bisect.json");
    if path.is_file() {
        let state: BisectState = serde_json::from_slice(&std::fs::read(&path).map_err(err)?).map_err(err)?;
        for m in &state.originally_enabled {
            let enable = !(keep_culprit_disabled && state.culprit.as_deref() == Some(m.as_str()));
            set_mod_enabled(&mods_dir, m, enable)?;
        }
        let _ = std::fs::remove_file(&path);
    }
    Ok(())
}

#[tauri::command]
pub fn copy_instance_options(s: tauri::State<Store>, source_id: String, target_id: String) -> Result<Vec<String>> {
    if source_id == target_id {
        return Ok(Vec::new());
    }
    let src_dir = s.folder(&source_id)?;
    let dst_dir = s.folder(&target_id)?;
    std::fs::create_dir_all(&dst_dir).map_err(err)?;
    let candidates = [
        "options.txt",
        "optionsof.txt",
        "config/sodium-options.json",
        "config/iris.properties",
    ];
    let mut copied = Vec::new();
    for rel in candidates {
        let src = src_dir.join(rel);
        if src.is_file() {
            let dst = dst_dir.join(rel);
            if let Some(parent) = dst.parent() {
                std::fs::create_dir_all(parent).map_err(err)?;
            }
            std::fs::copy(&src, &dst).map_err(err)?;
            copied.push(rel.to_string());
        }
    }
    Ok(copied)
}

#[tauri::command]
pub fn collect_feedback_bundle(s: tauri::State<Store>) -> Result<Value> {
    let mut sys = sysinfo::System::new_all();
    sys.refresh_memory();
    let memory_mb = sys.total_memory() / 1024 / 1024;
    let cpu = sys.cpus().first().map(|c| c.brand().to_string()).unwrap_or_else(|| "Unknown".into());
    let cores = sys.cpus().len();
    let os = sysinfo::System::long_os_version().unwrap_or_else(|| std::env::consts::OS.to_string());
    let raw_logs = s
        .logs
        .lock()
        .map_err(err)?
        .iter()
        .rev()
        .take(35)
        .cloned()
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
        .collect::<Vec<_>>()
        .join("\n");
    let redacted_logs = crate::crash::redact_sensitive_log(&raw_logs);
    Ok(json!({
        "version": env!("CARGO_PKG_VERSION"),
        "os": os,
        "cpu": cpu,
        "cores": cores,
        "memoryMb": memory_mb,
        "redactedLogs": redacted_logs,
    }))
}

#[cfg(test)]
#[test]
fn bisect_halving_finds_culprit_deterministically() {
    let mods: Vec<String> = (1..=8).map(|i| format!("mod-{i}.jar")).collect();
    let (a, b) = split_bisect_pool(mods);
    assert_eq!(a.len(), 4);
    assert_eq!(b.len(), 4);
    let (a2, b2) = split_bisect_pool(a);
    assert_eq!(a2.len(), 2);
    assert_eq!(b2.len(), 2);
    let (a3, b3) = split_bisect_pool(b2);
    assert_eq!(a3.len(), 1);
    assert_eq!(b3.len(), 1);
}

#[cfg(test)]
#[test]
fn merges_options_txt_keys_safely() {
    let raw = "lang:en_us\nmaxFps:60\n";
    let merged = merge_options_txt(raw, &[("maxFps", "144".into()), ("enableVsync", "false".into())]);
    assert!(merged.contains("lang:en_us"));
    assert!(merged.contains("maxFps:144"));
    assert!(!merged.contains("maxFps:60"));
    assert!(merged.contains("enableVsync:false"));
}

#[cfg(test)]
#[test]
fn crash_doctor_distinguishes_memory_and_java() {
    assert_eq!(crash_reason("java.lang.OutOfMemoryError: Java heap space").0, "Закончилась память Java");
    assert_eq!(crash_reason("UnsupportedClassVersionError").0, "Java не поддерживает версию классов");
    assert_eq!(crash_reason("Could not reserve enough space for object heap").0, "Java не удалось зарезервировать память");
    assert_eq!(crash_reason("MixinApplyError").0, "Возможен конфликт модов");
    assert_eq!(crash_reason("GLFW error 65542").0, "Не удалось запустить графику OpenGL");
    assert_eq!(crash_reason("No space left on device").0, "Не хватает места на диске");
    assert_eq!(crash_reason("Game closed").0, "Причина не определена");
}
