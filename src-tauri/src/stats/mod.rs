use chrono::{Datelike, Weekday};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::error::OmniBlockError;

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ProtectionConfig {
    pub enabled: bool,
    pub paused_until: Option<String>,
    pub level: String,
    pub ad_block: bool,
    pub anti_tracker: bool,
    pub malware_block: bool,
    pub anti_fingerprint: bool,
    pub https_filter: bool,
    pub cosmetic_filter: bool,
    pub dns_blocker: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ExceptionEntry {
    pub id: i64,
    pub module: String,
    pub domain: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct DomainStat {
    pub domain: String,
    pub category: String,
    pub count: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct DailyStat {
    pub day_label: String,
    pub blocked_count: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct MetricSeriesPoint {
    pub label: String,
    pub value: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct RatioBreakdown {
    pub ads_pct: u32,
    pub trackers_pct: u32,
    pub malware_pct: u32,
    pub allowed_pct: u32,
    pub total_blocked_pct: u32,
    pub blocked_count: u64,
    pub allowed_count: u64,
    pub total_count: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct HourlyActivitySlot {
    pub slot_label: String,
    pub blocked_count: u64,
    pub allowed_count: u64,
    pub bytes_saved: u64,
    pub pct: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct DashboardStats {
    pub ads_blocked: u64,
    pub trackers_blocked: u64,
    pub bytes_saved: u64,
    pub protected_apps: u32,
    pub ads_delta_pct: i32,
    pub trackers_delta_pct: i32,
    pub bytes_delta_pct: i32,
    pub ads_series: Vec<MetricSeriesPoint>,
    pub trackers_series: Vec<MetricSeriesPoint>,
    pub bytes_series: Vec<MetricSeriesPoint>,
    pub apps_series: Vec<MetricSeriesPoint>,
    pub weekly: Vec<DailyStat>,
    pub top_domains: Vec<DomainStat>,
    pub ratio: RatioBreakdown,
    pub session_number: u32,
    pub session_started_at: String,
    pub session_elapsed_seconds: u64,
    pub hourly_activity: Vec<u64>,
    pub hourly_slots: Vec<HourlyActivitySlot>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct NotificationItem {
    pub id: i64,
    pub title: String,
    pub body: String,
    pub kind: String,
    pub is_read: bool,
    pub created_at: String,
}

pub fn load_protection_config(conn: &Connection) -> Result<ProtectionConfig, OmniBlockError> {
    let row = conn.query_row(
        "SELECT enabled, paused_until, level, ad_block, anti_tracker, malware_block,
                anti_fingerprint, https_filter, cosmetic_filter, dns_blocker
         FROM protection_state WHERE id = 1",
        [],
        |r| {
            Ok(ProtectionConfig {
                enabled: r.get::<_, i64>(0)? != 0,
                paused_until: r.get(1)?,
                level: r.get(2)?,
                ad_block: r.get::<_, i64>(3)? != 0,
                anti_tracker: r.get::<_, i64>(4)? != 0,
                malware_block: r.get::<_, i64>(5)? != 0,
                anti_fingerprint: r.get::<_, i64>(6)? != 0,
                https_filter: r.get::<_, i64>(7)? != 0,
                cosmetic_filter: r.get::<_, i64>(8)? != 0,
                dns_blocker: r.get::<_, i64>(9)? != 0,
            })
        },
    )?;
    Ok(row)
}

pub fn save_protection_config(
    conn: &Connection,
    cfg: &ProtectionConfig,
) -> Result<ProtectionConfig, OmniBlockError> {
    if !matches!(cfg.level.as_str(), "standard" | "balanced" | "strict") {
        return Err(OmniBlockError::Validation(format!(
            "Level perlindungan tidak valid: {}",
            cfg.level
        )));
    }
    conn.execute(
        "UPDATE protection_state
         SET enabled = ?1, paused_until = ?2, level = ?3,
             ad_block = ?4, anti_tracker = ?5, malware_block = ?6,
             anti_fingerprint = ?7, https_filter = ?8, cosmetic_filter = ?9,
             dns_blocker = ?10, updated_at = datetime('now')
         WHERE id = 1",
        params![
            i64::from(cfg.enabled),
            cfg.paused_until,
            cfg.level,
            i64::from(cfg.ad_block),
            i64::from(cfg.anti_tracker),
            i64::from(cfg.malware_block),
            i64::from(cfg.anti_fingerprint),
            i64::from(cfg.https_filter),
            i64::from(cfg.cosmetic_filter),
            i64::from(cfg.dns_blocker),
        ],
    )?;
    load_protection_config(conn)
}

pub fn list_exceptions(
    conn: &Connection,
    profile_id: &str,
) -> Result<Vec<ExceptionEntry>, OmniBlockError> {
    let mut stmt = conn.prepare(
        "SELECT id, module, domain FROM exceptions WHERE profile_id = ?1 ORDER BY id DESC",
    )?;
    let rows = stmt.query_map([profile_id], |r| {
        Ok(ExceptionEntry {
            id: r.get(0)?,
            module: r.get(1)?,
            domain: r.get(2)?,
        })
    })?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row?);
    }
    Ok(out)
}

pub fn add_exception(
    conn: &Connection,
    profile_id: &str,
    module: &str,
    domain: &str,
) -> Result<Vec<ExceptionEntry>, OmniBlockError> {
    let clean = domain.trim().to_ascii_lowercase();
    if clean.is_empty() || clean.contains(' ') {
        return Err(OmniBlockError::Validation(
            "Domain pengecualian tidak valid".to_string(),
        ));
    }
    conn.execute(
        "INSERT OR IGNORE INTO exceptions (profile_id, module, domain, created_at)
         VALUES (?1, ?2, ?3, datetime('now'))",
        params![profile_id, module, clean],
    )?;
    list_exceptions(conn, profile_id)
}

pub fn remove_exception(
    conn: &Connection,
    profile_id: &str,
    id: i64,
) -> Result<Vec<ExceptionEntry>, OmniBlockError> {
    conn.execute(
        "DELETE FROM exceptions WHERE id = ?1 AND profile_id = ?2",
        params![id, profile_id],
    )?;
    list_exceptions(conn, profile_id)
}

pub fn record_stat(
    conn: &Connection,
    category: &str,
    domain: &str,
    blocked: bool,
    bytes_saved: u64,
) -> Result<(), OmniBlockError> {
    record_app_stat(conn, category, domain, "Sistem", "", blocked, bytes_saved)
}

pub fn record_app_stat(
    conn: &Connection,
    category: &str,
    domain: &str,
    app_name: &str,
    exe_lower: &str,
    blocked: bool,
    bytes_saved: u64,
) -> Result<(), OmniBlockError> {
    let bucket = chrono::Utc::now().format("%Y-%m-%d %H:00:00").to_string();
    let b_inc = if blocked { 1i64 } else { 0i64 };
    let a_inc = if blocked { 0i64 } else { 1i64 };
    let clean_app = if app_name.trim().is_empty() {
        "Sistem"
    } else {
        app_name.trim()
    };
    conn.execute(
        "INSERT INTO stats_hourly (bucket_hour, category, domain, app_name, blocked_count, allowed_count, bytes_saved)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
         ON CONFLICT(bucket_hour, category, domain, app_name) DO UPDATE SET
            blocked_count = blocked_count + excluded.blocked_count,
            allowed_count = allowed_count + excluded.allowed_count,
            bytes_saved = bytes_saved + excluded.bytes_saved",
        params![bucket, category, domain, clean_app, b_inc, a_inc, bytes_saved as i64],
    )?;
    if blocked && !exe_lower.is_empty() {
        let _ = conn.execute(
            "UPDATE apps SET blocked_count = blocked_count + 1 WHERE lower(exe_name) = ?1",
            params![exe_lower.to_ascii_lowercase()],
        );
    }
    Ok(())
}

pub fn push_notification(
    conn: &Connection,
    title: &str,
    body: &str,
    kind: &str,
) -> Result<(), OmniBlockError> {
    conn.execute(
        "INSERT INTO notifications (title, body, kind, is_read, created_at)
         VALUES (?1, ?2, ?3, 0, ?4)",
        params![title, body, kind, chrono::Utc::now().to_rfc3339()],
    )?;
    conn.execute(
        "DELETE FROM notifications WHERE id NOT IN (SELECT id FROM notifications ORDER BY id DESC LIMIT 30)",
        [],
    )?;
    Ok(())
}

pub fn list_notifications(conn: &Connection) -> Result<Vec<NotificationItem>, OmniBlockError> {
    let mut stmt = conn.prepare(
        "SELECT id, title, body, kind, is_read, created_at
         FROM notifications
         ORDER BY id DESC
         LIMIT 20",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(NotificationItem {
            id: r.get(0)?,
            title: r.get(1)?,
            body: r.get(2)?,
            kind: r.get(3)?,
            is_read: r.get::<_, i64>(4)? != 0,
            created_at: r.get(5)?,
        })
    })?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

pub fn mark_notifications_read(conn: &Connection) -> Result<Vec<NotificationItem>, OmniBlockError> {
    conn.execute("UPDATE notifications SET is_read = 1 WHERE is_read = 0", [])?;
    list_notifications(conn)
}

pub fn clear_notifications(conn: &Connection) -> Result<Vec<NotificationItem>, OmniBlockError> {
    conn.execute("DELETE FROM notifications", [])?;
    Ok(Vec::new())
}

fn compute_delta_pct(current: i64, previous: i64) -> i32 {
    if current == 0 && previous == 0 {
        return 0;
    }
    if previous <= 0 {
        return 100;
    }
    (((current - previous) as f64 / previous as f64) * 100.0).round() as i32
}

pub fn start_new_session(conn: &Connection) -> Result<(u32, String), OmniBlockError> {
    let next_num: i64 = conn
        .query_row(
            "SELECT COALESCE(MAX(session_number), 0) + 1 FROM sessions",
            [],
            |r| r.get(0),
        )
        .unwrap_or(1);
    let started_at = chrono::Local::now().format("%H.%M").to_string();
    conn.execute(
        "INSERT INTO sessions (session_number, started_at, elapsed_seconds) VALUES (?1, ?2, 0)",
        params![next_num, started_at],
    )?;
    Ok((next_num as u32, started_at))
}

pub fn query_dashboard_stats(
    conn: &Connection,
    session_number: u32,
    session_started_at: &str,
    session_elapsed_seconds: u64,
) -> Result<DashboardStats, OmniBlockError> {
    let ads_blocked: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(blocked_count), 0) FROM stats_hourly WHERE category = 'ads'",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);
    let trackers_blocked: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(blocked_count), 0) FROM stats_hourly WHERE category = 'trackers'",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);
    let malware_blocked: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(blocked_count), 0) FROM stats_hourly WHERE category = 'malware'",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);
    let allowed_total: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(allowed_count), 0) FROM stats_hourly",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);
    let bytes_saved: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(bytes_saved), 0) FROM stats_hourly",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let mut stmt = conn.prepare(
        "SELECT domain, category, SUM(blocked_count) as total
         FROM stats_hourly
         WHERE blocked_count > 0
         GROUP BY domain, category
         ORDER BY total DESC
         LIMIT 500",
    )?;
    let domain_rows = stmt.query_map([], |r| {
        Ok(DomainStat {
            domain: r.get(0)?,
            category: r.get(1)?,
            count: r.get::<_, i64>(2)?.max(0) as u64,
        })
    })?;
    let mut top_domains = Vec::new();
    for row in domain_rows {
        top_domains.push(row?);
    }

    fn indonesian_weekday_short(wd: Weekday) -> &'static str {
        match wd {
            Weekday::Mon => "Sen",
            Weekday::Tue => "Sel",
            Weekday::Wed => "Rab",
            Weekday::Thu => "Kam",
            Weekday::Fri => "Jum",
            Weekday::Sat => "Sab",
            Weekday::Sun => "Min",
        }
    }

    // [OPTIMASI-6] Hitung seri 7 hari aktual (ads, trackers, bytes, weekly total) & top apps dari SQLite.
    let now_local = chrono::Local::now();
    let mut weekly = Vec::with_capacity(7);
    let mut ads_series = Vec::with_capacity(7);
    let mut trackers_series = Vec::with_capacity(7);
    let mut bytes_series = Vec::with_capacity(7);
    for idx in 0..7 {
        let day = now_local - chrono::Duration::days((6 - idx) as i64);
        let day_str = day.date_naive().format("%Y-%m-%d").to_string();
        let label = indonesian_weekday_short(day.weekday()).to_string();
        let (ads_cnt, trk_cnt, mal_cnt, day_bytes): (i64, i64, i64, i64) = conn
            .query_row(
                "SELECT
                    COALESCE(SUM(CASE WHEN category = 'ads' THEN blocked_count ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN category = 'trackers' THEN blocked_count ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN category = 'malware' THEN blocked_count ELSE 0 END), 0),
                    COALESCE(SUM(bytes_saved), 0)
                 FROM stats_hourly
                 WHERE substr(datetime(bucket_hour, 'localtime'), 1, 10) = ?1",
                [day_str],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .unwrap_or((0, 0, 0, 0));
        let total_day = (ads_cnt + trk_cnt + mal_cnt).max(0) as u64;
        weekly.push(DailyStat {
            day_label: label.clone(),
            blocked_count: total_day,
        });
        ads_series.push(MetricSeriesPoint {
            label: label.clone(),
            value: ads_cnt.max(0) as u64,
        });
        trackers_series.push(MetricSeriesPoint {
            label: label.clone(),
            value: (trk_cnt + mal_cnt).max(0) as u64,
        });
        bytes_series.push(MetricSeriesPoint {
            label,
            value: day_bytes.max(0) as u64,
        });
    }

    let mut apps_series: Vec<MetricSeriesPoint> = {
        let mut stmt = conn.prepare(
            "SELECT name, blocked_count
             FROM apps
             WHERE enabled = 1
             ORDER BY blocked_count DESC, name ASC
             LIMIT 7",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok(MetricSeriesPoint {
                label: r.get(0)?,
                value: r.get::<_, i64>(1)?.max(0) as u64,
            })
        })?;
        let mut items = Vec::new();
        for r in rows {
            items.push(r?);
        }
        items
    };
    while apps_series.len() < 7 {
        apps_series.push(MetricSeriesPoint {
            label: "Belum ada aplikasi".to_string(),
            value: 0,
        });
    }

    let blocked_total = (ads_blocked + trackers_blocked + malware_blocked).max(0) as u64;
    let allowed_total_u64 = allowed_total.max(0) as u64;
    let total_events = blocked_total.saturating_add(allowed_total_u64);
    let ratio = match total_events {
        0 => RatioBreakdown {
            ads_pct: 0,
            trackers_pct: 0,
            malware_pct: 0,
            allowed_pct: 0,
            total_blocked_pct: 0,
            blocked_count: 0,
            allowed_count: 0,
            total_count: 0,
        },
        denom => {
            let ads_pct = (ads_blocked as u64 * 100).checked_div(denom).unwrap_or(0) as u32;
            let trackers_pct = (trackers_blocked as u64 * 100)
                .checked_div(denom)
                .unwrap_or(0) as u32;
            let malware_pct = (malware_blocked as u64 * 100)
                .checked_div(denom)
                .unwrap_or(0) as u32;
            let blocked_pct = ads_pct + trackers_pct + malware_pct;
            let allowed_pct = 100u32.saturating_sub(blocked_pct);
            RatioBreakdown {
                ads_pct,
                trackers_pct,
                malware_pct,
                allowed_pct,
                total_blocked_pct: blocked_pct,
                blocked_count: blocked_total,
                allowed_count: allowed_total_u64,
                total_count: denom,
            }
        }
    };

    let protected_apps: i64 = conn
        .query_row("SELECT COUNT(*) FROM apps WHERE enabled = 1", [], |r| {
            r.get(0)
        })
        .unwrap_or(0);

    // [OPTIMASI-7] Query slot 2-jam dan delta harian memakai waktu lokal agar sejajar dengan jam lokal pengguna.
    let today_local = now_local.date_naive().format("%Y-%m-%d").to_string();
    let mut slot_blocked = [0u64; 12];
    let mut slot_allowed = [0u64; 12];
    let mut slot_bytes = [0u64; 12];
    {
        let mut stmt = conn.prepare(
            "SELECT
                CAST(substr(datetime(bucket_hour, 'localtime'), 12, 2) AS INTEGER) / 2 AS slot_idx,
                COALESCE(SUM(blocked_count), 0),
                COALESCE(SUM(allowed_count), 0),
                COALESCE(SUM(bytes_saved), 0)
             FROM stats_hourly
             WHERE substr(datetime(bucket_hour, 'localtime'), 1, 10) = ?1
             GROUP BY slot_idx",
        )?;
        let rows = stmt.query_map([&today_local], |r| {
            Ok((
                r.get::<_, i64>(0)?,
                r.get::<_, i64>(1)?,
                r.get::<_, i64>(2)?,
                r.get::<_, i64>(3)?,
            ))
        })?;
        for row in rows {
            let (idx, b_cnt, a_cnt, saved) = row?;
            if (0..12).contains(&idx) {
                let i = idx as usize;
                slot_blocked[i] = b_cnt.max(0) as u64;
                slot_allowed[i] = a_cnt.max(0) as u64;
                slot_bytes[i] = saved.max(0) as u64;
            }
        }
    }

    let max_blocked_slot = slot_blocked.iter().copied().max().unwrap_or(0);
    let max_allowed_slot = slot_allowed.iter().copied().max().unwrap_or(0);
    let mut hourly_activity = Vec::with_capacity(12);
    let mut hourly_slots = Vec::with_capacity(12);
    for slot_idx in 0..12 {
        let start_hr = slot_idx * 2;
        let end_hr = start_hr + 2;
        let blocked = slot_blocked[slot_idx];
        let allowed = slot_allowed[slot_idx];
        let pct = if max_blocked_slot > 0 {
            if blocked > 0 {
                (blocked * 100)
                    .checked_div(max_blocked_slot)
                    .unwrap_or(0)
                    .max(16)
            } else if allowed > 0 {
                10
            } else {
                0
            }
        } else if max_allowed_slot > 0 {
            if allowed > 0 {
                (allowed * 100)
                    .checked_div(max_allowed_slot)
                    .unwrap_or(0)
                    .max(16)
            } else {
                0
            }
        } else {
            0
        };
        hourly_activity.push(pct);
        hourly_slots.push(HourlyActivitySlot {
            slot_label: format!("{start_hr:02}.00–{end_hr:02}.00"),
            blocked_count: blocked,
            allowed_count: allowed,
            bytes_saved: slot_bytes[slot_idx],
            pct,
        });
    }

    let yesterday_local = (now_local - chrono::Duration::days(1))
        .date_naive()
        .format("%Y-%m-%d")
        .to_string();
    let query_day_cat = |day_prefix: &str, cat: &str| -> i64 {
        conn.query_row(
            "SELECT COALESCE(SUM(blocked_count), 0) FROM stats_hourly WHERE category = ?1 AND substr(datetime(bucket_hour, 'localtime'), 1, 10) = ?2",
            params![cat, day_prefix],
            |r| r.get(0),
        )
        .unwrap_or(0)
    };
    let query_day_bytes = |day_prefix: &str| -> i64 {
        conn.query_row(
            "SELECT COALESCE(SUM(bytes_saved), 0) FROM stats_hourly WHERE substr(datetime(bucket_hour, 'localtime'), 1, 10) = ?1",
            [day_prefix],
            |r| r.get(0),
        )
        .unwrap_or(0)
    };
    let ads_delta_pct = compute_delta_pct(
        query_day_cat(&today_local, "ads"),
        query_day_cat(&yesterday_local, "ads"),
    );
    let trackers_delta_pct = compute_delta_pct(
        query_day_cat(&today_local, "trackers"),
        query_day_cat(&yesterday_local, "trackers"),
    );
    let bytes_delta_pct = compute_delta_pct(
        query_day_bytes(&today_local),
        query_day_bytes(&yesterday_local),
    );

    Ok(DashboardStats {
        ads_blocked: ads_blocked.max(0) as u64,
        trackers_blocked: trackers_blocked.max(0) as u64,
        bytes_saved: bytes_saved.max(0) as u64,
        protected_apps: protected_apps.max(0) as u32,
        ads_delta_pct,
        trackers_delta_pct,
        bytes_delta_pct,
        ads_series,
        trackers_series,
        bytes_series,
        apps_series,
        weekly,
        top_domains,
        ratio,
        session_number,
        session_started_at: session_started_at.to_string(),
        session_elapsed_seconds,
        hourly_activity,
        hourly_slots,
    })
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct MonthlyStat {
    pub month_label: String,
    pub blocked_count: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct AppStat {
    pub name: String,
    pub blocked_count: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct YearlyStats {
    pub year: u32,
    pub ads_blocked: u64,
    pub trackers_blocked: u64,
    pub bytes_saved: u64,
    pub malware_blocked: u64,
    pub ads_delta_pct: i32,
    pub trackers_delta_pct: i32,
    pub bytes_delta_pct: i32,
    pub malware_delta_pct: i32,
    pub monthly: Vec<MonthlyStat>,
    pub ratio: RatioBreakdown,
    pub top_apps: Vec<AppStat>,
    pub top_domains: Vec<DomainStat>,
}

pub fn query_yearly_stats(conn: &Connection, year: u32) -> Result<YearlyStats, OmniBlockError> {
    let year_prefix = format!("{year:04}-");
    let ads_blocked: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(blocked_count), 0) FROM stats_hourly WHERE category = 'ads' AND bucket_hour LIKE ?1 || '%'",
            [&year_prefix],
            |r| r.get(0),
        )
        .unwrap_or(0);
    let trackers_blocked: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(blocked_count), 0) FROM stats_hourly WHERE category = 'trackers' AND bucket_hour LIKE ?1 || '%'",
            [&year_prefix],
            |r| r.get(0),
        )
        .unwrap_or(0);
    let malware_blocked: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(blocked_count), 0) FROM stats_hourly WHERE category = 'malware' AND bucket_hour LIKE ?1 || '%'",
            [&year_prefix],
            |r| r.get(0),
        )
        .unwrap_or(0);
    let allowed_total: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(allowed_count), 0) FROM stats_hourly WHERE bucket_hour LIKE ?1 || '%'",
            [&year_prefix],
            |r| r.get(0),
        )
        .unwrap_or(0);
    let bytes_saved: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(bytes_saved), 0) FROM stats_hourly WHERE bucket_hour LIKE ?1 || '%'",
            [&year_prefix],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let month_labels = [
        "Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
    ];
    let mut monthly = Vec::with_capacity(12);
    for (idx, label) in month_labels.iter().enumerate() {
        let prefix = format!("{year:04}-{:02}", idx + 1);
        let cnt: i64 = conn
            .query_row(
                "SELECT COALESCE(SUM(blocked_count), 0) FROM stats_hourly WHERE substr(bucket_hour, 1, 7) = ?1",
                [prefix],
                |r| r.get(0),
            )
            .unwrap_or(0);
        monthly.push(MonthlyStat {
            month_label: (*label).to_string(),
            blocked_count: cnt.max(0) as u64,
        });
    }

    let mut stmt_apps = conn.prepare(
        "SELECT name, blocked_count FROM apps ORDER BY blocked_count DESC, name ASC LIMIT 500",
    )?;
    let app_rows = stmt_apps.query_map([], |r| {
        Ok(AppStat {
            name: r.get(0)?,
            blocked_count: r.get::<_, i64>(1)?.max(0) as u64,
        })
    })?;
    let mut top_apps = Vec::new();
    for r in app_rows {
        top_apps.push(r?);
    }

    let mut stmt_dom = conn.prepare(
        "SELECT domain, category, SUM(blocked_count) as total
         FROM stats_hourly
         WHERE blocked_count > 0 AND bucket_hour LIKE ?1 || '%'
         GROUP BY domain, category
         ORDER BY total DESC
         LIMIT 500",
    )?;
    let dom_rows = stmt_dom.query_map([&year_prefix], |r| {
        Ok(DomainStat {
            domain: r.get(0)?,
            category: r.get(1)?,
            count: r.get::<_, i64>(2)?.max(0) as u64,
        })
    })?;
    let mut top_domains = Vec::new();
    for r in dom_rows {
        top_domains.push(r?);
    }

    let blocked_total = (ads_blocked + trackers_blocked + malware_blocked).max(0) as u64;
    let allowed_total_u64 = allowed_total.max(0) as u64;
    let total_events = blocked_total.saturating_add(allowed_total_u64);
    let ratio = match total_events {
        0 => RatioBreakdown {
            ads_pct: 0,
            trackers_pct: 0,
            malware_pct: 0,
            allowed_pct: 0,
            total_blocked_pct: 0,
            blocked_count: 0,
            allowed_count: 0,
            total_count: 0,
        },
        denom => {
            let ads_pct = (ads_blocked as u64 * 100).checked_div(denom).unwrap_or(0) as u32;
            let trackers_pct = (trackers_blocked as u64 * 100)
                .checked_div(denom)
                .unwrap_or(0) as u32;
            let malware_pct = (malware_blocked as u64 * 100)
                .checked_div(denom)
                .unwrap_or(0) as u32;
            let blocked_pct = ads_pct + trackers_pct + malware_pct;
            let allowed_pct = 100u32.saturating_sub(blocked_pct);
            RatioBreakdown {
                ads_pct,
                trackers_pct,
                malware_pct,
                allowed_pct,
                total_blocked_pct: blocked_pct,
                blocked_count: blocked_total,
                allowed_count: allowed_total_u64,
                total_count: denom,
            }
        }
    };

    let now_utc = chrono::Utc::now();
    let cur_month = format!("{:04}-{:02}", now_utc.year(), now_utc.month());
    let (prev_y, prev_m) = if now_utc.month() == 1 {
        (now_utc.year() - 1, 12)
    } else {
        (now_utc.year(), now_utc.month() - 1)
    };
    let prev_month = format!("{prev_y:04}-{prev_m:02}");
    let query_month_cat = |ym: &str, cat: &str| -> i64 {
        conn.query_row(
            "SELECT COALESCE(SUM(blocked_count), 0) FROM stats_hourly WHERE category = ?1 AND substr(bucket_hour, 1, 7) = ?2",
            params![cat, ym],
            |r| r.get(0),
        )
        .unwrap_or(0)
    };
    let query_month_bytes = |ym: &str| -> i64 {
        conn.query_row(
            "SELECT COALESCE(SUM(bytes_saved), 0) FROM stats_hourly WHERE substr(bucket_hour, 1, 7) = ?1",
            [ym],
            |r| r.get(0),
        )
        .unwrap_or(0)
    };

    Ok(YearlyStats {
        year,
        ads_blocked: ads_blocked.max(0) as u64,
        trackers_blocked: trackers_blocked.max(0) as u64,
        bytes_saved: bytes_saved.max(0) as u64,
        malware_blocked: malware_blocked.max(0) as u64,
        ads_delta_pct: compute_delta_pct(
            query_month_cat(&cur_month, "ads"),
            query_month_cat(&prev_month, "ads"),
        ),
        trackers_delta_pct: compute_delta_pct(
            query_month_cat(&cur_month, "trackers"),
            query_month_cat(&prev_month, "trackers"),
        ),
        bytes_delta_pct: compute_delta_pct(
            query_month_bytes(&cur_month),
            query_month_bytes(&prev_month),
        ),
        malware_delta_pct: compute_delta_pct(
            query_month_cat(&cur_month, "malware"),
            query_month_cat(&prev_month, "malware"),
        ),
        monthly,
        ratio,
        top_apps,
        top_domains,
    })
}

