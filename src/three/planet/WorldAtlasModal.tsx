import React, { useMemo, useState } from 'react';
import { Compass, Lock, MapPin, Navigation, Sparkles, X } from 'lucide-react';
import { PLANET_REGIONS, type PlanetRegionId } from './planetMath';
import {
  WORLD_DISCOVERY_LANDMARKS,
  type WorldDiscoveryLandmark,
} from './planetDiscovery';

interface Props {
  open: boolean;
  onClose: () => void;
  discoveredIds: string[];
  activeRegion: PlanetRegionId;
  travelerLatDeg: number;
  travelerLonDeg: number;
  onTravelToLandmark: (landmark: WorldDiscoveryLandmark) => void;
}

const REGION_ORDER: PlanetRegionId[] = [
  'forest-royal',
  'desert-dunes',
  'frozen-glacier',
  'sapphire-ocean',
  'mountain-caverns',
];

export const WorldAtlasModal: React.FC<Props> = ({
  open,
  onClose,
  discoveredIds,
  activeRegion,
  travelerLatDeg,
  travelerLonDeg,
  onTravelToLandmark,
}) => {
  const [filterRegion, setFilterRegion] = useState<'all' | PlanetRegionId>('all');
  const [selectedId, setSelectedId] = useState<string>(WORLD_DISCOVERY_LANDMARKS[0].id);

  const discoveredSet = useMemo(() => new Set(discoveredIds), [discoveredIds]);

  const stats = useMemo(() => {
    const total = WORLD_DISCOVERY_LANDMARKS.length;
    const found = WORLD_DISCOVERY_LANDMARKS.filter((l) => discoveredSet.has(l.id)).length;
    const secretsTotal = WORLD_DISCOVERY_LANDMARKS.filter((l) => l.isSecret).length;
    const secretsFound = WORLD_DISCOVERY_LANDMARKS.filter((l) => l.isSecret && discoveredSet.has(l.id)).length;
    return {
      total,
      found,
      pct: Math.round((found / total) * 100),
      secretsTotal,
      secretsFound,
    };
  }, [discoveredSet]);

  const filtered = useMemo(
    () =>
      filterRegion === 'all'
        ? WORLD_DISCOVERY_LANDMARKS
        : WORLD_DISCOVERY_LANDMARKS.filter((l) => l.region === filterRegion),
    [filterRegion]
  );

  const selected = useMemo(
    () => WORLD_DISCOVERY_LANDMARKS.find((l) => l.id === selectedId) ?? filtered[0] ?? WORLD_DISCOVERY_LANDMARKS[0],
    [selectedId, filtered]
  );

  if (!open) return null;

  const toMapX = (lonDeg: number) => ((lonDeg + 180) / 360) * 100;
  const toMapY = (latDeg: number) => ((90 - latDeg) / 180) * 100;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Nylarion World Atlas and Exploration Journal"
      data-testid="world-atlas-modal"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-obsidian/80 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="ny-panel relative w-full max-w-5xl max-h-[94dvh] overflow-hidden rounded-2xl border border-gold/45 bg-midnight/95 text-slate-100 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="px-4 sm:px-6 py-3 [@media(max-height:500px)]:py-2 sm:py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 sm:w-5 sm:h-5 text-gold" />
              <h2 className="font-display text-base sm:text-xl text-white tracking-wide">
                World Atlas &amp; Exploration Journal
              </h2>
            </div>
            <p className="text-[11px] sm:text-xs font-sub text-slate-300 mt-0.5">
              {stats.found} / {stats.total} Landmarks ({stats.pct}%) · {stats.secretsFound} / {stats.secretsTotal} Secrets · Active: {PLANET_REGIONS[activeRegion].name}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close World Atlas"
            onClick={onClose}
            className="px-2.5 py-1.5 rounded-lg border border-white/20 bg-obsidian/70 hover:border-gold/60 text-xs font-sub font-semibold text-slate-200 flex items-center gap-1"
          >
            <X className="w-4 h-4" /> Close
          </button>
        </div>

        {/* Region Filter Tabs */}
        <div className="px-4 sm:px-6 py-2.5 [@media(max-height:500px)]:py-1.5 border-b border-white/10 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterRegion('all')}
            className={`px-2.5 py-1 rounded-full text-[11px] font-sub font-semibold border transition ${
              filterRegion === 'all'
                ? 'bg-gold text-obsidian border-gold-bright'
                : 'bg-obsidian/60 text-slate-300 border-white/15 hover:border-gold/45'
            }`}
          >
            All Regions ({stats.found}/{stats.total})
          </button>
          {REGION_ORDER.map((rid) => {
            const list = WORLD_DISCOVERY_LANDMARKS.filter((l) => l.region === rid);
            const rf = list.filter((l) => discoveredSet.has(l.id)).length;
            return (
              <button
                key={rid}
                type="button"
                onClick={() => setFilterRegion(rid)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-sub font-semibold border transition ${
                  filterRegion === rid
                    ? 'bg-cyan-electric text-obsidian border-cyan-mist'
                    : 'bg-obsidian/60 text-slate-300 border-white/15 hover:border-cyan-electric/45'
                }`}
              >
                {PLANET_REGIONS[rid].name.split('&')[0].trim()} ({rf}/{list.length})
              </button>
            );
          })}
        </div>

        {/* Body Grid: Map + Selected Details + Landmark List */}
        <div
          data-allow-touch-scroll="true"
          style={{ touchAction: 'pan-y' }}
          className="flex-1 overflow-y-auto p-4 [@media(max-height:500px)]:p-2.5 sm:p-6 grid grid-cols-1 [@media(max-height:500px)]:grid-cols-12 lg:grid-cols-12 gap-4 [@media(max-height:500px)]:gap-3"
        >
          {/* Left: Planetary Equirectangular Cartography Map + Selected Detail */}
          <div className="[@media(max-height:500px)]:col-span-7 lg:col-span-7 flex flex-col gap-3">
            <div className="relative w-full aspect-[2/1] rounded-xl border border-cyan-electric/30 bg-gradient-to-b from-[#0b2340] via-[#0d3354] to-[#0b2340] overflow-hidden">
              {/* Schematic biome latitude/longitude grid */}
              <div className="absolute inset-x-0 top-0 h-[12%] bg-sky-200/20 border-b border-cyan-mist/20" />
              <div className="absolute inset-x-0 bottom-0 h-[12%] bg-sky-200/20 border-t border-cyan-mist/20" />
              <div
                className="absolute rounded-full bg-emerald-500/25 border border-emerald-400/35"
                style={{ left: '43%', top: '36%', width: '13%', height: '24%' }}
              />
              <div
                className="absolute rounded-full bg-amber-500/25 border border-amber-400/35"
                style={{ left: '66%', top: '38%', width: '14%', height: '22%' }}
              />
              <div
                className="absolute rounded-full bg-slate-300/20 border border-slate-300/35"
                style={{ left: '53%', top: '34%', width: '11%', height: '25%' }}
              />

              {/* Landmark Pins */}
              {WORLD_DISCOVERY_LANDMARKS.map((lm) => {
                const isFound = discoveredSet.has(lm.id);
                const isSel = lm.id === selected.id;
                return (
                  <button
                    key={lm.id}
                    type="button"
                    aria-label={isFound ? lm.title : `Unexplored ${lm.category}`}
                    title={isFound ? lm.title : `Unexplored ${lm.category}`}
                    onClick={() => setSelectedId(lm.id)}
                    style={{
                      left: `${toMapX(lm.lonDeg)}%`,
                      top: `${toMapY(lm.latDeg)}%`,
                    }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full border transition flex items-center justify-center ${
                      isSel
                        ? 'scale-125 ring-2 ring-white z-20'
                        : 'z-10'
                    } ${
                      isFound
                        ? lm.isSecret
                          ? 'bg-cyan-electric border-white'
                          : 'bg-gold border-amber-100'
                        : 'bg-slate-700/80 border-slate-400/60'
                    }`}
                  />
                );
              })}

              {/* Traveler Live Position Marker */}
              <div
                title="Your current position"
                style={{
                  left: `${toMapX(travelerLonDeg)}%`,
                  top: `${toMapY(travelerLatDeg)}%`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none"
              >
                <span className="block w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-white shadow-md animate-pulse" />
              </div>

              <div className="absolute bottom-1.5 left-2.5 text-[10px] font-sub text-cyan-mist/85">
                Position: {travelerLatDeg >= 0 ? `${travelerLatDeg.toFixed(1)}°N` : `${(-travelerLatDeg).toFixed(1)}°S`},{' '}
                {travelerLonDeg >= 0 ? `${travelerLonDeg.toFixed(1)}°E` : `${(-travelerLonDeg).toFixed(1)}°W`}
              </div>
            </div>

            {/* Selected Landmark Lore Panel */}
            {selected && (() => {
              const found = discoveredSet.has(selected.id);
              return (
                <div className="rounded-xl border border-white/12 bg-obsidian/80 p-3.5 sm:p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        {selected.isSecret ? (
                          <Sparkles className="w-4 h-4 text-cyan-mist" />
                        ) : (
                          <MapPin className="w-4 h-4 text-gold" />
                        )}
                        <h3 className="font-display text-sm sm:text-base text-white">
                          {found ? selected.title : `Unexplored ${selected.category.toUpperCase()}`}
                        </h3>
                      </div>
                      <p className="text-[11px] font-sub text-cyan-mist mt-0.5">
                        {PLANET_REGIONS[selected.region].name} ·{' '}
                        {selected.latDeg >= 0 ? `${selected.latDeg.toFixed(2)}°N` : `${(-selected.latDeg).toFixed(2)}°S`},{' '}
                        {selected.lonDeg >= 0 ? `${selected.lonDeg.toFixed(2)}°E` : `${(-selected.lonDeg).toFixed(2)}°W`}
                      </p>
                    </div>
                    {found && (
                      <button
                        type="button"
                        onClick={() => {
                          onTravelToLandmark(selected);
                          onClose();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-gold text-obsidian hover:bg-gold-bright font-sub font-bold text-xs flex items-center gap-1.5 shadow-gold transition"
                      >
                        <Navigation className="w-3.5 h-3.5" /> Travel Here
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed mt-2.5">
                    {found
                      ? selected.description
                      : `Explore ${PLANET_REGIONS[selected.region].name} near the coordinates above to chart this ${
                          selected.isSecret ? 'hidden secret' : 'landmark'
                        } in your Atlas.`}
                  </p>
                </div>
              );
            })()}
          </div>

          {/* Right: Landmark Journal Directory */}
          <div
            data-allow-touch-scroll="true"
            style={{ touchAction: 'pan-y' }}
            className="[@media(max-height:500px)]:col-span-5 lg:col-span-5 flex flex-col gap-1.5 max-h-[52vh] lg:max-h-[58vh] [@media(max-height:500px)]:max-h-[56dvh] overflow-y-auto pr-1"
          >
            {filtered.map((lm) => {
              const found = discoveredSet.has(lm.id);
              const isSel = lm.id === selected.id;
              return (
                <button
                  key={lm.id}
                  type="button"
                  onClick={() => setSelectedId(lm.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl border transition flex items-center justify-between gap-2 ${
                    isSel
                      ? 'bg-cyan-electric/15 border-cyan-electric/65'
                      : found
                        ? 'bg-obsidian/70 border-gold/30 hover:border-gold/60'
                        : 'bg-obsidian/45 border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {found ? (
                        <MapPin className={`w-3.5 h-3.5 shrink-0 ${lm.isSecret ? 'text-cyan-mist' : 'text-gold'}`} />
                      ) : (
                        <Lock className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                      )}
                      <span className={`font-sub text-xs font-semibold truncate ${found ? 'text-white' : 'text-slate-400'}`}>
                        {found ? lm.title : `Uncharted (${lm.category})`}
                      </span>
                    </div>
                    <p className="text-[10px] font-sub text-slate-400 truncate mt-0.5 pl-5">
                      {found ? lm.subtitle : PLANET_REGIONS[lm.region].name}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-sub uppercase tracking-wider shrink-0 ${
                      found
                        ? lm.isSecret
                          ? 'bg-cyan-electric/20 text-cyan-mist border border-cyan-electric/45'
                          : 'bg-gold/15 text-gold border border-gold/40'
                        : 'bg-white/5 text-slate-500 border border-white/10'
                    }`}
                  >
                    {found ? (lm.isSecret ? 'Secret' : 'Charted') : 'Hidden'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

