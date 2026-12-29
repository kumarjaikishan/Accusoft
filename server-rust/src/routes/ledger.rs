use crate::error::{ApiError, ApiResult};
use crate::middleware::auth::AuthUser;
use crate::state::AppState;
use crate::utils::json::*;
use axum::{extract::State, http::StatusCode, response::IntoResponse, Json};
use bson::doc;
use serde_json::{json, Value};

/// POST /api/addledger
pub async fn add_ledger(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    let uid = to_oid(&user.user_id)?;
    let ledger_name = body["ledger"].as_str().unwrap_or("").trim();
    if ledger_name.is_empty() {
        return Err(ApiError::bad_request("All Fields are Required"));
    }
    let budget = json_num(body.get("budget")).unwrap_or(0.0);

    let col = state.col("ledgers");
    if col
        .find_one(doc! { "userid": uid, "ledger": ledger_name })
        .await?
        .is_some()
    {
        return Err(ApiError::bad_request(format!("{ledger_name} Already Exist")));
    }

    let now = now_bson();
    col.insert_one(doc! {
        "userid": uid,
        "ledger": ledger_name,
        "budget": budget,
        "createdAt": now,
        "updatedAt": now
    })
    .await?;

    Ok(Json(json!({ "message": "Ledger Added " })))
}

/// POST /api/updateledger
pub async fn update_ledger(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["user", "admin"])?;
    let uid = to_oid(&user.user_id)?;
    let ledger_id_str = body["ledger_id"].as_str().unwrap_or("");
    let new_ledger = body["newledger"].as_str().unwrap_or("").trim();
    if ledger_id_str.is_empty() || new_ledger.is_empty() {
        return Err(ApiError::bad_request("All Fields are Required"));
    }
    let ledger_oid = to_oid(ledger_id_str)?;
    let new_budget = json_num(body.get("newbudget")).unwrap_or(0.0);

    let col = state.col("ledgers");
    if col
        .find_one(doc! { "userid": uid, "ledger": new_ledger, "_id": { "$ne": ledger_oid } })
        .await?
        .is_some()
    {
        return Err(ApiError::new(
            StatusCode::from_u16(421).unwrap(),
            format!("{new_ledger} Already Exists"),
        ));
    }

    let updated = col
        .find_one_and_update(
            doc! { "_id": ledger_oid, "userid": uid },
            doc! { "$set": { "ledger": new_ledger, "budget": new_budget, "updatedAt": now_bson() } },
        )
        .await?;

    if updated.is_none() {
        return Err(ApiError::unprocessable("Ledger Id not Valid"));
    }

    Ok(Json(json!({ "message": "Ledger Updated" })))
}

/// POST /api/mergeledger
pub async fn merge_ledger(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["user", "admin"])?;
    let uid = to_oid(&user.user_id)?;
    let ledger_id_str = body["ledger_id"].as_str().unwrap_or("");
    let new_ledger = body["newledger"].as_str().unwrap_or("").trim();
    if ledger_id_str.is_empty() || new_ledger.is_empty() {
        return Err(ApiError::bad_request("All Fields are Required"));
    }
    let source_oid = to_oid(ledger_id_str)?;

    let col = state.col("ledgers");
    let Some(target) = col
        .find_one(doc! { "userid": uid, "ledger": new_ledger })
        .await?
    else {
        return Err(ApiError::not_found("Target ledger not found"));
    };
    let target_oid = target.get_object_id("_id")?;
    if target_oid == source_oid {
        return Err(ApiError::bad_request("Cannot merge a ledger into itself"));
    }

    let deleted = col
        .find_one_and_delete(doc! { "_id": source_oid, "userid": uid })
        .await?;
    if deleted.is_none() {
        return Err(ApiError::not_found("Source ledger not found"));
    }

    state
        .col("expenses")
        .update_many(
            doc! { "ledger": source_oid, "userid": uid },
            doc! { "$set": { "ledger": target_oid } },
        )
        .await?;

    Ok(Json(json!({ "message": "Ledger Merged" })))
}

/// POST /api/deleteledger
pub async fn delete_ledger(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["user", "admin"])?;
    let uid = to_oid(&user.user_id)?;
    let ledger_id_str = body["ledgerid"].as_str().unwrap_or("");
    if ledger_id_str.is_empty() {
        return Err(ApiError::bad_request("Ledger Id Required"));
    }
    let ledger_oid = to_oid(ledger_id_str)?;

    let deleted = state
        .col("ledgers")
        .find_one_and_delete(doc! { "_id": ledger_oid, "userid": uid })
        .await?;
    if deleted.is_none() {
        return Err(ApiError::not_found("Id not Valid"));
    }

    state
        .col("expenses")
        .delete_many(doc! { "ledger": ledger_oid, "userid": uid })
        .await?;

    Ok(Json(json!({ "message": "Ledger Deleted" })))
}
