use crate::error::{ApiError, ApiResult};
use crate::middleware::auth::AuthUser;
use crate::state::AppState;
use crate::utils::json::*;
use axum::{
    extract::{Query, State},
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use bson::{doc, oid::ObjectId, Bson, DateTime as BsonDateTime, Document};
use chrono::{Datelike, Duration, Months, NaiveDate, TimeZone, Utc};
use futures_util::TryStreamExt;
use serde_json::{json, Value};
use std::collections::HashMap;

fn month_bounds_utc(year: i32, month_zero_indexed: u32) -> ApiResult<(BsonDateTime, BsonDateTime)> {
    let month_1 = month_zero_indexed + 1;
    let start_nd = NaiveDate::from_ymd_opt(year, month_1, 1)
        .ok_or_else(|| ApiError::bad_request("Invalid month or year"))?;
    let next_month = start_nd
        .checked_add_months(Months::new(1))
        .ok_or_else(|| ApiError::bad_request("Invalid date range"))?;
    let end_nd = next_month
        .pred_opt()
        .ok_or_else(|| ApiError::bad_request("Invalid date range"))?;

    let start = Utc
        .from_utc_datetime(&start_nd.and_hms_opt(0, 0, 0).unwrap());
    let end = Utc
        .from_utc_datetime(&end_nd.and_hms_milli_opt(23, 59, 59, 999).unwrap());
    Ok((BsonDateTime::from_chrono(start), BsonDateTime::from_chrono(end)))
}

async fn collect_docs(mut cursor: mongodb::Cursor<Document>) -> ApiResult<Vec<Document>> {
    let mut out = Vec::new();
    while let Some(doc) = cursor.try_next().await? {
        out.push(doc);
    }
    Ok(out)
}

/// POST /api/addexpense
pub async fn add_expense(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    let ledger_id_str = body["ledger"].as_str().unwrap_or("");
    let date_str = body["date"].as_str().unwrap_or("");
    let narration = body["narration"].as_str().unwrap_or("").trim();
    let amount_bson = parse_amount_bson(body.get("amount"))?;

    if ledger_id_str.is_empty() || date_str.is_empty() || narration.is_empty() {
        return Err(ApiError::bad_request("All Fields are Required"));
    }

    let uid = to_oid(&user.user_id)?;
    let ledger_oid = to_oid(ledger_id_str)?;
    let date = parse_date(date_str).ok_or_else(|| ApiError::bad_request("Invalid date format"))?;
    let now = now_bson();

    let expense_doc = doc! {
        "userid": uid,
        "ledger": ledger_oid,
        "date": date,
        "amount": amount_bson,
        "narration": narration,
        "accountLedgerEntryId": Bson::Null,
        "createdAt": now,
        "updatedAt": now,
    };

    tokio::try_join!(
        async {
            state.col("expenses").insert_one(expense_doc).await?;
            Ok::<_, mongodb::error::Error>(())
        },
        async {
            state
                .col("users")
                .update_one(doc! { "_id": uid }, doc! { "$max": { "lastActivity": now } })
                .await?;
            Ok::<_, mongodb::error::Error>(())
        }
    )?;

    Ok((StatusCode::CREATED, Json(json!({ "message": "Expense Added" }))))
}

/// POST /api/deleteExpense
pub async fn delete_many(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["user", "admin"])?;
    let uid = to_oid(&user.user_id)?;

    let ids: Vec<ObjectId> = body["ExpIds"]
        .as_array()
        .ok_or_else(|| ApiError::unprocessable("Valid ID array required"))?
        .iter()
        .filter_map(|v| v.as_str().and_then(try_oid))
        .collect();

    if ids.is_empty() {
        return Err(ApiError::unprocessable("Valid ID array required"));
    }

    let result = state
        .col("expenses")
        .delete_many(doc! { "_id": { "$in": &ids }, "userid": uid })
        .await?;

    if result.deleted_count == 0 {
        return Err(ApiError::forbidden(
            "No expenses deleted or unauthorized access",
        ));
    }

    let _ = state
        .col("account_ledger_entries")
        .update_many(
            doc! { "linkedExpenseId": { "$in": &ids }, "userid": uid },
            doc! { "$set": { "linkedExpenseId": Bson::Null } },
        )
        .await;

    Ok(Json(json!({
        "message": "Deleted Successfully",
        "data": { "deletedCount": result.deleted_count }
    })))
}

