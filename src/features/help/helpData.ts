export interface HelpTopicArticle {
  id: 'gettingStarted' | 'filters' | 'brokenSite' | 'contact';
  titleKey: string;
  descKey: string;
  body: {
    id: string[];
    en: string[];
  };
}

export interface FaqEntry {
  id: string;
  question: { id: string; en: string };
  answer: { id: string; en: string };
}

export const HELP_TOPICS: HelpTopicArticle[] = [
  {
    id: 'gettingStarted',
    titleKey: 'help.topics.gettingStarted.title',
    descKey: 'help.topics.gettingStarted.desc',
    body: {
      id: [
        'OmniBlock dirancang untuk melindungi seluruh sistem Windows Anda dari iklan, pelacak, dan domain berbahaya tanpa memerlukan akun atau layanan cloud.',
        'Pada bagian Pengaturan → Umum, aktifkan "Jalankan saat komputer menyala" agar perlindungan siap sejak Windows dimulai, dan pilih tema serta bahasa sesuai kenyamanan Anda.',
        'Semua konfigurasi tersimpan secara lokal di komputer Anda dan tidak pernah dikirim ke server mana pun.',
      ],
      en: [
        'OmniBlock is designed to protect your entire Windows system from ads, trackers, and malicious domains without requiring an account or cloud service.',
        'In Settings → General, enable "Launch on startup" so protection is ready when Windows boots, and choose your preferred theme and language.',
        'All configuration is stored locally on your computer and never sent to any external server.',
      ],
    },
  },
  {
    id: 'filters',
    titleKey: 'help.topics.filters.title',
    descKey: 'help.topics.filters.desc',
    body: {
      id: [
        'OmniBlock menggunakan daftar filter standar industri (EasyList, EasyPrivacy, serta daftar lokal Indonesia) yang diproses oleh mesin filter berkecepatan tinggi.',
        'Anda dapat mengimpor daftar tambahan atau menulis aturan kustom berbasis sintaks Adblock Plus / uBlock Origin langsung pada halaman Filter Lists (tersedia di tahap berikutnya).',
      ],
      en: [
        'OmniBlock uses industry-standard filter lists (EasyList, EasyPrivacy, and regional lists) processed by a high-speed filtering engine.',
        'You can import additional lists or write custom rules using Adblock Plus / uBlock Origin syntax on the Filter Lists page (available in the next stage).',
      ],
    },
  },
  {
    id: 'brokenSite',
    titleKey: 'help.topics.brokenSite.title',
    descKey: 'help.topics.brokenSite.desc',
    body: {
      id: [
        'Jika sebuah situs tidak termuat dengan benar atau tombol tidak berfungsi, kemungkinan skrip penting ikut terblokir oleh aturan ketat.',
        'Solusi cepat: jeda perlindungan sementara atau tambahkan domain situs tersebut ke daftar pengecualian (allowlist) agar tetap berjalan normal.',
      ],
      en: [
        'If a website fails to load properly or buttons stop working, an essential script may have been blocked by a strict rule.',
        'Quick fix: temporarily pause protection or add that domain to your exception list (allowlist) so it loads normally.',
      ],
    },
  },
  {
    id: 'contact',
    titleKey: 'help.topics.contact.title',
    descKey: 'help.topics.contact.desc',
    body: {
      id: [
        'Anda dapat membuat paket diagnostik lokal menggunakan tombol "Kirim laporan" di halaman Bantuan.',
        'Paket ZIP tersebut hanya berisi nomor versi, informasi sistem dasar, konfigurasi non-sensitif, dan log aplikasi — tanpa riwayat penjelajahan atau data pribadi.',
      ],
      en: [
        'You can generate a local diagnostic package using the "Send report" button on the Help page.',
        'The ZIP archive contains only the app version, basic OS info, non-sensitive settings, and application logs — no browsing history or personal data.',
      ],
    },
  },
];

export const FAQ_ITEMS: FaqEntry[] = [
  {
    id: 'faq-1',
    question: {
      id: 'Mengapa situs tertentu tidak bisa dibuka?',
      en: 'Why can a specific website not be opened?',
    },
    answer: {
      id: 'Beberapa situs memblokir akses jika mendeteksi pemblokiran skrip analitik atau iklan wajib. Anda dapat menjeda perlindungan sementara atau menambahkan pengecualian domain untuk situs tersebut.',
      en: 'Some websites block access when they detect that required analytics or ad scripts are blocked. You can temporarily pause protection or add a domain exception for that site.',
    },
  },
  {
    id: 'faq-2',
    question: {
      id: 'Bagaimana cara menjeda perlindungan sementara?',
      en: 'How do I temporarily pause protection?',
    },
    answer: {
      id: 'Anda dapat menjeda perlindungan dari halaman Dashboard atau ikon tray OmniBlock untuk durasi tertentu (15 menit, 1 jam, atau hingga restart). Perlindungan akan aktif kembali secara otomatis.',
      en: 'You can pause protection from the Dashboard or the OmniBlock system tray icon for a chosen duration (15 minutes, 1 hour, or until restart). Protection resumes automatically.',
    },
  },
  {
    id: 'faq-3',
    question: {
      id: 'Apakah OmniBlock memperlambat komputer saya?',
      en: 'Does OmniBlock slow down my computer?',
    },
    answer: {
      id: 'Tidak. Mesin OmniBlock ditulis dalam bahasa Rust yang ringan dengan penggunaan memori rendah. Justru pemuatan halaman web biasanya menjadi lebih cepat karena iklan berat tidak diunduh.',
      en: 'No. OmniBlock is built in Rust with low memory overhead. In fact, web pages usually load faster because heavy ad scripts and trackers are never downloaded.',
    },
  },
  {
    id: 'faq-4',
    question: {
      id: 'Cara menambahkan pengecualian untuk sebuah domain',
      en: 'How to add an exception for a domain',
    },
    answer: {
      id: 'Buka halaman Protection atau Filter Lists, lalu masukkan nama domain (misalnya example.com) ke daftar pengecualian atau tambahkan aturan @@||example.com^.',
      en: 'Open the Protection or Filter Lists page, then add the domain name (e.g. example.com) to the exceptions list or add an @@||example.com^ rule.',
    },
  },
];
