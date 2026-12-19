CREATE TABLE IF NOT EXISTS profiles (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    scope_label TEXT NOT NULL,
    level TEXT NOT NULL DEFAULT 'balanced',
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    launch_on_startup INTEGER NOT NULL DEFAULT 1,
    notifications_enabled INTEGER NOT NULL DEFAULT 1,
    silent_mode INTEGER NOT NULL DEFAULT 0,
    language TEXT NOT NULL DEFAULT 'id',
    theme TEXT NOT NULL DEFAULT 'light',
    active_profile_id TEXT NOT NULL DEFAULT 'personal',
    updated_at TEXT NOT NULL,
    FOREIGN KEY (active_profile_id) REFERENCES profiles(id)
);

INSERT OR IGNORE INTO profiles (id, name, scope_label, level, is_default, created_at)
VALUES ('personal', 'Pribadi', 'Semua aplikasi', 'balanced', 1, datetime('now'));

INSERT OR IGNORE INTO settings (
    id,
    launch_on_startup,
    notifications_enabled,
    silent_mode,
    language,
    theme,
    active_profile_id,
    updated_at
)
VALUES (1, 1, 1, 0, 'id', 'light', 'personal', datetime('now'));
