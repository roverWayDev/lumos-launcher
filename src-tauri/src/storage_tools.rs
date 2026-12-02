use crate::{
    minecraft::java_major,
    network::Busy,
    store::{err, safe_name, Result, Store},
};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::{HashMap, HashSet},
    io::Read,
    path::{Path, PathBuf},
};
use tauri::Manager;

fn dir_size(path: &Path) -> (u64, u64) {
    let mut bytes = 0u64;
    let mut files = 0u64;
    let mut stack = vec![path.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let Ok(entries) = std::fs::read_dir(dir) else { continue };
        for entry in entries.flatten() {
            let Ok(kind) = entry.file_type() else { continue };
            if kind.is_symlink() { continue; }
            if kind.is_dir() { stack.push(entry.path()); }
            else if kind.is_file() {
                if let Ok(meta) = entry.metadata() {
                    bytes = bytes.saturating_add(meta.len());
                    files += 1;
                }
            }
        }
    }
    (bytes, files)
}

fn sha256_file(path: &Path) -> Result<String> {
    let mut file = std::fs::File::open(path).map_err(err)?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 65536];
    loop {
        let n = file.read(&mut buf).map_err(err)?;
        if n == 0 { break; }
        hasher.update(&buf[..n]);
    }
    Ok(format!("{:x}", hasher.finalize()))
}

pub fn hardlinks_supported(root: &Path) -> bool {
    let probe_dir = root.join("cache");
    let _ = std::fs::create_dir_all(&probe_dir);
    let a = probe_dir.join(format!(".hl-a-{}", uuid::Uuid::new_v4()));
    let b = probe_dir.join(format!(".hl-b-{}", uuid::Uuid::new_v4()));
    let ok = std::fs::write(&a, b"1").is_ok() && std::fs::hard_link(&a, &b).is_ok();
    let _ = std::fs::remove_file(&a);
    let _ = std::fs::remove_file(&b);
    ok
}

fn pool_stats(s: &Store) -> (u64, u64) {
    let instances_dir = s.root.join("instances");
    let mut by_sig: HashMap<(u64, String), Vec<PathBuf>> = HashMap::new();
    if let Ok(insts) = std::fs::read_dir(instances_dir) {
        for inst in insts.flatten() {
            let mods_dir = inst.path().join("mods");
            if let Ok(files) = std::fs::read_dir(mods_dir) {
                for f in files.flatten() {
                    let p = f.path();
                    if !p.is_file() || p.extension().and_then(|e| e.to_str()) != Some("jar") { continue; }
                    if let Ok(meta) = f.metadata() {
                        if let Ok(hash) = sha256_file(&p) {
                            by_sig.entry((meta.len(), hash)).or_default().push(p);
                        }
                    }
                }
            }
        }
    }
    let mut saved = 0u64;
    let mut shared = 0u64;
    let pool_root = s.root.join("cache/pool");
    let hl = if by_sig.is_empty() { false } else { hardlinks_supported(&s.root) };
    for ((size, hash), paths) in by_sig {
        let pooled = pool_root.join(&hash).is_file();
        if paths.len() > 1 || pooled {
            let copies = paths.len() as u64;
            shared += copies;
            if hl {
                saved += size.saturating_mul(copies.saturating_sub(if pooled { 0 } else { 1 }));
            }
        }
    }
    (saved, shared)
}

#[tauri::command]
pub async fn deduplicate_mod_pool(app: tauri::AppHandle) -> Result<Value> {
    tauri::async_runtime::spawn_blocking(move || {
        let s = app.state::<Store>();
        let _busy = Busy::acquire(&s)?;
        if !s.running.lock().map_err(err)?.is_empty() {
            return Err("Закройте запущенную игру перед оптимизацией пула модов".into());
        }
        if !hardlinks_supported(&s.root) {
            return Err("Жёсткие ссылки не поддерживаются на этом диске — используется обычное копирование".into());
        }
        let pool_root = s.root.join("cache/pool");
        std::fs::create_dir_all(&pool_root).map_err(err)?;
        let mut linked = 0u64;
        let mut saved = 0u64;
        let instances_dir = s.root.join("instances");
        if let Ok(insts) = std::fs::read_dir(instances_dir) {
            for inst in insts.flatten() {
                let mods_dir = inst.path().join("mods");
                if let Ok(files) = std::fs::read_dir(mods_dir) {
                    for f in files.flatten() {
                        let p = f.path();
                        if !p.is_file() || p.extension().and_then(|e| e.to_str()) != Some("jar") { continue; }
                        let Ok(meta) = f.metadata() else { continue };
                        let Ok(hash) = sha256_file(&p) else { continue };
                        let pool_file = pool_root.join(&hash);
                        if !pool_file.is_file() {
                            if std::fs::hard_link(&p, &pool_file).is_err() {
                                let _ = std::fs::copy(&p, &pool_file);
                            }
                        } else {
                            let tmp = p.with_extension(format!("{}.hl.tmp", uuid::Uuid::new_v4()));
                            if std::fs::hard_link(&pool_file, &tmp).is_ok() {
                                if std::fs::rename(&tmp, &p).is_ok() {
                                    linked += 1;
                                    saved = saved.saturating_add(meta.len());
                                } else {
                                    let _ = std::fs::remove_file(&tmp);
                                }
                            }
                        }
                    }
                }
            }
        }
        Ok(json!({ "linked": linked, "savedBytes": saved }))
    })
    .await
    .map_err(err)?
}

