use crate::store::{Store,Result,err,safe_name};
use crate::network::*;
use serde_json::{Value,json};
use tauri::Manager;

#[derive(Debug,PartialEq,Eq)]
pub enum Link {
    Modrinth { slug:String },
    CurseForge { slug:String, pack:bool },
    Jar { name:String },
}

// Pure parser so the accepted shapes can be tested without the network or Tauri.
pub fn classify(raw:&str)->Result<(Link,String)> {
    let raw=raw.trim();
    if raw.is_empty(){return Err("Вставьте ссылку на проект".into());}
    let text=if raw.starts_with("https://")||raw.starts_with("http://"){raw.to_string()}else{format!("https://{raw}")};
    let url=reqwest::Url::parse(&text).map_err(|_|"Некорректная ссылка".to_string())?;
    if url.scheme()!="https"{return Err("Нужна HTTPS-ссылка".into());}
    if !url.username().is_empty()||url.password().is_some(){return Err("Ссылка не должна содержать логин или пароль".into());}
    let host=url.host_str().unwrap_or("").to_ascii_lowercase();
    let segments:Vec<&str>=url.path_segments().map(|s|s.filter(|p|!p.is_empty()).collect()).unwrap_or_default();
    let slug_ok=|slug:&str|!slug.is_empty()&&slug.len()<=120&&slug.chars().all(|c|c.is_ascii_alphanumeric()||c=='-'||c=='_');
    match host.as_str(){
        "modrinth.com"|"www.modrinth.com"=>{
            let slug=segments.get(1).copied().filter(|s|slug_ok(s)).ok_or("Ссылка Modrinth должна вести на страницу проекта")?;
            Ok((Link::Modrinth{slug:slug.to_string()},text))
        }
        "curseforge.com"|"www.curseforge.com"=>{
            if segments.first()!=Some(&"minecraft"){return Err("Ссылка CurseForge должна вести на проект Minecraft".into());}
            let slug=segments.get(2).copied().filter(|s|slug_ok(s)).ok_or("Ссылка CurseForge должна вести на страницу проекта")?;
            Ok((Link::CurseForge{slug:slug.to_string(),pack:segments.get(1)==Some(&"modpacks")},text))
        }
        _=>{
            let name=segments.last().copied().unwrap_or("").to_string();
            if !name.to_ascii_lowercase().ends_with(".jar"){return Err("Поддерживаются ссылки Modrinth, CurseForge или прямая ссылка на .jar".into());}
            safe_name(&name)?;trusted(&text)?;
            Ok((Link::Jar{name},text))
        }
    }
}

fn modrinth_kind(project:&Value)->&'static str {
    match project["project_type"].as_str(){Some("modpack")=>"modpack",Some("resourcepack")=>"resourcepack",Some("shader")=>"shader",Some("datapack")=>"datapack",_=>"mod"}
}

async fn curseforge_id(s:&Store,slug:&str)->Result<u32> {
    let key=std::env::var("CURSEFORGE_API_KEY").ok().or_else(||std::fs::read_to_string(s.root.join("curseforge-key.txt")).ok()).ok_or("Подключите API-ключ CurseForge в каталоге")?;
    let value:Value=s.client.get("https://api.curseforge.com/v1/mods/search").header("x-api-key",key.trim())
        .query(&[("gameId","432"),("slug",slug),("pageSize","1")]).timeout(std::time::Duration::from_secs(12)).send().await.map_err(err)?
        .error_for_status().map_err(err)?.json().await.map_err(err)?;
    value["data"].as_array().and_then(|a|a.first()).and_then(|m|m["id"].as_u64()).and_then(|id|u32::try_from(id).ok()).ok_or_else(||format!("Проект CurseForge «{slug}» не найден").into())
}

#[tauri::command]
pub async fn link_preview(s:tauri::State<'_,Store>,url:String)->Result<Value>{
    let (link,_)=classify(&url)?;
    match link{
        Link::Modrinth{slug}=>{
            let project=get_json(&s,&format!("https://api.modrinth.com/v2/project/{slug}")).await?;
            Ok(json!({"source":"modrinth","title":project["title"],"description":project["description"],"icon":project["icon_url"],"type":modrinth_kind(&project),"downloads":project["downloads"],"slug":slug}))
        }
        Link::CurseForge{slug,pack}=>{
            let id=curseforge_id(&s,&slug).await?;
            let key=std::env::var("CURSEFORGE_API_KEY").ok().or_else(||std::fs::read_to_string(s.root.join("curseforge-key.txt")).ok()).ok_or("Подключите API-ключ CurseForge")?;
            let value:Value=s.client.get(format!("https://api.curseforge.com/v1/mods/{id}")).header("x-api-key",key.trim())
                .timeout(std::time::Duration::from_secs(12)).send().await.map_err(err)?.error_for_status().map_err(err)?.json().await.map_err(err)?;
            let data=&value["data"];
            Ok(json!({"source":"curseforge","title":data["name"],"description":data["summary"],"icon":data["logo"]["thumbnailUrl"],"type":if pack{"modpack"}else{"mod"},"downloads":data["downloadCount"],"id":id}))
        }
        Link::Jar{name}=>Ok(json!({"source":"jar","title":name,"description":"Прямая ссылка на JAR. Файл будет проверен как архив мода.","type":"mod","name":name}))
    }
}

