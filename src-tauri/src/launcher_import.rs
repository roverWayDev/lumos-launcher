use crate::network::{finish, progress, Busy};
use crate::store::{err, Result, Store};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use tauri::Manager;

// Selective folder/file transfer when migrating an instance from another launcher.
const MAX_COPY_BYTES: u64 = 12 * 1024 * 1024 * 1024;

#[derive(Debug, Clone, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct ImportCopyOptions {
    pub include_mods: bool,
    pub include_configs: bool,
    pub include_resourcepacks: bool,
    pub include_shaderpacks: bool,
    pub include_saves: bool,
    pub include_screenshots: bool,
}

impl Default for ImportCopyOptions {
    fn default() -> Self {
        Self {
            include_mods: true,
            include_configs: true,
            include_resourcepacks: true,
            include_shaderpacks: true,
            include_saves: true,
            include_screenshots: true,
        }
    }
}

fn loader_of(id: &str) -> Option<&'static str> {
    match id {
        "net.fabricmc.fabric-loader" => Some("fabric"),
        "org.quiltmc.quilt-loader" => Some("quilt"),
        "net.minecraftforge" => Some("forge"),
        "net.neoforged" => Some("neoforge"),
        _ => None,
    }
}

fn normalize_loader(raw: &str) -> &'static str {
    let lower = raw.trim().to_ascii_lowercase();
    if lower.contains("neoforge") {
        "neoforge"
    } else if lower.contains("forge") {
        "forge"
    } else if lower.contains("fabric") {
        "fabric"
    } else if lower.contains("quilt") {
        "quilt"
    } else {
        "vanilla"
    }
}

fn looks_like_mc_version(token: &str) -> bool {
    let mut parts = token.split('.');
    let Some(major) = parts.next() else { return false };
    let Some(minor) = parts.next() else { return false };
    major == "1" && !minor.is_empty() && minor.chars().all(|c| c.is_ascii_digit())
        && parts.all(|p| !p.is_empty() && p.chars().all(|c| c.is_ascii_digit()))
}

// Parses profile `lastVersionId` strings like:
// - "1.20.1-forge-47.2.0"
// - "fabric-loader-0.15.11-1.20.1"
// - "quilt-loader-0.25.0-1.20.4"
// - "1.21.1-neoforge-21.1.80" or "neoforge-21.1.80"
// - "ForgeOptiFine 1.16.5"
// - "1.21.4"
pub fn parse_profile_version_id(raw: &str) -> (String, String, Option<String>) {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed == "latest-release" || trimmed == "latest-snapshot" {
        return ("1.21.4".into(), "vanilla".into(), None);
    }
    let loader = normalize_loader(trimmed);
    if let Some(rest) = trimmed.strip_prefix("fabric-loader-").or_else(|| trimmed.strip_prefix("quilt-loader-")) {
        let mut iter = rest.rsplitn(2, '-');
        if let (Some(mc), Some(lver)) = (iter.next(), iter.next()) {
            if looks_like_mc_version(mc) {
                return (mc.to_string(), loader.to_string(), Some(lver.to_string()));
            }
        }
    }
    if let Some((mc, lpart)) = trimmed.split_once("-forge-") {
        if looks_like_mc_version(mc) {
            return (mc.to_string(), "forge".into(), Some(lpart.to_string()));
        }
    }
    if let Some((mc, lpart)) = trimmed.split_once("-neoforge-") {
        if looks_like_mc_version(mc) {
            return (mc.to_string(), "neoforge".into(), Some(lpart.to_string()));
        }
    }
    if let Some(rest) = trimmed.strip_prefix("neoforge-") {
        let mut nums = rest.split('.');
        if let (Some(minor_part), Some(patch_part)) = (nums.next(), nums.next()) {
            if minor_part.chars().all(|c| c.is_ascii_digit()) && patch_part.chars().all(|c| c.is_ascii_digit()) {
                let mc = if patch_part == "0" {
                    format!("1.{minor_part}")
                } else {
                    format!("1.{minor_part}.{patch_part}")
                };
                return (mc, "neoforge".into(), Some(rest.to_string()));
            }
        }
    }
    let mc = trimmed
        .split(|c: char| c.is_whitespace() || c == '-' || c == '_')
        .find(|part| looks_like_mc_version(part))
        .unwrap_or("1.21.1")
        .to_string();
    (mc, loader.to_string(), None)
}

