import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#03050c',
        midnight: '#060a18',
        abyss: '#0a1026',
        sapphire: {
          DEFAULT: '#1d4ed8',
          glow: '#2563eb',
          deep: '#0f1f4b',
        },
        cyan: {
          electric: '#00e8ff',
          mist: '#7df4ff',
        },
        gold: {
          DEFAULT: '#e2b857',
          bright: '#f7d889',
          antique: '#a67f2e',
        },
      },
      fontFamily: {
        display: ['"Cinzel"', '"Orbitron"', 'serif'],
        tech: ['"Orbitron"', 'sans-serif'],
        sub: ['"Rajdhani"', 'sans-serif'],
        sans: ['"Inter"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        sapphire: '0 0 40px rgba(37, 99, 235, 0.25)',
        cyan: '0 0 28px rgba(0, 232, 255, 0.35)',
        gold: '0 0 32px rgba(226, 184, 87, 0.28)',
      },
      keyframes: {
        floatSlow: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-8px)' },
        },
        pulseGlow: {
          '0%, 100%': { opacity: '0.55' },
          '50%': { opacity: '1' },
        },
      },
      animation: {
        'float-slow': 'floatSlow 5s ease-in-out infinite',
        'pulse-glow': 'pulseGlow 3s ease-in-out infinite',
      },
    },
  },
  plugins: [],
} satisfies Config;

