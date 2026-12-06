import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const chromeExe = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
if (!fs.existsSync(chromeExe)) {
  console.error('Chrome executable not found at', chromeExe);
  process.exit(1);
}

const tmpDbPath = path.join(os.tmpdir(), `nylarion-explore-e2e-${Date.now()}.db`);
process.env.SQLITE_PATH = tmpDbPath;
process.env.ADMIN_USERNAME = 'admin';
process.env.SESSION_SECRET = 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789';

const previewsDir = path.join(process.cwd(), 'docs', 'previews');
fs.mkdirSync(previewsDir, { recursive: true });

const { createApp } = await import('../server/app.js');
const { closeDb } = await import('../server/db/database.js');

const app = createApp();
let server;
let browser;

async function readExploreTelemetry(page) {
  return page.evaluate(() => {
    const overlay = document.querySelector('[data-testid="explore-overlay"]');
    if (!overlay) return null;
    const text = overlay.textContent || '';
    const kmhMatch = text.match(/(\d+)\s*km\/h/i);
    const areaMatch = text.match(/Player Riding Mode\s*·\s*([A-Za-z\s']+)/i);
    return {
      text,
      speedKmh: kmhMatch ? Number(kmhMatch[1]) : 0,
      areaName: areaMatch ? areaMatch[1].trim() : '',
    };
  });
}

try {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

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

  // 1. Desktop Explore Mode interactive verification
  const desktopCtx = await browser.newContext({ viewport: { width: 1366, height: 840 } });
  const page = await desktopCtx.newPage();

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`desktop: ${msg.text()}`);
  });
  page.on('pageerror', (err) => {
    pageErrors.push(`desktop: ${err.message}`);
  });

  await page.goto(`${baseUrl}/universe`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-horse-bones="20"]', { timeout: 25000 });
  // Allow staggered Poly Haven forest GLB batches & initial shaders to settle on SwiftShader
  await page.waitForTimeout(3000);

  // Enter Explore Mode
  await page.getByRole('button', { name: 'Explore Mode' }).click();
  await page.waitForSelector('[data-testid="explore-overlay"]', { timeout: 6000 });

  const initialTelemetry = await readExploreTelemetry(page);
  assert.ok(initialTelemetry?.text.includes('IDLE'), `Expected IDLE initially, got: ${initialTelemetry?.text}`);

  // Turn left (A) and right (D) while stationary
  await page.keyboard.down('KeyA');
  await page.waitForFunction(
    () => (document.querySelector('[data-testid="explore-overlay"]')?.textContent || '').includes('TURNLEFT'),
    null,
    { polling: 100, timeout: 20000 }
  );
  await page.keyboard.up('KeyA');

  await page.keyboard.down('KeyD');
  await page.waitForFunction(
    () => (document.querySelector('[data-testid="explore-overlay"]')?.textContent || '').includes('TURNRIGHT'),
    null,
    { polling: 100, timeout: 20000 }
  );
  await page.keyboard.up('KeyD');

  // Forward acceleration (W -> Walk / Trot)
  await page.keyboard.down('KeyW');
  await page.waitForFunction(
    () => {
      const txt = document.querySelector('[data-testid="explore-overlay"]')?.textContent || '';
      const m = txt.match(/(\d+)\s*km\/h/i);
      return (txt.includes('TROT') || txt.includes('WALK')) && m && Number(m[1]) >= 8;
    },
    null,
    { polling: 100, timeout: 20000 }
  );

  // Sprint with Shift + W -> Gallop (>= 28 km/h)
  await page.keyboard.down('ShiftLeft');
  await page.waitForFunction(
    () => {
      const txt = document.querySelector('[data-testid="explore-overlay"]')?.textContent || '';
      const m = txt.match(/(\d+)\s*km\/h/i);
      return txt.includes('GALLOP') && m && Number(m[1]) >= 28;
    },
    null,
    { polling: 100, timeout: 20000 }
  );

  // Trigger Jump with Space while moving, capture desktop action screenshot cleanly
  await page.keyboard.press('Space');
  await page.waitForFunction(
    () => (document.querySelector('[data-testid="explore-overlay"]')?.textContent || '').includes('JUMP'),
    null,
    { polling: 100, timeout: 20000 }
  );
  await page.screenshot({ path: path.join(previewsDir, 'explore_desktop.png'), timeout: 60000, animations: 'disabled' });

  // Release forward keys cleanly and allow landing completion
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.up('KeyW');
  await page.waitForFunction(
    () => {
      const txt = document.querySelector('[data-testid="explore-overlay"]')?.textContent || '';
      return txt.includes('IDLE') || txt.includes('LAND') || txt.includes('0 km/h');
    },
    null,
    { polling: 100, timeout: 20000 }
  );

  // Test braking / reverse (S)
  await page.keyboard.down('KeyW');
  await page.waitForFunction(
    () => {
      const txt = document.querySelector('[data-testid="explore-overlay"]')?.textContent || '';
      const m = txt.match(/(\d+)\s*km\/h/i);
      return m && Number(m[1]) >= 10;
    },
    null,
    { polling: 100, timeout: 20000 }
  );
  await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(1600);
  await page.keyboard.up('KeyS');

  // Test mouse-drag camera rotation + wheel zoom on WebGL canvas
  const canvasBox = await page.locator('canvas').first().boundingBox();
  assert.ok(canvasBox && canvasBox.width > 300, 'Canvas bounding box missing');
  const cx = canvasBox.x + canvasBox.width * 0.5;
  const cy = canvasBox.y + canvasBox.height * 0.5;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 110, cy - 35, { steps: 6 });
  await page.mouse.up();
  await page.mouse.wheel(0, 180);

  // Test sustained diagonal gallop against side forest collision perimeter without errors
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(450);
  await page.keyboard.up('KeyD');
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1600);
  await page.keyboard.up('KeyW');
  await page.keyboard.up('ShiftLeft');
  const postCollisionTelemetry = await readExploreTelemetry(page);
  assert.ok(
    postCollisionTelemetry && Number.isFinite(postCollisionTelemetry.speedKmh),
    'Invalid telemetry after collision test'
  );

  // Test Exit Explore Mode & mutual exclusivity with Guided Realm Tour
  await page.getByRole('button', { name: 'Exit Explore Mode' }).click();
  await page.waitForFunction(
    () => !document.querySelector('[data-testid="explore-overlay"]'),
    null,
    { timeout: 4000 }
  );
  await page.getByRole('button', { name: 'Guided Realm Tour' }).click();
  await page.waitForSelector('button:has-text("Pause Tour")', { timeout: 4000 });

  // Re-enter Explore Mode (disables Guided Tour) and exit via Escape key
  await page.getByRole('button', { name: 'Explore Mode' }).click();
  await page.waitForSelector('[data-testid="explore-overlay"]', { timeout: 4000 });
  await page.keyboard.press('Escape');
  await page.waitForFunction(
    () => !document.querySelector('[data-testid="explore-overlay"]'),
    null,
    { timeout: 4000 }
  );

  await desktopCtx.close();

  // 2. Mobile Touchscreen Landscape-Only Verification (Portrait 390x844 blocked -> Landscape 844x390 playable)
  const mobileCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const mPage = await mobileCtx.newPage();

  mPage.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`mobile: ${msg.text()}`);
  });
  mPage.on('pageerror', (err) => {
    pageErrors.push(`mobile: ${err.message}`);
  });

  await mPage.goto(`${baseUrl}/universe`, { waitUntil: 'domcontentloaded' });
  await mPage.waitForSelector('[data-horse-bones="20"]', { timeout: 25000 });
  await mPage.waitForTimeout(1500);

  // Confirm Portrait (390x844) blocks gameplay with dedicated Rotate Your Device screen
  const rotateOverlay = mPage.locator('[data-testid="mobile-rotate-overlay"]');
  await rotateOverlay.waitFor({ state: 'visible', timeout: 5000 });
  const rotateText = await rotateOverlay.textContent();
  assert.ok(rotateText?.includes('ROTATE YOUR DEVICE TO ENTER NYLARION'), 'Missing primary rotate headline');
  assert.ok(rotateText?.includes('Turn your phone horizontally to begin your adventure.'), 'Missing rotate instruction');
  assert.equal(await mPage.locator('[data-testid="explore-overlay"]').count(), 0, 'Explore controls must not activate in portrait');

  // Rotate to Landscape (844x390) -> automatically dismiss overlay and enable gameplay
  await mPage.setViewportSize({ width: 844, height: 390 });
  await rotateOverlay.waitFor({ state: 'detached', timeout: 5000 });
  await mPage.waitForTimeout(500);

  await mPage.getByRole('button', { name: 'Explore Mode' }).click();
  await mPage.waitForSelector('[data-testid="explore-overlay"]', { timeout: 6000 });

  const mobileOverflowX = await mPage.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 2
  );
  assert.equal(mobileOverflowX, false, 'Mobile Landscape Explore Mode must not horizontally overflow');

  const joyLocator = mPage.getByRole('application', { name: 'Virtual movement joystick' });
  await joyLocator.waitFor({ state: 'visible', timeout: 5000 });
  const sprintBtn = mPage.getByRole('button', { name: 'Sprint horse' });
  const jumpBtn = mPage.getByRole('button', { name: 'Jump horse' });
  assert.equal(await sprintBtn.isVisible(), true);
  assert.equal(await jumpBtn.isVisible(), true);

  // Verify left/right placement in landscape viewport
  const joyBox = await joyLocator.boundingBox();
  const sprintBox = await sprintBtn.boundingBox();
  const jumpBox = await jumpBtn.boundingBox();
  assert.ok(joyBox && sprintBox && jumpBox, 'Touch controls bounding box missing');
  assert.ok(joyBox.x < 422, 'Joystick must be positioned on left half of landscape screen');
  assert.ok(sprintBox.x > 422 && jumpBox.x > 422, 'Gallop & Jump buttons must be on right half');

  // Toggle sprint on mobile and drag virtual joystick forward
  await sprintBtn.click();
  const jx = joyBox.x + joyBox.width / 2;
  const jy = joyBox.y + joyBox.height / 2;
  await mPage.mouse.move(jx, jy);
  await mPage.mouse.down();
  await mPage.mouse.move(jx + 12, jy - 40, { steps: 5 });

  await mPage.waitForFunction(
    () => {
      const txt = document.querySelector('[data-testid="explore-overlay"]')?.textContent || '';
      const m = txt.match(/(\d+)\s*km\/h/i);
      return m && Number(m[1]) >= 15;
    },
    null,
    { polling: 100, timeout: 20000 }
  );

  // Capture mobile Landscape Explore Mode preview screenshot
  await mPage.screenshot({ path: path.join(previewsDir, 'explore_mobile.png'), timeout: 60000, animations: 'disabled' });

  // Trigger mobile Jump while riding
  await mPage.mouse.up();
  await jumpBtn.click();
  await mPage.waitForFunction(
    () => (document.querySelector('[data-testid="explore-overlay"]')?.textContent || '').includes('JUMP'),
    null,
    { polling: 100, timeout: 20000 }
  );

  // Verify rotating repeatedly back to Portrait -> Landscape suspends & resumes cleanly without breaking
  await mPage.setViewportSize({ width: 390, height: 844 });
  await rotateOverlay.waitFor({ state: 'visible', timeout: 5000 });
  assert.equal(await mPage.locator('[data-testid="explore-overlay"]').count(), 0, 'Explore HUD must suspend in portrait');
  await mPage.setViewportSize({ width: 844, height: 390 });
  await rotateOverlay.waitFor({ state: 'detached', timeout: 5000 });
  await mPage.waitForSelector('[data-testid="explore-overlay"]', { timeout: 6000 });

  await mobileCtx.close();

  assert.deepEqual(pageErrors, [], `Uncaught page errors: ${pageErrors.join(' | ')}`);
  assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join(' | ')}`);
  console.log('ALL EXPLORE MODE E2E VERIFICATIONS PASSED (WASD, Sprint/Gallop, Jump/Land, Turn, Brake, Camera Drag/Zoom, Collision, Mutual Exclusion, Mobile Touch Joystick/Sprint/Jump).');
} finally {
  if (browser) await browser.close();
  if (server) {
    server.closeAllConnections?.();
    server.close();
  }
  closeDb();
  for (const suffix of ['', '-wal', '-shm']) {
    const f = `${tmpDbPath}${suffix}`;
    if (fs.existsSync(f)) {
      try {
        fs.unlinkSync(f);
      } catch {
        // ignore Windows cleanup lock
      }
    }
  }
}

