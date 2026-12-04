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

const tmpDbPath = path.join(os.tmpdir(), `nylarion-planet-test-${Date.now()}.db`);
process.env.SQLITE_PATH = tmpDbPath;
process.env.ADMIN_USERNAME = 'admin';
process.env.SESSION_SECRET = 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789';

const { createApp } = await import('../server/app.js');
const { closeDb } = await import('../server/db/database.js');

const app = createApp();
let server;
let browser;

try {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  browser = await chromium.launch({
    executablePath: chromeExe,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });

  const consoleErrors = [];
  const pageErrors = [];

  const ctx = await browser.newContext({ viewport: { width: 1366, height: 840 } });
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  page.on('pageerror', (e) => pageErrors.push(e.message));

  await page.goto(`${baseUrl}/planet`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('text=20 Bones Active', { timeout: 30000 });
  await page.waitForTimeout(3000);

  // Switch all 5 continent buttons (including Frostcrown Bipolar Crowns) and verify orbital toggle
  await page.getByRole('button', { name: /Golden Dune Expanse/i }).click();
  await page.waitForSelector('text=II · SUNLIT EXANSE', { timeout: 6000 });
  await page.getByRole('button', { name: /Frostcrown/i }).click();
  await page.waitForSelector('text=III · BIPOLAR CROWNS', { timeout: 6000 });
  await page.getByRole('button', { name: /Sapphire Ocean/i }).click();
  await page.waitForSelector('text=IV · CORAL ARCHIPELAGO', { timeout: 6000 });
  await page.getByRole('button', { name: /Highland Peaks/i }).click();
  await page.waitForSelector('text=V · CONTINENTAL DIVIDE', { timeout: 6000 });
  await page.getByRole('button', { name: 'Orbit Globe' }).first().click();
  await page.waitForSelector('text=ORBITAL PLANET VIEW', { timeout: 6000 });
  await page.getByRole('button', { name: 'Surface View' }).first().click();
  await page.waitForSelector('text=V · CONTINENTAL DIVIDE', { timeout: 6000 });

  // Verify Stage 1 dynamic atmosphere, solar day/night presets, regional weather & audio toggle
  const atmosBadge = page.locator('[data-testid="planet-atmos-badge"]');
  await atmosBadge.waitFor({ state: 'visible', timeout: 5000 });

  await page.getByRole('button', { name: 'Atmosphere and weather controls' }).click();
  await page.getByRole('button', { name: /^sunset$/i }).click();
  await page.waitForFunction(
    () => (window.__NYLARION_PLANET_DEBUG__?.timeLabel || '') === 'Sunset',
    null,
    { polling: 100, timeout: 20000 }
  );
  await page.getByRole('button', { name: /^night$/i }).click();
  await page.waitForFunction(
    () => (window.__NYLARION_PLANET_DEBUG__?.timeLabel || '') === 'Night',
    null,
    { polling: 100, timeout: 20000 }
  );
  await page.getByRole('button', { name: /^rain$/i }).click();
  await page.waitForFunction(
    () => window.__NYLARION_PLANET_DEBUG__?.weather === 'rain',
    null,
    { polling: 100, timeout: 20000 }
  );
  await page.getByRole('button', { name: /^storm$/i }).click();
  await page.waitForFunction(
    () => window.__NYLARION_PLANET_DEBUG__?.weather === 'storm',
    null,
    { polling: 100, timeout: 20000 }
  );
  await page.getByRole('button', { name: /^auto$/i }).nth(0).click();
  await page.getByRole('button', { name: /^auto$/i }).nth(1).click();
  await page.getByRole('button', { name: 'Atmosphere and weather controls' }).click();

  // Verify Web Audio unmute + re-mute cleanly with zero console errors
  await page.getByRole('button', { name: 'Unmute studio audio' }).click();
  await page.waitForTimeout(250);
  await page.getByRole('button', { name: 'Mute studio audio' }).click();

  // Enter spherical Ride Mode and verify WASD / Sprint / Gallop / Jump / Escape exit
  await page.getByRole('button', { name: /Ride Planet/i }).click();
  await page.waitForSelector('[data-testid="explore-overlay"]', { timeout: 8000 });

  await page.keyboard.down('KeyW');
  await page.keyboard.down('ShiftLeft');
  await page.waitForFunction(
    () => {
      const txt = document.querySelector('[data-testid="explore-overlay"]')?.textContent || '';
      const m = txt.match(/(\d+)\s*km\/h/i);
      return txt.includes('GALLOP') && m && Number(m[1]) >= 22;
    },
    null,
    { polling: 100, timeout: 25000 }
  );

  await page.keyboard.press('Space');
  await page.waitForFunction(
    () => (document.querySelector('[data-testid="explore-overlay"]')?.textContent || '').includes('JUMP'),
    null,
    { polling: 100, timeout: 20000 }
  );
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.up('KeyW');

  await page.keyboard.press('Escape');
  await page.waitForFunction(
    () => !document.querySelector('[data-testid="explore-overlay"]'),
    null,
    { timeout: 6000 }
  );

  // Stage 2: Verify Living World ecosystem telemetry, HUD indicator, and biome-specific wildlife spawning
  await page.waitForFunction(
    () => {
      const w = window.__NYLARION_PLANET_DEBUG__?.wildlife;
      return Boolean(w && w.activeCount >= 4 && Array.isArray(w.speciesActive) && w.speciesActive.length >= 3);
    },
    null,
    { polling: 150, timeout: 20000 }
  );

  await page.getByRole('button', { name: 'Atmosphere and weather controls' }).click();
  await page.getByText('Living Ecosystem').waitFor({ timeout: 5000 });
  await page.getByRole('button', { name: 'Atmosphere and weather controls' }).click();

  await page.getByRole('button', { name: /Sapphire Ocean/i }).first().click();
  await page.waitForFunction(
    () => {
      const w = window.__NYLARION_PLANET_DEBUG__?.wildlife;
      return Boolean(w?.speciesActive?.some((s) => s.startsWith('ocean_') || s.startsWith('coastal_')));
    },
    null,
    { polling: 150, timeout: 20000 }
  );

  await page.getByRole('button', { name: /Frostcrown/i }).first().click();
  await page.waitForFunction(
    () => {
      const w = window.__NYLARION_PLANET_DEBUG__?.wildlife;
      return Boolean(
        w?.speciesActive?.some((s) => s.startsWith('arctic_') || s.startsWith('polar_') || s.startsWith('snow_'))
      );
    },
    null,
    { polling: 150, timeout: 20000 }
  );

  // Verify back navigation to completed Forest & Citadels realm preserves existing horse
  await page.getByRole('link', { name: 'Forest & Citadels', exact: true }).click();
  await page.waitForURL('**/universe');
  await page.waitForSelector('text=20 Bones Active', { timeout: 25000 });

  assert.deepEqual(pageErrors, [], `Planet page errors: ${pageErrors.join(' | ')}`);
  assert.deepEqual(consoleErrors, [], `Planet console errors: ${consoleErrors.join(' | ')}`);
  console.log('ALL SPHERICAL PLANET VERIFICATIONS PASSED (5 Continents, Orbit Globe, Day/Night & Weather, Audio, Spherical Horse Physics, Living Ecosystem, Seamless Navigation).');
} catch (err) {
  console.error('PLANET TEST FAILED:', err);
  process.exitCode = 1;
} finally {
  await Promise.race([browser?.close(), new Promise((r) => setTimeout(r, 2500))]);
  server?.close();
  closeDb();
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      fs.unlinkSync(`${tmpDbPath}${suffix}`);
    } catch {
      // ignore
    }
  }
  process.exit(process.exitCode || 0);
}