/// POST /api/updateexp
pub async fn update_exp(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["user", "admin"])?;
    let uid = to_oid(&user.user_id)?;
    let id_str = body["_id"].as_str().unwrap_or("");
    if id_str.is_empty() {
        return Err(ApiError::bad_request("Expense ID is required"));
    }
    let exp_oid = to_oid(id_str)?;

    let mut set_doc = doc! { "updatedAt": now_bson() };
    if let Some(l) = body["ledger"].as_str() {
        if let Some(loid) = try_oid(l) {
            set_doc.insert("ledger", loid);
        }
    }
    if let Some(d) = body["date"].as_str().and_then(parse_date) {
        set_doc.insert("date", d);
    }
    if body.get("amount").is_some() {
        set_doc.insert("amount", parse_amount_bson(body.get("amount"))?);
    }
    if let Some(n) = body["narration"].as_str() {
        set_doc.insert("narration", n);
    }

    let updated = state
        .col("expenses")
        .find_one_and_update(doc! { "_id": exp_oid, "userid": uid }, doc! { "$set": set_doc })
        .await?;

    if updated.is_none() {
        return Err(ApiError::forbidden(
            "You are not allowed to update this expense",
        ));
    }

    Ok(Json(json!({ "message": "Updated Successfully" })))
}

/// GET /api/explist
pub async fn explist(
    State(state): State<AppState>,
    user: AuthUser,
    Query(q): Query<HashMap<String, String>>,
) -> ApiResult<impl IntoResponse> {
    let uid = to_oid(&user.user_id)?;
    let page = q.get("page").and_then(|s| s.parse::<u64>().ok()).unwrap_or(1).max(1);
    let limit = q
        .get("limit")
        .and_then(|s| s.parse::<u64>().ok())
        .unwrap_or(10)
        .clamp(1, 100);
    let skip = (page - 1) * limit;
    let search = q.get("search").map(|s| s.trim()).unwrap_or("");

    let mut pipeline = vec![doc! { "$match": { "userid": uid } }];

    if !search.is_empty() {
        let safe = regex_escape(search);
        let regex_bson = Bson::RegularExpression(bson::Regex {
            pattern: safe.clone(),
            options: "i".to_string(),
        });

        let matched_ledgers = collect_docs(
            state
                .col("ledgers")
                .find(doc! { "userid": uid, "ledger": regex_bson.clone() })
                .projection(doc! { "_id": 1 })
                .await?,
        )
        .await?;

        let mut or_conditions = vec![
            doc! { "narration": regex_bson },
            doc! { "$expr": { "$regexMatch": { "input": { "$toString": "$amount" }, "regex": &safe, "options": "i" } } },
        ];
        if !matched_ledgers.is_empty() {
            let l_ids: Vec<ObjectId> = matched_ledgers
                .iter()
                .filter_map(|d| d.get_object_id("_id").ok())
                .collect();
            if !l_ids.is_empty() {
                or_conditions.push(doc! { "ledger": { "$in": l_ids } });
            }
        }
        pipeline.push(doc! { "$match": { "$or": or_conditions } });
    }

    pipeline.push(doc! { "$sort": { "date": -1, "_id": -1 } });
    pipeline.push(doc! {
        "$facet": {
            "items": [
                { "$skip": skip as i64 },
                { "$limit": limit as i64 },
                { "$lookup": { "from": "ledgers", "localField": "ledger", "foreignField": "_id", "as": "ledger" } },
                { "$unwind": { "path": "$ledger", "preserveNullAndEmptyArrays": true } },
                { "$project": { "_id": 1, "date": 1, "amount": 1, "narration": 1, "ledger._id": 1, "ledger.ledger": 1 } }
            ],
            "meta": [
                { "$group": { "_id": Bson::Null, "total": { "$sum": 1 }, "sumAmount": { "$sum": "$amount" } } }
            ]
        }
    });

    let results = collect_docs(state.col("expenses").aggregate(pipeline).await?).await?;
    let first = results.first();
    let items_json = first
        .and_then(|d| d.get_array("items").ok())
        .map(|arr| Value::Array(arr.iter().map(bson_to_json).collect()))
        .unwrap_or_else(|| Value::Array(vec![]));
    let meta = first
        .and_then(|d| d.get_array("meta").ok())
        .and_then(|arr| arr.first())
        .and_then(|b| b.as_document());

    let total = meta.map(|m| bson_num(m.get("total")) as i64).unwrap_or(0);
    let sum_amount = meta.map(|m| bson_num(m.get("sumAmount"))).unwrap_or(0.0);

    Ok(Json(json!({
        "message": "ok",
        "total": total,
        "sumAmount": sum_amount,
        "page": page,
        "limit": limit,
        "items": items_json
    })))
}

