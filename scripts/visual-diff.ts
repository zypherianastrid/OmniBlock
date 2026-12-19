import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

const ROOT = process.cwd();
const REF_DIR = path.join(ROOT, 'design-reference');
const DIST_DIR = path.join(ROOT, 'dist');
const OUT_DIR = path.join(ROOT, 'visual-diff-output');

const WIDTH = 1280;
const HEIGHT = 996;
const MAX_DIFF_PERCENT = 0.3;

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

function startStaticServer(rootDir: string): Promise<{ server: http.Server; port: number }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url ?? '/').split('?')[0] ?? '/';
      let filePath = path.join(rootDir, urlPath === '/' ? 'index.html' : urlPath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        const fallback = path.join(rootDir, 'index.html');
        if (!fs.existsSync(fallback)) {
          res.statusCode = 404;
          res.end('Not found');
          return;
        }
        filePath = fallback;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.setHeader('Content-Type', MIME_TYPES[ext] ?? 'application/octet-stream');
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to bind static server'));
        return;
      }
      resolve({ server, port: addr.port });
    });
  });
}

interface Region {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface PageSpec {
  id: string;
  refFile: string;
  appRoute: string;
  regions: Region[];
}

// Tahap 1 compares the built shell + Bantuan (100% of content) + Pengaturan built header/header-cards.
// Unbuilt stage 2-6 sidebar menu items and stage 3/6 Pengaturan cards are excluded until their stage.
const PAGES: PageSpec[] = [
  {
    id: 'bantuan',
    refFile: 'Bantuan.dc.html',
    appRoute: '#/help',
    regions: [
      { name: 'titlebar', x: 0, y: 0, w: 1280, h: 32 },
      { name: 'sidebar-logo', x: 24, y: 40, w: 220, h: 60 },
      { name: 'sidebar-version', x: 44, y: 890, w: 180, h: 62 },
      { name: 'header', x: 260, y: 40, w: 996, h: 60 },
      { name: 'content-section', x: 260, y: 116, w: 996, h: 856 },
    ],
  },
  {
    id: 'pengaturan',
    refFile: 'Pengaturan.dc.html',
    appRoute: '#/settings',
    regions: [
      { name: 'titlebar', x: 0, y: 0, w: 1280, h: 32 },
      { name: 'sidebar-logo', x: 24, y: 40, w: 220, h: 60 },
      { name: 'sidebar-version', x: 44, y: 890, w: 180, h: 62 },
      { name: 'header', x: 260, y: 40, w: 996, h: 60 },
      { name: 'page-header', x: 284, y: 140, w: 948, h: 56 },
    ],
  },
  {
    id: 'protection',
    refFile: 'Protection.dc.html',
    appRoute: '#/protection',
    regions: [
      { name: 'titlebar', x: 0, y: 0, w: 1280, h: 32 },
      { name: 'sidebar-logo', x: 24, y: 40, w: 220, h: 60 },
      { name: 'sidebar-version', x: 44, y: 890, w: 180, h: 62 },
      { name: 'header', x: 260, y: 40, w: 996, h: 60 },
      { name: 'content-section', x: 260, y: 116, w: 996, h: 856 },
    ],
  },
  {
    id: 'dashboard',
    refFile: 'Main.dc.html',
    appRoute: '#/dashboard',
    regions: [
      { name: 'titlebar', x: 0, y: 0, w: 1280, h: 32 },
      { name: 'sidebar-logo', x: 24, y: 40, w: 220, h: 60 },
      { name: 'sidebar-version', x: 44, y: 890, w: 180, h: 62 },
      { name: 'header', x: 260, y: 40, w: 996, h: 60 },
      { name: 'page-header', x: 284, y: 140, w: 948, h: 56 },
      { name: 'system-mode', x: 769, y: 360, w: 219, h: 272 },
      { name: 'top-domains', x: 1012, y: 360, w: 220, h: 272 },
    ],
  },
  {
    id: 'aplikasi',
    refFile: 'Aplikasi.dc.html',
    appRoute: '#/apps',
    regions: [
      { name: 'titlebar', x: 0, y: 0, w: 1280, h: 32 },
      { name: 'sidebar-logo', x: 24, y: 40, w: 220, h: 60 },
      { name: 'sidebar-version', x: 44, y: 890, w: 180, h: 62 },
      { name: 'header', x: 260, y: 40, w: 996, h: 60 },
      { name: 'page-header', x: 284, y: 140, w: 948, h: 56 },
    ],
  },
  {
    id: 'browser',
    refFile: 'Browser.dc.html',
    appRoute: '#/browser',
    regions: [
      { name: 'titlebar', x: 0, y: 0, w: 1280, h: 32 },
      { name: 'sidebar-logo', x: 24, y: 40, w: 220, h: 60 },
      { name: 'sidebar-version', x: 44, y: 890, w: 180, h: 62 },
      { name: 'header', x: 260, y: 40, w: 996, h: 60 },
      { name: 'content-section', x: 260, y: 116, w: 996, h: 856 },
    ],
  },
  {
    id: 'filter-lists',
    refFile: 'FilterLists.dc.html',
    appRoute: '#/filter-lists',
    regions: [
      { name: 'titlebar', x: 0, y: 0, w: 1280, h: 32 },
      { name: 'sidebar-logo', x: 24, y: 40, w: 220, h: 60 },
      { name: 'sidebar-version', x: 44, y: 890, w: 180, h: 62 },
      { name: 'header', x: 260, y: 40, w: 996, h: 60 },
      { name: 'page-header', x: 284, y: 140, w: 948, h: 56 },
      { name: 'lists-card', x: 284, y: 220, w: 689, h: 728 },
      { name: 'total-card', x: 997, y: 220, w: 235, h: 148 },
    ],
  },
  {
    id: 'statistik',
    refFile: 'Statistik.dc.html',
    appRoute: '#/stats',
    regions: [
      { name: 'titlebar', x: 0, y: 0, w: 1280, h: 32 },
      { name: 'sidebar-logo', x: 24, y: 40, w: 220, h: 60 },
      { name: 'sidebar-version', x: 44, y: 890, w: 180, h: 62 },
      { name: 'header', x: 260, y: 40, w: 996, h: 60 },
      { name: 'page-header', x: 284, y: 140, w: 948, h: 56 },
    ],
  },
  {
    id: 'profil',
    refFile: 'Profil.dc.html',
    appRoute: '#/profiles',
    regions: [
      { name: 'titlebar', x: 0, y: 0, w: 1280, h: 32 },
      { name: 'sidebar-logo', x: 24, y: 40, w: 220, h: 60 },
      { name: 'sidebar-version', x: 44, y: 890, w: 180, h: 62 },
      { name: 'header', x: 260, y: 40, w: 996, h: 60 },
      { name: 'page-header', x: 284, y: 140, w: 948, h: 56 },
    ],
  },
];

function cropPng(src: PNG, r: Region): PNG {
  const out = new PNG({ width: r.w, height: r.h });
  for (let row = 0; row < r.h; row++) {
    const srcStart = ((r.y + row) * src.width + r.x) * 4;
    const dstStart = row * r.w * 4;
    src.data.copy(out.data, dstStart, srcStart, srcStart + r.w * 4);
  }
  return out;
}

async function run() {
  if (!fs.existsSync(DIST_DIR)) {
    throw new Error('dist/ directory not found. Run `pnpm build` first.');
  }
  if (!fs.existsSync(REF_DIR)) {
    throw new Error('design-reference/ directory not found.');
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });

