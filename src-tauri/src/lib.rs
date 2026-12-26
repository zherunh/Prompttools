use serde::Serialize;
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::time::Duration;

#[derive(Serialize)]
struct ProxyResponse {
    status: u16,
    status_text: String,
    headers: HashMap<String, String>,
    body: String,
}

#[derive(Serialize)]
struct BackupFile {
    name: String,
    size: u64,
    modified: u64,
}

fn project_root() -> PathBuf {
    if let Ok(v) = std::env::var("PROMPTTOOLS_ROOT") {
        if !v.trim().is_empty() {
            return PathBuf::from(v);
        }
    }
    if cfg!(debug_assertions) {
        if let Some(p) = PathBuf::from(env!("CARGO_MANIFEST_DIR")).parent() {
            return p.to_path_buf();
        }
    }
    std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|x| x.to_path_buf()))
        .or_else(|| std::env::current_dir().ok())
        .unwrap_or_else(|| PathBuf::from("."))
}

fn user_dir() -> Result<PathBuf, String> {
    let dir = project_root().join("user");
    fs::create_dir_all(&dir).map_err(|e| format!("无法创建 user 目录: {e}"))?;
    Ok(dir)
}

fn safe_file_name(file_name: &str) -> Result<String, String> {
    let name = file_name.trim();
    if name.is_empty()
        || name.contains('/')
        || name.contains('\\')
        || name.contains("..")
        || name.contains(':')
    {
        return Err("非法文件名".into());
    }
    if !name.to_lowercase().ends_with(".json") {
        return Err("仅允许 .json 备份文件".into());
    }
    Ok(name.to_string())
}

#[tauri::command]
async fn proxy_request(
    method: String,
    url: String,
    headers: HashMap<String, String>,
    body: Option<String>,
) -> Result<ProxyResponse, String> {
    if !(url.starts_with("http://") || url.starts_with("https://")) {
        return Err("只支持 http/https 请求".into());
    }
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(45))
        .build()
        .map_err(|e| e.to_string())?;
    let m = reqwest::Method::from_bytes(method.trim().to_uppercase().as_bytes())
        .map_err(|e| format!("无效请求方法: {e}"))?;
    let mut req = client.request(m, &url);
    for (k, v) in headers {
        let lk = k.to_lowercase();
        if lk == "host" || lk == "content-length" || lk == "connection" {
            continue;
        }
        if let (Ok(name), Ok(val)) = (
            reqwest::header::HeaderName::from_bytes(k.as_bytes()),
            reqwest::header::HeaderValue::from_str(&v),
        ) {
            req = req.header(name, val);
        }
    }
    if let Some(b) = body {
        req = req.body(b);
    }
    let res = req.send().await.map_err(|e| format!("请求失败: {e}"))?;
    let status = res.status();
    let status_text = status.canonical_reason().unwrap_or("").to_string();
    let mut out_headers = HashMap::new();
    for (k, v) in res.headers() {
        if let Ok(s) = v.to_str() {
            out_headers.insert(k.as_str().to_string(), s.to_string());
        }
    }
    let text = res.text().await.map_err(|e| format!("读取响应失败: {e}"))?;
    Ok(ProxyResponse {
        status: status.as_u16(),
        status_text,
        headers: out_headers,
        body: text,
    })
}

#[tauri::command]
fn user_backup_dir() -> Result<String, String> {
    Ok(user_dir()?.to_string_lossy().to_string())
}

#[tauri::command]
fn save_user_backup(file_name: String, content: String) -> Result<String, String> {
    let name = safe_file_name(&file_name)?;
    let path = user_dir()?.join(name);
    fs::write(&path, content.as_bytes()).map_err(|e| format!("写入备份失败: {e}"))?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
fn list_user_backups() -> Result<Vec<BackupFile>, String> {
    let dir = user_dir()?;
    let mut out = Vec::new();
    if let Ok(rd) = fs::read_dir(&dir) {
        for entry in rd.flatten() {
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let name = entry.file_name().to_string_lossy().to_string();
            if !name.to_lowercase().ends_with(".json") {
                continue;
            }
            let meta = entry.metadata().ok();
            let size = meta.as_ref().map(|m| m.len()).unwrap_or(0);
            let modified = meta
                .and_then(|m| m.modified().ok())
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);
            out.push(BackupFile {
                name,
                size,
                modified,
            });
        }
    }
    out.sort_by(|a, b| b.modified.cmp(&a.modified).then(a.name.cmp(&b.name)));
    Ok(out)
}

#[tauri::command]
fn read_user_backup(file_name: String) -> Result<String, String> {
    let name = safe_file_name(&file_name)?;
    let path = user_dir()?.join(name);
    fs::read_to_string(&path).map_err(|e| format!("读取备份失败: {e}"))
}

#[tauri::command]
fn delete_user_backup(file_name: String) -> Result<(), String> {
    let name = safe_file_name(&file_name)?;
    let path = user_dir()?.join(name);
    if path.exists() {
        fs::remove_file(&path).map_err(|e| format!("删除备份失败: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
fn clear_user_backups() -> Result<(), String> {
    let dir = user_dir()?;
    if let Ok(rd) = fs::read_dir(&dir) {
        for entry in rd.flatten() {
            let path = entry.path();
            if path.is_file()
                && path
                    .extension()
                    .map(|e| e.to_string_lossy().eq_ignore_ascii_case("json"))
                    .unwrap_or(false)
            {
                let _ = fs::remove_file(path);
            }
        }
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            proxy_request,
            user_backup_dir,
            save_user_backup,
            list_user_backups,
            read_user_backup,
            delete_user_backup,
            clear_user_backups
        ])
        .run(tauri::generate_context!())
        .expect("error while running Prompt Forge");
}
