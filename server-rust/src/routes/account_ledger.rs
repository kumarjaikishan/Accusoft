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
use bson::{doc, oid::ObjectId, Bson, DateTime as BsonDateTime, Document};
use chrono::{Months, NaiveDate, TimeZone, Utc};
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

/// GET /api/util/ledgers
pub async fn get_all_ledgers(
    State(state): State<AppState>,
    user: AuthUser,
) -> ApiResult<impl IntoResponse> {
    let uid = to_oid(&user.user_id)?;

    let (ledgers, summaries) = tokio::try_join!(
        async {
            let c = state
                .col("account_ledgers")
                .aggregate(vec![
                    doc! { "$match": { "userid": uid } },
                    doc! { "$sort": { "name": 1 } },
                    doc! { "$lookup": { "from": "ledgers", "localField": "linkedExpenseLedger", "foreignField": "_id", "as": "linkedExpenseLedger" } },
                    doc! { "$unwind": { "path": "$linkedExpenseLedger", "preserveNullAndEmptyArrays": true } },
                    doc! {
                        "$project": {
                            "_id": 1, "userid": 1, "name": 1, "createdAt": 1, "updatedAt": 1,
                            "linkedExpenseLedger": {
                                "$cond": [
                                    { "$ifNull": ["$linkedExpenseLedger._id", false] },
                                    { "_id": "$linkedExpenseLedger._id", "ledger": "$linkedExpenseLedger.ledger", "budget": "$linkedExpenseLedger.budget" },
                                    Bson::Null
                                ]
                            }
                        }
                    },
                ])
                .await?;
            collect_docs(c).await
        },
        async {
            let c = state
                .col("account_ledger_entries")
                .aggregate(vec![
                    doc! { "$match": { "userid": uid } },
                    doc! {
                        "$group": {
                            "_id": "$ledgerId",
                            "totalCredit": { "$sum": { "$cond": [{ "$eq": ["$type", "CREDIT"] }, "$amount", 0] } },
                            "totalDebit": { "$sum": { "$cond": [{ "$eq": ["$type", "DEBIT"] }, "$amount", 0] } },
                            "transactionCount": { "$sum": 1 },
                            "lastEntryDate": { "$max": "$date" }
                        }
                    },
                ])
                .await?;
            collect_docs(c).await
        }
    )?;

    let mut summary_map: HashMap<String, Document> = HashMap::new();
    for s in summaries {
        if let Ok(lid) = s.get_object_id("_id") {
            summary_map.insert(lid.to_hex(), s);
        }
    }

    let mut total_payable = 0.0;
    let mut total_receivable = 0.0;
    let mut out = Vec::with_capacity(ledgers.len());

    for mut led in ledgers {
        let lid = led.get_object_id("_id")?.to_hex();
        let (tc, td, count, last_date) = match summary_map.get(&lid) {
            Some(s) => (
                bson_num(s.get("totalCredit")),
                bson_num(s.get("totalDebit")),
                bson_num(s.get("transactionCount")) as i64,
                s.get("lastEntryDate").cloned().unwrap_or(Bson::Null),
            ),
            None => (0.0, 0.0, 0, Bson::Null),
        };
        let net = tc - td;
        if net >= 0.0 {
            total_payable += net;
        } else {
            total_receivable += net.abs();
        }
        let mut obj = doc_to_json(&led);
        if let Some(map) = obj.as_object_mut() {
            map.insert("totalCredit".into(), json!(tc));
            map.insert("totalDebit".into(), json!(td));
            map.insert("netBalance".into(), json!(net));
            map.insert(
                "balanceStatus".into(),
                json!(if net >= 0.0 { "PAYABLE" } else { "RECEIVABLE" }),
            );
            map.insert("transactionCount".into(), json!(count));
            map.insert("lastEntryDate".into(), bson_to_json(&last_date));
        }
        let _ = led.remove("_id");
        out.push(obj);
    }

    Ok(Json(json!({
        "success": true,
        "stats": {
            "totalPayable": total_payable,
            "totalReceivable": total_receivable,
            "netPayable": total_payable - total_receivable,
            "totalLedgers": out.len()
        },
        "ledgers": out
    })))
}

