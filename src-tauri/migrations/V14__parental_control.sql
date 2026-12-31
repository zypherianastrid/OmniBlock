CREATE TABLE IF NOT EXISTS parental_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    enabled INTEGER NOT NULL DEFAULT 0,
    block_facebook INTEGER NOT NULL DEFAULT 1,
    block_twitter_x INTEGER NOT NULL DEFAULT 1,
    block_adult INTEGER NOT NULL DEFAULT 1,
    pin_enabled INTEGER NOT NULL DEFAULT 0,
    pin_salt TEXT NOT NULL DEFAULT '',
    pin_hash TEXT NOT NULL DEFAULT '',
    custom_block_domains TEXT NOT NULL DEFAULT '',
    allow_domains TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO parental_config (
    id, enabled, block_facebook, block_twitter_x, block_adult,
    pin_enabled, pin_salt, pin_hash, custom_block_domains, allow_domains, updated_at
)
VALUES (1, 0, 1, 1, 1, 0, '', '', '', '', datetime('now'));

CREATE TABLE IF NOT EXISTS parental_lists (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    region TEXT NOT NULL DEFAULT 'global',
    description TEXT NOT NULL,
    url TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    domain_count INTEGER NOT NULL DEFAULT 0,
    etag TEXT,
    last_modified TEXT,
    updated_at TEXT,
    is_custom INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 100
);

INSERT OR IGNORE INTO parental_lists (id, name, region, description, url, enabled, domain_count, is_custom, sort_order) VALUES
('trustpositif-id-porn', 'TrustPositif Indonesia (Dewasa)', 'id', 'Kompilasi database TrustPositif Komdigi untuk domain dewasa Indonesia dan lokal', 'https://raw.githubusercontent.com/alsyundawy/TrustPositif/main/alsyundawy_porn_v2.txt', 1, 0, 0, 1),
('oisd-nsfw', 'OISD NSFW (Internasional)', 'global', 'Daftar global situs dewasa terkurasi minim salah blokir (format ABP)', 'https://nsfw.oisd.nl/', 1, 0, 0, 2),
('hagezi-nsfw', 'HaGeZi NSFW (Internasional)', 'global', 'Daftar pemblokiran konten dewasa internasional oleh HaGeZi melalui jsDelivr CDN', 'https://cdn.jsdelivr.net/gh/hagezi/dns-blocklists@latest/adblock/nsfw.txt', 1, 0, 0, 3),
('stevenblack-porn', 'StevenBlack Porn-Only', 'global', 'Daftar hosts domain dewasa internasional oleh StevenBlack', 'https://raw.githubusercontent.com/StevenBlack/hosts/master/alternates/porn-only/hosts', 1, 0, 0, 4),
('blocklistproject-porn', 'Block List Project – Porn', 'global', 'Daftar tambahan skala besar situs dewasa internasional (±26 MB)', 'https://raw.githubusercontent.com/blocklistproject/Lists/master/porn.txt', 0, 0, 0, 5);
