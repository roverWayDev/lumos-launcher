use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{path::{Path, PathBuf}, sync::{Mutex, atomic::{AtomicBool, Ordering}}, collections::{HashMap,HashSet}};

pub type Result<T> = std::result::Result<T, String>;
pub struct Store {
    pub root: PathBuf,
    pub db: Mutex<Connection>,
    pub client: reqwest::Client,
    pub cancel: AtomicBool,
    pub busy: AtomicBool,
    pub logs: Mutex<Vec<String>>,
    pub running: Mutex<HashSet<String>>,
    pub running_pids: Mutex<HashMap<String, u32>>,
    pub user_killed: Mutex<HashSet<String>>,
    pub verified_java: Mutex<HashSet<PathBuf>>,
    pub task: Mutex<Option<Value>>,
}
#[derive(Clone, Serialize, Deserialize, Debug)]
#[serde(rename_all="camelCase")]
pub struct Instance { pub id: String, pub name: String, pub version: String, pub loader: String, pub installed: bool, pub created: String, pub last_played: Option<String> }
#[derive(Serialize, Deserialize)]
#[serde(rename_all="camelCase")]
pub struct Profile { pub id: String, pub nickname: String, pub kind: String, pub mc_uuid: Option<String> }
pub fn err(e: impl std::fmt::Display) -> String { e.to_string() }

