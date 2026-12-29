use crate::error::{ApiError, ApiResult};
use crate::middleware::auth::{client_ip, AccessClaims, AuthUser, RefreshClaims};
use crate::state::AppState;
use crate::utils::{cloudinary, email, json::*};
use axum::{
    extract::{Multipart, Query, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    response::{Html, IntoResponse, Response},
    Json,
};
use axum_extra::extract::cookie::CookieJar;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use bson::{doc, oid::ObjectId, Bson, DateTime as BsonDateTime, Document};
use chrono::Utc;
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use rand::Rng;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::time::Duration;

fn set_refresh_cookie_header(headers: &mut HeaderMap, token: &str) {
    let val = format!(
        "refreshToken={token}; HttpOnly; Secure; SameSite=None; Path=/; Max-Age={}",
        7 * 24 * 60 * 60
    );
    if let Ok(hv) = HeaderValue::from_str(&val) {
        headers.append(header::SET_COOKIE, hv);
    }
}

fn clear_refresh_cookie_header(headers: &mut HeaderMap) {
    let val = "refreshToken=; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0";
    if let Ok(hv) = HeaderValue::from_str(val) {
        headers.append(header::SET_COOKIE, hv);
    }
}

fn with_cookie_header(token: &str, json_body: Value) -> Response {
    let mut headers = HeaderMap::new();
    set_refresh_cookie_header(&mut headers, token);
    (headers, Json(json_body)).into_response()
}

fn generate_otp() -> String {
    let mut rng = rand::thread_rng();
    let code: u32 = rng.gen_range(100_000..=999_999);
    code.to_string()
}

fn random_hex_token(bytes_len: usize) -> String {
    let mut bytes = vec![0u8; bytes_len];
    rand::thread_rng().fill(&mut bytes[..]);
    hex::encode(bytes)
}

fn generate_access_token(user_doc: &Document, secret: &str) -> ApiResult<String> {
    let id = user_doc
        .get_object_id("_id")
        .map_err(|_| ApiError::internal("User missing _id"))?
        .to_hex();
    let exp = (Utc::now().timestamp() + 10 * 60) as usize; // 10m matching Node.js
    let claims = AccessClaims {
        user_id: id.clone(),
        is_admin: user_doc.get_bool("isadmin").unwrap_or(false),
        name: user_doc.get_str("name").unwrap_or("").to_string(),
        email: user_doc.get_str("email").unwrap_or("").to_string(),
        user_type: user_doc.get_str("userType").unwrap_or("user").to_string(),
        id,
        exp,
    };
    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )
    .map_err(|e| ApiError::internal(format!("Token sign error: {e}")))
}

async fn generate_refresh_token(state: &AppState, user_oid: ObjectId) -> ApiResult<String> {
    let exp = (Utc::now().timestamp() + 15 * 24 * 60 * 60) as usize; // 15d
    let claims = RefreshClaims {
        user_id: user_oid.to_hex(),
        id: user_oid.to_hex(),
        exp,
    };
    let token = encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(state.config.refresh_secret.as_bytes()),
    )
    .map_err(|e| ApiError::internal(format!("Refresh token sign error: {e}")))?;

    let _ = state
        .col("users")
        .update_one(
            doc! { "_id": user_oid },
            doc! { "$push": { "refreshTokens": { "$each": [&token], "$slice": -5 } } },
        )
        .await;

    Ok(token)
}

async fn check_limit(
    state: &AppState,
    headers: &HeaderMap,
    prefix: &str,
    max_req: u32,
    window_secs: u64,
    msg: &str,
) -> ApiResult<()> {
    let key = format!("{}:{}", prefix, client_ip(headers));
    if !state
        .rate_limiter
        .check(key, max_req, Duration::from_secs(window_secs))
        .await
    {
        return Err(ApiError::new(StatusCode::TOO_MANY_REQUESTS, msg));
    }
    Ok(())
}

/// GET /api/jwtcheck
pub async fn jwt_check(_user: AuthUser) -> impl IntoResponse {
    (StatusCode::CREATED, Json(json!({ "message": "ok" })))
}

