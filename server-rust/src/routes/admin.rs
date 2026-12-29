use crate::error::{ApiError, ApiResult};
use crate::middleware::auth::AuthUser;
use crate::state::AppState;
use crate::utils::json::*;
use axum::{extract::State, response::IntoResponse, Json};
use bson::{doc, Document};
use futures_util::TryStreamExt;
use serde_json::{json, Value};
use std::collections::HashMap;

async fn collect_docs(mut cursor: mongodb::Cursor<Document>) -> ApiResult<Vec<Document>> {
    let mut out = Vec::new();
    while let Some(doc) = cursor.try_next().await? {
        out.push(doc);
    }
    Ok(out)
}

/// GET /api/admindash (admin)
pub async fn admin_dash(
    State(state): State<AppState>,
    user: AuthUser,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["admin"])?;

    let (users_count, expenses_count) = tokio::try_join!(
        async { state.col("users").estimated_document_count().await },
        async { state.col("expenses").estimated_document_count().await }
    )?;

    Ok(Json(json!({
        "userlen": users_count,
        "explen": expenses_count
    })))
}

/// GET /api/adminexp (admin)
pub async fn all_expense(
    State(state): State<AppState>,
    user: AuthUser,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["admin"])?;

    let docs = collect_docs(
        state
            .col("expenses")
            .aggregate(vec![
                doc! { "$sort": { "date": -1, "_id": -1 } },
                doc! { "$lookup": { "from": "users", "localField": "userid", "foreignField": "_id", "as": "userid" } },
                doc! { "$unwind": { "path": "$userid", "preserveNullAndEmptyArrays": true } },
                doc! { "$lookup": { "from": "ledgers", "localField": "ledger", "foreignField": "_id", "as": "ledger" } },
                doc! { "$unwind": { "path": "$ledger", "preserveNullAndEmptyArrays": true } },
                doc! {
                    "$project": {
                        "_id": 1, "date": 1, "amount": 1, "narration": 1, "createdAt": 1, "updatedAt": 1,
                        "userid._id": 1, "userid.name": 1,
                        "ledger._id": 1, "ledger.ledger": 1
                    }
                },
            ])
            .await?,
    )
    .await?;

    Ok(Json(json!({ "explist": docs_to_json(&docs) })))
}

/// GET /api/adminuser (admin)
pub async fn all_user(
    State(state): State<AppState>,
    user: AuthUser,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["admin"])?;

    let (users, expense_counts) = tokio::try_join!(
        async {
            let c = state
                .col("users")
                .find(doc! {})
                .projection(doc! { "password": 0, "refreshTokens": 0 })
                .sort(doc! { "createdAt": -1 })
                .await?;
            collect_docs(c).await
        },
        async {
            let c = state
                .col("expenses")
                .aggregate(vec![doc! { "$group": { "_id": "$userid", "totalExpenses": { "$sum": 1 } } }])
                .await?;
            collect_docs(c).await
        }
    )?;

    let mut count_map: HashMap<String, i64> = HashMap::new();
    for e in expense_counts {
        if let Ok(oid) = e.get_object_id("_id") {
            count_map.insert(oid.to_hex(), bson_num(e.get("totalExpenses")) as i64);
        }
    }

    let mut out = Vec::with_capacity(users.len());
    for u in users {
        let uid = u.get_object_id("_id").map(|o| o.to_hex()).unwrap_or_default();
        let count = *count_map.get(&uid).unwrap_or(&0);
        let mut obj = doc_to_json(&u);
        if let Some(m) = obj.as_object_mut() {
            m.insert("totalExpenses".into(), json!(count));
        }
        out.push(obj);
    }

    Ok(Json(json!({ "users": out })))
}