/// POST /api/util/ledgers
pub async fn create_account_ledger(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    let uid = to_oid(&user.user_id)?;
    let formatted_name = capitalize(body["name"].as_str().unwrap_or(""));
    if formatted_name.is_empty() {
        return Err(ApiError::bad_request("Ledger Name is required"));
    }

    let col = state.col("account_ledgers");
    if col
        .find_one(doc! { "userid": uid, "name": &formatted_name })
        .await?
        .is_some()
    {
        return Err(ApiError::bad_request(format!(
            "Ledger \"{formatted_name}\" already exists"
        )));
    }

    let linked_doc = match body["linkedExpenseLedger"].as_str().and_then(try_oid) {
        Some(loid) => {
            state
                .col("ledgers")
                .find_one(doc! { "_id": loid, "userid": uid })
                .projection(doc! { "_id": 1, "ledger": 1, "budget": 1 })
                .await?
        }
        None => None,
    };

    let now = now_bson();
    let new_id = ObjectId::new();
    let linked_oid_bson = linked_doc
        .as_ref()
        .and_then(|d| d.get_object_id("_id").ok())
        .map(Bson::ObjectId)
        .unwrap_or(Bson::Null);

    let insert_doc = doc! {
        "_id": new_id,
        "userid": uid,
        "name": &formatted_name,
        "linkedExpenseLedger": linked_oid_bson,
        "createdAt": now,
        "updatedAt": now
    };
    col.insert_one(insert_doc.clone()).await?;

    let mut resp_ledger = doc_to_json(&insert_doc);
    if let Some(map) = resp_ledger.as_object_mut() {
        map.insert(
            "linkedExpenseLedger".into(),
            linked_doc.as_ref().map(doc_to_json).unwrap_or(Value::Null),
        );
    }

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "success": true,
            "message": "Ledger created successfully",
            "ledger": resp_ledger
        })),
    ))
}

/// PUT /api/util/ledgers/{id}
pub async fn update_account_ledger(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    let uid = to_oid(&user.user_id)?;
    let oid = to_oid(&id)?;
    let formatted_name = capitalize(body["name"].as_str().unwrap_or(""));
    if formatted_name.is_empty() {
        return Err(ApiError::bad_request("Ledger Name is required"));
    }

    let col = state.col("account_ledgers");
    if col
        .find_one(doc! { "userid": uid, "name": &formatted_name, "_id": { "$ne": oid } })
        .await?
        .is_some()
    {
        return Err(ApiError::bad_request(format!(
            "Ledger \"{formatted_name}\" already exists"
        )));
    }

    let linked_doc = match body["linkedExpenseLedger"].as_str().and_then(try_oid) {
        Some(loid) => {
            state
                .col("ledgers")
                .find_one(doc! { "_id": loid, "userid": uid })
                .projection(doc! { "_id": 1, "ledger": 1, "budget": 1 })
                .await?
        }
        None => None,
    };
    let linked_oid_bson = linked_doc
        .as_ref()
        .and_then(|d| d.get_object_id("_id").ok())
        .map(Bson::ObjectId)
        .unwrap_or(Bson::Null);

    let Some(updated) = col
        .find_one_and_update(
            doc! { "_id": oid, "userid": uid },
            doc! { "$set": { "name": &formatted_name, "linkedExpenseLedger": linked_oid_bson, "updatedAt": now_bson() } },
        )
        .return_document(mongodb::options::ReturnDocument::After)
        .await?
    else {
        return Err(ApiError::not_found("Ledger not found"));
    };

    let mut resp_ledger = doc_to_json(&updated);
    if let Some(map) = resp_ledger.as_object_mut() {
        map.insert(
            "linkedExpenseLedger".into(),
            linked_doc.as_ref().map(doc_to_json).unwrap_or(Value::Null),
        );
    }

    Ok(Json(json!({
        "success": true,
        "message": "Ledger updated successfully",
        "ledger": resp_ledger
    })))
}

