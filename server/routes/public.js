import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { env, ROOT_DIR } from '../config/env.js';
import { getDb, mapProjectRow, safeParseJson } from '../db/database.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { cleanText, getClientIp, hashIp, isValidEmail } from '../middleware/security.js';
import { isAiConfigured } from '../services/aiService.js';
import { buildVerifiedKnowledgePayload } from '../services/knowledgeService.js';

const router = express.Router();

const formLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 15,
  keyPrefix: 'forms',
  message: 'Too many form submissions. Please wait a few minutes before retrying.',
});

const analyticsLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 60,
  keyPrefix: 'analytics',
});

router.get('/health', (_req, res) => {
  try {
    const db = getDb();
    const row = db.prepare('SELECT COUNT(*) AS count FROM projects').get();
    res.json({
      ok: true,
      backend: true,
      aiConfigured: isAiConfigured(),
      provider: 'openai',
      model: env.openaiModel,
      knowledgeBaseLoaded: true,
      projectCount: row?.count ?? 0,
      persistence: env.mongodbUri ? 'sqlite+mongodb-configured' : 'sqlite-wal',
    });
  } catch {
    res.status(500).json({ ok: false, backend: true, error: 'Database unavailable' });
  }
});

router.get('/horse-asset', (_req, res) => {
  const artistDist = path.join(env.distDir, 'models', 'nylarion-horse.glb');
  const artistPublic = path.join(ROOT_DIR, 'public', 'models', 'nylarion-horse.glb');
  const hasArtist = fs.existsSync(artistDist) || fs.existsSync(artistPublic);
  res.json({
    url: hasArtist ? '/models/nylarion-horse.glb' : '/models/nylarion-horse-preview.glb',
    source: hasArtist ? 'artist' : 'preview',
    artistSlotPath: '/models/nylarion-horse.glb',
  });
});

router.get('/nylarion', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=60');
  res.json(buildVerifiedKnowledgePayload());
});

router.get('/studio', (_req, res) => {
  const db = getDb();
  const sections = db.prepare('SELECT key, title, subtitle, body, extra_json FROM studio_sections').all();
  const mapped = {};
  for (const s of sections) {
    mapped[s.key] = {
      title: s.title,
      subtitle: s.subtitle,
      body: s.body,
      extra: safeParseJson(s.extra_json, {}),
    };
  }
  const announcements = db
    .prepare('SELECT * FROM announcements ORDER BY is_featured DESC, published_at DESC')
    .all();
  res.setHeader('Cache-Control', 'public, max-age=30');
  res.json({ sections: mapped, announcements });
});

router.get('/projects', (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM projects ORDER BY sort_order ASC, id ASC').all();
  res.setHeader('Cache-Control', 'public, max-age=30');
  res.json({ projects: rows.map(mapProjectRow) });
});

router.get('/projects/:slug', (req, res) => {
  const db = getDb();
  const slug = cleanText(req.params.slug, 80).toLowerCase();
  const row = db.prepare('SELECT * FROM projects WHERE slug = ?').get(slug);
  if (!row) return res.status(404).json({ error: 'Project not found.' });
  const journal = db
    .prepare('SELECT * FROM journal_entries WHERE project_slug = ? ORDER BY published_at DESC')
    .all(slug);
  res.json({ project: mapProjectRow(row), updates: journal });
});

router.get('/journal', (req, res) => {
  const db = getDb();
  const project = cleanText(String(req.query.project || ''), 80).toLowerCase();
  const rows = project
    ? db
        .prepare('SELECT * FROM journal_entries WHERE project_slug = ? ORDER BY published_at DESC, id DESC')
        .all(project)
    : db.prepare('SELECT * FROM journal_entries ORDER BY published_at DESC, id DESC').all();
  res.json({ entries: rows });
});

