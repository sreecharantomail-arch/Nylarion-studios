import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { chromium } from 'playwright';

const chromeExe = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
if (!fs.existsSync(chromeExe)) {
  console.error('Chrome executable not found at', chromeExe);
  process.exit(1);
}

const outDir = path.join(process.cwd(), 'docs', 'previews');
fs.mkdirSync(outDir, { recursive: true });

const tmpDbPath = path.join(os.tmpdir(), `nylarion-preview-${Date.now()}.db`);
const salt = crypto.randomBytes(16).toString('hex');
const derived = crypto.scryptSync(`Preview_${Date.now()}_!9z`, salt, 64).toString('hex');
process.env.SQLITE_PATH = tmpDbPath;
process.env.ADMIN_USERNAME = 'admin';
process.env.SESSION_SECRET = 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789';
process.env.ADMIN_PASSWORD_HASH = `scrypt$${salt}$${derived}`;

const { createApp } = await import('../server/app.js');
const { closeDb } = await import('../server/db/database.js');

const app = createApp();
let server;
let browser;

try {
  const baseUrl = await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve(`http://127.0.0.1:${addr.port}`);
    });
  });

  browser = await chromium.launch({
    executablePath: chromeExe,
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
    ],
  });

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const consoleErrors = [];
  const consoleWarnings = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
    if (msg.type() === 'warning' && msg.text().toLowerCase().includes('shader')) {
      consoleWarnings.push(msg.text());
    }
  });

  // Track network loads of all forest, open-world & castle GLBs to ensure every model arrives cleanly
  const glbStatuses = new Map();
  page.on('response', (res) => {
    const u = res.url();
    if (u.includes('/models/')) {
      glbStatuses.set(path.basename(u), res.status());
    }
  });

  await page.goto(`${baseUrl}/universe`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('text=20 Bones Active', { timeout: 25000 });
  // Allow progressive 28 GLB batches & initial shadows to settle
  await page.waitForTimeout(7000);

  const captures = [
    { button: /Ch\. I\b/i, expectText: 'Forest Entrance', file: 'area_1_forest_entrance.png', waitMs: 2200 },
    { button: /Ch\. II\b/i, expectText: 'Ancient Forest', file: 'area_2_ancient_forest.png', waitMs: 3200 },
    { button: /Ch\. III\b/i, expectText: 'Waterfall Sanctuary', file: 'area_3_waterfall_sanctuary.png', waitMs: 3200 },
    { button: /Ch\. IV\b/i, expectText: 'Flower Valley', file: 'area_4_flower_valley.png', waitMs: 3200 },
    { button: /Ch\. V\b/i, expectText: 'Legendary Trail', file: 'area_5_legendary_trail.png', waitMs: 3200 },
    { button: /Ch\. VI\b/i, expectText: 'Royal Citadel', file: 'area_6_royal_citadel.png', waitMs: 5800 },
    { button: /Ch\. VII\b/i, expectText: 'Forgotten Keep', file: 'area_7_forgotten_keep.png', waitMs: 5800 },
  ];

  for (const cap of captures) {
    await page.getByRole('button', { name: cap.button }).click();
    await page.waitForSelector(`h1:has-text("${cap.expectText}")`, { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(cap.waitMs);
    await page.screenshot({ path: path.join(outDir, cap.file), timeout: 60000, animations: 'disabled' });
    console.log('Captured', cap.file);
  }

  // Also test interactive Waterfall waystone & Gallop framing in Area 3/4
  await page.getByRole('button', { name: /Ch\. III\b/i }).click();
  await page.waitForTimeout(1600);
  await page.getByRole('button', { name: 'Trot' }).click();
  await page.waitForTimeout(1400);
  await page.screenshot({ path: path.join(outDir, 'horse_water_trot_detail.png'), timeout: 60000, animations: 'disabled' });

  const failedGlbs = [...glbStatuses.entries()].filter(([, s]) => s >= 400);
  console.log(`GLB responses logged: ${glbStatuses.size}, failures: ${failedGlbs.length}`);
  console.log('Console errors:', consoleErrors);
  console.log('Shader warnings:', consoleWarnings);

  if (failedGlbs.length > 0 || consoleErrors.length > 0) {
    process.exitCode = 1;
  }
} finally {
  await browser?.close();
  server?.closeAllConnections?.();
  await new Promise((resolve) => server?.close(resolve));
  closeDb();
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      fs.unlinkSync(`${tmpDbPath}${suffix}`);
    } catch {
      // ignore
    }
  }
}

