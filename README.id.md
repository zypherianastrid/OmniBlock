<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/omniblock-dark.svg" />
    <img src="omniblock.svg" alt="OmniBlock — Multi-Level Proxy • VPN • Adblock" width="320" />
  </picture>
  <p><strong>Pemblokir Iklan, Pelacak & Malware Seluruh Sistem untuk Windows 10/11 — dengan Ekstensi Pendamping Browser MV3</strong></p>

  <p>
    <a href="https://github.com/zypherianastrid/OmniBlock/releases/tag/v1.3.0"><img src="docs/badges/release-id.svg" alt="Rilis v1.3.0" height="30" /></a>
    <img src="docs/badges/platform.svg" alt="Windows 10/11 x64" height="30" />
    <img src="docs/badges/privacy-id.svg" alt="Tanpa Telemetri" height="30" />
    <img src="docs/badges/stack.svg" alt="Tauri 2 · Rust · React 19" height="30" />
    <img src="docs/badges/extension-id.svg" alt="Ekstensi Manifest V3" height="30" />
    <a href="LICENSE"><img src="docs/badges/license-id.svg" alt="Lisensi MIT" height="30" /></a>
  </p>

  <p>
    <a href="README.md"><img src="docs/badges/lang-en.svg" alt="Ganti ke English" height="34" /></a>
    &nbsp;
    <a href="README.id.md"><img src="docs/badges/lang-id-active.svg" alt="Bahasa Indonesia (Aktif)" height="34" /></a>
  </p>
</div>

---

## Ringkasan

**OmniBlock v1.3.0** adalah aplikasi desktop pemblokir iklan, pelacak, dan domain berbahaya yang **100% gratis dan offline-first** untuk **Windows 10/11 (x64)**, lengkap dengan **ekstensi pendamping browser Manifest V3** (Google Chrome, Edge, Brave, dan Firefox). Aplikasi ini menggabungkan engine filter Rust berkecepatan tinggi (`adblock`), DNS sinkhole lokal, proxy filter HTTP/HTTPS opsional dengan Root CA unik terenkripsi DPAPI, **Kontrol Orang Tua (Parental Control)** untuk memblokir Facebook, Twitter/X, dan situs dewasa Indonesia hingga internasional dengan kunci PIN, atribusi per aplikasi, manajemen multi-profil, **pembaruan otomatis (auto-update) terverifikasi SHA-256**, serta sinkronisasi Native Messaging secara real-time — **tanpa akun, tanpa langganan, dan tanpa telemetri**.

---

## Unduh

