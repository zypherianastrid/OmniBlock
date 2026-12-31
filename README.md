<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/omniblock-dark.svg" />
    <img src="omniblock.svg" alt="OmniBlock — Multi-Level Proxy • VPN • Adblock" width="320" />
  </picture>
  <p><strong>System-wide Ad, Tracker & Malware Blocker for Windows 10/11 — with MV3 Browser Companion Extension</strong></p>

  <p>
    <a href="https://github.com/zypherianastrid/OmniBlock/releases/tag/v1.3.0"><img src="docs/badges/release.svg" alt="Release v1.3.0" height="30" /></a>
    <img src="docs/badges/platform.svg" alt="Windows 10/11 x64" height="30" />
    <img src="docs/badges/privacy.svg" alt="Zero Telemetry" height="30" />
    <img src="docs/badges/stack.svg" alt="Tauri 2 · Rust · React 19" height="30" />
    <img src="docs/badges/extension.svg" alt="Manifest V3 Extension" height="30" />
    <a href="LICENSE"><img src="docs/badges/license.svg" alt="MIT License" height="30" /></a>
  </p>

  <p>
    <a href="README.md"><img src="docs/badges/lang-en-active.svg" alt="English (Active)" height="34" /></a>
    &nbsp;
    <a href="README.id.md"><img src="docs/badges/lang-id.svg" alt="Switch to Bahasa Indonesia" height="34" /></a>
  </p>
</div>

---

## Overview

**OmniBlock v1.3.0** is a free, offline-first desktop ad, tracker, and malware blocker for **Windows 10/11 (x64)** paired with a **Manifest V3 browser companion extension** (Google Chrome, Edge, Brave, and Firefox). It combines a fast Rust filtering engine (`adblock`), local DNS sinkhole, optional HTTP/HTTPS filtering proxy with DPAPI-encrypted per-install Root CA, **Parental Control** (Facebook, Twitter/X, and Indonesian + international adult website blocking with PIN lock), per-app traffic attribution, multi-profile management, built-in SHA-256 verified **auto-update**, and real-time Native Messaging synchronization — with **zero accounts, zero subscriptions, and zero telemetry**.

---

## Download

