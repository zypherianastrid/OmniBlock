CREATE TABLE IF NOT EXISTS apps (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    exe_path TEXT NOT NULL,
    exe_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'protected',
    enabled INTEGER NOT NULL DEFAULT 1,
    blocked_count INTEGER NOT NULL DEFAULT 0,
    pinned_fallback INTEGER NOT NULL DEFAULT 0,
    detected_new INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS system_mode_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    enabled INTEGER NOT NULL DEFAULT 1,
    scope_desktop INTEGER NOT NULL DEFAULT 1,
    scope_games INTEGER NOT NULL DEFAULT 1,
    scope_browsers INTEGER NOT NULL DEFAULT 1,
    scope_system INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO system_mode_state (
    id, enabled, scope_desktop, scope_games, scope_browsers, scope_system, updated_at
)
VALUES (1, 1, 1, 1, 1, 1, datetime('now'));
