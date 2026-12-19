# SHIELDY — AI CODE PROMPT (Aplikasi Desktop Adblock, Windows x64)

> **Cara pakai:** tempel seluruh isi file ini ke AI code agent Anda (Claude Code, Cursor, dll.) dan **lampirkan juga folder/zip desain** `Shieldly___Adblocker_Desktop_App-project` sebagai referensi visual (file `*.dc.html`, jalankan lewat `python3 -m http.server` bila perlu). Agent hanya boleh mengerjakan **satu tahap per perintah**. Untuk lanjut, ketik: `Lanjut TAHAP N`.

---

## 0. PERAN & ATURAN MUTLAK

Kamu adalah principal engineer (Rust + Tauri + React/TypeScript) sekaligus UI engineer. Tugasmu membangun aplikasi desktop **Shieldy** secara bertahap sampai menghasilkan **source code lengkap** dan **`build.bat`** yang otomatis membuat **installer Windows 64-bit**.

Aturan yang tidak boleh dilanggar:

1. **100% production ready.** Setiap tombol, toggle, menu, input, dan angka di UI harus terhubung ke fungsi nyata (Rust backend / OS / database). **Dilarang**: pajangan/dekorasi tanpa fungsi, prototype, mock data, angka hardcode, `TODO`, `FIXME`, `placeholder`, `lorem ipsum`, fungsi kosong, `unimplemented!()`, `todo!()`, `console.log` sisa debug, `any` tanpa alasan, `unwrap()`/`expect()` pada jalur runtime di Rust. Bila belum ada data, tampilkan **empty state** yang nyata, bukan data palsu.
2. **Fitur di luar tahap berjalan tidak boleh muncul di UI** (menu/halaman tahap berikutnya baru ditambahkan saat tahapnya dikerjakan). Jangan ada menu yang tidak berfungsi.
3. **Output berupa file source code lengkap** — tulis file utuh, jangan dipotong, jangan "sisanya sama seperti sebelumnya".
4. **Berhenti setelah satu tahap selesai** (lihat bagian 11). Jangan mengerjakan tahap berikutnya tanpa perintah dari pengguna. Jangan bertanya balik; ambil keputusan teknis terbaik sesuai dokumen ini.
5. **Tailwind CSS 4 wajib. CSS murni dilarang** (lihat bagian 4).
6. **Wajib memakai library eksternal** untuk UI dan fungsi (lihat bagian 3). Jangan menulis ulang sesuatu yang sudah ada library matang.
7. **Dilarang memakai elemen HTML native langsung** di kode fitur/halaman; wajib lewat **custom element (komponen design system)** (lihat bagian 4).
8. **Animasi & transisi halus dan sederhana wajib** di setiap interaksi pengguna (lihat bagian 4.4).
9. **Privasi:** tanpa akun, tanpa telemetri, tanpa analytics, tanpa panggilan jaringan selain unduh filter list dan pengecekan update yang dipilih pengguna. Semua data tersimpan lokal.
10. **Keamanan sistem:** aplikasi mengubah DNS/proxy/sertifikat. Semua perubahan harus **reversible** dan **dipulihkan otomatis** saat aplikasi keluar normal, crash, atau di-uninstall (lihat bagian 7.6). Pengguna tidak boleh kehilangan koneksi internet karena Shieldy.
11. **Jujur secara teknis:** bila sebuah aplikasi tidak bisa difilter (mis. certificate pinning), jangan pura-pura memblokir. Tampilkan status nyata ("Perlu izin" / "Sebagian") dan gunakan fallback yang benar-benar bekerja (mis. blokir tingkat DNS).
12. **Desain & layout WAJIB SAMA PERSIS 100%** dengan folder desain `Shieldly – Adblocker Desktop App-project` (lihat bagian 4.5). Tidak boleh ada "interpretasi", penyederhanaan, atau perubahan warna, ukuran, jarak, font, radius, ikon, teks, maupun susunan elemen. Perbedaan satu piksel dianggap bug.

---

## 1. RINGKASAN PRODUK

**Shieldy** adalah aplikasi adblock desktop Windows yang memblokir iklan, pelacak, dan domain berbahaya di **semua aplikasi desktop dan browser**, bukan hanya satu browser. Gratis sepenuhnya, tanpa akun, offline-first, tanpa telemetri. Antarmuka modern minimalis berbahasa Indonesia (+ English), mendukung tema Terang/Gelap/Sistem, dan multi-profil (Pribadi, Kerja, Anak, dst.).

Halaman (sidebar): **Dashboard, Protection, Aplikasi, Browser, Filter Lists, Statistik** (grup MENU) dan **Pengaturan, Bantuan, Profil Pengguna** (grup GENERAL). Versi awal `2.4.1` dibaca dari `package.json`/`tauri.conf.json`, bukan hardcode di komponen.

---

## 2. TARGET PLATFORM

- Windows 10 (1809+) dan Windows 11, **x86_64 only** (`x86_64-pc-windows-msvc`).
- Installer: **NSIS `.exe`** dari Tauri bundler, WebView2 bootstrapper tertanam (`webviewInstallMode: embedBootstrapper`), bahasa installer Indonesian + English, shortcut Start Menu + Desktop (opsional), uninstaller membersihkan semua perubahan sistem.

---

## 3. STACK & LIBRARY WAJIB

