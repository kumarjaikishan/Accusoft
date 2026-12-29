use std::env;

#[derive(Clone, Debug)]
pub struct Config {
    pub port: u16,
    pub mongo_uri: String,
    pub jwt_secret: String,
    pub refresh_secret: String,
    pub gmail_user: String,
    pub gmail_password: String,
    pub frontend_url: String,
    pub cloudinary_cloud_name: String,
    pub cloudinary_api_key: String,
    pub cloudinary_api_secret: String,
    pub allowed_origins: Vec<String>,
}

impl Config {
    pub fn from_env() -> Result<Self, String> {
        // Load server-rust/.env first (overrides), then fall back to ../server/.env
        // for any keys not set in server-rust/.env (dotenvy never overwrites existing vars).
        let _ = dotenvy::dotenv();
        let _ = dotenvy::from_filename("../server/.env");

        let port = env::var("RUST_PORT")
            .ok()
            .and_then(|v| v.parse::<u16>().ok())
            .unwrap_or(5011);

        let mongo_uri = env::var("db")
            .or_else(|_| env::var("MONGO_URI"))
            .map_err(|_| "Missing db / MONGO_URI environment variable".to_string())?;

        let jwt_secret = env::var("jwt_token")
            .map_err(|_| "Missing jwt_token environment variable".to_string())?;

        let refresh_secret = env::var("refresh_token")
            .map_err(|_| "Missing refresh_token environment variable".to_string())?;

        let gmail_user = env::var("gmail_user")
            .unwrap_or_else(|_| "kumar.jaikishan0@gmail.com".to_string());
        let gmail_password = env::var("gmail_password").unwrap_or_default();

        let frontend_url = env::var("frontEndUrl")
            .unwrap_or_else(|_| "https://accusoft.battlefiesta.in".to_string());

        let cloudinary_cloud_name = env::var("CLOUDINARY_CLOUD_NAME")
            .unwrap_or_else(|_| "dusxlxlvm".to_string());
        let cloudinary_api_key = env::var("CLOUDINARY_API_KEY")
            .or_else(|_| env::var("api_key"))
            .unwrap_or_default();
        let cloudinary_api_secret = env::var("CLOUDINARY_API_SECRET")
            .or_else(|_| env::var("api_secret"))
            .unwrap_or_default();

        let mut allowed_origins = vec![
            "http://localhost:5173".to_string(),
            "http://localhost:5174".to_string(),
        ];
        if !frontend_url.is_empty() && !allowed_origins.contains(&frontend_url) {
            allowed_origins.push(frontend_url.clone());
        }

        Ok(Self {
            port,
            mongo_uri,
            jwt_secret,
            refresh_secret,
            gmail_user,
            gmail_password,
            frontend_url,
            cloudinary_cloud_name,
            cloudinary_api_key,
            cloudinary_api_secret,
            allowed_origins,
        })
    }
}
