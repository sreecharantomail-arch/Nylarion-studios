import React from 'react';
import { Link } from 'react-router-dom';
import { Mail, ShieldCheck } from 'lucide-react';
import { useStudio } from '../../context/StudioContext';

export const Footer: React.FC = () => {
  const { projects, sections } = useStudio();
  const footerDesc =
    sections.footer?.body ||
    'Nylarion Studios is driven by a passion for creating interactive experiences that entertain, inspire, and leave a lasting impression.';

  return (
    <footer className="border-t border-cyan-electric/15 bg-obsidian/95 pt-14 pb-10 mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-12">
          <div>
            <Link to="/" className="flex items-center gap-3 mb-4">
              <img
                src="/assets/brand/nylarion-emblem.png"
                alt="Nylarion Studios"
                loading="lazy"
                className="w-10 h-10 object-contain"
              />
              <div>
                <span className="block font-tech text-sm font-extrabold tracking-[0.16em] text-white">
                  NYLARION
                </span>
                <span className="block font-sub text-[10px] tracking-[0.34em] text-gold uppercase">
                  STUDIOS
                </span>
              </div>
            </Link>
            <p className="text-sm text-slate-400 leading-relaxed">{footerDesc}</p>
          </div>

          <div>
            <h3 className="font-sub text-xs font-bold tracking-[0.26em] uppercase text-gold mb-4">
              Explore Studio
            </h3>
            <ul className="space-y-2 text-sm text-slate-300">
              <li><Link to="/universe" className="hover:text-cyan-mist transition">3D Realm Experience</Link></li>
              <li><Link to="/planet" className="hover:text-cyan-mist transition">Spherical Fantasy Planet</Link></li>
              <li><Link to="/about" className="hover:text-cyan-mist transition">About & Philosophy</Link></li>
              <li><Link to="/journal" className="hover:text-cyan-mist transition">Development Journal</Link></li>
              <li><Link to="/technology" className="hover:text-cyan-mist transition">Technology Stack</Link></li>
              <li><Link to="/process" className="hover:text-cyan-mist transition">Creative Process</Link></li>
              <li><Link to="/idea-forge" className="hover:text-cyan-mist transition">Idea Forge AI</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="font-sub text-xs font-bold tracking-[0.26em] uppercase text-gold mb-4">
              Studio Projects
            </h3>
            <ul className="space-y-2 text-sm text-slate-300">
              <li><Link to="/games" className="hover:text-cyan-mist transition">All Portfolio Titles</Link></li>
              {projects.map((p) => (
                <li key={p.slug}>
                  <Link to={`/games/${p.slug}`} className="hover:text-cyan-mist transition">
                    {p.title} <span className="text-xs text-slate-500">({p.status})</span>
                  </Link>
                </li>
              ))}
              <li><Link to="/launch-center" className="hover:text-cyan-mist transition">Game Launch Center</Link></li>
            </ul>
          </div>

          <div className="space-y-4">
            <h3 className="font-sub text-xs font-bold tracking-[0.26em] uppercase text-gold">
              Contact & Legal
            </h3>
            <a
              href="mailto:nylarionstudios@gmail.com"
              className="inline-flex items-center gap-2 text-sm font-medium text-cyan-mist hover:text-white transition"
            >
              <Mail className="w-4 h-4 shrink-0" />
              nylarionstudios@gmail.com
            </a>
            <p className="text-xs text-slate-400">
              Official social channels will be listed here once publicly launched by Nylarion Studios.
            </p>
            <div className="flex flex-wrap gap-4 text-xs text-slate-400 pt-1">
              <Link to="/privacy" className="hover:text-white transition">Privacy Policy</Link>
              <Link to="/terms" className="hover:text-white transition">Terms & Conditions</Link>
              <Link to="/admin" className="inline-flex items-center gap-1 hover:text-gold transition">
                <ShieldCheck className="w-3.5 h-3.5" />
                Admin
              </Link>
            </div>
          </div>
        </div>

        <div className="ny-divider mb-6" />

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <p>&copy; 2026 Nylarion Studios. All Rights Reserved.</p>
          <p className="font-sub tracking-[0.25em] uppercase text-gold/80">Play Beyond Reality.</p>
        </div>
      </div>
    </footer>
  );
};