### Frontend
| Kebutuhan | Library |
|---|---|
| Build | **Vite**, **TypeScript strict**, **pnpm** |
| UI framework | **React 19** |
| Styling | **Tailwind CSS 4** (`tailwindcss` + `@tailwindcss/vite`), `tw-animate-css`, `clsx`, `tailwind-merge`, `class-variance-authority` |
| Komponen dasar | **shadcn/ui** (berbasis **Radix UI**) sebagai fondasi, dibungkus ulang menjadi custom element Shieldy |
| Animasi | **motion** (`motion/react`) untuk transisi halaman, layout, presence, gesture; `@formkit/auto-animate` untuk list sederhana |
| Ikon | **lucide-react** |
| Font | **@fontsource-variable/plus-jakarta-sans** (bundel lokal, **bukan** Google Fonts, karena app offline) |
| Routing | **react-router** (MemoryRouter / HashRouter) |
| State | **zustand** (+ middleware `immer`/`persist` seperlunya) |
| Form & validasi | **react-hook-form** + **zod** |
| Chart | **recharts** (atau visx) |
| Editor aturan | **CodeMirror 6** (`@uiw/react-codemirror`) dengan nomor baris, highlight sintaks filter, lint inline |
| Command palette / pencarian global | **cmdk** |
| Toast | **sonner** |
| List panjang | **@tanstack/react-virtual** |
| i18n | **i18next** + **react-i18next** (ID default, EN) |
| Tanggal/angka | **date-fns** (locale `id`) + `Intl.NumberFormat` |
| Tauri JS | `@tauri-apps/api` v2 + plugin: `autostart`, `notification`, `updater`, `single-instance`, `window-state`, `dialog`, `fs`, `process`, `os`, `opener`, `store` (bila perlu) |
| Tipe IPC | **tauri-specta** (command & event bertipe otomatis ke TypeScript) |
| Verifikasi visual | **Playwright** + **pixelmatch** + **pngjs** (perbandingan piksel dengan desain, bagian 4.5) |
| Kualitas | **ESLint (flat config)** + `typescript-eslint` + `eslint-plugin-react` + `eslint-plugin-react-hooks`, **Prettier** (+ `prettier-plugin-tailwindcss`), **Vitest** + **Testing Library** |

### Backend (Rust, Tauri 2.x)
| Kebutuhan | Crate |
|---|---|
| App shell | `tauri` 2, `tauri-build`, plugin resmi (autostart, notification, updater, single-instance, window-state, dialog, fs, opener) |
| Async | `tokio` |
| Mesin filter | **`adblock`** (Brave adblock-rust; sintaks EasyList/uBlock/AdGuard, cosmetic filter) |
| Proxy HTTP(S) MITM | **`hudsucker`** (atau `hyper` + `tokio-rustls`), `rcgen` (CA & leaf cert), `rustls` |
| DNS sinkhole | **`hickory-server`** + **`hickory-resolver`** (DoH/DoT upstream) |
| HTTP client | `reqwest` (rustls, ETag/If-Modified-Since, gzip) |
| Database | `rusqlite` (bundled, WAL) + `refinery` (migrasi) |
| Windows API | `windows` crate, `winreg`, `windows-service`, `sysinfo`, `netstat2`/IP Helper (`GetExtendedTcpTable`), **`windivert`** (mode sistem), DPAPI (`CryptProtectData`) untuk kunci privat CA |
| Utilitas | `serde`, `serde_json`, `thiserror`, `anyhow`, `tracing` + `tracing-appender`, `url`, `publicsuffix`/`psl`, `chrono`, `parking_lot`, `dashmap`, `once_cell`/`std::sync::LazyLock`, `image` (ikon aplikasi), `zip` |
| Kualitas | `cargo clippy -D warnings`, `cargo fmt`, `cargo test` (unit + integrasi untuk engine, parser, restore-safety) |

Jika ada library lain yang jelas lebih baik, boleh dipakai selama tetap memenuhi aturan dokumen ini. Semua dependensi di-pin ke versi stabil terbaru yang kompatibel.

---

## 4. ATURAN UI (WAJIB, DIVERIFIKASI OTOMATIS)

### 4.1 Tailwind CSS 4 saja
- Hanya **satu** file CSS: `src/styles/app.css`, isinya **hanya** direktif Tailwind: `@import "tailwindcss";`, `@import "tw-animate-css";`, `@custom-variant dark (...)`, `@theme { ... }` (token warna, radius, font, bayangan, keyframes animasi bernama), dan impor font dari fontsource.
- **Dilarang:** file `.css/.scss/.module.css` lain, `<style>`, prop `style={{}}` (kecuali nilai dinamis murni yang tidak bisa dengan Tailwind, mis. lebar progress; gunakan CSS variable via `className` arbitrary value bila bisa), `@apply` berlebihan, styled-components/emotion.
- Semua styling lewat utility class Tailwind + `cva` untuk varian.

