import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Gamepad2 } from 'lucide-react';
import { SeoHead } from '../components/ui/SeoHead';
import { useStudio } from '../context/StudioContext';

export const GamesPage: React.FC = () => {
  const { projects, loading, error } = useStudio();
  const [filter, setFilter] = useState<'all' | 'active' | 'concept'>('all');

  const filtered = useMemo(() => {
    if (filter === 'all') return projects;
    if (filter === 'concept') {
      return projects.filter((p) => p.status.toLowerCase().includes('concept'));
    }
    return projects.filter((p) => !p.status.toLowerCase().includes('concept'));
  }, [projects, filter]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 space-y-10">
      <SeoHead
        title="Our Games — Nylarion Studios"
        description="Explore verified projects from Nylarion Studios including HIDZY, Equinox, and NEMESIS."
        path="/games"
      />

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <p className="font-sub text-xs font-bold tracking-[0.28em] uppercase text-gold mb-2">
            Interactive Portfolio
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-bold ny-heading-gradient">
            Worlds in Creation
          </h1>
          <p className="mt-3 text-slate-300 max-w-2xl">
            Every title below reflects real, verified projects inside Nylarion Studios’ development pipeline, shown with honest current development status.
          </p>
        </div>

        <div className="flex gap-2">
          {[
            { id: 'all', label: 'All Worlds' },
            { id: 'active', label: 'Active Builds' },
            { id: 'concept', label: 'Early Concepts' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as 'all' | 'active' | 'concept')}
              className={`px-4 py-2 rounded-lg font-sub text-xs font-bold tracking-wider uppercase border transition ${
                filter === tab.id
                  ? 'bg-cyan-electric text-obsidian border-cyan-electric'
                  : 'bg-midnight text-slate-300 border-slate-800 hover:border-cyan-electric/45'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="grid md:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="ny-panel rounded-2xl h-96 animate-pulse" />
          ))}
        </div>
      )}

      {error && (
        <div className="ny-panel rounded-2xl p-6 border-red-500/40 text-red-200 text-sm">
          {error}
        </div>
      )}

      {!loading && !error && (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-7">
          {filtered.map((game) => (
            <article
              key={game.slug}
              className="ny-panel rounded-3xl overflow-hidden flex flex-col justify-between group hover:border-gold/45 transition"
            >
              <div>
                <div className="relative h-52 bg-midnight overflow-hidden">
                  <img
                    src={game.heroImage || '/assets/brand/nylarion-logo-lockup.jpg'}
                    alt={`${game.title} artwork`}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-obsidian via-transparent to-transparent" />
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[11px] font-sub font-bold uppercase tracking-wider bg-obsidian/85 text-gold border border-gold/40">
                    {game.status}
                  </span>
                </div>

                <div className="p-6 space-y-3">
                  <p className="font-sub text-xs font-semibold tracking-[0.18em] uppercase text-cyan-mist flex items-center gap-1.5">
                    <Gamepad2 className="w-3.5 h-3.5" />
                    {game.genre}
                  </p>
                  <h2 className="font-display text-2xl font-bold text-white">{game.title}</h2>
                  <p className="text-sm text-slate-300 leading-relaxed">{game.summary}</p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {game.platforms.map((plat) => (
                      <span
                        key={plat}
                        className="px-2 py-0.5 rounded bg-abyss border border-slate-700/80 text-[11px] font-sub text-slate-300"
                      >
                        {plat}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="px-6 pb-6 pt-3 border-t border-slate-800/70 flex items-center justify-between">
                <span className="text-xs text-slate-400">
                  {game.isConfirmedRelease ? game.releaseDate : 'Release Unconfirmed'}
                </span>
                <Link
                  to={`/games/${game.slug}`}
                  className="inline-flex items-center gap-1.5 font-sub text-xs font-bold tracking-wider uppercase text-gold hover:text-gold-bright"
                >
                  Inspect Game <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