#[tauri::command]
pub async fn link_install(app:tauri::AppHandle,id:String,url:String)->Result<Value>{
    let s=app.state::<Store>();
    let (link,_)=classify(&url)?;
    match link{
        Link::Modrinth{slug}=>{
            let project=get_json(&s,&format!("https://api.modrinth.com/v2/project/{slug}")).await?;
            let kind=modrinth_kind(&project);
            let project_id=project["id"].as_str().ok_or("Modrinth не вернул идентификатор проекта")?.to_string();
            let title=project["title"].as_str().unwrap_or("Проект").to_string();
            if kind=="modpack"{
                let instance=crate::content::install_modpack(app.clone(),project_id).await?;
                return Ok(json!({"kind":"modpack","message":format!("Сборка «{title}» импортирована. Установите игровые файлы."),"instance":instance}));
            }
            crate::content::install_content(app.clone(),id,project_id,kind.to_string()).await?;
            Ok(json!({"kind":"content","message":format!("«{title}» установлен в сборку")}))
        }
        Link::CurseForge{slug,pack}=>{
            if pack{return Err("Модпаки CurseForge пока не устанавливаются как сборка. Используйте Modrinth-модпак.".into());}
            let project=curseforge_id(&s,&slug).await?;
            crate::curseforge::curseforge_install(app.clone(),id,project).await?;
            Ok(json!({"kind":"content","message":"Мод CurseForge установлен вместе с обязательными зависимостями"}))
        }
        Link::Jar{name}=>{
            let _busy=Busy::acquire(&s)?;
            let instance=s.instance(&id)?;
            if instance.loader=="vanilla"{return Err("Моды требуют Fabric, Forge, NeoForge или Quilt".into());}
            if s.running.lock().map_err(err)?.contains(&id){return Err("Закройте Minecraft перед установкой модов".into());}
            let folder=s.folder(&id)?.join("mods");
            std::fs::create_dir_all(&folder).map_err(err)?;
            let dest=folder.join(&name);
            if dest.exists(){return Err(format!("Файл {name} уже есть в сборке"));}
            download_progress(&s,&url,&dest,"",Some((&app,"Загрузка JAR"))).await?;
            Ok(json!({"kind":"content","message":format!("{name} добавлен в сборку")}))
        }
    }
}

#[cfg(test)]
mod tests{use super::*;
 #[test]fn parses_modrinth_links(){
  assert_eq!(classify("https://modrinth.com/mod/sodium").unwrap().0,Link::Modrinth{slug:"sodium".into()});
  assert_eq!(classify("modrinth.com/modpack/fabulously-optimized").unwrap().0,Link::Modrinth{slug:"fabulously-optimized".into()});
  assert!(classify("https://modrinth.com/").is_err());
 }
 #[test]fn parses_curseforge_links(){
  assert_eq!(classify("https://www.curseforge.com/minecraft/mc-mods/jei").unwrap().0,Link::CurseForge{slug:"jei".into(),pack:false});
  assert_eq!(classify("https://www.curseforge.com/minecraft/modpacks/all-the-mods-9").unwrap().0,Link::CurseForge{slug:"all-the-mods-9".into(),pack:true});
  assert!(classify("https://www.curseforge.com/wow/addons/x").is_err());
 }
 #[test]fn accepts_only_trusted_jar_hosts(){
  assert_eq!(classify("https://github.com/a/b/releases/download/v1/mod.jar").unwrap().0,Link::Jar{name:"mod.jar".into()});
  assert!(classify("https://evil.example.com/mod.jar").is_err());
  assert!(classify("https://evil.example.com/page").is_err());
 }
 #[test]fn rejects_insecure_and_credentialed_urls(){
  assert!(classify("http://modrinth.com/mod/x").is_err());
  assert!(classify("https://user:pass@modrinth.com/mod/x").is_err());
 }
}
