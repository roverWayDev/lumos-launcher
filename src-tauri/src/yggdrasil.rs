use crate::{
    microsoft_auth::offline_uuid,
    network::download,
    store::{err, safe_name, Result, Store},
};
use base64::Engine;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock},
};
use tokio::{
    io::{AsyncBufReadExt, AsyncWriteExt, BufReader},
    net::{TcpListener, TcpStream},
};

const AUTHLIB_INJECTOR_URL: &str =
    "https://github.com/yushijinhun/authlib-injector/releases/download/v1.2.8/authlib-injector-1.2.8.jar";
const AUTHLIB_INJECTOR_SHA256: &str =
    "9c7f4343e6c82034958ffb48c14a2cb0c85928be7283103ce17da00c6d5a7b10";

static SERVER_PORT: OnceLock<u16> = OnceLock::new();
static ACTIVE_NICK: OnceLock<Mutex<String>> = OnceLock::new();
static SERVER_ROOT: OnceLock<Mutex<PathBuf>> = OnceLock::new();

fn sha256_matches(path: &Path, expected: &str) -> bool {
    let Ok(bytes) = std::fs::read(path) else {
        return false;
    };
    let mut hasher = Sha256::new();
    hasher.update(&bytes);
    format!("{:x}", hasher.finalize()).eq_ignore_ascii_case(expected)
}

pub async fn ensure_authlib_injector(s: &Store) -> Option<PathBuf> {
    let path = s.root.join("cache").join("authlib-injector-1.2.8.jar");
    if path.is_file() && sha256_matches(&path, AUTHLIB_INJECTOR_SHA256) {
        return Some(path);
    }
    if download(s, AUTHLIB_INJECTOR_URL, &path, "").await.is_err() {
        return None;
    }
    if sha256_matches(&path, AUTHLIB_INJECTOR_SHA256) {
        Some(path)
    } else {
        let _ = std::fs::remove_file(&path);
        None
    }
}

pub fn metadata_json() -> Value {
    json!({
        "meta": {
            "serverName": "Lumos Skins",
            "implementationName": "lumos-yggdrasil",
            "implementationVersion": "1.0.0"
        },
        "skinDomains": ["127.0.0.1", "localhost", "lumos.local"]
    })
}

pub fn build_profile_response(
    root: &Path,
    requested_uuid: &str,
    active_nick: &str,
    port: u16,
) -> Option<Value> {
    let clean_uuid = requested_uuid.replace('-', "").to_lowercase();
    let index_path = root.join("skins").join("lumos-index.json");
    let raw = std::fs::read(&index_path).ok()?;
    let index = serde_json::from_slice::<Value>(&raw).ok()?;
    let obj = index.as_object()?;

    let matched = obj
        .iter()
        .find(|(nick, _)| offline_uuid(nick).eq_ignore_ascii_case(&clean_uuid))
        .or_else(|| {
            if !active_nick.is_empty() && offline_uuid(active_nick).eq_ignore_ascii_case(&clean_uuid)
            {
                obj.iter()
                    .find(|(nick, _)| nick.eq_ignore_ascii_case(active_nick))
            } else {
                None
            }
        })?;

    let (nick, entry) = matched;
    let skin_file = entry
        .get("file")
        .and_then(Value::as_str)
        .filter(|f| safe_name(f).is_ok() && root.join("skins").join(f).is_file());
    let cape_file = entry
        .get("cape")
        .and_then(Value::as_str)
        .filter(|c| safe_name(c).is_ok() && root.join("capes").join(c).is_file());
    if skin_file.is_none() && cape_file.is_none() {
        return None;
    }
    let model = entry.get("model").and_then(Value::as_str).unwrap_or("default");
    let timestamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64;
    let mut textures = json!({});
    if let Some(file) = skin_file {
        let url = format!("http://127.0.0.1:{port}/lumos-skin/{file}");
        let mut skin_obj = json!({ "url": url });
        if model == "slim" {
            skin_obj["metadata"] = json!({ "model": "slim" });
        }
        textures["SKIN"] = skin_obj;
    }
    if let Some(cape) = cape_file {
        textures["CAPE"] = json!({
            "url": format!("http://127.0.0.1:{port}/lumos-cape/{cape}")
        });
    }
    let textures_payload = json!({
        "timestamp": timestamp,
        "profileId": clean_uuid,
        "profileName": nick,
        "textures": textures
    });
    let encoded =
        base64::engine::general_purpose::STANDARD.encode(textures_payload.to_string().as_bytes());

    Some(json!({
        "id": clean_uuid,
        "name": nick,
        "properties": [
            {
                "name": "textures",
                "value": encoded
            }
        ]
    }))
}

fn parse_request_path(line: &str) -> Option<(&str, &str)> {
    let mut parts = line.split_whitespace();
    let method = parts.next()?;
    let raw_target = parts.next()?;
    let path = raw_target.split('?').next().unwrap_or(raw_target);
    Some((method, path))
}

async fn write_response(
    stream: &mut TcpStream,
    status: &str,
    content_type: &str,
    body: &[u8],
) -> std::io::Result<()> {
    let header = format!(
        "HTTP/1.1 {status}\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        body.len()
    );
    stream.write_all(header.as_bytes()).await?;
    stream.write_all(body).await?;
    stream.flush().await
}

