import { getDb, mapProjectRow, safeParseJson } from '../db/database.js';

export function buildVerifiedKnowledgePayload() {
  const db = getDb();
  const sections = db.prepare('SELECT key, title, subtitle, body, extra_json FROM studio_sections').all();
  const projects = db
    .prepare('SELECT * FROM projects ORDER BY sort_order ASC, id ASC')
    .all()
    .map(mapProjectRow);
  const journal = db
    .prepare(
      'SELECT slug, project_slug, stage, title, summary, published_at FROM journal_entries ORDER BY published_at DESC LIMIT 8'
    )
    .all();
  const announcements = db
    .prepare(
      'SELECT title, summary, tag, project_slug, published_at FROM announcements ORDER BY published_at DESC LIMIT 6'
    )
    .all();
  const kbItems = db
    .prepare('SELECT key, category, title, content FROM knowledge_items WHERE verified = 1 ORDER BY id ASC')
    .all();

  const sectionsMap = {};
  for (const s of sections) {
    sectionsMap[s.key] = {
      title: s.title,
      subtitle: s.subtitle,
      body: s.body,
      ...safeParseJson(s.extra_json, {}),
    };
  }

  return {
    studio: sectionsMap.identity || {
      name: 'Nylarion Studios',
      email: 'nylarionstudios@gmail.com',
    },
    vision: sectionsMap.vision || {},
    projects: projects.map((p) => ({
      slug: p.slug,
      title: p.title,
      genre: p.genre,
      tagline: p.tagline,
      summary: p.summary,
      gameplay: p.gameplay,
      status: p.status,
      platforms: p.platforms,
      releaseDate: p.isConfirmedRelease ? p.releaseDate : 'Unconfirmed — In Development',
      techStack: p.techStack,
    })),
    recentJournal: journal,
    announcements,
    verifiedFacts: kbItems,
    routes: [
      { label: 'Home', path: '/' },
      { label: '3D Universe', path: '/universe' },
      { label: 'Games Portfolio', path: '/games' },
      { label: 'About Studio', path: '/about' },
      { label: 'Dev Journal', path: '/journal' },
      { label: 'Technology', path: '/technology' },
      { label: 'Creative Process', path: '/process' },
      { label: 'Launch Center', path: '/launch-center' },
      { label: 'Community', path: '/community' },
      { label: 'Idea Forge AI', path: '/idea-forge' },
      { label: 'Contact', path: '/contact' },
    ],
  };
}

export function getAiSettings() {
  const db = getDb();
  return db.prepare('SELECT * FROM ai_settings WHERE id = 1').get();
}

