use crate::{store::{Store,Result,err},network::*};
use serde_json::{Value,json};
use std::path::Path;
pub fn merge_profile(base:&Value,profile:&Value)->Result<Value>{
    let mut merged=base.clone();let mut libs=base["libraries"].as_array().ok_or("В базовой версии нет библиотек")?.clone();
    fn key(lib:&Value)->String{let name=lib["name"].as_str().unwrap_or("");let parts:Vec<_>=name.split(':').collect();format!("{}:{}:{}",parts.first().unwrap_or(&""),parts.get(1).unwrap_or(&""),parts.get(3).unwrap_or(&""))}
    if let Some(extra)=profile["libraries"].as_array(){for lib in extra{let id=key(lib);libs.retain(|old|key(old)!=id);libs.push(lib.clone());}}
    merged["libraries"]=json!(libs);if profile["mainClass"].is_string(){merged["mainClass"]=profile["mainClass"].clone();}
    for kind in ["jvm","game"]{if let Some(extra)=profile["arguments"][kind].as_array(){if merged["arguments"][kind].is_null(){merged["arguments"][kind]=json!([]);}merged["arguments"][kind].as_array_mut().ok_or("Некорректные аргументы загрузчика")?.extend(extra.iter().cloned());}}
    if let Some(arguments)=profile.get("minecraftArguments"){merged["minecraftArguments"]=arguments.clone();}
    if profile["javaVersion"].is_object(){merged["javaVersion"]=profile["javaVersion"].clone();}Ok(merged)
}
pub async fn versions(s:&Store,game:&str,loader:&str)->Result<Vec<String>>{
    crate::store::safe_name(game)?;
    if loader=="vanilla"{return Ok(Vec::new());}
    if loader=="fabric"||loader=="quilt"{let host=if loader=="fabric"{"https://meta.fabricmc.net/v2"}else{"https://meta.quiltmc.org/v3"};if loader=="quilt"{let games=get_json(s,&format!("{host}/versions/game")).await?;if !games.as_array().map(|a|a.iter().any(|v|v["version"]==game)).unwrap_or(false){return Ok(Vec::new());}}let endpoint=if loader=="quilt"{format!("{host}/versions/loader")}else{format!("{host}/versions/loader/{game}")};let response=get_json(s,&endpoint).await?;return Ok(response.as_array().ok_or("Нет версий загрузчика")?.iter().filter_map(|v|v["loader"]["version"].as_str().or_else(||v["version"].as_str()).map(str::to_string)).collect());}
    let(url,prefix)=match loader{
        "forge"=>("https://maven.minecraftforge.net/net/minecraftforge/forge/maven-metadata.xml".to_string(),format!("{game}-")),
        "neoforge"=>{let mc=game.strip_prefix("1.").unwrap_or(game);let pieces:Vec<_>=mc.split('.').collect();let prefix=format!("{}.{}.",pieces.first().unwrap_or(&""),pieces.get(1).unwrap_or(&"0"));("https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml".to_string(),prefix)},
        _=>return Err("Неизвестный загрузчик".into())
    };
    trusted(&url)?;let text=s.client.get(url).send().await.map_err(err)?.error_for_status().map_err(err)?.text().await.map_err(err)?;
    let mut list:Vec<String>=text.split("<version>").skip(1).filter_map(|x|x.split("</version>").next()).filter(|x|x.starts_with(&prefix)).map(str::to_string).collect();
    list.reverse();list.dedup();Ok(list)
}
#[tauri::command]pub async fn loader_versions(s:tauri::State<'_,Store>,version:String,loader:String)->Result<Value>{Ok(json!(versions(&s,&version,&loader).await?))}
pub async fn install_forge(s:&Store,app:&tauri::AppHandle,meta:&Value,game:&str,loader:&str,java:&Path,client:&Path,pinned:Option<&str>)->Result<Value>{
    progress(app,&format!("Получение версий {loader}"),0,1,"running");
    let list=versions(s,game,loader).await?;
    let version=if let Some(pinned)=pinned{list.iter().find(|v|v.as_str()==pinned)}else{list.iter().find(|v|!v.contains("beta")).or_else(||list.first())}.ok_or("Для выбранной версии Minecraft нет совместимого загрузчика")?;
    crate::store::safe_name(version)?;
    let base=if loader=="forge"{format!("https://maven.minecraftforge.net/net/minecraftforge/forge/{version}/forge-{version}-installer.jar")}else{format!("https://maven.neoforged.net/releases/net/neoforged/neoforge/{version}/neoforge-{version}-installer.jar")};
    let archive=s.root.join(format!("cache/{loader}-{version}-installer.jar"));
    let checksum_url=format!("{base}.sha1");trusted(&checksum_url)?;let checksum=s.client.get(checksum_url).send().await.map_err(err)?.error_for_status().map_err(err)?.text().await.map_err(err)?;let checksum=checksum.split_whitespace().next().ok_or("Нет контрольной суммы установщика")?;
    download_progress(s,&base,&archive,checksum,Some((app,"Загрузка официального установщика"))).await?;
    let cache=s.root.join("cache");let vanilla=cache.join("versions").join(game);std::fs::create_dir_all(&vanilla).map_err(err)?;
    std::fs::write(vanilla.join(format!("{game}.json")),serde_json::to_vec(meta).map_err(err)?).map_err(err)?;std::fs::copy(client,vanilla.join(format!("{game}.jar"))).map_err(err)?;
    let launcher=cache.join("launcher_profiles.json");if !launcher.exists(){std::fs::write(launcher,b"{\"profiles\":{}}").map_err(err)?;}
    progress(app,&format!("Установка {loader}: обработка игровых файлов"),0,1,"running");
    let mut command=tokio::process::Command::new(java);command.arg("-jar").arg(&archive).arg("--installClient").arg(&cache).current_dir(&cache);
    #[cfg(windows)] command.creation_flags(0x08000000);
    command.kill_on_drop(true);let mut child=command.stdout(std::process::Stdio::piped()).stderr(std::process::Stdio::piped()).spawn().map_err(err)?;
    use tokio::io::{AsyncBufReadExt,BufReader};
    for pipe in [child.stdout.take().map(|s|Box::new(s) as Box<dyn tokio::io::AsyncRead+Unpin+Send>),child.stderr.take().map(|s|Box::new(s) as Box<dyn tokio::io::AsyncRead+Unpin+Send>)].into_iter().flatten(){let a=app.clone();tauri::async_runtime::spawn(async move{let mut lines=BufReader::new(pipe).lines();while let Ok(Some(l))=lines.next_line().await{log(&a,&l);}});}
    let start=std::time::Instant::now();loop{if s.check_cancel().is_err(){let _=child.kill().await;return Err("Установка загрузчика отменена".into());}if start.elapsed().as_secs()>900{let _=child.kill().await;return Err("Установщик не завершился за 15 минут. Подробности в журнале.".into());}if let Some(status)=child.try_wait().map_err(err)?{if !status.success(){return Err(format!("Официальный установщик {loader} завершился с ошибкой {status}. Откройте журнал."));}break;}tokio::time::sleep(std::time::Duration::from_millis(300)).await;}
    let mut profiles=Vec::new();for item in std::fs::read_dir(cache.join("versions")).map_err(err)?.flatten(){let dir=item.path();if !dir.is_dir(){continue;}let name=item.file_name().to_string_lossy().to_string();if !name.to_lowercase().contains(loader){continue;}let p=dir.join(format!("{name}.json"));if let Ok(data)=std::fs::read(p){if let Ok(v)=serde_json::from_slice::<Value>(&data){if v["inheritsFrom"]==game||v["id"].as_str().map(|x|x.contains(game)).unwrap_or(false){profiles.push(v);}}}}
    let version_fragment=version.strip_prefix(&format!("{game}-")).unwrap_or(version);
    let profile=profiles.into_iter().find(|p|p["id"].as_str().map(|id|id.contains(version_fragment)).unwrap_or(false)).ok_or("Установщик не создал профиль выбранной версии загрузчика")?;
    let mut merged=merge_profile(meta,&profile)?;
    merged["lumosLoaderVersion"]=json!(version);log(app,&format!("Установлен {loader} {version}"));Ok(merged)
}
#[cfg(test)]mod tests{use super::*;#[test]fn replaces_inherited_library(){let base=json!({"libraries":[{"name":"org.ow2.asm:asm:9.1"},{"name":"other:lib:1"}],"arguments":{"game":["--username","${auth_player_name}"]}});let extra=json!({"libraries":[{"name":"org.ow2.asm:asm:9.7"}],"mainClass":"example.Main"});let merged=merge_profile(&base,&extra).unwrap();assert_eq!(merged["libraries"].as_array().unwrap().len(),2);assert_eq!(merged["mainClass"],"example.Main");assert!(merged["libraries"].as_array().unwrap().iter().any(|l|l["name"]=="org.ow2.asm:asm:9.7"));}}
