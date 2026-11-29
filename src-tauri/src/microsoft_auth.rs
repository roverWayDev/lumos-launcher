use crate::{
    account_session::{read_secret, remove_secret, write_secret},
    store::{err, Profile, Result, Store},
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

const MS_DEVICE_URL: &str = "https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode";
const MS_TOKEN_URL: &str = "https://login.microsoftonline.com/consumers/oauth2/v2.0/token";
const XBL_URL: &str = "https://user.auth.xboxlive.com/user/authenticate";
const XSTS_URL: &str = "https://xsts.auth.xboxlive.com/xsts/authorize";
const MC_LOGIN_URL: &str = "https://api.minecraftservices.com/authentication/login_with_xbox";
const MC_ENTITLEMENTS_URL: &str = "https://api.minecraftservices.com/entitlements/mcstore";
const MC_PROFILE_URL: &str = "https://api.minecraftservices.com/minecraft/profile";

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct MsTokenCache {
    client_id: String,
    refresh_token: String,
    mc_access_token: String,
    expires_at: u64,
}

pub struct LaunchIdentity {
    pub nickname: String,
    pub uuid: String,
    pub access_token: String,
    pub user_type: &'static str,
    pub is_microsoft: bool,
}

fn now_epoch() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

fn resolve_client_id(s: &Store, explicit: Option<&str>) -> Result<String> {
    let raw = explicit
        .map(str::trim)
        .filter(|v| !v.is_empty())
        .map(str::to_owned)
        .or_else(|| s.setting("msClientId").filter(|v| !v.trim().is_empty()))
        .or_else(|| std::env::var("LUMOS_MS_CLIENT_ID").ok().filter(|v| !v.trim().is_empty()))
        .or_else(|| option_env!("LUMOS_MS_CLIENT_ID").map(str::to_owned).filter(|v| !v.trim().is_empty()))
        .ok_or("Укажите Azure Client ID для входа через Microsoft (Device Code Flow). Для игры без лицензии используйте локальный профиль.")?;
    let trimmed = raw.trim().to_string();
    uuid::Uuid::parse_str(&trimmed).map_err(|_| "Некорректный формат Microsoft Azure Client ID (ожидается UUID)".to_string())?;
    Ok(trimmed)
}

fn map_xsts_error(xerr: u64) -> &'static str {
    match xerr {
        2148916233 => "У этой учётной записи Microsoft нет профиля Xbox Live. Создайте профиль Xbox и повторите вход.",
        2148916235 => "Сервис Xbox Live недоступен в выбранном регионе учётной записи.",
        2148916236 | 2148916237 => "Требуется подтверждение возраста в учётной записи Xbox.",
        2148916238 => "Детская учётная запись Microsoft должна быть добавлена в семью взрослым аккаунтом.",
        _ => "Не удалось пройти авторизацию Xbox Live (XSTS).",
    }
}

async fn exchange_ms_to_minecraft(s: &Store, ms_access_token: &str) -> Result<(String, String, String, u64)> {
    let xbl: Value = s
        .client
        .post(XBL_URL)
        .json(&json!({
            "Properties": {
                "AuthMethod": "RPS",
                "SiteName": "user.auth.xboxlive.com",
                "RpsTicket": format!("d={ms_access_token}")
            },
            "RelyingParty": "http://auth.xboxlive.com",
            "TokenType": "JWT"
        }))
        .send()
        .await
        .map_err(err)?
        .error_for_status()
        .map_err(|_| "Не удалось авторизоваться в Xbox Live".to_string())?
        .json()
        .await
        .map_err(err)?;
    let xbl_token = xbl["Token"].as_str().ok_or("Xbox Live не вернул токен")?;
    let uhs = xbl["DisplayClaims"]["xui"][0]["uhs"]
        .as_str()
        .ok_or("Xbox Live не вернул userhash")?;

    let xsts_resp = s
        .client
        .post(XSTS_URL)
        .json(&json!({
            "Properties": {
                "SandboxId": "RETAIL",
                "UserTokens": [xbl_token]
            },
            "RelyingParty": "rp://api.minecraftservices.com/",
            "TokenType": "JWT"
        }))
        .send()
        .await
        .map_err(err)?;
    let xsts_status = xsts_resp.status();
    let xsts: Value = xsts_resp.json().await.map_err(err)?;
    if !xsts_status.is_success() {
        let code = xsts["XErr"].as_u64().unwrap_or(0);
        return Err(map_xsts_error(code).to_string());
    }
    let xsts_token = xsts["Token"].as_str().ok_or("XSTS не вернул токен")?;

    let mc: Value = s
        .client
        .post(MC_LOGIN_URL)
        .json(&json!({
            "identityToken": format!("XBL3.0 x={uhs};{xsts_token}")
        }))
        .send()
        .await
        .map_err(err)?
        .error_for_status()
        .map_err(|_| "Не удалось получить токен Minecraft Services".to_string())?
        .json()
        .await
        .map_err(err)?;
    let mc_token = mc["access_token"].as_str().ok_or("Minecraft Services не вернули токен")?.to_string();
    let expires_in = mc["expires_in"].as_u64().unwrap_or(86400);

    let ent: Value = s
        .client
        .get(MC_ENTITLEMENTS_URL)
        .bearer_auth(&mc_token)
        .send()
        .await
        .map_err(err)?
        .error_for_status()
        .map_err(|_| "Не удалось проверить лицензию Minecraft".to_string())?
        .json()
        .await
        .map_err(err)?;
    let owns_game = ent["items"]
        .as_array()
        .is_some_and(|items| !items.is_empty());
    if !owns_game {
        return Err("На этом аккаунте Microsoft не найдена лицензия Minecraft: Java Edition. Используйте локальный профиль для офлайн-игры.".into());
    }

    let profile: Value = s
        .client
        .get(MC_PROFILE_URL)
        .bearer_auth(&mc_token)
        .send()
        .await
        .map_err(err)?
        .error_for_status()
        .map_err(|_| "Не удалось получить игровой профиль Minecraft".to_string())?
        .json()
        .await
        .map_err(err)?;
    let mc_uuid = profile["id"].as_str().ok_or("Профиль Minecraft не содержит UUID")?.to_string();
    let nickname = profile["name"].as_str().ok_or("Профиль Minecraft не содержит ник")?.to_string();
    Ok((mc_uuid, nickname, mc_token, now_epoch() + expires_in))
}

