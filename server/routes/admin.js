import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import { env } from '../config/env.js';
import { getDb, mapProjectRow, safeParseJson } from '../db/database.js';
import {
  clearSessionCookie,
  createSessionToken,
  getAuthenticatedAdmin,
  requireAdmin,
  setSessionCookie,
  verifyPassword,
} from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { cleanText, detectUploadFileType, slugify } from '../middleware/security.js';

const router = express.Router();

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  keyPrefix: 'admin-login',
  message: 'Too many login attempts. Please wait 15 minutes.',
});

router.get('/auth/session', (req, res) => {
  const session = getAuthenticatedAdmin(req);
  if (!session) {
    return res.json({
      authenticated: false,
      adminConfigured: Boolean(env.adminPasswordHash),
    });
  }
  return res.json({
    authenticated: true,
    username: session.sub,
    csrfToken: session.csrf,
    adminConfigured: Boolean(env.adminPasswordHash),
  });
});

router.post('/auth/login', loginLimiter, (req, res) => {
  if (!env.adminPasswordHash) {
    return res.status(503).json({
      error:
        'Admin credentials are not provisioned on this server. Set ADMIN_PASSWORD_HASH via `npm run create-admin` in environment settings.',
    });
  }
  const { username = '', password = '' } = req.body ?? {};
  const cleanUser = cleanText(username, 80);

  if (
    cleanUser !== env.adminUsername ||
    typeof password !== 'string' ||
    !verifyPassword(password, env.adminPasswordHash)
  ) {
    return res.status(401).json({ error: 'Invalid administrator credentials.' });
  }

  const session = createSessionToken(cleanUser);
  setSessionCookie(res, session.token);
  return res.json({
    authenticated: true,
    username: cleanUser,
    csrfToken: session.csrf,
  });
});

router.post('/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ authenticated: false });
});

// All routes below require valid authenticated admin session + CSRF header on writes
router.use(requireAdmin);

router.get('/overview', (_req, res) => {
  const db = getDb();
  const counts = {
    projects: db.prepare('SELECT COUNT(*) AS c FROM projects').get().c,
    journal: db.prepare('SELECT COUNT(*) AS c FROM journal_entries').get().c,
    announcements: db.prepare('SELECT COUNT(*) AS c FROM announcements').get().c,
    subscribers: db.prepare('SELECT COUNT(*) AS c FROM newsletter_subscribers').get().c,
    playtesters: db.prepare('SELECT COUNT(*) AS c FROM playtest_registrations').get().c,
    inquiriesNew: db.prepare("SELECT COUNT(*) AS c FROM contact_inquiries WHERE status = 'new'").get().c,
    inquiriesTotal: db.prepare('SELECT COUNT(*) AS c FROM contact_inquiries').get().c,
    knowledgeItems: db.prepare('SELECT COUNT(*) AS c FROM knowledge_items').get().c,
    pageViews7d: db
      .prepare("SELECT COUNT(*) AS c FROM analytics_events WHERE created_at >= datetime('now', '-7 days')")
      .get().c,
  };
  const topRoutes = db
    .prepare(
      `SELECT path, COUNT(*) AS views
       FROM analytics_events
       WHERE event_type = 'page_view'
       GROUP BY path
       ORDER BY views DESC
       LIMIT 8`
    )
    .all();
  res.json({ counts, topRoutes });
});

router.get('/projects', (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM projects ORDER BY sort_order ASC, id ASC').all();
  res.json({ projects: rows.map(mapProjectRow) });
});

