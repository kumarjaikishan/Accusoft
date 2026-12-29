use crate::config::Config;
use mongodb::{bson::Document, Client, Collection, Database};
use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::Mutex;

#[derive(Clone)]
pub struct AppState {
    pub config: Arc<Config>,
    pub db: Database,
    pub http: reqwest::Client,
    pub rate_limiter: Arc<RateLimiter>,
}

impl AppState {
    pub async fn init(config: Config) -> Result<Self, String> {
        let mut client_options = mongodb::options::ClientOptions::parse(&config.mongo_uri)
            .await
            .map_err(|e| format!("Failed to parse MongoDB URI: {e}"))?;

        client_options.max_pool_size = Some(10);
        client_options.min_pool_size = Some(2);
        client_options.max_idle_time = Some(Duration::from_secs(60));
        client_options.server_selection_timeout = Some(Duration::from_secs(10));
        client_options.connect_timeout = Some(Duration::from_secs(10));

        let client = Client::with_options(client_options)
            .map_err(|e| format!("Failed to build MongoDB client: {e}"))?;

        // Extract database name from URI, fallback to "test" (Mongoose default if URI has no db name)
        let db = client
            .default_database()
            .unwrap_or_else(|| client.database("test"));

        // Verify connectivity at startup
        db.run_command(mongodb::bson::doc! { "ping": 1 })
            .await
            .map_err(|e| format!("MongoDB ping failed: {e}"))?;

        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(30))
            .build()
            .map_err(|e| format!("Failed to build HTTP client: {e}"))?;

        Ok(Self {
            config: Arc::new(config),
            db,
            http,
            rate_limiter: Arc::new(RateLimiter::new()),
        })
    }

    pub fn col(&self, name: &str) -> Collection<Document> {
        self.db.collection::<Document>(name)
    }
}

/// Lightweight in-memory sliding-window rate limiter matching server/middleware/rate_limit.js
pub struct RateLimiter {
    buckets: Mutex<HashMap<String, (u32, Instant)>>,
}

impl RateLimiter {
    pub fn new() -> Self {
        Self {
            buckets: Mutex::new(HashMap::new()),
        }
    }

    pub async fn check(&self, key: String, max_requests: u32, window: Duration) -> bool {
        let now = Instant::now();
        let mut map = self.buckets.lock().await;

        // Opportunistic cleanup to keep memory bounded
        if map.len() > 2000 {
            map.retain(|_, (_, start)| now.duration_since(*start) < Duration::from_secs(3600));
        }

        let entry = map.entry(key).or_insert((0, now));
        if now.duration_since(entry.1) >= window {
            *entry = (1, now);
            return true;
        }
        if entry.0 >= max_requests {
            return false;
        }
        entry.0 += 1;
        true
    }
}