// Pure parser for Prism Launcher / MultiMC / PolyMC `mmc-pack.json`.
pub fn parse_mmc_pack(value: &Value) -> Option<(String, String, Option<String>)> {
    let components = value["components"].as_array()?;
    let mut game = None;
    let mut loader = ("vanilla".to_string(), None);
    for component in components {
        let uid = component["uid"].as_str().unwrap_or("");
        let version = component["version"].as_str().map(str::to_string);
        if uid == "net.minecraft" {
            game = version;
        } else if let Some(kind) = loader_of(uid) {
            loader = (kind.to_string(), version);
        }
    }
    Some((game?, loader.0, loader.1))
}

// CurseForge keeps `baseModLoader.name` as e.g. "forge-47.2.0" plus `gameVersion`.
pub fn parse_curseforge_instance(value: &Value) -> Option<(String, String, Option<String>)> {
    let game = value["gameVersion"].as_str()?.to_string();
    let name = value["baseModLoader"]["name"].as_str().unwrap_or("");
    let (prefix, version) = name.split_once('-').unwrap_or((name, ""));
    let loader = normalize_loader(prefix);
    Some((
        game,
        loader.to_string(),
        (!version.is_empty()).then(|| version.to_string()),
    ))
}

// GDLauncher & ATLauncher `instance.json` schemas.
pub fn parse_gdlauncher(value: &Value) -> Option<(String, String, Option<String>)> {
    // ATLauncher schema: `{ id: "1.20.1", launcher: { name, loaderVersion: { type, version } } }`
    if let Some(loader_obj) = value["launcher"]["loaderVersion"].as_object() {
        let game = value["id"]
            .as_str()
            .or_else(|| value["minecraft"].as_str())?
            .to_string();
        let loader_raw = loader_obj
            .get("type")
            .and_then(Value::as_str)
            .unwrap_or("vanilla");
        let version = loader_obj
            .get("version")
            .and_then(Value::as_str)
            .map(str::to_string);
        return Some((game, normalize_loader(loader_raw).to_string(), version));
    }
    // GDLauncher schema: `{ version: { id }, loader: { type, version } }`
    let game = value["version"]["id"]
        .as_str()
        .or_else(|| value["version"].as_str())?
        .to_string();
    let loader = value["loader"]["type"].as_str().unwrap_or("vanilla");
    let version = value["loader"]["version"].as_str().map(str::to_string);
    Some((game, normalize_loader(loader).to_string(), version))
}

// Modrinth App `profile.json` schema.
pub fn parse_modrinth_profile(value: &Value) -> Option<(String, String, Option<String>, Option<String>)> {
    let meta = if value["metadata"].is_object() {
        &value["metadata"]
    } else {
        value
    };
    let game = meta["game_version"]
        .as_str()
        .or_else(|| value["game_version"].as_str())?
        .to_string();
    let loader_raw = meta["loader"]
        .as_str()
        .or_else(|| value["loader"].as_str())
        .unwrap_or("vanilla");
    let loader_version = meta["loader_version"]
        .as_str()
        .or_else(|| meta["loader_version"]["id"].as_str())
        .or_else(|| value["loader_version"].as_str())
        .map(str::to_string);
    let name = meta["name"]
        .as_str()
        .or_else(|| value["name"].as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);
    Some((game, normalize_loader(loader_raw).to_string(), loader_version, name))
}

fn read_json(path: &Path) -> Option<Value> {
    serde_json::from_slice(&std::fs::read(path).ok()?).ok()
}