/// POST /api/adminuserupdate (admin)
pub async fn user_update(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["admin"])?;

    let id = body["id"].as_str().unwrap_or("");
    let name = body["name"].as_str();
    let email = body["email"].as_str();
    let phone = json_num(body.get("phone")).map(|n| n as i64);
    let admin = body["admin"].as_bool();
    let verified = body["verified"].as_bool();
    let vault_enabled = body.get("vaultEnabled").and_then(|v| v.as_bool());

    if id.is_empty() || name.is_none() || phone.is_none() || email.is_none() || admin.is_none() || verified.is_none() {
        return Err(ApiError::unprocessable("All Fields are Required"));
    }
    let oid = to_oid(id)?;
    let is_admin = admin.unwrap();

    let mut set_doc = doc! {
        "name": name.unwrap(),
        "phone": phone.unwrap(),
        "email": email.unwrap(),
        "isadmin": is_admin,
        "isverified": verified.unwrap(),
        "updatedAt": now_bson()
    };
    if let Some(ve) = vault_enabled {
        set_doc.insert("vaultEnabled", if is_admin { true } else { ve });
    } else if is_admin {
        set_doc.insert("vaultEnabled", true);
    }

    let updated = state
        .col("users")
        .find_one_and_update(
            doc! { "_id": oid },
            doc! { "$set": set_doc },
        )
        .await?;

    if updated.is_none() {
        return Err(ApiError::unprocessable("Id Incorrect"));
    }

    Ok(Json(json!({ "message": "User Updated" })))
}

/// POST /api/admin/vault-access (admin)
pub async fn toggle_vault_access(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["admin"])?;

    let id = body["id"].as_str().unwrap_or("");
    let vault_enabled = body["vaultEnabled"]
        .as_bool()
        .ok_or_else(|| ApiError::bad_request("User id and vaultEnabled (boolean) are required"))?;
    if id.is_empty() {
        return Err(ApiError::bad_request("User id and vaultEnabled (boolean) are required"));
    }
    let oid = to_oid(id)?;

    let Some(target) = state
        .col("users")
        .find_one(doc! { "_id": oid })
        .projection(doc! { "isadmin": 1, "userType": 1, "vaultEnabled": 1 })
        .await?
    else {
        return Err(ApiError::not_found("User not found"));
    };

    let target_is_admin = target.get_bool("isadmin").unwrap_or(false)
        || target.get_str("userType").unwrap_or("") == "admin";
    if target_is_admin && !vault_enabled {
        return Err(ApiError::bad_request(
            "Vault access is always enabled for Admin accounts",
        ));
    }

    state
        .col("users")
        .find_one_and_update(
            doc! { "_id": oid },
            doc! { "$set": { "vaultEnabled": vault_enabled, "updatedAt": now_bson() } },
        )
        .await?;

    let msg = if vault_enabled {
        "Vault access enabled for user"
    } else {
        "Vault access disabled for user"
    };
    Ok(Json(json!({ "message": msg, "vaultEnabled": vault_enabled })))
}

/// POST /api/removeuser (admin)
pub async fn remove_user(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["admin"])?;
    let id = body["id"].as_str().unwrap_or("");
    if id.is_empty() {
        return Err(ApiError::unprocessable("Id is Required"));
    }
    let oid = to_oid(id)?;

    let deleted = state
        .col("users")
        .find_one_and_delete(doc! { "_id": oid })
        .await?;
    if deleted.is_none() {
        return Err(ApiError::not_found("User not found"));
    }

    let c_exp = state.col("expenses");
    let c_led = state.col("ledgers");
    let c_acc = state.col("account_ledgers");
    let c_ent = state.col("account_ledger_entries");
    let c_todo = state.col("todos");
    let c_file = state.col("filehandles");
    let c_vault = state.col("vaults");
    let c_vmeta = state.col("vaultmetas");

    let _ = tokio::try_join!(
        c_exp.delete_many(doc! { "userid": oid }),
        c_led.delete_many(doc! { "userid": oid }),
        c_acc.delete_many(doc! { "userid": oid }),
        c_ent.delete_many(doc! { "userid": oid }),
        c_todo.delete_many(doc! { "userid": oid }),
        c_file.delete_many(doc! { "userid": oid }),
        c_vault.delete_many(doc! { "userId": oid }),
        c_vmeta.delete_many(doc! { "userId": oid }),
    );

    Ok(Json(json!({ "message": "User Removed" })))
}
