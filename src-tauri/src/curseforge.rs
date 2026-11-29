use crate::network::{download_progress, finish, progress, Busy};
use sha2::{Digest, Sha512};
use std::{collections::HashSet, io::Read, path::{Path, PathBuf}};
use tauri::Manager;
use crate::store::{Store,Result,err};
use serde_json::{Value,json};
#[tauri::command]pub fn curseforge_status(s:tauri::State<'_,Store>)->bool{s.root.join("curseforge-key.txt").exists()||std::env::var("CURSEFORGE_API_KEY").is_ok()}
#[tauri::command]pub async fn curseforge_connect(s:tauri::State<'_,Store>,key:String)->Result<()>{if key.len()<10||key.len()>512{return Err("Проверьте API-ключ CurseForge".into())}s.client.get("https://api.curseforge.com/v1/mods/search").header("x-api-key",&key).query(&[("gameId","432"),("pageSize","1")]).timeout(std::time::Duration::from_secs(12)).send().await.map_err(err)?.error_for_status().map_err(|_|"CurseForge отклонил ключ".to_string())?;std::fs::write(s.root.join("curseforge-key.txt"),key.trim()).map_err(err)}
#[tauri::command]pub async fn curseforge_search(s:tauri::State<'_,Store>,query:String,offset:u32)->Result<Value>{if query.len()>200{return Err("Слишком длинный запрос".into())}let key=std::env::var("CURSEFORGE_API_KEY").ok().or_else(||std::fs::read_to_string(s.root.join("curseforge-key.txt")).ok()).ok_or("Подключите API-ключ CurseForge")?;let value:Value=s.client.get("https://api.curseforge.com/v1/mods/search").header("x-api-key",key.trim()).query(&[("gameId","432".to_string()),("classId","6".to_string()),("pageSize","20".to_string()),("index",offset.min(10000).to_string()),("searchFilter",query),("sortField","2".to_string()),("sortOrder","desc".to_string())]).timeout(std::time::Duration::from_secs(12)).send().await.map_err(err)?.error_for_status().map_err(err)?.json().await.map_err(err)?;Ok(json!({"data":value["data"],"pagination":value["pagination"]}))}

fn sha512(path: &Path) -> Result<String> {
    let mut file = std::fs::File::open(path).map_err(err)?;
    let mut digest = Sha512::new();
    let mut buffer = [0; 65536];
    loop {
        let length = file.read(&mut buffer).map_err(err)?;
        if length == 0 { break; }
        digest.update(&buffer[..length]);
    }
    Ok(format!("{:x}", digest.finalize()))
}

