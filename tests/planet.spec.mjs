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
  await page.waitForSelector('[data-horse-bones="20"]', { timeout: 30000 });
  assert.equal(
    await page.locator('#spherical-steed-rig-panel').count(),
    0,
    'Spherical Steed Rig panel must stay closed by default until opened from header'
  );
  const steedBeforeSound = await page.evaluate(() => {
    const steedBtn = document.querySelector('header button[aria-controls="spherical-steed-rig-panel"]');
    const soundBtn = document.querySelector('header button[aria-label*="studio audio"]');
    if (!steedBtn || !soundBtn) return false;
    return steedBtn.getBoundingClientRect().right <= soundBtn.getBoundingClientRect().x;
  });
  assert.equal(steedBeforeSound, true, 'Spherical Steed Rig toggle must sit in front of Sound On/Off button');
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

  // Verify Stage 1 dynamic atmosphere, header Spherical Steed Rig toggle, solar presets, weather & audio
  const atmosBadge = page.locator('[data-testid="planet-atmos-badge"]');
  await atmosBadge.waitFor({ state: 'visible', timeout: 5000 });

  await page.getByRole('button', { name: 'Open spherical steed rig' }).click();
  await page.waitForSelector('text=20 Bones Active', { timeout: 6000 });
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
  await page.getByRole('button', { name: 'Close spherical steed rig' }).click();
  assert.equal(await page.locator('#spherical-steed-rig-panel').count(), 0);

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

  await page.getByRole('button', { name: 'Open spherical steed rig' }).click();
  await page.getByRole('button', { name: 'Atmosphere and weather controls' }).click();
  await page.getByText('Living Ecosystem').waitFor({ timeout: 5000 });
  await page.getByRole('button', { name: 'Atmosphere and weather controls' }).click();
  await page.getByRole('button', { name: 'Close spherical steed rig' }).click();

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

  // Stage 3D Regression: Dismount on-foot explorer on open Royal Meadow, run/jump, whistle follow, care treat, and remount
  await page.getByRole('button', { name: /Emerald Forest & Royal Lands/i }).first().click();
  await page.waitForFunction(() => Boolean(window.__NYLARION_PLANET_DEBUG__?.explorerReady), null, {
    polling: 150,
    timeout: 25000,
  });
  await page.getByRole('button', { name: /Ride Planet/i }).click();
  await page.waitForSelector('[data-testid="explore-overlay"]', { timeout: 10000 });

  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => window.__NYLARION_PLANET_DEBUG__?.mounted === false, null, {
    polling: 120,
    timeout: 15000,
  });
  const dismountDbg = await page.evaluate(() => window.__NYLARION_PLANET_DEBUG__);
  assert.ok(dismountDbg.horseToPlayerDistM >= 0.8 && dismountDbg.horseToPlayerDistM <= 3.5);

  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => (window.__NYLARION_PLANET_DEBUG__?.horseToPlayerDistM || 0) >= 4.2, null, {
    polling: 150,
    timeout: 35000,
  });
  await page.keyboard.up('KeyW');
  await page.keyboard.up('ShiftLeft');

  await page.keyboard.press('Space');
  await page.waitForFunction(() => (window.__NYLARION_PLANET_DEBUG__?.playerAirOffset || 0) > 0.05, null, {
    polling: 50,
    timeout: 15000,
  });
  await page.waitForFunction(() => (window.__NYLARION_PLANET_DEBUG__?.playerAirOffset || 0) === 0, null, {
    polling: 100,
    timeout: 15000,
  });

  await page.keyboard.press('KeyV');
  await page.waitForFunction(() => Boolean(window.__NYLARION_PLANET_DEBUG__?.horseFollowActive), null, {
    polling: 120,
    timeout: 15000,
  });
  await page.waitForFunction(
    () => {
      const d = window.__NYLARION_PLANET_DEBUG__;
      return Boolean(d && !d.horseFollowActive && d.horseToPlayerDistM <= 4.0);
    },
    null,
    { polling: 200, timeout: 65000 }
  );

  await page.keyboard.press('KeyF');
  await page.waitForFunction(() => (window.__NYLARION_PLANET_DEBUG__?.treatCount || 0) >= 1, null, {
    polling: 120,
    timeout: 15000,
  });

  const preRemountHorse = await page.evaluate(() => window.__NYLARION_PLANET_DEBUG__.horsePosM);
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => window.__NYLARION_PLANET_DEBUG__?.mounted === true, null, {
    polling: 120,
    timeout: 15000,
  });
  const postRemountHorse = await page.evaluate(() => window.__NYLARION_PLANET_DEBUG__.horsePosM);
  const remountDelta = Math.hypot(
    postRemountHorse[0] - preRemountHorse[0],
    postRemountHorse[1] - preRemountHorse[1],
    postRemountHorse[2] - preRemountHorse[2]
  );
  assert.ok(remountDelta < 0.5, `Remount shifted horse unexpectedly: ${remountDelta}m`);
  await page.getByRole('button', { name: /Exit Explore/i }).click();

  // Stage 4, 5 & 6 Regression Checks: Royal Citadel, Forgotten Keep Crypt, Discovery & World Atlas
  await page.evaluate(() => window.__NYLARION_PLANET_ACTIONS__.placeOnFootAtCompound('royal', -25.0, 0.0, 0.0, 0));
  await page.waitForFunction(
    () => window.__NYLARION_PLANET_DEBUG__?.nearbyInteractableId === 'gate_royal_outer',
    null,
    { polling: 100, timeout: 15000 }
  );
  await page.keyboard.press('KeyR');
  await page.waitForFunction(() => Boolean(window.__NYLARION_PLANET_DEBUG__?.gateStates?.gate_royal_outer), null, {
    polling: 100,
    timeout: 12000,
  });

  await page.evaluate(() => window.__NYLARION_PLANET_ACTIONS__.placeOnFootAtCompound('royal', 22.0, -14.0, 4.85, 180));
  await page.waitForFunction(() => window.__NYLARION_PLANET_DEBUG__?.roomId === 'royal_library', null, {
    polling: 100,
    timeout: 12000,
  });

  // Verify continuous Royal North Stair climb & East Gardens Overlook Balcony access
  await page.evaluate(() => window.__NYLARION_PLANET_ACTIONS__.placeOnFootAtCompound('royal', 30.8, -5.6, 0.55, 0));
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => (window.__NYLARION_PLANET_DEBUG__?.elevationM || 0) >= 47.0, null, {
    polling: 120,
    timeout: 45000,
  });
  await page.keyboard.up('KeyW');

  await page.evaluate(() => window.__NYLARION_PLANET_ACTIONS__.placeOnFootAtCompound('royal', 38.2, 0.0, 4.85, 0));
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => window.__NYLARION_PLANET_DEBUG__?.roomId === 'royal_east_balcony', null, {
    polling: 120,
    timeout: 25000,
  });
  await page.keyboard.up('KeyW');

  // Verify Forgotten Keep approach ramp + raised portcullis transition seamlessly onto ~68m keep_courtyard
  await page.evaluate(() => window.__NYLARION_PLANET_ACTIONS__.placeOnFootAtCompound('keep', -26.0, 0.0, -0.7, 0));
  await page.waitForFunction(() => window.__NYLARION_PLANET_DEBUG__?.nearbyInteractableId === 'gate_keep_outer', null, {
    polling: 100,
    timeout: 15000,
  });
  await page.keyboard.press('KeyR');
  await page.waitForFunction(() => Boolean(window.__NYLARION_PLANET_DEBUG__?.gateStates?.gate_keep_outer), null, {
    polling: 100,
    timeout: 12000,
  });
  await page.keyboard.down('KeyW');
  await page.waitForFunction(
    () =>
      window.__NYLARION_PLANET_DEBUG__?.roomId === 'keep_courtyard' &&
      (window.__NYLARION_PLANET_DEBUG__?.elevationM || 0) >= 67.5,
    null,
    { polling: 120, timeout: 50000 }
  );
  await page.keyboard.up('KeyW');

  await page.evaluate(() => window.__NYLARION_PLANET_ACTIONS__.placeOnFootAtCompound('keep', 24.0, -2.0, -5.2, 180));
  await page.waitForFunction(
    () =>
      window.__NYLARION_PLANET_DEBUG__?.roomId === 'keep_crypt' &&
      (window.__NYLARION_PLANET_DEBUG__?.elevationM || 99) < 64.5,
    null,
    { polling: 100, timeout: 15000 }
  );

  // Verify climbing out of Forgotten Keep Subterranean Escape Tunnel onto East Ravine Overlook (~68m)
  await page.evaluate(() => window.__NYLARION_PLANET_ACTIONS__.placeOnFootAtCompound('keep', 45.8, 18.2, -2.85, 0));
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => window.__NYLARION_PLANET_DEBUG__?.roomId === 'keep_ravine_overlook', null, {
    polling: 120,
    timeout: 55000,
  });
  await page.keyboard.up('KeyW');

  await page.evaluate(() => window.__NYLARION_PLANET_ACTIONS__.placeOnFootAtGeo(11.45, -2.55));
  await page.waitForFunction(
    () => window.__NYLARION_PLANET_DEBUG__?.discoveredIds?.includes('emerald_mossglen_shrine'),
    null,
    { polling: 100, timeout: 15000 }
  );

  await page.keyboard.press('KeyJ');
  await page.waitForSelector('[data-testid="world-atlas-modal"]', { timeout: 8000 });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('[data-testid="world-atlas-modal"]'), null, {
    timeout: 6000,
  });
  await page.getByRole('button', { name: /Exit Explore/i }).click();

  // Verify back navigation to completed Forest & Citadels realm preserves existing horse
  await page.getByRole('link', { name: 'Forest & Citadels', exact: true }).click();
  await page.waitForURL('**/universe');
  await page.waitForSelector('[data-horse-bones="20"]', { timeout: 25000 });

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