fn pick_best_profile_entry(profiles: &serde_json::Map<String, Value>) -> Option<&Value> {
    profiles
        .values()
        .filter(|p| {
            let ty = p["type"].as_str().unwrap_or("");
            ty == "custom" || !matches!(ty, "latest-release" | "latest-snapshot")
        })
        .find(|p| p["lastVersionId"].as_str().is_some())
        .or_else(|| {
            profiles
                .values()
                .find(|p| p["type"].as_str() == Some("latest-release"))
        })
        .or_else(|| {
            profiles
                .values()
                .find(|p| p["lastVersionId"].as_str().is_some())
        })
}

fn instance_of(root: &Path) -> (PathBuf, Option<(String, String, Option<String>)>, Option<String>) {
    // Returns (game directory, detected metadata, display name).
    if let Some(pack) = read_json(&root.join("mmc-pack.json")) {
        if let Some(detected) = parse_mmc_pack(&pack) {
            let name = std::fs::read_to_string(root.join("instance.cfg"))
                .ok()
                .and_then(|text| {
                    text.lines()
                        .find_map(|line| line.strip_prefix("name=").map(str::trim).map(str::to_string))
                })
                .filter(|v| !v.is_empty());
            let game_dir = if root.join("minecraft").is_dir() {
                root.join("minecraft")
            } else if root.join(".minecraft").is_dir() {
                root.join(".minecraft")
            } else {
                root.to_path_buf()
            };
            return (game_dir, Some(detected), name);
        }
    }
    if let Some(profile) = read_json(&root.join("profile.json")) {
        if let Some((game, loader, lver, name)) = parse_modrinth_profile(&profile) {
            return (root.to_path_buf(), Some((game, loader, lver)), name);
        }
    }
    if let Some(cf) = read_json(&root.join("minecraftinstance.json")) {
        if let Some(detected) = parse_curseforge_instance(&cf) {
            let name = cf["name"]
                .as_str()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(str::to_string);
            let game_dir = if root.join("minecraft").is_dir() {
                root.join("minecraft")
            } else {
                root.to_path_buf()
            };
            return (game_dir, Some(detected), name);
        }
    }
    if let Some(gd) = read_json(&root.join("instance.json")) {
        if let Some(detected) = parse_gdlauncher(&gd) {
            let name = gd["launcher"]["name"]
                .as_str()
                .or_else(|| gd["name"].as_str())
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(str::to_string);
            let game_dir = if root.join("minecraft").is_dir() {
                root.join("minecraft")
            } else {
                root.to_path_buf()
            };
            return (game_dir, Some(detected), name);
        }
    }
    for profile_file in ["TlauncherProfiles.json", "launcher_profiles.json"] {
        if let Some(lp) = read_json(&root.join(profile_file)) {
            if let Some(profiles) = lp["profiles"].as_object() {
                if let Some(p) = pick_best_profile_entry(profiles) {
                    let raw_ver = p["lastVersionId"]
                        .as_str()
                        .or_else(|| p["version"].as_str())
                        .unwrap_or("1.21.4");
                    let parsed = parse_profile_version_id(raw_ver);
                    let name = p["name"]
                        .as_str()
                        .filter(|v| !v.trim().is_empty())
                        .map(str::to_string);
                    return (root.to_path_buf(), Some(parsed), name);
                }
            }
        }
    }
    // TLauncher / Legacy Launcher per-version directory (`versions/<name>/<name>.json` + `mods/`)
    if let Some(dir_name) = root.file_name().and_then(|n| n.to_str()) {
        if let Some(ver_json) = read_json(&root.join(format!("{dir_name}.json"))) {
            if let Some(id) = ver_json["id"].as_str() {
                let mut parsed = parse_profile_version_id(id);
                if parsed.1 == "vanilla" {
                    let inherits = ver_json["inheritsFrom"].as_str();
                    if let Some(base) = inherits {
                        parsed = (base.to_string(), normalize_loader(id).to_string(), None);
                    }
                }
                return (root.to_path_buf(), Some(parsed), Some(dir_name.to_string()));
            }
        }
    }
    if root.join("mods").is_dir() || root.join("versions").is_dir() || root.join("saves").is_dir() {
        return (root.to_path_buf(), None, None);
    }
    if root.join("minecraft").is_dir() {
        return (root.join("minecraft"), None, None);
    }
    (root.to_path_buf(), None, None)
}

