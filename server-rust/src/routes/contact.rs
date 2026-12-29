use crate::error::{ApiError, ApiResult};
use crate::middleware::auth::{client_ip, AuthUser};
use crate::state::AppState;
use crate::utils::json::*;
use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    response::IntoResponse,
    Json,
};
use bson::{doc, Document};
use futures_util::TryStreamExt;
use serde_json::{json, Value};
use std::time::Duration;

/// POST /api/contact (public, rate-limited)
pub async fn submit_contact(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    let key = format!("contact:{}", client_ip(&headers));
    if !state
        .rate_limiter
        .check(key, 10, Duration::from_secs(3600))
        .await
    {
        return Err(ApiError::new(
            StatusCode::TOO_MANY_REQUESTS,
            "Too many contact submissions. Please try again later.",
        ));
    }

    let name = body["name"].as_str().unwrap_or("").trim();
    let email = body["email"].as_str().unwrap_or("").trim().to_lowercase();
    let subject = body["subject"]
        .as_str()
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .unwrap_or("General Inquiry");
    let message = body["message"].as_str().unwrap_or("").trim();

    if name.is_empty() || email.is_empty() || message.is_empty() {
        return Err(ApiError::bad_request("Name, email, and message are required."));
    }

    let res = state
        .col("contacts")
        .insert_one(doc! {
            "name": name,
            "email": email,
            "subject": subject,
            "message": message,
            "status": "unread",
            "createdAt": now_bson()
        })
        .await?;

    let contact_id = res
        .inserted_id
        .as_object_id()
        .map(|o| o.to_hex())
        .unwrap_or_default();

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "message": "Your message has been received successfully!",
            "contactId": contact_id
        })),
    ))
}

/// GET /api/admin/contacts (admin)
pub async fn get_all_contacts(
    State(state): State<AppState>,
    user: AuthUser,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["admin"])?;

    let mut cursor = state
        .col("contacts")
        .find(doc! {})
        .sort(doc! { "createdAt": -1 })
        .await?;
    let mut contacts: Vec<Document> = Vec::new();
    while let Some(d) = cursor.try_next().await? {
        contacts.push(d);
    }

    Ok(Json(json!({ "contacts": docs_to_json(&contacts) })))
}

/// PUT /api/admin/contacts/{id} (admin)
pub async fn update_contact_status(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["admin"])?;
    let oid = to_oid(&id)?;
    let status = body["status"].as_str().unwrap_or("");
    if !["unread", "read", "resolved"].contains(&status) {
        return Err(ApiError::bad_request("Invalid status value"));
    }

    let Some(updated) = state
        .col("contacts")
        .find_one_and_update(doc! { "_id": oid }, doc! { "$set": { "status": status } })
        .return_document(mongodb::options::ReturnDocument::After)
        .await?
    else {
        return Err(ApiError::not_found("Contact message not found"));
    };

    Ok(Json(json!({
        "message": "Status updated successfully",
        "contact": doc_to_json(&updated)
    })))
}

/// DELETE /api/admin/contacts/{id} (admin)
pub async fn delete_contact(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<String>,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["admin"])?;
    let oid = to_oid(&id)?;

    let deleted = state
        .col("contacts")
        .find_one_and_delete(doc! { "_id": oid })
        .await?;
    if deleted.is_none() {
        return Err(ApiError::not_found("Contact message not found"));
    }

    Ok(Json(json!({ "message": "Message deleted successfully" })))
}
