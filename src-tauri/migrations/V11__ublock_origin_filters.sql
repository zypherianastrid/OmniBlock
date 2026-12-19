-- Ganti seluruh daftar filter bawaan dengan 9 daftar resmi bawaan uBlock Origin (uBlock0.chromium/assets/assets.json)
-- untuk mencegah kerusakan situs dan menyamakan perilaku anti-deteksi YouTube & unbreak resmi uBO.
DELETE FROM filter_lists WHERE is_custom = 0;

INSERT INTO filter_lists (id, name, description, url, enabled, rule_count, is_custom, sort_order) VALUES
('ublock-unbreak', 'uBlock filters – Unbreak', 'Aturan perbaikan situs resmi uBlock Origin agar tata letak web tidak rusak', 'https://ublockorigin.github.io/uAssetsCDN/filters/unbreak.min.txt', 1, 0, 0, 1),
('ublock-quick-fixes', 'uBlock filters – Quick fixes', 'Perbaikan cepat anti-deteksi YouTube & situs modern resmi uBlock Origin', 'https://ublockorigin.github.io/uAssetsCDN/filters/quick-fixes.min.txt', 1, 0, 0, 2),
('ublock-filters', 'uBlock filters – Ads', 'Daftar inti pemblokiran iklan resmi uBlock Origin', 'https://ublockorigin.github.io/uAssetsCDN/filters/filters.min.txt', 1, 0, 0, 3),
('ublock-badware', 'uBlock filters – Badware risks', 'Perlindungan risiko badware & penipuan resmi uBlock Origin', 'https://ublockorigin.github.io/uAssetsCDN/filters/badware.min.txt', 1, 0, 0, 4),
('ublock-privacy', 'uBlock filters – Privacy', 'Filter pelacak & telemetri resmi uBlock Origin', 'https://ublockorigin.github.io/uAssetsCDN/filters/privacy.min.txt', 1, 0, 0, 5),
('easylist', 'EasyList', 'Daftar utama pemblokir iklan bawaan uBlock Origin', 'https://ublockorigin.github.io/uAssetsCDN/thirdparties/easylist.txt', 1, 0, 0, 6),
('easyprivacy', 'EasyPrivacy', 'Filter pelacak & analitik bawaan uBlock Origin', 'https://ublockorigin.github.io/uAssetsCDN/thirdparties/easyprivacy.txt', 1, 0, 0, 7),
('plowe-0', 'Peter Lowe’s Ad and tracking server list', 'Daftar domain server iklan & pelacak bawaan uBlock Origin', 'https://pgl.yoyo.org/adservers/serverlist.php?hostformat=hosts&showintro=1&mimetype=plaintext', 1, 0, 0, 8),
('urlhaus-1', 'Online Malicious URL Blocklist', 'Daftar URL berbahaya & malware bawaan uBlock Origin (URLHaus)', 'https://curbengh.github.io/malware-filter/urlhaus-filter-vivaldi-online.txt', 1, 0, 0, 9);