#[derive(Clone, Copy)]
enum RootKind {
    InstanceContainer,
    SingleMinecraft,
}

fn candidate_roots() -> Vec<(String, PathBuf, RootKind)> {
    let mut roots = Vec::new();
    let mut push = |label: &str, path: PathBuf, kind: RootKind| {
        if path.is_dir() {
            roots.push((label.to_string(), path, kind));
        }
    };
    if let Ok(appdata) = std::env::var("APPDATA") {
        let roaming = PathBuf::from(&appdata);
        push("Prism Launcher", roaming.join("PrismLauncher/instances"), RootKind::InstanceContainer);
        push("MultiMC", roaming.join("MultiMC/instances"), RootKind::InstanceContainer);
        push("PolyMC", roaming.join("PolyMC/instances"), RootKind::InstanceContainer);
        push("ATLauncher", roaming.join("ATLauncher/Instances"), RootKind::InstanceContainer);
        push("GDLauncher", roaming.join("gdlauncher_next/instances"), RootKind::InstanceContainer);
        push("Modrinth App", roaming.join("com.modrinth.theseus/profiles"), RootKind::InstanceContainer);
        push("XMCL", roaming.join("xmcl/instances"), RootKind::InstanceContainer);
        push("SKlauncher", roaming.join(".sklauncher"), RootKind::SingleMinecraft);
        let mc = roaming.join(".minecraft");
        if mc.join("TlauncherProfiles.json").is_file() {
            push("TLauncher", mc.clone(), RootKind::SingleMinecraft);
            push("TLauncher (версии)", mc.join("versions"), RootKind::InstanceContainer);
        } else {
            push("Официальный лаунчер", mc.clone(), RootKind::SingleMinecraft);
            push("TLauncher / версии", mc.join("versions"), RootKind::InstanceContainer);
        }
        push("Legacy Launcher", roaming.join(".tlauncher/legacy/Minecraft/game"), RootKind::SingleMinecraft);
    }
    if let Ok(home) = std::env::var("USERPROFILE") {
        let user = PathBuf::from(home);
        push("CurseForge", user.join("curseforge/minecraft/Instances"), RootKind::InstanceContainer);
        push("Documents/CurseForge", user.join("Documents/curseforge/minecraft/Instances"), RootKind::InstanceContainer);
        let mc = user.join("AppData/Roaming/.minecraft");
        if mc.is_dir() {
            push("TLauncher", mc.clone(), RootKind::SingleMinecraft);
        }
    }
    roots
}

fn count_mods(game_dir: &Path) -> usize {
    let Ok(entries) = std::fs::read_dir(game_dir.join("mods")) else { return 0 };
    entries
        .flatten()
        .filter(|e| {
            let name = e.file_name().to_string_lossy().to_ascii_lowercase();
            name.ends_with(".jar") || name.ends_with(".jar.disabled")
        })
        .count()
}

fn count_worlds(game_dir: &Path) -> usize {
    let Ok(entries) = std::fs::read_dir(game_dir.join("saves")) else { return 0 };
    entries
        .flatten()
        .filter(|e| e.file_type().map(|t| t.is_dir()).unwrap_or(false) && e.path().join("level.dat").is_file())
        .count()
}

fn pack_content_size(path: &Path) -> u64 {
    let mut total = 0u64;
    for dir in ["mods", "config", "resourcepacks", "shaderpacks", "saves", "screenshots"] {
        total = total.saturating_add(folder_size(&path.join(dir)));
    }
    total
}