/// DELETE /api/util/ledgers/{id}
pub async fn delete_account_ledger(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<String>,
) -> ApiResult<impl IntoResponse> {
    let uid = to_oid(&user.user_id)?;
    let oid = to_oid(&id)?;

    let deleted = state
        .col("account_ledgers")
        .find_one_and_delete(doc! { "_id": oid, "userid": uid })
        .await?;
    if deleted.is_none() {
        return Err(ApiError::not_found("Ledger not found"));
    }

    let linked_entries = collect_docs(
        state
            .col("account_ledger_entries")
            .find(doc! { "ledgerId": oid, "userid": uid, "linkedExpenseId": { "$ne": Bson::Null } })
            .projection(doc! { "linkedExpenseId": 1 })
            .await?,
    )
    .await?;

    let linked_exp_ids: Vec<ObjectId> = linked_entries
        .iter()
        .filter_map(|d| d.get_object_id("linkedExpenseId").ok())
        .collect();

    tokio::try_join!(
        async {
            if !linked_exp_ids.is_empty() {
                state
                    .col("expenses")
                    .delete_many(doc! { "_id": { "$in": linked_exp_ids }, "userid": uid })
                    .await?;
            }
            Ok::<_, mongodb::error::Error>(())
        },
        async {
            state
                .col("account_ledger_entries")
                .delete_many(doc! { "ledgerId": oid, "userid": uid })
                .await?;
            Ok::<_, mongodb::error::Error>(())
        }
    )?;

    Ok(Json(json!({
        "success": true,
        "message": "Ledger and all associated entries deleted successfully"
    })))
}

