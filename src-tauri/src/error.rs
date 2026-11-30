use serde::Serialize;

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("{0}")]
    Msg(String),
    #[error("Database error: {0}")]
    Db(#[from] rusqlite::Error),
    #[error("File error: {0}")]
    Io(#[from] std::io::Error),
    #[error("Serialization error: {0}")]
    Serde(#[from] serde_json::Error),
    #[error("Ordinary error: {0}")]
    Json(String),
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serializer.serialize_str(&self.to_string())
    }
}

pub type AppResult<T> = Result<T, AppError>;

pub fn err<T>(msg: impl Into<String>) -> AppResult<T> {
    Err(AppError::Msg(msg.into()))
}

impl From<String> for AppError {
    fn from(v: String) -> Self {
        AppError::Msg(v)
    }
}

impl From<&str> for AppError {
    fn from(v: &str) -> Self {
        AppError::Msg(v.to_string())
    }
}