/// GET /api/ledgersummary
pub async fn ledger_summary(
    State(state): State<AppState>,
    user: AuthUser,
    Query(q): Query<HashMap<String, String>>,
) -> ApiResult<impl IntoResponse> {
    let uid = to_oid(&user.user_id)?;
    let month: u32 = q
        .get("month")
        .and_then(|s| s.parse().ok())
        .ok_or_else(|| ApiError::bad_request("month and year are required"))?;
    let year: i32 = q
        .get("year")
        .and_then(|s| s.parse().ok())
        .ok_or_else(|| ApiError::bad_request("month and year are required"))?;

    let (start_date, end_date) = month_bounds_utc(year, month)?;

    let (ledgers, sums) = tokio::try_join!(
        async {
            let c = state
                .col("ledgers")
                .find(doc! { "userid": uid })
                .projection(doc! { "ledger": 1, "budget": 1 })
                .sort(doc! { "createdAt": -1 })
                .await?;
            collect_docs(c).await
        },
        async {
            let c = state
                .col("expenses")
                .aggregate(vec![
                    doc! { "$match": { "userid": uid, "date": { "$gte": start_date, "$lte": end_date } } },
                    doc! { "$group": { "_id": "$ledger", "totalSum": { "$sum": "$amount" } } },
                ])
                .await?;
            collect_docs(c).await
        }
    )?;

    let mut sum_map = HashMap::new();
    for s in sums {
        if let Ok(lid) = s.get_object_id("_id") {
            sum_map.insert(lid.to_hex(), bson_num(s.get("totalSum")));
        }
    }

    let mut all_sum = 0.0;
    let mut all_budget = 0.0;
    let mut items = Vec::with_capacity(ledgers.len() + 1);

    for l in ledgers {
        let lid = l.get_object_id("_id")?.to_hex();
        let name = l.get_str("ledger").unwrap_or("").to_string();
        let budget = bson_num(l.get("budget"));
        let total_sum = *sum_map.get(&lid).unwrap_or(&0.0);
        all_sum += total_sum;
        all_budget += budget;
        items.push(json!({
            "_id": lid,
            "ledger": name,
            "budget": budget,
            "totalSum": total_sum
        }));
    }

    items.push(json!({
        "_id": "Total",
        "ledger": "Total",
        "budget": all_budget,
        "totalSum": all_sum
    }));

    Ok(Json(json!({ "message": "ok", "items": items })))
}