/// GET /api/util/ledgers/{id}/statement
pub async fn get_ledger_statement(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<String>,
    Query(q): Query<HashMap<String, String>>,
) -> ApiResult<impl IntoResponse> {
    let uid = to_oid(&user.user_id)?;
    let oid = to_oid(&id)?;

    let ledger_docs = collect_docs(
        state
            .col("account_ledgers")
            .aggregate(vec![
                doc! { "$match": { "_id": oid, "userid": uid } },
                doc! { "$limit": 1 },
                doc! { "$lookup": { "from": "ledgers", "localField": "linkedExpenseLedger", "foreignField": "_id", "as": "linkedExpenseLedger" } },
                doc! { "$unwind": { "path": "$linkedExpenseLedger", "preserveNullAndEmptyArrays": true } },
                doc! {
                    "$project": {
                        "_id": 1, "userid": 1, "name": 1, "createdAt": 1, "updatedAt": 1,
                        "linkedExpenseLedger": {
                            "$cond": [
                                { "$ifNull": ["$linkedExpenseLedger._id", false] },
                                { "_id": "$linkedExpenseLedger._id", "ledger": "$linkedExpenseLedger.ledger", "budget": "$linkedExpenseLedger.budget" },
                                Bson::Null
                            ]
                        }
                    }
                },
            ])
            .await?,
    )
    .await?;

    let Some(ledger_doc) = ledger_docs.first() else {
        return Err(ApiError::not_found("Ledger not found"));
    };

    let mut date_range: Option<(BsonDateTime, BsonDateTime)> = None;
    if let (Some(from), Some(to)) = (q.get("fromDate"), q.get("toDate")) {
        if !from.is_empty() && !to.is_empty() {
            if let (Some(s), Some(e)) = (parse_date(from), parse_date_end_of_day(to)) {
                date_range = Some((s, e));
            }
        }
    } else if let Some(year_str) = q.get("year") {
        if year_str != "all" {
            if let Ok(y) = year_str.parse::<i32>() {
                if let Some(m_str) = q.get("month").filter(|s| !s.is_empty() && *s != "all") {
                    if let Ok(m) = m_str.parse::<u32>() {
                        if let Some(start_nd) = NaiveDate::from_ymd_opt(y, m + 1, 1) {
                            let end_nd = start_nd
                                .checked_add_months(Months::new(1))
                                .and_then(|d| d.pred_opt())
                                .unwrap_or(start_nd);
                            date_range = Some((
                                BsonDateTime::from_chrono(Utc.from_utc_datetime(&start_nd.and_hms_opt(0, 0, 0).unwrap())),
                                BsonDateTime::from_chrono(Utc.from_utc_datetime(&end_nd.and_hms_milli_opt(23, 59, 59, 999).unwrap())),
                            ));
                        }
                    }
                } else {
                    let s = Utc.from_utc_datetime(&NaiveDate::from_ymd_opt(y, 1, 1).unwrap().and_hms_opt(0, 0, 0).unwrap());
                    let e = Utc.from_utc_datetime(&NaiveDate::from_ymd_opt(y, 12, 31).unwrap().and_hms_milli_opt(23, 59, 59, 999).unwrap());
                    date_range = Some((BsonDateTime::from_chrono(s), BsonDateTime::from_chrono(e)));
                }
            }
        }
    }

    let entries_col = state.col("account_ledger_entries");
    let (total_credit, total_debit, tx_count, calculated_entries) = if let Some((start_dt, end_dt)) = date_range {
        let base_match = doc! { "userid": uid, "ledgerId": oid };
        let (stats_docs, range_entries) = tokio::try_join!(
            async {
                let c = entries_col
                    .aggregate(vec![
                        doc! { "$match": base_match },
                        doc! {
                            "$facet": {
                                "summary": [{
                                    "$group": {
                                        "_id": Bson::Null,
                                        "totalCredit": { "$sum": { "$cond": [{ "$eq": ["$type", "CREDIT"] }, "$amount", 0] } },
                                        "totalDebit": { "$sum": { "$cond": [{ "$ne": ["$type", "CREDIT"] }, "$amount", 0] } },
                                        "transactionCount": { "$sum": 1 }
                                    }
                                }],
                                "opening": [
                                    { "$match": { "date": { "$lt": start_dt } } },
                                    {
                                        "$group": {
                                            "_id": Bson::Null,
                                            "openingBalance": {
                                                "$sum": { "$cond": [{ "$eq": ["$type", "CREDIT"] }, "$amount", { "$multiply": ["$amount", -1] }] }
                                            }
                                        }
                                    }
                                ]
                            }
                        },
                    ])
                    .await?;
                collect_docs(c).await
            },
            async {
                let c = entries_col
                    .find(doc! { "userid": uid, "ledgerId": oid, "date": { "$gte": start_dt, "$lte": end_dt } })
                    .sort(doc! { "date": 1, "createdAt": 1 })
                    .await?;
                collect_docs(c).await
            }
        )?;

        let sum_row = stats_docs
            .first()
            .and_then(|d| d.get_array("summary").ok())
            .and_then(|a| a.first())
            .and_then(|b| b.as_document());
        let tc = sum_row.map(|r| bson_num(r.get("totalCredit"))).unwrap_or(0.0);
        let td = sum_row.map(|r| bson_num(r.get("totalDebit"))).unwrap_or(0.0);
        let count = sum_row.map(|r| bson_num(r.get("transactionCount")) as i64).unwrap_or(0);
        let mut running = stats_docs
            .first()
            .and_then(|d| d.get_array("opening").ok())
            .and_then(|a| a.first())
            .and_then(|b| b.as_document())
            .map(|r| bson_num(r.get("openingBalance")))
            .unwrap_or(0.0);

        let mut list = Vec::with_capacity(range_entries.len());
        for item in &range_entries {
            let amt = bson_num(item.get("amount"));
            if item.get_str("type").unwrap_or("") == "CREDIT" {
                running += amt;
            } else {
                running -= amt;
            }
            let mut v = doc_to_json(item);
            if let Some(m) = v.as_object_mut() {
                m.insert("runningBalance".into(), json!(running));
                m.insert("balanceFormatted".into(), json!(running));
            }
            list.push(v);
        }
        (tc, td, count, list)
    } else {
        let all_entries = collect_docs(
            entries_col
                .find(doc! { "userid": uid, "ledgerId": oid })
                .sort(doc! { "date": 1, "createdAt": 1 })
                .await?,
        )
        .await?;

        let mut running = 0.0;
        let mut tc = 0.0;
        let mut td = 0.0;
        let mut list = Vec::with_capacity(all_entries.len());
        for item in &all_entries {
            let amt = bson_num(item.get("amount"));
            if item.get_str("type").unwrap_or("") == "CREDIT" {
                running += amt;
                tc += amt;
            } else {
                running -= amt;
                td += amt;
            }
            let mut v = doc_to_json(item);
            if let Some(m) = v.as_object_mut() {
                m.insert("runningBalance".into(), json!(running));
                m.insert("balanceFormatted".into(), json!(running));
            }
            list.push(v);
        }
        let count = list.len() as i64;
        (tc, td, count, list)
    };

    let mut latest_first = calculated_entries;
    latest_first.reverse();
    let net = total_credit - total_debit;

    Ok(Json(json!({
        "success": true,
        "ledger": doc_to_json(ledger_doc),
        "summary": {
            "totalCredit": total_credit,
            "totalDebit": total_debit,
            "netBalance": net,
            "balanceStatus": if net >= 0.0 { "PAYABLE" } else { "RECEIVABLE" },
            "transactionCount": tx_count
        },
        "entries": latest_first
    })))
}

