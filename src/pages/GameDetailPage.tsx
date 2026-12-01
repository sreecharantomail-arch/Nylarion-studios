import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, CheckCircle2, Film, Layers, MonitorSmartphone, Sparkles } from 'lucide-react';
import { SeoHead } from '../components/ui/SeoHead';
import { useStudio } from '../context/StudioContext';
import { api } from '../services/api';
import type { GameProject, JournalEntry } from '../types/studio';

export const GameDetailPage: React.FC = () => {
  const { slug = '' } = useParams();
  const { askStudioGuide } = useStudio();
  const [project, setProject] = useState<GameProject | null>(null);
  const [updates, setUpdates] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeShot, setActiveShot] = useState<number>(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getProjectDetail(slug)
      .then((res) => {
        if (!active) return;
        setProject(res.project);
        setUpdates(res.updates);
        setActiveShot(0);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load project.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-14">
        <div className="ny-panel rounded-3xl h-96 animate-pulse" />
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-16 text-center space-y-4">
        <h1 className="font-display text-3xl font-bold text-white">Project Not Found</h1>
        <p className="text-slate-400">{error || 'This game record does not exist.'}</p>
        <Link
          to="/games"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-electric text-obsidian font-sub font-bold text-xs uppercase tracking-wider"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Portfolio
        </Link>
      </div>
    );
  }

  const gallery =
    project.screenshots.length > 0
      ? project.screenshots
      : [{ url: project.heroImage || '/assets/brand/nylarion-logo-lockup.jpg', caption: project.title }];
  const currentShot = gallery[activeShot] || gallery[0];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 space-y-14">
      <SeoHead
        title={`${project.title} — Nylarion Studios`}
        description={project.summary}
        path={`/games/${project.slug}`}
      />

      <div>
        <Link
          to="/games"
          className="inline-flex items-center gap-1.5 text-xs font-sub font-bold tracking-wider uppercase text-cyan-mist hover:text-white mb-6"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Portfolio
        </Link>

        {/* Hero Banner */}
        <div className="ny-panel-gold rounded-3xl overflow-hidden grid lg:grid-cols-12">
          <div className="lg:col-span-7 relative min-h-[300px] bg-midnight">
            <img
              src={currentShot.url}
              alt={currentShot.caption || project.title}
              className="w-full h-full object-cover max-h-[460px]"
            />
            <div className="absolute bottom-3 left-3 right-3 px-3 py-1.5 rounded-lg bg-obsidian/80 backdrop-blur-sm text-xs text-slate-200 border border-white/10">
              {currentShot.caption}
            </div>
          </div>

          <div className="lg:col-span-5 p-7 flex flex-col justify-between space-y-5">
            <div>
              <div className="flex flex-wrap gap-2 mb-3">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-sub font-bold uppercase bg-gold/20 text-gold border border-gold/40">
                  {project.status}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-sub font-semibold uppercase bg-cyan-electric/15 text-cyan-mist border border-cyan-electric/30">
                  {project.genre}
                </span>
              </div>
              <h1 className="font-display text-4xl font-bold text-white">{project.title}</h1>
              <p className="text-sm font-sub tracking-wide text-gold-bright mt-1">{project.tagline}</p>
              <p className="text-sm text-slate-300 leading-relaxed mt-4">{project.summary}</p>
            </div>

            <div className="space-y-2 text-xs border-t border-slate-800 pt-4">
              <div className="flex items-center justify-between text-slate-300">
                <span className="flex items-center gap-1.5 text-slate-400">
                  <MonitorSmartphone className="w-4 h-4 text-cyan-electric" /> Platforms
                </span>
                <span className="font-medium text-right">{project.platforms.join(', ')}</span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span className="flex items-center gap-1.5 text-slate-400">
                  <Calendar className="w-4 h-4 text-gold" /> Release Status
                </span>
                <span className="font-medium text-right">
                  {project.isConfirmedRelease ? project.releaseDate : project.releaseDate || 'Unconfirmed'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => askStudioGuide(`Tell me more about ${project.title}`)}
                className="px-4 py-2 rounded-xl bg-cyan-electric text-obsidian font-sub font-bold text-xs tracking-wider uppercase inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" /> Ask Nylarion AI
              </button>
              <Link
                to="/community"
                className="px-4 py-2 rounded-xl border border-gold/40 text-gold font-sub font-bold text-xs tracking-wider uppercase hover:bg-gold/10 transition"
              >
                Join Playtest Alerts
              </Link>
            </div>
          </div>
        </div>

        {/* Gallery Switcher */}
        {gallery.length > 1 && (
          <div className="mt-4 flex gap-3 overflow-x-auto pb-2">
            {gallery.map((shot, idx) => (
              <button
                key={`${shot.url}-${idx}`}
                type="button"
                onClick={() => setActiveShot(idx)}
                className={`shrink-0 w-36 h-20 rounded-xl overflow-hidden border transition ${
                  idx === activeShot
                    ? 'border-gold shadow-gold'
                    : 'border-slate-800 opacity-70 hover:opacity-100'
                }`}
              >
                <img src={shot.url} alt={shot.caption} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Story, Gameplay & Verified Features */}
      <section className="grid lg:grid-cols-3 gap-6">
        <div className="ny-panel rounded-2xl p-6 space-y-3">
          <h2 className="font-display text-xl font-bold text-white">Story & World</h2>
          <p className="text-sm text-slate-300 leading-relaxed">{project.story || project.summary}</p>
        </div>

        <div className="ny-panel rounded-2xl p-6 space-y-3">
          <h2 className="font-display text-xl font-bold text-white">Gameplay Architecture</h2>
          <p className="text-sm text-slate-300 leading-relaxed">{project.gameplay || project.summary}</p>
        </div>

        <div className="ny-panel rounded-2xl p-6 space-y-3">
          <h2 className="font-display text-xl font-bold text-white">Verified Features</h2>
          <ul className="space-y-2 text-sm text-slate-300">
            {project.features.map((feat) => (
              <li key={feat} className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-cyan-electric shrink-0 mt-0.5" />
                <span>{feat}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Tech Stack, Trailer Status & Future Plans */}
      <section className="grid md:grid-cols-2 gap-6">
        <div className="ny-panel rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
            <Layers className="w-5 h-5 text-cyan-electric" />
            Technology & Future Plans
          </h2>
          <div className="flex flex-wrap gap-2">
            {project.techStack.map((tech) => (
              <span
                key={tech}
                className="px-3 py-1 rounded-lg bg-abyss border border-cyan-electric/25 text-xs font-sub text-cyan-mist"
              >
                {tech}
              </span>
            ))}
          </div>
          {project.futurePlans && (
            <p className="text-sm text-slate-300 leading-relaxed pt-2 border-t border-slate-800">
              <strong className="text-gold">Roadmap Focus:</strong> {project.futurePlans}
            </p>
          )}
        </div>

        <div className="ny-panel rounded-2xl p-6 space-y-3">
          <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
            <Film className="w-5 h-5 text-gold" />
            Trailer & Media Showcase
          </h2>
          {project.trailerUrl ? (
            <video
              controls
              preload="none"
              className="w-full rounded-xl border border-slate-700"
              src={project.trailerUrl}
            />
          ) : (
            <div className="rounded-xl border border-dashed border-slate-700 bg-obsidian/60 p-6 text-center space-y-2">
              <p className="font-sub text-xs font-bold tracking-[0.22em] uppercase text-gold">
                Official Trailer In Production
              </p>
              <p className="text-xs text-slate-400">
                No unverified trailer footage is published yet. Subscribe in Community to be notified when gameplay video goes live.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Related Development Updates */}
      {updates.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-white">Development Updates</h2>
          <div className="grid md:grid-cols-2 gap-5">
            {updates.map((u) => (
              <article key={u.id} className="ny-panel rounded-2xl p-6 space-y-2">
                <div className="flex items-center justify-between text-xs font-sub uppercase tracking-wider text-gold">
                  <span>{u.stage}</span>
                  <span className="text-slate-400">{u.published_at}</span>
                </div>
                <h3 className="font-display text-lg font-bold text-white">{u.title}</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{u.content}</p>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