- **Latest Release:** [`OmniBlock_1.3.0_x64-setup.exe`](https://github.com/zypherianastrid/OmniBlock/releases/tag/v1.3.0) (Windows 10/11 64-bit, NSIS Installer)
- **Checksums:** Included as `OmniBlock_1.3.0_x64-setup.exe.sha256` in the release assets.
- **Changelog:** See [`CHANGELOG.md`](CHANGELOG.md) for full release notes.
- **Browser Extension:** Bundled automatically in `%LOCALAPPDATA%\OmniBlock\resources\extension\chromium` (and `firefox`). Load via Developer Mode (*Load unpacked*) from `chrome://extensions`.

---

## Screenshots

### Dashboard
Overview of ads blocked, trackers blocked, data saved, protected apps, weekly activity chart, system mode coverage, top blocked domains, block ratio breakdown, and live session timer.

![OmniBlock Dashboard](docs/screenshots/dashboard.png)

### Protection & Apps
| Protection Modules & Levels | Protected Apps & Auto-Detection |
| :---: | :---: |
| ![Protection](docs/screenshots/protection.png) | ![Apps](docs/screenshots/apps.png) |

### Parental Control (Light & Dark Themes)
Block Facebook, Twitter / X, and Indonesian + international adult websites with TrustPositif ID & global NSFW lists, PIN lock, custom blocklist/allowlist, and live URL tester.

| Parental Control — Light Mode | Parental Control — Dark Mode |
| :---: | :---: |
| ![Parental Control Light](docs/screenshots/parental.png) | ![Parental Control Dark](docs/screenshots/parental-dark.png) |

### Browser Companion & Filter Lists
| Browser Extension & Sync | Filter Lists & Custom Rules Editor |
| :---: | :---: |
| ![Browser](docs/screenshots/browser.png) | ![Filter Lists](docs/screenshots/filter-lists.png) |

### Statistics & Help
| Yearly Statistics & Traffic Breakdown | Help & FAQ Center |
| :---: | :---: |
| ![Statistics](docs/screenshots/stats.png) | ![Help](docs/screenshots/help.png) |

### Settings (Light & Dark Themes)
| Settings — Light Mode (`Version 1.3.0`) | Settings — Dark Mode (`Version 1.3.0`) |
| :---: | :---: |
| ![Settings Light](docs/screenshots/settings-light.png) | ![Settings Dark](docs/screenshots/settings-dark.png) |

### Multi-Profile Management & Custom Avatar Picker
| User Profiles | 500 Google-Style Avatars / Embed URL / Local Image |
| :---: | :---: |
| ![Profiles](docs/screenshots/profiles.png) | ![Avatar Picker](docs/screenshots/avatar-picker.png) |

---

## Key Features & Advantages

### Desktop App (Windows 10/11 x64)
- **Layered System-Wide Blocking:** Local DNS sinkhole (`127.0.0.1`), HTTP/HTTPS filtering proxy (Rust `adblock` engine + cosmetic injection), optional WinDivert system mode, and per-process attribution (`GetExtendedTcpTable`).
- **Parental Control (New in v1.3.0):**
  - Blocks **Facebook**, **Twitter / X**, and **Indonesian + international adult websites** (offline seed, IANA adult TLDs `.porn`/`.xxx`/`.adult`/`.sex`, **TrustPositif Indonesia**, **OISD NSFW**, **HaGeZi NSFW**, **StevenBlack Porn-Only**, and optional **Block List Project – Porn**).
  - Optional **4–8 digit PIN lock** (salted 10,000-round SHA-256 + brute-force cooldown).
  - Enforced across local proxy (`CONNECT`, HTTP, MITM with standalone HTML block page), local DNS sinkhole, and browser extension DNR (priority 3) — stays active even if ad protection is paused.
  - Custom Blocklist/Allowlist editor, multi-format list import (URL/file), and live URL tester.
- **Desktop Context Menu Disabled:** Native right-click browser menu is disabled inside the desktop app UI.
- **4 Independent Protection Modules:** Ad blocking, Anti-tracker, Malware & phishing protection, and Anti-fingerprint — each with its own per-site exception list.
- **3 Protection Levels:** `Standard`, `Balanced` (recommended), and `Strict`.
- **Pause Controls:** Quick pause for `15 minutes`, `1 hour`, or `Until restart` with automatic countdown & resume.
- **App Management:** Auto-detects installed desktop apps and browsers, manual `.exe` picker, per-app toggles, and attention panel for apps requiring extra permissions.
- **9 Built-in uBlock Origin Filter Lists:** Unbreak, Quick fixes, Ads, Badware risks, Privacy, EasyList, EasyPrivacy, Peter Lowe's list, and Online Malicious URL Blocklist (URLHaus) — plus import from URL or local `.txt` file.
- **Custom Rules Editor & URL Tester:** Built-in CodeMirror editor with live syntax validation (`rule`, `exception`, and syntax error counts) and interactive URL rule tester.
- **Statistics & Reports:** Monthly trends, traffic ratio donut chart, top apps, top blocked domains, and CSV/JSON export.
- **Multi-Profile Management:** Create, customize, switch, and delete local profiles (`Personal`, `Work`, `Kids`, or custom) with instant switching directly from the circular top-bar avatar.
- **500 Custom Google-Style Avatars + Embed URL + Local Upload:**
  - **500 unique offline-safe Material-style SVG avatars** across 5 categories (`Characters`, `Animals`, `Nature`, `Space`, `Geometric`).
  - **Embed Image URL:** Paste any direct `https://` / Google image URL with live preview.
  - **Local Image Upload:** Pick PNG, JPG, WebP, GIF, or SVG — automatically cropped & compressed to `256×256` locally.
- **Command Palette (`Ctrl+K`):** Search pages, installed apps, top blocked domains, filter lists, settings, and help topics instantaneously.
- **Bilingual & Multi-Theme UI:** Instant switch between English & Bahasa Indonesia, and `Light` / `Dark` / `System` modes.
- **Built-in Auto-Update (GitHub Releases + SHA-256):** Automatically checks for newer releases on startup (toggleable in **Settings → Updates & Appearance**), notifies in-app, downloads the installer over HTTPS, verifies its SHA-256 checksum against the release `.sha256` asset before launching, and restarts safely.
- **Safety & Recovery:** Per-install Root CA (`rcgen`) with Windows DPAPI-encrypted private key, built-in bypasses for banking/government/healthcare, `safety snapshot` + `active.lock` automatic recovery after crashes, and full cleanup on uninstall.

### Browser Companion Extension (Manifest V3)
- **Native Messaging Sync (< 1 MiB budget):** Syncs prioritized DNR rules, auth allowlists, user exceptions, cosmetic rules, and pause state seamlessly with the desktop app while staying strictly inside Chrome's 1 MiB native messaging limit.
- **Static + Dynamic DNR Protection:** Ships with a built-in static baseline ruleset (`109` rules) so blocking works even in standalone mode when the desktop app is closed.
- **Built-in Absolute Enable Right Click & Copy:** Automatically enabled alongside adblock — removes `user-select: none`, clears inline `oncontextmenu`/`oncopy`/`onselectstart`/`ondragstart` locks, and keeps text selection/context menus working (while safely preserving inputs, code editors, auth/SSO pages, Google Docs, Figma, and Notion).
- **Auto Bypass Adblock Detector:** Automatically enabled by default (`adblock_bypass.js`) — removes anti-adblock overlays & walls (`#abDetectorModal`, `.fc-ab-root`, `#arlinablock`, `#uBO-wall`, etc.), clears scroll locks (`body--no-scroll`, `tp-modal-open`, `swal2-shown`), and bypasses both English & Indonesian detection prompts safely without touching auth/SSO pages.
- **YouTube & Meta Ad Blocking:** Dedicated `MAIN` world scripts (`yt_adblock.js`, `meta_adblock.js`) that block watch & Shorts ads, hide product/shopping stickers, prevent anti-interrupt buffering & `muteOnStart`, toggle Shorts/end cards, and restore normal YouTube video title typography (`Roboto`).
- **Intent-Aware Popup & Reverse-Popunder Shield:** Blocks cross-origin popunders, transparent video overlays, and click-hijacking redirects (Navigation API, `Location.assign`/`replace`, synthetic `<a>.click()`) while preserving same-origin navigation and legitimate viewer opens on trusted file/media hosts (e.g., MEGA, Google Drive, MediaFire).
- **Cookie Banner Hiding & URL Tracking Cleaner:** Auto-hides common GDPR/CMP banners and strips `utm_*`, `fbclid`, `gclid`, `igshid`, `si`, and more.
- **Element Picker & Quick Zapper:** Right-click or click from the popup to permanently hide or temporarily zap page elements.
- **Per-Site Whitelist, Global Pause, Tab Block Log & Backup:** Full JSON export/import of extension preferences, rules, and whitelist.

---

## Comparison with Competitors

| Feature | **OmniBlock v1.3.0** | uBlock Origin | AdGuard Desktop | Brave Shields | Adblock Plus | Pi-hole |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **System-wide Windows app blocking** | ✅ Yes | ❌ Browser only | ✅ Yes | ❌ Browser only | ❌ Browser only | ⚠️ DNS only |
| **MV3 Browser Companion Extension** | ✅ Included | ✅ MV2/Lite | ✅ Optional | ✅ Built-in | ✅ Yes | ❌ No |
| **Desktop ↔ Extension Sync** | ✅ Native Messaging | ❌ N/A | ⚠️ Partial | ❌ N/A | ❌ N/A | ❌ No |
| **Free / No Subscription** | ✅ 100% Free | ✅ Free | ❌ Paid license | ✅ Free | ⚠️ Freemium | ✅ Free |
| **Offline-first / Zero Telemetry** | ✅ Yes | ✅ Yes | ⚠️ Optional | ⚠️ Opt-in stats | ⚠️ Acceptable Ads | ✅ Self-hosted |
| **Built-in Enable Right Click & Copy** | ✅ Auto-active | ❌ No | ❌ No | ❌ No | ❌ No | ❌ No |
| **Auto Bypass Adblock Detector** | ✅ Auto-active | ⚠️ Filter-based | ⚠️ Filter-based | ⚠️ Partial | ❌ No | ❌ No |
| **Multi-Profile + 500 Custom Avatars** | ✅ Yes (URL & local) | ❌ No | ❌ No | ⚠️ Browser only | ❌ No | ❌ No |
| **Custom Rules Editor & URL Tester** | ✅ Built-in | ✅ Logger | ✅ Filtering log | ❌ Basic | ⚠️ Basic | ⚠️ CLI / Web |
| **Per-App Attribution & Stats** | ✅ Yes | ❌ No | ✅ Yes | ❌ No | ❌ No | ⚠️ Per-IP |
| **No Extra Hardware / Router Setup** | ✅ Installer `.exe` | ✅ Extension | ✅ Installer | ✅ Browser | ✅ Extension | ❌ Needs Linux/RPi |
| **Bilingual UI (EN / ID)** | ✅ Built-in | ✅ Community | ✅ Yes | ✅ Yes | ✅ Yes | ⚠️ Limited |

---

## Tech Stack & Libraries

### Desktop Backend (Rust / Tauri 2)
| Library | Version | Purpose |
| :--- | :--- | :--- |
| `tauri` | `2` | Desktop runtime, WebView2 host, tray icon, IPC bridge |
| `tauri-plugin-autostart` | `2` | Launch OmniBlock automatically on Windows startup |
| `tauri-plugin-dialog` | `2` | Native Windows Open/Save file pickers & confirmation dialogs |
| `tauri-plugin-fs` | `2` | Controlled local file access |
| `tauri-plugin-notification` | `2` | Desktop notification alerts |
| `tauri-plugin-opener` | `2` | Open URLs and local folders safely |
| `tauri-plugin-os` | `2` | OS and architecture detection |
| `tauri-plugin-process` | `2` | App restart & exit controls |
| `tauri-plugin-single-instance` | `2` | Single-instance window focusing |
| `tauri-plugin-updater` | `2` | Update checking integration |
| `tauri-plugin-window-state` | `2` | Persist window size & position |
| `adblock` | `0.13` | Brave adblock-rust filtering engine & cosmetic resources |
| `tokio` | `1` | Async runtime |
| `hyper` / `hyper-util` / `http-body-util` / `bytes` | `1` / `0.1` | High-performance local HTTP/HTTPS proxy |
| `rustls` / `tokio-rustls` | `0.23` / `0.26` | TLS handling with `ring` |
| `rcgen` | `0.13` | Per-install Root CA certificate generation |
| `hickory-proto` / `hickory-resolver` | `0.24` | Local DNS sinkhole & DNS-over-HTTPS |
| `reqwest` | `0.12` | Filter list downloads (`rustls-tls`, `native-tls`, `gzip`, `http2`) |
| `rusqlite` / `refinery` | `0.32` / `0.8.16` | Bundled SQLite (WAL) & embedded schema migrations |
| `specta` / `tauri-specta` / `specta-typescript` | `2.0-rc` / `0.0.9` | Type-safe Rust-to-TypeScript command contracts |
| `serde` / `serde_json` | `1` | Serialization & Native Messaging JSON |
| `parking_lot` / `dashmap` | `0.12` / `6` | Fast concurrent locks & maps |
| `windows` / `winreg` / `windows-service` / `sysinfo` | `0.58` / `0.52` / `0.7` / `0.33` | Win32 APIs, Registry, DPAPI, Windows Service, process lookup |
| `tracing` / `tracing-subscriber` / `tracing-appender` | `0.1` / `0.3` / `0.2` | Structured local logging |
| `thiserror` / `chrono` / `url` / `base64` / `png` / `flate2` / `zip` | latest | Error handling, timestamps, URL parsing, icon/archive utilities |

### Frontend (React 19 / TypeScript / Tailwind CSS 4)
| Library | Version | Purpose |
| :--- | :--- | :--- |
| `react` / `react-dom` | `19.1` | UI rendering |
| `typescript` | `~5.8` | Strict static typing |
| `vite` | `6.4` | Build tool & dev server |
| `tailwindcss` / `@tailwindcss/vite` | `4.1` | Utility-first styling & design tokens |
| `react-router` | `7.6` | Hash/client routing across 9 pages |
| `zustand` / `immer` | `5.0` / `10.1` | Client state management |
| `i18next` / `react-i18next` | `25` / `15.5` | Bilingual localization (English & Indonesian) |
| `@radix-ui/*` | `1.1`–`2.2` | Accessible dialogs, dropdowns, popovers, selects, switches, tabs, tooltips, accordion |
| `cmdk` | `1.1` | `Ctrl+K` Command Palette |
| `@uiw/react-codemirror` / `@codemirror/*` | `4.25` / `6.x` | Custom filter rules editor |
| `lucide-react` | `0.511` | Consistent line icons |
| `motion` / `@formkit/auto-animate` | `12.12` / `0.8` | Smooth UI transitions |
| `sonner` | `2.0` | Toast notifications |
| `react-hook-form` / `zod` / `@hookform/resolvers` | `7.56` / `3.25` / `5.0` | Form handling & schema validation |
| `date-fns` | `4.1` | Date formatting |
| `class-variance-authority` / `clsx` / `tailwind-merge` | latest | Composable component variants |
| `@fontsource-variable/plus-jakarta-sans` | `5.2` | Self-hosted variable UI font |

### Browser Extension (Manifest V3)
- `declarativeNetRequest` & `declarativeNetRequestFeedback`
- `storage` (`local` & `session`)
- `nativeMessaging` (`app.omniblock.native`)
- `tabs`, `contextMenus`, `alarms`
- `MAIN` world content scripts: `popup_shield.js`, `popup_blocker.js`, `adblock_bypass.js`, `enable_right_click.js`, `yt_adblock.js`, `meta_adblock.js`
- Isolated content scripts: `content.js`, `element_picker.js`
- Static baseline ruleset: `rules/baseline.json` (`109` rules) + Web Accessible Resources (`war/*`)

### Testing & Tooling
- `vitest` / `@testing-library/react` / `@testing-library/jest-dom`
- `eslint` / `prettier` / `tsx` / `pnpm`
- `cargo fmt` / `cargo clippy` / `cargo test`
- NSIS (Windows x64 setup packaging)

---

## Development & Building from Source

### Prerequisites (Windows x64)
- Windows 10 (1809+) or Windows 11 (`x86_64`)
- Visual Studio Build Tools 2022 (MSVC + Windows SDK)
- Rust (`rustup`, target `x86_64-pc-windows-msvc`)
- Node.js LTS & `pnpm`
- NSIS & WebView2 Runtime

### Commands

```powershell
# Install dependencies
pnpm install

# Run Vite frontend dev server or Tauri desktop app
pnpm dev
pnpm tauri dev

# Quality checks
pnpm typecheck
pnpm lint
pnpm test

# Rust checks & tests
cd src-tauri
cargo fmt --check
cargo clippy -- -D warnings
cargo test

# Full Windows x64 build & NSIS installer
cd ..
pnpm tauri build
# Or use build.bat to run checks + package + copy installer & .sha256 to release\
.\build.bat
```

---

## Project Structure

```text
├── src/
│   ├── app/            # Shell layout, custom titlebar, router, CommandPalette, ErrorBoundary
│   ├── features/       # Zustand stores, 500 Google-style avatars, AvatarPickerDialog, help data
│   ├── lib/            # IPC bridge, i18n setup, class helper
│   ├── locales/        # en.json & id.json translations
│   ├── pages/          # Dashboard, Protection, Apps, Browser, Filter Lists, Stats, Settings, Help, Profiles
│   ├── styles/         # Tailwind CSS 4 theme & tokens
│   └── ui/             # Reusable UI primitives wrapping Radix UI
├── extension/
│   ├── chromium/       # Chrome / Edge / Brave MV3 extension
│   └── firefox/        # Firefox MV3 extension
├── src-tauri/
│   ├── capabilities/   # Minimal Tauri permission capabilities
│   ├── migrations/     # SQLite schema migrations (V1–V13)
│   ├── resources/      # Bundled extension & uAssets resources
│   └── src/            # Rust engine, DNS/proxy/WinDivert, browsers, profiles, stats, tray, safety
└── docs/screenshots/   # App screenshots for documentation
```

---

## License

Licensed under the [**MIT License**](LICENSE) — Copyright © 2026 zyphee (`zypherianastrid`).
See [`CHANGELOG.md`](CHANGELOG.md) for version history and repository releases for compiled installers and SHA-256 verification hashes.