/// POST /api/util/ledgers/entry
pub async fn add_ledger_entry(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    let uid = to_oid(&user.user_id)?;
    let ledger_id_str = body["ledgerId"].as_str().unwrap_or("");
    let particular = body["particular"].as_str().unwrap_or("").trim();
    let entry_type = body["type"].as_str().unwrap_or("").to_uppercase();
    let amount = json_num(body.get("amount"))
        .ok_or_else(|| ApiError::bad_request("Ledger, Particular, Type (CREDIT/DEBIT) and Amount are required"))?
        .abs();

    if ledger_id_str.is_empty() || particular.is_empty() || (entry_type != "CREDIT" && entry_type != "DEBIT") {
        return Err(ApiError::bad_request("Ledger, Particular, Type (CREDIT/DEBIT) and Amount are required"));
    }

    let ledger_oid = to_oid(ledger_id_str)?;
    let Some(ledger_doc) = state
        .col("account_ledgers")
        .find_one(doc! { "_id": ledger_oid, "userid": uid })
        .await?
    else {
        return Err(ApiError::not_found("Account ledger not found"));
    };

    let entry_date = body["date"]
        .as_str()
        .and_then(parse_date)
        .unwrap_or_else(now_bson);
    let now = now_bson();
    let linked_exp_ledger = ledger_doc.get_object_id("linkedExpenseLedger").ok();
    let should_sync = entry_type == "DEBIT" && linked_exp_ledger.is_some();

    let entry_oid = ObjectId::new();
    let linked_exp_oid = should_sync.then(ObjectId::new);
    let ledger_name = ledger_doc.get_str("name").unwrap_or("").to_string();

    let entry_doc = doc! {
        "_id": entry_oid,
        "userid": uid,
        "ledgerId": ledger_oid,
        "date": entry_date,
        "particular": particular,
        "type": &entry_type,
        "amount": amount,
        "linkedExpenseId": linked_exp_oid.map(Bson::ObjectId).unwrap_or(Bson::Null),
        "createdAt": now,
        "updatedAt": now
    };

    tokio::try_join!(
        async {
            state.col("account_ledger_entries").insert_one(entry_doc.clone()).await?;
            Ok::<_, mongodb::error::Error>(())
        },
        async {
            if let (Some(exp_oid), Some(cat_oid)) = (linked_exp_oid, linked_exp_ledger) {
                state
                    .col("expenses")
                    .insert_one(doc! {
                        "_id": exp_oid,
                        "userid": uid,
                        "ledger": cat_oid,
                        "date": entry_date,
                        "amount": amount,
                        "narration": format!("{particular} ({ledger_name})"),
                        "accountLedgerEntryId": entry_oid,
                        "createdAt": now,
                        "updatedAt": now
                    })
                    .await?;
            }
            Ok::<_, mongodb::error::Error>(())
        }
    )?;

    Ok((
        StatusCode::CREATED,
        Json(json!({
            "success": true,
            "message": if should_sync {
                "Transaction entry added & auto-recorded in Expense ledger"
            } else {
                "Transaction entry added"
            },
            "entry": doc_to_json(&entry_doc),
            "expenseSynced": should_sync
        })),
    ))
}

