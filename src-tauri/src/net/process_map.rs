use std::collections::HashMap;
use std::sync::OnceLock;
use std::time::{Duration, Instant};

use dashmap::DashMap;
use parking_lot::RwLock;

#[cfg(target_os = "windows")]
fn tcp_port_table_cache() -> &'static RwLock<(Instant, HashMap<u16, u32>)> {
    static CACHE: OnceLock<RwLock<(Instant, HashMap<u16, u32>)>> = OnceLock::new();
    CACHE.get_or_init(|| {
        RwLock::new((
            Instant::now() - Duration::from_secs(60),
            HashMap::with_capacity(256),
        ))
    })
}

#[cfg(target_os = "windows")]
pub fn lookup_pid_by_local_port(local_port: u16) -> Option<u32> {
    {
        let guard = tcp_port_table_cache().read();
        if let Some(&pid) = guard.1.get(&local_port) {
            if guard.0.elapsed() < Duration::from_secs(2) {
                return Some(pid);
            }
        } else if guard.0.elapsed() < Duration::from_millis(40) {
            return None;
        }
    }

    use windows::Win32::NetworkManagement::IpHelper::{
        GetExtendedTcpTable, MIB_TCPROW_OWNER_PID, MIB_TCPTABLE_OWNER_PID, TCP_TABLE_OWNER_PID_ALL,
    };
    use windows::Win32::Networking::WinSock::AF_INET;

    let mut size: u32 = 0;
    let mut map = HashMap::with_capacity(256);
    unsafe {
        let _ = GetExtendedTcpTable(
            None,
            &mut size,
            false,
            AF_INET.0 as u32,
            TCP_TABLE_OWNER_PID_ALL,
            0,
        );
        if size == 0 {
            return None;
        }
        let mut buf = vec![0u8; size as usize];
        let res = GetExtendedTcpTable(
            Some(buf.as_mut_ptr() as *mut core::ffi::c_void),
            &mut size,
            false,
            AF_INET.0 as u32,
            TCP_TABLE_OWNER_PID_ALL,
            0,
        );
        if res != 0 {
            return None;
        }
        let table = &*(buf.as_ptr() as *const MIB_TCPTABLE_OWNER_PID);
        let count = table.dwNumEntries as usize;
        let _ = core::mem::size_of::<MIB_TCPROW_OWNER_PID>();
        let rows = std::slice::from_raw_parts(table.table.as_ptr(), count);
        for row in rows {
            let port = u16::from_be((row.dwLocalPort & 0xFFFF) as u16);
            map.insert(port, row.dwOwningPid);
        }
    }
    let found = map.get(&local_port).copied();
    let mut guard = tcp_port_table_cache().write();
    *guard = (Instant::now(), map);
    found
}

#[cfg(not(target_os = "windows"))]
pub fn lookup_pid_by_local_port(_local_port: u16) -> Option<u32> {
    None
}

fn pid_cache() -> &'static DashMap<u32, (String, Instant)> {
    static CACHE: OnceLock<DashMap<u32, (String, Instant)>> = OnceLock::new();
    CACHE.get_or_init(DashMap::new)
}

/// Mengambil nama executable (mis. `chrome.exe`) dari PID dengan API Win32 ringan
/// serta cache berumur 10 detik agar proxy tidak membebani CPU/handle OS.
#[cfg(target_os = "windows")]
pub fn lookup_exe_name_by_pid(pid: u32) -> Option<String> {
    if pid == 0 || pid == 4 {
        return Some("system".to_string());
    }
    let now = Instant::now();
    if let Some(entry) = pid_cache().get(&pid) {
        if now.duration_since(entry.1) < Duration::from_secs(10) {
            return Some(entry.0.clone());
        }
    }

    use windows::core::PWSTR;
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_FORMAT,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };

    let exe_name = unsafe {
        let Ok(handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
            return None;
        };
        let mut buf = [0u16; 512];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_FORMAT(0),
            PWSTR(buf.as_mut_ptr()),
            &mut len,
        )
        .is_ok();
        let _ = CloseHandle(handle);
        if !ok || len == 0 {
            return None;
        }
        let full = String::from_utf16_lossy(&buf[..len as usize]);
        std::path::Path::new(&full)
            .file_name()
            .and_then(|n| n.to_str())
            .map(ToString::to_string)?
    };

    if pid_cache().len() > 512 {
        pid_cache().clear();
    }
    pid_cache().insert(pid, (exe_name.clone(), now));
    Some(exe_name)
}

#[cfg(not(target_os = "windows"))]
pub fn lookup_exe_name_by_pid(_pid: u32) -> Option<String> {
    None
}
