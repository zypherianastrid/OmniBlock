-- Tambahkan daftar filter bawaan HaGeZi Multi PRO++, pelengkap uBlock Origin,
-- dan aktifkan Filter ABP Indonesia secara default.

INSERT OR IGNORE INTO filter_lists (id, name, description, url, enabled, rule_count, is_custom, sort_order) VALUES
('hagezi-multi-pro-plus', 'HaGeZi Multi PRO++', 'Blokir menyeluruh iklan, pelacak, telemetri & malware', 'https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/pro.plus.txt', 1, 0, 0, 10),
('ublock-privacy', 'uBlock Origin – Privacy', 'Filter privasi & pelacak resmi uBlock Origin', 'https://ublockorigin.github.io/uAssets/filters/privacy.txt', 1, 0, 0, 11),
('ublock-quick-fixes', 'uBlock Origin – Quick Fixes', 'Perbaikan cepat & anti-adblock uBlock Origin', 'https://ublockorigin.github.io/uAssets/filters/quick-fixes.txt', 1, 0, 0, 12);

UPDATE filter_lists
SET name = 'uBlock Origin Filters',
    description = 'Filter resmi uBlock Origin untuk situs modern',
    enabled = 1
WHERE id = 'ublock-filters';

UPDATE filter_lists
SET name = 'Filter ABP Indonesia (ABPindo)',
    description = 'Filter iklan situs lokal Indonesia (ABPindo)',
    enabled = 1
WHERE id = 'abpindo';