fn migrate(db: &mut Connection, root: &Path, existing: bool) -> Result<()> {
    const CURRENT: u32 = 4;
    let version: u32 = db.pragma_query_value(None, "user_version", |row| row.get(0)).map_err(err)?;
    if version > CURRENT {
        return Err(format!("База данных версии {version} создана более новой версией Lumos."));
    }
    if version == CURRENT {
        return Ok(());
    }
    if existing {
        let backup = root.join("backups").join(format!("database-v{version}-{}.sqlite3", uuid::Uuid::new_v4()));
        db.execute("VACUUM INTO ?1", [backup.to_str().ok_or("Некорректный путь к резервной копии")?])
            .map_err(|e| format!("Не удалось сохранить копию базы перед обновлением: {e}"))?;
        std::fs::File::options().write(true).open(&backup).and_then(|file| file.sync_all()).map_err(err)?;
    }
    let tx = db.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate).map_err(err)?;
    let current: u32 = tx.pragma_query_value(None, "user_version", |row| row.get(0)).map_err(err)?;
    if current > CURRENT { return Err("Версия базы изменилась во время обновления".into()); }
    if current == 0 { tx.execute_batch("CREATE TABLE IF NOT EXISTS instances(id TEXT PRIMARY KEY,name TEXT NOT NULL,version TEXT NOT NULL,loader TEXT NOT NULL,installed INTEGER NOT NULL DEFAULT 0,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,last_played TEXT);
            CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS profiles(id TEXT PRIMARY KEY,nickname TEXT NOT NULL UNIQUE);
            CREATE TABLE IF NOT EXISTS content(instance_id TEXT NOT NULL,project_id TEXT NOT NULL,version_id TEXT NOT NULL,filename TEXT NOT NULL,sha512 TEXT NOT NULL,PRIMARY KEY(instance_id,project_id),FOREIGN KEY(instance_id) REFERENCES instances(id) ON DELETE CASCADE);
            PRAGMA user_version=1;").map_err(err)?;
    }
    if current < 2 {
        tx.execute_batch("CREATE TABLE IF NOT EXISTS project_cache(id TEXT PRIMARY KEY,json TEXT NOT NULL); PRAGMA user_version=2;").map_err(err)?;
    }
    if current < 3 {
        tx.execute_batch("CREATE TABLE IF NOT EXISTS play_sessions(instance_id TEXT NOT NULL,started_at INTEGER NOT NULL,ended_at INTEGER NOT NULL,seconds INTEGER NOT NULL);
            CREATE INDEX IF NOT EXISTS play_sessions_instance ON play_sessions(instance_id,ended_at); PRAGMA user_version=3;").map_err(err)?;
    }
    if current < 4 {
        let has_kind: bool = tx.prepare("PRAGMA table_info(profiles)").map_err(err)?.query_map([], |r| r.get::<_, String>(1)).map_err(err)?.any(|c| c.ok().as_deref() == Some("kind"));
        if !has_kind {
            tx.execute_batch("ALTER TABLE profiles ADD COLUMN kind TEXT NOT NULL DEFAULT 'local';").map_err(err)?;
        }
        let has_uuid: bool = tx.prepare("PRAGMA table_info(profiles)").map_err(err)?.query_map([], |r| r.get::<_, String>(1)).map_err(err)?.any(|c| c.ok().as_deref() == Some("mc_uuid"));
        if !has_uuid {
            tx.execute_batch("ALTER TABLE profiles ADD COLUMN mc_uuid TEXT;").map_err(err)?;
        }
        tx.execute_batch("PRAGMA user_version=4;").map_err(err)?;
    }
    tx.commit().map_err(err)
}

impl Store {
    pub fn new(root: PathBuf) -> Result<Self> {
        std::fs::create_dir_all(&root).map_err(err)?;
        for folder in ["instances", "cache", "skins", "backups", "logs"] { std::fs::create_dir_all(root.join(folder)).map_err(err)?; }
        let database = root.join("lumos.sqlite3");
        let existing = database.try_exists().map_err(err)?;
        let mut db = Connection::open(database).map_err(err)?;
        migrate(&mut db, &root, existing)?;
        db.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;").map_err(err)?;
        let log_path=root.join("logs/lumos.log");
        let history=std::fs::read_to_string(&log_path).unwrap_or_default().lines().rev().take(1000).map(str::to_string).collect::<Vec<_>>().into_iter().rev().collect();
        Ok(Self { root, db:Mutex::new(db), client:reqwest::Client::builder().redirect(crate::network::redirects()).user_agent("LumosLauncher/0.2.0 (desktop Minecraft launcher)").connect_timeout(std::time::Duration::from_secs(15)).timeout(std::time::Duration::from_secs(180)).build().map_err(err)?, cancel:AtomicBool::new(false),busy:AtomicBool::new(false),logs:Mutex::new(history),running:Mutex::new(HashSet::new()),running_pids:Mutex::new(HashMap::new()),user_killed:Mutex::new(HashSet::new()),verified_java:Mutex::new(HashSet::new()),task:Mutex::new(None) })
    }
    pub fn conn(&self) -> Result<std::sync::MutexGuard<'_,Connection>> { self.db.lock().map_err(err) }
    pub fn instance(&self, id:&str) -> Result<Instance> { self.instances()?.into_iter().find(|i|i.id==id).ok_or("Сборка не найдена".into()) }
    pub fn instances(&self) -> Result<Vec<Instance>> {
        let db=self.conn()?;
        let mut q=db.prepare("SELECT id,name,version,loader,installed,created,last_played FROM instances ORDER BY created DESC,rowid DESC").map_err(err)?;
        let rows=q.query_map([], |r| Ok(Instance{id:r.get(0)?,name:r.get(1)?,version:r.get(2)?,loader:r.get(3)?,installed:r.get(4)?,created:r.get(5)?,last_played:r.get(6)?})).map_err(err)?;
        rows.collect::<std::result::Result<Vec<_>,_>>().map_err(err)
    }
    pub fn setting(&self,key:&str)->Option<String> { self.conn().ok()?.query_row("SELECT value FROM settings WHERE key=?",[key],|r|r.get(0)).ok() }
    pub fn folder(&self,id:&str)->Result<PathBuf> { uuid::Uuid::parse_str(id).map_err(|_|"Некорректный идентификатор сборки")?; Ok(self.root.join("instances").join(id)) }
    pub fn check_cancel(&self)->Result<()> { if self.cancel.load(Ordering::Relaxed) { Err("Операция отменена. Проверенные файлы сохранены в кеше.".into()) } else { Ok(()) } }
}
pub fn safe_name(name:&str)->Result<&str> {
    let stem = name.split('.').next().unwrap_or("").trim_end().to_ascii_uppercase();
    let device = matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$")
        || stem.strip_prefix("COM").or_else(|| stem.strip_prefix("LPT"))
            .is_some_and(|suffix| matches!(suffix, "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "¹" | "²" | "³"));
    if name.is_empty() || name.len() > 200 || name.ends_with(['.', ' ']) || device
        || name.chars().any(|c| c.is_control() || "/\\:<>|\"?*".contains(c)) {
        return Err("Недопустимое имя файла".into());
    }
    Ok(name)
}
#[tauri::command]
pub fn snapshot(state:tauri::State<Store>)->Result<Value> {
    let instances=state.instances()?;
    let db=state.conn()?;
    let mut q=db.prepare("SELECT key,value FROM settings").map_err(err)?;
    let settings=q.query_map([],|r|Ok((r.get::<_,String>(0)?,r.get::<_,String>(1)?))).map_err(err)?.collect::<std::result::Result<HashMap<_,_>,_>>().map_err(err)?;
    let mut q=db.prepare("SELECT id,nickname,kind,mc_uuid FROM profiles ORDER BY rowid").map_err(err)?;
    let profiles=q.query_map([],|r|Ok(Profile{id:r.get(0)?,nickname:r.get(1)?,kind:r.get(2)?,mc_uuid:r.get(3)?})).map_err(err)?.collect::<std::result::Result<Vec<_>,_>>().map_err(err)?;
    Ok(json!({"instances":instances,"settings":settings,"profiles":profiles,"dataPath":state.root.to_string_lossy(),"busy":state.busy.load(Ordering::Relaxed),"runningIds":state.running.lock().map_err(err)?.iter().cloned().collect::<Vec<_>>(),"task":state.task.lock().map_err(err)?.clone()}))
}
fn validate_setting(key:&str,value:&str)->Result<()> {
    if !(key.starts_with("autoWorldBackup:") || key.starts_with("skinModel:") || key.starts_with("instanceIcon:") || key.starts_with("instanceIconManual:") || key.starts_with("instanceCover:") || key.starts_with("instanceBannerAscii:") || key.starts_with("instanceBannerColor:") || key.starts_with("memory:") || key.starts_with("loaderVersion:") || key.starts_with("javaPath:") || key.starts_with("jvmPreset:") || key.starts_with("jvmArgs:") || ["autoInstanceIcons","accent","motion","compact","compactLaunch","lang","savedServers","pinnedInstances","offlineMode","gameWidth","gameHeight","gameFullscreen","memory","javaPath","selectedInstance","selectedProfile","wallpaper","scale","scene","particles","lumosMode","themeMode","font","radius","density","navPosition","navWidth","navLabels","visualTheme","navigationRevision","backgroundImage","backgroundBlur","backgroundOpacity","backgroundDim","backgroundFit","diagnosticMode","buttonShape","buttonColor","canvasColor","panelOpacity","panelBlur","surfaceStyle","motionLevel","overlayBlur","closeToTray","sleepOnLaunch","autoUpdate","startupAnimation","socialUrl","socialKey","msClientId"].contains(&key)) || value.len()>2048 { return Err("Недопустимая настройка".into()); }
    if key=="socialUrl"&&!value.is_empty(){let url=reqwest::Url::parse(value).map_err(|_|"Некорректный адрес Supabase")?;let host=url.host_str().unwrap_or("");if url.scheme()!="https"||!host.ends_with(".supabase.co")||host.trim_end_matches(".supabase.co").contains('.')||!url.username().is_empty()||url.password().is_some()||url.port().is_some()||url.query().is_some()||url.fragment().is_some()||url.path()!="/"{return Err("Нужен HTTPS-адрес проекта Supabase".into())}}
    if key=="socialKey"&&!value.is_empty()&&!value.starts_with("sb_publishable_"){use base64::Engine;let payload=value.split('.').nth(1).and_then(|part|base64::engine::general_purpose::URL_SAFE_NO_PAD.decode(part).ok()).and_then(|bytes|serde_json::from_slice::<Value>(&bytes).ok());if payload.as_ref().and_then(|p|p["role"].as_str())!=Some("anon"){return Err("Разрешён только публичный publishable/anon key. Секретный ключ не нужен.".into())}}
    let range=match key{"scale"=>Some((85,120)),"radius"=>Some((0,18)),"navWidth"=>Some((180,260)),"panelOpacity"=>Some((40,100)),"panelBlur"=>Some((0,30)),"overlayBlur"=>Some((0,12)),"backgroundBlur"=>Some((0,24)),"backgroundOpacity"=>Some((0,60)),"backgroundDim"=>Some((0,85)),"gameWidth"=>Some((320,7680)),"gameHeight"=>Some((240,4320)),"memory"=>Some((1024,32768)),_ if key.starts_with("memory:")=>Some((1024,32768)),_=>None};
    if let Some((min,max))=range{if !value.is_empty()||!matches!(key,"gameWidth"|"gameHeight"){let number=value.parse::<u32>().map_err(|_|"Настройка должна быть числом")?;if number<min||number>max{return Err(format!("Допустимое значение: от {min} до {max}"));}}}
    if ["accent","buttonColor","canvasColor"].contains(&key)&&!value.is_empty()&&(value.len()!=7||!value.starts_with('#')||!value[1..].chars().all(|c|c.is_ascii_hexdigit())){return Err("Цвет должен иметь формат #RRGGBB".into());}
    let choices:Option<&[&str]>=match key{"autoInstanceIcons"|"closeToTray"|"sleepOnLaunch"|"autoUpdate"|"startupAnimation"|"compactLaunch"|"offlineMode"|"gameFullscreen"=>Some(&["on","off"]),"lang"=>Some(&["auto","ru","en"]),"surfaceStyle"=>Some(&["matte","glass"]),"motionLevel"=>Some(&["calm","expressive"]),"themeMode"=>Some(&["dark","deep","light"]),"font"=>Some(&["Segoe UI","Segoe UI Variable","Inter, Segoe UI Variable, sans-serif","JetBrains Mono, Cascadia Code, Consolas, monospace","Minecraft, Cascadia Mono, Consolas, monospace","Cascadia Mono, Consolas, monospace","Trebuchet MS","Georgia, serif","Tahoma","Arial"]),"density"=>Some(&["comfortable","compact"]),"buttonShape"=>Some(&["stepped","rounded","square"]),"navPosition"=>Some(&["left","right"]),"backgroundFit"=>Some(&["cover","contain"]),_ if key.starts_with("jvmPreset:")=>Some(&["default","aikar","zgc","shenandoah"]),_=>None};
    if choices.map(|c|!c.contains(&value)).unwrap_or(false){return Err("Недопустимый вариант настройки".into());}
    Ok(())
}
#[tauri::command]
pub fn save_setting(state:tauri::State<Store>,key:String,value:String)->Result<()> {
    if let Some(id) = key.strip_prefix("autoWorldBackup:") {
        state.instance(id)?;
        if !["on", "off"].contains(&value.as_str()) { return Err("Недопустимая настройка копирования".into()); }
    }
    validate_setting(&key,&value)?;
    state.conn()?.execute("INSERT INTO settings(key,value) VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=excluded.value",params![key,value]).map_err(err)?; Ok(())
}
// ASCII-эффекты: одна структура с значениями по умолчанию, чтобы старые конфиги не ломались.
#[derive(Clone,serde::Serialize,serde::Deserialize,PartialEq,Debug)]
#[serde(default,rename_all="camelCase")]
pub struct AsciiSettings{pub enabled:bool,pub density:f32,pub speed:f32,pub fps:u8,pub charset:AsciiCharset,pub only_when_focused:bool,pub scene:Option<String>}
#[derive(Clone,serde::Serialize,serde::Deserialize,PartialEq,Debug)]
#[serde(rename_all="lowercase")]
pub enum AsciiCharset{Dots,Blocks,Minimal}
impl Default for AsciiCharset{fn default()->Self{Self::Dots}}
impl Default for AsciiSettings{fn default()->Self{Self{enabled:true,density:0.6,speed:1.0,fps:30,charset:AsciiCharset::default(),only_when_focused:true,scene:None}}}
fn clamp_ascii_settings(mut v:AsciiSettings)->AsciiSettings{
    v.density=v.density.clamp(0.1,1.0);
    v.speed=v.speed.clamp(0.25,2.0);
    if ![10,15,30,45,60].contains(&v.fps){v.fps=30;}
    if let Some(scene)=&v.scene{if scene.is_empty()||scene.len()>64{v.scene=None;}}
    v
}
#[tauri::command]
pub fn ascii_settings_get(state:tauri::State<Store>)->AsciiSettings{
    state.setting("asciiSettings").and_then(|raw|serde_json::from_str(&raw).ok()).unwrap_or_default()
}
#[tauri::command]
pub fn ascii_settings_set(state:tauri::State<Store>,settings:AsciiSettings)->Result<AsciiSettings>{
    let clamped=clamp_ascii_settings(settings);
    let json=serde_json::to_string(&clamped).map_err(err)?;
    state.conn()?.execute("INSERT INTO settings(key,value) VALUES('asciiSettings',?1) ON CONFLICT(key) DO UPDATE SET value=excluded.value",params![json]).map_err(err)?;
    Ok(clamped)
}
#[tauri::command]
pub fn create_instance(state:tauri::State<Store>,name:String,version:String,loader:String,loader_version:Option<String>)->Result<Instance> {
    let name=name.trim(); if name.is_empty() || name.chars().count()>80 { return Err("Название должно содержать от 1 до 80 символов".into()); }
    if !["vanilla","fabric","quilt","forge","neoforge"].contains(&loader.as_str()) {return Err("Этот загрузчик пока не поддерживается".into());}
    if version.len()>80 || safe_name(&version).is_err() { return Err("Некорректная версия Minecraft".into()); }
    if let Some(v) = &loader_version { safe_name(v)?; }
    let id=uuid::Uuid::new_v4().to_string(); let folder=state.folder(&id)?;
    std::fs::create_dir_all(&folder).map_err(err)?;
    let result = (|| -> Result<()> {
        let mut db = state.conn()?;
        let tx = db.transaction().map_err(err)?;
        tx.execute("INSERT INTO instances(id,name,version,loader) VALUES(?1,?2,?3,?4)",params![id,name,version,loader]).map_err(err)?;
        if let Some(v) = loader_version {
            tx.execute("INSERT INTO settings(key,value) VALUES(?1,?2)",params![format!("loaderVersion:{id}"),v]).map_err(err)?;
        }
        tx.commit().map_err(err)
    })();
    if let Err(e) = result {
        let _ = std::fs::remove_dir(&folder);
        return Err(e);
    }
    state.instance(&id)
}
#[tauri::command]
pub fn rename_instance(state:tauri::State<Store>,id:String,name:String)->Result<()> {
    let name=name.trim(); if name.is_empty() || name.chars().count()>80 {return Err("Введите название от 1 до 80 символов".into());}
    state.instance(&id)?; state.conn()?.execute("UPDATE instances SET name=? WHERE id=?",params![name,id]).map_err(err)?;Ok(())
}
#[tauri::command]
pub fn delete_instance(state:tauri::State<Store>,id:String)->Result<()> {
    let _busy = crate::network::Busy::acquire(&state)?;
    if state.running.lock().map_err(err)?.contains(&id){return Err("Сначала закройте Minecraft этой сборки, затем повторите удаление. Миры останутся в резервной папке.".into());}
    state.instance(&id)?;
    // User worlds are retained in a recoverable directory, never recursively deleted.
    let folder=state.folder(&id)?;
    let backup=state.root.join("backups").join(format!("removed-{}-{}",id,uuid::Uuid::new_v4()));
    let mut db=state.conn()?;let tx=db.transaction().map_err(err)?;
    let moved=folder.exists();if moved{std::fs::rename(&folder,&backup).map_err(|e|if e.raw_os_error()==Some(5)||e.raw_os_error()==Some(32){"Папка сборки занята игрой или другой программой. Закройте Minecraft и открытые файлы сборки, затем повторите удаление.".to_string()}else{err(e)})?;}
    let result=tx.execute("DELETE FROM instances WHERE id=?",[&id]).and_then(|_|tx.commit());
    if let Err(e)=result{if moved{let _=std::fs::rename(&backup,&folder);}return Err(err(e));}Ok(())
}
#[tauri::command]
pub fn add_profile(state:tauri::State<Store>,nickname:String)->Result<()> {
    if !(3..=16).contains(&nickname.len()) || !nickname.chars().all(|c|c.is_ascii_alphanumeric()||c=='_') {return Err("Ник: 3–16 латинских букв, цифр или символов _".into());}
    state.conn()?.execute("INSERT INTO profiles(id,nickname) VALUES(?1,?2)",params![uuid::Uuid::new_v4().to_string(),nickname]).map_err(|_|"Этот ник уже добавлен".to_string())?;Ok(())
}
#[tauri::command]
pub fn open_folder(state:tauri::State<Store>,id:Option<String>)->Result<()> {
    let path=if let Some(id)=id {state.instance(&id)?;state.folder(&id)?} else {state.root.clone()};
    std::process::Command::new("explorer.exe").arg(path).spawn().map_err(err)?;Ok(())
}
pub fn inside(path: &Path) -> bool {
    use std::path::Component;
    !path.as_os_str().is_empty() && path.components().all(|component| match component {
        Component::Normal(name) => name.to_str().is_some_and(|name| safe_name(name).is_ok()),
        _ => false,
    })
}
#[cfg(test)]
mod tests { use super::*;
    #[test]
    fn migration_preserves_wal_data_in_backup() {
        let root = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
        std::fs::create_dir_all(root.join("backups")).unwrap();
        let mut db = Connection::open(root.join("lumos.sqlite3")).unwrap();
        db.execute_batch("PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0;
            CREATE TABLE profiles(id TEXT PRIMARY KEY,nickname TEXT NOT NULL UNIQUE);
            INSERT INTO profiles VALUES('old','Player');").unwrap();
        migrate(&mut db, &root, true).unwrap();
        migrate(&mut db, &root, true).unwrap();
        assert_eq!(db.pragma_query_value(None, "user_version", |r| r.get::<_, u32>(0)).unwrap(), 4);
        let files = std::fs::read_dir(root.join("backups")).unwrap().collect::<Vec<_>>();
        assert_eq!(files.len(), 1);
        let copy = Connection::open(files.into_iter().next().unwrap().unwrap().path()).unwrap();
        assert_eq!(copy.pragma_query_value(None, "user_version", |r| r.get::<_, u32>(0)).unwrap(), 0);
        assert_eq!(copy.query_row("SELECT nickname FROM profiles WHERE id='old'", [], |r| r.get::<_, String>(0)).unwrap(), "Player");
        drop(copy);
        drop(db);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn migration_refuses_newer_database() {
        let mut db = Connection::open_in_memory().unwrap();
        db.pragma_update(None, "user_version", 99).unwrap();
        assert!(migrate(&mut db, Path::new("."), false).is_err());
        assert_eq!(db.pragma_query_value(None, "user_version", |r| r.get::<_, u32>(0)).unwrap(), 99);
    }
    #[test] fn blocks_unsafe_names(){for n in ["../evil","x\\a","C:bad","..","file.","NUL.jar","Com¹.zip","aux .txt","test?.jar","bad\0name"]{assert!(safe_name(n).is_err(), "{n:?}");}assert!(safe_name("sodium-1.0.jar").is_ok());}
    #[test] fn database_persists(){let p=std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());{let s=Store::new(p.clone()).unwrap();s.conn().unwrap().execute("INSERT INTO profiles(id,nickname) VALUES('id','Player')",[]).unwrap();}let s=Store::new(p.clone()).unwrap();assert_eq!(s.conn().unwrap().query_row("SELECT nickname FROM profiles",[],|r|r.get::<_,String>(0)).unwrap(),"Player");drop(s);std::fs::remove_dir_all(p).unwrap();}
    #[test] fn archive_paths(){assert!(inside(Path::new("assets/test.png")));assert!(!inside(Path::new("../outside")));assert!(!inside(Path::new("C:\\Windows\\bad")));assert!(!inside(Path::new("mods/normal.jar:stream")));assert!(!inside(Path::new("mods/NUL.jar")));}
}



#[cfg(test)]
mod appearance_tests {
 use super::validate_setting;
 #[test]
 fn effect_settings_validate_materials_and_ranges(){
  for (key,value) in [("closeToTray","on"),("startupAnimation","off"),("surfaceStyle","glass"),("surfaceStyle","matte"),("motionLevel","expressive"),("motionLevel","calm"),("panelOpacity","78"),("panelBlur","30"),("overlayBlur","12")] {assert!(validate_setting(key,value).is_ok(),"{key}={value}");}
  for (key,value) in [("surfaceStyle","unknown"),("motionLevel","fast"),("panelOpacity","39"),("panelBlur","31"),("overlayBlur","13"),("overlayBlur","-1")] {assert!(validate_setting(key,value).is_err(),"{key}={value}");}
 }
 #[test]
 fn ascii_settings_clamp_out_of_range_values(){
  use super::{clamp_ascii_settings,AsciiSettings,AsciiCharset};
  let raw=r#"{"enabled":true,"density":9.0,"speed":0.01,"fps":90,"charset":"blocks","only_when_focused":false,"scene":""}"#;
  let parsed:AsciiSettings=serde_json::from_str(raw).unwrap();
  let clamped=clamp_ascii_settings(parsed);
  assert_eq!((clamped.density,clamped.speed,clamped.fps),(1.0,0.25,30));
  assert_eq!(clamped.scene,None);
  assert_eq!(clamped.charset,AsciiCharset::Blocks);
  // Старые конфиги без новых полей получают значения по умолчанию.
  let legacy:AsciiSettings=serde_json::from_str("{}").unwrap();
  assert!(legacy.enabled&&legacy.only_when_focused);
  assert_eq!(legacy.fps,30);
 }
}