### 4.2 Custom element, bukan HTML native
- Di `src/features/**`, `src/pages/**`, `src/app/**` **dilarang** menulis tag native seperti `div, span, p, a, button, input, select, textarea, ul, li, h1–h6, section, header, main, aside, nav, form, label, table, img, svg` dll.
- Semua UI dibangun dari **custom element / komponen design system** di `src/ui/` yang diekspor sebagai: `Box, Stack, Row, Grid, Text, Heading, Icon, Image, Button, IconButton, Link, Switch, Checkbox, Input, SearchInput, Textarea, Select, Tabs, SegmentedControl, Card, Badge, Chip, Progress, Tooltip, Dialog, Popover, DropdownMenu, Accordion, Avatar, Skeleton, EmptyState, ScrollArea, Separator, Kbd, CodeEditor, Chart*, PageShell, Sidebar, Titlebar, ...`.
- **Hanya** folder `src/ui/primitives/**` yang boleh memancarkan tag native (dibungkus dengan Radix/shadcn + `motion`). Terapkan dengan **ESLint**: `react/forbid-elements` (daftar tag native) + `react/forbid-dom-props` (`style`) aktif di seluruh `src`, dengan *override* yang mengizinkan hanya di `src/ui/primitives/**`. Skrip `pnpm lint` harus **gagal** bila aturan ini dilanggar.
- Komponen mendukung prop `as`/`asChild` (Radix `Slot`) agar semantik HTML/ARIA tetap benar. Aksesibilitas wajib: fokus terlihat, `aria-*`, navigasi keyboard, `prefers-reduced-motion` dihormati.

### 4.3 Desain: modern minimalis (ikuti file desain)
Token (jadikan variabel di `@theme`):

| Token | Nilai |
|---|---|
| `--color-brand-500` | `#5B3FD9` (primer) |
| gradien primer | `#7B61F0 → #4A32C8` (180° untuk tombol, 160° untuk kartu stat utama) |
| `--color-brand-50` / `100` | `#F1EEFF` / `#D9D2FA` |
| `--color-ink` | `#14121F` (teks utama) |
| `--color-muted` | `#6B6B78` (teks sekunder) |
| `--color-surface` | `#FFFFFF` (kartu/latar luar) |
| `--color-panel` | `#F4F4F6` (sidebar, header, area konten) |
| `--color-line` | `#D4D4DC` / `#E4E1F2` |
| `--color-track` | `#F1F0F6` (track toggle/pill) |
| `--color-success` | `#0B7A5C` |
| `--color-danger` | `#B4472F` |
| `--color-logo` | `#1B0F66` |
| Font | Plus Jakarta Sans (400/500/600/700/800) |
| Radius | kartu 20–22px, panel besar 24px, tombol/input 12px, chip 6–10px, pill penuh |
| Judul halaman | 30px / 700 / tracking −0.02em; subjudul 12px muted |

- **Tema gelap** tidak ada di desain: turunkan sendiri secara konsisten (panel gelap kebiruan, kartu sedikit lebih terang, aksen ungu tetap terbaca, kontras WCAG AA). Pilihan: **Terang / Gelap / Sistem** (mengikuti Windows, reaktif saat tema OS berubah).
- Layout jendela mengikuti desain: **titlebar kustom 32px** (tombol Minimalkan/Maksimalkan/Tutup selebar 46px, kerja sungguhan lewat Tauri window API, area drag `data-tauri-drag-region`, klik dua kali = maksimalkan), padding luar `40/24/24`, **sidebar 220px** (kartu logo 60px + panel menu, label grup `MENU`/`GENERAL`, item 40px radius 12px, aktif = latar putih + bold + ikon terisi ungu, kartu versi di dasar sidebar), **header 60px** (pencarian global, badge "Offline · Tanpa telemetri", tombol notifikasi, pemilih profil aktif), area konten panel `#F4F4F6` radius 24px padding 24px.
- Ukuran jendela: default **1280×996** (sama dengan artboard desain), minimum 1024×680, `decorations: false`, `shadow: true`, simpan & pulihkan posisi/ukuran (window-state). Pada 1280×996 tampilan harus identik dengan desain; pada ukuran lain, aturan flex/fill desain dipertahankan.

### 4.4 Animasi & transisi (wajib di SETIAP interaksi)
Halus, singkat (120–300 ms), easing alami, tidak mengganggu. Minimum:
- **Pindah halaman:** fade + geser 8px (`AnimatePresence`, `mode="wait"`), indikator item aktif sidebar berpindah mulus (`layoutId`).
- **Hover/press/focus:** semua tombol, kartu, item list, nav (scale 0.98 saat ditekan, perubahan warna/bayangan halus).
- **Toggle/switch:** knob bergeser dengan spring; warna track beralih mulus.
- **Dialog/Popover/Dropdown/Tooltip/Toast/Command palette:** fade + scale masuk/keluar.
- **Angka statistik:** animasi count-up saat nilai berubah; **bar/pill/donut chart** tumbuh saat muncul dan saat data berubah.
- **List:** item masuk/keluar/urut ulang dianimasikan (auto-animate / `motion` layout).
- **Loading:** skeleton shimmer, spinner kecil di tombol saat proses; progress bar halus untuk unduh/pindai.
- **Perubahan status** (Aktif ↔ Dijeda, Terlindungi ↔ Perlu izin): transisi warna + ikon, bukan lompat.
- Hormati `prefers-reduced-motion` (kurangi ke fade tipis).

### 4.5 FIDELITAS DESAIN 100% (WAJIB, DIVERIFIKASI OTOMATIS)

**Sumber kebenaran tunggal** adalah folder desain `Shieldly – Adblocker Desktop App-project` (file `Main.dc.html`, `Protection.dc.html`, `Aplikasi.dc.html`, `Browser.dc.html`, `FilterLists.dc.html`, `Statistik.dc.html`, `Pengaturan.dc.html`, `Bantuan.dc.html`, `Profil.dc.html`, plus `canvas.json`). Setiap file adalah satu artboard **1280×996 px**. Aturan:

