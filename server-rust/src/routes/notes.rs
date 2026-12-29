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

/// GET /api/category
pub async fn get_categories(
    State(state): State<AppState>,
    user: AuthUser,
) -> ApiResult<impl IntoResponse> {
    let uid = to_oid(&user.user_id)?;

    let pipeline = vec![
        doc! { "$match": { "userId": uid } },
        doc! { "$sort": { "createdAt": 1 } },
        doc! {
            "$lookup": {
                "from": "sections",
                "localField": "_id",
                "foreignField": "category",
                "as": "sections",
                "pipeline": [
                    { "$sort": { "createdAt": 1 } },
                    {
                        "$lookup": {
                            "from": "items",
                            "localField": "_id",
                            "foreignField": "sectionId",
                            "as": "items",
                            "pipeline": [{ "$sort": { "createdAt": 1 } }]
                        }
                    }
                ]
            }
        },
    ];

    let mut cursor = state.col("categories").aggregate(pipeline).await?;
    let mut categories: Vec<Document> = Vec::new();
    while let Some(d) = cursor.try_next().await? {
        categories.push(d);
    }

    Ok(Json(json!({
        "success": true,
        "data": { "categories": docs_to_json(&categories) }
    })))
}

/// POST /api/category (admin)
pub async fn create_category(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["admin"])?;
    let uid = to_oid(&user.user_id)?;
    let name = body["name"].as_str().unwrap_or("").trim();
    if name.is_empty() {
        return Err(ApiError::bad_request("Category name is required"));
    }

    let now = now_bson();
    let mut cat = doc! { "name": name, "userId": uid, "createdAt": now, "updatedAt": now };
    match state.col("categories").insert_one(cat.clone()).await {
        Ok(res) => {
            cat.insert("_id", res.inserted_id);
            Ok((
                StatusCode::CREATED,
                Json(json!({ "success": true, "data": doc_to_json(&cat) })),
            ))
        }
        Err(e) => {
            if e.to_string().contains("E11000") {
                Err(ApiError::bad_request("Category already exists for this user"))
            } else {
                Err(e.into())
            }
        }
    }
}

/// PUT /api/category/{id} (admin)
pub async fn update_category(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["admin"])?;
    let uid = to_oid(&user.user_id)?;
    let oid = to_oid(&id)?;
    let name = body["name"].as_str().unwrap_or("").trim();
    if name.is_empty() {
        return Err(ApiError::bad_request("Category name is required"));
    }

    let Some(updated) = state
        .col("categories")
        .find_one_and_update(
            doc! { "_id": oid, "userId": uid },
            doc! { "$set": { "name": name, "updatedAt": now_bson() } },
        )
        .return_document(mongodb::options::ReturnDocument::After)
        .await?
    else {
        return Err(ApiError::not_found("Category not found"));
    };

    Ok(Json(json!({ "success": true, "data": doc_to_json(&updated) })))
}

/// DELETE /api/category/{id} (admin)
pub async fn delete_category(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<String>,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["admin"])?;
    let uid = to_oid(&user.user_id)?;
    let oid = to_oid(&id)?;

    let deleted = state
        .col("categories")
        .find_one_and_delete(doc! { "_id": oid, "userId": uid })
        .await?;
    if deleted.is_none() {
        return Err(ApiError::not_found("Category not found"));
    }

    Ok(Json(json!({
        "success": true,
        "message": "Category deleted successfully"
    })))
}

/// POST /api/section (admin)
pub async fn create_section(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["admin"])?;
    let uid = to_oid(&user.user_id)?;
    let name = body["name"].as_str().unwrap_or("").trim();
    let sec_type = body["type"].as_str().unwrap_or("dsa");
    let cat_oid = to_oid(body["category"].as_str().unwrap_or(""))?;
    if name.is_empty() {
        return Err(ApiError::bad_request("Section name is required"));
    }

    let now = now_bson();
    let mut section = doc! {
        "name": name,
        "type": sec_type,
        "category": cat_oid,
        "userId": uid,
        "createdAt": now,
        "updatedAt": now
    };
    let res = state.col("sections").insert_one(section.clone()).await?;
    section.insert("_id", res.inserted_id);

    Ok((
        StatusCode::CREATED,
        Json(json!({ "success": true, "data": doc_to_json(&section) })),
    ))
}

/// PUT /api/section/{id} (admin)
pub async fn update_section(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["admin"])?;
    let uid = to_oid(&user.user_id)?;
    let oid = to_oid(&id)?;

    let mut set_doc = doc! { "updatedAt": now_bson() };
    if let Some(n) = body["name"].as_str() {
        set_doc.insert("name", n.trim());
    }
    if let Some(t) = body["type"].as_str() {
        set_doc.insert("type", t);
    }
    if let Some(c) = body["category"].as_str().and_then(try_oid) {
        set_doc.insert("category", c);
    }

    let Some(updated) = state
        .col("sections")
        .find_one_and_update(doc! { "_id": oid, "userId": uid }, doc! { "$set": set_doc })
        .return_document(mongodb::options::ReturnDocument::After)
        .await?
    else {
        return Err(ApiError::not_found("Section not found"));
    };

    Ok(Json(json!({ "success": true, "data": doc_to_json(&updated) })))
}

/// DELETE /api/section/{id} (admin)
pub async fn delete_section(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<String>,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["admin"])?;
    let uid = to_oid(&user.user_id)?;
    let oid = to_oid(&id)?;

    let deleted = state
        .col("sections")
        .find_one_and_delete(doc! { "_id": oid, "userId": uid })
        .await?;
    if deleted.is_none() {
        return Err(ApiError::not_found("Section not found"));
    }

    Ok(Json(json!({
        "success": true,
        "message": "Section deleted"
    })))
}
