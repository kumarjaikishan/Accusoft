use crate::error::ApiError;
use crate::state::AppState;
use axum::extract::FromRequestParts;
use axum::http::request::Parts;
use jsonwebtoken::{decode, errors::ErrorKind, DecodingKey, Validation};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccessClaims {
    #[serde(rename = "userId")]
    pub user_id: String,
    #[serde(rename = "isAdmin", default)]
    pub is_admin: bool,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub email: String,
    #[serde(rename = "userType", default = "default_user_type")]
    pub user_type: String,
    #[serde(rename = "_id", default)]
    pub id: String,
    pub exp: usize,
}

fn default_user_type() -> String {
    "user".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RefreshClaims {
    #[serde(rename = "userId")]
    pub user_id: String,
    #[serde(rename = "_id", default)]
    pub id: String,
    pub exp: usize,
}

/// Extracted authenticated user mirroring server/middleware/auth_middleware.js.
/// Returns EXACT status codes & messages expected by client/src/utils/apiClient.js:
/// - 401 "Access token expired" when JWT exp has passed (triggers auto-refresh!)
/// - 403 "Invalid Token" when JWT signature/format is invalid
#[derive(Debug, Clone)]
pub struct AuthUser {
    pub user_id: String,
    pub is_admin: bool,
    pub name: String,
    pub email: String,
    pub user_type: String,
}

impl AuthUser {
    pub fn require_role(&self, allowed: &[&str]) -> Result<(), ApiError> {
        if self.user_type.is_empty() {
            return Err(ApiError::unauthorized("Unauthorized"));
        }
        if allowed.contains(&self.user_type.as_str()) {
            return Ok(());
        }
        Err(ApiError::forbidden("Access Denied!"))
    }
}

impl FromRequestParts<AppState> for AuthUser {
    type Rejection = ApiError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let header = parts
            .headers
            .get(axum::http::header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .ok_or_else(|| ApiError::unauthorized("Unauthorizes HTTP, token not provided"))?;

        let token = header.replace("Bearer", "").trim().to_string();
        if token.is_empty() {
            return Err(ApiError::unauthorized("Unauthorizes HTTP, token not provided"));
        }

        let key = DecodingKey::from_secret(state.config.jwt_secret.as_bytes());
        let mut validation = Validation::default();
        validation.validate_exp = true;

        match decode::<AccessClaims>(&token, &key, &validation) {
            Ok(data) => Ok(AuthUser {
                user_id: data.claims.user_id,
                is_admin: data.claims.is_admin,
                name: data.claims.name,
                email: data.claims.email,
                user_type: data.claims.user_type,
            }),
            Err(err) => match err.kind() {
                ErrorKind::ExpiredSignature => Err(ApiError::unauthorized("Access token expired")),
                _ => Err(ApiError::forbidden("Invalid Token")),
            },
        }
    }
}

pub fn client_ip(headers: &axum::http::HeaderMap) -> String {
    headers
        .get("x-forwarded-for")
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.split(',').next())
        .map(|s| s.trim().to_string())
        .or_else(|| {
            headers
                .get("x-real-ip")
                .and_then(|v| v.to_str().ok())
                .map(|s| s.trim().to_string())
        })
        .unwrap_or_else(|| "unknown".to_string())
}