/// POST /api/signup
pub async fn signup(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    check_limit(
        &state,
        &headers,
        "auth",
        20,
        900,
        "Too many authentication attempts. Please try again later.",
    )
    .await?;

    let name = body["name"].as_str().unwrap_or("").trim();
    let email_raw = body["email"].as_str().unwrap_or("");
    let clean_email = email_raw.to_lowercase().trim().to_string();
    let password = body["password"].as_str().unwrap_or("");
    let phone_val = json_num(body.get("phone")).map(|n| n as i64);

    if name.is_empty() || clean_email.is_empty() || phone_val.is_none() || password.is_empty() {
        return Err(ApiError::bad_request("All fields are required"));
    }

    let users = state.col("users");
    if users
        .find_one(doc! { "email": &clean_email })
        .await?
        .is_some()
    {
        return Err(ApiError::bad_request(
            "Email already exists. Please sign in instead.",
        ));
    }

    let hashed = bcrypt::hash(password, 10)
        .map_err(|e| ApiError::internal(format!("Password hash error: {e}")))?;
    let otp_code = generate_otp();
    let expires_at = BsonDateTime::from_millis(Utc::now().timestamp_millis() + 10 * 60 * 1000);
    let now = now_bson();

    let new_user = doc! {
        "name": name,
        "email": &clean_email,
        "phone": phone_val.unwrap(),
        "password": hashed,
        "refreshTokens": [],
        "googleId": "",
        "authProvider": "local",
        "temptoken": "",
        "imgsrc": "",
        "isadmin": false,
        "userType": "user",
        "isverified": false,
        "otp": {
            "code": &otp_code,
            "expiresAt": expires_at,
            "otpType": "verify_email"
        },
        "cookieConsent": {
            "status": "none",
            "consentDate": Bson::Null
        },
        "lastActivity": Bson::Null,
        "createdAt": now,
        "updatedAt": now
    };

    let inserted = users.insert_one(new_user).await?;
    let user_oid = inserted
        .inserted_id
        .as_object_id()
        .ok_or_else(|| ApiError::internal("Failed to retrieve new user ID"))?;

    // Create default initial ledgers
    let ledgers = state.col("ledgers");
    let _ = ledgers
        .insert_many(vec![
            doc! { "userid": user_oid, "ledger": "general", "createdAt": now, "updatedAt": now },
            doc! { "userid": user_oid, "ledger": "other", "createdAt": now, "updatedAt": now },
        ])
        .await;

    let html = email::verification_otp_html(name, &otp_code, &state.config.frontend_url);
    email::send_email(
        &state.config,
        &clean_email,
        "Your Verification Code • Accusoft",
        html,
    )
    .await
    .map_err(ApiError::internal)?;

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "message": "Account created! Verification OTP sent to your email",
            "email": clean_email,
            "requiresVerification": true
        })),
    ))
}

