use serde::Serialize;
use specta::Type;
use thiserror::Error;

#[derive(Debug, Error, Serialize, Type)]
#[serde(tag = "code", content = "message")]
pub enum OmniBlockError {
    #[error("Kesalahan basis data: {0}")]
    Database(String),

    #[error("Kesalahan berkas sistem: {0}")]
    Io(String),

    #[error("Gagal memproses arsip diagnostik: {0}")]
    Zip(String),

    #[error("Kesalahan pengaturan sistem: {0}")]
    System(String),

    #[error("Input tidak valid: {0}")]
    Validation(String),
}

impl From<rusqlite::Error> for OmniBlockError {
    fn from(err: rusqlite::Error) -> Self {
        Self::Database(err.to_string())
    }
}

impl From<std::io::Error> for OmniBlockError {
    fn from(err: std::io::Error) -> Self {
        Self::Io(err.to_string())
    }
}

impl From<zip::result::ZipError> for OmniBlockError {
    fn from(err: zip::result::ZipError) -> Self {
        Self::Zip(err.to_string())
    }
}
