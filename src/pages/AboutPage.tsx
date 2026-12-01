import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, Layers, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { SeoHead } from '../components/ui/SeoHead';
import { useStudio } from '../context/StudioContext';

interface ValueItem {
  name: string;
  description: string;
}

export const AboutPage: React.FC = () => {
  const { sections } = useStudio();
  const identity = sections.identity;
  const vision = sections.vision;
  const values = (vision?.extra?.values as ValueItem[] | undefined) || [
    {
      name: 'Creativity',
      description:
        'Pushing artistic boundaries to design unique worlds, compelling mechanics, and stories that resonate with players.',
    },
    {
      name: 'Innovation',
      description:
        'Exploring new game engines, interactive technologies, and concepts to deliver fresh experiences.',
    },
    {
      name: 'Quality',
      description:
        'Prioritizing clean code, polished presentation, and thoughtful game design over rushed production cycles.',
    },
    {
      name: 'Community',
      description:
        'Building transparent relationships with players and using feedback to evolve and improve games.',
    },
  ];

  const valueIcons = [Sparkles, Compass, ShieldCheck, Users];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 space-y-16">
      <SeoHead
        title="About Nylarion Studios — Play Beyond Reality"
        description="Learn about Nylarion Studios: our mission, vision, creative philosophy, storytelling approach, and long-term ambitions."
        path="/about"
      />

      <section className="grid lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 space-y-5">
          <p className="font-sub text-xs font-bold tracking-[0.28em] uppercase text-gold">
            Studio Identity · Established 2026
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-bold ny-heading-gradient leading-tight">
            {identity?.title || 'Nylarion Studios'}
          </h1>
          <p className="text-base text-slate-200 leading-relaxed">
            {identity?.body ||
              'Nylarion Studios is an independent game development studio dedicated to building immersive games and creative digital experiences across mobile, PC, and interactive platforms.'}
          </p>
          <p className="text-sm text-slate-300 leading-relaxed">
            {vision?.body ||
              'Our mission is to create engaging and memorable games that combine creativity, technology, and meaningful player experiences. Our vision is to grow into a globally recognized independent game development studio known for quality, innovation, and unforgettable experiences.'}
          </p>
          <div className="ny-panel rounded-2xl p-5 border-l-4 border-l-gold">
            <h2 className="font-sub text-xs font-bold tracking-[0.24em] uppercase text-gold mb-2">
              Development Philosophy — Quality Over Quantity
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              {(vision?.extra?.philosophy as string) ||
                'Every game we craft is built with clean design, technical precision, and authentic player feedback. We embrace new technologies while keeping player experience at the heart of everything we create.'}
            </p>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="ny-panel-gold rounded-3xl overflow-hidden">
            <img
              src="/assets/concept/legendary-white-horse.png"
              alt="Nylarion Studios armored white steed emblem concept"
              className="w-full h-80 object-cover"
            />
            <div className="p-6 space-y-2">
              <p className="font-sub text-[11px] font-bold tracking-[0.25em] uppercase text-cyan-mist">
                Studio Emblem & Identity
              </p>
              <p className="text-sm text-slate-300">
                The armored white steed embodies our storytelling direction: noble craft, living worlds, and disciplined engineering.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="values-heading">
        <div className="mb-8">
          <p className="font-sub text-xs font-bold tracking-[0.26em] uppercase text-cyan-mist mb-1">
            Core Pillars
          </p>
          <h2 id="values-heading" className="font-display text-3xl font-bold text-white">
            What Guides Every Build
          </h2>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {values.map((val, idx) => {
            const Icon = valueIcons[idx % valueIcons.length];
            return (
              <div key={val.name} className="ny-panel rounded-2xl p-6 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-cyan-electric/10 border border-cyan-electric/30 flex items-center justify-center text-cyan-electric">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-display text-xl font-bold text-white">{val.name}</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{val.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="grid md:grid-cols-3 gap-6">
        <div className="ny-panel rounded-2xl p-6 space-y-3">
          <Layers className="w-6 h-6 text-gold" />
          <h3 className="font-display text-xl font-bold text-white">Storytelling Approach</h3>
          <p className="text-sm text-slate-300 leading-relaxed">
            Whether framing stealth tension across ruined forests in HIDZY or taming wild herds across Equinox’s open grasslands, mechanics and atmosphere work as one cohesive world.
          </p>
        </div>
        <div className="ny-panel rounded-2xl p-6 space-y-3">
          <Sparkles className="w-6 h-6 text-cyan-electric" />
          <h3 className="font-display text-xl font-bold text-white">Technology & Innovation</h3>
          <p className="text-sm text-slate-300 leading-relaxed">
            We choose the right engine per world—Godot 4.7 for agile cross-platform multiplayer, Unreal Engine 5.8 C++ for open-world realism, and Three.js + grounded AI on the web.
          </p>
        </div>
        <div className="ny-panel rounded-2xl p-6 space-y-3">
          <Compass className="w-6 h-6 text-gold-bright" />
          <h3 className="font-display text-xl font-bold text-white">Long-Term Ambitions</h3>
          <p className="text-sm text-slate-300 leading-relaxed">
            Deliver HIDZY cleanly to mobile players, advance Equinox through rigorous playable milestones, evolve NEMESIS beyond concept wireframes, and grow transparently alongside our community.
          </p>
        </div>
      </section>

      <section className="ny-panel-gold rounded-3xl p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            Want to follow development or collaborate?
          </h2>
          <p className="text-sm text-slate-300 mt-1">
            Explore our live portfolio or reach us directly at nylarionstudios@gmail.com.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/games"
            className="px-5 py-2.5 rounded-xl bg-gold text-obsidian font-sub font-bold text-xs tracking-wider uppercase"
          >
            View Portfolio
          </Link>
          <Link
            to="/contact"
            className="px-5 py-2.5 rounded-xl border border-cyan-electric/50 text-cyan-mist font-sub font-bold text-xs tracking-wider uppercase"
          >
            Contact Studio
          </Link>
        </div>
      </section>
    </div>
  );
};

