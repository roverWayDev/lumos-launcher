use crate::{
    network::{download_progress, finish, progress, trusted, Busy},
    store::{err, safe_name, Result, Store},
};
use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use tauri::Manager;

const RELEASES_LATEST: &str = "https://api.github.com/repos/roverWayDev/lumos-launcher/releases/latest";

fn parse_semver(raw: &str) -> Option<(u64, u64, u64)> {
    let cleaned = raw.trim().trim_start_matches(['v', 'V']).split('-').next()?;
    let mut parts = cleaned.split('.');
    let major = parts.next()?.parse().ok()?;
    let minor = parts.next()?.parse().ok()?;
    let patch = parts.next().unwrap_or("0").parse().ok()?;
    Some((major, minor, patch))
}

fn is_newer(current: &str, latest: &str) -> bool {
    match (parse_semver(current), parse_semver(latest)) {
        (Some(c), Some(l)) => l > c,
        _ => false,
    }
}

#[cfg(any(target_os = "windows", test))]
fn ps_single_quote(raw: &str) -> String {
    format!("'{}'", raw.replace('\'', "''"))
}

#[cfg(any(target_os = "windows", test))]
fn build_windows_update_encoded_command(installer_path: &str, exe_path: &str) -> String {
    let dest_q = ps_single_quote(installer_path);
    let script = if exe_path.trim().is_empty() {
        format!("Start-Sleep -Seconds 2; Start-Process -FilePath {dest_q} -ArgumentList '/S' -Wait")
    } else {
        let exe_q = ps_single_quote(exe_path);
        format!(
            "Start-Sleep -Seconds 2; $p = Start-Process -FilePath {dest_q} -ArgumentList '/S' -Wait -PassThru; if (-not $p -or $p.ExitCode -eq 0) {{ Start-Process -FilePath {exe_q} }}"
        )
    };
    let utf16: Vec<u8> = script
        .encode_utf16()
        .flat_map(|u| u.to_le_bytes())
        .collect();
    STANDARD.encode(utf16)
}

fn parse_sha256_sums(body: &str, asset_name: &str) -> Option<String> {
    for line in body.lines() {
        let mut tokens = line.split_whitespace();
        let hash = tokens.next()?;
        let name = tokens.next().unwrap_or("").trim_start_matches('*');
        if hash.len() == 64 && hash.bytes().all(|b| b.is_ascii_hexdigit()) && name == asset_name {
            return Some(hash.to_ascii_lowercase());
        }
    }
    None
}

#[tauri::command]
pub async fn check_for_updates(s: tauri::State<'_, Store>) -> Result<Value> {
    if s.setting("offlineMode").as_deref() == Some("on") {
        return Ok(json!({
            "currentVersion": env!("CARGO_PKG_VERSION"),
            "latestVersion": env!("CARGO_PKG_VERSION"),
            "hasUpdate": false,
            "offline": true
        }));
    }
    trusted(RELEASES_LATEST)?;
    let release: Value = s
        .client
        .get(RELEASES_LATEST)
        .header("Accept", "application/vnd.github+json")
        .timeout(std::time::Duration::from_secs(12))
        .send()
        .await
        .map_err(err)?
        .error_for_status()
        .map_err(|_| "Не удалось проверить релизы на GitHub".to_string())?
        .json()
        .await
        .map_err(err)?;

    let current = env!("CARGO_PKG_VERSION");
    let tag = release["tag_name"].as_str().unwrap_or(current);
    let latest = tag.trim().trim_start_matches(['v', 'V']);
    let has_update = is_newer(current, latest);

    let assets = release["assets"].as_array().cloned().unwrap_or_default();
    let installer = assets.iter().find(|a| {
        let name = a["name"].as_str().unwrap_or("").to_ascii_lowercase();
        name.ends_with(".exe") && name.contains("setup")
    }).or_else(|| {
        assets.iter().find(|a| a["name"].as_str().unwrap_or("").to_ascii_lowercase().ends_with(".exe"))
    });

    let mut expected_sha256 = installer
        .and_then(|a| a["digest"].as_str())
        .and_then(|d| d.strip_prefix("sha256:"))
        .map(|h| h.to_ascii_lowercase());

    if expected_sha256.is_none() {
        if let (Some(inst), Some(sums)) = (
            installer,
            assets.iter().find(|a| {
                let n = a["name"].as_str().unwrap_or("").to_ascii_lowercase();
                n == "sha256sums.txt" || n.ends_with(".sha256")
            }),
        ) {
            if let (Some(sums_url), Some(inst_name)) = (sums["browser_download_url"].as_str(), inst["name"].as_str()) {
                if trusted(sums_url).is_ok() {
                    if let Ok(resp) = s.client.get(sums_url).timeout(std::time::Duration::from_secs(10)).send().await {
                        if let Ok(text) = resp.text().await {
                            expected_sha256 = parse_sha256_sums(&text, inst_name);
                        }
                    }
                }
            }
        }
    }

    Ok(json!({
        "currentVersion": current,
        "latestVersion": latest,
        "hasUpdate": has_update,
        "releaseName": release["name"].as_str().unwrap_or(tag),
        "notes": release["body"].as_str().unwrap_or(""),
        "publishedAt": release["published_at"].as_str().unwrap_or(""),
        "htmlUrl": release["html_url"].as_str().unwrap_or("https://github.com/roverWayDev/lumos-launcher/releases/latest"),
        "assetName": installer.and_then(|a| a["name"].as_str()),
        "assetUrl": installer.and_then(|a| a["browser_download_url"].as_str()),
        "assetSize": installer.and_then(|a| a["size"].as_u64()),
        "expectedSha256": expected_sha256,
    }))
}

