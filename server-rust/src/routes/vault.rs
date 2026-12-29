use crate::error::{ApiError, ApiResult};
use crate::middleware::auth::AuthUser;
use crate::state::AppState;
use crate::utils::json::*;
use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use bson::{doc, Document};
use futures_util::TryStreamExt;
use serde_json::{json, Value};

// ZERO-KNOWLEDGE VAULT (FEATURE FLAG + ADMIN DEFAULT)
// Server strictly stores & returns opaque ciphertext + IV. Never decrypts anything.
// Live DB check ensures grants/revocations apply immediately while admins always retain access.
async fn require_vault_access(state: &AppState, user: &AuthUser) -> Result<bson::oid::ObjectId, ApiError> {
    let uid = to_oid(&user.user_id)?;
    let Some(db_user) = state
        .col("users")
        .find_one(doc! { "_id": uid })
        .projection(doc! { "isadmin": 1, "userType": 1, "vaultEnabled": 1 })
        .await?
    else {
        return Err(ApiError::unauthorized("Unauthorized"));
    };

    let is_admin = db_user.get_bool("isadmin").unwrap_or(false)
        || db_user.get_str("userType").unwrap_or("") == "admin";
    let vault_enabled = db_user.get_bool("vaultEnabled").unwrap_or(false);

    if is_admin || vault_enabled {
        return Ok(uid);
    }

    Err(ApiError::forbidden("Vault access is not enabled for your account."))
}

/// GET /api/admin/vault/meta
pub async fn get_vault_meta(
    State(state): State<AppState>,
    user: AuthUser,
) -> ApiResult<impl IntoResponse> {
    let uid = require_vault_access(&state, &user).await?;

    let Some(meta) = state.col("vaultmetas").find_one(doc! { "userId": uid }).await? else {
        return Ok(Json(json!({
            "isInitialized": false,
            "message": "Vault has not been set up yet."
        })));
    };

    Ok(Json(json!({
        "isInitialized": true,
        "salt": meta.get_str("salt").unwrap_or(""),
        "checkCiphertext": meta.get_str("checkCiphertext").unwrap_or(""),
        "checkIv": meta.get_str("checkIv").unwrap_or(""),
        "hint": meta.get_str("hint").unwrap_or("")
    })))
}

/// POST /api/admin/vault/init
pub async fn init_vault(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    let uid = require_vault_access(&state, &user).await?;

    let salt = body["salt"].as_str().unwrap_or("");
    let check_ct = body["checkCiphertext"].as_str().unwrap_or("");
    let check_iv = body["checkIv"].as_str().unwrap_or("");
    let hint = body["hint"].as_str().unwrap_or("");

    if salt.is_empty() || check_ct.is_empty() || check_iv.is_empty() {
        return Err(ApiError::bad_request(
            "Missing cryptographic setup parameters (salt, checkCiphertext, checkIv).",
        ));
    }

    let now = now_bson();
    state
        .col("vaultmetas")
        .find_one_and_update(
            doc! { "userId": uid },
            doc! {
                "$set": {
                    "salt": salt,
                    "checkCiphertext": check_ct,
                    "checkIv": check_iv,
                    "hint": hint,
                    "updatedAt": now
                },
                "$setOnInsert": { "createdAt": now }
            },
        )
        .upsert(true)
        .return_document(mongodb::options::ReturnDocument::After)
        .await?;

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "message": "Vault initialized successfully.",
            "isInitialized": true,
            "salt": salt,
            "checkCiphertext": check_ct,
            "checkIv": check_iv
        })),
    ))
}

/// GET /api/admin/vault/items
pub async fn get_vault_items(
    State(state): State<AppState>,
    user: AuthUser,
) -> ApiResult<impl IntoResponse> {
    let uid = require_vault_access(&state, &user).await?;

    let mut cursor = state
        .col("vaults")
        .find(doc! { "userId": uid })
        .sort(doc! { "updatedAt": -1 })
        .await?;
    let mut items: Vec<Document> = Vec::new();
    while let Some(d) = cursor.try_next().await? {
        items.push(d);
    }

    Ok(Json(json!({
        "count": items.len(),
        "items": docs_to_json(&items)
    })))
}

/// POST /api/admin/vault/item
pub async fn create_vault_item(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    let uid = require_vault_access(&state, &user).await?;

    let name = body["name"].as_str().unwrap_or("").trim();
    let encrypted_data = body["encryptedData"].as_str().unwrap_or("");
    let iv = body["iv"].as_str().unwrap_or("");
    if name.is_empty() || encrypted_data.is_empty() || iv.is_empty() {
        return Err(ApiError::bad_request(
            "Name, encrypted data payload, and IV are required.",
        ));
    }
    let tags: Vec<String> = body["tags"]
        .as_array()
        .map(|a| a.iter().filter_map(|v| v.as_str().map(String::from)).collect())
        .unwrap_or_default();

    let now = now_bson();
    let mut item_doc = doc! {
        "userId": uid,
        "name": name,
        "encryptedData": encrypted_data,
        "iv": iv,
        "tags": tags,
        "createdAt": now,
        "updatedAt": now
    };

    let inserted = state.col("vaults").insert_one(item_doc.clone()).await?;
    item_doc.insert("_id", inserted.inserted_id);

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "message": "Credential saved securely.",
            "item": doc_to_json(&item_doc)
        })),
    ))
}

/// PUT /api/admin/vault/item/{id}
pub async fn update_vault_item(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    let uid = require_vault_access(&state, &user).await?;
    let oid = to_oid(&id)?;

    let name = body["name"].as_str().unwrap_or("").trim();
    let encrypted_data = body["encryptedData"].as_str().unwrap_or("");
    let iv = body["iv"].as_str().unwrap_or("");
    if name.is_empty() || encrypted_data.is_empty() || iv.is_empty() {
        return Err(ApiError::bad_request(
            "Name, encrypted data payload, and IV are required.",
        ));
    }

    let mut set_doc = doc! {
        "name": name,
        "encryptedData": encrypted_data,
        "iv": iv,
        "updatedAt": now_bson()
    };
    if let Some(arr) = body["tags"].as_array() {
        let tags: Vec<String> = arr.iter().filter_map(|v| v.as_str().map(String::from)).collect();
        set_doc.insert("tags", tags);
    }

    let Some(updated) = state
        .col("vaults")
        .find_one_and_update(doc! { "_id": oid, "userId": uid }, doc! { "$set": set_doc })
        .return_document(mongodb::options::ReturnDocument::After)
        .await?
    else {
        return Err(ApiError::not_found("Credential not found or unauthorized."));
    };

    Ok(Json(json!({
        "message": "Credential updated securely.",
        "item": doc_to_json(&updated)
    })))
}

/// DELETE /api/admin/vault/item/{id}
pub async fn delete_vault_item(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<String>,
) -> ApiResult<impl IntoResponse> {
    let uid = require_vault_access(&state, &user).await?;
    let oid = to_oid(&id)?;

    let deleted = state
        .col("vaults")
        .find_one_and_delete(doc! { "_id": oid, "userId": uid })
        .await?;
    if deleted.is_none() {
        return Err(ApiError::not_found("Credential not found or unauthorized."));
    }

    Ok(Json(json!({
        "message": "Credential deleted successfully."
    })))
}
