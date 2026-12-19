CREATE TABLE IF NOT EXISTS filter_lists (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    url TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    rule_count INTEGER NOT NULL DEFAULT 0,
    etag TEXT,
    last_modified TEXT,
    updated_at TEXT,
    is_custom INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS profile_rules (
    profile_id TEXT PRIMARY KEY NOT NULL,
    rules_text TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
);

INSERT OR IGNORE INTO filter_lists (id, name, description, url, enabled, rule_count, is_custom, sort_order) VALUES
('easylist', 'EasyList', 'Daftar utama pemblokir iklan umum', 'https://easylist.to/easylist/easylist.txt', 1, 0, 0, 1),
('easyprivacy', 'EasyPrivacy', 'Memblokir pelacak & analitik', 'https://easylist.to/easylist/easyprivacy.txt', 1, 0, 0, 2),
('adguard-base', 'AdGuard Base', 'Filter iklan lintas bahasa', 'https://filters.adtidy.org/extension/ublock/filters/2.txt', 1, 0, 0, 3),
('peter-lowe', 'Peter Lowe’s Ad Servers', 'Daftar domain server iklan', 'https://pgl.yoyo.org/adservers/serverlist.php?hostformat=adblockplus&showintro=0&mimetype=plaintext', 1, 0, 0, 4),
('malware-domains', 'Malware Domain List', 'Situs berbahaya & phishing', 'https://urlhaus.abuse.ch/downloads/hostfile/', 1, 0, 0, 5),
('ublock-filters', 'uBlock Filters', 'Filter tambahan untuk situs populer', 'https://ublockorigin.github.io/uAssets/filters/filters.txt', 1, 0, 0, 6),
('fanboy-annoyance', 'Fanboy Annoyance', 'Pop-up cookie & permintaan notifikasi', 'https://secure.fanboy.co.nz/fanboy-annoyance.txt', 0, 0, 0, 7),
('nocoin', 'NoCoin Filter', 'Blokir penambang kripto di browser', 'https://raw.githubusercontent.com/hoshsadiq/adblock-nocoin-list/master/nocoin.txt', 1, 0, 0, 8),
('abpindo', 'Filter Bahasa Indonesia', 'Iklan situs lokal Indonesia', 'https://raw.githubusercontent.com/ABPindo/indonesianadblockrules/master/subscriptions/abpindo.txt', 0, 0, 0, 9);

INSERT OR IGNORE INTO profile_rules (profile_id, rules_text, updated_at)
VALUES (
    'personal',
    '! Profil Pribadi · aturan kustom' || char(10) || '||ads.contoh.com^' || char(10) || '@@||situs-saya.id^',
    datetime('now')
);
