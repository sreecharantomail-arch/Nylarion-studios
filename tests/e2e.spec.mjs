import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const chromeExe = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
if (!fs.existsSync(chromeExe)) {
  console.error('Chrome executable not found at', chromeExe);
  process.exit(1);
}

const tmpDbPath = path.join(os.tmpdir(), `nylarion-e2e-${Date.now()}.db`);
const e2eAdminPass = `E2EAdmin_${Date.now()}_!9z`;
const salt = crypto.randomBytes(16).toString('hex');
const derived = crypto.scryptSync(e2eAdminPass, salt, 64).toString('hex');

process.env.SQLITE_PATH = tmpDbPath;
process.env.ADMIN_USERNAME = 'admin';
process.env.SESSION_SECRET = 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789';
process.env.ADMIN_PASSWORD_HASH = `scrypt$${salt}$${derived}`;

const { createApp } = await import('../server/app.js');
const { closeDb } = await import('../server/db/database.js');

const app = createApp();
let server;
let baseUrl;
let browser;

try {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  // Verify dist bundle never contains server secrets
  const distAssetsDir = path.join(process.cwd(), 'dist', 'assets');
  for (const file of fs.readdirSync(distAssetsDir)) {
    if (file.endsWith('.js')) {
      const js = fs.readFileSync(path.join(distAssetsDir, file), 'utf8');
      assert.ok(!js.includes('OPENAI_API_KEY'), `Secret leak in bundle ${file}`);
      assert.ok(!js.includes('ADMIN_PASSWORD_HASH'), `Hash leak in bundle ${file}`);
    }
  }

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

  const consoleErrors = [];
  const pageErrors = [];

  const context = await browser.newContext({ viewport: { width: 1366, height: 840 } });
  const page = await context.newPage();

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`${page.url()}: ${msg.text()}`);
  });
  page.on('pageerror', (err) => {
    pageErrors.push(`${page.url()}: ${err.message}`);
  });

  // 1. Check all routes load cleanly
  const routes = [
    '/',
    '/universe',
    '/games',
    '/games/hidzy',
    '/games/equinox',
    '/games/nemesis',
    '/about',
    '/journal',
    '/technology',
    '/process',
    '/launch-center',
    '/community',
    '/idea-forge',
    '/contact',
    '/privacy',
    '/terms',
  ];

  for (const r of routes) {
    await page.goto(`${baseUrl}${r}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1', { timeout: 8000 });
    const h1Count = await page.locator('h1').count();
    assert.ok(h1Count >= 1, `Route ${r} missing <h1>`);
  }

  // 2. Test 3D Universe, Header spacing, Header Skeletal Gait Mixer toggle & chapter transitions
  await page.goto(`${baseUrl}/universe`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-horse-bones="20"]', { timeout: 15000 });
  assert.equal(
    await page.locator('#skeletal-gait-mixer-panel').count(),
    0,
    'Skeletal Gait Mixer must stay closed by default until opened from header'
  );

  // Verify header layout: logo at left end with gap before Universe, single-line nav/buttons, Gait button before Sound
  const headerMetrics = await page.evaluate(() => {
    const logo = document.querySelector('header a[href="/"]');
    const universeLink = document.querySelector('header nav a[href="/universe"]');
    const gaitBtn = document.querySelector('header button[aria-controls="skeletal-gait-mixer-panel"]');
    const soundBtn = document.querySelector('header button[aria-label*="studio audio"]');
    const navLinks = [...document.querySelectorAll('header nav a')];
    return {
      logoRect: logo?.getBoundingClientRect().toJSON(),
      universeRect: universeLink?.getBoundingClientRect().toJSON(),
      gaitRect: gaitBtn?.getBoundingClientRect().toJSON(),
      soundRect: soundBtn?.getBoundingClientRect().toJSON(),
      maxNavHeight: Math.max(...navLinks.map((el) => el.getBoundingClientRect().height)),
      docOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
  });
  assert.ok(headerMetrics.logoRect && headerMetrics.logoRect.x <= 40, 'Logo must sit at left end of header');
  assert.ok(
    headerMetrics.universeRect.x - (headerMetrics.logoRect.x + headerMetrics.logoRect.width) >= 18,
    'Expected clear gap between logo and Universe link'
  );
  assert.ok(
    headerMetrics.gaitRect &&
      headerMetrics.soundRect &&
      headerMetrics.gaitRect.x + headerMetrics.gaitRect.width <= headerMetrics.soundRect.x,
    'Gait Mixer button must sit in front (left) of Sound On/Off button'
  );
  assert.ok(headerMetrics.maxNavHeight <= 36, 'Header nav links must remain single-line');
  assert.equal(headerMetrics.docOverflow, false, 'Header must not cause horizontal overflow');

  await page.getByRole('button', { name: 'Open skeletal gait mixer' }).click();
  await page.waitForSelector('text=20 Bones Active', { timeout: 8000 });
  await page.getByRole('button', { name: /Ch\. III/i }).click();
  await page.getByRole('button', { name: 'Gallop' }).click();
  await page.getByRole('button', { name: 'Trot' }).click();
  await page.getByRole('button', { name: 'Walk' }).click();
  await page.getByRole('button', { name: 'Close skeletal gait mixer' }).click();
  assert.equal(await page.locator('#skeletal-gait-mixer-panel').count(), 0);

  // Audio starts muted by default and toggles cleanly
  const muteBtn = page.getByRole('button', { name: /Unmute studio audio/i });
  assert.equal(await muteBtn.count(), 1);
  await muteBtn.click();
  await page.waitForSelector('button[aria-label="Mute studio audio"]');

  // 3. Test Nylarion AI Studio Guide drawer + visible streaming text + navigation
  await page.getByRole('button', { name: /Open Nylarion AI Studio Guide/i }).click();
  const guideInput = page.getByLabel('Ask Nylarion AI Studio Guide');
  await guideInput.fill('Tell me about HIDZY');
  await page.getByRole('button', { name: 'Send message' }).click();
  await page.waitForSelector('text=/Godot 4\\.7\\.2/i', { timeout: 8000 });
  await page.getByRole('button', { name: /Open HIDZY/i }).click();
  await page.waitForURL('**/games/hidzy');

  // 4. Test Idea Forge AI
  await page.goto(`${baseUrl}/idea-forge`, { waitUntil: 'networkidle' });
  await page.getByPlaceholder(/guardian white steed/i).fill('A forgotten sapphire citadel above midnight mist');
  await page.getByRole('button', { name: 'Forge Concept' }).click();
  await page.waitForSelector('text=Core Premise', { timeout: 8000 });

  // 5. Test Contact form submission
  await page.goto(`${baseUrl}/contact`, { waitUntil: 'networkidle' });
  await page.getByPlaceholder('Full name or studio').fill('Playwright Verifier');
  await page.getByPlaceholder('you@domain.com').fill('e2e@example.com');
  await page.getByPlaceholder('Brief subject line').fill('E2E Test Inquiry');
  await page.getByPlaceholder(/Share details/i).fill('Checking end-to-end contact submission workflow.');
  await page.getByRole('button', { name: 'Send Message' }).click();
  await page.waitForSelector('text=/logged for Nylarion Studios/i', { timeout: 8000 });

  // 6. Test Admin login & dashboard
  await page.goto(`${baseUrl}/admin`, { waitUntil: 'networkidle' });
  await page.locator('input[type="password"]').fill(e2eAdminPass);
  await page.getByRole('button', { name: 'Sign In Securely' }).click();
  await page.waitForSelector('text=Studio Admin Dashboard', { timeout: 8000 });
  await page.waitForSelector('text=Top Visited Routes');

  // 7. Mobile viewport responsiveness check
  const mobilePage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  mobilePage.on('pageerror', (err) => pageErrors.push(`mobile: ${err.message}`));
  await mobilePage.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
  const overflowX = await mobilePage.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 2
  );
  assert.equal(overflowX, false, 'Mobile home page must not horizontally overflow');
  await mobilePage.getByRole('button', { name: 'Open menu' }).click();
  await mobilePage.waitForSelector('text=Open Nylarion AI Guide');

  assert.deepEqual(pageErrors, [], `Uncaught page errors: ${pageErrors.join(' | ')}`);
  assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join(' | ')}`);

  console.log('ALL PLAYWRIGHT E2E VERIFICATIONS PASSED (Desktop + Mobile, 16 routes, 3D Rigged Horse, AI, Contact, Admin).');
} finally {
  await browser?.close();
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
