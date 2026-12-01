import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CalendarClock, Rocket } from 'lucide-react';
import { SeoHead } from '../components/ui/SeoHead';
import { useStudio } from '../context/StudioContext';

function computeCountdown(isoDate: string): string | null {
  const target = Date.parse(isoDate);
  if (Number.isNaN(target)) return null;
  const diff = target - Date.now();
  if (diff <= 0) return 'Launched';
  const d = Math.floor(diff / 86_400_000);
  const h = Math.floor((diff % 86_400_000) / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  return `${d}d ${h}h ${m}m`;
}

export const LaunchCenterPage: React.FC = () => {
  const { projects, announcements } = useStudio();
  const [, setTick] = useState(0);

  useEffect(() => {
    const hasConfirmed = projects.some((p) => p.isConfirmedRelease);
    if (!hasConfirmed) return;
    const t = setInterval(() => setTick((v) => v + 1), 30_000);
    return () => clearInterval(t);
  }, [projects]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 space-y-12">
      <SeoHead
        title="Game Launch Center — Nylarion Studios"
        description="Official release readiness status, confirmed dates, and launch notifications for Nylarion Studios projects."
        path="/launch-center"
      />

      <div>
        <p className="font-sub text-xs font-bold tracking-[0.28em] uppercase text-gold mb-2">
          Release Readiness & Announcements
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-bold ny-heading-gradient">
          Game Launch Center
        </h1>
        <p className="mt-3 text-slate-300 max-w-2xl">
          Nylarion Studios only publishes countdowns when a release date is officially confirmed. Track each project’s current readiness and subscribe for launch alerts.
        </p>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {projects.map((p) => {
          const countdown = p.isConfirmedRelease ? computeCountdown(p.releaseDate) : null;
          return (
            <div key={p.slug} className="ny-panel rounded-3xl overflow-hidden flex flex-col justify-between">
              <div>
                <img
                  src={p.heroImage || '/assets/brand/nylarion-logo-lockup.jpg'}
                  alt={p.title}
                  className="w-full h-44 object-cover border-b border-slate-800"
                />
                <div className="p-6 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-2xl font-bold text-white">{p.title}</span>
                    <Rocket className="w-5 h-5 text-gold" />
                  </div>
                  <p className="text-xs font-sub uppercase tracking-wider text-cyan-mist">
                    {p.status}
                  </p>
                  <p className="text-sm text-slate-300 leading-relaxed">{p.futurePlans || p.summary}</p>
                </div>
              </div>

              <div className="px-6 pb-6 space-y-3">
                <div className="rounded-xl bg-obsidian/80 border border-slate-800 p-3.5 flex items-center justify-between">
                  <span className="text-xs text-slate-400 flex items-center gap-1.5">
                    <CalendarClock className="w-4 h-4 text-gold" />
                    {p.isConfirmedRelease ? 'Confirmed Date' : 'Release Window'}
                  </span>
                  <span className="font-sub text-xs font-bold text-white uppercase">
                    {countdown ? `${p.releaseDate} (${countdown})` : p.releaseDate}
                  </span>
                </div>
                <div className="flex gap-2">
                  <Link
                    to={`/games/${p.slug}`}
                    className="flex-1 text-center py-2.5 rounded-xl bg-cyan-electric text-obsidian font-sub font-bold text-xs uppercase tracking-wider"
                  >
                    Project Page
                  </Link>
                  <Link
                    to="/community"
                    className="px-4 py-2.5 rounded-xl border border-gold/40 text-gold font-sub font-bold text-xs uppercase tracking-wider inline-flex items-center gap-1"
                  >
                    <Bell className="w-3.5 h-3.5" /> Notify
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {announcements.length > 0 && (
        <section className="ny-panel-gold rounded-3xl p-7 space-y-4">
          <h2 className="font-display text-2xl font-bold text-white">Launch Dispatches</h2>
          <div className="grid md:grid-cols-2 gap-4">
            {announcements.map((a) => (
              <div key={a.id} className="rounded-2xl bg-obsidian/70 border border-slate-800 p-4">
                <span className="font-sub text-[11px] font-bold uppercase tracking-wider text-gold">
                  {a.tag} · {a.published_at}
                </span>
                <h3 className="font-display text-lg font-bold text-white mt-1">{a.title}</h3>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">{a.summary}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