/// GET /api/homesummary
pub async fn home_summary(
    State(state): State<AppState>,
    user: AuthUser,
) -> ApiResult<impl IntoResponse> {
    let uid = to_oid(&user.user_id)?;
    let now_utc = Utc::now();
    let today_nd = now_utc.date_naive();
    let yesterday_nd = today_nd - Duration::days(1);

    let start_of_day = |d: NaiveDate| BsonDateTime::from_chrono(Utc.from_utc_datetime(&d.and_hms_opt(0, 0, 0).unwrap()));
    let end_of_day = |d: NaiveDate| BsonDateTime::from_chrono(Utc.from_utc_datetime(&d.and_hms_milli_opt(23, 59, 59, 999).unwrap()));

    let today_start = start_of_day(today_nd);
    let today_end = end_of_day(today_nd);
    let week_start = start_of_day(yesterday_nd - Duration::days(6));
    let yest_end = end_of_day(yesterday_nd);
    let month_start_nd = yesterday_nd
        .checked_sub_months(Months::new(1))
        .unwrap_or(yesterday_nd - Duration::days(30));
    let year_start_nd = yesterday_nd
        .checked_sub_months(Months::new(12))
        .unwrap_or(yesterday_nd - Duration::days(365));
    let month_start = start_of_day(month_start_nd);
    let year_start = start_of_day(year_start_nd);

    let chart_start_nd = today_nd
        .with_day(1)
        .unwrap()
        .checked_sub_months(Months::new(11))
        .unwrap();
    let chart_start = start_of_day(chart_start_nd);

    let exp = state.col("expenses");

    let (min_docs, facet_docs, monthly_docs, recent_docs) = tokio::try_join!(
        async {
            let c = exp
                .aggregate(vec![
                    doc! { "$match": { "userid": uid, "date": { "$type": "date" } } },
                    doc! { "$sort": { "date": 1 } },
                    doc! { "$limit": 1 },
                    doc! { "$project": { "_id": 0, "minDate": "$date" } },
                ])
                .await?;
            collect_docs(c).await
        },
        async {
            let c = exp
                .aggregate(vec![
                    doc! { "$match": { "userid": uid, "date": { "$gte": year_start, "$lte": today_end } } },
                    doc! {
                        "$facet": {
                            "todaysum": [
                                { "$match": { "date": { "$gte": today_start, "$lte": today_end } } },
                                { "$group": { "_id": Bson::Null, "sum": { "$sum": "$amount" } } }
                            ],
                            "weeksum": [
                                { "$match": { "date": { "$gte": week_start, "$lte": yest_end } } },
                                { "$group": { "_id": Bson::Null, "sum": { "$sum": "$amount" } } }
                            ],
                            "monthsum": [
                                { "$match": { "date": { "$gte": month_start, "$lte": yest_end } } },
                                { "$group": { "_id": Bson::Null, "sum": { "$sum": "$amount" } } }
                            ],
                            "yearsum": [
                                { "$match": { "date": { "$gte": year_start, "$lte": yest_end } } },
                                { "$group": { "_id": Bson::Null, "sum": { "$sum": "$amount" } } }
                            ]
                        }
                    },
                ])
                .await?;
            collect_docs(c).await
        },
        async {
            let c = exp
                .aggregate(vec![
                    doc! { "$match": { "userid": uid, "date": { "$gte": chart_start } } },
                    doc! {
                        "$group": {
                            "_id": { "$dateToString": { "format": "%Y-%m", "date": "$date" } },
                            "total": { "$sum": "$amount" }
                        }
                    },
                ])
                .await?;
            collect_docs(c).await
        },
        async {
            let c = exp
                .aggregate(vec![
                    doc! { "$match": { "userid": uid } },
                    doc! { "$sort": { "date": -1, "_id": -1 } },
                    doc! { "$limit": 5 },
                    doc! { "$lookup": { "from": "ledgers", "localField": "ledger", "foreignField": "_id", "as": "ledger" } },
                    doc! { "$unwind": { "path": "$ledger", "preserveNullAndEmptyArrays": true } },
                    doc! { "$project": { "_id": 1, "date": 1, "amount": 1, "narration": 1, "ledger._id": 1, "ledger.ledger": 1 } },
                ])
                .await?;
            collect_docs(c).await
        }
    )?;

    let extract_sum = |key: &str| -> f64 {
        facet_docs
            .first()
            .and_then(|d| d.get_array(key).ok())
            .and_then(|a| a.first())
            .and_then(|b| b.as_document())
            .map(|d| bson_num(d.get("sum")))
            .unwrap_or(0.0)
    };

    let todaysum = extract_sum("todaysum");
    let weeksum = extract_sum("weeksum");
    let monthsum = extract_sum("monthsum");
    let yearsum = extract_sum("yearsum");

    let months_to_generate: i32 = match min_docs.first().and_then(|d| d.get_datetime("minDate").ok()) {
        Some(min_dt) => {
            let min_nd = min_dt.to_chrono().date_naive();
            let diff = (today_nd.year() - min_nd.year()) * 12
                + (today_nd.month() as i32 - min_nd.month() as i32)
                + 1;
            diff.clamp(1, 12)
        }
        None => 1,
    };

    let daily_avg = (monthsum / 30.0).floor();
    let monthly_avg = (yearsum / months_to_generate as f64).floor();

    let mut monthly_map = HashMap::new();
    for r in monthly_docs {
        if let Ok(k) = r.get_str("_id") {
            monthly_map.insert(k.to_string(), bson_num(r.get("total")));
        }
    }

    let mut monthly_data = Vec::with_capacity(months_to_generate as usize);
    for i in (0..months_to_generate).rev() {
        let m = today_nd
            .with_day(1)
            .unwrap()
            .checked_sub_months(Months::new(i as u32))
            .unwrap();
        let key = m.format("%Y-%m").to_string();
        let label = m.format("%b %y").to_string();
        let total = *monthly_map.get(&key).unwrap_or(&0.0);
        monthly_data.push(json!({ "month": label, "total": total }));
    }

    Ok(Json(json!({
        "message": "ok",
        "sums": {
            "todaysum": todaysum,
            "weeksum": weeksum,
            "monthsum": monthsum,
            "yearsum": yearsum,
            "dailyAvg": daily_avg,
            "monthlyAvg": monthly_avg
        },
        "monthlyData": monthly_data,
        "recent": docs_to_json(&recent_docs)
    })))
}

