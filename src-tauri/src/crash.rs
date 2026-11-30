use crate::{store::{Store,err,Result}};
use serde_json::{json,Value};
use std::path::PathBuf;
// Анализатор крашей: правила во встроенном наборе + необязательный crash-rules.json в корне данных,
// чтобы пополнять причины без перекомпиляции. Низкая уверенность → честное Unknown.
#[derive(Clone,serde::Serialize)]
#[serde(rename_all="camelCase")]
pub struct CrashFix{pub title:String,pub action:String,#[serde(skip_serializing_if="Option::is_none")]pub setting_key:Option<String>,#[serde(skip_serializing_if="Option::is_none")]pub setting_value:Option<String>}
#[derive(Clone,serde::Serialize)]
#[serde(rename_all="camelCase")]
pub struct CrashAnalysis{pub cause_code:String,pub summary:String,pub details:String,pub fixes:Vec<CrashFix>,pub confidence:f32,pub report_file:String}
fn builtin_rules()->Vec<(&'static str,&'static str,&'static str,Vec<CrashFix>,f32)>{
 vec![
  ("OutOfMemoryError","OutOfMemory","Игра остановилась из-за нехватки памяти: Java-куча исчерпана.",
   vec![CrashFix{title:"Увеличить память сборки".into(),action:"Откройте «Настройки сборки» и поднимите объём памяти; затем запустите игру снова.".into(),setting_key:None,setting_value:None}],0.9),
  ("UnsupportedClassVersionError","UnsupportedJava","Часть файлов требует другую версию Java, чем та, что запускала игру.",
   vec![CrashFix{title:"Проверить сборку".into(),action:"Выполните «Проверить сборку»: Lumos скачает подходящую Java автоматически.".into(),setting_key:None,setting_value:None}],0.85),
  ("missing or unsupported mandatory dependencies","MissingDependency","Загрузчик сообщил об отсутствующей обязательной зависимости мода.",
   vec![CrashFix{title:"Открыть каталог сборки".into(),action:"Установите недостающий мод из каталога (часто это Fabric API).".into(),setting_key:None,setting_value:None}],0.9),
  ("Mod Loading Error","ModLoadError","Один из модов упал при инициализации загрузчика.",
   vec![CrashFix{title:"Включить бисекцию модов".into(),action:"Отключите половину модов в папке mods и запустите игру, чтобы найти виновника.".into(),setting_key:None,setting_value:None}],0.7),
  ("GLFW error","Graphics","Игра не смогла инициализировать графику (GLFW/OpenGL).",
   vec![CrashFix{title:"Отключить шейдеры".into(),action:"Уберите шейдерпаки из папки shaderpacks и обновите драйвер видеокарты.".into(),setting_key:None,setting_value:None}],0.7),
  ("AccessDeniedException","AccessDenied","Файл сборки заблокирован другой программой или нет прав доступа.",
   vec![CrashFix{title:"Закрыть программы и повторить".into(),action:"Закройте Minecraft, антивирусные сканы и редакторы файлов сборки, затем запустите снова.".into(),setting_key:None,setting_value:None}],0.8),
  ("Java was launched with a different system","LaunchConfig","Java сообщила о несовместимых аргументах или окружении запуска.",
   vec![CrashFix{title:"Вернуть автоподбор памяти".into(),action:"Сбросьте ручные настройки памяти и аргументов сборки.".into(),setting_key:Some("memory".into()),setting_value:Some(String::new())}],0.6),
 ]
}
fn user_rules(s:&Store)->Vec<(String,String,String,Vec<CrashFix>,f32)>{
 let path:PathBuf=s.root.join("crash-rules.json");
 let Ok(text)=std::fs::read_to_string(path) else{return vec![]};
 let Ok(value)=serde_json::from_str::<Value>(&text) else{return vec![]};
 value.as_array().map(|items|items.iter().filter_map(|item|Some((
  item["pattern"].as_str()?.to_string(),
  item["code"].as_str()?.to_string(),
  item["summary"].as_str()?.to_string(),
  item["fixes"].as_array().map(|fs|fs.iter().filter_map(|f|Some(CrashFix{title:f["title"].as_str()?.into(),action:f["action"].as_str()?.into(),setting_key:f["settingKey"].as_str().map(str::to_string),setting_value:f["settingValue"].as_str().map(str::to_string)})).collect()).unwrap_or_default(),
  item["confidence"].as_f64().unwrap_or(0.6) as f32,
 ))).collect()).unwrap_or_default()
}
#[tauri::command]
pub async fn analyze_crash(s:tauri::State<'_,Store>,id:String)->Result<CrashAnalysis>{
 safe_read(&s,&id).await
}
async fn safe_read(s:&Store,id:&str)->Result<CrashAnalysis>{
 s.instance(id)?;
 let folder=s.folder(id)?.join("crash-reports");
 let mut latest:Option<(std::time::SystemTime,PathBuf)>=None;
 if let Ok(entries)=std::fs::read_dir(&folder){
  for entry in entries.flatten(){
   let path=entry.path();
   if path.extension().and_then(|e|e.to_str())==Some("txt"){
    let modified=entry.metadata().and_then(|m|m.modified()).unwrap_or(std::time::SystemTime::UNIX_EPOCH);
    if latest.as_ref().map(|(t,_)|modified>*t).unwrap_or(true){latest=Some((modified,path));}
   }
  }
 }
 let Some((_,path))=latest else{return Ok(CrashAnalysis{cause_code:"NoReports".into(),summary:"Краш-отчётов пока нет".into(),details:"В папке сборки нет файлов crash-reports/*.txt. Если игра падает, отчёт появится там после сбоя.".into(),fixes:vec![],confidence:1.0,report_file:String::new()})};
 let text=tokio::fs::read_to_string(&path).await.map_err(err)?;
 let mut best:Option<CrashAnalysis>=None;
 let user=user_rules(s).into_iter().map(|(p,c,s2,f,cn)|(p,c,s2,f,cn));
 let built=builtin_rules().into_iter().map(|(p,c,s2,f,cn)|(p.to_string(),c.to_string(),s2.to_string(),f,cn));
 for (pattern,code,summary,fixes,confidence) in user.chain(built){
  if text.contains(pattern.as_str()){
   let excerpt:String=text.lines().filter(|l|l.contains(&pattern)).next().unwrap_or("").chars().take(400).collect();
   best=Some(CrashAnalysis{cause_code:code,summary,details:excerpt,fixes,confidence,report_file:path.file_name().unwrap_or_default().to_string_lossy().to_string()});
   break;
  }
 }
 if let Some(analysis)=best{return Ok(analysis)}
 let stack:String=text.lines().skip(3).take(24).collect::<Vec<_>>().join("\n").chars().take(1800).collect();
 Ok(CrashAnalysis{cause_code:"Unknown".into(),summary:"Не удалось определить причину".into(),details:format!("Явных совпадений с правилами нет. Верхняя часть стека:\n{stack}"),fixes:vec![CrashFix{title:"Бисекция модов".into(),action:"Отключите половину модов и запустите игру; повторяйте, пока виновник не найдется.".into(),setting_key:None,setting_value:None}],confidence:0.2,report_file:path.file_name().unwrap_or_default().to_string_lossy().to_string()})
}
#[tauri::command]
pub async fn playtime_stats(s:tauri::State<'_,Store>,id:Option<String>)->Result<Value>{
 let db=s.conn()?;
 let rows:Vec<(i64,i64)>={let mut q=db.prepare("SELECT ended_at,seconds FROM play_sessions WHERE (?1 IS NULL OR instance_id=?1) ORDER BY ended_at").map_err(err)?;let data=q.query_map(rusqlite::params![id],|r|Ok((r.get(0)?,r.get(1)?))).map_err(err)?.collect::<std::result::Result<Vec<_>,_>>().map_err(err)?;data};
 let mut total=0i64;let mut sessions=0i64;
 let mut cells:Vec<(usize,usize,i64)>=Vec::new();
 for (ended,seconds) in &rows{
  total+=seconds;sessions+=1;
  let days=((ended/1000)/86400) as i64;
  let dow=((days+3)%7) as usize; // 0=Пн (эпоха 1970-01-01 = четверг)
  let week=(days/7) as usize;
  cells.push((dow,week,*seconds));
 }
 let min_week=cells.iter().map(|c|c.1).min().unwrap_or(0);
 let mut matrix=[[0i64;26];7];let mut week_totals=[0i64;26];
 for (dow,week,seconds) in cells{let w=(week-min_week).clamp(0,25);matrix[dow][w]+=seconds;week_totals[w]+=seconds;}
 let max_cell=matrix.iter().flatten().copied().fold(1,i64::max);
 let heatmap:Vec<Vec<f32>>=matrix.iter().map(|row|row.iter().map(|v|*v as f32/max_cell as f32).collect()).collect();
 let spark:Vec<f32>=week_totals.iter().map(|v|*v as f32).collect();
 Ok(json!({"totalSeconds":total,"sessions":sessions,"weeks":min_week,"heatmap":heatmap,"weekly":spark,"maxWeek":week_totals.iter().copied().fold(1,i64::max)}))
}
pub fn redact_sensitive_log(raw:&str)->String{
 let mut cleaned=raw.to_string();
 if let Ok(user)=std::env::var("USERNAME"){
  if !user.is_empty(){
   cleaned=cleaned.replace(&format!("C:\\Users\\{user}"), "C:\\Users\\<USER>");
   cleaned=cleaned.replace(&format!("C:/Users/{user}"), "C:/Users/<USER>");
  }
 }
 cleaned.lines().map(|line|{
  if line.contains("--accessToken"){
   line.split("--accessToken").next().unwrap_or(line).to_string()+"--accessToken <REDACTED>"
  }else if line.contains("(Session ID is "){
   line.split("(Session ID is ").next().unwrap_or(line).to_string()+"(Session ID is <REDACTED>)"
  }else{line.to_string()}
 }).collect::<Vec<_>>().join("\n")
}
#[tauri::command]
pub async fn upload_mclogs(s:tauri::State<'_,Store>,content:String)->Result<Value>{
 let trimmed=content.trim();
 if trimmed.is_empty(){return Err("Лог пуст".into());}
 let redacted=redact_sensitive_log(trimmed);
 let truncated:String=redacted.chars().rev().take(120_000).collect::<String>().chars().rev().collect();
 let res:Value=s.client.post("https://api.mclo.gs/1/log")
  .form(&[("content",truncated)])
  .timeout(std::time::Duration::from_secs(15))
  .send().await.map_err(err)?
  .error_for_status().map_err(err)?
  .json().await.map_err(err)?;
 if res["success"]!=true{
  return Err(res["error"].as_str().unwrap_or("Сервис mclo.gs отклонил лог").to_string());
 }
 Ok(json!({"id":res["id"],"url":res["url"],"raw":res["raw"]}))
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn builtin_rules_have_unique_codes(){
  let codes:std::collections::HashSet<_>=builtin_rules().into_iter().map(|(_,code,_,_,_)|code).collect();
  assert_eq!(codes.len(),builtin_rules().len());
  assert!(builtin_rules().iter().all(|(_,_,summary,fixes,_)|!summary.is_empty()&&fixes.iter().all(|f|!f.action.is_empty())));
 }
 #[test]fn redacts_sensitive_paths_and_tokens(){
  let sample="Setting user: Player\n(Session ID is token:abc123:def)\njava --accessToken secret_jwt_value --version 1.21.4";
  let cleaned=redact_sensitive_log(sample);
  assert!(!cleaned.contains("abc123"));
  assert!(!cleaned.contains("secret_jwt_value"));
  assert!(cleaned.contains("<REDACTED>"));
 }
}
