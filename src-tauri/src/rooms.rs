use crate::store::Result;
use serde_json::{json, Value};
use std::net::{Ipv4Addr, SocketAddrV4, UdpSocket};
use std::time::{Duration, Instant};

fn parse_lan_announcement(text: &str) -> Option<(String, u16)> {
    let motd_start = text.find("[MOTD]")? + 6;
    let motd_end = text[motd_start..].find("[/MOTD]")? + motd_start;
    let ad_start = text.find("[AD]")? + 4;
    let ad_end = text[ad_start..].find("[/AD]")? + ad_start;
    let motd = text[motd_start..motd_end].trim().to_string();
    let port = text[ad_start..ad_end].trim().parse::<u16>().ok()?;
    Some((motd, port))
}

fn primary_local_ipv4() -> Option<String> {
    let socket = UdpSocket::bind("0.0.0.0:0").ok()?;
    socket.connect("8.8.8.8:80").ok()?;
    match socket.local_addr().ok()? {
        std::net::SocketAddr::V4(v4) if !v4.ip().is_loopback() => Some(v4.ip().to_string()),
        _ => None,
    }
}

#[tauri::command]
pub async fn detect_lan_worlds() -> Result<Value> {
    tauri::async_runtime::spawn_blocking(|| {
        let local_ip = primary_local_ipv4().unwrap_or_else(|| "127.0.0.1".to_string());
        let mut worlds = Vec::new();
        if let Ok(socket) = UdpSocket::bind(SocketAddrV4::new(Ipv4Addr::UNSPECIFIED, 4445)) {
            let _ = socket.join_multicast_v4(&Ipv4Addr::new(224, 0, 2, 60), &Ipv4Addr::UNSPECIFIED);
            let _ = socket.set_read_timeout(Some(Duration::from_millis(250)));
            let deadline = Instant::now() + Duration::from_millis(1100);
            let mut buf = [0u8; 1024];
            let mut seen_ports = std::collections::HashSet::new();
            while Instant::now() < deadline {
                match socket.recv_from(&mut buf) {
                    Ok((len, src)) => {
                        let text = String::from_utf8_lossy(&buf[..len]);
                        if let Some((motd, port)) = parse_lan_announcement(&text) {
                            if seen_ports.insert(port) {
                                let host = match src.ip() {
                                    std::net::IpAddr::V4(ip) if !ip.is_loopback() => ip.to_string(),
                                    _ => local_ip.clone(),
                                };
                                worlds.push(json!({
                                    "motd": motd,
                                    "port": port,
                                    "address": format!("{host}:{port}")
                                }));
                            }
                        }
                    }
                    Err(_) => break,
                }
            }
        }
        Ok(json!({
            "localIp": local_ip,
            "worlds": worlds
        }))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_minecraft_lan_broadcast() {
        let parsed = parse_lan_announcement("[MOTD]LumosPlayer - Мир[/MOTD][AD]51234[/AD]").unwrap();
        assert_eq!(parsed.0, "LumosPlayer - Мир");
        assert_eq!(parsed.1, 51234);
        assert!(parse_lan_announcement("invalid").is_none());
    }
}
