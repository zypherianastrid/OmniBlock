# Changelog

All notable changes to **OmniBlock** are documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [1.1.2] — 2026-12-20

### Fixed
- **Eliminated CSP violations in `popup_blocker.js`:** Neutralized legacy userscript `flushPageCache()` (`XMLHttpRequest GET window.location.href`) that violated strict `connect-src` CSP inside embedded iframes (e.g., `perplexity.ai` analytics frames).
- **Guarded `MutationObserver.observe()` calls in `popup_blocker.js`:** Added `document.documentElement &&` checks across all 3 observers to prevent `TypeError: parameter 1 is not of type 'Node'` during early `document_start` execution on empty/child frames.
- **Verified:** Zero XHR/fetch requests, zero CSP violations, and zero console/page errors in strict-CSP iframe Playwright test; 10/10 popup shield E2E regression tests passed.

### Changed
- Bumped application, Rust backend, frontend fallbacks, test fixtures, and Chromium/Firefox MV3 extensions from `1.1.1` → `1.1.2`.
- Rebuilt Windows x64 NSIS installer (`OmniBlock_1.1.2_x64-setup.exe`).

---

## [1.1.1] — 2026-12-19

### Fixed
- **Intent-aware Popup, Popunder & Click-Jacking Shield (`popup_shield.js`):**
  - Distinguishes user intent per click: **auto/no-gesture** and **plain text clicks** block all popups (`window.open`, `about:blank`, same-origin `/go/`, synthetic `<a target="_blank">.click()`); **Play / video player clicks** block popup redirects while keeping Play working normally; **legitimate Download / action clicks** receive a **1-shot token** (`consumed`) allowing safe hosts (`mediafire`, `mega`, `gofile`, `pixeldrain`, `terabox`, `dropbox`, `drive.google.com`, `github`, etc.) and blocking secondary popunders in the same click.
  - Detects and removes transparent click-jacking overlays directly over video players regardless of `z-index` (or class names containing `overlay`/`backdrop`/`modal`), automatically forwarding the user's click straight to the Play button underneath.
  - Added `Location.prototype.assign`/`replace` protection against explicit ad/popunder/gambling redirects.
  - Fixed `makeMockWindow` `Proxy` returning a function for `.then` (prevented infinite hang on `await window.open(...)`).
- **Full `<iframe>` coverage (`manifest.json`):** Enabled `all_frames: true` and `match_about_blank: true` for `MAIN` world scripts and `content.js` so embedded movie players are protected.
- **Cross-tab popunder fallback (`background.js`):** Automatically closes opener-spawned tabs navigating to explicit popunder/gambling ad networks while leaving normal user/download tabs untouched.
- **Verified:** 10/10 real-world Python Playwright E2E scenarios passed.

### Changed
- Bumped application, Rust backend, frontend fallbacks, test fixtures, and Chromium/Firefox MV3 extensions from `1.1.0` → `1.1.1`.
- Rebuilt Windows x64 NSIS installer (`OmniBlock_1.1.1_x64-setup.exe`).

---

## [1.1.0] — 2026-12-19

### Added
- **YouTube normal title typography fix (`content.js`):** Restores standard `Roboto` / `YouTube Sans` title styling (`font-variation-settings: normal`) on YouTube watch & feed titles (`h1.ytd-watch-metadata`, `#video-title`), avoiding YouTube's ultra-condensed `"YouTube Marquee"` (`"wdth" 25`) rollout. Automatically removed while protection is paused.
- **MIT License (`LICENSE`):** Added explicit MIT licensing across the repository and documentation.
- **Changelog (`CHANGELOG.md`):** Added structured release history tracking.
- **Documentation & Visual Polish:**
  - Redesigned `README.md` & `README.id.md` headers with enlarged logo lockup, dark-mode logo variant (`docs/omniblock-dark.svg`), rounded icon pill badges (`docs/badges/*.svg`), and modern flag-icon language switcher pills.
  - Added dedicated **Auto Bypass Adblock Detector** highlight and competitor comparison row in both `README.md` and `README.id.md`.
  - Updated GitHub repository topics for discoverability.

### Changed
- Bumped application, Rust backend, frontend fallbacks, test fixtures, and Chromium/Firefox MV3 extensions from `1.0.0` → `1.1.0`.

### Fixed
- Synced updated `content.js` (YouTube title font restoration) to bundled desktop resources (`src-tauri/resources/extension/` and `%LOCALAPPDATA%\OmniBlock\resources\extension\`) and rebuilt the NSIS installer (`OmniBlock_1.1.0_x64-setup.exe`).

---

## [1.0.0] — 2026-12-19

### Added
- **Initial public release** of OmniBlock for Windows 10/11 (x64) with MV3 browser companion extension (Chromium & Firefox).
- **Layered system-wide protection:** Local DNS sinkhole (`127.0.0.1`), HTTP/HTTPS filtering proxy (Rust `adblock`), optional WinDivert system mode, and per-app traffic attribution (`GetExtendedTcpTable`).
- **Multi-Profile Management + 500 Custom Avatars:** Create, switch, edit, and delete local profiles (`Personal`, `Work`, `Kids`, or custom); 500 unique offline-safe Material-style SVG avatars across 5 categories, Embed Image URL, and Local Image Upload (auto-compressed to `256×256`).
- **Built-in Absolute Enable Right Click & Copy:** CSP-safe MV3 integration automatically active with adblock (preserves inputs, code editors, Google Docs, Figma, Notion, and auth/SSO pages).
- **Auto Bypass Adblock Detector:** Built-in `adblock_bypass.js` enabled by default to clear anti-adblock overlays and scroll locks in English & Indonesian.
- **9 built-in uBlock Origin filter lists**, CodeMirror custom rules editor with live syntax validation, interactive URL rule tester, Command Palette (`Ctrl+K`), bilingual UI (EN / ID), and Light/Dark/System themes.
- **Complete documentation:** Bilingual `README.md` (English default) and `README.id.md` (Bahasa Indonesia) with 11 screenshots, competitor comparison table, and full stack breakdown.

### Fixed
- Enforced Native Messaging `920,000`-byte safe payload budget (`< 1 MiB` Chrome hard limit), resolving Chrome sync reliability.
- Enabled `dialog:allow-open` and `dialog:allow-save` Tauri capabilities for manual app/browser pickers.
- Fixed Zustand v5 selector loop in `Shell.tsx` command palette (`EMPTY_DOMAINS`).
- Updated sidebar active tab pill to solid OmniBlock purple (`#5B3FD9`) with solid white text/icon; decluttered top bar to circular avatar-only profile switcher.
- Aligned `StatsPage` byte formatting with `DashboardPage`, added `aria-pressed` on protection level cards, and fixed `detect_extension_installed()` accuracy.