#[tauri::command]
pub async fn curseforge_install(app: tauri::AppHandle, id: String, project: u32) -> Result<()> {
    let s = app.state::<Store>();
    let _busy = Busy::acquire(&s)?;
    if s.running.lock().map_err(err)?.contains(&id) {
        return Err("Закройте Minecraft перед установкой модов".into());
    }
    let instance = s.instance(&id)?;
    let loader = match instance.loader.as_str() {
        "forge" => "1", "fabric" => "4", "quilt" => "5", "neoforge" => "6",
        _ => return Err("Выберите сборку с загрузчиком модов".into()),
    };
    let key = std::env::var("CURSEFORGE_API_KEY").ok()
        .or_else(|| std::fs::read_to_string(s.root.join("curseforge-key.txt")).ok())
        .ok_or("Подключите API-ключ CurseForge")?;
    progress(&app, "Подбор файлов CurseForge", 0, 0, "running");
    let result = async {
        let mut queue = vec![project];
        let mut visited = HashSet::new();
        let mut conflicts = HashSet::new();
        let mut plan = Vec::new();
        while let Some(mod_id) = queue.pop() {
            s.check_cancel()?;
            if !visited.insert(mod_id) { continue; }
            if visited.len() > 100 { return Err("Слишком много зависимостей CurseForge".into()); }
            let response: Value = s.client.get(format!("https://api.curseforge.com/v1/mods/{mod_id}/files"))
                .header("x-api-key", key.trim())
                .query(&[("gameVersion", instance.version.as_str()), ("modLoaderType", loader), ("pageSize", "50")])
                .timeout(std::time::Duration::from_secs(12))
                .send().await.map_err(err)?.error_for_status().map_err(err)?.json().await.map_err(err)?;
            let files = response["data"].as_array().ok_or("CurseForge вернул некорректный список файлов")?;
            let file = files.iter().filter(|f| f["isAvailable"] == true && f["isServerPack"] != true)
                .min_by_key(|f| f["releaseType"].as_u64().unwrap_or(4))
                .ok_or_else(|| format!("Для проекта CurseForge {mod_id} нет совместимого файла"))?;
            let file_id = file["id"].as_u64().ok_or("Нет ID файла CurseForge")?;
            let name = crate::store::safe_name(file["fileName"].as_str().ok_or("Нет имени файла CurseForge")?)?;
            if !name.to_ascii_lowercase().ends_with(".jar") { return Err("Файл CurseForge должен быть JAR".into()); }
            let hash = file["hashes"].as_array().and_then(|hashes| hashes.iter().find(|h| h["algo"] == 1))
                .and_then(|h| h["value"].as_str()).filter(|h| h.len() == 40 && h.bytes().all(|b| b.is_ascii_hexdigit()))
                .ok_or("CurseForge не предоставил SHA-1 файла")?;
            let url = file["downloadUrl"].as_str().filter(|u| !u.is_empty())
                .ok_or("Автор не разрешил прямую загрузку файла через CurseForge API")?;
            if let Some(deps) = file["dependencies"].as_array() {
                for dep in deps {
                    let Some(id) = dep["modId"].as_u64().and_then(|id| u32::try_from(id).ok()) else { continue };
                    match dep["relationType"].as_u64() {
                        Some(3) => queue.push(id),
                        Some(5) => { conflicts.insert(id); },
                        _ => (),
                    }
                }
            }
            plan.push((mod_id, file_id, name.to_owned(), hash.to_owned(), url.to_owned()));
        }
        let installed = {
            let db = s.conn()?;
            let mut query = db.prepare("SELECT project_id,filename FROM content WHERE instance_id=?1").map_err(err)?;
            let records = query.query_map([&id], |row| Ok((row.get::<_, String>(0)?,row.get::<_, String>(1)?))).map_err(err)?;
            records.collect::<std::result::Result<std::collections::HashMap<_, _>, _>>().map_err(err)?
        };
        let mods = s.folder(&id)?.join("mods");
        if conflicts.into_iter().any(|conflict| visited.contains(&conflict) || installed.get(&format!("curseforge:{conflict}")).is_some_and(|name| mods.join(name).is_file())) {
            return Err("В плане установки найден конфликт CurseForge".into());
        }
        let mut staged = Vec::new();
        for (index, (mod_id, file_id, name, hash, url)) in plan.iter().enumerate() {
            progress(&app, &format!("CurseForge · {name}"), index as u64, plan.len() as u64, "running");
            let cache = s.root.join("cache/curseforge").join(hash).join(name);
            download_progress(&s, url, &cache, hash, None).await?;
            let project = format!("curseforge:{mod_id}");
            let digest = sha512(&cache)?;
            let dest = mods.join(name);
            if let Some(previous) = installed.get(&project) {
                if previous == name && dest.is_file() && sha512(&dest)? == digest { continue; }
                return Err(format!("В сборке уже есть другая версия {name}. Сначала переместите её в резервную папку через раздел «Контент»."));
            }
            staged.push((project, file_id.to_string(), name, digest, cache, dest));
        }
        std::fs::create_dir_all(&mods).map_err(err)?;
        let mut db = s.conn()?;
        let tx = db.transaction().map_err(err)?;
        let mut published: Vec<PathBuf> = Vec::new();
        let result = (|| -> Result<()> {
            for (project, file, name, digest, cache, dest) in staged {
                s.check_cancel()?;
                // create_new preserves local files and differently cased Windows filenames.
                let mut input = std::fs::File::open(cache).map_err(err)?;
                let mut output = std::fs::File::options().write(true).create_new(true).open(&dest)
                    .map_err(|e| format!("Не удалось добавить {name}: {e}"))?;
                published.push(dest);
                std::io::copy(&mut input, &mut output).map_err(err)?;
                output.sync_all().map_err(err)?;
                tx.execute("INSERT INTO content VALUES(?1,?2,?3,?4,?5)", rusqlite::params![id,project,file,name,digest]).map_err(err)?;
            }
            s.check_cancel()?;
            tx.commit().map_err(err)
        })();
        if result.is_err() {
            for path in published { let _ = std::fs::remove_file(path); }
        }
        result
    }.await;
    finish(&app, &result);
    result
}
