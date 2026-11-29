use crate::store::{err,Result,Store};
use serde_json::{Value,json};
use sha1::{Digest,Sha1};
use sha2::Sha512;
use std::{path::Path,sync::atomic::Ordering};
use tauri::{Emitter,Manager};
use tokio::io::{AsyncReadExt, AsyncWriteExt};

pub fn redirects() -> reqwest::redirect::Policy {
    reqwest::redirect::Policy::custom(|attempt| {
        let url = attempt.url();
        let curseforge = url.host_str() == Some("api.curseforge.com");
        let valid = if curseforge {
            url.scheme() == "https" && url.username().is_empty() && url.password().is_none()
                && attempt.previous().iter().all(|u| u.origin() == url.origin())
        } else {
            trusted(url.as_str()).is_ok()
                && attempt.previous().iter().all(|u| u.host_str() != Some("api.curseforge.com"))
        };
        if valid && attempt.previous().len() < 10 {
            attempt.follow()
        } else {
            attempt.error("Недопустимое перенаправление")
        }
    })
}

enum Checksum {
    None,
    Sha1(Sha1),
    Sha512(Sha512),
}

impl Checksum {
    fn new(expected: &str) -> Result<Self> {
        match expected.len() {
            0 => Ok(Self::None),
            40 => Ok(Self::Sha1(Sha1::new())),
            128 => Ok(Self::Sha512(Sha512::new())),
            _ => Err("Неверная длина контрольной суммы".into()),
        }
    }

    fn update(&mut self, bytes: &[u8]) {
        match self {
            Self::None => (),
            Self::Sha1(hash) => hash.update(bytes),
            Self::Sha512(hash) => hash.update(bytes),
        }
    }