/// GET /api/explistrange
pub async fn explist_range(
    State(state): State<AppState>,
    user: AuthUser,
    Query(q): Query<HashMap<String, String>>,
) -> ApiResult<impl IntoResponse> {
    let uid = to_oid(&user.user_id)?;
    let from = q.get("from").ok_or_else(|| ApiError::bad_request("from and to are required"))?;
    let to = q.get("to").ok_or_else(|| ApiError::bad_request("from and to are required"))?;

    let start_date = parse_date(from).ok_or_else(|| ApiError::bad_request("Invalid from date"))?;
    let end_date = parse_date_end_of_day(to).ok_or_else(|| ApiError::bad_request("Invalid to date"))?;

    let mut match_doc = doc! { "userid": uid, "date": { "$gte": start_date, "$lte": end_date } };
    if let Some(ledger_name) = q.get("ledger") {
        if !ledger_name.is_empty() && ledger_name != "all" {
            let Some(found_ledger) = state
                .col("ledgers")
                .find_one(doc! { "userid": uid, "ledger": ledger_name })
                .projection(doc! { "_id": 1 })
                .await?
            else {
                return Ok(Json(json!({ "message": "ok", "items": [], "sumAmount": 0 })));
            };
            match_doc.insert("ledger", found_ledger.get_object_id("_id")?);
        }
    }

    let pipeline = vec![
        doc! { "$match": match_doc },
        doc! { "$sort": { "date": -1, "_id": -1 } },
        doc! {
            "$facet": {
                "items": [
                    { "$lookup": { "from": "ledgers", "localField": "ledger", "foreignField": "_id", "as": "ledger" } },
                    { "$unwind": { "path": "$ledger", "preserveNullAndEmptyArrays": true } },
                    { "$project": { "_id": 1, "date": 1, "amount": 1, "narration": 1, "ledger._id": 1, "ledger.ledger": 1 } }
                ],
                "meta": [{ "$group": { "_id": Bson::Null, "sumAmount": { "$sum": "$amount" } } }]
            }
        },
    ];

    let results = collect_docs(state.col("expenses").aggregate(pipeline).await?).await?;
    let first = results.first();
    let items_json = first
        .and_then(|d| d.get_array("items").ok())
        .map(|arr| Value::Array(arr.iter().map(bson_to_json).collect()))
        .unwrap_or_else(|| Value::Array(vec![]));
    let sum_amount = first
        .and_then(|d| d.get_array("meta").ok())
        .and_then(|arr| arr.first())
        .and_then(|b| b.as_document())
        .map(|m| bson_num(m.get("sumAmount")))
        .unwrap_or(0.0);

    Ok(Json(json!({ "message": "ok", "items": items_json, "sumAmount": sum_amount })))
}

