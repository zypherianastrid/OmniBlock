ALTER TABLE profiles ADD COLUMN ad_block INTEGER NOT NULL DEFAULT 1;
ALTER TABLE profiles ADD COLUMN anti_tracker INTEGER NOT NULL DEFAULT 1;
ALTER TABLE profiles ADD COLUMN malware_block INTEGER NOT NULL DEFAULT 1;

INSERT OR IGNORE INTO profiles (id, name, scope_label, level, is_default, ad_block, anti_tracker, malware_block, created_at)
VALUES
('work', 'Kerja', 'Hanya browser', 'strict', 0, 1, 1, 1, datetime('now')),
('kids', 'Anak', 'Filter ketat', 'strict', 0, 1, 1, 1, datetime('now'));

INSERT OR IGNORE INTO profile_rules (profile_id, rules_text, updated_at)
VALUES
('work', '! Profil Kerja · aturan kustom', datetime('now')),
('kids', '! Profil Anak · aturan kustom', datetime('now'));
