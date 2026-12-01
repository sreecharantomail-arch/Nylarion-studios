import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Bot,
  FolderPlus,
  Inbox,
  LogOut,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { SeoHead } from '../components/ui/SeoHead';
import { useStudio } from '../context/StudioContext';
import { adminRequest } from '../services/api';
import type { AnnouncementItem, GameProject, JournalEntry } from '../types/studio';

type TabId = 'overview' | 'projects' | 'publishing' | 'community' | 'ai';

export const AdminPage: React.FC = () => {
  const { refreshData } = useStudio();

  const [checking, setChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [adminConfigured, setAdminConfigured] = useState(true);
  const [csrfToken, setCsrfToken] = useState('');
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [tab, setTab] = useState<TabId>('overview');
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  // Admin data states
  const [overview, setOverview] = useState<{
    counts: Record<string, number>;
    topRoutes: Array<{ path: string; views: number }>;
  } | null>(null);
  const [projects, setProjects] = useState<GameProject[]>([]);
  const [journal, setJournal] = useState<JournalEntry[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [inquiries, setInquiries] = useState<
    Array<{ id: number; name: string; email: string; category: string; subject: string; message: string; status: string; created_at: string }>
  >([]);
  const [subscribers, setSubscribers] = useState<
    Array<{ id: number; email: string; interest: string; status: string; created_at: string }>
  >([]);
  const [playtesters, setPlaytesters] = useState<
    Array<{ id: number; name: string; email: string; platform: string; preferred_game: string; notes: string; created_at: string }>
  >([]);
  const [knowledge, setKnowledge] = useState<
    Array<{ id: number; key: string; category: string; title: string; content: string }>
  >([]);
  const [aiSettings, setAiSettings] = useState<{
    max_output_tokens: number;
    daily_chat_limit: number;
    daily_forge_limit: number;
    system_addendum: string;
    guide_enabled: number;
    forge_enabled: number;
  } | null>(null);
  const [sections, setSections] = useState<
    Array<{ key: string; title: string; subtitle: string; body: string }>
  >([]);

  // Form states
  const [newProj, setNewProj] = useState({
    title: '',
    slug: '',
    genre: '',
    tagline: '',
    summary: '',
    status: 'In Development',
    platforms: 'PC',
    heroImage: '',
  });
  const [newJournal, setNewJournal] = useState({
    title: '',
    project_slug: 'hidzy',
    stage: 'Development',
    summary: '',
    content: '',
  });
  const [newAnn, setNewAnn] = useState({ title: '', tag: 'Studio', summary: '', body: '' });
  const [newKb, setNewKb] = useState({ title: '', category: 'Studio', content: '' });

  const loadDashboard = useCallback(async (csrf: string) => {
    const [ov, pr, jn, an, inq, comm, kb] = await Promise.all([
      adminRequest<typeof overview>('/api/admin/overview', csrf),
      adminRequest<{ projects: GameProject[] }>('/api/admin/projects', csrf),
      adminRequest<{ entries: JournalEntry[] }>('/api/admin/journal', csrf),
      adminRequest<{ announcements: AnnouncementItem[] }>('/api/admin/announcements', csrf),
      adminRequest<{ inquiries: typeof inquiries }>('/api/admin/inquiries', csrf),
      adminRequest<{ subscribers: typeof subscribers; playtesters: typeof playtesters }>(
        '/api/admin/community',
        csrf
      ),
      adminRequest<{ items: typeof knowledge; settings: typeof aiSettings; sections: typeof sections }>(
        '/api/admin/knowledge',
        csrf
      ),
    ]);
    setOverview(ov);
    setProjects(pr.projects);
    setJournal(jn.entries);
    setAnnouncements(an.announcements);
    setInquiries(inq.inquiries);
    setSubscribers(comm.subscribers);
    setPlaytesters(comm.playtesters);
    setKnowledge(kb.items);
    setAiSettings(kb.settings);
    setSections(kb.sections);
  }, []);

  useEffect(() => {
    fetch('/api/admin/auth/session', { credentials: 'include' })
      .then((r) => r.json())
      .then(async (data) => {
        setAdminConfigured(Boolean(data.adminConfigured));
        if (data.authenticated) {
          setAuthenticated(true);
          setCsrfToken(data.csrfToken || '');
          await loadDashboard(data.csrfToken || '');
        }
      })
      .finally(() => setChecking(false));
  }, [loadDashboard]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed');
      setAuthenticated(true);
      setCsrfToken(data.csrfToken);
      setPassword('');
      await loadDashboard(data.csrfToken);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login error');
    }
  };

  const handleLogout = async () => {
    await fetch('/api/admin/auth/logout', { method: 'POST', credentials: 'include' });
    setAuthenticated(false);
    setCsrfToken('');
  };

  const handleFileUpload = async (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await adminRequest<{ url: string }>('/api/admin/media', csrfToken, {
          method: 'POST',
          body: JSON.stringify({ dataBase64: reader.result }),
        });
        setNewProj((p) => ({ ...p, heroImage: res.url }));
        setBannerMsg(`Uploaded validated media asset to ${res.url}`);
      } catch (err) {
        setBannerMsg(err instanceof Error ? err.message : 'Upload failed');
      }
    };
    reader.readAsDataURL(file);
  };

  if (checking) {
    return (
      <div className="max-w-4xl mx-auto px-4 pt-16 text-center text-slate-400">
        Verifying Studio Admin session...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="max-w-md mx-auto px-4 pt-16">
        <SeoHead
          title="Studio Admin — Nylarion Studios"
          description="Protected administration area for Nylarion Studios."
          path="/admin"
        />
        <form onSubmit={handleLogin} className="ny-panel-gold rounded-3xl p-8 space-y-5">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-7 h-7 text-gold" />
            <div>
              <h1 className="font-display text-2xl font-bold text-white">Studio Admin</h1>
              <p className="text-xs text-slate-400">Authorized Nylarion Studios access only</p>
            </div>
          </div>

          {!adminConfigured && (
            <div className="rounded-xl p-3.5 bg-amber-500/15 border border-amber-400/40 text-xs text-amber-200 leading-relaxed">
              Server administrator credentials are not provisioned yet. Run{' '}
              <code className="text-cyan-mist">npm run create-admin</code> on the server and set the generated scrypt hash in environment settings before signing in.
            </div>
          )}

          <label className="block space-y-1.5">
            <span className="font-sub text-xs uppercase tracking-wider text-slate-300">Username</span>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-xl bg-obsidian border border-slate-700 px-4 py-2.5 text-sm text-white outline-none focus:border-cyan-electric"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="font-sub text-xs uppercase tracking-wider text-slate-300">Password</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl bg-obsidian border border-slate-700 px-4 py-2.5 text-sm text-white outline-none focus:border-cyan-electric"
            />
          </label>

          {authError && (
            <div className="rounded-xl p-3 bg-red-500/15 border border-red-500/40 text-xs text-red-200">
              {authError}
            </div>
          )}

          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-gradient-to-r from-gold to-amber-500 text-obsidian font-sub font-bold text-xs tracking-[0.18em] uppercase"
          >
            Sign In Securely
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 space-y-8">
      <SeoHead
        title="Studio Admin Dashboard — Nylarion Studios"
        description="Manage studio projects, development journal, media uploads, community subscribers, inquiries, and AI settings."
        path="/admin"
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-cyan-electric/15 pb-5">
        <div>
          <p className="font-sub text-xs font-bold tracking-[0.26em] uppercase text-gold">
            Authenticated Control Plane
          </p>
          <h1 className="font-display text-3xl font-bold text-white">Studio Admin Dashboard</h1>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="px-4 py-2 rounded-xl border border-slate-700 text-slate-300 hover:text-white font-sub text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 self-start"
        >
          <LogOut className="w-4 h-4" /> Sign Out
        </button>
      </div>

      {bannerMsg && (
        <div className="ny-panel rounded-xl px-4 py-3 text-xs text-cyan-mist border-cyan-electric/40 flex justify-between items-center">
          <span>{bannerMsg}</span>
          <button type="button" onClick={() => setBannerMsg(null)} className="text-slate-400 hover:text-white">
            Dismiss
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'overview', label: 'Overview & Analytics', icon: BarChart3 },
          { id: 'projects', label: 'Projects & Media', icon: FolderPlus },
          { id: 'publishing', label: 'Journal & News', icon: BookOpen },
          { id: 'community', label: 'Inquiries & Guild', icon: Inbox },
          { id: 'ai', label: 'AI & Content', icon: Bot },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as TabId)}
              className={`px-4 py-2.5 rounded-xl font-sub text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 border transition ${
                active
                  ? 'bg-gold text-obsidian border-gold'
                  : 'bg-midnight text-slate-300 border-slate-800 hover:border-cyan-electric/45'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'Projects', val: overview.counts.projects },
              { label: 'Journal Updates', val: overview.counts.journal },
              { label: 'Subscribers', val: overview.counts.subscribers },
              { label: 'Playtesters', val: overview.counts.playtesters },
              { label: 'New Inquiries', val: overview.counts.inquiriesNew },
              { label: 'Total Inquiries', val: overview.counts.inquiriesTotal },
              { label: 'AI KB Entries', val: overview.counts.knowledgeItems },
              { label: '7-Day Events', val: overview.counts.pageViews7d },
            ].map((s) => (
              <div key={s.label} className="ny-panel rounded-2xl p-5">
                <p className="font-sub text-xs uppercase tracking-wider text-slate-400">{s.label}</p>
                <p className="font-tech text-3xl font-bold text-cyan-mist mt-1">{s.val}</p>
              </div>
            ))}
          </div>

          <div className="ny-panel rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white mb-4">Top Visited Routes</h2>
            {overview.topRoutes.length === 0 ? (
              <p className="text-sm text-slate-400">No route analytics logged yet.</p>
            ) : (
              <div className="space-y-2 text-sm">
                {overview.topRoutes.map((r) => (
                  <div key={r.path} className="flex justify-between py-2 border-b border-slate-800">
                    <span className="text-slate-200 font-mono text-xs">{r.path}</span>
                    <span className="text-gold font-bold">{r.views}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PROJECTS & MEDIA */}
      {tab === 'projects' && (
        <div className="grid lg:grid-cols-12 gap-8">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await adminRequest('/api/admin/projects', csrfToken, {
                method: 'POST',
                body: JSON.stringify({
                  ...newProj,
                  platforms: newProj.platforms.split(',').map((s) => s.trim()).filter(Boolean),
                }),
              });
              setNewProj({
                title: '',
                slug: '',
                genre: '',
                tagline: '',
                summary: '',
                status: 'In Development',
                platforms: 'PC',
                heroImage: '',
              });
              await loadDashboard(csrfToken);
              await refreshData();
              setBannerMsg('Project created and published.');
            }}
            className="lg:col-span-5 ny-panel rounded-3xl p-6 space-y-3"
          >
            <h2 className="font-display text-xl font-bold text-white">Create Project</h2>
            <input
              required
              placeholder="Project Title"
              value={newProj.title}
              onChange={(e) => setNewProj({ ...newProj, title: e.target.value })}
              className="w-full rounded-xl bg-obsidian border border-slate-700 px-3 py-2 text-sm text-white"
            />
            <input
              required
              placeholder="Genre"
              value={newProj.genre}
              onChange={(e) => setNewProj({ ...newProj, genre: e.target.value })}
              className="w-full rounded-xl bg-obsidian border border-slate-700 px-3 py-2 text-sm text-white"
            />
            <input
              required
              placeholder="Status (e.g., Concept, In Development)"
              value={newProj.status}
              onChange={(e) => setNewProj({ ...newProj, status: e.target.value })}
              className="w-full rounded-xl bg-obsidian border border-slate-700 px-3 py-2 text-sm text-white"
            />
            <input
              placeholder="Platforms (comma separated)"
              value={newProj.platforms}
              onChange={(e) => setNewProj({ ...newProj, platforms: e.target.value })}
              className="w-full rounded-xl bg-obsidian border border-slate-700 px-3 py-2 text-sm text-white"
            />
            <input
              placeholder="Tagline"
              value={newProj.tagline}
              onChange={(e) => setNewProj({ ...newProj, tagline: e.target.value })}
              className="w-full rounded-xl bg-obsidian border border-slate-700 px-3 py-2 text-sm text-white"
            />
            <textarea
              required
              rows={3}
              placeholder="Project Summary"
              value={newProj.summary}
              onChange={(e) => setNewProj({ ...newProj, summary: e.target.value })}
              className="w-full rounded-xl bg-obsidian border border-slate-700 px-3 py-2 text-sm text-white"
            />
            <div className="space-y-1.5">
              <label className="text-xs text-slate-400 flex items-center gap-2 cursor-pointer">
                <Upload className="w-4 h-4 text-cyan-electric" />
                <span>Upload Artwork (PNG/JPEG/WEBP/GLB &le; 4MB):</span>
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.glb"
                  onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
                  className="text-xs"
                />
              </label>
              <input
                placeholder="Hero Image URL (/assets/... or /uploads/...)"
                value={newProj.heroImage}
                onChange={(e) => setNewProj({ ...newProj, heroImage: e.target.value })}
                className="w-full rounded-xl bg-obsidian border border-slate-700 px-3 py-2 text-xs text-white"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-cyan-electric text-obsidian font-sub font-bold text-xs uppercase tracking-wider"
            >
              Add Project
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            {projects.map((p) => (
              <div key={p.id} className="ny-panel rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-lg font-bold text-white">{p.title}</h3>
                  <p className="text-xs text-cyan-mist">{p.genre} · {p.status}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`Update status for ${p.title}`}
                    value={p.status}
                    onChange={async (e) => {
                      await adminRequest(`/api/admin/projects/${p.id}`, csrfToken, {
                        method: 'PUT',
                        body: JSON.stringify({ status: e.target.value }),
                      });
                      await loadDashboard(csrfToken);
                      await refreshData();
                      setBannerMsg(`Updated ${p.title} status.`);
                    }}
                    className="rounded-lg bg-obsidian border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="Concept / Early Pre-Production">Concept / Early Pre-Production</option>
                    <option value="In Active Development (Prototype)">In Active Development (Prototype)</option>
                    <option value="Testing Ready (v1.0.0)">Testing Ready (v1.0.0)</option>
                    <option value="Released">Released</option>
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminRequest(`/api/admin/projects/${p.id}`, csrfToken, { method: 'DELETE' });
                      await loadDashboard(csrfToken);
                      await refreshData();
                      setBannerMsg(`Deleted ${p.title}.`);
                    }}
                    aria-label={`Delete ${p.title}`}
                    className="p-2 rounded-lg border border-red-500/40 text-red-300 hover:bg-red-500/15"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: JOURNAL & ANNOUNCEMENTS */}
      {tab === 'publishing' && (
        <div className="grid lg:grid-cols-2 gap-8">
          <div className="space-y-5">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await adminRequest('/api/admin/journal', csrfToken, {
                  method: 'POST',
                  body: JSON.stringify(newJournal),
                });
                setNewJournal({ title: '', project_slug: 'hidzy', stage: 'Development', summary: '', content: '' });
                await loadDashboard(csrfToken);
                setBannerMsg('Journal update published.');
              }}
              className="ny-panel rounded-3xl p-6 space-y-3"
            >
              <h2 className="font-display text-xl font-bold text-white">Publish Journal Update</h2>
              <input
                required
                placeholder="Update Title"
                value={newJournal.title}
                onChange={(e) => setNewJournal({ ...newJournal, title: e.target.value })}
                className="w-full rounded-xl bg-obsidian border border-slate-700 px-3 py-2 text-sm text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="Project Slug (hidzy/equinox)"
                  value={newJournal.project_slug}
                  onChange={(e) => setNewJournal({ ...newJournal, project_slug: e.target.value })}
                  className="rounded-xl bg-obsidian border border-slate-700 px-3 py-2 text-sm text-white"
                />
                <input
                  placeholder="Stage"
                  value={newJournal.stage}
                  onChange={(e) => setNewJournal({ ...newJournal, stage: e.target.value })}
                  className="rounded-xl bg-obsidian border border-slate-700 px-3 py-2 text-sm text-white"
                />
              </div>
              <input
                required
                placeholder="Short Summary"
                value={newJournal.summary}
                onChange={(e) => setNewJournal({ ...newJournal, summary: e.target.value })}
                className="w-full rounded-xl bg-obsidian border border-slate-700 px-3 py-2 text-sm text-white"
              />
              <textarea
                required
                rows={3}
                placeholder="Full Journal Entry"
                value={newJournal.content}
                onChange={(e) => setNewJournal({ ...newJournal, content: e.target.value })}
                className="w-full rounded-xl bg-obsidian border border-slate-700 px-3 py-2 text-sm text-white"
              />
              <button type="submit" className="w-full py-2.5 rounded-xl bg-gold text-obsidian font-sub font-bold text-xs uppercase tracking-wider">
                Publish Update
              </button>
            </form>

            <div className="space-y-3">
              {journal.map((j) => (
                <div key={j.id} className="ny-panel rounded-2xl p-4 flex justify-between gap-3">
                  <div>
                    <p className="text-xs text-gold">{j.stage} · {j.published_at}</p>
                    <p className="font-bold text-sm text-white">{j.title}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminRequest(`/api/admin/journal/${j.id}`, csrfToken, { method: 'DELETE' });
                      await loadDashboard(csrfToken);
                    }}
                    className="text-red-400 hover:text-red-300"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-5">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await adminRequest('/api/admin/announcements', csrfToken, {
                  method: 'POST',
                  body: JSON.stringify({ ...newAnn, is_featured: true }),
                });
                setNewAnn({ title: '', tag: 'Studio', summary: '', body: '' });
                await loadDashboard(csrfToken);
                await refreshData();
                setBannerMsg('Announcement posted.');
              }}
              className="ny-panel rounded-3xl p-6 space-y-3"
            >
              <h2 className="font-display text-xl font-bold text-white">Post Announcement</h2>
              <input
                required
                placeholder="Announcement Title"
                value={newAnn.title}
                onChange={(e) => setNewAnn({ ...newAnn, title: e.target.value })}
                className="w-full rounded-xl bg-obsidian border border-slate-700 px-3 py-2 text-sm text-white"
              />
              <input
                placeholder="Tag (Milestone / Studio)"
                value={newAnn.tag}
                onChange={(e) => setNewAnn({ ...newAnn, tag: e.target.value })}
                className="w-full rounded-xl bg-obsidian border border-slate-700 px-3 py-2 text-sm text-white"
              />
              <textarea
                required
                rows={3}
                placeholder="Summary"
                value={newAnn.summary}
                onChange={(e) => setNewAnn({ ...newAnn, summary: e.target.value })}
                className="w-full rounded-xl bg-obsidian border border-slate-700 px-3 py-2 text-sm text-white"
              />
              <button type="submit" className="w-full py-2.5 rounded-xl bg-cyan-electric text-obsidian font-sub font-bold text-xs uppercase tracking-wider">
                Post Announcement
              </button>
            </form>

            <div className="space-y-3">
              {announcements.map((a) => (
                <div key={a.id} className="ny-panel rounded-2xl p-4 flex justify-between gap-3">
                  <div>
                    <p className="text-xs text-cyan-mist">{a.tag} · {a.published_at}</p>
                    <p className="font-bold text-sm text-white">{a.title}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminRequest(`/api/admin/announcements/${a.id}`, csrfToken, { method: 'DELETE' });
                      await loadDashboard(csrfToken);
                      await refreshData();
                    }}
                    className="text-red-400 hover:text-red-300"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: INQUIRIES & COMMUNITY */}
      {tab === 'community' && (
        <div className="space-y-8">
          <div className="ny-panel rounded-3xl p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-white">Contact Inquiries ({inquiries.length})</h2>
            {inquiries.length === 0 ? (
              <p className="text-sm text-slate-400">No contact inquiries yet.</p>
            ) : (
              <div className="space-y-3">
                {inquiries.map((inq) => (
                  <div key={inq.id} className="rounded-2xl bg-obsidian/80 border border-slate-800 p-4 flex flex-col sm:flex-row justify-between gap-3">
                    <div>
                      <p className="text-xs text-gold">{inq.category} · {inq.email}</p>
                      <p className="font-bold text-sm text-white">{inq.subject} — {inq.name}</p>
                      <p className="text-xs text-slate-300 mt-1">{inq.message}</p>
                    </div>
                    <select
                      value={inq.status}
                      onChange={async (e) => {
                        await adminRequest(`/api/admin/inquiries/${inq.id}`, csrfToken, {
                          method: 'PATCH',
                          body: JSON.stringify({ status: e.target.value }),
                        });
                        await loadDashboard(csrfToken);
                      }}
                      className="rounded-lg bg-midnight border border-slate-700 px-2.5 py-1.5 text-xs text-white self-start"
                    >
                      <option value="new">New</option>
                      <option value="reviewed">Reviewed</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="ny-panel rounded-3xl p-6 space-y-3">
              <h2 className="font-display text-xl font-bold text-white">Newsletter Subscribers ({subscribers.length})</h2>
              {subscribers.map((s) => (
                <div key={s.id} className="flex justify-between text-xs py-2 border-b border-slate-800">
                  <span className="text-slate-200">{s.email}</span>
                  <span className="text-cyan-mist">{s.interest}</span>
                </div>
              ))}
            </div>
            <div className="ny-panel rounded-3xl p-6 space-y-3">
              <h2 className="font-display text-xl font-bold text-white">Playtest Applicants ({playtesters.length})</h2>
              {playtesters.map((pt) => (
                <div key={pt.id} className="text-xs py-2 border-b border-slate-800">
                  <div className="flex justify-between">
                    <span className="text-white font-semibold">{pt.name} ({pt.email})</span>
                    <span className="text-gold">{pt.platform} · {pt.preferred_game}</span>
                  </div>
                  {pt.notes && <p className="text-slate-400 mt-1">{pt.notes}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: AI KNOWLEDGE, LIMITS & CONTENT */}
      {tab === 'ai' && (
        <div className="grid lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-6">
            {aiSettings && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await adminRequest('/api/admin/ai-settings', csrfToken, {
                    method: 'PUT',
                    body: JSON.stringify(aiSettings),
                  });
                  setBannerMsg('AI limits and toggles updated.');
                }}
                className="ny-panel-gold rounded-3xl p-6 space-y-4"
              >
                <h2 className="font-display text-xl font-bold text-white">AI Usage & Token Limits</h2>
                <label className="block text-xs text-slate-300 space-y-1">
                  <span>Max Output Tokens</span>
                  <input
                    type="number"
                    min={120}
                    max={1000}
                    value={aiSettings.max_output_tokens}
                    onChange={(e) => setAiSettings({ ...aiSettings, max_output_tokens: Number(e.target.value) })}
                    className="w-full rounded-xl bg-obsidian border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-xs text-slate-300 space-y-1">
                    <span>Daily Guide Limit / IP</span>
                    <input
                      type="number"
                      min={5}
                      max={1000}
                      value={aiSettings.daily_chat_limit}
                      onChange={(e) => setAiSettings({ ...aiSettings, daily_chat_limit: Number(e.target.value) })}
                      className="w-full rounded-xl bg-obsidian border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </label>
                  <label className="block text-xs text-slate-300 space-y-1">
                    <span>Daily Forge Limit / IP</span>
                    <input
                      type="number"
                      min={5}
                      max={500}
                      value={aiSettings.daily_forge_limit}
                      onChange={(e) => setAiSettings({ ...aiSettings, daily_forge_limit: Number(e.target.value) })}
                      className="w-full rounded-xl bg-obsidian border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                  </label>
                </div>
                <div className="flex gap-4 text-xs text-slate-200">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(aiSettings.guide_enabled)}
                      onChange={(e) => setAiSettings({ ...aiSettings, guide_enabled: e.target.checked ? 1 : 0 })}
                    />
                    Studio Guide Enabled
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(aiSettings.forge_enabled)}
                      onChange={(e) => setAiSettings({ ...aiSettings, forge_enabled: e.target.checked ? 1 : 0 })}
                    />
                    Idea Forge Enabled
                  </label>
                </div>
                <button type="submit" className="w-full py-2.5 rounded-xl bg-gold text-obsidian font-sub font-bold text-xs uppercase tracking-wider">
                  Save AI Settings
                </button>
              </form>
            )}

            <div className="ny-panel rounded-3xl p-6 space-y-4">
              <h2 className="font-display text-xl font-bold text-white">Homepage & Studio Sections</h2>
              {sections.map((sec) => (
                <div key={sec.key} className="space-y-2 border-b border-slate-800 pb-4 last:border-0">
                  <p className="font-sub text-xs uppercase text-cyan-mist">{sec.key}</p>
                  <input
                    value={sec.title}
                    onChange={(e) =>
                      setSections((list) =>
                        list.map((s) => (s.key === sec.key ? { ...s, title: e.target.value } : s))
                      )
                    }
                    className="w-full rounded-lg bg-obsidian border border-slate-700 px-3 py-1.5 text-sm text-white"
                  />
                  <textarea
                    rows={2}
                    value={sec.body}
                    onChange={(e) =>
                      setSections((list) =>
                        list.map((s) => (s.key === sec.key ? { ...s, body: e.target.value } : s))
                      )
                    }
                    className="w-full rounded-lg bg-obsidian border border-slate-700 px-3 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await adminRequest(`/api/admin/sections/${sec.key}`, csrfToken, {
                        method: 'PUT',
                        body: JSON.stringify(sec),
                      });
                      await refreshData();
                      setBannerMsg(`Saved section "${sec.key}".`);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-cyan-electric text-obsidian font-sub font-bold text-[11px] uppercase"
                  >
                    Save Section
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await adminRequest('/api/admin/knowledge', csrfToken, {
                  method: 'POST',
                  body: JSON.stringify(newKb),
                });
                setNewKb({ title: '', category: 'Studio', content: '' });
                await loadDashboard(csrfToken);
                setBannerMsg('Verified knowledge item added.');
              }}
              className="ny-panel rounded-3xl p-6 space-y-3"
            >
              <h2 className="font-display text-xl font-bold text-white">Add Verified AI Knowledge</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Fact Title"
                  value={newKb.title}
                  onChange={(e) => setNewKb({ ...newKb, title: e.target.value })}
                  className="rounded-xl bg-obsidian border border-slate-700 px-3 py-2 text-sm text-white"
                />
                <input
                  placeholder="Category"
                  value={newKb.category}
                  onChange={(e) => setNewKb({ ...newKb, category: e.target.value })}
                  className="rounded-xl bg-obsidian border border-slate-700 px-3 py-2 text-sm text-white"
                />
              </div>
              <textarea
                required
                rows={3}
                placeholder="Verified studio fact..."
                value={newKb.content}
                onChange={(e) => setNewKb({ ...newKb, content: e.target.value })}
                className="w-full rounded-xl bg-obsidian border border-slate-700 px-3 py-2 text-sm text-white"
              />
              <button type="submit" className="px-5 py-2 rounded-xl bg-cyan-electric text-obsidian font-sub font-bold text-xs uppercase tracking-wider">
                Save Fact to Grounded KB
              </button>
            </form>

            <div className="space-y-3">
              {knowledge.map((k) => (
                <div key={k.id} className="ny-panel rounded-2xl p-4 flex justify-between gap-3">
                  <div>
                    <p className="text-xs text-gold uppercase">{k.category}</p>
                    <p className="font-bold text-sm text-white">{k.title}</p>
                    <p className="text-xs text-slate-300 mt-1">{k.content}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminRequest(`/api/admin/knowledge/${k.id}`, csrfToken, { method: 'DELETE' });
                      await loadDashboard(csrfToken);
                    }}
                    className="text-red-400 hover:text-red-300 self-start"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
