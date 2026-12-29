use crate::error::{ApiError, ApiResult};
use crate::middleware::auth::AuthUser;
use crate::state::AppState;
use crate::utils::json::*;
use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use bson::{doc, Bson, Document};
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

/// GET /api/util/todos
pub async fn get_todos(
    State(state): State<AppState>,
    user: AuthUser,
    Query(q): Query<HashMap<String, String>>,
) -> ApiResult<impl IntoResponse> {
    let uid = to_oid(&user.user_id)?;
    let mut filter = doc! { "userid": uid };

    if let Some(status) = q.get("status") {
        if status == "completed" {
            filter.insert("completed", true);
        } else if status == "pending" {
            filter.insert("completed", false);
        }
    }

    if let Some(priority) = q.get("priority") {
        if !priority.is_empty() && priority != "all" {
            filter.insert("priority", priority.to_uppercase());
        }
    }

    if let Some(search) = q.get("search") {
        let trimmed = search.trim();
        if !trimmed.is_empty() {
            let safe = regex_escape(trimmed);
            let rx = Bson::RegularExpression(bson::Regex {
                pattern: safe,
                options: "i".to_string(),
            });
            filter.insert(
                "$or",
                vec![
                    doc! { "title": rx.clone() },
                    doc! { "description": rx.clone() },
                    doc! { "tags": { "$in": [rx] } },
                ],
            );
        }
    }

    let col = state.col("todos");
    let (todos, stats_docs) = tokio::try_join!(
        async {
            let c = col
                .find(filter)
                .sort(doc! { "completed": 1, "dueDate": 1, "createdAt": -1 })
                .await?;
            collect_docs(c).await
        },
        async {
            let c = col
                .aggregate(vec![
                    doc! { "$match": { "userid": uid } },
                    doc! {
                        "$group": {
                            "_id": Bson::Null,
                            "total": { "$sum": 1 },
                            "completed": { "$sum": { "$cond": ["$completed", 1, 0] } },
                            "pending": { "$sum": { "$cond": ["$completed", 0, 1] } },
                            "urgent": {
                                "$sum": {
                                    "$cond": [
                                        { "$and": [{ "$eq": ["$completed", false] }, { "$eq": ["$priority", "URGENT"] }] },
                                        1, 0
                                    ]
                                }
                            }
                        }
                    },
                ])
                .await?;
            collect_docs(c).await
        }
    )?;

    let s = stats_docs.first();
    Ok(Json(json!({
        "success": true,
        "stats": {
            "total": s.map(|d| bson_num(d.get("total")) as i64).unwrap_or(0),
            "completed": s.map(|d| bson_num(d.get("completed")) as i64).unwrap_or(0),
            "pending": s.map(|d| bson_num(d.get("pending")) as i64).unwrap_or(0),
            "urgent": s.map(|d| bson_num(d.get("urgent")) as i64).unwrap_or(0),
        },
        "todos": docs_to_json(&todos)
    })))
}

/// POST /api/util/todos
pub async fn create_todo(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    let uid = to_oid(&user.user_id)?;
    let title = body["title"].as_str().unwrap_or("").trim();
    if title.is_empty() {
        return Err(ApiError::bad_request("Title is required"));
    }

    let description = body["description"].as_str().unwrap_or("").trim();
    let priority = body["priority"].as_str().unwrap_or("MEDIUM").to_uppercase();
    let due_date = body["dueDate"]
        .as_str()
        .and_then(parse_date)
        .map(Bson::DateTime)
        .unwrap_or(Bson::Null);
    let tags: Vec<String> = body["tags"]
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str().map(|s| s.trim().to_string()))
                .filter(|s| !s.is_empty())
                .collect()
        })
        .unwrap_or_default();

    let now = now_bson();
    let mut doc = doc! {
        "userid": uid,
        "title": title,
        "description": description,
        "completed": false,
        "priority": priority,
        "dueDate": due_date,
        "tags": tags,
        "createdAt": now,
        "updatedAt": now
    };

    let inserted = state.col("todos").insert_one(doc.clone()).await?;
    doc.insert("_id", inserted.inserted_id);

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "success": true,
            "message": "Task created successfully",
            "todo": doc_to_json(&doc)
        })),
    ))
}