#[tauri::command]
pub async fn storage_overview(app: tauri::AppHandle) -> Result<Value> {
    tauri::async_runtime::spawn_blocking(move || {
        let s = app.state::<Store>();
        let instances = s.instances()?;
        let mut used_majors = HashSet::new();
        let mut used_paths = HashSet::new();
        if let Some(p) = s.setting("javaPath").filter(|v| !v.is_empty()) {
            used_paths.insert(PathBuf::from(p));
        }

        let mut instance_sizes = Vec::new();
        for inst in &instances {
            let folder = s.folder(&inst.id)?;
            let (bytes, files) = if folder.is_dir() { dir_size(&folder) } else { (0, 0) };
            instance_sizes.push(json!({
                "id": inst.id,
                "name": inst.name,
                "version": inst.version,
                "loader": inst.loader,
                "bytes": bytes,
                "files": files
            }));
            if let Some(p) = s.setting(&format!("javaPath:{}", inst.id)).filter(|v| !v.is_empty()) {
                used_paths.insert(PathBuf::from(p));
            }
            if let Ok(meta_raw) = std::fs::read(folder.join("version.json")) {
                if let Ok(meta) = serde_json::from_slice::<Value>(&meta_raw) {
                    used_majors.insert(meta["javaVersion"]["majorVersion"].as_u64().unwrap_or(8));
                }
            }
        }

        let mut unused_javas = Vec::new();
        let java_dir = s.root.join("java");
        if let Ok(entries) = std::fs::read_dir(&java_dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if !path.is_dir() { continue; }
                let name = entry.file_name().to_string_lossy().to_string();
                let mut found_major = None;
                let mut is_used = false;
                if let Ok(children) = std::fs::read_dir(&path) {
                    for ch in children.flatten() {
                        let exe = ch.path().join("bin/java.exe");
                        if exe.is_file() {
                            if used_paths.contains(&exe) { is_used = true; }
                            if let Some(m) = java_major(&exe) {
                                found_major = Some(m);
                                if used_majors.contains(&m) { is_used = true; }
                            }
                        }
                    }
                }
                if !is_used {
                    let (bytes, _) = dir_size(&path);
                    unused_javas.push(json!({
                        "name": name,
                        "path": path.to_string_lossy(),
                        "major": found_major,
                        "bytes": bytes
                    }));
                }
            }
        }

        let (backups_bytes, backups_count) = dir_size(&s.root.join("backups"));
        let (cache_bytes, cache_count) = dir_size(&s.root.join("cache"));
        let (pool_saved, pool_shared) = pool_stats(&s);

        Ok(json!({
            "instances": instance_sizes,
            "unusedJavas": unused_javas,
            "backups": { "bytes": backups_bytes, "count": backups_count },
            "cache": { "bytes": cache_bytes, "count": cache_count },
            "pool": {
                "savedBytes": pool_saved,
                "sharedFiles": pool_shared,
                "hardlinksSupported": hardlinks_supported(&s.root)
            }
        }))
    })
    .await
    .map_err(err)?
}

