use crate::config::Config;
use chrono::Utc;
use reqwest::multipart::{Form, Part};
use sha1::{Digest, Sha1};

fn sha1_hex(input: &str) -> String {
    let mut hasher = Sha1::new();
    hasher.update(input.as_bytes());
    hex::encode(hasher.finalize())
}

pub async fn upload_image(
    http: &reqwest::Client,
    config: &Config,
    bytes: Vec<u8>,
    filename: &str,
    folder: &str,
) -> Result<String, String> {
    if config.cloudinary_api_key.is_empty() || config.cloudinary_api_secret.is_empty() {
        return Err("Cloudinary credentials not configured".to_string());
    }

    let timestamp = Utc::now().timestamp().to_string();
    let to_sign = format!("folder={folder}&timestamp={timestamp}{}", config.cloudinary_api_secret);
    let signature = sha1_hex(&to_sign);

    let part = Part::bytes(bytes).file_name(filename.to_string());
    let form = Form::new()
        .part("file", part)
        .text("folder", folder.to_string())
        .text("timestamp", timestamp)
        .text("api_key", config.cloudinary_api_key.clone())
        .text("signature", signature);

    let url = format!(
        "https://api.cloudinary.com/v1_1/{}/image/upload",
        config.cloudinary_cloud_name
    );

    let resp = http
        .post(&url)
        .multipart(form)
        .send()
        .await
        .map_err(|e| format!("Cloudinary upload error: {e}"))?;

    let status = resp.status();
    let body: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| format!("Invalid Cloudinary response: {e}"))?;

    if !status.is_success() {
        let msg = body["error"]["message"].as_str().unwrap_or("Upload failed");
        return Err(msg.to_string());
    }

    body["secure_url"]
        .as_str()
        .map(|s| s.to_string())
        .ok_or_else(|| "Cloudinary response missing secure_url".to_string())
}

pub async fn destroy_by_secure_url(
    http: &reqwest::Client,
    config: &Config,
    secure_url: &str,
) -> Result<(), String> {
    if config.cloudinary_api_key.is_empty() || config.cloudinary_api_secret.is_empty() {
        return Ok(());
    }

    let marker = "/upload/v";
    let Some(idx) = secure_url.find(marker) else {
        return Ok(());
    };
    let rest = &secure_url[idx + marker.len()..];
    let Some(slash) = rest.find('/') else {
        return Ok(());
    };
    let path_with_ext = &rest[slash + 1..];
    let public_id = match path_with_ext.rfind('.') {
        Some(dot) => &path_with_ext[..dot],
        None => path_with_ext,
    };
    if public_id.is_empty() {
        return Ok(());
    }

    let timestamp = Utc::now().timestamp().to_string();
    let to_sign = format!(
        "public_id={public_id}&timestamp={timestamp}{}",
        config.cloudinary_api_secret
    );
    let signature = sha1_hex(&to_sign);

    let url = format!(
        "https://api.cloudinary.com/v1_1/{}/image/destroy",
        config.cloudinary_cloud_name
    );

    let params = [
        ("public_id", public_id),
        ("timestamp", timestamp.as_str()),
        ("api_key", config.cloudinary_api_key.as_str()),
        ("signature", signature.as_str()),
    ];

    let _ = http.post(&url).form(&params).send().await;
    Ok(())
}
