import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, Sparkles, X } from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import { StudioControls } from '../ui/StudioControls';

const PRIMARY_LINKS = [
  { label: 'Universe', to: '/universe' },
  { label: 'Planet', to: '/planet' },
  { label: 'Games', to: '/games' },
  { label: 'About', to: '/about' },
  { label: 'Journal', to: '/journal' },
  { label: 'Technology', to: '/technology' },
  { label: 'Launch Center', to: '/launch-center' },
  { label: 'Community', to: '/community' },
  { label: 'Idea Forge', to: '/idea-forge' },
  { label: 'Contact', to: '/contact' },
];

export const Header: React.FC = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { askStudioGuide } = useStudio();

  return (
    <header className="sticky top-0 z-40 backdrop-blur-xl bg-obsidian/80 border-b border-cyan-electric/15">
      <div className="w-full px-4 sm:px-6 2xl:px-8 h-16 flex items-center justify-between gap-3 xl:gap-4">
        <Link to="/" className="flex items-center gap-3 shrink-0 group xl:mr-6 2xl:mr-10">
          <img
            src="/assets/brand/nylarion-emblem.png"
            alt="Nylarion Studios emblem"
            className="w-10 h-10 object-contain drop-shadow-[0_0_12px_rgba(0,232,255,0.45)] group-hover:scale-105 transition"
          />
          <div className="leading-none">
            <span className="block font-tech text-sm sm:text-base font-extrabold tracking-[0.16em] text-white">
              NYLARION
            </span>
            <span className="block font-sub text-[10px] tracking-[0.34em] text-gold uppercase mt-0.5">
              STUDIOS
            </span>
          </div>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden xl:flex flex-1 items-center justify-center gap-0.5 2xl:gap-1 min-w-0"
        >
          {PRIMARY_LINKS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `px-1.5 2xl:px-2.5 py-1.5 rounded-md font-sub text-[11px] 2xl:text-xs font-semibold tracking-[0.07em] 2xl:tracking-[0.12em] uppercase whitespace-nowrap transition ${
                  isActive
                    ? 'text-cyan-mist bg-cyan-electric/10 border border-cyan-electric/30'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <StudioControls />
          <button
            type="button"
            onClick={() => askStudioGuide()}
            className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 2xl:px-3.5 rounded-lg bg-gradient-to-r from-sapphire via-sapphire-glow to-cyan-600 text-white font-sub text-xs font-bold tracking-[0.12em] uppercase border border-cyan-electric/40 shadow-cyan whitespace-nowrap shrink-0 hover:brightness-110 transition"
          >
            <Sparkles className="w-3.5 h-3.5 text-gold-bright shrink-0" />
            Nylarion AI
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            className="xl:hidden h-9 w-9 rounded-lg border border-cyan-electric/30 bg-midnight flex items-center justify-center text-cyan-mist shrink-0"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="xl:hidden border-t border-cyan-electric/15 bg-midnight/95 backdrop-blur-xl px-4 py-5 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {PRIMARY_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `px-3 py-2.5 rounded-lg font-sub text-sm font-semibold tracking-wider uppercase transition ${
                    isActive
                      ? 'bg-cyan-electric/15 text-cyan-mist border border-cyan-electric/40'
                      : 'bg-abyss/70 text-slate-200 border border-slate-800 hover:border-cyan-electric/30'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <NavLink
              to="/process"
              onClick={() => setMobileOpen(false)}
              className="px-3 py-2.5 rounded-lg font-sub text-sm font-semibold tracking-wider uppercase bg-abyss/70 text-slate-200 border border-slate-800"
            >
              Process
            </NavLink>
            <NavLink
              to="/admin"
              onClick={() => setMobileOpen(false)}
              className="px-3 py-2.5 rounded-lg font-sub text-sm font-semibold tracking-wider uppercase bg-abyss/70 text-gold border border-gold/25"
            >
              Studio Admin
            </NavLink>
          </div>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              askStudioGuide();
            }}
            className="w-full py-3 rounded-lg bg-gradient-to-r from-sapphire to-cyan-600 text-white font-sub font-bold tracking-[0.16em] uppercase text-sm flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-gold-bright" />
            Open Nylarion AI Guide
          </button>
        </div>
      )}
    </header>
  );
};