async fn handle_connection(mut stream: TcpStream, port: u16) {
    let mut reader = BufReader::new(&mut stream);
    let mut request_line = String::new();
    if reader.read_line(&mut request_line).await.is_err() {
        return;
    }
    let Some((method, path)) = parse_request_path(&request_line) else {
        return;
    };
    let path = path.to_string();
    let method = method.to_string();

    // Drain remaining headers quickly so clients don't get RST before reading response.
    loop {
        let mut line = String::new();
        match reader.read_line(&mut line).await {
            Ok(0) | Err(_) => break,
            Ok(_) if line == "\r\n" || line == "\n" => break,
            _ => continue,
        }
    }

    if method != "GET" && method != "HEAD" {
        let _ = write_response(&mut stream, "405 Method Not Allowed", "text/plain", b"").await;
        return;
    }

    if path == "/api/yggdrasil" || path == "/api/yggdrasil/" {
        let body = metadata_json().to_string();
        let _ = write_response(
            &mut stream,
            "200 OK",
            "application/json; charset=utf-8",
            body.as_bytes(),
        )
        .await;
        return;
    }

    let root = SERVER_ROOT
        .get()
        .and_then(|m| m.lock().ok().map(|g| g.clone()));
    let active_nick = ACTIVE_NICK
        .get()
        .and_then(|m| m.lock().ok().map(|g| g.clone()))
        .unwrap_or_default();

    if let (Some(root), Some(uuid)) = (
        root.as_ref(),
        path.strip_prefix("/api/yggdrasil/sessionserver/session/minecraft/profile/"),
    ) {
        if let Some(profile) = build_profile_response(root, uuid, &active_nick, port) {
            let body = profile.to_string();
            let _ = write_response(
                &mut stream,
                "200 OK",
                "application/json; charset=utf-8",
                body.as_bytes(),
            )
            .await;
        } else {
            let _ = write_response(&mut stream, "204 No Content", "application/json", b"").await;
        }
        return;
    }

    if let (Some(root), Some(file)) = (root.as_ref(), path.strip_prefix("/lumos-skin/")) {
        if safe_name(file).is_ok() {
            if let Ok(bytes) = tokio::fs::read(root.join("skins").join(file)).await {
                let _ = write_response(&mut stream, "200 OK", "image/png", &bytes).await;
                return;
            }
        }
    }

    if let (Some(root), Some(file)) = (root.as_ref(), path.strip_prefix("/lumos-cape/")) {
        if safe_name(file).is_ok() {
            if let Ok(bytes) = tokio::fs::read(root.join("capes").join(file)).await {
                let _ = write_response(&mut stream, "200 OK", "image/png", &bytes).await;
                return;
            }
        }
    }

    let _ = write_response(&mut stream, "404 Not Found", "text/plain", b"").await;
}

pub async fn ensure_yggdrasil_server(root: PathBuf, active_nick: String) -> Result<u16> {
    if let Ok(mut guard) = ACTIVE_NICK.get_or_init(|| Mutex::new(String::new())).lock() {
        *guard = active_nick;
    }
    if let Ok(mut guard) = SERVER_ROOT.get_or_init(|| Mutex::new(root.clone())).lock() {
        *guard = root;
    }
    if let Some(&port) = SERVER_PORT.get() {
        return Ok(port);
    }

    let listener = TcpListener::bind("127.0.0.1:0").await.map_err(err)?;
    let port = listener.local_addr().map_err(err)?.port();
    let _ = SERVER_PORT.set(port);

    tokio::spawn(async move {
        while let Ok((stream, _)) = listener.accept().await {
            tokio::spawn(handle_connection(stream, port));
        }
    });

    Ok(port)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn metadata_contains_localhost_domains() {
        let meta = metadata_json();
        let domains = meta["skinDomains"].as_array().unwrap();
        assert!(domains.iter().any(|d| d == "127.0.0.1"));
        assert!(domains.iter().any(|d| d == "localhost"));
        assert!(meta.get("signaturePublickey").is_none());
    }

    #[test]
    fn parses_request_line_and_strips_query() {
        let (method, path) =
            parse_request_path("GET /api/yggdrasil/sessionserver/session/minecraft/profile/abc?unsigned=false HTTP/1.1")
                .unwrap();
        assert_eq!(method, "GET");
        assert_eq!(
            path,
            "/api/yggdrasil/sessionserver/session/minecraft/profile/abc"
        );
    }

    #[test]
    fn builds_profile_textures_payload_for_offline_uuid() {
        let tmp = std::env::temp_dir().join(format!("lumos-yggdrasil-{}", uuid::Uuid::new_v4()));
        let skins = tmp.join("skins");
        std::fs::create_dir_all(&skins).unwrap();
        std::fs::write(skins.join("demo.png"), b"png").unwrap();
        std::fs::write(
            skins.join("lumos-index.json"),
            json!({"samiyrealniy": {"file": "demo.png", "model": "slim"}}).to_string(),
        )
        .unwrap();

        let uuid = offline_uuid("samiyrealniy");
        let resp = build_profile_response(&tmp, &uuid, "samiyrealniy", 54321).unwrap();
        assert_eq!(resp["name"], "samiyrealniy");
        let encoded = resp["properties"][0]["value"].as_str().unwrap();
        let decoded_bytes = base64::engine::general_purpose::STANDARD
            .decode(encoded)
            .unwrap();
        let decoded: Value = serde_json::from_slice(&decoded_bytes).unwrap();
        assert_eq!(
            decoded["textures"]["SKIN"]["url"],
            "http://127.0.0.1:54321/lumos-skin/demo.png"
        );
        assert_eq!(decoded["textures"]["SKIN"]["metadata"]["model"], "slim");

        let _ = std::fs::remove_dir_all(&tmp);
    }
}