- **Rilis Terbaru:** [`OmniBlock_1.3.0_x64-setup.exe`](https://github.com/zypherianastrid/OmniBlock/releases/tag/v1.3.0) (Windows 10/11 64-bit, Installer NSIS)
- **Checksum:** Tersedia sebagai `OmniBlock_1.3.0_x64-setup.exe.sha256` di halaman Releases.
- **Catatan Perubahan:** Lihat [`CHANGELOG.md`](CHANGELOG.md) untuk riwayat rilis lengkap.
- **Ekstensi Browser:** Otomatis terbundel di `%LOCALAPPDATA%\OmniBlock\resources\extension\chromium` (dan `firefox`). Muat melalui Mode Pengembang (*Load unpacked*) di `chrome://extensions`.

---

## Tangkapan Layar (Screenshots)

### Dashboard
Ringkasan iklan diblokir, pelacak diblokir, data dihemat, aplikasi terlindungi, grafik mingguan, cakupan Mode Sistem, top domain diblokir, rasio blokir, dan timer sesi real-time.

![Dashboard OmniBlock](docs/screenshots/dashboard.png)

### Protection & Aplikasi
| Modul & Level Perlindungan | Aplikasi Terlindungi & Deteksi Otomatis |
| :---: | :---: |
| ![Protection](docs/screenshots/protection.png) | ![Aplikasi](docs/screenshots/apps.png) |

### Kontrol Orang Tua (Mode Terang & Gelap)
Blokir Facebook, Twitter / X, dan situs dewasa Indonesia hingga internasional dengan daftar TrustPositif ID & NSFW global, kunci PIN, daftar blokir/izin kustom, dan penguji URL.

| Kontrol Orang Tua — Mode Terang | Kontrol Orang Tua — Mode Gelap |
| :---: | :---: |
| ![Kontrol Orang Tua Terang](docs/screenshots/parental.png) | ![Kontrol Orang Tua Gelap](docs/screenshots/parental-dark.png) |

### Browser Pendamping & Filter Lists
| Ekstensi Browser & Sinkronisasi | Filter Lists & Editor Aturan Kustom |
| :---: | :---: |
| ![Browser](docs/screenshots/browser.png) | ![Filter Lists](docs/screenshots/filter-lists.png) |

### Statistik & Bantuan
| Statistik Tahunan & Distribusi Trafik | Pusat Bantuan & FAQ |
| :---: | :---: |
| ![Statistik](docs/screenshots/stats.png) | ![Bantuan](docs/screenshots/help.png) |

### Pengaturan (Mode Terang & Gelap)
| Pengaturan — Mode Terang (`Versi 1.3.0`) | Pengaturan — Mode Gelap (`Versi 1.3.0`) |
| :---: | :---: |
| ![Pengaturan Terang](docs/screenshots/settings-light.png) | ![Pengaturan Gelap](docs/screenshots/settings-dark.png) |

### Multi-Profil & Pemilih Avatar Kustom
| Profil Pengguna | 500 Avatar Bergaya Google / Embed URL / Gambar Lokal |
| :---: | :---: |
| ![Profil Pengguna](docs/screenshots/profiles.png) | ![Pemilih Avatar](docs/screenshots/avatar-picker.png) |

---

## Fitur Lengkap & Kelebihan

### Aplikasi Desktop (Windows 10/11 x64)
- **Pemblokiran Berlapis Seluruh Sistem:** DNS sinkhole lokal (`127.0.0.1`), proxy filter HTTP/HTTPS (engine Rust `adblock` + injeksi kosmetik), Mode Sistem WinDivert opsional, dan atribusi per proses (`GetExtendedTcpTable`).
- **Kontrol Orang Tua (Baru di v1.3.0):**
  - Memblokir **Facebook**, **Twitter / X**, serta **situs dewasa Indonesia dan internasional** (seed offline, TLD dewasa `.porn`/`.xxx`/`.adult`/`.sex`, **TrustPositif Indonesia**, **OISD NSFW**, **HaGeZi NSFW**, **StevenBlack Porn-Only**, dan **Block List Project – Porn** opsional).
  - Kunci **PIN 4–8 digit** opsional (SHA-256 bersalt 10.000 putaran + pembatasan percobaan).
  - Ditegakkan di proxy lokal (`CONNECT`, HTTP, MITM dengan halaman blokir HTML mandiri), DNS sinkhole, dan ekstensi browser DNR (prioritas 3) — tetap aktif meski proteksi iklan dijeda.
  - Editor daftar blokir/izin kustom, impor daftar multi-format (URL/berkas), dan penguji URL langsung.
- **Klik Kanan Aplikasi Desktop Dinonaktifkan:** Menu konteks bawaan WebView2 dinonaktifkan pada antarmuka aplikasi desktop.
- **4 Modul Perlindungan Independen:** Blokir iklan, Anti-pelacak, Domain berbahaya (malware/phishing), dan Anti-fingerprint — masing-masing dengan daftar pengecualian situs sendiri.
- **3 Level Perlindungan:** `Standar`, `Seimbang` (rekomendasi), dan `Ketat`.
- **Kontrol Jeda Cepat:** Jeda `15 menit`, `1 jam`, atau `Sampai restart` dengan hitung mundur & lanjut otomatis.
- **Manajemen Aplikasi:** Deteksi otomatis aplikasi desktop & browser terpasang, tambah `.exe` manual, toggle per aplikasi, dan panel **Perlu Perhatian** untuk izin tambahan.
- **9 Daftar Filter Resmi uBlock Origin Bawaan:** Unbreak, Quick fixes, Ads, Badware risks, Privacy, EasyList, EasyPrivacy, Peter Lowe’s list, dan Online Malicious URL Blocklist (URLHaus) — plus impor daftar dari URL atau berkas `.txt` lokal.
- **Editor Aturan Kustom & Penguji URL:** Editor CodeMirror dengan validasi sintaks langsung dan penguji URL terhadap engine aktif.
- **Statistik & Ekspor Laporan:** Tren bulanan, donut rasio trafik, aplikasi teratas, top domain diblokir, dan ekspor CSV/JSON.
- **Manajemen Multi-Profil:** Buat, ubah, aktifkan, dan hapus profil lokal (`Pribadi`, `Kerja`, `Anak`, atau kustom), plus ganti profil instan langsung dari avatar bulat di top bar.
- **500 Custom Avatar Bergaya Google + Embed URL + Gambar Lokal:**
  - **500 avatar unik bergaya Google Material** (SVG data URI lokal, 100% offline-safe) dalam 5 kategori: `Karakter`, `Hewan`, `Alam`, `Angkasa`, dan `Geometri`.
  - **Embed URL:** Tempel URL gambar langsung (`https://` / Google Images) dengan pratinjau live.
  - **Gambar Lokal:** Unggah PNG, JPG, WebP, GIF, atau SVG — otomatis dipotong & dikompres `256×256` di lokal.
- **Command Palette (`Ctrl+K`):** Cari halaman, aplikasi terpasang, top domain, filter list, pengaturan, dan topik bantuan secara instan.
- **Dwibahasa & Multi-Tema:** Bahasa Indonesia & English, serta mode `Terang`, `Gelap`, dan `Sistem`.
- **Pembaruan Otomatis Bawaan (GitHub Releases + SHA-256):** Mengecek rilis terbaru otomatis saat aplikasi dibuka (dapat diatur di **Pengaturan → Pembaruan & Tampilan**), menampilkan notifikasi & tombol **Unduh & pasang**, memverifikasi checksum SHA-256 sebelum menjalankan installer, dan membersihkan lock/proxy secara aman.
- **Keamanan & Pemulihan Crash:** Root CA lokal unik (`rcgen`) dengan kunci privat terenkripsi DPAPI Windows, bypass bawaan untuk situs bank/pemerintah/kesehatan, *safety snapshot* + `active.lock` untuk pemulihan otomatis saat crash, dan pembersihan menyeluruh saat uninstall.

### Ekstensi Pendamping Browser (Manifest V3)
- **Sinkronisasi Native Messaging (< 1 MiB):** Menyinkronkan aturan DNR prioritas, allowlist autentikasi, pengecualian pengguna, selektor kosmetik, dan status jeda secara aman di bawah batas keras 1 MiB Chrome.
- **Proteksi DNR Statis + Dinamis:** Menyertakan ruleset baseline statis (`109` aturan) sehingga tetap memblokir di mode mandiri meski aplikasi desktop tidak aktif.
- **Absolute Enable Right Click & Copy Bawaan:** Otomatis aktif bersama adblock — membuka blokir `user-select: none`, menghapus handler inline `oncontextmenu`/`oncopy`/`onselectstart`/`ondragstart`, serta menjaga fungsi input/editor teks/Google Docs/Figma/Notion/halaman login tetap aman.
- **Auto Bypass Adblock Detector:** Otomatis aktif secara bawaan (`adblock_bypass.js`) — menghapus dinding & overlay deteksi pemblokir iklan (`#abDetectorModal`, `.fc-ab-root`, `#arlinablock`, `#uBO-wall`, dll.), memulihkan scroll lock (`body--no-scroll`, `tp-modal-open`, `swal2-shown`), serta melewati peringatan deteksi bahasa Indonesia & Inggris tanpa mengganggu halaman login/SSO.
- **Pemblokir Iklan YouTube & Meta:** Skrip khusus `MAIN` world (`yt_adblock.js`, `meta_adblock.js`) untuk memblokir iklan watch & Shorts, menyembunyikan stiker promosi produk, mencegah gangguan buffering & auto-mute `muteOnStart`, serta memulihkan font judul YouTube normal (`Roboto`).
- **Perisai Popup & Reverse-Popunder:** Memblokir popunder lintas origin, overlay transparan video, dan bajakan klik (Navigation API, `Location.assign`/`replace`, `<a>.click()` sintetik) sambil menjaga navigasi same-origin dan pembukaan viewer resmi (MEGA, Google Drive, MediaFire, dll.).
- **Sembunyikan Banner Cookie & Pembersih URL:** Menutup banner GDPR/CMP populer dan menghapus parameter pelacak (`utm_*`, `fbclid`, `gclid`, `igshid`, `si`, dll.).
- **Element Picker & Zapper Cepat:** Blokir elemen permanen atau hapus sementara langsung dari halaman web atau klik kanan.
- **Whitelist Per Situs, Jeda Global, Log Tab & Cadangan JSON:** Ekspor/impor seluruh pengaturan ekstensi dalam format JSON.

---

## Perbandingan dengan Kompetitor

| Fitur | **OmniBlock v1.3.0** | uBlock Origin | AdGuard Desktop | Brave Shields | Adblock Plus | Pi-hole |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Pemblokiran aplikasi Windows seluruh sistem** | ✅ Ya | ❌ Hanya browser | ✅ Ya | ❌ Hanya browser | ❌ Hanya browser | ⚠️ Hanya DNS |
| **Ekstensi Pendamping MV3** | ✅ Termasuk | ✅ MV2/Lite | ✅ Opsional | ✅ Bawaan | ✅ Ya | ❌ Tidak |
| **Sinkronisasi Desktop ↔ Ekstensi** | ✅ Native Messaging | ❌ N/A | ⚠️ Parsial | ❌ N/A | ❌ N/A | ❌ Tidak |
| **100% Gratis / Tanpa Langganan** | ✅ Ya | ✅ Gratis | ❌ Berbayar | ✅ Gratis | ⚠️ Freemium | ✅ Gratis |
| **Offline-first / Tanpa Telemetri** | ✅ Ya | ✅ Ya | ⚠️ Opsional | ⚠️ Opt-in stats | ⚠️ Acceptable Ads | ✅ Self-hosted |
| **Enable Right Click & Copy Bawaan** | ✅ Otomatis aktif | ❌ Tidak | ❌ Tidak | ❌ Tidak | ❌ Tidak | ❌ Tidak |
| **Auto Bypass Adblock Detector** | ✅ Otomatis aktif | ⚠️ Berbasis filter | ⚠️ Berbasis filter | ⚠️ Parsial | ❌ Tidak | ❌ Tidak |
| **Multi-Profil + 500 Avatar Kustom** | ✅ Ya (URL & lokal) | ❌ Tidak | ❌ Tidak | ⚠️ Hanya browser | ❌ Tidak | ❌ Tidak |
| **Editor Aturan Kustom & Penguji URL** | ✅ Bawaan | ✅ Logger | ✅ Filtering log | ❌ Dasar | ⚠️ Dasar | ⚠️ CLI / Web |
| **Statistik & Atribusi Per Aplikasi** | ✅ Ya | ❌ Tidak | ✅ Ya | ❌ Tidak | ❌ Tidak | ⚠️ Per-IP |
| **Tanpa Perangkat / Setup Router** | ✅ Installer `.exe` | ✅ Ekstensi | ✅ Installer | ✅ Browser | ✅ Ekstensi | ❌ Butuh Linux/RPi |
| **Antarmuka Dwibahasa (EN / ID)** | ✅ Bawaan | ✅ Komunitas | ✅ Ya | ✅ Ya | ✅ Ya | ⚠️ Terbatas |

---

## Stack Teknologi & Library

### Backend Desktop (Rust / Tauri 2)
| Library | Versi | Kegunaan |
| :--- | :--- | :--- |
| `tauri` | `2` | Runtime desktop, host WebView2, tray icon, jembatan IPC |
| `tauri-plugin-autostart` | `2` | Menjalankan OmniBlock otomatis saat Windows menyala |
| `tauri-plugin-dialog` | `2` | Dialog native Open/Save file & konfirmasi Windows |
| `tauri-plugin-fs` | `2` | Akses berkas lokal terbatas |
| `tauri-plugin-notification` | `2` | Notifikasi desktop |
| `tauri-plugin-opener` | `2` | Membuka URL & folder lokal secara aman |
| `tauri-plugin-os` | `2` | Deteksi OS & arsitektur |
| `tauri-plugin-process` | `2` | Kontrol restart & keluar aplikasi |
| `tauri-plugin-single-instance` | `2` | Fokus jendela tunggal |
| `tauri-plugin-updater` | `2` | Integrasi pemeriksaan pembaruan |
| `tauri-plugin-window-state` | `2` | Menyimpan ukuran & posisi jendela |
| `adblock` | `0.13` | Engine filter `adblock-rust` & resource kosmetik |
| `tokio` | `1` | Runtime asinkron |
| `hyper` / `hyper-util` / `http-body-util` / `bytes` | `1` / `0.1` | Proxy filter HTTP/HTTPS lokal |
| `rustls` / `tokio-rustls` | `0.23` / `0.26` | Penanganan TLS (`ring`) |
| `rcgen` | `0.13` | Pembuatan sertifikat Root CA unik per instalasi |
| `hickory-proto` / `hickory-resolver` | `0.24` | DNS sinkhole lokal & DNS-over-HTTPS |
| `reqwest` | `0.12` | Pengunduhan filter list (`rustls-tls`, `native-tls`, `gzip`, `http2`) |
| `rusqlite` / `refinery` | `0.32` / `0.8.16` | SQLite terbundel (WAL) & migrasi skema otomatis |
| `specta` / `tauri-specta` / `specta-typescript` | `2.0-rc` / `0.0.9` | Kontrak tipe Rust ↔ TypeScript |
| `serde` / `serde_json` | `1` | Serialisasi JSON & Native Messaging |
| `parking_lot` / `dashmap` | `0.12` / `6` | Struktur data konkuren cepat |
| `windows` / `winreg` / `windows-service` / `sysinfo` | `0.58` / `0.52` / `0.7` / `0.33` | Win32 API, Registry, DPAPI, Windows Service, atribusi proses |
| `tracing` / `tracing-subscriber` / `tracing-appender` | `0.1` / `0.3` / `0.2` | Logging terstruktur lokal |
| `thiserror` / `chrono` / `url` / `base64` / `png` / `flate2` / `zip` | terbaru | Error handling, waktu, URL, utilitas ikon & arsip |

### Frontend (React 19 / TypeScript / Tailwind CSS 4)
| Library | Versi | Kegunaan |
| :--- | :--- | :--- |
| `react` / `react-dom` | `19.1` | Rendering antarmuka |
| `typescript` | `~5.8` | Pengetikan statis ketat |
| `vite` | `6.4` | Build tool & server dev |
| `tailwindcss` / `@tailwindcss/vite` | `4.1` | Styling & design token |
| `react-router` | `7.6` | Routing 9 halaman aplikasi |
| `zustand` / `immer` | `5.0` / `10.1` | State management |
| `i18next` / `react-i18next` | `25` / `15.5` | Lokalisasi English & Bahasa Indonesia |
| `@radix-ui/*` | `1.1`–`2.2` | Komponen aksesibel (dialog, dropdown, popover, select, switch, tab, tooltip, accordion) |
| `cmdk` | `1.1` | Command Palette (`Ctrl+K`) |
| `@uiw/react-codemirror` / `@codemirror/*` | `4.25` / `6.x` | Editor aturan filter kustom |
| `lucide-react` | `0.511` | Ikon garis konsisten |
| `motion` / `@formkit/auto-animate` | `12.12` / `0.8` | Transisi antarmuka halus |
| `sonner` | `2.0` | Notifikasi toast |
| `react-hook-form` / `zod` / `@hookform/resolvers` | `7.56` / `3.25` / `5.0` | Validasi & pengelolaan form |
| `date-fns` | `4.1` | Pemformatan tanggal |
| `class-variance-authority` / `clsx` / `tailwind-merge` | terbaru | Utilitas varian komponen |
| `@fontsource-variable/plus-jakarta-sans` | `5.2` | Font variabel lokal |

### Ekstensi Browser (Manifest V3)
- `declarativeNetRequest` & `declarativeNetRequestFeedback`
- `storage` (`local` & `session`)
- `nativeMessaging` (`app.omniblock.native`)
- `tabs`, `contextMenus`, `alarms`
- Content script `MAIN` world: `popup_shield.js`, `popup_blocker.js`, `adblock_bypass.js`, `enable_right_click.js`, `yt_adblock.js`, `meta_adblock.js`
- Content script terisolasi: `content.js`, `element_picker.js`
- Ruleset baseline statis: `rules/baseline.json` (`109` aturan) + Web Accessible Resources (`war/*`)

### Pengujian & Perkakas
- `vitest` / `@testing-library/react` / `@testing-library/jest-dom`
- `eslint` / `prettier` / `tsx` / `pnpm`
- `cargo fmt` / `cargo clippy` / `cargo test`
- NSIS (packaging installer Windows x64)

---

## Prasyarat & Build dari Source

### Prasyarat (Windows x64)
- Windows 10 (1809+) atau Windows 11 (`x86_64`)
- Visual Studio Build Tools 2022 (MSVC + Windows SDK)
- Rust (`rustup`, target `x86_64-pc-windows-msvc`)
- Node.js LTS & `pnpm`
- NSIS & WebView2 Runtime

### Perintah

```powershell
pnpm install
pnpm dev            # Frontend Vite
pnpm tauri dev      # Aplikasi desktop Tauri
pnpm typecheck      # TypeScript strict check
pnpm lint           # ESLint
pnpm test           # Vitest unit tests

cd src-tauri
cargo fmt --check
cargo clippy -- -D warnings
cargo test

cd ..
pnpm tauri build    # Build binary & installer NSIS x64
# Atau gunakan build.bat untuk menjalankan pemeriksaan + salin ke release\
.\build.bat
```

---

## Lisensi & Rilis

Dirilis di bawah [**Lisensi MIT**](LICENSE) — Hak Cipta © 2026 zyphee (`zypherianastrid`).
Lihat [`CHANGELOG.md`](CHANGELOG.md) untuk riwayat versi dan unduh installer resmi serta hash SHA-256 pada halaman [Releases](https://github.com/zypherianastrid/OmniBlock/releases).