#[tauri::command]
pub async fn cleanup_storage(app: tauri::AppHandle, target: String, java_name: Option<String>) -> Result<String> {
    tauri::async_runtime::spawn_blocking(move || {
        let s = app.state::<Store>();
        let _busy = Busy::acquire(&s)?;
        if !s.running.lock().map_err(err)?.is_empty() {
            return Err("Закройте Minecraft перед очисткой файлов".into());
        }
        match target.as_str() {
            "cache" => {
                let cache = s.root.join("cache");
                if cache.is_dir() {
                    for entry in std::fs::read_dir(&cache).map_err(err)?.flatten() {
                        let name = entry.file_name().to_string_lossy().to_string();
                        if name == "pool" { continue; }
                        let p = entry.path();
                        if p.is_dir() { let _ = std::fs::remove_dir_all(p); }
                        else if p.is_file() { let _ = std::fs::remove_file(p); }
                    }
                }
                Ok("Кеш загрузок очищен (общий пул модов сохранён)".into())
            }
            "backups" => {
                let backups = s.root.join("backups");
                if backups.is_dir() {
                    for entry in std::fs::read_dir(&backups).map_err(err)?.flatten() {
                        let p = entry.path();
                        if p.is_dir() { let _ = std::fs::remove_dir_all(p); }
                        else if p.is_file() { let _ = std::fs::remove_file(p); }
                    }
                }
                Ok("Старые резервные копии удалены".into())
            }
            "java" => {
                let name = java_name.ok_or("Не выбрана версия Java для удаления")?;
                safe_name(&name)?;
                let target_dir = s.root.join("java").join(&name);
                if !target_dir.is_dir() { return Err("Папка Java не найдена".into()); }
                std::fs::remove_dir_all(&target_dir).map_err(err)?;
                Ok(format!("Неиспользуемая Java ({name}) удалена"))
            }
            _ => Err("Неизвестная цель очистки".into()),
        }
    })
    .await
    .map_err(err)?
}

