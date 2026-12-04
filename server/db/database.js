import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { env } from '../config/env.js';
import {
  VERIFIED_ANNOUNCEMENTS,
  VERIFIED_JOURNAL_ENTRIES,
  VERIFIED_KNOWLEDGE_ITEMS,
  VERIFIED_PROJECTS,
  VERIFIED_STUDIO_SECTIONS,
} from './seed.js';

let db = null;

export function getDb() {
  if (db) return db;
  fs.mkdirSync(path.dirname(env.sqlitePath), { recursive: true });
  db = new DatabaseSync(env.sqlitePath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  migrate(db);
  seedIfEmpty(db);
  return db;
}

export function closeDb() {
  if (db) {
    db.close();
    db = null;
  }
}

function migrate(conn) {
  conn.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      genre TEXT NOT NULL,
      tagline TEXT NOT NULL,
      summary TEXT NOT NULL,
      story TEXT NOT NULL DEFAULT '',
      gameplay TEXT NOT NULL DEFAULT '',
      features_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL,
      platforms_json TEXT NOT NULL DEFAULT '[]',
      release_date TEXT NOT NULL DEFAULT 'Unconfirmed',
      is_confirmed_release INTEGER NOT NULL DEFAULT 0,
      hero_image TEXT NOT NULL DEFAULT '',
      screenshots_json TEXT NOT NULL DEFAULT '[]',
      trailer_url TEXT NOT NULL DEFAULT '',
      tech_stack_json TEXT NOT NULL DEFAULT '[]',
      future_plans TEXT NOT NULL DEFAULT '',
      featured INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS journal_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      project_slug TEXT NOT NULL DEFAULT '',
      stage TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      content TEXT NOT NULL,
      author_label TEXT NOT NULL DEFAULT 'Nylarion Studios',
      media_url TEXT NOT NULL DEFAULT '',
      published_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '',
      tag TEXT NOT NULL DEFAULT 'Studio',
      project_slug TEXT NOT NULL DEFAULT '',
      is_featured INTEGER NOT NULL DEFAULT 0,
      published_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      interest TEXT NOT NULL DEFAULT 'all',
      source TEXT NOT NULL DEFAULT 'community',
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS playtest_registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      platform TEXT NOT NULL,
      preferred_game TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS contact_inquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      category TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new',
      ip_hash TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS knowledge_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      verified INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS ai_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      max_output_tokens INTEGER NOT NULL DEFAULT 450,
      daily_chat_limit INTEGER NOT NULL DEFAULT 60,
      daily_forge_limit INTEGER NOT NULL DEFAULT 30,
      temperature REAL NOT NULL DEFAULT 0.6,
      system_addendum TEXT NOT NULL DEFAULT '',
      guide_enabled INTEGER NOT NULL DEFAULT 1,
      forge_enabled INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS studio_sections (
      key TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL,
      extra_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS analytics_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type TEXT NOT NULL,
      path TEXT NOT NULL,
      meta_json TEXT NOT NULL DEFAULT '{}',
      session_hash TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS planet_discoveries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      profile_id TEXT NOT NULL,
      landmark_id TEXT NOT NULL,
      region_id TEXT NOT NULL,
      discovered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(profile_id, landmark_id)
    );

    CREATE INDEX IF NOT EXISTS idx_discoveries_profile ON planet_discoveries(profile_id);
    CREATE INDEX IF NOT EXISTS idx_journal_project ON journal_entries(project_slug);
    CREATE INDEX IF NOT EXISTS idx_journal_date ON journal_entries(published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_analytics_type_date ON analytics_events(event_type, created_at);
    CREATE INDEX IF NOT EXISTS idx_inquiries_status ON contact_inquiries(status, created_at DESC);
  `);
}

function seedIfEmpty(conn) {
  const projectCount = conn.prepare('SELECT COUNT(*) AS count FROM projects').get().count;
  if (projectCount === 0) {
    const insertProject = conn.prepare(`
      INSERT INTO projects (
        slug, title, genre, tagline, summary, story, gameplay, features_json,
        status, platforms_json, release_date, is_confirmed_release, hero_image,
        screenshots_json, trailer_url, tech_stack_json, future_plans, featured, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of VERIFIED_PROJECTS) {
      insertProject.run(
        p.slug,
        p.title,
        p.genre,
        p.tagline,
        p.summary,
        p.story,
        p.gameplay,
        JSON.stringify(p.features),
        p.status,
        JSON.stringify(p.platforms),
        p.release_date,
        p.is_confirmed_release,
        p.hero_image,
        JSON.stringify(p.screenshots),
        p.trailer_url,
        JSON.stringify(p.tech_stack),
        p.future_plans,
        p.featured,
        p.sort_order
      );
    }
  }

  const journalCount = conn.prepare('SELECT COUNT(*) AS count FROM journal_entries').get().count;
  if (journalCount === 0) {
    const insertJournal = conn.prepare(`
      INSERT INTO journal_entries (slug, project_slug, stage, title, summary, content, author_label, media_url, published_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const j of VERIFIED_JOURNAL_ENTRIES) {
      insertJournal.run(
        j.slug,
        j.project_slug,
        j.stage,
        j.title,
        j.summary,
        j.content,
        j.author_label,
        j.media_url,
        j.published_at
      );
    }
  }

  const annCount = conn.prepare('SELECT COUNT(*) AS count FROM announcements').get().count;
  if (annCount === 0) {
    const insertAnn = conn.prepare(`
      INSERT INTO announcements (title, summary, body, tag, project_slug, is_featured, published_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const a of VERIFIED_ANNOUNCEMENTS) {
      insertAnn.run(a.title, a.summary, a.body, a.tag, a.project_slug, a.is_featured, a.published_at);
    }
  }

  const kbCount = conn.prepare('SELECT COUNT(*) AS count FROM knowledge_items').get().count;
  if (kbCount === 0) {
    const insertKb = conn.prepare(`
      INSERT INTO knowledge_items (key, category, title, content, verified)
      VALUES (?, ?, ?, ?, 1)
    `);
    for (const item of VERIFIED_KNOWLEDGE_ITEMS) {
      insertKb.run(item.key, item.category, item.title, item.content);
    }
  }

  const secCount = conn.prepare('SELECT COUNT(*) AS count FROM studio_sections').get().count;
  if (secCount === 0) {
    const insertSec = conn.prepare(`
      INSERT INTO studio_sections (key, title, subtitle, body, extra_json)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const [key, sec] of Object.entries(VERIFIED_STUDIO_SECTIONS)) {
      insertSec.run(key, sec.title, sec.subtitle, sec.body, JSON.stringify(sec.extra || {}));
    }
  }

  conn.prepare(`
    INSERT OR IGNORE INTO ai_settings (id, max_output_tokens, daily_chat_limit, daily_forge_limit, temperature, system_addendum, guide_enabled, forge_enabled)
    VALUES (1, 450, 60, 30, 0.6, '', 1, 1)
  `).run();
}

export function mapProjectRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    genre: row.genre,
    tagline: row.tagline,
    summary: row.summary,
    story: row.story,
    gameplay: row.gameplay,
    features: safeParseJson(row.features_json, []),
    status: row.status,
    platforms: safeParseJson(row.platforms_json, []),
    releaseDate: row.release_date,
    isConfirmedRelease: Boolean(row.is_confirmed_release),
    heroImage: row.hero_image,
    screenshots: safeParseJson(row.screenshots_json, []),
    trailerUrl: row.trailer_url,
    techStack: safeParseJson(row.tech_stack_json, []),
    futurePlans: row.future_plans,
    featured: Boolean(row.featured),
    sortOrder: row.sort_order,
    updatedAt: row.updated_at,
  };
}

export function safeParseJson(str, fallback) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