    fn matches(self, expected: &str) -> bool {
        match self {
            Self::None => expected.is_empty(),
            Self::Sha1(hash) => format!("{:x}", hash.finalize()).eq_ignore_ascii_case(expected),
            Self::Sha512(hash) => format!("{:x}", hash.finalize()).eq_ignore_ascii_case(expected),
        }
    }
}
#[derive(Clone,serde::Serialize)]
pub struct Progress{pub label:String,pub done:u64,pub total:u64,pub status:String}
pub fn progress(app:&tauri::AppHandle,label:&str,done:u64,total:u64,status:&str){let p=Progress{label:label.into(),done,total,status:status.into()};if let Ok(mut t)=app.state::<Store>().task.lock(){*t=serde_json::to_value(&p).ok();}let _=app.emit("task-progress",p);}
pub fn log(app:&tauri::AppHandle,line:&str){let s=app.state::<Store>();let clean=line.replace('\0',"");if let Ok(mut logs)=s.logs.lock(){logs.push(clean.clone());if logs.len()>2000{logs.remove(0);}}use std::io::Write;if let Ok(mut f)=std::fs::OpenOptions::new().create(true).append(true).open(s.root.join("logs/lumos.log")){let _=writeln!(f,"{clean}");}let _=app.emit("log-line",clean);}
pub struct Busy<'a>(&'a Store);
impl<'a> Busy<'a>{pub fn acquire(s:&'a Store)->Result<Self>{s.busy.compare_exchange(false,true,Ordering::SeqCst,Ordering::SeqCst).map_err(|_|"Уже выполняется другая операция")?;s.cancel.store(false,Ordering::SeqCst);Ok(Self(s))}}
impl Drop for Busy<'_>{fn drop(&mut self){self.0.cancel.store(false,Ordering::SeqCst);self.0.busy.store(false,Ordering::SeqCst);}}
pub fn trusted(url:&str)->Result<()>{let u=reqwest::Url::parse(url).map_err(err)?;if u.scheme()!="https"||!u.username().is_empty()||u.password().is_some(){return Err("Разрешены только HTTPS-адреса".into());}let h=u.host_str().unwrap_or("");if ["piston-meta.mojang.com","piston-data.mojang.com","launchermeta.mojang.com","launcher.mojang.com","libraries.minecraft.net","resources.download.minecraft.net","meta.fabricmc.net","maven.fabricmc.net","meta.quiltmc.org","maven.quiltmc.org","files.minecraftforge.net","maven.minecraftforge.net","maven.neoforged.net","api.modrinth.com","cdn.modrinth.com","edge.forgecdn.net","media.forgecdn.net","mediafilez.forgecdn.net","api.adoptium.net","github.com","api.github.com","objects.githubusercontent.com","release-assets.githubusercontent.com","login.microsoftonline.com","user.auth.xboxlive.com","xsts.auth.xboxlive.com","api.minecraftservices.com"].contains(&h){Ok(())}else{Err(format!("Источник не разрешён: {h}"))}}
pub async fn get_json(s:&Store,url:&str)->Result<Value>{trusted(url)?;s.check_cancel()?;
 if url.starts_with("https://api.modrinth.com/") {
  let ipv4=reqwest::Client::builder().redirect(redirects()).user_agent("LumosLauncher/0.2.0").local_address(std::net::IpAddr::V4(std::net::Ipv4Addr::UNSPECIFIED)).connect_timeout(std::time::Duration::from_secs(5)).timeout(std::time::Duration::from_secs(12)).build().map_err(err)?;
  let standard=async{s.client.get(url).timeout(std::time::Duration::from_secs(12)).send().await.map_err(err)?.error_for_status().map_err(err)?.json::<Value>().await.map_err(err)};
  let fallback=async{tokio::time::sleep(std::time::Duration::from_millis(900)).await;ipv4.get(url).send().await.map_err(err)?.error_for_status().map_err(err)?.json::<Value>().await.map_err(err)};
  tokio::pin!(standard);tokio::pin!(fallback);
  return tokio::select!{value=&mut standard=>match value{Ok(v)=>Ok(v),Err(_)=>fallback.await},value=&mut fallback=>match value{Ok(v)=>Ok(v),Err(_)=>standard.await}}.map_err(|e:String|format!("Modrinth недоступен по обычному и IPv4-подключению. Проверьте сеть, DNS или прокси. Сохранённые результаты доступны из кеша. Подробности: {e}"));
 }
 s.client.get(url).send().await.map_err(err)?.error_for_status().map_err(err)?.json().await.map_err(err)
}

#[cfg(test)]
pub fn hash_ok(bytes: &[u8], hash: &str) -> bool {
    let Ok(mut checksum) = Checksum::new(hash) else { return false };
    checksum.update(bytes);
    checksum.matches(hash)
}
pub async fn download(s:&Store,url:&str,path:&Path,hash:&str)->Result<()>{download_progress(s,url,path,hash,None).await}
pub async fn download_progress(s:&Store,url:&str,path:&Path,hash:&str,report:Option<(&tauri::AppHandle,&str)>)->Result<()>{
 let mut failure=String::new();for attempt in 0..3{s.check_cancel()?;match download_once(s,url,path,hash,report).await{Ok(())=>return Ok(()),Err(e)=>failure=e}if s.check_cancel().is_err(){return s.check_cancel();}if attempt<2{if let Some((app,label))=report{progress(app,&format!("{label} · повторное подключение {} из 2",attempt+1),0,1,"running");}tokio::time::sleep(std::time::Duration::from_millis(600*(attempt+1))).await;}}
 Err(format!("Не удалось скачать файл после трёх попыток: {failure}"))
}
async fn download_once(s:&Store,url:&str,path:&Path,hash:&str,report:Option<(&tauri::AppHandle,&str)>)->Result<()>{
    const LIMIT: u64 = 1024 * 1024 * 1024;
    s.check_cancel()?;
    let mut checksum = Checksum::new(hash)?;
    if path.exists() {
        if url.is_empty() && hash.is_empty() {
            return Ok(());
        }
        if !hash.is_empty() {
            let mut file = tokio::fs::File::open(path).await.map_err(err)?;
            let mut cached_checksum = Checksum::new(hash)?;
            let mut buffer = vec![0; 64 * 1024];
            loop {
                s.check_cancel()?;
                let read = file.read(&mut buffer).await.map_err(err)?;
                if read == 0 { break; }
                cached_checksum.update(&buffer[..read]);
            }
            if cached_checksum.matches(hash) { return Ok(()); }
        }
    }

    trusted(url)?;
    let mut response = s.client.get(url).send().await.map_err(err)?.error_for_status().map_err(err)?;
    let total = response.content_length().unwrap_or(0);
    if total > LIMIT { return Err("Файл превышает 1 ГБ".into()); }
    if let Some(parent) = path.parent() {
        tokio::fs::create_dir_all(parent).await.map_err(err)?;
    }
    let temp = path.with_extension(format!("{}.part", uuid::Uuid::new_v4()));
    let mut file = tokio::fs::File::create_new(&temp).await.map_err(err)?;
    let result = async {
        let mut last = std::time::Instant::now();
        let mut done = 0;
        while let Some(chunk) = response.chunk().await.map_err(err)? {
            s.check_cancel()?;
            done += chunk.len() as u64;
            if done > LIMIT { return Err("Файл превышает 1 ГБ".into()); }
            checksum.update(&chunk);
            file.write_all(&chunk).await.map_err(err)?;
            if last.elapsed().as_millis() > 160 {
                if let Some((app, label)) = report {
                    let size = if total == 0 {
                        format!("{:.1} МБ", done as f64 / 1048576.)
                    } else {
                        format!("{:.1} / {:.1} МБ", done as f64 / 1048576., total as f64 / 1048576.)
                    };
                    progress(app, &format!("{label} · {size}"), done, total.max(done), "running");
                }
                last = std::time::Instant::now();
            }
        }
        if !checksum.matches(hash) {
            return Err(format!("Контрольная сумма не совпала: {}", path.display()));
        }
        file.flush().await.map_err(err)?;
        drop(file);
        s.check_cancel()?;
        tokio::fs::rename(&temp, path).await.map_err(err)
    }.await;
    if result.is_err() {
        let _ = tokio::fs::remove_file(&temp).await;
    }
    result
}
pub fn extract(file:&Path,destination:&Path,natives:bool)->Result<()>{let mut zip=zip::ZipArchive::new(std::fs::File::open(file).map_err(err)?).map_err(err)?;let mut total=0u64;for i in 0..zip.len(){let mut entry=zip.by_index(i).map_err(err)?;total=total.saturating_add(entry.size());if total>3*1024*1024*1024{return Err("Архив слишком большой".into());}let relative=entry.enclosed_name().ok_or("Небезопасный путь в архиве")?;if !crate::store::inside(&relative)||entry.unix_mode().map(|m|m&0o170000==0o120000).unwrap_or(false){return Err("Небезопасный файл в архиве".into());}if natives&&(relative.starts_with("META-INF")||relative.extension().and_then(|s|s.to_str())!=Some("dll")){continue;}let out=destination.join(relative);if entry.is_dir(){std::fs::create_dir_all(out).map_err(err)?;}else{if let Some(p)=out.parent(){std::fs::create_dir_all(p).map_err(err)?;}std::io::copy(&mut entry,&mut std::fs::File::create(out).map_err(err)?).map_err(err)?;}}Ok(())}
#[tauri::command]pub fn cancel_task(s:tauri::State<Store>){s.cancel.store(true,Ordering::Relaxed);}
#[tauri::command]pub fn get_logs(s:tauri::State<Store>)->Result<Vec<String>>{Ok(s.logs.lock().map_err(err)?.clone())}
#[tauri::command]pub fn export_logs(s:tauri::State<Store>)->Result<Option<String>>{let Some(path)=rfd::FileDialog::new().set_file_name("lumos-diagnostics.txt").save_file()else{return Ok(None)};let mut lines=s.logs.lock().map_err(err)?.clone();for line in &mut lines{if ["access_token","refresh_token","Authorization:","Bearer "].iter().any(|k|line.contains(k)){*line="[секрет скрыт]".into();}*line=line.replace(&s.root.to_string_lossy().to_string(),"<LumosData>");}std::fs::write(&path,lines.join("\n")).map_err(err)?;Ok(Some(path.to_string_lossy().into()))}
pub fn finish(app:&tauri::AppHandle,result:&Result<()>){match result{Ok(_)=>progress(app,"Операция завершена",1,1,"complete"),Err(e)=>{log(app,e);progress(app,e,0,1,"error");}}}
fn validate_version_manifest(v:&Value)->Result<()> {
 let versions=v["versions"].as_array().filter(|items|!items.is_empty()).ok_or("Официальный список версий пуст или повреждён")?;
 let latest=v["latest"]["release"].as_str().filter(|id|!id.is_empty()).ok_or("В списке отсутствует последний релиз")?;
 if !versions.iter().any(|item|item["id"].as_str()==Some(latest)&&item["type"]=="release"){return Err("Последний релиз отсутствует в списке версий".into());}
 if !versions.iter().all(|item|item["id"].as_str().is_some_and(|id|!id.is_empty())&&item["type"].as_str().is_some()&&item["url"].as_str().is_some()){return Err("В списке версий отсутствуют обязательные сведения".into());}
 Ok(())
}
#[tauri::command]pub async fn fetch_versions(s:tauri::State<'_,Store>)->Result<Value>{
 let path=s.root.join("cache/manifest.json");
 // Refresh is independent of cancellation of an earlier download or installation.
 let fetched:Result<Value>=async {let url="https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";trusted(url)?;
  let response=s.client.get(url).timeout(std::time::Duration::from_secs(12)).send().await.map_err(err)?.error_for_status().map_err(err)?;
  let v=response.json::<Value>().await.map_err(err)?;validate_version_manifest(&v)?;Ok(v)
 }.await;
 match fetched {
  Ok(v)=>{let temporary=path.with_extension(format!("{}.tmp",uuid::Uuid::new_v4()));if tokio::fs::write(&temporary,v.to_string()).await.is_ok(){
   // Keep the last known-good cache until the replacement has been written completely.
   let backup=path.with_extension(format!("{}.previous",uuid::Uuid::new_v4()));let had_old=path.exists();
   if !had_old||tokio::fs::rename(&path,&backup).await.is_ok(){if tokio::fs::rename(&temporary,&path).await.is_err(){if had_old{let _=tokio::fs::rename(&backup,&path).await;}}else if had_old{let _=tokio::fs::remove_file(&backup).await;}}
   let _=tokio::fs::remove_file(&temporary).await;
  }Ok(json!({"versions":v["versions"],"latest":v["latest"],"cached":false}))},
  Err(e)=>{if let Ok(bytes)=tokio::fs::read(path).await{if let Ok(v)=serde_json::from_slice::<Value>(&bytes){if validate_version_manifest(&v).is_ok(){return Ok(json!({"versions":v["versions"],"latest":v["latest"],"cached":true}));}}}Err(format!("Не удалось получить версии Minecraft. Проверьте интернет и повторите попытку: {e}"))}
 }
}
#[cfg(test)]mod tests{use super::*;#[test]fn validates_hash(){assert!(hash_ok(b"hello","aaf4c61ddcc5e8a2dabede0f3b482cd9aea9434d"));assert!(!hash_ok(b"bad","aaf4c61ddcc5e8a2dabede0f3b482cd9aea9434d"));}#[test]fn rejects_untrusted_urls(){assert!(trusted("https://libraries.minecraft.net/a").is_ok());assert!(trusted("https://evil.com/a").is_err());}}
#[cfg(test)]mod manifest_tests{use super::*;
 #[test]fn requires_complete_manifest_and_known_latest_release(){let v=json!({"latest":{"release":"1.2"},"versions":[{"id":"1.2","type":"release","url":"https://piston-meta.mojang.com/test"}]});assert!(validate_version_manifest(&v).is_ok());let mut invalid=v.clone();invalid["versions"]=json!([]);assert!(validate_version_manifest(&invalid).is_err());invalid=v.clone();invalid["latest"]["release"]=json!("9.9");assert!(validate_version_manifest(&invalid).is_err());invalid=v.clone();invalid["versions"][0]["url"]=Value::Null;assert!(validate_version_manifest(&invalid).is_err());}
}

#[cfg(test)]mod archive_tests{use super::*;
 #[test]fn rejects_traversal_archive(){use std::io::Write;let root=std::env::temp_dir().join(format!("lumos-archive-test-{}",uuid::Uuid::new_v4()));std::fs::create_dir_all(&root).unwrap();let archive=root.join("unsafe.zip");let mut z=zip::ZipWriter::new(std::fs::File::create(&archive).unwrap());z.start_file("../escape.txt",zip::write::SimpleFileOptions::default()).unwrap();z.write_all(b"blocked").unwrap();z.finish().unwrap();assert!(extract(&archive,&root.join("output"),false).is_err());assert!(!root.join("escape.txt").exists());assert!(root.starts_with(std::env::temp_dir()));std::fs::remove_dir_all(root).unwrap();}
}
