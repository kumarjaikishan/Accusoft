mod config;
mod error;
mod middleware;
mod routes;
mod state;
mod utils;

use axum::{
    http::{header, HeaderValue, Method, StatusCode},
    response::IntoResponse,
    routing::{any, get, patch, post, put},
    Json, Router,
};
use serde_json::json;
use state::AppState;
use tower_http::{
    compression::CompressionLayer,
    cors::CorsLayer,
    limit::RequestBodyLimitLayer,
    set_header::SetResponseHeaderLayer,
};

fn build_api_router() -> Router<AppState> {
    Router::new()
        // Health check
        .route("/health", get(routes::ops::health))
        // Auth & Profile
        .route("/jwtcheck", get(routes::auth::jwt_check))
        .route("/signup", post(routes::auth::signup))
        .route("/login", post(routes::auth::login))
        .route("/auth/google", post(routes::auth::google_auth))
        .route("/verify-otp", post(routes::auth::verify_otp))
        .route("/reset-password-otp", post(routes::auth::reset_password_otp))
        .route("/resend-otp", post(routes::auth::resend_otp))
        .route("/verify", get(routes::auth::verify))
        .route("/refresh", post(routes::auth::refresh_token))
        .route("/logout", post(routes::auth::logout))
        .route("/passreset", get(routes::auth::passreset))
        .route("/setpassword", post(routes::auth::setpassword))
        .route("/checkmail", post(routes::auth::checkmail))
        .route("/photo", post(routes::auth::photo))
        .route("/updateuserdetail", post(routes::auth::update_user_detail))
        .route("/cookieconsent", post(routes::auth::update_cookie_consent))
        // Expenses
        .route("/expdetail", post(routes::expense::exp_detail))
        .route("/explist", get(routes::expense::explist))
        .route("/ledgersummary", get(routes::expense::ledger_summary))
        .route("/homesummary", get(routes::expense::home_summary))
        .route("/explistrange", get(routes::expense::explist_range))
        .route("/ledgerdetail", get(routes::expense::ledger_detail_list))
        .route("/addexpense", post(routes::expense::add_expense))
        .route("/updateexp", post(routes::expense::update_exp))
        .route("/deleteExpense", post(routes::expense::delete_many))
        .route("/userdata", get(routes::expense::user_data))
        .route("/userledger", post(routes::expense::user_ledger))
        // Expense Ledgers
        .route("/addledger", post(routes::ledger::add_ledger))
        .route("/updateledger", post(routes::ledger::update_ledger))
        .route("/mergeledger", post(routes::ledger::merge_ledger))
        .route("/deleteledger", post(routes::ledger::delete_ledger))
        // Contact Inquiries
        .route("/contact", post(routes::contact::submit_contact))
        .route("/admin/contacts", get(routes::contact::get_all_contacts))
        .route(
            "/admin/contacts/{id}",
            put(routes::contact::update_contact_status).delete(routes::contact::delete_contact),
        )
        // Admin
        .route("/admindash", get(routes::admin::admin_dash))
        .route("/adminexp", get(routes::admin::all_expense))
        .route("/adminuser", get(routes::admin::all_user))
        .route("/adminuserupdate", post(routes::admin::user_update))
        .route("/admin/vault-access", post(routes::admin::toggle_vault_access))
        .route("/removeuser", post(routes::admin::remove_user))
        .route("/deletemanyexp", post(routes::expense::admin_delete_many))
        .route("/adminupdateexp", post(routes::expense::admin_update_exp))
        // Benchmarks & Deploy
        .route("/slow", post(routes::ops::slow))
        .route("/stillslow", post(routes::ops::still_slow))
        .route("/admin/deploy", post(routes::ops::trigger_deploy_body))
        .route("/admin/deploy/{project}", any(routes::ops::trigger_deploy_param))
        .route("/deploy/{project}", any(routes::ops::trigger_deploy_param))
        // Categories & Sections (Notes)
        .route(
            "/category",
            get(routes::notes::get_categories).post(routes::notes::create_category),
        )
        .route(
            "/category/{id}",
            put(routes::notes::update_category).delete(routes::notes::delete_category),
        )
        .route("/section", post(routes::notes::create_section))
        .route(
            "/section/{id}",
            put(routes::notes::update_section).delete(routes::notes::delete_section),
        )
        // Zero-Knowledge Encrypted Credential Vault (Feature Flag + Admin Default)
        .route("/admin/vault/meta", get(routes::vault::get_vault_meta))
        .route("/admin/vault/init", post(routes::vault::init_vault))
        .route("/admin/vault/items", get(routes::vault::get_vault_items))
        .route("/admin/vault/item", post(routes::vault::create_vault_item))
        .route(
            "/admin/vault/item/{id}",
            put(routes::vault::update_vault_item).delete(routes::vault::delete_vault_item),
        )
        // Utility: Financial Account Ledgers (Khata)
        .route(
            "/util/ledgers",
            get(routes::account_ledger::get_all_ledgers)
                .post(routes::account_ledger::create_account_ledger),
        )
        .route(
            "/util/ledgers/{id}",
            put(routes::account_ledger::update_account_ledger)
                .delete(routes::account_ledger::delete_account_ledger),
        )
        .route(
            "/util/ledgers/{id}/statement",
            get(routes::account_ledger::get_ledger_statement),
        )
        .route(
            "/util/ledgers/entry",
            post(routes::account_ledger::add_ledger_entry),
        )
        .route(
            "/util/ledgers/entry/{id}",
            put(routes::account_ledger::update_ledger_entry)
                .delete(routes::account_ledger::delete_ledger_entry),
        )
        // Utility: Todos
        .route(
            "/util/todos",
            get(routes::todo::get_todos).post(routes::todo::create_todo),
        )
        .route(
            "/util/todos/clear-completed",
            post(routes::todo::clear_completed),
        )
        .route(
            "/util/todos/{id}",
            put(routes::todo::update_todo).delete(routes::todo::delete_todo),
        )
        .route("/util/todos/{id}/toggle", patch(routes::todo::toggle_todo))
}