fn folder_size(path: &Path) -> u64 {
    let Ok(entries) = std::fs::read_dir(path) else { return 0 };
    entries
        .flatten()
        .map(|entry| {
            let Ok(meta) = entry.metadata() else { return 0 };
            if meta.is_dir() {
                folder_size(&entry.path())
            } else {
                meta.len()
            }
        })
        .sum()
}

fn copy_tree(source: &Path, destination: &Path) -> Result<u64> {
    let mut copied = 0u64;
    std::fs::create_dir_all(destination).map_err(err)?;
    for entry in std::fs::read_dir(source).map_err(err)?.flatten() {
        let from = entry.path();
        let to = destination.join(entry.file_name());
        let meta = entry.metadata().map_err(err)?;
        if meta.is_dir() {
            copied += copy_tree(&from, &to)?;
        } else if meta.is_file() {
            if to.exists() {
                continue;
            }
            std::fs::copy(&from, &to).map_err(err)?;
            copied += meta.len();
        }
    }
    Ok(copied)
}

fn build_found_entry(label: &str, path: &Path, game_dir: &Path, game: String, loader: String, loader_version: Option<String>, display: Option<String>) -> Value {
    let fallback_name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| label.to_string());
    let mods_count = count_mods(game_dir);
    let worlds_count = count_worlds(game_dir);
    let size_bytes = pack_content_size(game_dir);
    json!({
        "launcher": label,
        "name": display.unwrap_or(fallback_name),
        "path": path.to_string_lossy(),
        "game": game,
        "loader": loader,
        "loaderVersion": loader_version,
        "hasMods": mods_count > 0 || game_dir.join("mods").is_dir(),
        "hasSaves": worlds_count > 0 || game_dir.join("saves").is_dir(),
        "hasResourcepacks": game_dir.join("resourcepacks").is_dir(),
        "hasShaderpacks": game_dir.join("shaderpacks").is_dir(),
        "hasScreenshots": game_dir.join("screenshots").is_dir(),
        "modsCount": mods_count,
        "worldsCount": worlds_count,
        "sizeMb": (size_bytes as f64 / 1_048_576.0).round() as u64,
    })
}

fn scan_root(label: &str, root: &Path) -> Vec<Value> {
    let Ok(entries) = std::fs::read_dir(root) else { return Vec::new() };
    let mut found = Vec::new();
    for entry in entries.flatten().take(400) {
        if !entry.file_type().map(|t| t.is_dir()).unwrap_or(false) {
            continue;
        }
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        if ["assets", "libraries", "versions", "logs", "cache", "runtime", "natives", ".git"].contains(&name.as_str()) {
            continue;
        }
        let (game_dir, detected, display) = instance_of(&path);
        let Some((game, loader, loader_version)) = detected else {
            // Skip plain empty directories; keep custom version folders that hold mods/saves.
            if (path.join("mods").is_dir() || path.join("saves").is_dir()) && path.join(format!("{name}.json")).is_file() {
                found.push(build_found_entry(label, &path, &game_dir, "1.21.4".into(), "vanilla".into(), None, Some(name)));
            }
            continue;
        };
        found.push(build_found_entry(label, &path, &game_dir, game, loader, loader_version, display));
    }
    found
}

fn scan_single_minecraft(label: &str, root: &Path) -> Option<Value> {
    let (game_dir, detected, display) = instance_of(root);
    let has_content = game_dir.join("mods").is_dir()
        || game_dir.join("saves").is_dir()
        || game_dir.join("resourcepacks").is_dir()
        || game_dir.join("shaderpacks").is_dir();
    if !has_content && detected.is_none() {
        return None;
    }
    let (game, loader, loader_version) = detected.unwrap_or_else(|| ("1.21.4".into(), "vanilla".into(), None));
    Some(build_found_entry(
        label,
        root,
        &game_dir,
        game,
        loader,
        loader_version,
        display.or_else(|| Some(label.to_string())),
    ))
}

