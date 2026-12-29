use crate::error::{ApiError, ApiResult};
use bson::{oid::ObjectId, Bson, DateTime as BsonDateTime, Document};
use chrono::{DateTime, NaiveDate, SecondsFormat, TimeZone, Utc};
use serde_json::{Map, Value};

/// Convert a BSON value into Mongoose-compatible JSON:
/// - ObjectId -> plain hex string (NOT `{"$oid": "..."}`)
/// - DateTime -> ISO-8601 UTC string (NOT `{"$date": "..."}`)
pub fn bson_to_json(b: &Bson) -> Value {
    match b {
        Bson::Double(v) => {
            if v.is_finite() {
                Value::from(*v)
            } else {
                Value::Null
            }
        }
        Bson::String(s) => Value::String(s.clone()),
        Bson::Array(arr) => Value::Array(arr.iter().map(bson_to_json).collect()),
        Bson::Document(doc) => doc_to_json(doc),
        Bson::Boolean(b) => Value::Bool(*b),
        Bson::Null | Bson::Undefined => Value::Null,
        Bson::Int32(i) => Value::from(*i),
        Bson::Int64(i) => Value::from(*i),
        Bson::ObjectId(oid) => Value::String(oid.to_hex()),
        Bson::DateTime(dt) => {
            let chrono_dt = dt.to_chrono();
            Value::String(chrono_dt.to_rfc3339_opts(SecondsFormat::Millis, true))
        }
        Bson::Timestamp(ts) => Value::from(ts.time),
        Bson::Decimal128(d) => Value::String(d.to_string()),
        _ => Value::Null,
    }
}

pub fn doc_to_json(doc: &Document) -> Value {
    let mut map = Map::with_capacity(doc.len());
    for (k, v) in doc {
        map.insert(k.clone(), bson_to_json(v));
    }
    Value::Object(map)
}

pub fn docs_to_json(docs: &[Document]) -> Value {
    Value::Array(docs.iter().map(doc_to_json).collect())
}

pub fn to_oid(id: &str) -> ApiResult<ObjectId> {
    ObjectId::parse_str(id.trim()).map_err(|_| ApiError::bad_request("Invalid ID format"))
}

pub fn try_oid(id: &str) -> Option<ObjectId> {
    ObjectId::parse_str(id.trim()).ok()
}

pub fn bson_num(b: Option<&Bson>) -> f64 {
    match b {
        Some(Bson::Int32(i)) => *i as f64,
        Some(Bson::Int64(i)) => *i as f64,
        Some(Bson::Double(d)) => *d,
        Some(Bson::String(s)) => s.trim().parse::<f64>().unwrap_or(0.0),
        _ => 0.0,
    }
}

pub fn json_num(v: Option<&Value>) -> Option<f64> {
    match v {
        Some(Value::Number(n)) => n.as_f64(),
        Some(Value::String(s)) => s.trim().parse::<f64>().ok(),
        _ => None,
    }
}

pub fn capitalize(val: &str) -> String {
    val.split_whitespace()
        .map(|w| {
            let mut chars = w.chars();
            match chars.next() {
                None => String::new(),
                Some(first) => {
                    first.to_uppercase().collect::<String>() + &chars.as_str().to_lowercase()
                }
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

/// Parse an ISO timestamp or YYYY-MM-DD date string into a BSON DateTime (UTC).
pub fn parse_date(s: &str) -> Option<BsonDateTime> {
    let trimmed = s.trim();
    if trimmed.is_empty() {
        return None;
    }
    if let Ok(dt) = DateTime::parse_from_rfc3339(trimmed) {
        return Some(BsonDateTime::from_chrono(dt.with_timezone(&Utc)));
    }
    if let Ok(nd) = NaiveDate::parse_from_str(trimmed, "%Y-%m-%d") {
        let dt = Utc.from_utc_datetime(&nd.and_hms_opt(0, 0, 0)?);
        return Some(BsonDateTime::from_chrono(dt));
    }
    None
}

pub fn parse_date_end_of_day(s: &str) -> Option<BsonDateTime> {
    let trimmed = s.trim();
    if let Ok(nd) = NaiveDate::parse_from_str(trimmed, "%Y-%m-%d") {
        let dt = Utc.from_utc_datetime(&nd.and_hms_milli_opt(23, 59, 59, 999)?);
        return Some(BsonDateTime::from_chrono(dt));
    }
    if let Ok(dt) = DateTime::parse_from_rfc3339(trimmed) {
        let d = dt.with_timezone(&Utc).date_naive();
        let end = Utc.from_utc_datetime(&d.and_hms_milli_opt(23, 59, 59, 999)?);
        return Some(BsonDateTime::from_chrono(end));
    }
    None
}

pub fn now_bson() -> BsonDateTime {
    BsonDateTime::now()
}

pub fn regex_escape(input: &str) -> String {
    regex::escape(input)
}

pub fn escape_html(s: &str) -> String {
    s.trim()
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

pub fn parse_amount_bson(v: Option<&Value>) -> ApiResult<Bson> {
    let n = json_num(v).ok_or_else(|| ApiError::bad_request("Valid numeric amount is required"))?;
    if !n.is_finite() {
        return Err(ApiError::bad_request("Valid numeric amount is required"));
    }
    if n.fract() == 0.0 && n >= i32::MIN as f64 && n <= i32::MAX as f64 {
        Ok(Bson::Int32(n as i32))
    } else {
        Ok(Bson::Double(n))
    }
}
