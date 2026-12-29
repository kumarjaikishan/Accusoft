use crate::error::{ApiError, ApiResult};
use crate::middleware::auth::AuthUser;
use axum::{
    extract::Path,
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use chrono::Utc;
use serde_json::{json, Value};
use std::time::Instant;
use tokio::process::Command;

/// GET /api/health
pub async fn health() -> impl IntoResponse {
    Json(json!({
        "status": "ok",
        "runtime": "rust",
        "server": "accusoft-server-rust",
        "timestamp": Utc::now().to_rfc3339()
    }))
}

fn busy_wait_ms(delay_ms: u64) -> u64 {
    let start = Instant::now();
    let mut j: u64 = 0;
    while start.elapsed().as_millis() < delay_ms as u128 {
        j = j.wrapping_add(1);
    }
    j
}

/// POST /api/stillslow (admin benchmark — intentionally CPU bound)
pub async fn still_slow(
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["admin"])?;
    let delay = body["delay"].as_u64().unwrap_or(0).min(15_000);
    let _ = busy_wait_ms(delay);
    Ok(Json(json!({ "message": format!("Server Slow By {delay}") })))
}

/// POST /api/slow (admin benchmark — offloaded to dedicated worker thread pool)
pub async fn slow(
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["admin"])?;
    let delay = body["delay"].as_u64().unwrap_or(0).min(15_000);
    let _ = tokio::task::spawn_blocking(move || busy_wait_ms(delay))
        .await
        .map_err(|e| ApiError::internal(format!("Worker error: {e}")))?;
    Ok(Json(json!({ "message": format!("slow page by {delay}") })))
}

async fn run_deploy(raw_target: &str) -> impl IntoResponse {
    let sanitized: String = raw_target
        .to_lowercase()
        .trim()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .collect();
    let project = if sanitized.is_empty() {
        "accusoft".to_string()
    } else {
        sanitized
    };
    let script_path = format!("/home/ubuntu/scripts/{project}.sh");

    if cfg!(windows) {
        let simulated = [
            format!("🚀 [{}] Local Test Mode (Windows / Rust)", Utc::now().format("%H:%M:%S")),
            format!("📁 Executing: bash {script_path}"),
            format!("📦 Project: {}", project.to_uppercase()),
            "🌐 Pulling git, syncing build & restarting PM2... (Simulated)".to_string(),
            format!("✅ Deployed {project} successfully!"),
        ]
        .join("\n");
        return (
            StatusCode::OK,
            Json(json!({
                "success": true,
                "message": format!("Deployed {project} successfully!"),
                "logs": simulated,
                "output": simulated
            })),
        );
    }

    let output = tokio::time::timeout(
        std::time::Duration::from_secs(120),
        Command::new("bash").arg(&script_path).output(),
    )
    .await;

    match output {
        Ok(Ok(out)) if out.status.success() => {
            let stdout = String::from_utf8_lossy(&out.stdout).to_string();
            let logs = if stdout.is_empty() {
                format!("Deployed {project} successfully!")
            } else {
                stdout.clone()
            };
            (
                StatusCode::OK,
                Json(json!({
                    "success": true,
                    "message": format!("Deployed {project} successfully!"),
                    "logs": logs,
                    "output": stdout
                })),
            )
        }
        Ok(Ok(out)) => {
            let stderr = String::from_utf8_lossy(&out.stderr).to_string();
            let stdout = String::from_utf8_lossy(&out.stdout).to_string();
            let logs = if !stderr.is_empty() { stderr } else { stdout };
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({
                    "success": false,
                    "message": format!("Deployment failed for {project}"),
                    "error": format!("Exit status: {}", out.status),
                    "logs": logs
                })),
            )
        }
        Ok(Err(e)) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({
                "success": false,
                "message": format!("Deployment failed for {project}"),
                "error": e.to_string(),
                "logs": e.to_string()
            })),
        ),
        Err(_) => (
            StatusCode::GATEWAY_TIMEOUT,
            Json(json!({
                "success": false,
                "message": format!("Deployment timed out for {project}"),
                "error": "Timed out after 120s",
                "logs": "Deployment script timed out after 120s"
            })),
        ),
    }
}

/// POST /api/admin/deploy
pub async fn trigger_deploy_body(
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["admin"])?;
    let target = body["target"].as_str().unwrap_or("accusoft");
    Ok(run_deploy(target).await)
}

/// ANY /api/admin/deploy/{project} & /api/deploy/{project}
pub async fn trigger_deploy_param(
    user: AuthUser,
    Path(project): Path<String>,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["admin"])?;
    Ok(run_deploy(&project).await)
}
