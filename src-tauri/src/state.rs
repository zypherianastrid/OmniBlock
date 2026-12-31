use parking_lot::{Mutex, RwLock};
use rusqlite::Connection;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64};
use std::sync::Arc;
use std::time::{Duration, Instant};

use crate::engine::FilterEngine;
use crate::net::ca::CaManager;
use crate::net::dns::DnsSinkholeHandle;
use crate::net::proxy::{ProxyHandle, ProxyRuntimeFlags};
use crate::parental::ParentalGuard;

/// Jam sesi monotonik yang otomatis berhenti saat proteksi dijeda dan melanjutkan
/// tanpa lonjakan detik saat diaktifkan kembali.
#[derive(Debug)]
pub struct SessionClock {
    accumulated: Duration,
    running_since: Option<Instant>,
}

impl SessionClock {
    pub fn new(running: bool) -> Self {
        Self {
            accumulated: Duration::ZERO,
            running_since: running.then(Instant::now),
        }
    }

    pub fn set_running(&mut self, running: bool) {
        match (running, self.running_since) {
            (true, None) => {
                self.running_since = Some(Instant::now());
            }
            (false, Some(started)) => {
                self.accumulated = self.accumulated.saturating_add(started.elapsed());
                self.running_since = None;
            }
            _ => {}
        }
    }

    pub fn elapsed_secs(&self) -> u64 {
        let live = self
            .running_since
            .map(|started| started.elapsed())
            .unwrap_or(Duration::ZERO);
        self.accumulated.saturating_add(live).as_secs()
    }
}

pub struct AppState {
    pub db: Arc<Mutex<Connection>>,
    pub log_dir: PathBuf,
    pub data_dir: PathBuf,
    pub ca_dir: PathBuf,
    pub filter_cache_dir: PathBuf,
    pub parental_cache_dir: PathBuf,
    pub filter_engine: Arc<FilterEngine>,
    pub parental_guard: Arc<ParentalGuard>,
    pub ca_manager: Arc<CaManager>,
    pub proxy_flags: Arc<RwLock<ProxyRuntimeFlags>>,
    pub proxy_handle: Arc<Mutex<Option<ProxyHandle>>>,
    pub dns_handle: Arc<Mutex<Option<DnsSinkholeHandle>>>,
    pub ca_trusted: Arc<AtomicBool>,
    pub silent_mode: Arc<AtomicBool>,
    pub session_number: u32,
    pub session_started_at: String,
    pub session_clock: Arc<Mutex<SessionClock>>,
    pub pause_generation: Arc<AtomicU64>,
}
