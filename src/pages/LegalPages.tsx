import React from 'react';
import { SeoHead } from '../components/ui/SeoHead';

export const PrivacyPage: React.FC = () => (
  <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-12 space-y-8">
    <SeoHead
      title="Privacy Policy — Nylarion Studios"
      description="Privacy policy covering the Nylarion Studios website and HIDZY mobile game data practices."
      path="/privacy"
    />
    <div>
      <p className="font-sub text-xs font-bold tracking-[0.26em] uppercase text-gold mb-2">
        Legal & Data Safety
      </p>
      <h1 className="font-display text-4xl font-bold text-white">Privacy Policy</h1>
      <p className="text-xs text-slate-400 mt-1">Effective 2026 · Nylarion Studios (nylarionstudios@gmail.com)</p>
    </div>

    <div className="ny-panel rounded-3xl p-7 space-y-6 text-sm text-slate-300 leading-relaxed">
      <section className="space-y-2">
        <h2 className="font-display text-xl font-bold text-white">1. Website Data Collection</h2>
        <p>
          Nylarion Studios collects only the information you explicitly submit—such as your email for newsletter announcements, playtester application details, or contact inquiry messages. We do not sell personal data or require public user accounts to browse the studio website.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-xl font-bold text-white">2. AI Assistant & Idea Forge</h2>
        <p>
          Prompts submitted to Nylarion AI Studio Guide or Idea Forge are processed server-side strictly to answer studio questions or generate concepts. Please avoid entering sensitive personal data into AI prompt fields.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-xl font-bold text-white">3. HIDZY Game Data Practices</h2>
        <p>
          In Offline Bot mode, HIDZY transmits zero gameplay data. Optional Online Multiplayer uses random guest tokens encrypted on Android via Android Keystore (AES-256-GCM), optional rewarded video ads through Google AdMob (which uses Android Advertising ID for Server-Side Verification), and opt-in anonymous telemetry through Microsoft Clarity only when explicitly accepted in Settings. Players can permanently delete their online HIDZY account in-game via Settings &rarr; Delete Account or by emailing <a href="mailto:nylarionstudios@gmail.com" className="text-cyan-mist underline">nylarionstudios@gmail.com</a>.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-xl font-bold text-white">4. Contact & Removal Requests</h2>
        <p>
          To update or remove any newsletter, playtester, or inquiry record, contact <a href="mailto:nylarionstudios@gmail.com" className="text-cyan-mist underline">nylarionstudios@gmail.com</a>.
        </p>
      </section>
    </div>
  </div>
);

export const TermsPage: React.FC = () => (
  <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-12 space-y-8">
    <SeoHead
      title="Terms & Conditions — Nylarion Studios"
      description="Terms of use for the Nylarion Studios website, interactive 3D showcase, and AI Idea Forge."
      path="/terms"
    />
    <div>
      <p className="font-sub text-xs font-bold tracking-[0.26em] uppercase text-gold mb-2">
        Legal Notice
      </p>
      <h1 className="font-display text-4xl font-bold text-white">Terms & Conditions</h1>
      <p className="text-xs text-slate-400 mt-1">Effective 2026 · Nylarion Studios</p>
    </div>

    <div className="ny-panel rounded-3xl p-7 space-y-6 text-sm text-slate-300 leading-relaxed">
      <section className="space-y-2">
        <h2 className="font-display text-xl font-bold text-white">1. Intellectual Property</h2>
        <p>
          All Nylarion Studios trademarks, logos, artwork, game titles (including HIDZY, Equinox, and NEMESIS), and original website code are the property of Nylarion Studios unless otherwise noted.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-xl font-bold text-white">2. AI-Generated Concepts & Pre-Release Information</h2>
        <p>
          Concepts generated in Idea Forge are creative brainstorming outputs and do not constitute official Nylarion Studios game announcements or commitments. Unconfirmed project features and prototype scopes may evolve during active development.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-xl font-bold text-white">3. Acceptable Use</h2>
        <p>
          Automated abuse, prompt-injection attempts, denial-of-service traffic, or unauthorized administrative access attempts against Nylarion Studios services are prohibited and rate-limited.
        </p>
      </section>
    </div>
  </div>
);

