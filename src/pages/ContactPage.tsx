import React, { useState } from 'react';
import { CheckCircle2, Mail, Send } from 'lucide-react';
import { SeoHead } from '../components/ui/SeoHead';
import { api } from '../services/api';

const CATEGORIES = [
  'Business Inquiry',
  'Collaboration Opportunity',
  'Partnership Inquiry',
  'Game Testing Application',
  'General Message',
];

export const ContactPage: React.FC = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.submitContact({
        name,
        email,
        category,
        subject,
        message,
        website,
      });
      setFeedback({ ok: true, msg: res.message });
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : 'Unable to send message right now.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 space-y-10">
      <SeoHead
        title="Contact & Collaboration — Nylarion Studios"
        description="Contact Nylarion Studios for business, collaboration, partnerships, playtesting, or general inquiries at nylarionstudios@gmail.com."
        path="/contact"
      />

      <div>
        <p className="font-sub text-xs font-bold tracking-[0.28em] uppercase text-gold mb-2">
          Direct Studio Channel
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-bold ny-heading-gradient">
          Contact & Collaboration
        </h1>
        <p className="mt-3 text-slate-300 max-w-2xl">
          Reach Nylarion Studios for business inquiries, creative collaborations, partnerships, playtesting, or player feedback.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-8">
        <div className="lg:col-span-4 space-y-5">
          <div className="ny-panel-gold rounded-3xl p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-white">Official Email</h2>
            <a
              href="mailto:nylarionstudios@gmail.com"
              className="inline-flex items-center gap-2 text-cyan-mist font-semibold text-sm hover:text-white break-all"
            >
              <Mail className="w-4 h-4 shrink-0" />
              nylarionstudios@gmail.com
            </a>
            <p className="text-xs text-slate-300 leading-relaxed">
              Every inquiry submitted through this form is validated server-side and archived securely for the studio administration dashboard.
            </p>
          </div>

          <div className="ny-panel rounded-3xl p-6 space-y-2">
            <h3 className="font-sub text-xs font-bold tracking-[0.22em] uppercase text-gold">
              Inquiry Types
            </h3>
            <ul className="space-y-1.5 text-sm text-slate-300">
              {CATEGORIES.map((c) => (
                <li key={c}>&#9670; {c}</li>
              ))}
            </ul>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="lg:col-span-8 ny-panel rounded-3xl p-7 space-y-5">
          {/* Anti-spam honeypot */}
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            className="hidden"
            aria-hidden="true"
          />

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="font-sub text-xs uppercase tracking-wider text-slate-300">
                Your Name *
              </span>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full name or studio"
                className="w-full rounded-xl bg-obsidian/90 border border-slate-700 px-4 py-3 text-sm text-white focus:border-cyan-electric outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="font-sub text-xs uppercase tracking-wider text-slate-300">
                Email Address *
              </span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="w-full rounded-xl bg-obsidian/90 border border-slate-700 px-4 py-3 text-sm text-white focus:border-cyan-electric outline-none"
              />
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="font-sub text-xs uppercase tracking-wider text-slate-300">
                Category *
              </span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl bg-obsidian/90 border border-slate-700 px-4 py-3 text-sm text-white focus:border-cyan-electric outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="font-sub text-xs uppercase tracking-wider text-slate-300">
                Subject *
              </span>
              <input
                type="text"
                required
                minLength={3}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief subject line"
                className="w-full rounded-xl bg-obsidian/90 border border-slate-700 px-4 py-3 text-sm text-white focus:border-cyan-electric outline-none"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="font-sub text-xs uppercase tracking-wider text-slate-300">
              Message *
            </span>
            <textarea
              required
              minLength={10}
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Share details of your inquiry, collaboration idea, or playtest feedback..."
              className="w-full rounded-xl bg-obsidian/90 border border-slate-700 px-4 py-3 text-sm text-white focus:border-cyan-electric outline-none"
            />
          </label>

          {feedback && (
            <div
              role="status"
              className={`rounded-xl p-3.5 text-xs flex items-center gap-2 ${
                feedback.ok
                  ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-500/35'
                  : 'bg-red-500/15 text-red-200 border border-red-500/35'
              }`}
            >
              {feedback.ok && <CheckCircle2 className="w-4 h-4 shrink-0" />}
              <span>{feedback.msg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-electric to-sapphire-glow text-white font-sub font-bold text-xs tracking-[0.18em] uppercase inline-flex items-center gap-2 hover:brightness-110 disabled:opacity-60 transition"
          >
            <Send className="w-4 h-4" />
            {busy ? 'Sending...' : 'Send Message'}
          </button>
        </form>
      </div>
    </div>
  );
};