router.post('/community/subscribe', formLimiter, (req, res) => {
  const { email, interest = 'all', website = '' } = req.body ?? {};
  // Anti-spam honeypot check
  if (typeof website === 'string' && website.trim() !== '') {
    return res.status(200).json({ ok: true, message: 'Subscription recorded.' });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  const safeEmail = email.trim().toLowerCase();
  const safeInterest = cleanText(interest, 40) || 'all';
  const db = getDb();
  try {
    db.prepare(
      `INSERT INTO newsletter_subscribers (email, interest, source, status)
       VALUES (?, ?, 'community', 'active')
       ON CONFLICT(email) DO UPDATE SET interest = excluded.interest, status = 'active'`
    ).run(safeEmail, safeInterest);
    return res.status(201).json({
      ok: true,
      message: 'You are subscribed to official Nylarion Studios development updates.',
    });
  } catch {
    return res.status(500).json({ error: 'Could not save subscription right now.' });
  }
});

router.post('/community/playtest', formLimiter, (req, res) => {
  const { name, email, platform, preferredGame, notes = '', website = '' } = req.body ?? {};
  if (typeof website === 'string' && website.trim() !== '') {
    return res.status(200).json({ ok: true, message: 'Application received.' });
  }
  const cleanName = cleanText(name, 100);
  const cleanPlatform = cleanText(platform, 60);
  const cleanGame = cleanText(preferredGame, 80);
  const cleanNotes = cleanText(notes, 800);

  if (cleanName.length < 2) {
    return res.status(400).json({ error: 'Please provide your name or tester handle.' });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }
  if (!cleanPlatform || !cleanGame) {
    return res.status(400).json({ error: 'Please select a platform and preferred project.' });
  }

  const db = getDb();
  db.prepare(
    `INSERT INTO playtest_registrations (name, email, platform, preferred_game, notes)
     VALUES (?, ?, ?, ?, ?)`
  ).run(cleanName, email.trim().toLowerCase(), cleanPlatform, cleanGame, cleanNotes);

  return res.status(201).json({
    ok: true,
    message: 'Playtester registration saved. We will contact selected testers at their email.',
  });
});

router.post('/contact', formLimiter, (req, res) => {
  const { name, email, category = 'General', subject, message, website = '' } = req.body ?? {};
  if (typeof website === 'string' && website.trim() !== '') {
    return res.status(200).json({ ok: true, message: 'Inquiry sent.' });
  }

  const cleanName = cleanText(name, 100);
  const cleanCat = cleanText(category, 60) || 'General';
  const cleanSubject = cleanText(subject, 160);
  const cleanMsg = cleanText(message, 2500);

  if (cleanName.length < 2) return res.status(400).json({ error: 'Please enter your name.' });
  if (!isValidEmail(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
  if (cleanSubject.length < 3) return res.status(400).json({ error: 'Please provide a subject.' });
  if (cleanMsg.length < 10) {
    return res.status(400).json({ error: 'Please write a message of at least 10 characters.' });
  }

  const db = getDb();
  db.prepare(
    `INSERT INTO contact_inquiries (name, email, category, subject, message, ip_hash)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(cleanName, email.trim().toLowerCase(), cleanCat, cleanSubject, cleanMsg, hashIp(getClientIp(req)));

  return res.status(201).json({
    ok: true,
    message:
      'Your message has been logged for Nylarion Studios. You may also reach us directly at nylarionstudios@gmail.com.',
  });
});

router.post('/analytics/event', analyticsLimiter, (req, res) => {
  const { eventType, path: routePath, meta = {} } = req.body ?? {};
  const allowedTypes = new Set(['page_view', 'chapter_visit', 'guide_open', 'forge_generate']);
  if (!allowedTypes.has(eventType)) {
    return res.status(400).json({ error: 'Unsupported analytics event type.' });
  }
  const safePath = cleanText(routePath, 140) || '/';
  const safeMeta = typeof meta === 'object' && meta !== null ? JSON.stringify(meta).slice(0, 400) : '{}';
  const db = getDb();
  db.prepare(
    `INSERT INTO analytics_events (event_type, path, meta_json, session_hash)
     VALUES (?, ?, ?, ?)`
  ).run(eventType, safePath, safeMeta, hashIp(getClientIp(req)));
  return res.status(204).end();
});

router.get('/discoveries', (req, res) => {
  const rawId = cleanText(String(req.query.profileId || ''), 64);
  if (!/^[a-zA-Z0-9_-]{4,64}$/.test(rawId)) {
    return res.status(400).json({ error: 'Valid explorer profileId is required.' });
  }
  const db = getDb();
  const rows = db
    .prepare('SELECT landmark_id, region_id, discovered_at FROM planet_discoveries WHERE profile_id = ? ORDER BY id ASC')
    .all(rawId);
  return res.json({
    profileId: rawId,
    discoveredIds: rows.map((r) => r.landmark_id),
    entries: rows,
    count: rows.length,
  });
});

router.post('/discoveries', analyticsLimiter, (req, res) => {
  const rawProfile = cleanText(String(req.body?.profileId || ''), 64);
  const rawLandmark = cleanText(String(req.body?.landmarkId || ''), 80);
  const rawRegion = cleanText(String(req.body?.regionId || ''), 48);

  if (!/^[a-zA-Z0-9_-]{4,64}$/.test(rawProfile)) {
    return res.status(400).json({ error: 'Valid explorer profileId is required.' });
  }
  if (!/^[a-z0-9_-]{3,80}$/.test(rawLandmark) || !/^[a-z0-9_-]{3,48}$/.test(rawRegion)) {
    return res.status(400).json({ error: 'Valid landmarkId and regionId are required.' });
  }

  const db = getDb();
  db.prepare(
    `INSERT OR IGNORE INTO planet_discoveries (profile_id, landmark_id, region_id)
     VALUES (?, ?, ?)`
  ).run(rawProfile, rawLandmark, rawRegion);

  const rows = db
    .prepare('SELECT landmark_id FROM planet_discoveries WHERE profile_id = ? ORDER BY id ASC')
    .all(rawProfile);

  return res.status(201).json({
    ok: true,
    profileId: rawProfile,
    discoveredIds: rows.map((r) => r.landmark_id),
    count: rows.length,
  });
});

export default router;