#[tauri::command]
pub async fn ms_auth_start(s: tauri::State<'_, Store>, client_id: Option<String>) -> Result<Value> {
    let cid = resolve_client_id(&s, client_id.as_deref())?;
    if let Some(explicit) = client_id.as_deref().map(str::trim).filter(|v| !v.is_empty()) {
        s.conn()?
            .execute(
                "INSERT INTO settings(key,value) VALUES('msClientId',?1) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                [explicit],
            )
            .map_err(err)?;
    }
    let resp = s
        .client
        .post(MS_DEVICE_URL)
        .form(&[("client_id", cid.as_str()), ("scope", "XboxLive.signin offline_access")])
        .send()
        .await
        .map_err(err)?;
    let status = resp.status();
    let data: Value = resp.json().await.map_err(err)?;
    if !status.is_success() {
        let desc = data["error_description"].as_str().unwrap_or("Не удалось начать вход Microsoft");
        return Err(desc.to_string());
    }
    Ok(json!({
        "deviceCode": data["device_code"],
        "userCode": data["user_code"],
        "verificationUri": data["verification_uri"],
        "expiresIn": data["expires_in"],
        "interval": data["interval"].as_u64().unwrap_or(5),
        "message": data["message"],
    }))
}

#[tauri::command]
pub async fn ms_auth_poll(s: tauri::State<'_, Store>, device_code: String, client_id: Option<String>) -> Result<Value> {
    let cid = resolve_client_id(&s, client_id.as_deref())?;
    let resp = s
        .client
        .post(MS_TOKEN_URL)
        .form(&[
            ("grant_type", "urn:ietf:params:oauth:grant-type:device_code"),
            ("client_id", cid.as_str()),
            ("device_code", device_code.trim()),
        ])
        .send()
        .await
        .map_err(err)?;
    let status = resp.status();
    let token_data: Value = resp.json().await.map_err(err)?;
    if !status.is_success() {
        let code = token_data["error"].as_str().unwrap_or("");
        return match code {
            "authorization_pending" => Ok(json!({"status": "pending"})),
            "slow_down" => Ok(json!({"status": "slow_down"})),
            "expired_token" => Err("Срок действия кода истёк. Начните вход заново.".into()),
            "access_denied" => Err("Вход Microsoft отменён пользователем.".into()),
            _ => Err(token_data["error_description"].as_str().unwrap_or("Ошибка авторизации Microsoft").to_string()),
        };
    }

    let ms_access = token_data["access_token"].as_str().ok_or("Microsoft не вернул access_token")?;
    let ms_refresh = token_data["refresh_token"].as_str().unwrap_or("").to_string();
    let (mc_uuid, nickname, mc_token, expires_at) = exchange_ms_to_minecraft(&s, ms_access).await?;

    let profile_id = {
        use rusqlite::OptionalExtension;
        let db = s.conn()?;
        let existing: Option<String> = db
            .query_row("SELECT id FROM profiles WHERE mc_uuid=?1 OR (nickname=?2 AND kind='microsoft')", rusqlite::params![mc_uuid, nickname], |r| r.get(0))
            .optional()
            .map_err(err)?;
        let id = existing.unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
        db.execute(
            "INSERT INTO profiles(id,nickname,kind,mc_uuid) VALUES(?1,?2,'microsoft',?3)
             ON CONFLICT(id) DO UPDATE SET nickname=excluded.nickname,kind='microsoft',mc_uuid=excluded.mc_uuid",
            rusqlite::params![id, nickname, mc_uuid],
        )
        .map_err(|_| format!("Ник {nickname} уже занят локальным профилем. Удалите или переименуйте конфликтный профиль."))?;
        db.execute(
            "INSERT INTO settings(key,value) VALUES('selectedProfile',?1) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            [&id],
        )
        .map_err(err)?;
        id
    };

    let secret = serde_json::to_string(&MsTokenCache {
        client_id: cid,
        refresh_token: ms_refresh,
        mc_access_token: mc_token,
        expires_at,
    })
    .map_err(err)?;
    write_secret(&s, &format!("ms_auth_{profile_id}"), &secret)?;

    Ok(json!({
        "status": "authorized",
        "profile": Profile { id: profile_id, nickname, kind: "microsoft".into(), mc_uuid: Some(mc_uuid) }
    }))
}

