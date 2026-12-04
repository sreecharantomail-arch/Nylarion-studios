import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const tmpDbPath = path.join(os.tmpdir(), `nylarion-test-${Date.now()}.db`);
const testAdminSecret = `TestPass_${Date.now()}_!9x`;
const salt = crypto.randomBytes(16).toString('hex');
const derived = crypto.scryptSync(testAdminSecret, salt, 64).toString('hex');

process.env.SQLITE_PATH = tmpDbPath;
process.env.ADMIN_USERNAME = 'admin';
process.env.SESSION_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.ADMIN_PASSWORD_HASH = `scrypt$${salt}$${derived}`;

const { createApp } = await import('../server/app.js');
const { closeDb } = await import('../server/db/database.js');

let server;
let baseUrl;

before(async () => {
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDb();
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      fs.unlinkSync(`${tmpDbPath}${suffix}`);
    } catch {
      // ignore
    }
  }
});

test('health and verified projects load cleanly', async () => {
  const hRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(hRes.status, 200);
  const health = await hRes.json();
  assert.equal(health.ok, true);
  assert.equal(health.knowledgeBaseLoaded, true);
  assert.equal(health.projectCount, 3);

  const pRes = await fetch(`${baseUrl}/api/projects`);
  assert.equal(pRes.status, 200);
  const { projects } = await pRes.json();
  assert.deepEqual(
    projects.map((p) => p.slug),
    ['hidzy', 'equinox', 'nemesis']
  );

  const dRes = await fetch(`${baseUrl}/api/projects/hidzy`);
  assert.equal(dRes.status, 200);
  const detail = await dRes.json();
  assert.equal(detail.project.title, 'HIDZY');
  assert.ok(detail.updates.length >= 1);

  const notFound = await fetch(`${baseUrl}/api/projects/does-not-exist`);
  assert.equal(notFound.status, 404);
});

test('security: never exposes .env or server source, blocks disallowed CORS', async () => {
  for (const sensitivePath of ['/.env', '/server.js', '/server/app.js', '/package.json']) {
    const res = await fetch(`${baseUrl}${sensitivePath}`);
    const body = await res.text();
    assert.ok(!body.includes('OPENAI_API_KEY'), `${sensitivePath} must never expose env keys`);
    assert.ok(!body.includes('createApp'), `${sensitivePath} must never expose server code`);
  }

  const corsRes = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: 'https://untrusted-origin.example' },
  });
  assert.equal(corsRes.status, 403);
});

test('forms validate inputs and store contact, newsletter & playtest entries', async () => {
  const badContact = await fetch(`${baseUrl}/api/contact`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'A', email: 'bad', subject: 'hi', message: 'short' }),
  });
  assert.equal(badContact.status, 400);

  const okContact = await fetch(`${baseUrl}/api/contact`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Studio Tester',
      email: 'tester@example.com',
      category: 'Partnership Inquiry',
      subject: 'Co-op demo discussion',
      message: 'We would love to discuss partnering on upcoming showcase tests.',
    }),
  });
  assert.equal(okContact.status, 201);

  const subRes = await fetch(`${baseUrl}/api/community/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'fan@example.com', interest: 'hidzy' }),
  });
  assert.equal(subRes.status, 201);

  const ptRes = await fetch(`${baseUrl}/api/community/playtest`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'BetaPlayer',
      email: 'beta@example.com',
      platform: 'Android',
      preferredGame: 'HIDZY',
      notes: 'Pixel device',
    }),
  });
  assert.equal(ptRes.status, 201);
});

test('AI Studio Guide SSE stream & Idea Forge return grounded structured responses', async () => {
  const guideRes = await fetch(`${baseUrl}/api/ai/guide/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'Tell me about HIDZY' }),
  });
  assert.equal(guideRes.status, 200);
  const sseText = await guideRes.text();
  assert.ok(sseText.includes('HIDZY'));
  assert.ok(sseText.includes('event: done'));

  const forgeRes = await fetch(`${baseUrl}/api/ai/forge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: 'Fantasy World',
      genre: 'Open-World Adventure',
      tone: 'Mythic',
      prompt: 'Sapphire citadel guarded by an armored white steed',
    }),
  });
  assert.equal(forgeRes.status, 200);
  const forgeJson = await forgeRes.json();
  assert.equal(forgeJson.aiGenerated, true);
  assert.ok(forgeJson.concept.title);
  assert.ok(Array.isArray(forgeJson.concept.coreMechanics));
});

test('Admin routes require auth + CSRF, support CRUD and validate file upload magic bytes', async () => {
  const unauth = await fetch(`${baseUrl}/api/admin/overview`);
  assert.equal(unauth.status, 401);

  const badLogin = await fetch(`${baseUrl}/api/admin/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'wrong-password' }),
  });
  assert.equal(badLogin.status, 401);

  const loginRes = await fetch(`${baseUrl}/api/admin/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: testAdminSecret }),
  });
  assert.equal(loginRes.status, 200);
  const cookieHeader = loginRes.headers.get('set-cookie').split(';')[0];
  const { csrfToken } = await loginRes.json();
  assert.ok(csrfToken);

  // Mutation without CSRF token must fail 403
  const noCsrf = await fetch(`${baseUrl}/api/admin/projects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
    body: JSON.stringify({ title: 'Blocked', genre: 'Test', summary: 'Test', status: 'Test' }),
  });
  assert.equal(noCsrf.status, 403);

  // Mutation WITH CSRF succeeds
  const createProj = await fetch(`${baseUrl}/api/admin/projects`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieHeader,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({
      title: 'Test Realm',
      genre: 'Prototype',
      summary: 'Temporary admin CRUD verification project',
      status: 'Concept',
      platforms: ['PC'],
    }),
  });
  assert.equal(createProj.status, 201);
  const { project } = await createProj.json();

  const delProj = await fetch(`${baseUrl}/api/admin/projects/${project.id}`, {
    method: 'DELETE',
    headers: { Cookie: cookieHeader, 'X-CSRF-Token': csrfToken },
  });
  assert.equal(delProj.status, 200);

  // Reject bogus PNG bytes
  const badUpload = await fetch(`${baseUrl}/api/admin/media`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieHeader,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({
      dataBase64: Buffer.from('not-a-valid-image-header-12345').toString('base64'),
    }),
  });
  assert.equal(badUpload.status, 400);

  // Verify inquiries recorded earlier appear in admin inbox
  const inqRes = await fetch(`${baseUrl}/api/admin/inquiries`, {
    headers: { Cookie: cookieHeader },
  });
  assert.equal(inqRes.status, 200);
  const { inquiries } = await inqRes.json();
  assert.ok(inquiries.some((i) => i.email === 'tester@example.com'));

  // Stage 6: Persistent World Atlas discovery recording & idempotent lookup
  const pid = 'test_explorer_stage6';
  const postDisc = await fetch(`${baseUrl}/api/discoveries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      profileId: pid,
      landmarkId: 'sunspire_royal_citadel',
      regionId: 'forest-royal',
    }),
  });
  assert.equal(postDisc.status, 201);
  const getDisc = await fetch(`${baseUrl}/api/discoveries?profileId=${encodeURIComponent(pid)}`);
  assert.equal(getDisc.status, 200);
  const discJson = await getDisc.json();
  assert.ok(discJson.discoveredIds.includes('sunspire_royal_citadel'));
});