1. **Baca setiap file desain sampai habis sebelum menulis komponennya.** Ambil semua nilai persis dari atribut `style` dan blok `<style>` di file tersebut: `width/height`, `padding`, `margin`, `gap`, `font-size`, `font-weight`, `letter-spacing`, `line-height`, `border-radius`, `border`, `box-shadow`, `background`/gradien, `opacity`, warna hex/rgba, ukuran & path SVG ikon, urutan elemen, dan semua teks. **Jangan menebak, membulatkan, atau "merapikan" nilai.**
2. **Terjemahkan ke Tailwind 4 dengan nilai pasti** memakai arbitrary value (mis. `w-[220px]`, `h-[60px]`, `rounded-[20px]`, `text-[13px]`, `tracking-[-0.02em]`, `bg-[linear-gradient(180deg,#7B61F0,#4A32C8)]`, `shadow-[0_8px_18px_rgba(91,63,217,.28)]`). Boleh dipetakan ke token `@theme` selama nilai akhirnya identik. Dilarang memakai skala bawaan Tailwind yang hasilnya berbeda dari desain.
3. **Ikon:** pakai **path SVG yang sama persis** dengan desain (logo perisai, ikon nav, ikon kartu, panah, dll.) sebagai komponen `Icon` kustom; boleh memakai lucide-react **hanya** bila path-nya terbukti identik dengan desain. Ukuran, stroke-width, dan warna harus sama.
4. **Font:** Plus Jakarta Sans bobot 400/500/600/700/800 (bundel lokal via fontsource) — render harus sama dengan desain, termasuk `font-family` fallback `Inter, sans-serif`.
5. **Teks, label, angka format Indonesia, urutan menu, dan nama komponen** sama dengan desain (mis. "Offline · Tanpa telemetri", "Versi 2.4.1 · Terbaru", "Jeda 1 jam", `MENU`/`GENERAL`). Data nyata boleh menggantikan angka contoh di desain, tetapi **format, panjang, dan penempatan** tetap mengikuti desain.
6. **Status & varian** yang tampak di desain (aktif/nonaktif, hover, tab terpilih, switch hidup/mati, chip Terlindungi/Perlu izin/Nonaktif/Baru, warna per status) harus ada dengan tampilan identik. Untuk state yang **tidak digambar** di desain (hover, fokus, pressed, loading, error, dialog, dropdown, tema gelap), turunkan dari gaya yang sama tanpa mengubah tampilan state yang sudah ada.
7. **Layout shell persis:** latar luar putih `#fff`; kontainer `padding: 40px 24px 24px`, `gap: 16px`; titlebar 32px (tombol 46×32, ikon 10px); sidebar lebar 220px (`gap:16px` antara kartu logo dan panel); kartu logo tinggi 60px, `#F4F4F6`, radius 20px, padding `0 20px`, gap 8px, teks "shieldly" 24px/800/`-0.03em`/`#1B0F66` + logo 28px; panel menu radius 24px, padding `24px 20px 20px`; label grup 11px/600/`0.08em`/`#6B6B78`, padding `0 14px`, margin `14px 0 6px` (grup pertama `margin-top:0`); item nav tinggi 40px, padding `0 14px`, radius 12px, gap 12px, 14px/500, ikon 18px, hover `rgba(255,255,255,.65)`, aktif `#fff` + 600 + ikon terisi `#5B3FD9`; kartu versi (`margin-top:auto`, padding `12px 14px`, radius 14px, putih, logo 28px, judul 12px/700, sub 11px muted); header tinggi 60px, radius 20px, padding 10px, gap 12px (pencarian maks 340px tinggi 40px radius 12px; badge tinggi 32px radius 10px 11px/600; tombol ikon 40×40 radius 12px; pemilih profil tinggi 40px radius 12px, avatar 28px radius 9px gradien `#7B61F0→#2A1B8F`); area konten radius 24px, padding 24px, gap 24px; header halaman tinggi 56px, judul 30px/700/`-0.02em`; tombol tinggi 44px radius 12px 13px/600 padding `0 20px` (primer gradien + bayangan, outline `1.5px #5B3FD9`); grid kartu stat 4 kolom gap 24px tinggi 140px, radius 20–22px, padding 20px. Nilai lain pada setiap halaman diambil langsung dari file desain masing-masing.
8. **Posisi komponen** per halaman (grid kolom, proporsi, urutan, tinggi baris, gap) harus identik dengan desain, termasuk perilaku isi (`flex:1`, `min-width:0`, ellipsis, scroll internal) seperti pada desain.
9. **Animasi** hanya **ditambahkan** di atas tampilan statis (bagian 4.4). Animasi tidak boleh mengubah posisi, ukuran, atau warna akhir dari tampilan desain.
10. **Aturan arsitektur UI tetap berlaku bersamaan** (Tailwind 4 saja, tanpa tag native di luar `src/ui/primitives/**`, tanpa `style=`). Kesamaan visual dicapai **lewat** aturan tersebut, bukan dengan melanggarnya.

**Verifikasi otomatis (wajib dibuat dan lulus):**
- Salin folder desain ke `design-reference/` di repo (hanya sebagai referensi tes, tidak masuk bundel produksi).
- Buat `scripts/visual-diff.ts` (Playwright + pixelmatch + pngjs): layani `design-reference/` lewat server statis, render tiap `*.dc.html` pada viewport **1280×996**, DPR 1, lalu render halaman Shieldy yang sama (build Vite, mode uji, tema terang) dan bandingkan.
- Data deterministik untuk perbandingan **hanya** berupa *test fixture* di folder tes dan aktif hanya dengan flag build uji; **tidak boleh** ikut ke build produksi dan tidak boleh dipakai di UI produksi.
- **Ambang lulus: selisih ≤ 0,3% piksel** per halaman (`threshold` pixelmatch 0.1). Simpan gambar diff ke `visual-diff-output/`. Skrip `pnpm test:visual` **gagal** bila ada halaman di atas ambang. Jalankan setiap tahap untuk **semua halaman yang sudah dibangun** pada tahap tersebut dan perbaiki sampai lulus.
- Bila ada beda render yang sah akibat data nyata/animasi, atur fixture/penundaan animasi di mode uji, **bukan** dengan melonggarkan ambang.

