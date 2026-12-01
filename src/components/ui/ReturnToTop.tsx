import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

export const ReturnToTop: React.FC = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 420);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      aria-label="Return to top"
      className="fixed bottom-24 right-5 z-30 h-10 w-10 rounded-full border border-gold/40 bg-midnight/90 text-gold shadow-gold hover:bg-gold hover:text-obsidian transition flex items-center justify-center"
    >
      <ArrowUp className="w-4 h-4" />
    </button>
  );
};

