import React, { lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import { SeoHead } from '../components/ui/SeoHead';
import { useStudio } from '../context/StudioContext';
import { CHAPTERS } from '../three/chapters/chapterConfigs';
import type { ChapterId } from '../types/studio';

const RealmScene = lazy(() =>
  import('../three/RealmScene').then((m) => ({ default: m.RealmScene }))
);

export const UniversePage: React.FC = () => {
  const { activeChapter, setActiveChapter } = useStudio();

  return (
    <div>
      <SeoHead
        title="3D Fantasy Realm — Nylarion Studios"
        description="Journey across seven connected 3D realms guided by the white armored steed of Nylarion Studios."
        path="/universe"
      />

      <Suspense
        fallback={
          <div className="min-h-[82vh] flex items-center justify-center bg-obsidian">
            <p className="font-sub text-sm tracking-[0.25em] uppercase text-cyan-mist">
              Loading 3D Realm...
            </p>
          </div>
        }
      >
        <RealmScene />
      </Suspense>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12">
        <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="font-sub text-xs font-bold tracking-[0.26em] uppercase text-gold">
              Realm Atlas
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Seven Connected Realms &amp; Citadels
            </h2>
          </div>
          <div className="flex flex-wrap gap-4 items-center">
            <Link
              to="/planet"
              className="px-3.5 py-1.5 rounded-lg border border-gold/50 bg-gold/10 text-xs font-sub font-bold tracking-[0.18em] uppercase text-gold hover:bg-gold hover:text-obsidian transition"
            >
              Open Spherical Planet World &rarr;
            </Link>
            <Link
              to="/games"
              className="text-xs font-sub font-bold tracking-[0.18em] uppercase text-cyan-mist hover:underline"
            >
              Jump to Game Portfolio &rarr;
            </Link>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-4">
          {([1, 2, 3, 4, 5, 6, 7] as ChapterId[]).map((id) => {
            const c = CHAPTERS[id];
            const selected = activeChapter === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveChapter(id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`text-left rounded-2xl p-5 border transition ${
                  selected
                    ? 'ny-panel-gold border-gold/60'
                    : 'ny-panel hover:border-cyan-electric/45'
                }`}
              >
                <span className="font-sub text-[11px] font-bold tracking-[0.22em] uppercase text-gold">
                  Chapter {c.roman}
                </span>
                <h3 className="font-display text-lg font-bold text-white mt-1">{c.name}</h3>
                <p className="text-xs text-slate-400 mt-2 leading-relaxed">{c.description}</p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};