pub fn clear_stats_data(conn: &Connection) -> Result<(), OmniBlockError> {
    conn.execute("DELETE FROM stats_hourly", [])?;
    conn.execute("DELETE FROM sessions", [])?;
    Ok(())
}

pub fn export_stats_report(
    conn: &Connection,
    data_dir: &std::path::Path,
    year: u32,
    format: &str,
) -> Result<String, OmniBlockError> {
    let stats = query_yearly_stats(conn, year)?;
    let reports_dir = data_dir.join("reports");
    std::fs::create_dir_all(&reports_dir)?;
    let ts = chrono::Utc::now().format("%Y%m%d-%H%M%S");
    let ext = if format == "json" { "json" } else { "csv" };
    let out_path = reports_dir.join(format!("omniblock-stats-{year}-{ts}.{ext}"));

    if ext == "json" {
        let json = serde_json::to_string_pretty(&stats)
            .map_err(|e| OmniBlockError::System(e.to_string()))?;
        std::fs::write(&out_path, json)?;
    } else {
        let mut csv = String::from("Bulan,Diblokir\n");
        for m in &stats.monthly {
            let safe_label = sanitize_csv_cell(&m.month_label);
            csv.push_str(&format!("{},{}\n", safe_label, m.blocked_count));
        }
        csv.push_str("\nRingkasan,Nilai\n");
        csv.push_str(&format!("Iklan Diblokir,{}\n", stats.ads_blocked));
        csv.push_str(&format!("Pelacak Diblokir,{}\n", stats.trackers_blocked));
        csv.push_str(&format!("Malware Dicegah,{}\n", stats.malware_blocked));
        csv.push_str(&format!("Data Dihemat (byte),{}\n", stats.bytes_saved));
        std::fs::write(&out_path, csv)?;
    }

    #[cfg(target_os = "windows")]
    {
        let arg = format!("/select,{}", out_path.display());
        let _ = std::process::Command::new("explorer.exe").arg(arg).spawn();
    }

    Ok(out_path.display().to_string())
}