fn scan_custom_directory(root: &Path) -> Vec<Value> {
    let mut found = Vec::new();
    let (game_dir, detected, display) = instance_of(root);
    if let Some((game, loader, loader_version)) = detected {
        found.push(build_found_entry("Выбранная папка", root, &game_dir, game, loader, loader_version, display));
    }
    found.extend(scan_root("Выбранная папка", root));
    found
}

fn dedup_found(instances: &mut Vec<Value>) {
    let mut seen = HashSet::new();
    instances.retain(|item| {
        let key = item["path"]
            .as_str()
            .unwrap_or("")
            .trim_end_matches(['\\', '/'])
            .to_ascii_lowercase();
        seen.insert(key)
    });
}

#[tauri::command]
pub fn scan_launchers(custom_root: Option<String>) -> Result<Value> {
    let mut instances = Vec::new();
    if let Some(raw) = custom_root.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()) {
        let custom = PathBuf::from(&raw);
        if !custom.is_dir() {
            return Err("Указанная папка не найдена".into());
        }
        instances.extend(scan_custom_directory(&custom));
    } else {
        for (label, root, kind) in candidate_roots() {
            match kind {
                RootKind::InstanceContainer => instances.extend(scan_root(&label, &root)),
                RootKind::SingleMinecraft => {
                    if let Some(item) = scan_single_minecraft(&label, &root) {
                        instances.push(item);
                    }
                }
            }
        }
    }
    dedup_found(&mut instances);
    Ok(json!({"instances": instances, "scanned": true}))
}

#[tauri::command]
pub async fn pick_scan_folder() -> Result<Option<Value>> {
    let Some(path) = tauri::async_runtime::spawn_blocking(|| {
        rfd::FileDialog::new()
            .set_title("Выберите папку лаунчера или сборки Minecraft")
            .pick_folder()
    })
    .await
    .map_err(err)?
    else {
        return Ok(None);
    };
    let mut instances = scan_custom_directory(&path);
    dedup_found(&mut instances);
    Ok(Some(json!({
        "root": path.to_string_lossy(),
        "instances": instances
    })))
}

fn selected_copy_dirs(options: &ImportCopyOptions) -> Vec<&'static str> {
    let mut dirs = Vec::new();
    if options.include_mods { dirs.push("mods"); }
    if options.include_configs { dirs.push("config"); }
    if options.include_resourcepacks { dirs.push("resourcepacks"); }
    if options.include_shaderpacks { dirs.push("shaderpacks"); }
    if options.include_saves { dirs.push("saves"); }
    if options.include_screenshots { dirs.push("screenshots"); }
    dirs
}