#[tauri::command]
pub async fn apply_instance_preset(app: tauri::AppHandle, id: String, preset: String, extra_mods: Option<Vec<String>>) -> Result<Value> {
    let s = app.state::<Store>();
    let i = s.instance(&id)?;
    let is_forge = i.loader == "forge";
    let is_neo = i.loader == "neoforge";
    let mut projects: Vec<(String, Option<String>)> = match preset.as_str() {
        "maxfps" => {
            if is_forge {
                vec![
                    ("embeddium".into(), None), ("ferritecore".into(), None), ("entityculling".into(), None),
                    ("immediatelyfast".into(), None), ("modernfix".into(), None), ("clumps".into(), None),
                    ("noisium".into(), None),
                ]
            } else if is_neo {
                vec![
                    ("sodium".into(), Some("embeddium".into())), ("lithium".into(), None),
                    ("ferrite-core".into(), Some("ferritecore".into())), ("entityculling".into(), None),
                    ("immediatelyfast".into(), None), ("modernfix".into(), None), ("clumps".into(), None),
                ]
            } else {
                vec![
                    ("sodium".into(), None), ("lithium".into(), None), ("ferrite-core".into(), None),
                    ("entityculling".into(), None), ("immediatelyfast".into(), None), ("modernfix".into(), None),
                    ("moreculling".into(), None), ("dynamic-fps".into(), None), ("badoptimizations".into(), None),
                    ("clumps".into(), None), ("noisium".into(), None), ("krypton".into(), None),
                    ("modmenu".into(), None),
                ]
            }
        }
        "shaders" => {
            if is_forge {
                vec![
                    ("embeddium".into(), None), ("oculus".into(), None), ("ferritecore".into(), None),
                    ("entityculling".into(), None), ("immediatelyfast".into(), None), ("modernfix".into(), None),
                    ("clumps".into(), None),
                ]
            } else if is_neo {
                vec![
                    ("sodium".into(), Some("embeddium".into())), ("iris".into(), Some("oculus".into())),
                    ("lithium".into(), None), ("ferrite-core".into(), Some("ferritecore".into())),
                    ("entityculling".into(), None), ("immediatelyfast".into(), None),
                ]
            } else {
                vec![
                    ("sodium".into(), None), ("iris".into(), None), ("lithium".into(), None),
                    ("ferrite-core".into(), None), ("entityculling".into(), None), ("immediatelyfast".into(), None),
                    ("moreculling".into(), None), ("dynamic-fps".into(), None), ("modmenu".into(), None),
                ]
            }
        }
        "vanilla-plus" => {
            if is_forge {
                vec![
                    ("embeddium".into(), None), ("ferritecore".into(), None), ("entityculling".into(), None),
                    ("appleskin".into(), None), ("jade".into(), None), ("jei".into(), None), ("mouse-tweaks".into(), None),
                ]
            } else if is_neo {
                vec![
                    ("sodium".into(), Some("embeddium".into())), ("ferrite-core".into(), None),
                    ("entityculling".into(), None), ("appleskin".into(), None), ("jade".into(), None),
                    ("jei".into(), None), ("mouse-tweaks".into(), None),
                ]
            } else {
                vec![
                    ("sodium".into(), None), ("lithium".into(), None), ("ferrite-core".into(), None),
                    ("entityculling".into(), None), ("modmenu".into(), None), ("appleskin".into(), None),
                    ("jade".into(), None), ("zoomify".into(), None), ("continuity".into(), None),
                    ("mouse-tweaks".into(), None),
                ]
            }
        }
        "coop" => {
            if is_forge {
                vec![
                    ("embeddium".into(), None), ("ferritecore".into(), None), ("entityculling".into(), None),
                    ("mcwifipnp".into(), Some("simple-voice-chat".into())), ("simple-voice-chat".into(), None), ("jei".into(), None),
                ]
            } else if is_neo {
                vec![
                    ("sodium".into(), Some("embeddium".into())), ("ferrite-core".into(), None), ("entityculling".into(), None),
                    ("mcwifipnp".into(), None), ("simple-voice-chat".into(), None), ("jei".into(), None),
                ]
            } else {
                vec![
                    ("sodium".into(), None), ("lithium".into(), None), ("ferrite-core".into(), None),
                    ("entityculling".into(), None), ("mcwifipnp".into(), None), ("e4all".into(), None),
                    ("simple-voice-chat".into(), None), ("modmenu".into(), None), ("jade".into(), None),
                ]
            }
        }
        "rpg" => {
            if is_forge {
                vec![
                    ("embeddium".into(), None), ("ferritecore".into(), None), ("entityculling".into(), None),
                    ("modernfix".into(), None), ("jade".into(), None), ("appleskin".into(), None),
                    ("xaeros-minimap".into(), None), ("xaeros-world-map".into(), None), ("jei".into(), None),
                    ("clumps".into(), None), ("mouse-tweaks".into(), None),
                ]
            } else if is_neo {
                vec![
                    ("sodium".into(), Some("embeddium".into())), ("ferrite-core".into(), None), ("entityculling".into(), None),
                    ("jade".into(), None), ("appleskin".into(), None), ("xaeros-minimap".into(), None),
                    ("xaeros-world-map".into(), None), ("jei".into(), None), ("clumps".into(), None),
                ]
            } else {
                vec![
                    ("sodium".into(), None), ("lithium".into(), None), ("ferrite-core".into(), None),
                    ("entityculling".into(), None), ("jade".into(), None), ("appleskin".into(), None),
                    ("xaeros-minimap".into(), None), ("xaeros-world-map".into(), None), ("roughly-enough-items".into(), None),
                    ("modmenu".into(), None), ("clumps".into(), None),
                ]
            }
        }
        _ => Vec::new(),
    };
    const ALLOWED_EXTRA: [&str; 13] = [
        "mcwifipnp", "e4all", "modmenu", "simple-voice-chat", "xaeros-minimap", "xaeros-world-map",
        "jei", "roughly-enough-items", "jade", "appleskin", "zoomify", "sodium", "iris",
    ];
    if let Some(extras) = extra_mods {
        for slug in extras {
            let clean = slug.trim().to_ascii_lowercase();
            if ALLOWED_EXTRA.contains(&clean.as_str()) && !projects.iter().any(|(p, _)| p == &clean) {
                let fallback = match clean.as_str() {
                    "sodium" if is_forge => Some("embeddium".into()),
                    "iris" if is_forge => Some("oculus".into()),
                    _ => None,
                };
                projects.push((clean, fallback));
            }
        }
    }
    if projects.is_empty() {
        return Ok(json!({ "installed": [], "failed": [] }));
    }
    if i.loader == "vanilla" {
        let failed: Vec<Value> = projects.iter().map(|(p, _)| json!({ "project": p, "reason": "Сборка Vanilla не поддерживает моды" })).collect();
        return Ok(json!({ "installed": [], "failed": failed }));
    }
    let mut installed = Vec::new();
    let mut failed = Vec::new();
    for (primary, fallback) in projects {
        match crate::content::install_content(app.clone(), id.clone(), primary.clone(), "mod".into()).await {
            Ok(()) => installed.push(primary),
            Err(reason) => {
                if let Some(fb) = fallback {
                    match crate::content::install_content(app.clone(), id.clone(), fb.clone(), "mod".into()).await {
                        Ok(()) => installed.push(fb),
                        Err(fb_err) => failed.push(json!({ "project": primary, "reason": fb_err })),
                    }
                } else {
                    failed.push(json!({ "project": primary, "reason": reason }));
                }
            }
        }
    }
    Ok(json!({ "installed": installed, "failed": failed }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hardlink_probe_works_on_local_filesystem() {
        let root = std::env::temp_dir().join(format!("lumos-hl-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&root).unwrap();
        let src = root.join("mod-a.jar");
        let dst = root.join("mod-b.jar");
        std::fs::write(&src, b"lumos-jar").unwrap();
        let direct = std::fs::hard_link(&src, &dst).is_ok();
        assert_eq!(hardlinks_supported(&root), direct);
        if !direct {
            std::fs::copy(&src, &dst).unwrap();
        }
        assert_eq!(std::fs::read(&dst).unwrap(), b"lumos-jar");
        std::fs::remove_dir_all(root).unwrap();
    }
}
