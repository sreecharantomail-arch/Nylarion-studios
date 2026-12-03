import React, { lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import { SeoHead } from '../components/ui/SeoHead';

const PlanetScene = lazy(() =>
  import('../three/planet/PlanetScene').then((m) => ({ default: m.PlanetScene }))
);

const BIOME_OVERVIEW = [
  {
    region: 'I · Heartland',
    title: 'Emerald Forest & Royal Lands',
    summary:
      'Ancient Scots pines, jacaranda clearings, Royal Citadel outpost towers, marble statues, and weathered northern ruins overlooking the bay.',
  },
  {
    region: 'II · Sunlit Expanse',
    title: 'Golden Desert Dunes & Oasis',
    summary:
      'Wind-sculpted sand dunes, orange sandstone mesas, arid quiver trees & dry bushes, sandstone ruins, swirling desert dust, and an oasis palm spring.',
  },
  {
    region: 'III · Polar Crowns',
    title: 'Frostcrown & Antarctic Glaciers',
    summary:
      'Permanent North Arctic and South Antarctic glacier continents with snow-draped pines, translucent ice spires, frozen highland lakes, and polar snowfall.',
  },
  {
    region: 'IV · Coral Seas',
    title: 'Sapphire Ocean & Archipelagos',
    summary:
      'Spherical Gerstner-wave ocean shader wrapping the entire globe with Fresnel reflections, shallow coral reefs, sandy beaches, coastal cliffs, pier, and tall ship.',
  },
  {
    region: 'V · Continental Divide',
    title: 'Mountain Passes & Caverns',
    summary:
      'Tectonic mountain ranges dividing the biomes with traversable alpine passes, giant granite rock formations, and stone cavern arches.',
  },
];

export const PlanetPage: React.FC = () => {
  return (
    <div>
      <SeoHead
        title="Spherical 3D Fantasy Planet — Nylarion Studios"
        description="Explore the continuous spherical Nylarion fantasy planet uniting Desert Dunes, Frozen Glacier Peaks, Coral Oceans, Mountain Passes, and Royal Forest Lands."
        path="/planet"
      />

      <Suspense
        fallback={
          <div className="min-h-[82vh] flex items-center justify-center bg-obsidian">
            <p className="font-sub text-sm tracking-[0.25em] uppercase text-cyan-mist">
              Assembling Spherical Fantasy Planet...
            </p>
          </div>
        }
      >
        <PlanetScene />
      </Suspense>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12">
        <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="font-sub text-xs font-bold tracking-[0.26em] uppercase text-gold">
              Planetary Atlas
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Five Connected Planetary Continents &amp; Ocean
            </h2>
          </div>
          <Link
            to="/universe"
            className="text-xs font-sub font-bold tracking-[0.18em] uppercase text-cyan-mist hover:underline"
          >
            Enter Detailed Forest &amp; Citadels &rarr;
          </Link>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {BIOME_OVERVIEW.map((b) => (
            <div key={b.region} className="ny-panel rounded-2xl p-5 border border-cyan-electric/20">
              <span className="font-sub text-[11px] font-bold tracking-[0.2em] uppercase text-gold">
                {b.region}
              </span>
              <h3 className="font-display text-lg font-bold text-white mt-1">{b.title}</h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">{b.summary}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

