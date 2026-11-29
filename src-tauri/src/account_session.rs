use crate::store::{err,Result,Store};
use sha2::{Digest,Sha256};
use std::io::Write;
fn key_path(root:&std::path::Path,key:&str)->Result<std::path::PathBuf>{
 if key.is_empty()||key.len()>200||!key.bytes().all(|b|b.is_ascii_alphanumeric()||b==b'-'||b==b'_'){return Err("Недопустимый ключ сессии".into())}
 Ok(root.join("account-cache").join(format!("{:x}.bin",Sha256::digest(key.as_bytes()))))
}
#[cfg(windows)]
fn protect(bytes:&[u8],decrypt:bool)->Result<Vec<u8>>{
 use windows_sys::Win32::{Foundation::LocalFree,Security::Cryptography::{CryptProtectData,CryptUnprotectData,CRYPT_INTEGER_BLOB,CRYPTPROTECT_UI_FORBIDDEN}};
 let input=CRYPT_INTEGER_BLOB{cbData:bytes.len() as u32,pbData:bytes.as_ptr() as *mut u8};let mut output=CRYPT_INTEGER_BLOB{cbData:0,pbData:std::ptr::null_mut()};
 let success=unsafe{if decrypt{CryptUnprotectData(&input,std::ptr::null_mut(),std::ptr::null(),std::ptr::null(),std::ptr::null(),CRYPTPROTECT_UI_FORBIDDEN,&mut output)}else{CryptProtectData(&input,std::ptr::null(),std::ptr::null(),std::ptr::null(),std::ptr::null(),CRYPTPROTECT_UI_FORBIDDEN,&mut output)}};
 if success==0{return Err("Windows не смогла открыть защищённую сессию. Войдите в аккаунт заново.".into())}
 let result=unsafe{std::slice::from_raw_parts(output.pbData,output.cbData as usize).to_vec()};unsafe{LocalFree(output.pbData as *mut core::ffi::c_void);};Ok(result)
}
#[cfg(not(windows))]
fn protect(_bytes:&[u8],_decrypt:bool)->Result<Vec<u8>>{Err("Защищённое хранение сессий доступно в Windows".into())}
pub fn read_secret(store:&Store,key:&str)->Result<Option<String>>{
 let path=key_path(&store.root,key)?;if !path.is_file(){return Ok(None)}
 let bytes=std::fs::read(path).map_err(err)?;if bytes.len()>131072{return Err("Повреждённый файл сессии".into())}
 let plain=protect(&bytes,true)?;Ok(Some(String::from_utf8(plain).map_err(err)?))
}
pub fn write_secret(store:&Store,key:&str,value:&str)->Result<()>{
 if value.len()>65536{return Err("Сессия слишком большая".into())}
 let path=key_path(&store.root,key)?;let encrypted=protect(value.as_bytes(),false)?;
 std::fs::create_dir_all(path.parent().unwrap()).map_err(err)?;
 let temp=path.with_extension(format!("{}.tmp",uuid::Uuid::new_v4()));
 let mut file=std::fs::File::options().write(true).create_new(true).open(&temp).map_err(err)?;
 file.write_all(&encrypted).map_err(err)?;file.sync_all().map_err(err)?;drop(file);
 std::fs::rename(&temp,path).map_err(err)
}
pub fn remove_secret(store:&Store,key:&str)->Result<()>{
 let path=key_path(&store.root,key)?;if path.exists(){std::fs::remove_file(path).map_err(err)?}Ok(())
}
#[tauri::command]
pub fn account_session_get(store:tauri::State<Store>,key:String)->Result<Option<String>>{read_secret(&store,&key)}
#[tauri::command]
pub fn account_session_set(store:tauri::State<Store>,key:String,value:String)->Result<()>{write_secret(&store,&key,&value)}
#[tauri::command]
pub fn account_session_remove(store:tauri::State<Store>,key:String)->Result<()>{remove_secret(&store,&key)}
#[cfg(test)]mod tests{use super::*;
 #[test]fn session_paths_stay_inside_cache(){assert!(key_path(std::path::Path::new("root"),"../secret").is_err());assert!(key_path(std::path::Path::new("root"),"sb-project-auth-token").unwrap().starts_with("root/account-cache"));}
 #[cfg(windows)]#[test]fn windows_session_round_trip(){let plain=b"test-token-not-a-real-credential";let ciphertext=protect(plain,false).unwrap();assert_ne!(ciphertext,plain);assert_eq!(protect(&ciphertext,true).unwrap(),plain);assert!(protect(b"corrupt",true).is_err());}
}
