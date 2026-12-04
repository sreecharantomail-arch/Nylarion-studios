import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Compass,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import { api } from '../../services/api';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  usedFallback?: boolean;
}

const ROUTE_LINKS = [
  { path: '/games/hidzy', label: 'Open HIDZY' },
  { path: '/games/equinox', label: 'Open Equinox' },
  { path: '/games/nemesis', label: 'Open NEMESIS' },
  { path: '/games', label: 'All Games' },
  { path: '/universe', label: '3D Realm' },
  { path: '/journal', label: 'Dev Journal' },
  { path: '/idea-forge', label: 'Idea Forge' },
  { path: '/contact', label: 'Contact Studio' },
  { path: '/about', label: 'About Studio' },
];

const QUICK_PROMPTS = [
  'Tell me about HIDZY and Equinox',
  'What technologies does Nylarion use?',
  'When are your games releasing?',
  'How can I contact or test games?',
];

export const NylarionGuide: React.FC = () => {
  const navigate = useNavigate();
  const { guideOpen, setGuideOpen, guidePromptSeed, health } = useStudio();

  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Welcome to Nylarion Studios. Ask me about our active games (HIDZY, Equinox, NEMESIS), studio philosophy, development updates, or let me guide you across the realm.',
    },
  ]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [statusLabel, setStatusLabel] = useState('Grounded Studio Guide Ready');

  // Optional Voice Companion state (strictly OFF / muted until user enables it)
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [voiceVolume, setVoiceVolume] = useState(0.85);
  const [listening, setListening] = useState(false);

  const speechSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;
  const sttCtor =
    typeof window !== 'undefined'
      ? (
          window as unknown as {
            SpeechRecognition?: new () => unknown;
            webkitSpeechRecognition?: new () => unknown;
          }
        ).SpeechRecognition ||
        (
          window as unknown as {
            webkitSpeechRecognition?: new () => unknown;
          }
        ).webkitSpeechRecognition
      : undefined;

  const listEndRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lastSeedRef = useRef<string>('');

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, guideOpen]);

  useEffect(() => {
    if (guideOpen && guidePromptSeed && guidePromptSeed !== lastSeedRef.current) {
      lastSeedRef.current = guidePromptSeed;
      void submitMessage(guidePromptSeed);
    }
  }, [guideOpen, guidePromptSeed]);

  const speakText = (text: string) => {
    if (!voiceEnabled || !speechSupported) return;
    window.speechSynthesis.cancel();
    const clean = text.replace(/[*_`#]/g, '').slice(0, 600);
    const u = new SpeechSynthesisUtterance(clean);
    u.rate = 0.98;
    u.pitch = 1.0;
    u.volume = voiceVolume;
    window.speechSynthesis.speak(u);
  };

  const toggleVoiceOutput = () => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      if (!next && speechSupported) window.speechSynthesis.cancel();
      return next;
    });
  };

  const startVoiceInput = () => {
    if (!sttCtor) {
      setStatusLabel('Voice input unavailable in this browser — type below.');
      return;
    }
    if (listening) return;

    type Rec = {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
    };

    const rec = new (sttCtor as unknown as new () => Rec)();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setListening(true);
    setStatusLabel('Listening to microphone...');

    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript || '';
      if (transcript.trim()) {
        setInput(transcript.trim());
        void submitMessage(transcript.trim());
      }
    };
    rec.onerror = () => {
      setStatusLabel('Microphone capture canceled or unavailable.');
      setListening(false);
    };
    rec.onend = () => {
      setListening(false);
      setStatusLabel('Grounded Studio Guide Ready');
    };
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const submitMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || streaming) return;

    const userMsg: Message = { id: `u-${Date.now()}`, role: 'user', content: trimmed };
    const assistantId = `a-${Date.now()}`;
    const historySnapshot = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg, { id: assistantId, role: 'assistant', content: '' }]);
    setInput('');
    setStreaming(true);
    setStatusLabel('Streaming response...');

    api.trackEvent('guide_open', window.location.pathname, { queryLen: trimmed.length });

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await api.streamGuide(
        { message: trimmed, history: historySnapshot },
        {
          onDelta: (delta) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + delta } : m))
            );
          },
          onDone: ({ usedFallback, fullText }) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: fullText, usedFallback } : m
              )
            );
            setStatusLabel(
              usedFallback
                ? 'Verified Local KB Mode (Server AI key unconfigured)'
                : 'Grounded Studio Guide Ready'
            );
            if (voiceEnabled) speakText(fullText);
          },
          onError: (errMsg) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, content: `Unable to reply right now: ${errMsg}` }
                  : m
              )
            );
            setStatusLabel('Provider unavailable');
          },
        },
        controller.signal
      );
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: 'Connection interrupted. Please try again.' }
              : m
          )
        );
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  return (
    <>
      {/* Floating Guide Trigger */}
      <button
        type="button"
        onClick={() => setGuideOpen(!guideOpen)}
        aria-label={guideOpen ? 'Close Nylarion AI Studio Guide' : 'Open Nylarion AI Studio Guide'}
        className="fixed bottom-5 right-5 z-40 h-14 px-4 rounded-full bg-gradient-to-r from-midnight via-sapphire-deep to-abyss border border-cyan-electric/60 text-white shadow-cyan hover:border-gold hover:scale-[1.03] transition flex [@media(max-height:520px)]:hidden items-center gap-2.5"
      >
        <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-cyan-electric/15 border border-cyan-electric/50">
          <img src="/assets/brand/nylarion-emblem.png" alt="" className="w-5 h-5 object-contain" />
        </span>
        <span className="font-sub text-xs font-bold tracking-[0.16em] uppercase hidden sm:inline">
          Nylarion AI
        </span>
      </button>

      {/* Studio Guide Drawer */}
      {guideOpen && (
        <aside
          role="dialog"
          aria-label="Nylarion AI Studio Guide"
          className="fixed bottom-20 [@media(max-height:520px)]:bottom-3 right-4 sm:right-6 z-50 w-[calc(100vw-2rem)] sm:w-[430px] h-[min(590px,calc(100vh-7rem))] [@media(max-height:520px)]:h-[calc(100dvh-4.8rem)] ny-panel-gold rounded-3xl flex flex-col overflow-hidden backdrop-blur-xl"
        >
          {/* Header */}
          <div className="px-4 py-3.5 border-b border-cyan-electric/15 flex items-center justify-between gap-2 bg-obsidian/60">
            <div className="flex items-center gap-2.5 min-width-0">
              <img
                src="/assets/brand/nylarion-emblem.png"
                alt="Nylarion AI"
                className="w-8 h-8 rounded-lg object-contain border border-cyan-electric/35 p-0.5 bg-midnight"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <strong className="font-tech text-xs tracking-[0.16em] text-white">
                    NYLARION AI
                  </strong>
                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-sub font-bold uppercase bg-cyan-electric/15 text-cyan-mist border border-cyan-electric/30">
                    {health?.aiConfigured ? 'Live' : 'KB Mode'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 truncate">{statusLabel}</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {speechSupported && (
                <button
                  type="button"
                  onClick={toggleVoiceOutput}
                  aria-label={voiceEnabled ? 'Mute AI spoken voice' : 'Enable AI spoken replies'}
                  title={voiceEnabled ? 'Voice replies enabled' : 'Voice replies muted (click to enable)'}
                  className={`w-8 h-8 rounded-lg border flex items-center justify-center transition ${
                    voiceEnabled
                      ? 'border-gold text-gold bg-gold/15'
                      : 'border-slate-700 text-slate-400 hover:text-white'
                  }`}
                >
                  {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
              )}
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close guide"
                className="w-8 h-8 rounded-lg border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Voice volume slider when enabled */}
          {voiceEnabled && speechSupported && (
            <div className="px-4 py-2 bg-obsidian/40 border-b border-slate-800/80 flex items-center justify-between gap-3 text-[11px] text-slate-300">
              <span>Voice Companion Volume</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={voiceVolume}
                onChange={(e) => setVoiceVolume(Number(e.target.value))}
                aria-label="Voice Companion volume"
                className="w-32 accent-amber-400"
              />
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.map((msg) => {
              const matchedRoutes =
                msg.role === 'assistant'
                  ? ROUTE_LINKS.filter((r) => msg.content.includes(r.path))
                  : [];

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-sapphire/35 border border-cyan-electric/30 text-white rounded-br-sm'
                        : 'bg-midnight/90 border border-slate-700/80 text-slate-200 rounded-bl-sm'
                    }`}
                  >
                    {msg.content || (
                      <span className="text-xs text-cyan-mist animate-pulse">Channeling response...</span>
                    )}
                  </div>

                  {matchedRoutes.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {matchedRoutes.map((r) => (
                        <button
                          key={r.path}
                          type="button"
                          onClick={() => {
                            navigate(r.path);
                            setGuideOpen(false);
                          }}
                          className="px-2.5 py-1 rounded-full bg-gold/15 border border-gold/40 text-gold text-[11px] font-sub font-bold uppercase tracking-wider inline-flex items-center gap-1 hover:bg-gold hover:text-obsidian transition"
                        >
                          <Compass className="w-3 h-3" />
                          {r.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            <div ref={listEndRef} />
          </div>

          {/* Suggested Prompts */}
          <div className="px-4 pb-2 flex gap-1.5 overflow-x-auto">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={streaming}
                onClick={() => void submitMessage(q)}
                className="shrink-0 px-2.5 py-1 rounded-full bg-abyss border border-slate-700 text-[11px] text-slate-300 hover:border-cyan-electric/50 hover:text-cyan-mist transition"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitMessage(input);
            }}
            className="p-3 border-t border-cyan-electric/15 bg-obsidian/70 flex items-center gap-2"
          >
            {sttCtor && (
              <button
                type="button"
                onClick={startVoiceInput}
                aria-label={listening ? 'Listening...' : 'Speak prompt'}
                title="Voice input"
                className={`h-10 w-10 rounded-xl border flex items-center justify-center shrink-0 transition ${
                  listening
                    ? 'border-red-400 bg-red-500/20 text-red-300 animate-pulse'
                    : 'border-slate-700 bg-midnight text-cyan-mist hover:border-cyan-electric'
                }`}
              >
                {listening ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              </button>
            )}
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about games, tech, updates..."
              aria-label="Ask Nylarion AI Studio Guide"
              className="flex-1 min-w-0 h-10 rounded-xl bg-midnight border border-slate-700 px-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-electric outline-none"
            />
            <button
              type="submit"
              disabled={streaming || !input.trim()}
              aria-label="Send message"
              className="h-10 w-10 rounded-xl bg-cyan-electric text-obsidian flex items-center justify-center shrink-0 hover:bg-cyan-mist disabled:opacity-50 transition"
            >
              {streaming ? <Sparkles className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </form>
        </aside>
      )}
    </>
  );
};
