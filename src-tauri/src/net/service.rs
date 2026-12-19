pub const SERVICE_NAME: &str = "OmniBlockService";
pub const PIPE_NAME: &str = r"\\.\pipe\OmniBlockService";

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct ServiceStatus {
    pub installed: bool,
    pub running: bool,
    pub pipe_available: bool,
}

/// Memeriksa status OmniBlockService tanpa membuka jendela konsol CMD (CREATE_NO_WINDOW)
/// dan menghindari pemanggilan subprocess `sc.exe` bila layanan belum terdaftar di Registry.
pub fn query_service_status() -> ServiceStatus {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        use winreg::enums::HKEY_LOCAL_MACHINE;
        use winreg::RegKey;

        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let reg_path = format!(r"SYSTEM\CurrentControlSet\Services\{SERVICE_NAME}");
        let installed = RegKey::predef(HKEY_LOCAL_MACHINE)
            .open_subkey(&reg_path)
            .is_ok();
        if !installed {
            return ServiceStatus {
                installed: false,
                running: false,
                pipe_available: false,
            };
        }

        let out = std::process::Command::new("sc")
            .args(["query", SERVICE_NAME])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
        match out {
            Ok(o) if o.status.success() => {
                let stdout = String::from_utf8_lossy(&o.stdout);
                let running = stdout.contains("RUNNING");
                let pipe_available = std::path::Path::new(PIPE_NAME).exists();
                ServiceStatus {
                    installed: true,
                    running,
                    pipe_available,
                }
            }
            _ => ServiceStatus {
                installed: true,
                running: false,
                pipe_available: false,
            },
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        ServiceStatus {
            installed: false,
            running: false,
            pipe_available: false,
        }
    }
}