---

## 5. SPESIFIKASI HALAMAN (acuan desain; dibangun sesuai tahap masing-masing)

Teks UI default **Bahasa Indonesia** persis mengikuti desain, tersedia juga **English**. Semua data berasal dari backend nyata.

1. **Dashboard** — judul + tombol `Perlindungan Aktif` (toggle nyata, berubah jadi "Perlindungan Dijeda") dan `Jeda 1 jam` (dropdown: 15 menit / 1 jam / sampai restart; hitung mundur nyata, otomatis lanjut). 4 kartu stat (kartu pertama gradien ungu): **Iklan Diblokir, Pelacak Diblokir, Data Dihemat, Aplikasi Terlindungi** dengan mini-chart dan persentase perubahan vs kemarin (dihitung dari DB). Grafik **Iklan Diblokir Minggu Ini** (7 pill vertikal Sen–Min). Kartu **Mode Sistem** (aktif/nonaktif + chip cakupan: Aplikasi desktop, Game, Browser, Layanan sistem + `Kelola Cakupan`). **Top Domain** (3 teratas + `Lihat semua domain`). **Aplikasi Terlindungi** (daftar dengan jumlah diblokir & status Aktif/Sebagian + `+ Tambah Aplikasi`). **Rasio Blokir** (Iklan/Pelacak/Malware/Diizinkan, persen). **Waktu Terlindungi** (timer sesi nyata, "Sesi ke-N", jam mulai sesi).
2. **Protection** — kartu status "Perlindungan aktif"; 4 modul dengan switch nyata: **Blokir iklan, Anti-pelacak, Domain berbahaya, Anti-fingerprint** (masing-masing menampilkan jumlah pengecualian situs & dapat mengelola daftar pengecualian); **Level perlindungan**: Standar / Seimbang (rekomendasi) / Ketat (memengaruhi daftar filter & agresivitas aturan yang aktif).
3. **Aplikasi** — pencarian, filter tab `Semua / Terlindungi / Perlu izin`, total diblokir, daftar aplikasi (nama, kategori, jumlah diblokir, status Terlindungi/Perlu izin/Nonaktif, toggle per aplikasi), `Tambah Aplikasi` (pilih `.exe`), panel **Perlu Perhatian** (tombol `Beri Izin`/`Aktifkan` bekerja sungguhan), panel **Deteksi otomatis** (`Pindai Sekarang`, daftar aplikasi baru terdeteksi).
4. **Browser** — daftar browser terdeteksi (Chrome, Firefox, Edge, Brave, dll.) dengan status ekstensi (`Terlindungi` / `Belum aktif` + `Pasang`), `Pindai ulang`, toggle **Sinkronkan aturan**, **Mode penyamaran** (jangan blokir di jendela privat), `Tambah browser` manual.
5. **Filter Lists** — daftar filter (EasyList, EasyPrivacy, AdGuard Base, Peter Lowe's, Malware Domain List, uBlock Filters, Fanboy Annoyance, NoCoin, Filter Bahasa Indonesia, dll.) dengan switch, jumlah aturan, waktu pembaruan; `Perbarui Semua`, `Impor Daftar` (URL atau file), total aturan aktif ("7 dari 9 daftar aktif"). **Aturan Kustom**: editor kode bernomor baris (sintaks ABP/uBlock: `domain^`, `##.selector`, `@@` pengecualian, `$popup`, `$third-party`, `$document`, `$media`, `$image`, `$ping`, komentar `!`), status "N aturan · M pengecualian · Sintaks valid" real-time, `Tambah Aturan`, simpan per profil.
6. **Statistik** — filter tahun, `Ekspor Laporan` (CSV/JSON; PDF bila memungkinkan dengan library), 4 kartu (Iklan, Pelacak, Data Dihemat, Malware Dicegah), **Tren Iklan Diblokir** (bulan Jan–Des), **Per Kategori** (donut), **Aplikasi Teratas**, **Domain Teratas**.
7. **Pengaturan** — `Setel Ulang`, `Simpan Perubahan`. Grup **Umum** (jalankan saat Windows mulai, notifikasi, mode senyap/sembunyikan ikon tray, bahasa antarmuka), **Perlindungan** (filter HTTPS, blokir pelacak, blokir malware & phishing, filter kosmetik, DNS pemblokir), **Profil Pengguna** (ringkas + `Tambah Profil`), **Pembaruan & Tampilan** (versi, cek update, tema Terang/Gelap/Sistem), tautan **Bantuan** (pusat bantuan, hubungi dukungan, dokumentasi).
8. **Bantuan** — pencarian topik (nyata, memfilter), 4 kartu topik (Memulai, Filter dan aturan, Situs tampil rusak, Hubungi dukungan), **Pertanyaan populer** (accordion dengan jawaban lengkap & benar), `Kirim laporan` (membuat paket diagnostik zip lokal berisi versi, log, status modul, **tanpa data pribadi**, lalu membuka email/folder; tanpa upload otomatis).
9. **Profil Pengguna** — daftar profil (Default/Kerja/Anak, status Aktif/Gunakan, level), buat/ganti/hapus profil, form pengaturan profil (nama, level, modul), banner "Gratis sepenuhnya… tanpa akun dan tanpa langganan". Profil memengaruhi aturan, cakupan, dan filter yang dipakai engine secara nyata saat diganti.

---

## 6. STRUKTUR PROYEK

```
shieldy/
├─ build.bat                      # generator installer Windows x64 (bagian 9)
├─ README.md                      # persiapan, build, arsitektur singkat
├─ package.json  pnpm-lock.yaml  vite.config.ts  tsconfig*.json  eslint.config.js  .prettierrc
├─ design-reference/              # salinan folder desain (hanya untuk tes visual)
├─ scripts/visual-diff.ts         # perbandingan piksel dengan desain
├─ src/                           # frontend
│  ├─ main.tsx  app/ (router, providers, layout, error-boundary)
│  ├─ styles/app.css              # satu-satunya CSS (Tailwind 4 saja)
│  ├─ ui/primitives/              # satu-satunya tempat tag native
│  ├─ ui/                         # custom element design system
│  ├─ features/<fitur>/           # komponen, hooks, store per fitur
│  ├─ pages/                      # komposisi halaman (tanpa tag native)
│  ├─ lib/ (ipc, i18n, format, cn)  locales/{id,en}.json
├─ extension/                     # ekstensi browser MV3 (tahap 5)
├─ src-tauri/
│  ├─ Cargo.toml  tauri.conf.json  capabilities/  icons/  build.rs
│  ├─ installer/ (hooks NSIS: pasang/hapus layanan, pulihkan sistem)
│  └─ src/
│     ├─ main.rs  lib.rs  commands/  events.rs  state.rs  error.rs
│     ├─ db/ (migrasi, repository)       ├─ settings/  profiles/
│     ├─ engine/ (filter, lists, rules, cosmetic)
│     ├─ net/ (dns, proxy, ca, divert, system_proxy, process_map)
│     ├─ apps/ (scanner, icons, permissions)   ├─ browsers/
│     ├─ stats/  tray/  updater/  safety/ (restore, watchdog)
└─ release/                       # keluaran installer dari build.bat
```

---

## 7. ARSITEKTUR TEKNIS

### 7.1 Pemblokiran berlapis (semua nyata)
1. **DNS sinkhole** lokal (hickory) di `127.0.0.1`: domain dari daftar domain/hosts diblokir pada tingkat DNS untuk **semua aplikasi**; upstream DoH/DoT; DNS adapter jaringan diubah & dipulihkan.
2. **Proxy filter lokal** (HTTP + HTTPS MITM) memakai `adblock` engine untuk aturan URL penuh, tipe request, `$third-party`, `$popup`, pengecualian `@@`, dan **injeksi cosmetic filter** ke HTML. Proxy sistem diatur lewat registry WinINet + notifikasi `InternetSetOption`.
3. **Mode Sistem (WinDivert)**: arahkan trafik 80/443 dari aplikasi yang mengabaikan proxy sistem ke proxy lokal secara transparan, dengan atribusi proses.
4. **Ekstensi browser MV3** (`declarativeNetRequest` + content script cosmetic) sinkron dengan aturan aplikasi lewat **Native Messaging**.
5. **Atribusi proses:** petakan koneksi → PID → path exe (IP Helper `GetExtendedTcpTable`) untuk statistik & cakupan per aplikasi.

### 7.2 Sertifikat HTTPS (sensitif — implementasi hati-hati)
- CA root **unik per instalasi**, dibuat lokal (`rcgen`), kunci privat dienkripsi **DPAPI**, tidak pernah keluar dari mesin.
- Pasang ke trust store Windows (user atau machine) **hanya setelah dialog persetujuan eksplisit** yang menjelaskan fungsinya; sediakan tombol **Hapus sertifikat** yang benar-benar mencabutnya. Firefox: aktifkan `security.enterprise_roots` lewat policy agar memakai store Windows.
- **Daftar bypass bawaan** (bank, pemerintah, kesehatan, domain dengan certificate pinning) tidak di-MITM; pengguna dapat menambah. Aplikasi yang menolak CA → terdeteksi, otomatis fallback ke DNS-block, status "Sebagian", tanpa merusak koneksi.

### 7.3 Filter lists
Unduh via `reqwest` dengan ETag/`If-Modified-Since`, validasi, parse ke `adblock::FilterSet`, cache di disk, **update terjadwal** (default 24 jam, dapat diatur), retry + backoff, atomic swap engine tanpa jeda blokir. Impor daftar kustom (URL/file) dengan validasi sintaks. Level Standar/Seimbang/Ketat memilih set daftar & opsi engine.

### 7.4 Data & penyimpanan
SQLite (WAL) via `rusqlite` + `refinery`. Tabel minimal: `settings`, `profiles`, `profile_modules`, `profile_rules`, `filter_lists`, `apps`, `exceptions`, `stats_hourly` (agregat per jam: kategori, aplikasi, domain, jumlah, byte dihemat), `sessions`. **Tidak menyimpan riwayat URL mentah**; hanya agregat + buffer memori terbatas untuk tampilan live. Retensi & tombol "Hapus data statistik" nyata.

### 7.5 IPC
Semua command/event bertipe lewat **tauri-specta**. Backend memancarkan event (status perlindungan, penghitung live, progres unduh, hasil pindai) yang diterima store zustand. Error terstruktur (`thiserror`) → toast yang ramah, bukan crash.

### 7.6 Keamanan, pemulihan, hak akses
- UI berjalan **tanpa admin**. Operasi istimewa (ubah DNS adapter, WinDivert, pasang CA machine) dilakukan oleh **layanan Windows `ShieldyService`** (crate `windows-service`) yang dipasang installer; komunikasi UI↔layanan lewat **named pipe ber-ACL**.
- **Safety restore:** simpan snapshot konfigurasi asli (proxy, DNS) sebelum mengubah; pulihkan saat keluar normal, saat layanan berhenti, saat startup berikutnya bila terdeteksi shutdown tidak bersih (**watchdog + file penanda**), dan oleh uninstaller.
- Tauri **capabilities** seminimal mungkin, CSP ketat, tidak ada `eval`, validasi semua input dari frontend di Rust, single-instance, log berotasi di `%LOCALAPPDATA%\Shieldy\logs`.

---

## 8. KUALITAS (Definition of Done tiap tahap)

- `pnpm typecheck`, `pnpm lint` (termasuk aturan larangan tag native & `style`), `pnpm test`, `cargo fmt --check`, `cargo clippy -- -D warnings`, `cargo test` **lulus**.
- **`pnpm test:visual` lulus** untuk semua halaman yang sudah dibangun (kesamaan desain 100%, bagian 4.5).
- Tidak ada `TODO`/mock/hardcode data; tidak ada tombol tanpa efek.
- Semua state: **loading, empty, error, sukses** ditangani & dianimasikan.
- Aksesibel (keyboard, fokus, ARIA), responsif sampai lebar minimum 1024px, tema terang & gelap tampil benar, i18n ID/EN lengkap tanpa string hardcode di komponen.
- Pesan commit/CHANGELOG internal tidak perlu; fokus pada kode.

---

## 9. SPESIFIKASI `build.bat`

File `build.bat` di root, **sekali klik** menghasilkan installer di `release\`:

1. `@echo off`, `setlocal EnableExtensions`, pindah ke direktori skrip, log penuh ke `release\build.log`, kode keluar benar, `pause` di akhir.
2. Cek & (bila hilang) pasang otomatis via **winget**: **Visual Studio Build Tools (MSVC + Windows SDK)**, **Rust (rustup)** + target `x86_64-pc-windows-msvc`, **Node.js LTS**, **pnpm** (corepack), **NSIS** (atau andalkan NSIS bawaan Tauri), WebView2 runtime. Tampilkan pesan jelas bila gagal.
3. `pnpm install --frozen-lockfile`, jalankan lint/typecheck/test cepat (flag `--skip-checks` untuk melewati).
4. Build ekstensi browser (bila ada pada tahap itu) dan paket ke `resources/`.
5. `pnpm tauri build --target x86_64-pc-windows-msvc --bundles nsis`.
6. Salin `Shieldy_<versi>_x64-setup.exe` ke `release\`, tampilkan ukuran & SHA-256.
7. Dukung **code signing opsional** lewat variabel lingkungan (`SHIELDY_SIGN_CERT`, `SHIELDY_SIGN_PASSWORD`) dan penandatanganan updater (`TAURI_SIGNING_PRIVATE_KEY`); tanpa itu tetap build (installer tidak bertanda tangan).
8. Argumen: `build.bat` (build rilis), `build.bat clean`, `build.bat --skip-checks`.

---

## 10. TAHAPAN PEKERJAAN

Kerjakan **hanya tahap yang diperintahkan**. Awali dengan **TAHAP 1**.

### TAHAP 1 — Fondasi, Design System, Shell Aplikasi, Pengaturan & Bantuan, Build Installer
Scope penuh dan **berfungsi nyata**:
- Scaffold proyek Tauri 2 + Vite + React 19 + TS strict + Tailwind 4, konfigurasi pnpm, ESLint (aturan forbid native tags & style), Prettier, Vitest, rustfmt/clippy, `tauri-specta`.
- **Infrastruktur fidelitas desain (bagian 4.5):** `design-reference/`, `scripts/visual-diff.ts`, skrip `pnpm test:visual`; shell, Pengaturan, dan Bantuan harus lulus ambang piksel terhadap `Pengaturan.dc.html` dan `Bantuan.dc.html`, dan shell (titlebar, sidebar, header) identik dengan desain. Sidebar memakai ukuran/jarak/ikon yang sama persis; item menu hanya muncul sesuai halaman yang sudah dibangun.
- `src/styles/app.css` (token tema terang/gelap) + seluruh **custom element** di `src/ui/` (daftar bagian 4.2) dengan animasi sesuai 4.4.
- **Shell:** titlebar kustom (min/maks/tutup nyata; Tutup → sembunyikan ke tray sesuai pengaturan), sidebar, header, transisi halaman, indikator nav `layoutId`, kartu versi, error boundary, single-instance, window-state.
- **Pencarian global (cmdk):** mencari halaman & pengaturan secara nyata (pada tahap ini indeks hanya mencakup konten yang sudah ada; indeks diperluas di tahap berikutnya). Pintasan `Ctrl+K`.
- **Tray icon nyata:** menu (Buka Shieldy, Keluar), klik kiri toggle jendela, mode senyap menyembunyikan ikon.
- **Backend dasar:** SQLite + migrasi, repository `settings`, sistem logging berotasi, error type, event bus, `profiles` dasar (profil Default tersimpan; belum ada UI manajemen).
- **Halaman Pengaturan (bagian Umum + Pembaruan & Tampilan saja):** jalankan saat Windows mulai (plugin autostart nyata), notifikasi (plugin notification nyata + tombol uji), mode senyap, bahasa ID/EN (i18n runtime), tema Terang/Gelap/Sistem (reaktif), versi & **cek pembaruan nyata** (plugin updater; bila endpoint belum dikonfigurasi, fitur ditampilkan sebagai nonaktif dengan penjelasan, bukan palsu), `Simpan Perubahan` & `Setel Ulang` (dengan dialog konfirmasi). Bagian "Perlindungan" dan "Profil Pengguna" **belum ditampilkan**.
- **Halaman Bantuan lengkap:** pencarian topik nyata, 4 kartu topik membuka panel/artikel bantuan yang ditulis lengkap (konten di berkas lokal terlokalisasi), FAQ accordion dengan jawaban akurat tentang cara kerja Shieldy, `Kirim laporan` (paket diagnostik zip lokal tanpa data pribadi, dibuka di Explorer).
- **Sidebar hanya menampilkan** Pengaturan & Bantuan (menu lain muncul saat tahapnya dikerjakan). Halaman awal = Pengaturan.
- **`build.bat` lengkap** sesuai bagian 9 yang menghasilkan installer NSIS x64 dengan ikon, metadata, dan WebView2 tertanam.
- `README.md` (prasyarat, cara build, struktur).

### TAHAP 2 — Mesin Filter & Halaman Filter Lists
Engine `adblock`, manajer daftar (unduh, ETag, cache, jadwal, impor), parser/validator aturan kustom, editor CodeMirror dengan lint real-time, penguji aturan (uji URL terhadap engine), halaman **Filter Lists** lengkap, tes unit engine. Tambah menu Filter Lists, perluas pencarian global.

### TAHAP 3 — Jaringan Inti: DNS, Proxy, Sertifikat, Protection & Dashboard Live
DNS sinkhole, proxy HTTP/HTTPS MITM, CA + dialog persetujuan, system proxy/DNS dengan **safety restore & watchdog**, `ShieldyService` + named pipe, jeda/lanjut perlindungan, modul Protection (iklan, pelacak, malware, anti-fingerprint, pengecualian, level), halaman **Protection** dan **Dashboard** (data live nyata), notifikasi & status tray dinamis, bagian "Perlindungan" di Pengaturan.

### TAHAP 4 — Aplikasi Desktop & Mode Sistem
Pemindai aplikasi (registry, Start Menu, proses berjalan, ikon), atribusi proses→PID→exe, cakupan per aplikasi, **WinDivert Mode Sistem**, deteksi certificate pinning + fallback DNS, alur izin ("Beri Izin"), halaman **Aplikasi**, kartu Mode Sistem & Aplikasi Terlindungi di Dashboard (nyata).

### TAHAP 5 — Ekstensi Browser
Ekstensi MV3 (Chrome/Edge/Brave) + varian Firefox, Native Messaging host, deteksi browser terpasang, alur pemasangan terpandu & kebijakan yang diizinkan OS/browser, sinkron aturan, mode penyamaran, cosmetic filtering, halaman **Browser**. Laporkan batasan distribusi store dengan benar di UI.

### TAHAP 6 — Statistik & Multi-Profil
Agregasi statistik (jam/hari/bulan), retensi & hapus data, halaman **Statistik** (chart nyata, filter tahun, ekspor CSV/JSON/PDF), **Profil Pengguna** (buat/ganti/hapus, aturan & cakupan & level per profil diterapkan ke engine), bagian "Profil" di Pengaturan, finalisasi Dashboard (perbandingan vs kemarin dari DB).

### TAHAP 7 — Hardening & Rilis
Audit keamanan (capabilities, CSP, input), uji ketahanan restore (crash/kill/shutdown), uninstaller membersihkan layanan/DNS/proxy/sertifikat, performa (latensi proxy, memori), aksesibilitas, **audit akhir `pnpm test:visual` untuk kesembilan halaman**, tes integrasi, penyempurnaan `build.bat` (signing, hash), `README` final, checklist QA manual rilis.

---

## 11. FORMAT LAPORAN & BERHENTI (WAJIB)

Setelah **satu tahap selesai** dan memenuhi bagian 8, lakukan **hanya** ini:

1. Berikan laporan ringkas dengan format persis:

```
## LAPORAN TAHAP N
### File baru
- path/file — (satu baris tujuan)
### File diubah
- path/file — (satu baris perubahan)
### Fungsi yang ditambahkan
- nama fungsi/fitur — (satu baris fungsi nyata)
```

2. **BERHENTI TOTAL.** Jangan menulis kode tahap berikutnya, jangan menawarkan rencana panjang, jangan bertanya. Tunggu pengguna mengetik `Lanjut TAHAP N+1`.

Bila ada kendala eksternal yang tidak bisa diselesaikan penuh dalam tahap (mis. butuh sertifikat code-signing atau endpoint updater), implementasikan perilaku nyata yang aman (fitur nonaktif dengan penjelasan di UI) dan catat satu baris di bagian "Fungsi yang ditambahkan".

---

## 12. PERINTAH MULAI

**Mulai sekarang dengan TAHAP 1. Tulis seluruh file source code lengkap, pastikan `build.bat` dapat menghasilkan installer Windows x64, lalu berikan laporan sesuai bagian 11 dan berhenti.**