#[tauri::command]
pub async fn install_update(
    app: tauri::AppHandle,
    url: String,
    asset_name: String,
    expected_sha256: Option<String>,
) -> Result<String> {
    let s = app.state::<Store>();
    let _busy = Busy::acquire(&s)?;
    if !s.running.lock().map_err(err)?.is_empty() {
        return Err("Закройте запущенную игру перед установкой обновления".into());
    }
    trusted(&url)?;
    safe_name(&asset_name)?;
    if !asset_name.to_ascii_lowercase().ends_with(".exe") {
        return Err("Поддерживается только установщик .exe".into());
    }
    let dest = s.root.join("cache/updates").join(&asset_name);
    let result = async {
        progress(&app, "Загрузка обновления Lumos", 0, 1, "running");
        download_progress(&s, &url, &dest, "", Some((&app, "Обновление Lumos"))).await?;
        if let Some(expected) = expected_sha256.as_deref().map(str::trim).filter(|v| !v.is_empty()) {
            use tokio::io::AsyncReadExt;
            let mut f = tokio::fs::File::open(&dest).await.map_err(err)?;
            let mut hasher = Sha256::new();
            let mut buf = [0u8; 65536];
            loop {
                s.check_cancel()?;
                let n = f.read(&mut buf).await.map_err(err)?;
                if n == 0 { break; }
                hasher.update(&buf[..n]);
            }
            let actual = format!("{:x}", hasher.finalize());
            if !actual.eq_ignore_ascii_case(expected) {
                let _ = std::fs::remove_file(&dest);
                return Err("Контрольная сумма SHA-256 обновления не совпала".into());
            }
        }
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x08000000;
            let dest_str = dest.to_string_lossy().to_string();
            let exe_str = std::env::current_exe()
                .map(|p| p.to_string_lossy().to_string())
                .unwrap_or_default();
            let encoded = build_windows_update_encoded_command(&dest_str, &exe_str);
            std::process::Command::new("powershell.exe")
                .args([
                    "-NoProfile",
                    "-NonInteractive",
                    "-WindowStyle",
                    "Hidden",
                    "-EncodedCommand",
                    &encoded,
                ])
                .creation_flags(CREATE_NO_WINDOW)
                .spawn()
                .map_err(err)?;
        }
        #[cfg(not(target_os = "windows"))]
        {
            std::process::Command::new(&dest).spawn().map_err(err)?;
        }
        Ok(())
    }
    .await;
    finish(&app, &result);
    result?;
    app.exit(0);
    Ok("Установщик обновления запущен".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compares_semver_versions() {
        assert!(is_newer("0.2.0", "0.2.1"));
        assert!(is_newer("0.2.0", "v0.3.0"));
        assert!(!is_newer("0.2.0", "0.2.0"));
        assert!(!is_newer("0.2.1", "0.2.0"));
    }

    #[test]
    fn parses_sha256_manifest_lines() {
        let text = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa *Lumos-Setup-0.2.1.exe\n";
        assert_eq!(
            parse_sha256_sums(text, "Lumos-Setup-0.2.1.exe").as_deref(),
            Some("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")
        );
        assert!(parse_sha256_sums(text, "other.exe").is_none());
    }

    #[test]
    fn encodes_windows_update_script_without_quotes_corruption() {
        let encoded = build_windows_update_encoded_command(
            r"C:\Users\Player\AppData\Roaming\Lumos-Setup-0.2.10.exe",
            r"C:\Program Files\Lumos Launcher\Lumos Launcher.exe",
        );
        let bytes = STANDARD.decode(encoded).unwrap();
        let u16s: Vec<u16> = bytes
            .chunks_exact(2)
            .map(|c| u16::from_le_bytes([c[0], c[1]]))
            .collect();
        let decoded = String::from_utf16(&u16s).unwrap();
        assert!(decoded.contains("Start-Process -FilePath 'C:\\Users\\Player\\AppData\\Roaming\\Lumos-Setup-0.2.10.exe' -ArgumentList '/S' -Wait -PassThru"));
        assert!(decoded.contains("Start-Process -FilePath 'C:\\Program Files\\Lumos Launcher\\Lumos Launcher.exe'"));
    }
}