router.post('/projects', (req, res) => {
  const b = req.body ?? {};
  const title = cleanText(b.title, 120);
  const slug = slugify(b.slug || title);
  const genre = cleanText(b.genre, 100);
  const tagline = cleanText(b.tagline, 240);
  const summary = cleanText(b.summary, 1000);
  const status = cleanText(b.status, 100);
  if (!title || !slug || !genre || !summary || !status) {
    return res.status(400).json({ error: 'Title, slug, genre, summary, and status are required.' });
  }
  const db = getDb();
  try {
    const info = db
      .prepare(
        `INSERT INTO projects (
          slug, title, genre, tagline, summary, story, gameplay, features_json, status,
          platforms_json, release_date, is_confirmed_release, hero_image, screenshots_json,
          trailer_url, tech_stack_json, future_plans, featured, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        slug,
        title,
        genre,
        tagline,
        summary,
        cleanText(b.story, 2500),
        cleanText(b.gameplay, 2500),
        JSON.stringify(Array.isArray(b.features) ? b.features.slice(0, 12) : []),
        status,
        JSON.stringify(Array.isArray(b.platforms) ? b.platforms.slice(0, 8) : []),
        cleanText(b.releaseDate, 120) || 'Unconfirmed',
        b.isConfirmedRelease ? 1 : 0,
        cleanText(b.heroImage, 300),
        JSON.stringify(Array.isArray(b.screenshots) ? b.screenshots.slice(0, 16) : []),
        cleanText(b.trailerUrl, 300),
        JSON.stringify(Array.isArray(b.techStack) ? b.techStack.slice(0, 12) : []),
        cleanText(b.futurePlans, 1500),
        b.featured ? 1 : 0,
        Number.isInteger(b.sortOrder) ? b.sortOrder : 10
      );
    const created = db.prepare('SELECT * FROM projects WHERE id = ?').get(info.lastInsertRowid);
    return res.status(201).json({ project: mapProjectRow(created) });
  } catch (err) {
    if (String(err?.message).includes('UNIQUE')) {
      return res.status(409).json({ error: 'A project with that slug already exists.' });
    }
    return res.status(500).json({ error: 'Failed to create project.' });
  }
});

router.put('/projects/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid project ID.' });
  const db = getDb();
  const existing = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Project not found.' });

  const b = req.body ?? {};
  db.prepare(
    `UPDATE projects SET
      title = ?, genre = ?, tagline = ?, summary = ?, story = ?, gameplay = ?,
      features_json = ?, status = ?, platforms_json = ?, release_date = ?,
      is_confirmed_release = ?, hero_image = ?, screenshots_json = ?, trailer_url = ?,
      tech_stack_json = ?, future_plans = ?, featured = ?, sort_order = ?,
      updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`
  ).run(
    cleanText(b.title ?? existing.title, 120),
    cleanText(b.genre ?? existing.genre, 100),
    cleanText(b.tagline ?? existing.tagline, 240),
    cleanText(b.summary ?? existing.summary, 1000),
    cleanText(b.story ?? existing.story, 2500),
    cleanText(b.gameplay ?? existing.gameplay, 2500),
    JSON.stringify(
      Array.isArray(b.features) ? b.features.slice(0, 12) : safeParseJson(existing.features_json, [])
    ),
    cleanText(b.status ?? existing.status, 100),
    JSON.stringify(
      Array.isArray(b.platforms) ? b.platforms.slice(0, 8) : safeParseJson(existing.platforms_json, [])
    ),
    cleanText(b.releaseDate ?? existing.release_date, 120),
    b.isConfirmedRelease !== undefined ? (b.isConfirmedRelease ? 1 : 0) : existing.is_confirmed_release,
    cleanText(b.heroImage ?? existing.hero_image, 300),
    JSON.stringify(
      Array.isArray(b.screenshots)
        ? b.screenshots.slice(0, 16)
        : safeParseJson(existing.screenshots_json, [])
    ),
    cleanText(b.trailerUrl ?? existing.trailer_url, 300),
    JSON.stringify(
      Array.isArray(b.techStack) ? b.techStack.slice(0, 12) : safeParseJson(existing.tech_stack_json, [])
    ),
    cleanText(b.futurePlans ?? existing.future_plans, 1500),
    b.featured !== undefined ? (b.featured ? 1 : 0) : existing.featured,
    Number.isInteger(b.sortOrder) ? b.sortOrder : existing.sort_order,
    id
  );
  const updated = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  res.json({ project: mapProjectRow(updated) });
});

router.delete('/projects/:id', (req, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const resDel = db.prepare('DELETE FROM projects WHERE id = ?').run(id);
  if (!resDel.changes) return res.status(404).json({ error: 'Project not found.' });
  res.json({ ok: true });
});

router.get('/journal', (_req, res) => {
  const db = getDb();
  res.json({ entries: db.prepare('SELECT * FROM journal_entries ORDER BY published_at DESC, id DESC').all() });
});

router.post('/journal', (req, res) => {
  const b = req.body ?? {};
  const title = cleanText(b.title, 160);
  const slug = slugify(b.slug || `${title}-${Date.now().toString().slice(-4)}`);
  const stage = cleanText(b.stage, 80) || 'Development';
  const summary = cleanText(b.summary, 400);
  const content = cleanText(b.content, 5000);
  const publishedAt = cleanText(b.published_at, 24) || new Date().toISOString().slice(0, 10);
  if (!title || !summary || !content) {
    return res.status(400).json({ error: 'Title, summary, and content are required.' });
  }
  const db = getDb();
  const info = db
    .prepare(
      `INSERT INTO journal_entries (slug, project_slug, stage, title, summary, content, author_label, media_url, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      slug,
      cleanText(b.project_slug, 80),
      stage,
      title,
      summary,
      content,
      cleanText(b.author_label, 80) || 'Nylarion Studios',
      cleanText(b.media_url, 300),
      publishedAt
    );
  res.status(201).json({ entry: db.prepare('SELECT * FROM journal_entries WHERE id = ?').get(info.lastInsertRowid) });
});

router.delete('/journal/:id', (req, res) => {
  const db = getDb();
  const r = db.prepare('DELETE FROM journal_entries WHERE id = ?').run(Number(req.params.id));
  if (!r.changes) return res.status(404).json({ error: 'Entry not found.' });
  res.json({ ok: true });
});

router.get('/announcements', (_req, res) => {
  const db = getDb();
  res.json({ announcements: db.prepare('SELECT * FROM announcements ORDER BY published_at DESC, id DESC').all() });
});

router.post('/announcements', (req, res) => {
  const b = req.body ?? {};
  const title = cleanText(b.title, 160);
  const summary = cleanText(b.summary, 500);
  if (!title || !summary) return res.status(400).json({ error: 'Title and summary are required.' });
  const db = getDb();
  const info = db
    .prepare(
      `INSERT INTO announcements (title, summary, body, tag, project_slug, is_featured, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      title,
      summary,
      cleanText(b.body, 2000),
      cleanText(b.tag, 40) || 'Studio',
      cleanText(b.project_slug, 80),
      b.is_featured ? 1 : 0,
      cleanText(b.published_at, 24) || new Date().toISOString().slice(0, 10)
    );
  res.status(201).json({ announcement: db.prepare('SELECT * FROM announcements WHERE id = ?').get(info.lastInsertRowid) });
});

router.delete('/announcements/:id', (req, res) => {
  const db = getDb();
  const r = db.prepare('DELETE FROM announcements WHERE id = ?').run(Number(req.params.id));
  if (!r.changes) return res.status(404).json({ error: 'Announcement not found.' });
  res.json({ ok: true });
});

router.get('/community', (_req, res) => {
  const db = getDb();
  const subscribers = db
    .prepare('SELECT id, email, interest, status, created_at FROM newsletter_subscribers ORDER BY id DESC')
    .all();
  const playtesters = db
    .prepare('SELECT id, name, email, platform, preferred_game, notes, status, created_at FROM playtest_registrations ORDER BY id DESC')
    .all();
  res.json({ subscribers, playtesters });
});

router.get('/inquiries', (_req, res) => {
  const db = getDb();
  const inquiries = db
    .prepare('SELECT id, name, email, category, subject, message, status, created_at FROM contact_inquiries ORDER BY id DESC')
    .all();
  res.json({ inquiries });
});

router.patch('/inquiries/:id', (req, res) => {
  const status = cleanText(req.body?.status, 30);
  if (!['new', 'reviewed', 'resolved'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status.' });
  }
  const db = getDb();
  const r = db.prepare('UPDATE contact_inquiries SET status = ? WHERE id = ?').run(status, Number(req.params.id));
  if (!r.changes) return res.status(404).json({ error: 'Inquiry not found.' });
  res.json({ ok: true });
});

router.get('/knowledge', (_req, res) => {
  const db = getDb();
  const items = db.prepare('SELECT * FROM knowledge_items ORDER BY id ASC').all();
  const settings = db.prepare('SELECT * FROM ai_settings WHERE id = 1').get();
  const sections = db.prepare('SELECT * FROM studio_sections').all();
  res.json({ items, settings, sections });
});

router.post('/knowledge', (req, res) => {
  const b = req.body ?? {};
  const title = cleanText(b.title, 120);
  const category = cleanText(b.category, 60) || 'Studio';
  const content = cleanText(b.content, 2000);
  const key = slugify(b.key || title);
  if (!title || !content || !key) return res.status(400).json({ error: 'Title, key, and content are required.' });
  const db = getDb();
  db.prepare(
    `INSERT INTO knowledge_items (key, category, title, content, verified)
     VALUES (?, ?, ?, ?, 1)
     ON CONFLICT(key) DO UPDATE SET category = excluded.category, title = excluded.title, content = excluded.content, updated_at = CURRENT_TIMESTAMP`
  ).run(key, category, title, content);
  res.status(201).json({ ok: true });
});

router.delete('/knowledge/:id', (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM knowledge_items WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

router.put('/ai-settings', (req, res) => {
  const b = req.body ?? {};
  const maxTokens = Math.min(Math.max(Number(b.max_output_tokens || 450), 120), 1000);
  const dailyChat = Math.min(Math.max(Number(b.daily_chat_limit || 60), 5), 1000);
  const dailyForge = Math.min(Math.max(Number(b.daily_forge_limit || 30), 5), 500);
  const db = getDb();
  db.prepare(
    `UPDATE ai_settings SET
      max_output_tokens = ?, daily_chat_limit = ?, daily_forge_limit = ?,
      system_addendum = ?, guide_enabled = ?, forge_enabled = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = 1`
  ).run(
    maxTokens,
    dailyChat,
    dailyForge,
    cleanText(b.system_addendum, 600),
    b.guide_enabled ? 1 : 0,
    b.forge_enabled ? 1 : 0
  );
  res.json({ settings: db.prepare('SELECT * FROM ai_settings WHERE id = 1').get() });
});

router.put('/sections/:key', (req, res) => {
  const key = cleanText(req.params.key, 40);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM studio_sections WHERE key = ?').get(key);
  if (!existing) return res.status(404).json({ error: 'Section not found.' });
  const b = req.body ?? {};
  db.prepare(
    `UPDATE studio_sections SET title = ?, subtitle = ?, body = ?, updated_at = CURRENT_TIMESTAMP WHERE key = ?`
  ).run(
    cleanText(b.title ?? existing.title, 160),
    cleanText(b.subtitle ?? existing.subtitle, 200),
    cleanText(b.body ?? existing.body, 3000),
    key
  );
  res.json({ section: db.prepare('SELECT * FROM studio_sections WHERE key = ?').get(key) });
});

// Validated media upload (base64 JSON payload up to 4MB raw binary)
router.post('/media', express.json({ limit: '6mb' }), async (req, res) => {
  const { dataBase64 } = req.body ?? {};
  if (typeof dataBase64 !== 'string' || !dataBase64) {
    return res.status(400).json({ error: 'Image or GLB base64 payload is required.' });
  }
  const stripped = dataBase64.replace(/^data:[^;]+;base64,/, '');
  const buffer = Buffer.from(stripped, 'base64');
  if (buffer.length > 4 * 1024 * 1024) {
    return res.status(413).json({ error: 'Uploaded asset exceeds 4 MB limit.' });
  }
  const detected = detectUploadFileType(buffer);
  if (!detected) {
    return res.status(400).json({ error: 'Only verified PNG, JPEG, WEBP, or GLB files are permitted.' });
  }
  await fs.mkdir(env.uploadsDir, { recursive: true });
  const filename = `${crypto.randomUUID()}${detected.ext}`;
  const outPath = path.join(env.uploadsDir, filename);
  await fs.writeFile(outPath, buffer);
  return res.status(201).json({ url: `/uploads/${filename}`, mime: detected.mime, size: buffer.length });
});

export default router;

