use std::path::Path;
use std::sync::OnceLock;

use dashmap::DashMap;

static ICON_CACHE: OnceLock<DashMap<String, Option<String>>> = OnceLock::new();

fn cache() -> &'static DashMap<String, Option<String>> {
    ICON_CACHE.get_or_init(DashMap::new)
}

/// Mengekstrak ikon `.exe` Windows menjadi Data URL PNG (`data:image/png;base64,...`)
/// dengan cache di memori agar setiap executable hanya diekstrak sekali per sesi.
pub fn extract_exe_icon_data_url(exe_path: &str) -> Option<String> {
    let trimmed = exe_path.trim();
    if trimmed.is_empty() {
        return None;
    }
    let key = trimmed.to_ascii_lowercase();
    if let Some(hit) = cache().get(&key) {
        return hit.clone();
    }

    let extracted = extract_impl(trimmed);
    cache().insert(key, extracted.clone());
    extracted
}

#[cfg(target_os = "windows")]
fn extract_impl(exe_path: &str) -> Option<String> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;

    use base64::Engine as _;
    use windows::core::PCWSTR;
    use windows::Win32::Graphics::Gdi::{
        CreateCompatibleDC, DeleteDC, DeleteObject, GetDIBits, GetObjectW, BITMAP, BITMAPINFO,
        BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, HGDIOBJ,
    };
    use windows::Win32::UI::Shell::{SHGetFileInfoW, SHFILEINFOW, SHGFI_ICON, SHGFI_LARGEICON};
    use windows::Win32::UI::WindowsAndMessaging::{
        DestroyIcon, GetIconInfo, PrivateExtractIconsW, HICON, ICONINFO,
    };

    if !Path::new(exe_path).exists() {
        return None;
    }

    let wide: Vec<u16> = OsStr::new(exe_path)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let mut fixed_path = [0u16; 260];
    let copy_len = wide.len().min(259);
    fixed_path[..copy_len].copy_from_slice(&wide[..copy_len]);

    unsafe {
        let mut icons = [HICON::default()];
        let mut icon_ids = [0u32];
        let count = PrivateExtractIconsW(
            &fixed_path,
            0,
            32,
            32,
            Some(&mut icons),
            Some(icon_ids.as_mut_ptr()),
            0,
        );
        let mut hicon = icons[0];
        if count == 0 || hicon.is_invalid() {
            let mut shfi = SHFILEINFOW::default();
            let res = SHGetFileInfoW(
                PCWSTR(wide.as_ptr()),
                Default::default(),
                Some(&mut shfi),
                std::mem::size_of::<SHFILEINFOW>() as u32,
                SHGFI_ICON | SHGFI_LARGEICON,
            );
            if res == 0 || shfi.hIcon.is_invalid() {
                return None;
            }
            hicon = shfi.hIcon;
        }

        let mut ii = ICONINFO::default();
        let ok_info = GetIconInfo(hicon, &mut ii);
        let _ = DestroyIcon(hicon);
        if ok_info.is_err() {
            return None;
        }

        let result = (|| -> Option<String> {
            let bmp_handle = if !ii.hbmColor.is_invalid() {
                ii.hbmColor
            } else {
                ii.hbmMask
            };
            if bmp_handle.is_invalid() {
                return None;
            }

            let mut bm = BITMAP::default();
            if GetObjectW(
                HGDIOBJ(bmp_handle.0),
                std::mem::size_of::<BITMAP>() as i32,
                Some(&mut bm as *mut _ as *mut _),
            ) == 0
            {
                return None;
            }

            let w = bm.bmWidth.max(1) as usize;
            let h = bm.bmHeight.abs().max(1) as usize;
            if w > 256 || h > 256 {
                return None;
            }

            let hdc = CreateCompatibleDC(None);
            if hdc.is_invalid() {
                return None;
            }

            let mut bmi = BITMAPINFO {
                bmiHeader: BITMAPINFOHEADER {
                    biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                    biWidth: w as i32,
                    biHeight: -(h as i32), // top-down DIB
                    biPlanes: 1,
                    biBitCount: 32,
                    biCompression: BI_RGB.0,
                    ..Default::default()
                },
                ..Default::default()
            };

            let mut bgra = vec![0u8; w * h * 4];
            let got = if !ii.hbmColor.is_invalid() {
                GetDIBits(
                    hdc,
                    ii.hbmColor,
                    0,
                    h as u32,
                    Some(bgra.as_mut_ptr() as *mut _),
                    &mut bmi,
                    DIB_RGB_COLORS,
                )
            } else {
                0
            };

            // Jika seluruh byte alpha = 0 (ikon lama tanpa alpha channel), gunakan hbmMask sebagai alpha
            let has_alpha = bgra.chunks_exact(4).any(|px| px[3] != 0);
            if !has_alpha && !ii.hbmMask.is_invalid() {
                let mut mask_bgra = vec![0u8; w * h * 4];
                let mask_got = GetDIBits(
                    hdc,
                    ii.hbmMask,
                    0,
                    h as u32,
                    Some(mask_bgra.as_mut_ptr() as *mut _),
                    &mut bmi,
                    DIB_RGB_COLORS,
                );
                if mask_got > 0 {
                    for (px, mpx) in bgra.chunks_exact_mut(4).zip(mask_bgra.chunks_exact(4)) {
                        px[3] = if mpx[0] == 0 { 255 } else { 0 };
                    }
                }
            }

            let _ = DeleteDC(hdc);
            if got == 0 {
                return None;
            }

            // Konversi BGRA -> RGBA dan pastikan ada piksel tak transparan
            let mut rgba = Vec::with_capacity(w * h * 4);
            let mut any_opaque = false;
            for px in bgra.chunks_exact(4) {
                if px[3] > 0 {
                    any_opaque = true;
                }
                rgba.push(px[2]);
                rgba.push(px[1]);
                rgba.push(px[0]);
                rgba.push(px[3]);
            }
            if !any_opaque {
                return None;
            }

            let mut png_bytes = Vec::new();
            {
                let mut encoder = png::Encoder::new(&mut png_bytes, w as u32, h as u32);
                encoder.set_color(png::ColorType::Rgba);
                encoder.set_depth(png::BitDepth::Eight);
                let mut writer = encoder.write_header().ok()?;
                writer.write_image_data(&rgba).ok()?;
            }

            let b64 = base64::engine::general_purpose::STANDARD.encode(&png_bytes);
            Some(format!("data:image/png;base64,{b64}"))
        })();

        if !ii.hbmColor.is_invalid() {
            let _ = DeleteObject(HGDIOBJ(ii.hbmColor.0));
        }
        if !ii.hbmMask.is_invalid() {
            let _ = DeleteObject(HGDIOBJ(ii.hbmMask.0));
        }

        result
    }
}

#[cfg(not(target_os = "windows"))]
fn extract_impl(_exe_path: &str) -> Option<String> {
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(target_os = "windows")]
    #[test]
    fn extract_windows_system_exe_icon_returns_valid_png_data_url() {
        let candidate = if Path::new(r"C:\Windows\System32\notepad.exe").exists() {
            r"C:\Windows\System32\notepad.exe"
        } else {
            r"C:\Windows\System32\cmd.exe"
        };
        let url = extract_exe_icon_data_url(candidate).expect("icon should extract");
        assert!(url.starts_with("data:image/png;base64,"));
        assert!(url.len() > 100);
    }
}