/// PUT /api/util/todos/{id}
pub async fn update_todo(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    let uid = to_oid(&user.user_id)?;
    let oid = to_oid(&id)?;

    let mut set_doc = doc! { "updatedAt": now_bson() };
    if let Some(t) = body["title"].as_str() {
        set_doc.insert("title", t.trim());
    }
    if let Some(d) = body["description"].as_str() {
        set_doc.insert("description", d.trim());
    }
    if let Some(p) = body["priority"].as_str() {
        set_doc.insert("priority", p.to_uppercase());
    }
    if body.get("dueDate").is_some() {
        let dd = body["dueDate"]
            .as_str()
            .and_then(parse_date)
            .map(Bson::DateTime)
            .unwrap_or(Bson::Null);
        set_doc.insert("dueDate", dd);
    }
    if let Some(arr) = body["tags"].as_array() {
        let tags: Vec<String> = arr
            .iter()
            .filter_map(|v| v.as_str().map(|s| s.trim().to_string()))
            .filter(|s| !s.is_empty())
            .collect();
        set_doc.insert("tags", tags);
    }
    if let Some(c) = body["completed"].as_bool() {
        set_doc.insert("completed", c);
    }

    let Some(updated) = state
        .col("todos")
        .find_one_and_update(doc! { "_id": oid, "userid": uid }, doc! { "$set": set_doc })
        .return_document(mongodb::options::ReturnDocument::After)
        .await?
    else {
        return Err(ApiError::not_found("Task not found"));
    };

    Ok(Json(json!({
        "success": true,
        "message": "Task updated successfully",
        "todo": doc_to_json(&updated)
    })))
}

/// PATCH /api/util/todos/{id}/toggle
pub async fn toggle_todo(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<String>,
) -> ApiResult<impl IntoResponse> {
    let uid = to_oid(&user.user_id)?;
    let oid = to_oid(&id)?;

    let Some(updated) = state
        .col("todos")
        .find_one_and_update(
            doc! { "_id": oid, "userid": uid },
            vec![doc! { "$set": { "completed": { "$not": "$completed" }, "updatedAt": now_bson() } }],
        )
        .return_document(mongodb::options::ReturnDocument::After)
        .await?
    else {
        return Err(ApiError::not_found("Task not found"));
    };

    let completed = updated.get_bool("completed").unwrap_or(false);
    Ok(Json(json!({
        "success": true,
        "message": if completed { "Task marked as completed" } else { "Task marked as pending" },
        "todo": doc_to_json(&updated)
    })))
}

/// DELETE /api/util/todos/{id}
pub async fn delete_todo(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<String>,
) -> ApiResult<impl IntoResponse> {
    let uid = to_oid(&user.user_id)?;
    let oid = to_oid(&id)?;

    let deleted = state
        .col("todos")
        .find_one_and_delete(doc! { "_id": oid, "userid": uid })
        .await?;
    if deleted.is_none() {
        return Err(ApiError::not_found("Task not found"));
    }

    Ok(Json(json!({
        "success": true,
        "message": "Task deleted successfully"
    })))
}

/// POST /api/util/todos/clear-completed
pub async fn clear_completed(
    State(state): State<AppState>,
    user: AuthUser,
) -> ApiResult<impl IntoResponse> {
    let uid = to_oid(&user.user_id)?;
    let result = state
        .col("todos")
        .delete_many(doc! { "userid": uid, "completed": true })
        .await?;

    Ok(Json(json!({
        "success": true,
        "message": format!("Cleared {} completed task(s)", result.deleted_count)
    })))
}
