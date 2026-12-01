import React, { useState } from 'react';
import { Check, Copy, Flame, Sparkles } from 'lucide-react';
import { SeoHead } from '../components/ui/SeoHead';
import { api } from '../services/api';
import type { ForgeResponse } from '../types/studio';

const CATEGORIES = [
  'Game Concept',
  'Character Concept',
  'Fantasy World',
  'Story Idea',
  'Game Mechanics',
  'Mission Idea',
  'Environment Concept',
  'Creative Dev Suggestion',
];

const GENRES = ['Dark Fantasy Action', 'Stealth Multiplayer', 'Open-World Adventure', 'AI Fighting', 'Tactical RPG'];
const TONES = ['Atmospheric', 'Mythic', 'Tactical', 'Whimsical Mystery', 'High-Stakes'];

export const IdeaForgePage: React.FC = () => {
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [genre, setGenre] = useState(GENRES[0]);
  const [tone, setTone] = useState(TONES[0]);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ForgeResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const handleForge = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      api.trackEvent('forge_generate', '/idea-forge', { category, genre });
      const res = await api.forgeConcept({ category, genre, tone, prompt });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to forge concept right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    const c = result.concept;
    const text = [
      `[${result.notice}]`,
      `Title: ${c.title}`,
      `Type: ${c.conceptType}`,
      `Premise: ${c.premise}`,
      `World Hook: ${c.worldHook}`,
      `Core Mechanics:\n- ${c.coreMechanics.join('\n- ')}`,
      `Visual Direction: ${c.visualDirection}`,
      `Next Prototype Step: ${c.nextPrototypeStep}`,
    ].join('\n\n');
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 space-y-10">
      <SeoHead
        title="Idea Forge AI — Nylarion Studios"
        description="Brainstorm structured game concepts, characters, fantasy worlds, missions, and mechanics with Nylarion Idea Forge."
        path="/idea-forge"
      />

      <div>
        <p className="font-sub text-xs font-bold tracking-[0.28em] uppercase text-gold mb-2">
          Creative AI Workshop
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-bold ny-heading-gradient">
          Nylarion Idea Forge
        </h1>
        <p className="mt-3 text-slate-300 max-w-2xl">
          Spark original game concepts, world hooks, characters, and mission designs. Note: outputs forged here are creative brainstorms and are distinct from official Nylarion Studios games.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-8">
        <form onSubmit={handleForge} className="lg:col-span-5 ny-panel rounded-3xl p-7 space-y-5">
          <div className="flex items-center gap-2.5 text-gold">
            <Flame className="w-5 h-5" />
            <h2 className="font-display text-xl font-bold text-white">Forge Parameters</h2>
          </div>

          <label className="block space-y-1.5">
            <span className="font-sub text-xs uppercase tracking-wider text-slate-300">
              Concept Category
            </span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl bg-obsidian/90 border border-slate-700 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-electric"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>

          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="font-sub text-xs uppercase tracking-wider text-slate-300">Genre</span>
              <select
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full rounded-xl bg-obsidian/90 border border-slate-700 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-electric"
              >
                {GENRES.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="font-sub text-xs uppercase tracking-wider text-slate-300">Tone</span>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full rounded-xl bg-obsidian/90 border border-slate-700 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-electric"
              >
                {TONES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="font-sub text-xs uppercase tracking-wider text-slate-300">
              Creative Spark *
            </span>
            <textarea
              required
              minLength={4}
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g., A guardian white steed crossing drowned sapphire ruins to restore lost beacons..."
              className="w-full rounded-xl bg-obsidian/90 border border-slate-700 px-3.5 py-3 text-sm text-white outline-none focus:border-cyan-electric"
            />
          </label>

          {error && (
            <div className="rounded-xl p-3 bg-red-500/15 border border-red-500/35 text-xs text-red-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-gold to-amber-500 text-obsidian font-sub font-bold text-xs tracking-[0.18em] uppercase inline-flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-60 transition"
          >
            <Sparkles className="w-4 h-4" />
            {busy ? 'Forging Concept...' : 'Forge Concept'}
          </button>
        </form>

        <div className="lg:col-span-7">
          {result ? (
            <div className="ny-panel-gold rounded-3xl p-7 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gold/25 pb-4">
                <div>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-sub font-bold uppercase bg-gold/20 text-gold border border-gold/40">
                    {result.notice}
                  </span>
                  <h2 className="font-display text-3xl font-bold text-white mt-2">
                    {result.concept.title}
                  </h2>
                  <p className="text-xs font-sub tracking-wider uppercase text-cyan-mist mt-0.5">
                    {result.concept.conceptType}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="px-3.5 py-2 rounded-xl border border-cyan-electric/45 text-cyan-mist font-sub text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 hover:bg-cyan-electric/10 transition"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'Copied' : 'Copy Concept'}
                </button>
              </div>

              <div className="space-y-4 text-sm text-slate-200">
                <div>
                  <h3 className="font-sub text-xs font-bold uppercase tracking-[0.2em] text-gold mb-1">
                    Core Premise
                  </h3>
                  <p className="leading-relaxed">{result.concept.premise}</p>
                </div>

                <div>
                  <h3 className="font-sub text-xs font-bold uppercase tracking-[0.2em] text-gold mb-1">
                    World & Atmosphere Hook
                  </h3>
                  <p className="leading-relaxed text-slate-300">{result.concept.worldHook}</p>
                </div>

                <div>
                  <h3 className="font-sub text-xs font-bold uppercase tracking-[0.2em] text-gold mb-1">
                    Core Mechanics
                  </h3>
                  <ul className="space-y-1.5 text-slate-300">
                    {result.concept.coreMechanics.map((m) => (
                      <li key={m}>&#9670; {m}</li>
                    ))}
                  </ul>
                </div>

                <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
                  <div>
                    <h3 className="font-sub text-xs font-bold uppercase tracking-[0.2em] text-cyan-mist mb-1">
                      Visual Direction
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {result.concept.visualDirection}
                    </p>
                  </div>
                  <div>
                    <h3 className="font-sub text-xs font-bold uppercase tracking-[0.2em] text-cyan-mist mb-1">
                      Next Prototype Step
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {result.concept.nextPrototypeStep}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="ny-panel rounded-3xl p-10 h-full flex flex-col items-center justify-center text-center space-y-3 border-dashed border-cyan-electric/25">
              <Flame className="w-10 h-10 text-gold/75" />
              <h2 className="font-display text-2xl font-bold text-white">Ready to Forge</h2>
              <p className="text-sm text-slate-400 max-w-md">
                Choose a concept category, genre, and mood, then describe your spark to generate a structured design sheet ready for prototyping.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

