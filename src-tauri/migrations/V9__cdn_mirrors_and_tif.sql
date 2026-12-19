-- Gunakan mirror CDN jsDelivr untuk HaGeZi Multi PRO++ dan perbarui Malware Domain List
-- ke HaGeZi Threat Intelligence Feeds (karena urlhaus publik tanpa key kini 410 Gone).

UPDATE filter_lists
SET url = 'https://cdn.jsdelivr.net/gh/hagezi/dns-blocklists@latest/adblock/pro.plus.txt'
WHERE id = 'hagezi-multi-pro-plus';

UPDATE filter_lists
SET url = 'https://cdn.jsdelivr.net/gh/hagezi/dns-blocklists@latest/adblock/tif.mini.txt',
    description = 'Situs berbahaya, phishing & C2 (HaGeZi TIF)'
WHERE id = 'malware-domains';
