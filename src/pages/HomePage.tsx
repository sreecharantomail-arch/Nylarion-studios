import React, { lazy, Suspense, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Compass, Cpu, Flame, Gamepad2, Layers, Sparkles } from 'lucide-react';
import { SeoHead } from '../components/ui/SeoHead';
import { useStudio } from '../context/StudioContext';

const RealmScene = lazy(() =>
  import('../three/RealmScene').then((m) => ({ default: m.RealmScene }))
);

export const HomePage: React.FC = () => {
  const { projects, announcements, sections, askStudioGuide } = useStudio();
  const contentRef = useRef<HTMLDivElement>(null);

  const featuredProject = projects.find((p) => p.featured) || projects[0];
  const latestAnnouncement = announcements[0];
  const identity = sections.identity;

  const scrollToContent = () => {
    contentRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div>
      <SeoHead
        title="Nylarion Studios — Play Beyond Reality"
        description="Independent game development studio crafting living fantasy worlds, original games (HIDZY, Equinox, NEMESIS), and creative interactive technology."
        path="/"
      />

      {/* 5-Chapter Seamless Cinematic 3D Realm Hero */}
      <Suspense
        fallback={
          <div className="min-h-[75vh] flex flex-col items-center justify-center bg-obsidian px-6 text-center">
            <img
              src="/assets/brand/nylarion-logo-lockup.jpg"
              alt="Nylarion Studios"
              className="w-72 rounded-xl mb-6 border border-cyan-electric/25"
            />
            <h1 className="font-display text-3xl font-bold ny-heading-gradient mb-2">
              Nylarion Studios
            </h1>
            <p className="font-sub text-xs tracking-[0.28em] uppercase text-cyan-mist">
              Awakening the Nylarion Realm...
            </p>
          </div>
        }
      >
        <RealmScene compactHero onEnterStudio={scrollToContent} />
      </Suspense>

      {/* Main Connected Studio Universe Sections */}
      <div ref={contentRef} className="max-w-7xl mx-auto px-4 sm:px-6 pt-16 space-y-24">
        {/* Studio Branding + Latest Announcement + Featured Project */}
        <section aria-labelledby="home-studio-heading" className="grid lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 ny-panel-gold rounded-3xl p-8 flex flex-col justify-between">
            <div>
              <span className="inline-block font-sub text-xs font-bold tracking-[0.28em] uppercase text-gold mb-3">
                Independent Game Development Studio · Est. 2026
              </span>
              <h2
                id="home-studio-heading"
                className="font-display text-3xl sm:text-4xl font-bold text-white leading-tight"
              >
                Crafting Worlds Where Imagination Meets Technical Precision
              </h2>
              <p className="mt-4 text-slate-300 leading-relaxed">
                {identity?.body ||
                  'Nylarion Studios is an independent game development studio dedicated to building immersive games and creative digital experiences across mobile, PC, and interactive web platforms.'}
              </p>
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/universe"
                className="px-5 py-3 rounded-xl bg-gradient-to-r from-gold to-amber-500 text-obsidian font-sub font-bold text-xs tracking-[0.16em] uppercase inline-flex items-center gap-2 shadow-gold hover:brightness-110 transition"
              >
                <Compass className="w-4 h-4" />
                Explore Full 3D Realm
              </Link>
              <Link
                to="/games"
                className="px-5 py-3 rounded-xl border border-cyan-electric/45 bg-midnight text-cyan-mist font-sub font-bold text-xs tracking-[0.16em] uppercase inline-flex items-center gap-2 hover:bg-cyan-electric/10 transition"
              >
                <Gamepad2 className="w-4 h-4" />
                Our Games
              </Link>
              <button
                type="button"
                onClick={() => askStudioGuide('Give me a tour of Nylarion Studios projects.')}
                className="px-5 py-3 rounded-xl border border-slate-700 text-slate-200 font-sub font-semibold text-xs tracking-[0.16em] uppercase inline-flex items-center gap-2 hover:border-gold/50 hover:text-gold transition"
              >
                <Sparkles className="w-4 h-4 text-gold" />
                Ask Studio Guide
              </button>
            </div>
          </div>

          {/* Latest Studio Dispatch */}
          <div className="lg:col-span-5 ny-panel rounded-3xl p-7 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <span className="font-sub text-xs font-bold tracking-[0.24em] uppercase text-cyan-mist">
                  Latest Announcement
                </span>
                {latestAnnouncement && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-sub font-bold uppercase bg-cyan-electric/15 text-cyan-mist border border-cyan-electric/30">
                    {latestAnnouncement.tag}
                  </span>
                )}
              </div>

              {latestAnnouncement ? (
                <>
                  <h3 className="font-display text-xl font-bold text-white mb-2">
                    {latestAnnouncement.title}
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed mb-3">
                    {latestAnnouncement.summary}
                  </p>
                  {latestAnnouncement.body && (
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {latestAnnouncement.body}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-slate-400">Studio announcements will appear here.</p>
              )}
            </div>

            <div className="mt-6 pt-5 border-t border-slate-800 flex items-center justify-between">
              <span className="text-xs font-sub tracking-wider text-slate-400">
                {latestAnnouncement?.published_at || '2026'}
              </span>
              <Link
                to="/journal"
                className="text-xs font-sub font-bold tracking-wider uppercase text-gold hover:underline inline-flex items-center gap-1"
              >
                Development Journal <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </section>

        {/* Featured Game Showcase */}
        {featuredProject && (
          <section aria-labelledby="featured-game-heading">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <p className="font-sub text-xs font-bold tracking-[0.28em] uppercase text-gold mb-1">
                  Featured Project
                </p>
                <h2 id="featured-game-heading" className="font-display text-3xl font-bold text-white">
                  Inside the Portfolio
                </h2>
              </div>
              <Link
                to="/games"
                className="font-sub text-xs font-bold tracking-[0.18em] uppercase text-cyan-mist hover:text-white inline-flex items-center gap-1.5"
              >
                View All {projects.length} Projects <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="ny-panel rounded-3xl overflow-hidden grid lg:grid-cols-12">
              <div className="lg:col-span-6 relative min-h-[280px] bg-midnight">
                <img
                  src={featuredProject.heroImage || '/assets/brand/nylarion-logo-lockup.jpg'}
                  alt={`${featuredProject.title} key artwork`}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-obsidian/80 hidden lg:block" />
              </div>
              <div className="lg:col-span-6 p-8 flex flex-col justify-between space-y-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-3">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-sub font-bold uppercase bg-gold/15 text-gold border border-gold/35">
                      {featuredProject.status}
                    </span>
                    <span className="text-xs font-sub uppercase tracking-wider text-cyan-mist">
                      {featuredProject.genre}
                    </span>
                  </div>
                  <h3 className="font-display text-3xl font-bold text-white mb-3">
                    {featuredProject.title}
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed mb-4">
                    {featuredProject.summary}
                  </p>
                  <ul className="space-y-1.5 text-xs text-slate-300">
                    {featuredProject.features.slice(0, 3).map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <span className="text-cyan-electric mt-0.5">&#9670;</span>
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap gap-3 pt-2">
                  <Link
                    to={`/games/${featuredProject.slug}`}
                    className="px-5 py-2.5 rounded-xl bg-cyan-electric text-obsidian font-sub font-bold text-xs tracking-[0.16em] uppercase hover:bg-cyan-mist transition"
                  >
                    Open {featuredProject.title} Page
                  </Link>
                  <Link
                    to="/launch-center"
                    className="px-5 py-2.5 rounded-xl border border-slate-700 text-slate-200 font-sub font-semibold text-xs tracking-[0.16em] uppercase hover:border-gold/50 hover:text-gold transition"
                  >
                    Launch Center
                  </Link>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Quick Realms Grid connecting to every Studio Pillar */}
        <section aria-labelledby="realms-nav-heading">
          <div className="mb-8">
            <p className="font-sub text-xs font-bold tracking-[0.28em] uppercase text-cyan-mist mb-1">
              Discover Nylarion
            </p>
            <h2 id="realms-nav-heading" className="font-display text-3xl font-bold text-white">
              Pillars of Our Universe
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <Link
              to="/technology"
              className="ny-panel rounded-2xl p-6 hover:border-cyan-electric/45 transition group"
            >
              <Cpu className="w-8 h-8 text-cyan-electric mb-4 group-hover:scale-110 transition" />
              <h3 className="font-display text-xl font-bold text-white mb-2">Studio Technology</h3>
              <p className="text-sm text-slate-300 leading-relaxed mb-4">
                Explore the actual engines and tools powering our projects: Godot 4.7, Unreal Engine 5.8 C++, Three.js, and Node.js.
              </p>
              <span className="font-sub text-xs font-bold tracking-wider uppercase text-cyan-mist">
                Inspect Stack &rarr;
              </span>
            </Link>

            <Link
              to="/process"
              className="ny-panel rounded-2xl p-6 hover:border-gold/45 transition group"
            >
              <Layers className="w-8 h-8 text-gold mb-4 group-hover:scale-110 transition" />
              <h3 className="font-display text-xl font-bold text-white mb-2">Creative Process</h3>
              <p className="text-sm text-slate-300 leading-relaxed mb-4">
                Follow how every Nylarion world evolves from raw spark and research to playable prototypes, QA, and release.
              </p>
              <span className="font-sub text-xs font-bold tracking-wider uppercase text-gold">
                View 8-Stage Pipeline &rarr;
              </span>
            </Link>

            <Link
              to="/idea-forge"
              className="ny-panel rounded-2xl p-6 hover:border-cyan-electric/45 transition group"
            >
              <Flame className="w-8 h-8 text-gold-bright mb-4 group-hover:scale-110 transition" />
              <h3 className="font-display text-xl font-bold text-white mb-2">Idea Forge AI</h3>
              <p className="text-sm text-slate-300 leading-relaxed mb-4">
                Generate structured game concepts, characters, fantasy realms, and mission hooks in our creative AI workshop.
              </p>
              <span className="font-sub text-xs font-bold tracking-wider uppercase text-cyan-mist">
                Enter Forge &rarr;
              </span>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
};