fn import_inner(
    app: &tauri::AppHandle,
    path: &Path,
    name: Option<String>,
    options: ImportCopyOptions,
) -> Result<crate::store::Instance> {
    let s = app.state::<Store>();
    let _busy = Busy::acquire(&s)?;
    let (game_dir, detected, display) = instance_of(path);
    if !game_dir.is_dir() {
        return Err("В выбранной папке нет файлов сборки Minecraft".into());
    }
    let fallback_name = display
        .or_else(|| path.file_name().map(|n| n.to_string_lossy().to_string()))
        .unwrap_or_else(|| "Импортированная сборка".into());
    let name = name
        .map(|n| n.trim().to_string())
        .filter(|n| !n.is_empty())
        .unwrap_or(fallback_name);
    if name.chars().count() > 80 {
        return Err("Название сборки должно быть короче 80 символов".into());
    }
    let (game, loader, loader_version) = detected.unwrap_or_else(|| {
        let raw = read_json(&game_dir.join("version.json"))
            .and_then(|v| v["id"].as_str().map(str::to_string))
            .or_else(|| {
                read_json(&game_dir.join("launcher_profiles.json")).and_then(|v| {
                    v["profiles"]
                        .as_object()
                        .and_then(|p| p.values().next())
                        .and_then(|p| p["lastVersionId"].as_str().map(str::to_string))
                })
            })
            .unwrap_or_else(|| "1.21.4".into());
        parse_profile_version_id(&raw)
    });
    let dirs = selected_copy_dirs(&options);
    let total: u64 = dirs.iter().map(|d| folder_size(&game_dir.join(d))).sum();
    if total > MAX_COPY_BYTES {
        return Err("Выбранные файлы превышают 12 ГБ. Отключите перенос миров или перенесите их вручную через «Открыть папку».".into());
    }
    let id = uuid::Uuid::new_v4().to_string();
    let folder = s.folder(&id)?;
    std::fs::create_dir_all(&folder).map_err(err)?;
    let prepared = (|| -> Result<()> {
        let mut db = s.conn()?;
        let tx = db.transaction().map_err(err)?;
        tx.execute(
            "INSERT INTO instances(id,name,version,loader) VALUES(?1,?2,?3,?4)",
            rusqlite::params![id, name, game, loader],
        )
        .map_err(err)?;
        if let Some(version) = &loader_version {
            tx.execute(
                "INSERT INTO settings(key,value) VALUES(?1,?2)",
                rusqlite::params![format!("loaderVersion:{id}"), version],
            )
            .map_err(err)?;
        }
        tx.commit().map_err(err)
    })();
    if let Err(error) = prepared {
        let _ = std::fs::remove_dir_all(&folder);
        return Err(error);
    }
    progress(app, "Перенос сборки из другого лаунчера", 0, dirs.len().max(1) as u64, "running");
    let mut copied = 0u64;
    let copy_result = (|| -> Result<()> {
        for (idx, dir) in dirs.iter().enumerate() {
            s.check_cancel()?;
            progress(app, &format!("Перенос · {dir}"), idx as u64, dirs.len().max(1) as u64, "running");
            let source = game_dir.join(dir);
            if source.is_dir() {
                copied += copy_tree(&source, &folder.join(dir))?;
            }
        }
        if options.include_configs {
            for file in ["options.txt", "optionsof.txt", "servers.dat"] {
                let source = game_dir.join(file);
                if source.is_file() {
                    std::fs::copy(&source, folder.join(file)).map_err(err)?;
                    copied += source.metadata().map(|m| m.len()).unwrap_or(0);
                }
            }
        }
        Ok(())
    })();
    if let Err(e) = copy_result {
        let _ = std::fs::remove_dir_all(&folder);
        let _ = s.conn().and_then(|db| {
            db.execute("DELETE FROM instances WHERE id=?1", [&id]).map_err(err)?;
            Ok(())
        });
        finish(app, &Err(e.clone()));
        return Err(e);
    }
    progress(app, &format!("Перенесено {:.0} МБ", copied as f64 / 1_048_576.0), 1, 1, "complete");
    finish(app, &Ok(()));
    s.instance(&id)
}

#[tauri::command]
pub async fn import_launcher_instance(
    app: tauri::AppHandle,
    path: String,
    name: Option<String>,
    options: Option<ImportCopyOptions>,
) -> Result<crate::store::Instance> {
    let path = PathBuf::from(path);
    if !path.is_dir() {
        return Err("Папка сборки не найдена".into());
    }
    let opts = options.unwrap_or_default();
    tauri::async_runtime::spawn_blocking(move || import_inner(&app, &path, name, opts))
        .await
        .map_err(err)?
}

