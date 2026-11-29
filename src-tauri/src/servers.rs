use crate::store::{err, Result, Store};
use serde_json::{json, Value};
use std::time::Instant;
use tauri::Manager;
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::TcpStream,
    time::{timeout, Duration},
};

pub fn encode_varint(mut v: u32, out: &mut Vec<u8>) {
    loop {
        if (v & !0x7F) == 0 {
            out.push(v as u8);
            return;
        }
        out.push(((v & 0x7F) | 0x80) as u8);
        v >>= 7;
    }
}

async fn read_varint<R: AsyncReadExt + Unpin>(reader: &mut R) -> Result<i32> {
    let mut num_read = 0;
    let mut result = 0i32;
    loop {
        let mut byte = [0u8; 1];
        reader.read_exact(&mut byte).await.map_err(err)?;
        let value = (byte[0] & 0x7F) as i32;
        result |= value << (7 * num_read);
        num_read += 1;
        if num_read > 5 {
            return Err("Некорректный VarInt в ответе сервера".into());
        }
        if (byte[0] & 0x80) == 0 {
            return Ok(result);
        }
    }
}

pub fn parse_host_port(raw: &str) -> Option<(String, u16)> {
    let clean = raw.trim();
    if clean.is_empty() || clean.len() > 255 || clean.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return None;
    }
    if let Some((h, p)) = clean.rsplit_once(':') {
        if !h.is_empty() && !h.contains(':') {
            if let Ok(port) = p.parse::<u16>() {
                if port > 0 {
                    return Some((h.to_string(), port));
                }
            }
        }
    }
    Some((clean.to_string(), 25565))
}

pub fn build_handshake_packet(host: &str, port: u16) -> Vec<u8> {
    let mut payload = Vec::new();
    encode_varint(0x00, &mut payload);
    encode_varint(767, &mut payload);
    let host_bytes = host.as_bytes();
    encode_varint(host_bytes.len() as u32, &mut payload);
    payload.extend_from_slice(host_bytes);
    payload.extend_from_slice(&port.to_be_bytes());
    encode_varint(1, &mut payload);
    let mut packet = Vec::new();
    encode_varint(payload.len() as u32, &mut packet);
    packet.extend_from_slice(&payload);
    // Status Request (0x00)
    packet.push(0x01);
    packet.push(0x00);
    packet
}

fn motd_text(desc: &Value) -> String {
    if let Some(s) = desc.as_str() {
        return s.to_string();
    }
    let mut out = String::new();
    if let Some(t) = desc["text"].as_str() {
        out.push_str(t);
    }
    if let Some(extra) = desc["extra"].as_array() {
        for part in extra {
            out.push_str(&motd_text(part));
        }
    }
    out
}

async fn ping_one(address: String) -> Value {
    let Some((host, port)) = parse_host_port(&address) else {
        return json!({
            "address": address,
            "online": false,
            "error": "Некорректный адрес сервера"
        });
    };
    let target = format!("{host}:{port}");
    let start = Instant::now();
    let res = timeout(Duration::from_secs(4), async {
        let mut stream = TcpStream::connect(&target).await.map_err(err)?;
        let handshake = build_handshake_packet(&host, port);
        stream.write_all(&handshake).await.map_err(err)?;
        let _len = read_varint(&mut stream).await?;
        let pkt_id = read_varint(&mut stream).await?;
        if pkt_id != 0 {
            return Err("Неожиданный ответ статуса сервера".into());
        }
        let str_len = read_varint(&mut stream).await?;
        if !(1..=1_048_576).contains(&str_len) {
            return Err("Слишком большой ответ сервера".into());
        }
        let mut buf = vec![0u8; str_len as usize];
        stream.read_exact(&mut buf).await.map_err(err)?;
        let parsed: Value = serde_json::from_slice(&buf).map_err(err)?;
        Ok::<Value, String>(parsed)
    })
    .await;

    let latency_ms = start.elapsed().as_millis() as u64;
    match res {
        Ok(Ok(v)) => {
            let motd = motd_text(&v["description"]).replace('\n', " ").chars().take(120).collect::<String>();
            json!({
                "address": address,
                "online": true,
                "latencyMs": latency_ms,
                "playersOnline": v["players"]["online"].as_u64().unwrap_or(0),
                "playersMax": v["players"]["max"].as_u64().unwrap_or(0),
                "version": v["version"]["name"].as_str().unwrap_or(""),
                "motd": motd
            })
        }
        Ok(Err(e)) => json!({ "address": address, "online": false, "error": e }),
        Err(_) => json!({ "address": address, "online": false, "error": "Превышено время ожидания (4 с)" }),
    }
}

#[tauri::command]
pub async fn ping_servers(addresses: Vec<String>) -> Result<Value> {
    let mut futures = Vec::new();
    for addr in addresses.into_iter().take(12) {
        futures.push(tokio::spawn(ping_one(addr)));
    }
    let mut results = Vec::new();
    for f in futures {
        if let Ok(val) = f.await {
            results.push(val);
        }
    }
    Ok(json!(results))
}

#[tauri::command]
pub fn global_search_items(app: tauri::AppHandle) -> Result<Value> {
    let s = app.state::<Store>();
    let instances = s.instances()?;
    let mut mods = Vec::new();
    let mut worlds = Vec::new();
    let mut screenshots = Vec::new();

    for inst in &instances {
        let Ok(folder) = s.folder(&inst.id) else { continue; };
        if let Ok(entries) = std::fs::read_dir(folder.join("mods")) {
            for e in entries.flatten().take(120) {
                if !e.file_type().map(|t| t.is_file()).unwrap_or(false) { continue; }
                let name = e.file_name().to_string_lossy().to_string();
                if name.ends_with(".jar") || name.ends_with(".jar.disabled") {
                    mods.push(json!({ "name": name, "instanceId": inst.id, "instanceName": inst.name }));
                }
            }
        }
        if let Ok(entries) = std::fs::read_dir(folder.join("saves")) {
            for e in entries.flatten().take(60) {
                if e.file_type().map(|t| t.is_dir()).unwrap_or(false) && e.path().join("level.dat").is_file() {
                    worlds.push(json!({
                        "name": e.file_name().to_string_lossy(),
                        "instanceId": inst.id,
                        "instanceName": inst.name
                    }));
                }
            }
        }
        if let Ok(entries) = std::fs::read_dir(folder.join("screenshots")) {
            for e in entries.flatten().take(60) {
                if !e.file_type().map(|t| t.is_file()).unwrap_or(false) { continue; }
                let name = e.file_name().to_string_lossy().to_string();
                if name.to_ascii_lowercase().ends_with(".png") {
                    screenshots.push(json!({ "name": name, "instanceId": inst.id, "instanceName": inst.name }));
                }
            }
        }
    }

    Ok(json!({ "mods": mods, "worlds": worlds, "screenshots": screenshots }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_host_and_default_port() {
        assert_eq!(parse_host_port("mc.hypixel.net"), Some(("mc.hypixel.net".into(), 25565)));
        assert_eq!(parse_host_port("127.0.0.1:25575"), Some(("127.0.0.1".into(), 25575)));
        assert_eq!(parse_host_port("bad host"), None);
    }

    #[test]
    fn builds_valid_slp_handshake_and_request() {
        let pkt = build_handshake_packet("localhost", 25565);
        assert!(pkt.len() > 10);
        // Trailing two bytes must be the Status Request packet [0x01, 0x00].
        assert_eq!(&pkt[pkt.len() - 2..], &[0x01, 0x00]);
    }
}