/// GET /api/ledgerdetail
pub async fn ledger_detail_list(
    State(state): State<AppState>,
    user: AuthUser,
    Query(q): Query<HashMap<String, String>>,
) -> ApiResult<impl IntoResponse> {
    let uid = to_oid(&user.user_id)?;
    let month: u32 = q
        .get("month")
        .and_then(|s| s.parse().ok())
        .ok_or_else(|| ApiError::bad_request("month and year are required"))?;
    let year: i32 = q
        .get("year")
        .and_then(|s| s.parse().ok())
        .ok_or_else(|| ApiError::bad_request("month and year are required"))?;

    let (start_date, end_date) = month_bounds_utc(year, month)?;
    let mut match_doc = doc! { "userid": uid, "date": { "$gte": start_date, "$lte": end_date } };
    if let Some(lid) = q.get("ledgerId") {
        if !lid.is_empty() && lid != "all" {
            match_doc.insert("ledger", to_oid(lid)?);
        }
    }

    let items = collect_docs(
        state
            .col("expenses")
            .aggregate(vec![
                doc! { "$match": match_doc },
                doc! { "$sort": { "date": -1, "_id": -1 } },
                doc! { "$lookup": { "from": "ledgers", "localField": "ledger", "foreignField": "_id", "as": "ledger" } },
                doc! { "$unwind": { "path": "$ledger", "preserveNullAndEmptyArrays": true } },
                doc! { "$project": { "_id": 1, "date": 1, "amount": 1, "narration": 1, "ledger._id": 1, "ledger.ledger": 1 } },
            ])
            .await?,
    )
    .await?;

    let sum_amount: f64 = items.iter().map(|d| bson_num(d.get("amount"))).sum();
    Ok(Json(json!({ "message": "ok", "items": docs_to_json(&items), "sumAmount": sum_amount })))
}

/// POST /api/expdetail
pub async fn exp_detail(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    let exp_id = body["expId"].as_str().unwrap_or("");
    if exp_id.is_empty() {
        return Err(ApiError::bad_request("Expense Id is Required"));
    }
    let exp_oid = to_oid(exp_id)?;
    let mut match_doc = doc! { "_id": exp_oid };
    if !user.is_admin {
        match_doc.insert("userid", to_oid(&user.user_id)?);
    }

    let docs = collect_docs(
        state
            .col("expenses")
            .aggregate(vec![
                doc! { "$match": match_doc },
                doc! { "$limit": 1 },
                doc! { "$lookup": { "from": "ledgers", "localField": "ledger", "foreignField": "_id", "as": "ledger" } },
                doc! { "$unwind": { "path": "$ledger", "preserveNullAndEmptyArrays": true } },
            ])
            .await?,
    )
    .await?;

    let Some(doc) = docs.first() else {
        return Err(ApiError::not_found("Expense not found"));
    };

    Ok(Json(json!({ "data": doc_to_json(doc) })))
}

