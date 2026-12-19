CREATE TABLE IF NOT EXISTS protection_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    enabled INTEGER NOT NULL DEFAULT 1,
    paused_until TEXT,
    level TEXT NOT NULL DEFAULT 'balanced',
    ad_block INTEGER NOT NULL DEFAULT 1,
    anti_tracker INTEGER NOT NULL DEFAULT 1,
    malware_block INTEGER NOT NULL DEFAULT 1,
    anti_fingerprint INTEGER NOT NULL DEFAULT 0,
    https_filter INTEGER NOT NULL DEFAULT 1,
    cosmetic_filter INTEGER NOT NULL DEFAULT 1,
    dns_blocker INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO protection_state (
    id, enabled, paused_until, level,
    ad_block, anti_tracker, malware_block, anti_fingerprint,
    https_filter, cosmetic_filter, dns_blocker, updated_at
)
VALUES (1, 1, NULL, 'balanced', 1, 1, 1, 0, 1, 1, 0, datetime('now'));

CREATE TABLE IF NOT EXISTS exceptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    profile_id TEXT NOT NULL,
    module TEXT NOT NULL,
    domain TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(profile_id, module, domain),
    FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS stats_hourly (
    bucket_hour TEXT NOT NULL,
    category TEXT NOT NULL,
    domain TEXT NOT NULL,
    app_name TEXT NOT NULL DEFAULT 'Sistem',
    blocked_count INTEGER NOT NULL DEFAULT 0,
    allowed_count INTEGER NOT NULL DEFAULT 0,
    bytes_saved INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (bucket_hour, category, domain, app_name)
);

CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_number INTEGER NOT NULL,
    started_at TEXT NOT NULL,
    ended_at TEXT,
    elapsed_seconds INTEGER NOT NULL DEFAULT 0
);