fn sanitize_csv_cell(value: &str) -> String {
    let needs_prefix = value.starts_with(['=', '+', '-', '@']);
    if needs_prefix {
        format!("'{value}")
    } else {
        value.to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::init_db;
    use chrono::Timelike;

    #[test]
    fn dashboard_stats_computes_real_hourly_activity_and_weekly() {
        let temp = std::env::temp_dir().join(format!(
            "omniblock_stats_{}.db",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let conn = init_db(&temp).expect("db init");
        record_stat(&conn, "ads", "ads.example.com", true, 16_384).expect("record stat");
        record_stat(&conn, "trackers", "trk.example.com", true, 8_192).expect("record tracker");

        let stats = query_dashboard_stats(&conn, 1, "04.00", 10).expect("query stats");
        assert_eq!(stats.ads_blocked, 1);
        assert_eq!(stats.trackers_blocked, 1);
        assert_eq!(stats.weekly.len(), 7);
        assert_eq!(stats.ads_series.len(), 7);
        assert_eq!(stats.trackers_series.len(), 7);
        assert_eq!(stats.bytes_series.len(), 7);
        assert_eq!(stats.apps_series.len(), 7);
        assert_eq!(stats.ads_series.iter().map(|p| p.value).sum::<u64>(), 1);
        assert_eq!(
            stats.trackers_series.iter().map(|p| p.value).sum::<u64>(),
            1
        );
        assert_eq!(
            stats.bytes_series.iter().map(|p| p.value).sum::<u64>(),
            24_576
        );
        assert_eq!(stats.hourly_activity.len(), 12);
        assert!(stats.hourly_activity.iter().any(|&v| v > 0));
        assert_eq!(stats.hourly_slots.len(), 12);
        let current_slot = (chrono::Local::now().hour() as usize) / 2;
        assert_eq!(stats.hourly_slots[current_slot].blocked_count, 2);
        assert_eq!(stats.hourly_slots[current_slot].bytes_saved, 24_576);
        assert_eq!(stats.hourly_slots[current_slot].pct, 100);
        assert_eq!(
            stats.hourly_slots[current_slot].slot_label,
            format!("{:02}.00–{:02}.00", current_slot * 2, current_slot * 2 + 2)
        );

        drop(conn);
        let _ = std::fs::remove_file(temp);
    }
}
