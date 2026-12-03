use crate::{store::{err,Result,Store},network::*};
use serde_json::{Value,json};
use std::{path::{Path,PathBuf},process::{Command,Stdio},io::{BufRead,BufReader},sync::atomic::{AtomicU64,Ordering}};
use tauri::{Manager,Emitter};
use futures_util::{stream,TryStreamExt};

pub fn allowed(item:&Value)->bool {
    let Some(rules)=item.get("rules").and_then(Value::as_array) else{return true};
    let mut allow=false;
    for rule in rules {
        let os=&rule["os"];
        let matches_os=os.get("name").and_then(Value::as_str).map(|s|s=="windows").unwrap_or(true)
            && os.get("arch").and_then(Value::as_str).map(|s|s=="x86_64"||s=="amd64").unwrap_or(true);
        let features_match=rule.get("features").and_then(Value::as_object).map(|m|m.values().all(|v|v==false)).unwrap_or(true);
        if matches_os&&features_match{allow=rule["action"]=="allow";}
    }allow
}
fn string(v:&Value)->Result<&str>{v.as_str().ok_or("Неполные метаданные Minecraft".into())}
fn maven_path(name:&str)->Result<String>{
    let (coordinate,ext)=name.split_once('@').unwrap_or((name,"jar"));let parts:Vec<_>=coordinate.split(':').collect();
    if parts.len()<3 || parts.iter().any(|x|x.contains(['/', '\\'])||x.is_empty()){return Err("Некорректная Maven-координата".into());}
    let classifier=parts.get(3).map(|c|format!("-{c}")).unwrap_or_default();
    Ok(format!("{}/{}/{}/{}-{}{}.{}",parts[0].replace('.',"/"),parts[1],parts[2],parts[1],parts[2],classifier,ext))
}
#[derive(Clone)]struct File {url:String,path:PathBuf,hash:String,native:bool}
fn libraries(metadata:&Value,root:&Path)->Result<Vec<File>>{
    let mut files=Vec::new();
    for lib in metadata["libraries"].as_array().ok_or("Нет списка библиотек")?{
        if !allowed(lib){continue;}
        if let Some(a)=lib["downloads"].get("artifact"){
            let p=Path::new(string(&a["path"])?);if !crate::store::inside(p){return Err("Небезопасный путь библиотеки".into());}
            files.push(File{url:string(&a["url"])?.into(),path:root.join("libraries").join(p),hash:a["sha1"].as_str().unwrap_or("").into(),native:false});
        }else if lib.get("downloads").is_none(){
            let p=maven_path(string(&lib["name"])?)?;let base=lib["url"].as_str().unwrap_or("https://libraries.minecraft.net/");
            files.push(File{url:format!("{}/{p}",base.trim_end_matches('/')),path:root.join("libraries").join(p),hash:String::new(),native:false});
        }
        if let Some(classifier)=lib["natives"]["windows"].as_str(){let classifier=classifier.replace("${arch}","64");let a=&lib["downloads"]["classifiers"][&classifier];if !a.is_null(){let p=Path::new(string(&a["path"])?);if !crate::store::inside(p){return Err("Небезопасный путь natives".into());}files.push(File{url:string(&a["url"])?.into(),path:root.join("libraries").join(p),hash:a["sha1"].as_str().unwrap_or("").into(),native:true});}}
    }Ok(files)
}
async fn batch(s:&Store,app:&tauri::AppHandle,files:Vec<File>,label:&str,report:Option<&InstallReporter>)->Result<()> {
    let count=files.len() as u64;let done=AtomicU64::new(0);progress(app,label,0,count,"running");
    stream::iter(files.into_iter().map(Ok::<_,String>)).try_for_each_concurrent(12,|f|{let d=&done;async move{download(s,&f.url,&f.path,&f.hash).await?;let n=d.fetch_add(1,Ordering::Relaxed)+1;if n%10==0||n==count{progress(app,label,n,count,"running");if let Some(r)=report{r.bump(n,count);}}Ok(())}}).await
}
// --- Прогресс установки для карточки сборки: событие не чаще ~10 раз в секунду, финальный Done всегда. ---
#[derive(Clone,Copy,serde::Serialize,PartialEq)]
#[serde(rename_all="camelCase")]
enum InstallStage{Client,Libraries,Loader,Verify,Done}
#[derive(Clone,serde::Serialize)]
#[serde(rename_all="camelCase")]
struct InstallProgress{instance_id:String,stage:InstallStage,percent:f32,bytes_done:u64,bytes_total:u64}
struct InstallReporter{app:tauri::AppHandle,id:String,state:std::sync::Mutex<(InstallStage,f32,f32)>,last:std::sync::Mutex<std::time::Instant>}
impl InstallReporter{
    fn new(app:&tauri::AppHandle,id:&str)->Self{
        Self{app:app.clone(),id:id.to_string(),state:std::sync::Mutex::new((InstallStage::Client,0.0,100.0)),last:std::sync::Mutex::new(std::time::Instant::now())}
    }
    fn stage(&self,stage:InstallStage,base:f32,span:f32){if let Ok(mut s)=self.state.lock(){*s=(stage,base,span);}self.emit(stage,base,0,0);}
    fn bump(&self,done:u64,total:u64){
        let (stage,base,span)=match self.state.lock(){Ok(v)=>*v,Err(_)=>return};
        let frac=if total>0{(done.min(total) as f32)/(total as f32)}else{1.0};
        self.emit(stage,base+span*frac,0,total);
    }
    fn emit(&self,stage:InstallStage,percent:f32,bytes_done:u64,bytes_total:u64){
        let mut skip=false;
        if let Ok(mut last)=self.last.lock(){
            let now=std::time::Instant::now();
            if stage!=InstallStage::Done&&now.duration_since(*last)<std::time::Duration::from_millis(100){skip=true;}
            else{*last=now;}
        }
        if skip{return;}
        let _=self.app.emit("instance://install-progress",InstallProgress{instance_id:self.id.clone(),stage,percent:percent.clamp(0.0,100.0),bytes_done,bytes_total});
    }
}
pub fn java_candidates(s:&Store)->Vec<PathBuf>{
    let mut paths=Vec::new();if let Some(p)=s.setting("javaPath"){if !p.is_empty(){paths.push(PathBuf::from(p));}}
    if let Some(home)=std::env::var_os("JAVA_HOME"){paths.push(PathBuf::from(home).join("bin/java.exe"));}
    for base in [PathBuf::from("C:/Program Files/Eclipse Adoptium"),PathBuf::from("C:/Program Files/Java"),PathBuf::from("C:/Program Files/Microsoft"),s.root.join("java")] {
        if let Ok(entries)=std::fs::read_dir(base){for e in entries.flatten(){let path=e.path().join("bin/java.exe");if path.is_file(){paths.push(path);}if let Ok(inner)=std::fs::read_dir(e.path()){for child in inner.flatten(){let p=child.path().join("bin/java.exe");if p.is_file(){paths.push(p);}}}}}
    }
    paths.push(PathBuf::from("java.exe"));paths
}
pub fn java_major(path:&Path)->Option<u64>{
    let out=hidden(Command::new(path).arg("-version")).output().ok()?;let text=String::from_utf8_lossy(&out.stderr);let quoted=text.split('"').nth(1)?;let v=quoted.split('.').next()?.parse::<u64>().ok()?;if v==1{quoted.split('.').nth(1)?.parse().ok()}else{Some(v)}
}
fn hidden(command:&mut Command)->&mut Command{#[cfg(windows)]{use std::os::windows::process::CommandExt;command.creation_flags(0x08000000);}command}
fn extract_java(s:&Store,app:&tauri::AppHandle,archive:&Path,destination:&Path)->Result<()>{
 use std::io::{Read,Write};let mut zip=zip::ZipArchive::new(std::fs::File::open(archive).map_err(err)?).map_err(err)?;if zip.len()>100_000{return Err("В архиве Java слишком много файлов".into())}let count=zip.len();let mut total=0u64;let mut buffer=[0u8;65536];
 for n in 0..count{s.check_cancel()?;progress(app,"Распаковка Java",n as u64,count as u64,"running");let mut item=zip.by_index(n).map_err(err)?;let relative=item.enclosed_name().ok_or("Небезопасный путь в архиве Java")?;if !crate::store::inside(&relative)||item.unix_mode().is_some_and(|m|m&0o170000==0o120000){return Err("Небезопасный файл в архиве Java".into())}total=total.checked_add(item.size()).ok_or("Архив Java слишком большой")?;if total>3*1024*1024*1024{return Err("Архив Java слишком большой".into())}let out=destination.join(relative);if item.is_dir(){std::fs::create_dir_all(out).map_err(err)?}else{if let Some(parent)=out.parent(){std::fs::create_dir_all(parent).map_err(err)?}let mut output=std::fs::File::options().write(true).create_new(true).open(out).map_err(err)?;loop{s.check_cancel()?;let n=item.read(&mut buffer).map_err(err)?;if n==0{break}output.write_all(&buffer[..n]).map_err(err)?;}}}s.check_cancel()
}
#[tauri::command]pub async fn detect_java(app:tauri::AppHandle)->Result<Value>{
    tauri::async_runtime::spawn_blocking(move||{let s=app.state::<Store>();let values:Vec<Value>=java_candidates(&s).iter().filter_map(|p|java_major(p).map(|v|json!({"path":p.to_string_lossy(),"major":v}))).collect();Ok(json!(values))}).await.map_err(err)?
}
async fn ensure_java(s:&Store,app:&tauri::AppHandle,major:u64)->Result<PathBuf>{
    for p in java_candidates(s){if java_major(&p)==Some(major){return Ok(p);}}
    progress(app,&format!("Загрузка Java {major}"),0,1,"running");
    let adoptium=format!("https://api.adoptium.net/v3/assets/latest/{major}/hotspot?architecture=x64&image_type=jre&os=windows");
    let data=get_json(s,&adoptium).await.map_err(|e|format!("Java {major} не установлена, а скачать её сейчас не удалось (нет доступа к сети?). Подключитесь к интернету один раз — Lumos скачает Java, и дальше запуск сборки работает офлайн. Причина: {e}"))?;
    let package=&data[0]["binary"]["package"];let url=string(&package["link"])?;let archive=s.root.join(format!("cache/java-{major}.zip"));
    // Adoptium supplies SHA-256; verify separately before extracting.
    download_progress(s,url,&archive,"",Some((app,&format!("Java {major}")))).await?;
    use sha2::Digest;use tokio::io::AsyncReadExt;let mut file=tokio::fs::File::open(&archive).await.map_err(err)?;let mut digest=sha2::Sha256::new();let mut buffer=[0u8;65536];loop{s.check_cancel()?;let n=file.read(&mut buffer).await.map_err(err)?;if n==0{break}digest.update(&buffer[..n]);}if !format!("{:x}",digest.finalize()).eq_ignore_ascii_case(string(&package["checksum"])?){return Err("Контрольная сумма Java не совпала".into());}
    let staging=s.root.join("cache").join(format!("java-stage-{}",uuid::Uuid::new_v4()));std::fs::create_dir(&staging).map_err(err)?;
    let result=(||->Result<PathBuf>{s.check_cancel()?;extract_java(s,app,&archive,&staging)?;s.check_cancel()?;
      let java=std::fs::read_dir(&staging).map_err(err)?.filter_map(|entry|entry.ok()).map(|entry|entry.path().join("bin/java.exe")).find(|path|path.is_file()&&java_major(path)==Some(major)).ok_or("В архиве не найдена подходящая Java")?;
      let relative=java.strip_prefix(&staging).map_err(err)?.to_path_buf();let target=s.root.join("java").join(format!("{major}-{}",uuid::Uuid::new_v4()));std::fs::create_dir_all(s.root.join("java")).map_err(err)?;std::fs::rename(&staging,&target).map_err(err)?;Ok(target.join(relative))})();
    if result.is_err(){let _=std::fs::remove_dir_all(&staging);}result
}
async fn metadata(s:&Store,id:&str)->Result<Value>{
    let manifest=get_json(s,"https://piston-meta.mojang.com/mc/game/version_manifest_v2.json").await?;
    let release=manifest["versions"].as_array().ok_or("Нет списка версий")?.iter().find(|v|v["id"]==id).ok_or("Версия отсутствует в официальном списке")?;
    let url=string(&release["url"])?;let path=s.root.join(format!("cache/version-{id}.json"));download(s,url,&path,release["sha1"].as_str().unwrap_or("")).await?;
    serde_json::from_slice(&tokio::fs::read(path).await.map_err(err)?).map_err(err)
}
async fn install_inner(s:&Store,app:&tauri::AppHandle,id:&str,report:Option<&InstallReporter>)->Result<()> {
    let instance=s.instance(id)?;let folder=s.folder(id)?;let pinned=s.setting(&format!("loaderVersion:{id}"));
    log(app,&format!("Установка {}: Minecraft {} / {}",instance.name,instance.version,instance.loader));
    if let Some(r)=report{r.stage(InstallStage::Client,2.0,16.0);}
    progress(app,"Получение метаданных Minecraft",0,1,"running");
    let mut meta=metadata(s,&instance.version).await?;
    let major=meta["javaVersion"]["majorVersion"].as_u64().unwrap_or(8);let java=ensure_java(s,app,major).await?;
    let client=&meta["downloads"]["client"];let client_path=s.root.join("cache/versions").join(&instance.version).join("client.jar");
    if let Some(r)=report{r.stage(InstallStage::Client,18.0,17.0);}
    progress(app,"Загрузка клиента Minecraft",0,1,"running");download_progress(s,string(&client["url"])?,&client_path,string(&client["sha1"])?,Some((app,"Minecraft"))).await?;
    if let Some(r)=report{r.bump(1,1);}
    if instance.loader=="forge"||instance.loader=="neoforge"{
        if let Some(r)=report{r.stage(InstallStage::Loader,35.0,10.0);}
        let base=libraries(&meta,&s.root.join("cache"))?;batch(s,app,base,"Базовые библиотеки Minecraft",report).await?;
        meta=crate::loaders::install_forge(s,app,&meta,&instance.version,&instance.loader,&java,&client_path,pinned.as_deref()).await?;
        if let Some(r)=report{r.bump(1,1);}
    }else if instance.loader!="vanilla"{
        if let Some(r)=report{r.stage(InstallStage::Loader,35.0,10.0);}
        let host=if instance.loader=="fabric"{"https://meta.fabricmc.net/v2"}else{"https://meta.quiltmc.org/v3"};
        let loaders=get_json(s,&format!("{host}/versions/loader/{}",instance.version)).await?;
        let entries=loaders.as_array().ok_or("Нет совместимых загрузчиков")?;
        let selected=if let Some(pinned)=pinned.as_deref(){entries.iter().find(|v|v["loader"]["version"]==pinned)}else{entries.iter().find(|v|v["loader"]["stable"]==true).or_else(||entries.first())}.ok_or("Для этой версии нет совместимого загрузчика")?;
        let loader_version=string(&selected["loader"]["version"])?;
        let profile=get_json(s,&format!("{host}/versions/loader/{}/{loader_version}/profile/json",instance.version)).await?;
        meta=crate::loaders::merge_profile(&meta,&profile)?;
        meta["lumosLoaderVersion"]=json!(loader_version);
        if let Some(r)=report{r.bump(1,1);}
    }
    if let Some(r)=report{r.stage(InstallStage::Libraries,45.0,30.0);}
    let files=libraries(&meta,&s.root.join("cache"))?;batch(s,app,files.clone(),"Библиотеки Minecraft",report).await?;
    let natives=folder.join("natives");std::fs::create_dir_all(&natives).map_err(err)?;for f in files.iter().filter(|f|f.native){extract(&f.path,&natives,true)?;}
    if let Some(index)=meta.get("assetIndex"){
        if let Some(r)=report{r.stage(InstallStage::Libraries,75.0,17.0);}
        let index_id=string(&index["id"])?;crate::store::safe_name(index_id)?;
        let path=s.root.join(format!("cache/assets/indexes/{index_id}.json"));download(s,string(&index["url"])?,&path,string(&index["sha1"])?) .await?;
        let assets:Value=serde_json::from_slice(&tokio::fs::read(&path).await.map_err(err)?).map_err(err)?;
        let objects=assets["objects"].as_object().ok_or("Некорректный индекс ресурсов")?;let mut files=Vec::new();
        for asset in objects.values(){let hash=string(&asset["hash"])?;if hash.len()!=40||!hash.chars().all(|c|c.is_ascii_hexdigit()){return Err("Некорректный хеш ресурса".into());}files.push(File{url:format!("https://resources.download.minecraft.net/{}/{hash}",&hash[..2]),path:s.root.join(format!("cache/assets/objects/{}/{hash}",&hash[..2])),hash:hash.into(),native:false});}
        batch(s,app,files,"Ресурсы игры: звуки и текстуры",report).await?;
        if assets["virtual"]==true||assets["map_to_resources"]==true {for (name,a) in objects{let relative=Path::new(name);if !crate::store::inside(relative){return Err("Небезопасный путь ресурса".into());}let hash=string(&a["hash"])?;let source=s.root.join(format!("cache/assets/objects/{}/{hash}",&hash[..2]));let dest=if assets["map_to_resources"]==true{folder.join("resources").join(relative)}else{s.root.join(format!("cache/assets/virtual/{index_id}")).join(relative)};if let Some(p)=dest.parent(){std::fs::create_dir_all(p).map_err(err)?;}std::fs::copy(source,dest).map_err(err)?;}}
    }
    s.check_cancel()?;if let Some(r)=report{r.stage(InstallStage::Verify,92.0,8.0);}let data=serde_json::to_vec_pretty(&meta).map_err(err)?;tokio::fs::write(folder.join("version.json"),data).await.map_err(err)?;
    s.conn()?.execute("UPDATE instances SET installed=1 WHERE id=?",[id]).map_err(err)?;log(app,"Файлы Minecraft установлены и проверены.");
    if let Some(r)=report{r.bump(1,1);}
    Ok(())
}
#[tauri::command]pub async fn install_instance(app:tauri::AppHandle,id:String)->Result<()> {
    let s=app.state::<Store>();let _busy=Busy::acquire(&s)?;
    let reporter=InstallReporter::new(&app,&id);
    let result=install_inner(&s,&app,&id,Some(&reporter)).await;
    match &result{
        Ok(())=>reporter.emit(InstallStage::Done,100.0,0,0),
        Err(message)=>{let _=app.emit("instance://install-error",json!({"instanceId":id,"message":message}));}
    }
    finish(&app,&result);result
}
#[tauri::command]pub fn cancel_install(s:tauri::State<Store>,id:String)->Result<()> {s.instance(&id)?;s.cancel.store(true,Ordering::SeqCst);Ok(())}
fn expand(text:&str,vars:&std::collections::HashMap<&str,String>)->String{let mut t=text.to_string();for(k,v)in vars{t=t.replace(&format!("${{{k}}}"),v);}t}
fn args(value:&Value,vars:&std::collections::HashMap<&str,String>)->Vec<String>{let mut result=Vec::new();if let Some(items)=value.as_array(){for item in items{if let Some(s)=item.as_str(){result.push(expand(s,vars));}else if allowed(item){if let Some(s)=item["value"].as_str(){result.push(expand(s,vars));}else if let Some(values)=item["value"].as_array(){result.extend(values.iter().filter_map(Value::as_str).map(|s|expand(s,vars)));}}}}result}
async fn verify_java_network(s:&Store,java:&Path)->Result<()> {
 let probe=s.root.join("cache/network-probe");std::fs::create_dir_all(&probe).map_err(err)?;
 std::fs::write(probe.join("LoopbackProbe.class"),include_bytes!("../resources/LoopbackProbe.class")).map_err(err)?;
 let temp=s.root.join("java-tmp");std::fs::create_dir_all(&temp).map_err(err)?;
 let mut cmd=tokio::process::Command::new(java);cmd.args([format!("-Djava.io.tmpdir={}",temp.display()),format!("-Djdk.net.unixdomain.tmpdir={}",temp.display()),"-cp".into(),probe.to_string_lossy().to_string(),"LoopbackProbe".into()]).kill_on_drop(true);
 #[cfg(windows)]cmd.creation_flags(0x08000000);
 let out=tokio::time::timeout(std::time::Duration::from_secs(8),cmd.output()).await.map_err(|_|"Java не ответила на проверку локального соединения за 8 секунд")?.map_err(err)?;
 if !out.status.success(){return Err(format!("Java не смогла открыть локальный канал NIO. Игра не запущена: увеличение памяти не исправит сетевую ошибку. {}",String::from_utf8_lossy(&out.stderr).chars().take(600).collect::<String>()));}Ok(())
}
#[tauri::command]pub async fn test_java_network(app:tauri::AppHandle,id:String)->Result<String>{let s=app.state::<Store>();let _busy=Busy::acquire(&s)?;s.instance(&id)?;let folder=s.folder(&id)?;let meta:Value=serde_json::from_slice(&std::fs::read(folder.join("version.json")).map_err(|_|"Сначала установите игровые файлы этой сборки")?).map_err(err)?;let major=meta["javaVersion"]["majorVersion"].as_u64().unwrap_or(8);let java=ensure_java(&s,&app,major).await?;verify_java_network(&s,&java).await?;Ok("Java NIO и локальное соединение работают. Используется временная папка Lumos.".into())}
fn jvm_preset_flags(preset:&str,major:u64)->Vec<String>{
    match preset {
        "aikar" => [
            "-XX:+UseG1GC","-XX:+ParallelRefProcEnabled","-XX:MaxGCPauseMillis=200",
            "-XX:+UnlockExperimentalVMOptions","-XX:+DisableExplicitGC",
            "-XX:G1NewSizePercent=30","-XX:G1MaxNewSizePercent=40","-XX:G1HeapRegionSize=8M",
            "-XX:G1ReservePercent=20","-XX:G1HeapWastePercent=5","-XX:G1MixedGCCountTarget=4",
            "-XX:InitiatingHeapOccupancyPercent=15","-XX:G1MixedGCLiveThresholdPercent=90",
            "-XX:G1RSetUpdatingPauseTimePercent=5","-XX:SurvivorRatio=32",
            "-XX:+PerfDisableSharedMem","-XX:MaxTenuringThreshold=1"
        ].into_iter().map(str::to_string).collect(),
        "zgc" => {
            let mut flags=vec!["-XX:+UseZGC".to_string()];
            if major>=21{flags.push("-XX:+ZGenerational".to_string());}
            flags
        }
        "shenandoah" => vec!["-XX:+UseShenandoahGC".to_string()],
        _ => Vec::new(),
    }
}
#[tauri::command]
pub async fn check_instance_java(app:tauri::AppHandle,id:String)->Result<Value>{
    tauri::async_runtime::spawn_blocking(move||{
        let s=app.state::<Store>();s.instance(&id)?;
        let folder=s.folder(&id)?;
        let required=std::fs::read(folder.join("version.json")).ok()
            .and_then(|b|serde_json::from_slice::<Value>(&b).ok())
            .and_then(|v|v["javaVersion"]["majorVersion"].as_u64())
            .unwrap_or(17);
        let custom=s.setting(&format!("javaPath:{id}")).filter(|v|!v.trim().is_empty())
            .or_else(||s.setting("javaPath").filter(|v|!v.trim().is_empty()));
        if let Some(path_str)=custom{
            let p=PathBuf::from(&path_str);
            if !p.is_file(){
                return Ok(json!({"ok":false,"configuredPath":path_str,"detectedMajor":null,"requiredMajor":required,"warning":format!("Указанный файл Java не найден: {path_str}")}));
            }
            let major=java_major(&p);
            let warning=match major{
                None=>Some("Не удалось определить версию выбранной Java".to_string()),
                Some(m) if m<required=>Some(format!("Выбрана Java {m}, но этой версии Minecraft требуется Java {required} или выше")),
                Some(m) if required<=8&&m>=16=>Some(format!("Старым версиям Minecraft (требуется Java {required}) обычно нужна Java 8, а выбрана Java {m}")),
                _=>None,
            };
            return Ok(json!({"ok":warning.is_none(),"configuredPath":path_str,"detectedMajor":major,"requiredMajor":required,"warning":warning}));
        }
        let auto_match=java_candidates(&s).into_iter().find(|p|java_major(p)==Some(required));
        Ok(json!({"ok":true,"configuredPath":"","detectedMajor":auto_match.as_ref().and_then(|p|java_major(p)),"requiredMajor":required,"warning":Value::Null}))
    }).await.map_err(err)?
}
fn server_join_args(mc_version:&str,raw:&str)->Result<Vec<String>>{
 let clean=raw.trim();
 if clean.is_empty(){return Ok(Vec::new());}
 let (host,port)=crate::servers::parse_host_port(clean).ok_or("Некорректный адрес сервера")?;
 let mut parts=mc_version.split('.').filter_map(|p|p.parse::<u64>().ok());
 let major=parts.next().unwrap_or(1);
 let minor=parts.next().unwrap_or(0);
 if major>=2||(major==1&&minor>=20){
  Ok(vec!["--quickPlayMultiplayer".into(),format!("{host}:{port}")])
 }else{
  Ok(vec!["--server".into(),host,"--port".into(),port.to_string()])
 }
}
fn world_join_args(mc_version:&str,world_name:&str)->Result<Vec<String>>{
 let clean=world_name.trim();
 if clean.is_empty(){return Ok(Vec::new());}
 crate::store::safe_name(clean)?;
 let mut parts=mc_version.split('.').filter_map(|p|p.parse::<u64>().ok());
 let major=parts.next().unwrap_or(1);
 let minor=parts.next().unwrap_or(0);
 if major>=2||(major==1&&minor>=20){
  Ok(vec!["--quickPlaySingleplayer".into(),clean.to_string()])
 }else{
  Err("Быстрый вход сразу в мир поддерживается начиная с Minecraft 1.20".into())
 }
}
#[tauri::command]pub async fn launch_instance(app:tauri::AppHandle,id:String,profile_id:String,server_address:Option<String>,world_name:Option<String>)->Result<()> {
    let s=app.state::<Store>();let _busy=Busy::acquire(&s)?;if s.running.lock().map_err(err)?.contains(&id){return Err("Minecraft этой сборки уже запущен".into());}let instance=s.instance(&id)?;if !instance.installed{return Err("Сначала установите файлы сборки".into());}
    let identity=crate::microsoft_auth::ensure_launch_identity(&s,&profile_id).await?;
    let folder=s.folder(&id)?;let meta:Value=serde_json::from_slice(&std::fs::read(folder.join("version.json")).map_err(err)?).map_err(err)?;
    let major=meta["javaVersion"]["majorVersion"].as_u64().unwrap_or(8);
    let (java,actual_major)=if let Some(custom_java)=s.setting(&format!("javaPath:{id}")).filter(|v|!v.trim().is_empty()){
        let p=PathBuf::from(&custom_java);
        if !p.is_file(){return Err(format!("Выбранный файл Java не найден: {custom_java}"));}
        let m=java_major(&p).unwrap_or(major);
        (p,m)
    }else{
        let p=ensure_java(&s,&app,major).await?;
        (p,major)
    };
    let already_verified=s.verified_java.lock().map(|v|v.contains(&java)).unwrap_or(false);
    if !already_verified{
        verify_java_network(&s,&java).await?;
        if let Ok(mut v)=s.verified_java.lock(){v.insert(java.clone());}
    }
    let libs=libraries(&meta,&s.root.join("cache"))?;let client=s.root.join(format!("cache/versions/{}/client.jar",instance.version));
    let mut cp:Vec<String>=libs.iter().filter(|l|!l.native).map(|l|l.path.to_string_lossy().to_string()).collect();cp.push(client.to_string_lossy().to_string());
    let res_w=s.setting("gameWidth").and_then(|v|v.parse::<u32>().ok()).filter(|v|(320..=7680).contains(v)).unwrap_or(1280).to_string();
    let res_h=s.setting("gameHeight").and_then(|v|v.parse::<u32>().ok()).filter(|v|(240..=4320).contains(v)).unwrap_or(720).to_string();
    let mut vars=std::collections::HashMap::new();
    for(k,v)in [("auth_player_name",identity.nickname.clone()),("version_name",instance.version.clone()),("game_directory",folder.to_string_lossy().into()),("assets_root",s.root.join("cache/assets").to_string_lossy().into()),("assets_index_name",meta["assetIndex"]["id"].as_str().unwrap_or("legacy").into()),("auth_uuid",identity.uuid),("auth_access_token",identity.access_token),("auth_session","0".into()),("user_type",identity.user_type.into()),("version_type","release".into()),("user_properties","{}".into()),("natives_directory",folder.join("natives").to_string_lossy().into()),("launcher_name","Lumos".into()),("launcher_version","0.2.0".into()),("classpath",cp.join(";")),("classpath_separator",";".into()),("library_directory",s.root.join("cache/libraries").to_string_lossy().into()),("resolution_width",res_w),("resolution_height",res_h),("clientid","".into()),("auth_xuid","".into()),("game_assets",s.root.join("cache/assets/virtual/legacy").to_string_lossy().into())]{vars.insert(k,v);}
    let memory=crate::diagnostics::adaptive_settings(s.clone(),id.clone())?["currentMemoryMb"].as_u64().ok_or("Не удалось определить объём памяти для запуска")?;
    // Use an explicit writable path: Windows sandbox TEMP redirection can break AF_UNIX NIO pipes.
    let java_temp=s.root.join("java-tmp");std::fs::create_dir_all(&java_temp).map_err(err)?;
    let mut arguments=vec![format!("-Xmx{memory}M"),"-Xms512M".into(),format!("-Djava.io.tmpdir={}",java_temp.display()),format!("-Djdk.net.unixdomain.tmpdir={}",java_temp.display())];
    if !identity.is_microsoft{
        if let Some(jar_path)=crate::yggdrasil::ensure_authlib_injector(&s).await{
            if let Ok(port)=crate::yggdrasil::ensure_yggdrasil_server(s.root.clone(),identity.nickname.clone()).await{
                arguments.push(format!("-javaagent:{}=http://127.0.0.1:{port}/api/yggdrasil",jar_path.display()));
                arguments.push("-Dauthlibinjector.noShowServerName".into());
            }
        }
    }
    if let Some(preset)=s.setting(&format!("jvmPreset:{id}")){
        arguments.extend(jvm_preset_flags(&preset,actual_major));
    }
    if let Some(extra)=s.setting(&format!("jvmArgs:{id}")){
        for token in extra.split_whitespace(){
            if !token.chars().any(|c|c.is_control()){arguments.push(token.to_string());}
        }
    }
    // Папка скинов и облачный сервис для собственного мода Lumos Skins (безопасно для сборок без мода).
    let skins_dir=s.root.join("skins");let _=std::fs::create_dir_all(&skins_dir);
    arguments.push(format!("-Dlumos.skins.dir={}",skins_dir.display()));
    if let Some(social_url)=s.setting("socialUrl").filter(|v|!v.is_empty()){
        if let Ok(parsed)=reqwest::Url::parse(&social_url){
            if parsed.scheme()=="https"&&parsed.host_str().is_some_and(|h|h.ends_with(".supabase.co")){
                arguments.push(format!("-Dlumos.skins.service={}/functions/v1/lumos-skin",parsed.origin().ascii_serialization()));
            }
        }
    }
    if s.setting(&format!("preferIpv4:{id}")).as_deref()==Some("on"){arguments.push("-Djava.net.preferIPv4Stack=true".into());}let jvm=args(&meta["arguments"]["jvm"],&vars);
    if jvm.is_empty(){arguments.extend([format!("-Djava.library.path={}",folder.join("natives").display()),"-cp".into(),cp.join(";")]);}else{arguments.extend(jvm);}
    arguments.push(string(&meta["mainClass"])?.into());
    if let Some(legacy)=meta["minecraftArguments"].as_str(){arguments.extend(legacy.split_whitespace().map(|a|expand(a,&vars)));}else{arguments.extend(args(&meta["arguments"]["game"],&vars));}
    if let Some(addr)=server_address.as_deref().filter(|s|!s.trim().is_empty()){
        arguments.extend(server_join_args(&instance.version,addr)?);
    }else if let Some(world)=world_name.as_deref().filter(|s|!s.trim().is_empty()){
        arguments.extend(world_join_args(&instance.version,world)?);
    }
    if s.setting("gameFullscreen").as_deref()==Some("on")&&!arguments.iter().any(|a|a=="--fullscreen"){
        arguments.push("--fullscreen".into());
    }
    if arguments.iter().any(|a|a.contains("${")){return Err("Эта версия требует пока неподдерживаемых аргументов запуска".into());}
    let sig=format!("{}:{}",instance.version,instance.loader);
    if let Some(prev)=s.setting(&format!("lastLaunchedSignature:{id}")){
        if prev!=sig{
            let saves=folder.join("saves");
            if let Ok(entries)=std::fs::read_dir(&saves){
                for e in entries.flatten(){
                    if e.file_type().map(|t|t.is_dir()).unwrap_or(false)&&e.path().join("level.dat").is_file(){
                        let w=e.file_name().to_string_lossy().to_string();
                        let _=crate::local_content::backup_world_inner(&s,&app,&id,&w);
                    }
                }
            }
        }
    }
    let _=s.conn().and_then(|db|db.execute("INSERT INTO settings(key,value) VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=excluded.value",rusqlite::params![format!("lastLaunchedSignature:{id}"),sig]).map_err(err));
    crate::skins::sync_local_skins_to_instance(&s,&folder);
    let mut child=hidden(Command::new(java).args(&arguments).current_dir(&folder).stdout(Stdio::piped()).stderr(Stdio::piped())).spawn().map_err(err)?;
    let child_pid = child.id();
    if identity.is_microsoft{
        log(&app,&format!("Запуск {}. PID {}. Лицензионный профиль Microsoft ({}).",instance.name,child_pid,identity.nickname));
    }else{
        log(&app,&format!("Запуск {}. PID {}. Локальный профиль: вход по нику ({}).",instance.name,child_pid,identity.nickname));
    }
    s.conn()?.execute("UPDATE instances SET last_played=CURRENT_TIMESTAMP WHERE id=?",[&id]).map_err(err)?;
    s.running.lock().map_err(err)?.insert(id.clone());
    if let Ok(mut pids)=s.running_pids.lock(){pids.insert(id.clone(), child_pid);}
    let started_at=std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_millis() as u64;
    let _=app.emit("game://started",json!({"instanceId":id,"pid":child_pid,"startedAt":started_at}));
    for pipe in [child.stdout.take().map(|p|Box::new(p) as Box<dyn std::io::Read+Send>),child.stderr.take().map(|p|Box::new(p) as Box<dyn std::io::Read+Send>)].into_iter().flatten(){let app=app.clone();std::thread::spawn(move||{for line in BufReader::new(pipe).lines().map_while(std::result::Result::ok){let _=app.emit("game-log-line",&line);log(&app,&line);}});}
    let handle=app.clone();std::thread::spawn(move||{let status = child.wait();
        {
            let state = handle.state::<Store>();
            if let Ok(mut games)=state.running.lock(){games.remove(&id);}
            if let Ok(mut pids)=state.running_pids.lock(){pids.remove(&id);};
        }
        let ended_at=std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_millis() as u64;
        let seconds=((ended_at.saturating_sub(started_at))/1000) as i64;
        let killed = handle.state::<Store>().user_killed.lock().map(|mut k| k.remove(&id)).unwrap_or(false);
        match status {
            Ok(status) => {
                log(&handle,&format!("Minecraft завершён: {status}"));
                let _=handle.emit("game://stopped",json!({"instanceId":id,"exitCode":status.code(),"startedAt":started_at,"endedAt":ended_at,"seconds":seconds}));
                let _=handle.emit("game-exit",status.code());
                if !killed && !status.success() {
                    let _=handle.emit("game://crashed",json!({"instanceId":id,"exitCode":status.code()}));
                }
                if let Ok(db)=handle.state::<Store>().conn(){
                    let _=db.execute("INSERT INTO play_sessions(instance_id,started_at,ended_at,seconds) VALUES(?1,?2,?3,?4)",rusqlite::params![id,started_at as i64,ended_at as i64,seconds]);
                }
                crate::local_content::backup_worlds_after_game(&handle, &id);
            }
            Err(e) => log(&handle,&e.to_string()),
        }});
    Ok(())
}
#[tauri::command]
pub fn kill_instance(s:tauri::State<Store>,app:tauri::AppHandle,id:String)->Result<()>{
    let pid=s.running_pids.lock().map_err(err)?.get(&id).copied().ok_or("Игра для этой сборки не запущена")?;
    if let Ok(mut killed)=s.user_killed.lock(){killed.insert(id.clone());}
    log(&app,&format!("Принудительная остановка процесса Minecraft (PID {pid})."));
    let out=hidden(Command::new("taskkill").args(["/F","/T","/PID",&pid.to_string()])).output().map_err(err)?;
    if !out.status.success(){
        let msg=String::from_utf8_lossy(&out.stderr).trim().to_string();
        if !msg.is_empty(){return Err(format!("Не удалось завершить процесс: {msg}"));}
    }
    Ok(())
}
#[tauri::command]pub fn system_info()->Value{let mut sys=sysinfo::System::new_all();sys.refresh_memory();json!({"memoryMb":sys.total_memory()/1024/1024,"cpu":sys.cpus().first().map(|c|c.brand()).unwrap_or("Не определён"),"cores":sys.cpus().len(),"os":sysinfo::System::long_os_version()})}
#[tauri::command]pub fn check_instance(s:tauri::State<Store>,id:String)->Result<Value>{
    use sha1::{Digest,Sha1};use std::io::Read;
    fn sha1_matches(path:&Path,expected:&str)->bool{
        if expected.is_empty(){return true;}
        let Ok(mut f)=std::fs::File::open(path) else {return false;};
        let mut h=Sha1::new();let mut buf=[0u8;65536];
        loop{let Ok(n)=f.read(&mut buf) else {return false;};if n==0{break;}h.update(&buf[..n]);}
        format!("{:x}",h.finalize()).eq_ignore_ascii_case(expected)
    }
    let i=s.instance(&id)?;let folder=s.folder(&id)?;let mut issues=Vec::new();
    if !i.installed||!folder.join("version.json").exists(){issues.push("Игровые файлы ещё не установлены".to_string());}
    else{
        let meta:Value=serde_json::from_slice(&std::fs::read(folder.join("version.json")).map_err(err)?).map_err(err)?;
        let client_path=s.root.join("cache/versions").join(&i.version).join("client.jar");
        let client_sha=meta["downloads"]["client"]["sha1"].as_str().unwrap_or("");
        if !client_path.is_file(){issues.push("Отсутствует client.jar выбранной версии Minecraft".to_string());}
        else if !sha1_matches(&client_path,client_sha){issues.push("Контрольная сумма client.jar не совпадает".to_string());}
        for lib in libraries(&meta,&s.root.join("cache"))?{
            if !lib.path.is_file(){issues.push(format!("Отсутствует библиотека: {}",lib.path.file_name().unwrap_or_default().to_string_lossy()));}
            else if !sha1_matches(&lib.path,&lib.hash){issues.push(format!("Повреждена библиотека (SHA-1): {}",lib.path.file_name().unwrap_or_default().to_string_lossy()));}
        }
    }
    Ok(json!({"issues":issues,"scope":"Проверены метаданные, client.jar, библиотеки и их контрольные суммы SHA-1."}))
}
#[cfg(test)]mod tests{use super::*;#[test]fn platform_rules(){assert!(allowed(&json!({})));assert!(!allowed(&json!({"rules":[{"action":"allow","os":{"name":"linux"}}]})));assert!(allowed(&json!({"rules":[{"action":"allow","os":{"name":"windows"}}]})));}#[test]fn maven_coordinates(){assert_eq!(maven_path("net.fabricmc:fabric-loader:0.16.9").unwrap(),"net/fabricmc/fabric-loader/0.16.9/fabric-loader-0.16.9.jar");assert!(maven_path("bad").is_err());}#[test]fn builds_server_join_args_for_modern_and_legacy_mc(){assert_eq!(server_join_args("1.21.4","mc.hypixel.net").unwrap(),vec!["--quickPlayMultiplayer","mc.hypixel.net:25565"]);assert_eq!(server_join_args("1.19.4","play.example.org:25575").unwrap(),vec!["--server","play.example.org","--port","25575"]);}#[test]fn builds_world_join_args_for_modern_mc(){assert_eq!(world_join_args("1.21.4","SurvivalWorld").unwrap(),vec!["--quickPlaySingleplayer","SurvivalWorld"]);assert!(world_join_args("1.19.4","SurvivalWorld").is_err());}}