#[tauri::command]
pub fn remove_profile(s: tauri::State<Store>, id: String) -> Result<()> {
    let _ = remove_secret(&s, &format!("ms_auth_{id}"));
    s.conn()?.execute("DELETE FROM profiles WHERE id=?1", [&id]).map_err(err)?;
    if s.setting("selectedProfile").as_deref() == Some(id.as_str()) {
        s.conn()?.execute("DELETE FROM settings WHERE key='selectedProfile'", []).map_err(err)?;
    }
    Ok(())
}

pub fn offline_uuid(nick: &str) -> String {
    let mut bytes = md5::compute(format!("OfflinePlayer:{nick}")).0;
    bytes[6] = (bytes[6] & 0x0f) | 0x30;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    uuid::Uuid::from_bytes(bytes).simple().to_string()
}

pub async fn ensure_launch_identity(s: &Store, profile_id: &str) -> Result<LaunchIdentity> {
    let (nickname, kind, mc_uuid): (String, String, Option<String>) = s
        .conn()?
        .query_row("SELECT nickname,kind,mc_uuid FROM profiles WHERE id=?1", [profile_id], |r| {
            Ok((r.get(0)?, r.get(1)?, r.get(2)?))
        })
        .map_err(|_| "Выберите игровой профиль".to_string())?;

    if kind != "microsoft" {
        return Ok(LaunchIdentity {
            uuid: offline_uuid(&nickname),
            nickname,
            access_token: "0".into(),
            user_type: "legacy",
            is_microsoft: false,
        });
    }

    let secret_key = format!("ms_auth_{profile_id}");
    let raw = read_secret(s, &secret_key)?
        .ok_or("Сессия Microsoft не найдена. Войдите в аккаунт Microsoft заново.")?;
    let mut cache: MsTokenCache = serde_json::from_str(&raw).map_err(err)?;

    if cache.expires_at > now_epoch() + 120 {
        let resolved_uuid = mc_uuid.unwrap_or_else(|| offline_uuid(&nickname));
        return Ok(LaunchIdentity {
            nickname,
            uuid: resolved_uuid,
            access_token: cache.mc_access_token,
            user_type: "msa",
            is_microsoft: true,
        });
    }

    if cache.refresh_token.is_empty() {
        return Err("Токен Microsoft истёк. Войдите в аккаунт Microsoft заново.".into());
    }

    let resp = s
        .client
        .post(MS_TOKEN_URL)
        .form(&[
            ("grant_type", "refresh_token"),
            ("client_id", cache.client_id.as_str()),
            ("refresh_token", cache.refresh_token.as_str()),
            ("scope", "XboxLive.signin offline_access"),
        ])
        .send()
        .await
        .map_err(err)?;
    let status = resp.status();
    let refreshed: Value = resp.json().await.map_err(err)?;
    if !status.is_success() {
        return Err("Не удалось обновить сессию Microsoft. Войдите заново в разделе профилей.".into());
    }
    let ms_access = refreshed["access_token"].as_str().ok_or("Microsoft не вернул обновлённый токен")?;
    if let Some(next_refresh) = refreshed["refresh_token"].as_str() {
        cache.refresh_token = next_refresh.to_string();
    }
    let (next_uuid, next_nick, mc_token, expires_at) = exchange_ms_to_minecraft(s, ms_access).await?;
    cache.mc_access_token = mc_token.clone();
    cache.expires_at = expires_at;
    write_secret(s, &secret_key, &serde_json::to_string(&cache).map_err(err)?)?;

    s.conn()?
        .execute(
            "UPDATE profiles SET nickname=?1,mc_uuid=?2 WHERE id=?3",
            rusqlite::params![next_nick, next_uuid, profile_id],
        )
        .map_err(err)?;

    Ok(LaunchIdentity {
        nickname: next_nick,
        uuid: next_uuid,
        access_token: mc_token,
        user_type: "msa",
        is_microsoft: true,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn offline_uuid_is_deterministic_v3() {
        let a = offline_uuid("LumosPlayer");
        let b = offline_uuid("LumosPlayer");
        assert_eq!(a, b);
        assert_eq!(a.len(), 32);
    }

    #[test]
    fn maps_known_xbox_errors() {
        assert!(map_xsts_error(2148916233).contains("Xbox Live"));
        assert!(map_xsts_error(2148916238).contains("семью"));
    }
}
