import React from 'react';
import { Cpu, Database, Globe, Layers, ShieldCheck, Volume2 } from 'lucide-react';
import { SeoHead } from '../components/ui/SeoHead';

const VERIFIED_TECH_CATEGORIES = [
  {
    icon: Cpu,
    title: 'Game Engines',
    items: [
      {
        name: 'Godot Engine 4.7.2 (GL Compatibility & Jolt Physics)',
        usage: 'Powering HIDZY across offline bot arenas, authoritative headless match servers, and mobile exports.',
      },
      {
        name: 'Unreal Engine 5.8 (C++)',
        usage: 'Powering Equinox with modular GameplayAbilities, EnhancedInput, NavigationSystem, Niagara, PCG, Water, and Landmass.',
      },
    ],
  },
  {
    icon: Layers,
    title: '3D Modelling & Animation',
    items: [
      {
        name: 'glTF 2.0 / GLB Skeletal Pipelines & THREE.AnimationMixer',
        usage: 'Real-time bone hierarchy animation supporting Idle, Walk, Trot, Gallop, Turning, and Stop transitions.',
      },
      {
        name: 'UE5 Skeletons, Animation Blueprints & Physics Assets',
        usage: 'In-engine equine foundation (ABP_Horse, EQHorseTypes six-gait locomotion state machine).',
      },
    ],
  },
  {
    icon: Database,
    title: 'Programming & Backend Architecture',
    items: [
      {
        name: 'TypeScript, Node.js 24, Express 5 & Fastify',
        usage: 'Powers both the Nylarion Studios web platform and HIDZY’s matchmaking/store control service.',
      },
      {
        name: 'SQLite WAL & Kotlin Android v2 Native Plugins',
        usage: 'Transactional storage plus hardware-backed Android Keystore (AES-256-GCM) and Server-Side Verified AdMob.',
      },
    ],
  },
  {
    icon: Globe,
    title: 'Web Technologies & AI',
    items: [
      {
        name: 'React, Vite, Tailwind CSS, Three.js & GSAP',
        usage: 'Modular, code-split cinematic web architecture with adaptive Low/Medium/High quality tiers.',
      },
      {
        name: 'OpenAI Responses API & Web Speech API',
        usage: 'Grounded Studio Guide streaming over SSE, Idea Forge brainstorming, and opt-in browser Voice Companion.',
      },
    ],
  },
  {
    icon: Volume2,
    title: 'Audio & Experience',
    items: [
      {
        name: 'Web Audio API Synthesis & Godot AudioManager',
        usage: 'Muted-by-default ambient soundscapes, hoof cadence cues, and mobile-safe gameplay audio throttling.',
      },
    ],
  },
  {
    icon: ShieldCheck,
    title: 'Testing & Optimisation',
    items: [
      {
        name: 'Automated Headless Game Suites, Node Test Runner & Playwright',
        usage: 'Continuous regression verification across gameplay physics, security headers, API routes, and responsive viewports.',
      },
    ],
  },
];

export const TechnologyPage: React.FC = () => {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 space-y-12">
      <SeoHead
        title="Technology — Nylarion Studios"
        description="Verified game engines, programming stacks, AI architecture, and testing frameworks used at Nylarion Studios."
        path="/technology"
      />

      <div>
        <p className="font-sub text-xs font-bold tracking-[0.28em] uppercase text-cyan-mist mb-2">
          Verified Engineering Stack
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-bold ny-heading-gradient">
          Technology Behind the Worlds
        </h1>
        <p className="mt-3 text-slate-300 max-w-2xl">
          Every framework and engine listed here is verified directly from Nylarion Studios’ active repositories and production builds.
        </p>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
        {VERIFIED_TECH_CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          return (
            <div key={cat.title} className="ny-panel rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-cyan-electric/10 border border-cyan-electric/30 flex items-center justify-center text-cyan-electric">
                  <Icon className="w-5 h-5" />
                </div>
                <h2 className="font-display text-xl font-bold text-white">{cat.title}</h2>
              </div>
              <div className="space-y-3 pt-1">
                {cat.items.map((item) => (
                  <div key={item.name} className="border-t border-slate-800/80 pt-3">
                    <h3 className="font-sub text-sm font-bold text-gold tracking-wide">
                      {item.name}
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed mt-1">{item.usage}</p>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