/// GET /api/userdata
pub async fn user_data(
    State(state): State<AppState>,
    user: AuthUser,
) -> ApiResult<impl IntoResponse> {
    let uid = to_oid(&user.user_id)?;

    let (profile_opt, ledgers) = tokio::try_join!(
        async {
            state
                .col("users")
                .find_one(doc! { "_id": uid })
                .projection(doc! { "password": 0, "refreshTokens": 0 })
                .await
                .map_err(ApiError::from)
        },
        async {
            let c = state
                .col("ledgers")
                .find(doc! { "userid": uid })
                .projection(doc! { "ledger": 1, "budget": 1 })
                .sort(doc! { "createdAt": -1 })
                .await?;
            collect_docs(c).await
        }
    )?;

    let Some(profile) = profile_opt else {
        return Err(ApiError::not_found("User profile not found"));
    };

    Ok(Json(json!({
        "user": doc_to_json(&profile),
        "ledger": docs_to_json(&ledgers)
    })))
}

/// POST /api/userledger (kept for parity)
pub async fn user_ledger(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    let Some(arr) = body["userledger"].as_array() else {
        return Err(ApiError::unprocessable("Ledger Can't be Blank"));
    };
    if arr.is_empty() {
        return Err(ApiError::unprocessable("Ledger Can't be Blank"));
    }

    let uid = to_oid(&user.user_id)?;
    let Some(doc) = state
        .col("users")
        .find_one(doc! { "_id": uid })
        .projection(doc! { "password": 0, "refreshTokens": 0 })
        .await?
    else {
        return Err(ApiError::not_found("User not found"));
    };

    Ok(Json(json!({
        "message": "ledger sync",
        "data": doc_to_json(&doc)
    })))
}

/// POST /api/deletemanyexp (admin)
pub async fn admin_delete_many(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["admin"])?;
    let ids: Vec<ObjectId> = body["id"]
        .as_array()
        .ok_or_else(|| ApiError::unprocessable("Valid ID array required"))?
        .iter()
        .filter_map(|v| v.as_str().and_then(try_oid))
        .collect();

    if ids.is_empty() {
        return Err(ApiError::unprocessable("Valid ID array required"));
    }

    let result = state
        .col("expenses")
        .delete_many(doc! { "_id": { "$in": ids } })
        .await?;

    if result.deleted_count == 0 {
        return Err(ApiError::forbidden(
            "No expenses deleted or unauthorized access",
        ));
    }

    Ok(Json(json!({
        "message": "Deleted Successfully",
        "data": { "deletedCount": result.deleted_count }
    })))
}

/// POST /api/adminupdateexp (admin)
pub async fn admin_update_exp(
    State(state): State<AppState>,
    user: AuthUser,
    Json(body): Json<Value>,
) -> ApiResult<impl IntoResponse> {
    user.require_role(&["admin"])?;
    let exp_oid = to_oid(body["_id"].as_str().unwrap_or(""))?;
    let mut set_doc = doc! { "updatedAt": now_bson() };
    if let Some(l) = body["ledger"].as_str().and_then(try_oid) {
        set_doc.insert("ledger", l);
    }
    if let Some(d) = body["date"].as_str().and_then(parse_date) {
        set_doc.insert("date", d);
    }
    if body.get("amount").is_some() {
        set_doc.insert("amount", parse_amount_bson(body.get("amount"))?);
    }
    if let Some(n) = body["narration"].as_str() {
        set_doc.insert("narration", n);
    }

    let updated = state
        .col("expenses")
        .find_one_and_update(doc! { "_id": exp_oid }, doc! { "$set": set_doc })
        .await?;
    if updated.is_none() {
        return Err(ApiError::forbidden(
            "You are not allowed to update this expense",
        ));
    }
    Ok(Json(json!({ "message": "Updated Successfully" })))
}
