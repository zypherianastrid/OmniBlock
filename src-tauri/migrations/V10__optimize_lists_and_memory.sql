-- Kurangi duplikasi filter list besar (AdGuard Base sudah menyertakan EasyList,
-- dan HaGeZi Normal jauh lebih hemat RAM daripada Multi PRO++ 251rb aturan).
UPDATE filter_lists
SET enabled = 0
WHERE id = 'easylist' AND enabled = 1;

UPDATE filter_lists
SET name = 'HaGeZi Multi Normal',
    description = 'Blokir seimbang iklan, pelacak, telemetri & malware hemat RAM',
    url = 'https://cdn.jsdelivr.net/gh/hagezi/dns-blocklists@latest/adblock/multi.txt',
    etag = NULL,
    last_modified = NULL,
    rule_count = 0
WHERE id = 'hagezi-multi-pro-plus';
