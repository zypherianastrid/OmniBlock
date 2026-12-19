CREATE TABLE IF NOT EXISTS browsers (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    family TEXT NOT NULL,
    exe_path TEXT NOT NULL,
    extension_installed INTEGER NOT NULL DEFAULT 0,
    extension_version TEXT,
    native_host_registered INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS browser_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    sync_rules INTEGER NOT NULL DEFAULT 1,
    incognito_bypass INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO browser_settings (id, sync_rules, incognito_bypass, updated_at)
VALUES (1, 1, 0, datetime('now'));