/// PUT /api/util/ledgers/entry/{id}
pub async fn update_ledger_entry(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    let uid = to_oid(&user.user_id)?;
    let entry_oid = to_oid(&id)?;

    let entries_col = state.col("account_ledger_entries");
    let Some(existing) = entries_col
        .find_one(doc! { "_id": entry_oid, "userid": uid })
        .await?
    else {
        return Err(ApiError::not_found("Ledger entry not found"));
    };

    let ledger_oid = existing.get_object_id("ledgerId")?;
    let Some(ledger_doc) = state
        .col("account_ledgers")
        .find_one(doc! { "_id": ledger_oid, "userid": uid })
        .await?
    else {
        return Err(ApiError::not_found("Account ledger not found"));
    };

    let final_date = body["date"]
        .as_str()
        .and_then(parse_date)
        .unwrap_or_else(|| existing.get_datetime("date").ok().copied().unwrap_or_else(now_bson));
    let final_particular = body["particular"]
        .as_str()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| existing.get_str("particular").unwrap_or("").to_string());
    let final_type = body["type"]
        .as_str()
        .map(|s| s.to_uppercase())
        .unwrap_or_else(|| existing.get_str("type").unwrap_or("DEBIT").to_string());
    let final_amount = json_num(body.get("amount"))
        .map(|n| n.abs())
        .unwrap_or_else(|| bson_num(existing.get("amount")));

    let ledger_name = ledger_doc.get_str("name").unwrap_or("");
    let now = now_bson();
    let mut set_doc = doc! {
        "date": final_date,
        "particular": &final_particular,
        "type": &final_type,
        "amount": final_amount,
        "updatedAt": now
    };

    let existing_linked = existing.get_object_id("linkedExpenseId").ok();
    let ledger_linked_cat = ledger_doc.get_object_id("linkedExpenseLedger").ok();

    if let Some(exp_oid) = existing_linked {
        if final_type == "DEBIT" {
            state
                .col("expenses")
                .update_one(
                    doc! { "_id": exp_oid, "userid": uid },
                    doc! { "$set": { "date": final_date, "amount": final_amount, "narration": format!("{final_particular} ({ledger_name})"), "updatedAt": now } },
                )
                .await?;
        } else {
            state
                .col("expenses")
                .delete_one(doc! { "_id": exp_oid, "userid": uid })
                .await?;
            set_doc.insert("linkedExpenseId", Bson::Null);
        }
    } else if final_type == "DEBIT" {
        if let Some(cat_oid) = ledger_linked_cat {
            let new_exp_oid = ObjectId::new();
            state
                .col("expenses")
                .insert_one(doc! {
                    "_id": new_exp_oid,
                    "userid": uid,
                    "ledger": cat_oid,
                    "date": final_date,
                    "amount": final_amount,
                    "narration": format!("{final_particular} ({ledger_name})"),
                    "accountLedgerEntryId": entry_oid,
                    "createdAt": now,
                    "updatedAt": now
                })
                .await?;
            set_doc.insert("linkedExpenseId", new_exp_oid);
        }
    }

    let Some(updated) = entries_col
        .find_one_and_update(doc! { "_id": entry_oid, "userid": uid }, doc! { "$set": set_doc })
        .return_document(mongodb::options::ReturnDocument::After)
        .await?
    else {
        return Err(ApiError::not_found("Ledger entry not found"));
    };

    Ok(Json(json!({
        "success": true,
        "message": "Entry updated successfully",
        "entry": doc_to_json(&updated)
    })))
}

/// DELETE /api/util/ledgers/entry/{id}
pub async fn delete_ledger_entry(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<String>,
) -> ApiResult<impl IntoResponse> {
    let uid = to_oid(&user.user_id)?;
    let entry_oid = to_oid(&id)?;

    let Some(deleted) = state
        .col("account_ledger_entries")
        .find_one_and_delete(doc! { "_id": entry_oid, "userid": uid })
        .await?
    else {
        return Err(ApiError::not_found("Entry not found"));
    };

    if let Ok(exp_oid) = deleted.get_object_id("linkedExpenseId") {
        let _ = state
            .col("expenses")
            .delete_one(doc! { "_id": exp_oid, "userid": uid })
            .await;
    }

    Ok(Json(json!({
        "success": true,
        "message": "Entry deleted successfully"
    })))
}