async fn fallback_404() -> impl IntoResponse {
    (
        StatusCode::NOT_FOUND,
        Json(json!({
            "statusCode": 404,
            "success": false,
            "message": "Endpoint not found",
            "errors": []
        })),
    )
}

async fn shutdown_signal() {
    let ctrl_c = async {
        tokio::signal::ctrl_c()
            .await
            .expect("Failed to install Ctrl+C handler");
    };
    #[cfg(unix)]
    let terminate = async {
        tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
            .expect("Failed to install SIGTERM handler")
            .recv()
            .await;
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
    println!("Shutdown signal received, stopping Accusoft Rust server gracefully...");
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "info".into()),
        )
        .init();

    let cfg = config::Config::from_env().unwrap_or_else(|e| {
        eprintln!("Configuration error: {e}");
        std::process::exit(1);
    });
    let port = cfg.port;

    let origins: Vec<HeaderValue> = cfg
        .allowed_origins
        .iter()
        .filter_map(|o| o.parse::<HeaderValue>().ok())
        .collect();

    let state = AppState::init(cfg).await.unwrap_or_else(|e| {
        eprintln!("Startup failed: {e}");
        std::process::exit(1);
    });
    println!("MongoDB connected successfully (Rust pool: min=2, max=10)");

    let cors = CorsLayer::new()
        .allow_origin(origins)
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([
            header::AUTHORIZATION,
            header::CONTENT_TYPE,
            header::ACCEPT,
        ])
        .allow_credentials(true);

    let app = Router::new()
        .nest("/api", build_api_router())
        .fallback(fallback_404)
        .layer(RequestBodyLimitLayer::new(10 * 1024 * 1024)) // 10 MB upload cap
        .layer(CompressionLayer::new())
        .layer(cors)
        // Security headers (Helmet equivalents)
        .layer(SetResponseHeaderLayer::overriding(
            header::X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::X_FRAME_OPTIONS,
            HeaderValue::from_static("SAMEORIGIN"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::HeaderName::from_static("cross-origin-resource-policy"),
            HeaderValue::from_static("cross-origin"),
        ))
        .with_state(state);

    let addr = format!("0.0.0.0:{port}");
    let listener = tokio::net::TcpListener::bind(&addr)
        .await
        .unwrap_or_else(|e| {
            eprintln!("Failed to bind {addr}: {e}");
            std::process::exit(1);
        });
    println!("Accusoft Rust server listening at http://localhost:{port}");

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await
        .unwrap_or_else(|e| {
            eprintln!("Server error: {e}");
            std::process::exit(1);
        });
}

// Compatibility shim for WinLibs MinGW v16 headers (which redirect `nanosleep` to
// `nanosleep64`) when linking with Rust's bundled self-contained `libpthread.a`.
// Compiled only on x86_64-pc-windows-gnu; Linux / Oracle VPS builds ignore this.
#[cfg(all(target_os = "windows", target_env = "gnu"))]
mod win_gnu_shims {
    #[repr(C)]
    pub struct Timespec64 {
        pub tv_sec: i64,
        pub tv_nsec: i32,
    }

    #[no_mangle]
    pub unsafe extern "C" fn nanosleep64(
        request: *const Timespec64,
        remain: *mut Timespec64,
    ) -> i32 {
        if request.is_null() {
            return -1;
        }
        let req = &*request;
        if req.tv_sec < 0 || req.tv_nsec < 0 || req.tv_nsec >= 1_000_000_000 {
            return -1;
        }
        std::thread::sleep(std::time::Duration::new(req.tv_sec as u64, req.tv_nsec as u32));
        if !remain.is_null() {
            (*remain).tv_sec = 0;
            (*remain).tv_nsec = 0;
        }
        0
    }
}
