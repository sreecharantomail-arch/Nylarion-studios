import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDbPath = path.join(os.tmpdir(), `nylarion-load-${Date.now()}.db`);
process.env.SQLITE_PATH = tmpDbPath;
process.env.SESSION_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const { createApp } = await import('../server/app.js');
const { closeDb } = await import('../server/db/database.js');

const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, '127.0.0.1', () => resolve(s));
});
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

async function runWave(concurrency, totalRequests, endpoint) {
  const latencies = [];
  let ok = 0;
  let failed = 0;
  let idx = 0;

  const tStart = performance.now();
  async function worker() {
    while (true) {
      const current = idx++;
      if (current >= totalRequests) break;
      const reqStart = performance.now();
      try {
        const res = await fetch(`${baseUrl}${endpoint}`);
        await res.arrayBuffer();
        if (res.ok) ok++;
        else failed++;
      } catch {
        failed++;
      }
      latencies.push(performance.now() - reqStart);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const elapsedSec = (performance.now() - tStart) / 1000;
  latencies.sort((a, b) => a - b);
  const p50 = latencies[Math.floor(latencies.length * 0.5)] || 0;
  const p95 = latencies[Math.floor(latencies.length * 0.95)] || 0;
  const p99 = latencies[Math.floor(latencies.length * 0.99)] || 0;

  console.log(
    JSON.stringify({
      endpoint,
      concurrency,
      totalRequests,
      ok,
      failed,
      rps: Number((totalRequests / elapsedSec).toFixed(1)),
      p50Ms: Number(p50.toFixed(2)),
      p95Ms: Number(p95.toFixed(2)),
      p99Ms: Number(p99.toFixed(2)),
    })
  );
}

try {
  await runWave(50, 500, '/api/health');
  await runWave(100, 800, '/api/projects');
  await runWave(100, 600, '/');
  console.log(
    'Note: Local single-node benchmark only. Scaling toward 100,000 concurrent visitors requires multi-instance horizontal scaling, CDN edge caching, and external managed database/k6 cloud load verification.'
  );
} finally {
  await new Promise((resolve) => server.close(resolve));
  closeDb();
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      fs.unlinkSync(`${tmpDbPath}${suffix}`);
    } catch {
      // ignore
    }
  }
}