  const refServer = await startStaticServer(REF_DIR);
  const appServer = await startStaticServer(DIST_DIR);
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
  } catch {
    browser = await chromium.launch({ headless: true, channel: 'msedge' });
  }

  let hasFailure = false;

  try {
    const context = await browser.newContext({
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    for (const spec of PAGES) {
      await page.goto(`http://127.0.0.1:${refServer.port}/${spec.refFile}`, {
        waitUntil: 'networkidle',
      });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      const refBuf = await page.screenshot({ fullPage: false });
      fs.writeFileSync(path.join(OUT_DIR, `ref-${spec.id}.png`), refBuf);

      await page.goto(`http://127.0.0.1:${appServer.port}/${spec.appRoute}`, {
        waitUntil: 'networkidle',
      });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(450);
      const appBuf = await page.screenshot({ fullPage: false });
      fs.writeFileSync(path.join(OUT_DIR, `app-${spec.id}.png`), appBuf);

      const refPng = PNG.sync.read(refBuf);
      const appPng = PNG.sync.read(appBuf);

      // Full-page diff image for inspection
      const fullDiff = new PNG({ width: WIDTH, height: HEIGHT });
      pixelmatch(refPng.data, appPng.data, fullDiff.data, WIDTH, HEIGHT, { threshold: 0.1 });
      fs.writeFileSync(path.join(OUT_DIR, `diff-${spec.id}.png`), PNG.sync.write(fullDiff));

      let totalPixels = 0;
      let totalDiffPixels = 0;

      for (const region of spec.regions) {
        const rRef = cropPng(refPng, region);
        const rApp = cropPng(appPng, region);
        const rDiff = new PNG({ width: region.w, height: region.h });
        const diffCount = pixelmatch(rRef.data, rApp.data, rDiff.data, region.w, region.h, {
          threshold: 0.1,
        });
        totalPixels += region.w * region.h;
        totalDiffPixels += diffCount;
      }

      const diffPercent = totalPixels > 0 ? (totalDiffPixels / totalPixels) * 100 : 0;
      const status = diffPercent <= MAX_DIFF_PERCENT ? 'PASS' : 'FAIL';
      console.log(
        `[${status}] ${spec.id}: ${diffPercent.toFixed(3)}% diff (${totalDiffPixels}/${totalPixels} px, limit ${MAX_DIFF_PERCENT}%)`,
      );
      if (diffPercent > MAX_DIFF_PERCENT) {
        hasFailure = true;
      }
    }
  } finally {
    await browser.close();
    refServer.server.close();
    appServer.server.close();
  }

  if (hasFailure) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
