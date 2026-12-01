import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { SeoHead } from '../components/ui/SeoHead';

const PROCESS_STAGES = [
  {
    step: '01',
    title: 'Idea',
    summary: 'Originating a distinctive core fantasy, mood, or mechanical question.',
    detail:
      'Every Nylarion world begins with a clear player emotion—whether stealth tension across shadowed ruins or bonding with wild horses in open wilderness.',
  },
  {
    step: '02',
    title: 'Research',
    summary: 'Technical feasibility, engine selection, and audience ergonomics.',
    detail:
      'We evaluate engine trade-offs (Godot 4.7 vs Unreal Engine 5.8), networking models, target hardware constraints, and platform compliance early.',
  },
  {
    step: '03',
    title: 'Concept',
    summary: 'Visual direction, world rules, wireframes, and character/creature studies.',
    detail:
      'Concept art such as the armored white steed and UI flow wireframes (like NEMESIS) align tone and player flow before heavy production.',
  },
  {
    step: '04',
    title: 'Design',
    summary: 'System specifications, locomotion states, balance, and UX architecture.',
    detail:
      'Data models, state machines, control layouts, and multiplayer rules are explicitly designed so systems remain modular and maintainable.',
  },
  {
    step: '05',
    title: 'Prototype',
    summary: 'Playable grayboxes proving movement feel and core loops fast.',
    detail:
      'Rather than building sprawling empty content, we prove core interaction first—such as Equinox’s six-gait horse foundation and breed data assets.',
  },
  {
    step: '06',
    title: 'Development',
    summary: 'Authoritative backend services, art integration, audio, and UI craft.',
    detail:
      'Production modules, persistent saves, native plugins, and cinematic shaders are built cleanly with strict code reviews and security boundaries.',
  },
  {
    step: '07',
    title: 'Testing',
    summary: 'Automated regression suites, security audits, load stress, and device QA.',
    detail:
      'Inspired by HIDZY’s 14 headless suites and Node test verification, we treat QA and security auditing as mandatory release gates.',
  },
  {
    step: '08',
    title: 'Release',
    summary: 'Controlled rollouts, telemetry opt-in respect, and post-launch evolution.',
    detail:
      'Releases happen only after signing, privacy compliance, and real-hardware checks clear—followed by transparent community updates.',
  },
];

export const ProcessPage: React.FC = () => {
  const [activeIdx, setActiveIdx] = useState(0);
  const current = PROCESS_STAGES[activeIdx];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 space-y-12">
      <SeoHead
        title="Creative Process — Nylarion Studios"
        description="Interactive eight-stage pipeline from initial Idea through Research, Concept, Design, Prototype, Development, Testing, and Release."
        path="/process"
      />

      <div>
        <p className="font-sub text-xs font-bold tracking-[0.28em] uppercase text-gold mb-2">
          How Worlds Are Forged
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-bold ny-heading-gradient">
          Creative Process Pipeline
        </h1>
        <p className="mt-3 text-slate-300 max-w-2xl">
          Select any stage along our eight-step timeline to inspect how Nylarion Studios moves an idea from raw spark to verified release.
        </p>
      </div>

      {/* Interactive Timeline Selector */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        {PROCESS_STAGES.map((stage, idx) => {
          const active = idx === activeIdx;
          return (
            <button
              key={stage.step}
              type="button"
              onClick={() => setActiveIdx(idx)}
              className={`text-left p-3.5 rounded-2xl border transition ${
                active
                  ? 'ny-panel-gold border-gold text-white shadow-gold'
                  : 'ny-panel text-slate-400 hover:text-white hover:border-cyan-electric/45'
              }`}
            >
              <span className="block font-tech text-xs text-gold mb-1">{stage.step}</span>
              <span className="block font-sub text-sm font-bold uppercase tracking-wider">
                {stage.title}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active Stage Detail Card */}
      <div className="ny-panel-gold rounded-3xl p-8 sm:p-10 grid lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-3 text-center lg:text-left">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-gold/15 border border-gold/40 font-tech text-3xl font-extrabold text-gold">
            {current.step}
          </div>
          <p className="font-sub text-xs tracking-[0.26em] uppercase text-cyan-mist mt-4">
            Stage {activeIdx + 1} of {PROCESS_STAGES.length}
          </p>
        </div>

        <div className="lg:col-span-9 space-y-4">
          <h2 className="font-display text-3xl font-bold text-white">{current.title}</h2>
          <p className="text-base font-medium text-gold-bright">{current.summary}</p>
          <p className="text-sm text-slate-300 leading-relaxed">{current.detail}</p>
          <div className="pt-3 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setActiveIdx((i) => (i + 1) % PROCESS_STAGES.length)}
              className="px-4 py-2 rounded-lg bg-cyan-electric text-obsidian font-sub font-bold text-xs uppercase tracking-wider"
            >
              Next Stage &rarr;
            </button>
            <Link
              to="/idea-forge"
              className="px-4 py-2 rounded-lg border border-gold/40 text-gold font-sub font-bold text-xs uppercase tracking-wider hover:bg-gold/10 transition"
            >
              Try Idea Forge
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

