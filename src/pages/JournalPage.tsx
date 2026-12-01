import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen } from 'lucide-react';
import { SeoHead } from '../components/ui/SeoHead';
import { useStudio } from '../context/StudioContext';
import { api } from '../services/api';
import type { JournalEntry } from '../types/studio';

export const JournalPage: React.FC = () => {
  const { projects } = useStudio();
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [selectedProject, setSelectedProject] = useState<string>('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getJournal(selectedProject || undefined)
      .then((res) => {
        if (active) setEntries(res.entries);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedProject]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 space-y-10">
      <SeoHead
        title="Game Development Journal — Nylarion Studios"
        description="Follow authentic development logs, milestones, prototypes, and engineering insights across Nylarion Studios projects."
        path="/journal"
      />

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <p className="font-sub text-xs font-bold tracking-[0.28em] uppercase text-gold mb-2">
            Game Development Journey
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-bold ny-heading-gradient">
            Development Journal
          </h1>
          <p className="mt-3 text-slate-300 max-w-2xl">
            Transparent engineering logs spanning concept creation, gameplay systems, testing suites, and studio milestones.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedProject('')}
            className={`px-3.5 py-2 rounded-lg font-sub text-xs font-bold uppercase tracking-wider border ${
              selectedProject === ''
                ? 'bg-cyan-electric text-obsidian border-cyan-electric'
                : 'bg-midnight text-slate-300 border-slate-800'
            }`}
          >
            All Logs
          </button>
          {projects.map((p) => (
            <button
              key={p.slug}
              type="button"
              onClick={() => setSelectedProject(p.slug)}
              className={`px-3.5 py-2 rounded-lg font-sub text-xs font-bold uppercase tracking-wider border ${
                selectedProject === p.slug
                  ? 'bg-cyan-electric text-obsidian border-cyan-electric'
                  : 'bg-midnight text-slate-300 border-slate-800 hover:border-cyan-electric/45'
              }`}
            >
              {p.title}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="grid md:grid-cols-2 gap-6">
          {[1, 2].map((n) => (
            <div key={n} className="ny-panel rounded-2xl h-64 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-7">
          {entries.map((entry) => (
            <article key={entry.id} className="ny-panel rounded-3xl overflow-hidden flex flex-col">
              {entry.media_url && (
                <img
                  src={entry.media_url}
                  alt={entry.title}
                  loading="lazy"
                  className="w-full h-48 object-cover border-b border-slate-800"
                />
              )}
              <div className="p-7 flex-1 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-sub uppercase tracking-wider mb-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-gold/15 text-gold border border-gold/30">
                      {entry.stage}
                    </span>
                    <span className="text-slate-400">
                      {entry.published_at} · {entry.author_label}
                    </span>
                  </div>
                  <h2 className="font-display text-2xl font-bold text-white mb-2">{entry.title}</h2>
                  <p className="text-sm text-cyan-mist/90 mb-3">{entry.summary}</p>
                  <p className="text-sm text-slate-300 leading-relaxed">{entry.content}</p>
                </div>

                {entry.project_slug && (
                  <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between">
                    <span className="text-xs text-slate-400 inline-flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-cyan-electric" />
                      Project Log
                    </span>
                    <Link
                      to={`/games/${entry.project_slug}`}
                      className="text-xs font-sub font-bold tracking-wider uppercase text-gold hover:underline"
                    >
                      View {entry.project_slug.toUpperCase()} &rarr;
                    </Link>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