/// POST /api/login (includes email_auth OTP check for unverified local accounts)
pub async fn login(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> ApiResult<Response> {
    check_limit(
        &state,
        &headers,
        "auth",
        20,
        900,
        "Too many authentication attempts. Please try again later.",
    )
    .await?;

    let email_str = body["email"].as_str().unwrap_or("").to_lowercase().trim().to_string();
    let password = body["password"].as_str().unwrap_or("");
    if email_str.is_empty() || password.is_empty() {
        return Err(ApiError::bad_request("All Fields are Required"));
    }

    let users = state.col("users");
    let Some(user_doc) = users
        .find_one(doc! { "email": &email_str })
        .projection(doc! { "refreshTokens": 0, "otp": 0, "temptoken": 0 })
        .await?
    else {
        return Err(ApiError::bad_request("User not found"));
    };

    let user_oid = user_doc.get_object_id("_id")?;
    let name = user_doc.get_str("name").unwrap_or("").to_string();

    // Match server/middleware/email_auth.js behavior
    if !user_doc.get_bool("isverified").unwrap_or(false) {
        let otp_code = generate_otp();
        let expires_at = BsonDateTime::from_millis(Utc::now().timestamp_millis() + 10 * 60 * 1000);
        users
            .update_one(
                doc! { "_id": user_oid },
                doc! { "$set": { "otp": { "code": &otp_code, "expiresAt": expires_at, "otpType": "verify_email" } } },
            )
            .await?;

        let html = email::verification_otp_html(&name, &otp_code, &state.config.frontend_url);
        email::send_email(
            &state.config,
            &email_str,
            "Your Verification Code • Accusoft",
            html,
        )
        .await
        .map_err(|e| ApiError::internal(format!("Failed to send verification OTP: {e}")))?;

        return Ok((
            StatusCode::OK,
            Json(json!({
                "message": "OTP sent to your email",
                "requiresVerification": true,
                "email": email_str
            })),
        )
            .into_response());
    }

    let hash = user_doc.get_str("password").unwrap_or("");
    let ok = bcrypt::verify(password, hash).unwrap_or(false);
    if !ok {
        return Err(ApiError::bad_request("Incorrect Password"));
    }

    let access_token = generate_access_token(&user_doc, &state.config.jwt_secret)?;
    let refresh_token = generate_refresh_token(&state, user_oid).await?;

    Ok(with_cookie_header(
        &refresh_token,
        json!({
            "message": "Login Successful",
            "token": access_token,
            "userId": user_oid.to_hex(),
            "isadmin": user_doc.get_bool("isadmin").unwrap_or(false),
            "name": name
        }),
    ))
}

/// POST /api/auth/google
pub async fn google_auth(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> ApiResult<Response> {
    check_limit(
        &state,
        &headers,
        "auth",
        20,
        900,
        "Too many authentication attempts. Please try again later.",
    )
    .await?;

    let credential = body["credential"].as_str().unwrap_or("");
    if credential.is_empty() {
        return Err(ApiError::bad_request("Google ID Token credential is required"));
    }

    let payload_b64 = credential
        .split('.')
        .nth(1)
        .ok_or_else(|| ApiError::bad_request("Invalid Google ID Token format"))?;
    let payload_bytes = URL_SAFE_NO_PAD
        .decode(payload_b64)
        .map_err(|_| ApiError::bad_request("Invalid Google ID Token format"))?;
    let payload: Value = serde_json::from_slice(&payload_bytes)
        .map_err(|_| ApiError::bad_request("Invalid Google ID Token format"))?;

    let email_str = payload["email"].as_str().unwrap_or("").to_lowercase().trim().to_string();
    if email_str.is_empty() {
        return Err(ApiError::bad_request(
            "Unable to extract email from Google credential",
        ));
    }

    let name = payload["name"]
        .as_str()
        .or_else(|| payload["given_name"].as_str())
        .map(|s| s.to_string())
        .unwrap_or_else(|| email_str.split('@').next().unwrap_or("User").to_string());
    let picture = payload["picture"].as_str().unwrap_or("").to_string();
    let google_id = payload["sub"].as_str().unwrap_or("").to_string();

    let users = state.col("users");
    let now = now_bson();

    let user_doc = if let Some(existing) = users
        .find_one(doc! { "email": &email_str })
        .projection(doc! { "refreshTokens": 0, "otp": 0, "temptoken": 0 })
        .await?
    {
        let oid = existing.get_object_id("_id")?;
        let mut updates = doc! {};
        if !existing.get_bool("isverified").unwrap_or(false) {
            updates.insert("isverified", true);
        }
        if existing.get_str("googleId").unwrap_or("").is_empty() && !google_id.is_empty() {
            updates.insert("googleId", &google_id);
        }
        if existing.get_str("imgsrc").unwrap_or("").is_empty() && !picture.is_empty() {
            updates.insert("imgsrc", &picture);
        }
        if !updates.is_empty() {
            users
                .find_one_and_update(doc! { "_id": oid }, doc! { "$set": updates })
                .return_document(mongodb::options::ReturnDocument::After)
                .projection(doc! { "refreshTokens": 0, "otp": 0, "temptoken": 0 })
                .await?
                .unwrap_or(existing)
        } else {
            existing
        }
    } else {
        let new_user = doc! {
            "name": &name,
            "email": &email_str,
            "phone": Bson::Null,
            "password": "",
            "refreshTokens": [],
            "googleId": &google_id,
            "authProvider": "google",
            "temptoken": "",
            "imgsrc": &picture,
            "isadmin": false,
            "userType": "user",
            "isverified": true,
            "otp": { "code": "", "expiresAt": Bson::Null, "otpType": "none" },
            "cookieConsent": { "status": "none", "consentDate": Bson::Null },
            "lastActivity": Bson::Null,
            "createdAt": now,
            "updatedAt": now
        };
        let inserted = users.insert_one(new_user.clone()).await?;
        let oid = inserted
            .inserted_id
            .as_object_id()
            .ok_or_else(|| ApiError::internal("Failed to retrieve created user ID"))?;
        let _ = state
            .col("ledgers")
            .insert_many(vec![
                doc! { "userid": oid, "ledger": "general", "createdAt": now, "updatedAt": now },
                doc! { "userid": oid, "ledger": "other", "createdAt": now, "updatedAt": now },
            ])
            .await;
        let mut created = new_user;
        created.insert("_id", oid);
        created
    };

    let user_oid = user_doc.get_object_id("_id")?;
    let access_token = generate_access_token(&user_doc, &state.config.jwt_secret)?;
    let refresh_token = generate_refresh_token(&state, user_oid).await?;

    Ok(with_cookie_header(
        &refresh_token,
        json!({
            "message": "Google sign-in successful!",
            "token": access_token,
            "userId": user_oid.to_hex(),
            "isadmin": user_doc.get_bool("isadmin").unwrap_or(false),
            "name": user_doc.get_str("name").unwrap_or(""),
            "userType": user_doc.get_str("userType").unwrap_or("user")
        }),
    ))
}

/// POST /api/refresh
pub async fn refresh_token(
    State(state): State<AppState>,
    jar: CookieJar,
) -> ApiResult<Response> {
    let Some(cookie) = jar.get("refreshToken") else {
        return Ok(StatusCode::UNAUTHORIZED.into_response());
    };
    let token = cookie.value().to_string();

    let key = DecodingKey::from_secret(state.config.refresh_secret.as_bytes());
    let mut validation = Validation::default();
    validation.validate_exp = true;
    let Ok(data) = decode::<RefreshClaims>(&token, &key, &validation) else {
        return Ok(StatusCode::FORBIDDEN.into_response());
    };

    let Ok(user_oid) = ObjectId::parse_str(&data.claims.user_id) else {
        return Ok(StatusCode::FORBIDDEN.into_response());
    };

    let users = state.col("users");
    let Some(found) = users
        .find_one(doc! { "_id": user_oid })
        .projection(doc! { "_id": 1, "isadmin": 1, "name": 1, "email": 1, "userType": 1, "refreshTokens": 1 })
        .await?
    else {
        return Ok(StatusCode::FORBIDDEN.into_response());
    };

    let has_token = found
        .get_array("refreshTokens")
        .ok()
        .map(|arr| arr.iter().any(|b| b.as_str() == Some(token.as_str())))
        .unwrap_or(false);
    if !has_token {
        return Ok(StatusCode::FORBIDDEN.into_response());
    }

    // Rotate refresh token
    users
        .update_one(
            doc! { "_id": user_oid },
            doc! { "$pull": { "refreshTokens": &token } },
        )
        .await?;

    let access_token = generate_access_token(&found, &state.config.jwt_secret)?;
    let new_refresh = generate_refresh_token(&state, user_oid).await?;

    Ok(with_cookie_header(&new_refresh, json!({ "accessToken": access_token })))
}

/// POST /api/logout
pub async fn logout(State(state): State<AppState>, jar: CookieJar) -> ApiResult<Response> {
    let Some(cookie) = jar.get("refreshToken") else {
        return Ok(Json(json!({ "message": "Already logged out" })).into_response());
    };
    let token = cookie.value().to_string();

    let _ = state
        .col("users")
        .update_one(
            doc! { "refreshTokens": &token },
            doc! { "$pull": { "refreshTokens": &token } },
        )
        .await;

    let mut resp_headers = HeaderMap::new();
    clear_refresh_cookie_header(&mut resp_headers);
    Ok((resp_headers, Json(json!({ "message": "User Logged Out" }))).into_response())
}

/// POST /api/checkmail
pub async fn checkmail(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    let email_str = body["email"].as_str().unwrap_or("").to_lowercase().trim().to_string();
    if email_str.is_empty() {
        return Err(ApiError::bad_request("Please enter your email address"));
    }

    let users = state.col("users");
    let Some(found) = users.find_one(doc! { "email": &email_str }).await? else {
        return Err(ApiError::bad_request("No account found with this email"));
    };

    let otp_code = generate_otp();
    let expires_at = BsonDateTime::from_millis(Utc::now().timestamp_millis() + 10 * 60 * 1000);
    users
        .update_one(
            doc! { "_id": found.get_object_id("_id")? },
            doc! { "$set": { "otp": { "code": &otp_code, "expiresAt": expires_at, "otpType": "reset_password" } } },
        )
        .await?;

    let html = email::reset_password_otp_html(
        found.get_str("name").unwrap_or(""),
        &otp_code,
        &state.config.frontend_url,
    );
    email::send_email(
        &state.config,
        &email_str,
        "Password Reset Code • Accusoft",
        html,
    )
    .await
    .map_err(ApiError::internal)?;

    Ok(Json(json!({
        "message": "Reset OTP sent to your email",
        "email": email_str
    })))
}

/// POST /api/verify-otp
pub async fn verify_otp(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> ApiResult<Response> {
    check_limit(
        &state,
        &headers,
        "otp",
        10,
        900,
        "Too many OTP requests. Please try again later.",
    )
    .await?;

    let email_str = body["email"].as_str().unwrap_or("").to_lowercase().trim().to_string();
    let otp = body["otp"]
        .as_str()
        .map(|s| s.trim().to_string())
        .or_else(|| body["otp"].as_i64().map(|n| n.to_string()))
        .unwrap_or_default();

    if email_str.is_empty() || otp.is_empty() {
        return Err(ApiError::bad_request("Email and OTP are required"));
    }

    let users = state.col("users");
    let Some(found) = users.find_one(doc! { "email": &email_str }).await? else {
        return Err(ApiError::bad_request("User not found"));
    };

    let otp_doc = found
        .get_document("otp")
        .map_err(|_| ApiError::bad_request("No active email verification OTP found"))?;
    let stored_code = otp_doc.get_str("code").unwrap_or("");
    let otp_type = otp_doc.get_str("otpType").unwrap_or("");
    if stored_code.is_empty() || otp_type != "verify_email" {
        return Err(ApiError::bad_request(
            "No active email verification OTP found",
        ));
    }
    if let Ok(exp) = otp_doc.get_datetime("expiresAt") {
        if Utc::now().timestamp_millis() > exp.timestamp_millis() {
            return Err(ApiError::bad_request(
                "OTP has expired. Please click resend.",
            ));
        }
    }
    if stored_code != otp {
        return Err(ApiError::bad_request("Invalid 6-digit verification code"));
    }

    let user_oid = found.get_object_id("_id")?;
    users
        .update_one(
            doc! { "_id": user_oid },
            doc! { "$set": { "isverified": true, "otp": { "code": "", "expiresAt": Bson::Null, "otpType": "none" } } },
        )
        .await?;

    let access_token = generate_access_token(&found, &state.config.jwt_secret)?;
    let refresh_token = generate_refresh_token(&state, user_oid).await?;

    Ok(with_cookie_header(
        &refresh_token,
        json!({
            "message": "Email verified successfully!",
            "token": access_token,
            "userId": user_oid.to_hex(),
            "isadmin": found.get_bool("isadmin").unwrap_or(false),
            "name": found.get_str("name").unwrap_or("")
        }),
    ))
}

/// POST /api/reset-password-otp
pub async fn reset_password_otp(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    check_limit(
        &state,
        &headers,
        "otp",
        10,
        900,
        "Too many OTP requests. Please try again later.",
    )
    .await?;

    let email_str = body["email"].as_str().unwrap_or("").to_lowercase().trim().to_string();
    let otp = body["otp"]
        .as_str()
        .map(|s| s.trim().to_string())
        .or_else(|| body["otp"].as_i64().map(|n| n.to_string()))
        .unwrap_or_default();
    let new_password = body["newPassword"].as_str().unwrap_or("");

    if email_str.is_empty() || otp.is_empty() || new_password.is_empty() {
        return Err(ApiError::bad_request(
            "Email, OTP, and new password are required",
        ));
    }

    let users = state.col("users");
    let Some(found) = users.find_one(doc! { "email": &email_str }).await? else {
        return Err(ApiError::bad_request("User not found"));
    };

    let otp_doc = found
        .get_document("otp")
        .map_err(|_| ApiError::bad_request("No active password reset OTP requested"))?;
    if otp_doc.get_str("code").unwrap_or("").is_empty()
        || otp_doc.get_str("otpType").unwrap_or("") != "reset_password"
    {
        return Err(ApiError::bad_request(
            "No active password reset OTP requested",
        ));
    }
    if let Ok(exp) = otp_doc.get_datetime("expiresAt") {
        if Utc::now().timestamp_millis() > exp.timestamp_millis() {
            return Err(ApiError::bad_request(
                "OTP has expired. Please request a new one.",
            ));
        }
    }
    if otp_doc.get_str("code").unwrap_or("") != otp {
        return Err(ApiError::bad_request("Invalid 6-digit OTP code"));
    }

    let hashed = bcrypt::hash(new_password, 10)
        .map_err(|e| ApiError::internal(format!("Hash error: {e}")))?;

    users
        .update_one(
            doc! { "_id": found.get_object_id("_id")? },
            doc! { "$set": { "password": hashed, "temptoken": "", "otp": { "code": "", "expiresAt": Bson::Null, "otpType": "none" } } },
        )
        .await?;

    Ok(Json(json!({
        "message": "Password reset successfully! You can now sign in."
    })))
}

/// POST /api/resend-otp
pub async fn resend_otp(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    check_limit(
        &state,
        &headers,
        "otp",
        10,
        900,
        "Too many OTP requests. Please try again later.",
    )
    .await?;

    let email_str = body["email"].as_str().unwrap_or("").to_lowercase().trim().to_string();
    let otp_type = body["type"].as_str().unwrap_or("verify_email").to_string();
    if email_str.is_empty() {
        return Err(ApiError::bad_request("Email is required"));
    }

    let users = state.col("users");
    let Some(found) = users.find_one(doc! { "email": &email_str }).await? else {
        return Err(ApiError::bad_request("User not found"));
    };

    let otp_code = generate_otp();
    let expires_at = BsonDateTime::from_millis(Utc::now().timestamp_millis() + 10 * 60 * 1000);
    users
        .update_one(
            doc! { "_id": found.get_object_id("_id")? },
            doc! { "$set": { "otp": { "code": &otp_code, "expiresAt": expires_at, "otpType": &otp_type } } },
        )
        .await?;

    let name = found.get_str("name").unwrap_or("");
    let (subject, html) = if otp_type == "reset_password" {
        (
            "Password Reset Code • Accusoft",
            email::reset_password_otp_html(name, &otp_code, &state.config.frontend_url),
        )
    } else {
        (
            "Your Verification Code • Accusoft",
            email::verification_otp_html(name, &otp_code, &state.config.frontend_url),
        )
    };
    email::send_email(&state.config, &email_str, subject, html)
        .await
        .map_err(ApiError::internal)?;

    Ok(Json(json!({
        "message": "New 6-digit OTP code sent to your email",
        "email": email_str
    })))
}

/// GET /api/verify?id=...
pub async fn verify(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> ApiResult<Html<String>> {
    let id = q.get("id").ok_or_else(|| ApiError::bad_request("UserId is not Valid"))?;
    let oid = to_oid(id).map_err(|_| ApiError::bad_request("UserId is not Valid"))?;

    let Some(found) = state
        .col("users")
        .find_one_and_update(doc! { "_id": oid }, doc! { "$set": { "isverified": true } })
        .await?
    else {
        return Err(ApiError::bad_request("UserId is not Valid"));
    };

    Ok(Html(email::verification_success_html(
        found.get_str("name").unwrap_or(""),
        &state.config.frontend_url,
    )))
}

/// GET /api/passreset (protected)
pub async fn passreset(State(state): State<AppState>, user: AuthUser) -> ApiResult<impl IntoResponse> {
    user.require_role(&["user", "admin"])?;
    let oid = to_oid(&user.user_id)?;
    let temptoken = random_hex_token(24);

    let Some(found) = state
        .col("users")
        .find_one_and_update(doc! { "_id": oid }, doc! { "$set": { "temptoken": &temptoken } })
        .await?
    else {
        return Err(ApiError::bad_request("UserId is Not Valid"));
    };

    let reset_url = format!("{}/resetpassword/{}", state.config.frontend_url, temptoken);
    let html = email::reset_password_link_html(&user.name, &reset_url, &state.config.frontend_url);
    email::send_email(
        &state.config,
        found.get_str("email").unwrap_or(&user.email),
        "Password Reset • Accusoft",
        html,
    )
    .await
    .map_err(ApiError::internal)?;

    Ok(Json(json!({
        "message": "Email sent",
        "extramessage": format!("Email sent successfully to {}, Kindly check inbox or spam to proceed further. Thankyou", user.email)
    })))
}

/// POST /api/setpassword?token=...
pub async fn setpassword(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(q): Query<HashMap<String, String>>,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    check_limit(
        &state,
        &headers,
        "auth",
        20,
        900,
        "Too many authentication attempts. Please try again later.",
    )
    .await?;

    let token = q.get("token").map(|s| s.trim().to_string()).unwrap_or_default();
    let password = body["password"].as_str().unwrap_or("");
    if token.is_empty() {
        return Err(ApiError::bad_request("Reset token is required"));
    }
    if password.len() < 6 {
        return Err(ApiError::bad_request("Password must be at least 6 characters"));
    }

    let users = state.col("users");
    let Some(found) = users.find_one(doc! { "temptoken": &token }).await? else {
        return Err(ApiError::bad_request("Invalid or expired reset link"));
    };

    let hashed = bcrypt::hash(password, 10)
        .map_err(|e| ApiError::internal(format!("Hash error: {e}")))?;

    users
        .update_one(
            doc! { "_id": found.get_object_id("_id")? },
            doc! { "$set": { "password": hashed, "temptoken": "" } },
        )
        .await?;

    Ok(Json(json!({ "message": "Password reset successfully!" })))
}

/// POST /api/photo (multipart upload to Cloudinary)
pub async fn photo(
    State(state): State<AppState>,
    user: AuthUser,
    mut multipart: Multipart,
) -> ApiResult<impl IntoResponse> {
    let mut image_bytes: Option<Vec<u8>> = None;
    let mut filename = "profile.webp".to_string();
    let mut old_image = String::new();

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|e| ApiError::bad_request(format!("Invalid multipart payload: {e}")))?
    {
        match field.name() {
            Some("image") => {
                if let Some(name) = field.file_name() {
                    filename = name.to_string();
                }
                let data = field
                    .bytes()
                    .await
                    .map_err(|e| ApiError::bad_request(format!("Failed reading upload: {e}")))?;
                image_bytes = Some(data.to_vec());
            }
            Some("oldimage") => {
                old_image = field.text().await.unwrap_or_default();
            }
            _ => {}
        }
    }

    let bytes = image_bytes.ok_or_else(|| ApiError::bad_request("No file uploaded."))?;
    let secure_url = cloudinary::upload_image(
        &state.http,
        &state.config,
        bytes,
        &filename,
        "accusoft/profile",
    )
    .await
    .map_err(ApiError::internal)?;

    state
        .col("users")
        .update_one(
            doc! { "_id": to_oid(&user.user_id)? },
            doc! { "$set": { "imgsrc": &secure_url } },
        )
        .await?;

    if !old_image.is_empty() {
        let http = state.http.clone();
        let cfg = state.config.clone();
        tokio::spawn(async move {
            let _ = cloudinary::destroy_by_secure_url(&http, &cfg, &old_image).await;
        });
    }

    Ok((
        StatusCode::CREATED,
        Json(json!({ "message": "photo updated", "url": secure_url })),
    ))
}

/// POST /api/updateuserdetail
pub async fn update_user_detail(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    let name = body["name"].as_str().unwrap_or("").trim();
    let phone_val = json_num(body.get("phone")).map(|n| n as i64);
    if name.is_empty() || phone_val.is_none() {
        return Err(ApiError::bad_request("All Fields are Required"));
    }

    state
        .col("users")
        .update_one(
            doc! { "_id": to_oid(&user.user_id)? },
            doc! { "$set": { "name": name, "phone": phone_val.unwrap() } },
        )
        .await?;

    Ok(Json(json!({
        "message": "Profile Detail Updated Successfully"
    })))
}

/// POST /api/cookieconsent
pub async fn update_cookie_consent(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    let status = body["status"].as_str().unwrap_or("");
    if status != "accepted" && status != "essential_only" {
        return Err(ApiError::bad_request("Invalid cookie consent status"));
    }

    state
        .col("users")
        .update_one(
            doc! { "_id": to_oid(&user.user_id)? },
            doc! { "$set": { "cookieConsent": { "status": status, "consentDate": now_bson() } } },
        )
        .await?;

    Ok(Json(json!({
        "message": "Cookie consent recorded successfully",
        "status": status
    })))
}