#[tauri::command]
pub async fn pick_launcher_folder(app: tauri::AppHandle) -> Result<Option<crate::store::Instance>> {
    let Some(path) = tauri::async_runtime::spawn_blocking(|| {
        rfd::FileDialog::new()
            .set_title("Выберите папку сборки из другого лаунчера")
            .pick_folder()
    })
    .await
    .map_err(err)?
    else {
        return Ok(None);
    };
    tauri::async_runtime::spawn_blocking(move || import_inner(&app, &path, None, ImportCopyOptions::default()))
        .await
        .map_err(err)?
        .map(Some)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_prism_manifest() {
        let pack = json!({"components":[{"uid":"net.minecraft","version":"1.20.1"},{"uid":"net.fabricmc.fabric-loader","version":"0.15.7"}]});
        assert_eq!(parse_mmc_pack(&pack), Some(("1.20.1".into(), "fabric".into(), Some("0.15.7".into()))));
        assert_eq!(
            parse_mmc_pack(&json!({"components":[{"uid":"net.minecraft","version":"1.19.2"}]})),
            Some(("1.19.2".into(), "vanilla".into(), None))
        );
        assert_eq!(parse_mmc_pack(&json!({})), None);
    }

    #[test]
    fn reads_curseforge_instance() {
        let value = json!({"gameVersion":"1.18.2","baseModLoader":{"name":"forge-40.2.0"}});
        assert_eq!(
            parse_curseforge_instance(&value),
            Some(("1.18.2".into(), "forge".into(), Some("40.2.0".into())))
        );
        let plain = json!({"gameVersion":"1.20.1","baseModLoader":{"name":"fabric-0.15.0"}});
        assert_eq!(
            parse_curseforge_instance(&plain),
            Some(("1.20.1".into(), "fabric".into(), Some("0.15.0".into())))
        );
    }

    #[test]
    fn reads_gdlauncher_and_atlauncher_instance() {
        let value = json!({"version":{"id":"1.21"},"loader":{"type":"Fabric","version":"0.16.0"}});
        assert_eq!(
            parse_gdlauncher(&value),
            Some(("1.21".into(), "fabric".into(), Some("0.16.0".into())))
        );
        let at = json!({"id":"1.20.1","launcher":{"name":"All the Mods 9","loaderVersion":{"type":"Forge","version":"47.2.20"}}});
        assert_eq!(
            parse_gdlauncher(&at),
            Some(("1.20.1".into(), "forge".into(), Some("47.2.20".into())))
        );
    }

    #[test]
    fn reads_modrinth_profile_json() {
        let prof = json!({"metadata":{"name":"Fabulously Optimized","game_version":"1.21.1","loader":"fabric","loader_version":"0.16.5"}});
        assert_eq!(
            parse_modrinth_profile(&prof),
            Some(("1.21.1".into(), "fabric".into(), Some("0.16.5".into()), Some("Fabulously Optimized".into())))
        );
    }

    #[test]
    fn parses_tlauncher_and_official_version_ids() {
        assert_eq!(
            parse_profile_version_id("fabric-loader-0.15.11-1.20.1"),
            ("1.20.1".into(), "fabric".into(), Some("0.15.11".into()))
        );
        assert_eq!(
            parse_profile_version_id("1.20.1-forge-47.2.0"),
            ("1.20.1".into(), "forge".into(), Some("47.2.0".into()))
        );
        assert_eq!(
            parse_profile_version_id("neoforge-21.1.80"),
            ("1.21.1".into(), "neoforge".into(), Some("21.1.80".into()))
        );
        assert_eq!(
            parse_profile_version_id("ForgeOptiFine 1.16.5"),
            ("1.16.5".into(), "forge".into(), None)
        );
    }

    #[test]
    fn neoforge_and_quilt_map_to_known_loaders() {
        let pack = json!({"components":[{"uid":"net.minecraft","version":"1.21.1"},{"uid":"net.neoforged","version":"21.1.80"}]});
        assert_eq!(
            parse_mmc_pack(&pack),
            Some(("1.21.1".into(), "neoforge".into(), Some("21.1.80".into())))
        );
        let quilt = json!({"components":[{"uid":"net.minecraft","version":"1.20.4"},{"uid":"org.quiltmc.quilt-loader","version":"0.23.1"}]});
        assert_eq!(
            parse_mmc_pack(&quilt),
            Some(("1.20.4".into(), "quilt".into(), Some("0.23.1".into())))
        );
    }
}
