import React, { useState } from 'react';
import { Bell, CheckCircle2, Mail, Users } from 'lucide-react';
import { SeoHead } from '../components/ui/SeoHead';
import { useStudio } from '../context/StudioContext';
import { api } from '../services/api';

export const CommunityPage: React.FC = () => {
  const { projects, announcements } = useStudio();

  // Newsletter state
  const [subEmail, setSubEmail] = useState('');
  const [subInterest, setSubInterest] = useState('all');
  const [subTrap, setSubTrap] = useState('');
  const [subStatus, setSubStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [subBusy, setSubBusy] = useState(false);

  // Playtester state
  const [ptName, setPtName] = useState('');
  const [ptEmail, setPtEmail] = useState('');
  const [ptPlatform, setPtPlatform] = useState('Android');
  const [ptGame, setPtGame] = useState('HIDZY');
  const [ptNotes, setPtNotes] = useState('');
  const [ptTrap, setPtTrap] = useState('');
  const [ptStatus, setPtStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [ptBusy, setPtBusy] = useState(false);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubBusy(true);
    setSubStatus(null);
    try {
      const res = await api.subscribeNewsletter({
        email: subEmail,
        interest: subInterest,
        website: subTrap,
      });
      setSubStatus({ ok: true, msg: res.message });
      setSubEmail('');
    } catch (err) {
      setSubStatus({ ok: false, msg: err instanceof Error ? err.message : 'Subscription failed.' });
    } finally {
      setSubBusy(false);
    }
  };

  const handlePlaytest = async (e: React.FormEvent) => {
    e.preventDefault();
    setPtBusy(true);
    setPtStatus(null);
    try {
      const res = await api.registerPlaytester({
        name: ptName,
        email: ptEmail,
        platform: ptPlatform,
        preferredGame: ptGame,
        notes: ptNotes,
        website: ptTrap,
      });
      setPtStatus({ ok: true, msg: res.message });
      setPtName('');
      setPtEmail('');
      setPtNotes('');
    } catch (err) {
      setPtStatus({ ok: false, msg: err instanceof Error ? err.message : 'Registration failed.' });
    } finally {
      setPtBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 space-y-14">
      <SeoHead
        title="Community & Playtesting — Nylarion Studios"
        description="Subscribe for studio dispatches, register as a playtester, and read official Nylarion Studios announcements."
        path="/community"
      />

      <div>
        <p className="font-sub text-xs font-bold tracking-[0.28em] uppercase text-cyan-mist mb-2">
          Player Guild
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-bold ny-heading-gradient">
          Join the Nylarion Community
        </h1>
        <p className="mt-3 text-slate-300 max-w-2xl">
          Receive verified launch notifications, behind-the-scenes development notes, and closed testing invitations—no spam and no required public accounts.
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-8">
        {/* Newsletter & Release Notifications */}
        <form onSubmit={handleSubscribe} className="ny-panel-gold rounded-3xl p-7 space-y-5">
          <div className="flex items-center gap-3">
            <Bell className="w-6 h-6 text-gold" />
            <div>
              <h2 className="font-display text-2xl font-bold text-white">Studio Dispatches</h2>
              <p className="text-xs text-slate-400">
                Receive upcoming game release alerts and dev journal updates.
              </p>
            </div>
          </div>

          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={subTrap}
            onChange={(e) => setSubTrap(e.target.value)}
            className="hidden"
            aria-hidden="true"
          />

          <label className="block space-y-1.5 text-sm">
            <span className="font-sub text-xs uppercase tracking-wider text-slate-300">
              Email Address
            </span>
            <input
              type="email"
              required
              value={subEmail}
              onChange={(e) => setSubEmail(e.target.value)}
              placeholder="player@example.com"
              className="w-full rounded-xl bg-obsidian/90 border border-slate-700 px-4 py-3 text-white text-sm focus:border-cyan-electric outline-none"
            />
          </label>

          <label className="block space-y-1.5 text-sm">
            <span className="font-sub text-xs uppercase tracking-wider text-slate-300">
              Notification Focus
            </span>
            <select
              value={subInterest}
              onChange={(e) => setSubInterest(e.target.value)}
              className="w-full rounded-xl bg-obsidian/90 border border-slate-700 px-4 py-3 text-white text-sm focus:border-cyan-electric outline-none"
            >
              <option value="all">All Nylarion Studios News & Releases</option>
              <option value="hidzy">HIDZY Closed Testing & Launch</option>
              <option value="equinox">Equinox Development Milestones</option>
              <option value="nemesis">NEMESIS Concept Updates</option>
            </select>
          </label>

          {subStatus && (
            <div
              role="status"
              className={`rounded-xl p-3 text-xs flex items-center gap-2 ${
                subStatus.ok
                  ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-500/35'
                  : 'bg-red-500/15 text-red-200 border border-red-500/35'
              }`}
            >
              {subStatus.ok && <CheckCircle2 className="w-4 h-4 shrink-0" />}
              <span>{subStatus.msg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={subBusy}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-gold to-amber-500 text-obsidian font-sub font-bold text-xs tracking-[0.18em] uppercase hover:brightness-110 disabled:opacity-60 transition"
          >
            {subBusy ? 'Subscribing...' : 'Subscribe to Updates'}
          </button>
        </form>

        {/* Game Tester Registration */}
        <form onSubmit={handlePlaytest} className="ny-panel rounded-3xl p-7 space-y-4">
          <div className="flex items-center gap-3">
            <Users className="w-6 h-6 text-cyan-electric" />
            <div>
              <h2 className="font-display text-2xl font-bold text-white">Playtester Registration</h2>
              <p className="text-xs text-slate-400">
                Help test upcoming builds like HIDZY Closed Beta and future prototypes.
              </p>
            </div>
          </div>

          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={ptTrap}
            onChange={(e) => setPtTrap(e.target.value)}
            className="hidden"
            aria-hidden="true"
          />

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5 text-sm">
              <span className="font-sub text-xs uppercase tracking-wider text-slate-300">
                Name / Handle
              </span>
              <input
                type="text"
                required
                value={ptName}
                onChange={(e) => setPtName(e.target.value)}
                placeholder="Your handle"
                className="w-full rounded-xl bg-obsidian/90 border border-slate-700 px-3.5 py-2.5 text-white text-sm focus:border-cyan-electric outline-none"
              />
            </label>
            <label className="block space-y-1.5 text-sm">
              <span className="font-sub text-xs uppercase tracking-wider text-slate-300">
                Email
              </span>
              <input
                type="email"
                required
                value={ptEmail}
                onChange={(e) => setPtEmail(e.target.value)}
                placeholder="tester@example.com"
                className="w-full rounded-xl bg-obsidian/90 border border-slate-700 px-3.5 py-2.5 text-white text-sm focus:border-cyan-electric outline-none"
              />
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5 text-sm">
              <span className="font-sub text-xs uppercase tracking-wider text-slate-300">
                Primary Device
              </span>
              <select
                value={ptPlatform}
                onChange={(e) => setPtPlatform(e.target.value)}
                className="w-full rounded-xl bg-obsidian/90 border border-slate-700 px-3.5 py-2.5 text-white text-sm focus:border-cyan-electric outline-none"
              >
                <option value="Android">Android Phone / Tablet</option>
                <option value="Windows PC">Windows PC</option>
                <option value="Web">Web / Browser</option>
              </select>
            </label>

            <label className="block space-y-1.5 text-sm">
              <span className="font-sub text-xs uppercase tracking-wider text-slate-300">
                Project Interest
              </span>
              <select
                value={ptGame}
                onChange={(e) => setPtGame(e.target.value)}
                className="w-full rounded-xl bg-obsidian/90 border border-slate-700 px-3.5 py-2.5 text-white text-sm focus:border-cyan-electric outline-none"
              >
                {projects.map((p) => (
                  <option key={p.slug} value={p.title}>
                    {p.title}
                  </option>
                ))}
                <option value="All">Any Nylarion Playtest</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1.5 text-sm">
            <span className="font-sub text-xs uppercase tracking-wider text-slate-300">
              Device Model / Experience Notes (Optional)
            </span>
            <textarea
              rows={2}
              value={ptNotes}
              onChange={(e) => setPtNotes(e.target.value)}
              placeholder="e.g., Android 14 device, multiplayer stealth fan"
              className="w-full rounded-xl bg-obsidian/90 border border-slate-700 px-3.5 py-2 text-white text-sm focus:border-cyan-electric outline-none"
            />
          </label>

          {ptStatus && (
            <div
              role="status"
              className={`rounded-xl p-3 text-xs ${
                ptStatus.ok
                  ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-500/35'
                  : 'bg-red-500/15 text-red-200 border border-red-500/35'
              }`}
            >
              {ptStatus.msg}
            </div>
          )}

          <button
            type="submit"
            disabled={ptBusy}
            className="w-full py-3 rounded-xl bg-cyan-electric text-obsidian font-sub font-bold text-xs tracking-[0.18em] uppercase hover:bg-cyan-mist disabled:opacity-60 transition"
          >
            {ptBusy ? 'Submitting...' : 'Apply as Playtester'}
          </button>
        </form>
      </div>

      {/* Announcements & Direct Contact */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold text-white">Studio Announcements</h2>
        <div className="grid md:grid-cols-2 gap-5">
          {announcements.map((ann) => (
            <div key={ann.id} className="ny-panel rounded-2xl p-6 space-y-2">
              <div className="flex items-center justify-between text-xs font-sub uppercase tracking-wider">
                <span className="text-cyan-mist">{ann.tag}</span>
                <span className="text-slate-400">{ann.published_at}</span>
              </div>
              <h3 className="font-display text-lg font-bold text-white">{ann.title}</h3>
              <p className="text-sm text-slate-300">{ann.summary}</p>
            </div>
          ))}
        </div>
        <div className="ny-panel rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-sm text-slate-300">
            Official social community links will be published once opened. Direct studio email:
          </p>
          <a
            href="mailto:nylarionstudios@gmail.com"
            className="inline-flex items-center gap-2 font-sub text-sm font-bold text-gold hover:underline"
          >
            <Mail className="w-4 h-4" />
            nylarionstudios@gmail.com
          </a>
        </div>
      </section>
    </div>
  );
};

