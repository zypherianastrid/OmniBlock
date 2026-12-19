#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn is_native_messaging_launch() -> bool {
    std::env::args().skip(1).any(|arg| {
        arg == "--native-messaging"
            || arg.starts_with("chrome-extension://")
            || arg.contains("omniblock@omniblock.app")
    })
}

fn has_flag(flag: &str) -> bool {
    std::env::args().skip(1).any(|arg| arg == flag)
}

fn main() {
    if has_flag("--install-ca") {
        if let Err(err) = omniblock_lib::net::ca::install_ca_headless() {
            // Jangan menggagalkan installer apabila pengguna menolak dialog konfirmasi Windows
            eprintln!("Catatan pemasangan Root CA: {err}");
        }
        return;
    }
    if has_flag("--uninstall-ca") {
        let _ = omniblock_lib::net::ca::uninstall_ca_headless();
        return;
    }
    if is_native_messaging_launch() {
        if let Err(err) = omniblock_lib::browsers::run_native_messaging_host() {
            eprintln!("Native messaging host error: {err}");
            std::process::exit(1);
        }
        return;
    }
    omniblock_lib::run();
}
