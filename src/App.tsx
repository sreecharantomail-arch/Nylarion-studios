import React, { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { NylarionGuide } from './components/ai/NylarionGuide';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import { Footer } from './components/layout/Footer';
import { Header } from './components/layout/Header';
import { ReturnToTop } from './components/ui/ReturnToTop';
import { AudioProvider } from './context/AudioContext';
import { StudioProvider } from './context/StudioContext';
import { api } from './services/api';

// Code-split routes to keep initial bundle lean
const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })));
const UniversePage = lazy(() => import('./pages/UniversePage').then((m) => ({ default: m.UniversePage })));
const PlanetPage = lazy(() => import('./pages/PlanetPage').then((m) => ({ default: m.PlanetPage })));
const AboutPage = lazy(() => import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })));
const GamesPage = lazy(() => import('./pages/GamesPage').then((m) => ({ default: m.GamesPage })));
const GameDetailPage = lazy(() => import('./pages/GameDetailPage').then((m) => ({ default: m.GameDetailPage })));
const JournalPage = lazy(() => import('./pages/JournalPage').then((m) => ({ default: m.JournalPage })));
const TechnologyPage = lazy(() => import('./pages/TechnologyPage').then((m) => ({ default: m.TechnologyPage })));
const ProcessPage = lazy(() => import('./pages/ProcessPage').then((m) => ({ default: m.ProcessPage })));
const CommunityPage = lazy(() => import('./pages/CommunityPage').then((m) => ({ default: m.CommunityPage })));
const LaunchCenterPage = lazy(() => import('./pages/LaunchCenterPage').then((m) => ({ default: m.LaunchCenterPage })));
const ContactPage = lazy(() => import('./pages/ContactPage').then((m) => ({ default: m.ContactPage })));
const IdeaForgePage = lazy(() => import('./pages/IdeaForgePage').then((m) => ({ default: m.IdeaForgePage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const PrivacyPage = lazy(() => import('./pages/LegalPages').then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import('./pages/LegalPages').then((m) => ({ default: m.TermsPage })));

const RouteTracker: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    api.trackEvent('page_view', pathname);
  }, [pathname]);
  return null;
};

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <StudioProvider>
        <AudioProvider>
          <RouteTracker />
          <div className="min-h-screen flex flex-col bg-obsidian text-slate-100">
            <a
              href="#main-content"
              className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-cyan-electric focus:text-obsidian font-bold text-xs"
            >
              Skip to content
            </a>
            <Header />
            <main id="main-content" className="flex-1">
              <ErrorBoundary>
                <Suspense
                  fallback={
                    <div className="min-h-[60vh] flex items-center justify-center">
                      <p className="font-sub text-xs tracking-[0.26em] uppercase text-cyan-mist">
                        Loading Nylarion Realm...
                      </p>
                    </div>
                  }
                >
                  <Routes>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/universe" element={<UniversePage />} />
                    <Route path="/planet" element={<PlanetPage />} />
                    <Route path="/about" element={<AboutPage />} />
                    <Route path="/games" element={<GamesPage />} />
                    <Route path="/games/:slug" element={<GameDetailPage />} />
                    <Route path="/journal" element={<JournalPage />} />
                    <Route path="/technology" element={<TechnologyPage />} />
                    <Route path="/process" element={<ProcessPage />} />
                    <Route path="/community" element={<CommunityPage />} />
                    <Route path="/launch-center" element={<LaunchCenterPage />} />
                    <Route path="/contact" element={<ContactPage />} />
                    <Route path="/idea-forge" element={<IdeaForgePage />} />
                    <Route path="/admin" element={<AdminPage />} />
                    <Route path="/privacy" element={<PrivacyPage />} />
                    <Route path="/terms" element={<TermsPage />} />
                    <Route path="*" element={<HomePage />} />
                  </Routes>
                </Suspense>
              </ErrorBoundary>
            </main>
            <Footer />
            <ReturnToTop />
            <NylarionGuide />
          </div>
        </AudioProvider>
      </StudioProvider>
    </BrowserRouter>
  );
};

