import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const chromeExe = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
if (!fs.existsSync(chromeExe)) {
  console.error('Chrome executable not found at', chromeExe);
  process.exit(1);
}

const tmpDbPath = path.join(os.tmpdir(), `nylarion-planet-prev-${Date.now()}.db`);
process.env.SQLITE_PATH = tmpDbPath;
process.env.ADMIN_USERNAME = 'admin';
process.env.SESSION_SECRET = 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789';

const { createApp } = await import('../server/app.js');
const { closeDb } = await import('../server/db/database.js');

const outDir = path.join(process.cwd(), 'docs', 'previews');
fs.mkdirSync(outDir, { recursive: true });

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

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();

  const errors = [];
  const shaderWarnings = [];
  const glbRequests = [];

  page.on('console', (msg) => {
    const txt = msg.text();
    if (msg.type() === 'error') errors.push(txt);
    if (txt.includes('Shader Error') || txt.includes('THREE.WebGLProgram')) shaderWarnings.push(txt);
  });
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('response', (res) => {
    if (res.url().includes('.glb')) glbRequests.push({ url: res.url(), status: res.status() });
  });

  await page.goto(`${baseUrl}/planet`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('text=20 Bones Active', { timeout: 30000 });
  await page.waitForTimeout(5500);

  const views = [
    ['Orbit Globe', 'planet_orbit_globe.png', true],
    ['Emerald Forest', 'planet_1_forest_royal.png', false],
    ['Golden Dune Expanse', 'planet_2_desert_dunes.png', false],
    ['Frostcrown', 'planet_3_frozen_glacier.png', false],
    ['Sapphire Ocean', 'planet_4_sapphire_ocean.png', false],
    ['Highland Peaks', 'planet_5_mountain_caverns.png', false],
  ];

  for (const [label, fn, isOrbit] of views) {
    if (isOrbit) {
      await page.getByRole('button', { name: 'Orbit Globe' }).first().click();
      await page.waitForTimeout(3500);
    } else {
      if (label === 'Emerald Forest') {
        const surfaceBtn = page.getByRole('button', { name: 'Surface View' }).first();
        if ((await surfaceBtn.count()) > 0) await surfaceBtn.click();
      }
      await page.getByRole('button', { name: new RegExp(label, 'i') }).first().click();
      await page.waitForTimeout(3800);
    }
    await page.screenshot({ path: path.join(outDir, fn), timeout: 60000, animations: 'disabled' });
    console.log('Captured', fn);
  }

  const failedGlbs = glbRequests.filter((r) => r.status >= 400);
  console.log(`Planet GLB responses: ${glbRequests.length}, failures: ${failedGlbs.length}`);
  console.log('Console errors:', errors);
  console.log('Shader warnings:', shaderWarnings);
  if (failedGlbs.length > 0 || errors.length > 0 || shaderWarnings.length > 0) {
    process.exitCode = 1;
  }
} catch (err) {
  console.error('Capture script failed:', err);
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

