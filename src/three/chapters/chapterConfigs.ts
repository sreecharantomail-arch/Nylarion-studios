import type { ChapterId } from '../../types/studio';

export type HorseGait = 'Idle' | 'Walk' | 'Trot' | 'Gallop' | 'TurnLeft' | 'TurnRight' | 'Stop';

export interface ChapterConfig {
  id: ChapterId;
  roman: string;
  name: string;
  subtitle: string;
  description: string;
  horsePos: [number, number]; // x, z (y computed from terrain)
  horseYaw: number;
  defaultGait: HorseGait;
  camOffset: [number, number, number];
  lookOffset: [number, number, number];
  fogColor: string;
  fogNear: number;
  fogFar: number;
  skyTop: string;
  ambientIntensity: number;
}

export interface RealmMarker {
  id: string;
  chapter: ChapterId;
  label: string;
  category: string;
  summary: string;
  position: [number, number, number];
  targetRoute: string;
  ctaLabel: string;
}

export function sampleTerrainY(x: number, z: number): number {
  // Smooth gentle forest ridge keeping the central path natural and predictable
  const centerPathMask = Math.min(1, Math.abs(x) / 6.5);
  const gentleRoll = Math.sin(z * 0.065) * 0.25 + Math.cos(x * 0.14) * 0.12;
  const sideHills = centerPathMask * (Math.sin(x * 0.22 + z * 0.08) * 1.1 + 0.65);
  return gentleRoll * 0.35 + sideHills;
}

export const CHAPTERS: Record<ChapterId, ChapterConfig> = {
  1: {
    id: 1,
    roman: 'I',
    name: 'Celestial Arrival',
    subtitle: 'Awakening the Nylarion Universe',
    description:
      'Out of deep sapphire shadow and golden starlight emerges the armored guardian of Nylarion Studios.',
    horsePos: [0, 26],
    horseYaw: Math.PI * 0.14,
    defaultGait: 'Idle',
    camOffset: [4.2, 2.3, 4.9],
    lookOffset: [0, 1.05, 0.2],
    fogColor: '#040817',
    fogNear: 12,
    fogFar: 58,
    skyTop: '#030614',
    ambientIntensity: 0.45,
  },
  2: {
    id: 2,
    roman: 'II',
    name: 'Enchanted Forest',
    subtitle: 'Where Worlds Take Root',
    description:
      'Crossing ancient sapphire groves veiled in nocturnal mist and drifting arcane embers.',
    horsePos: [0.4, 4],
    horseYaw: Math.PI,
    defaultGait: 'Walk',
    camOffset: [-4.6, 2.5, 5.4],
    lookOffset: [0, 1.0, -1.0],
    fogColor: '#050d22',
    fogNear: 10,
    fogFar: 52,
    skyTop: '#040a1d',
    ambientIntensity: 0.52,
  },
  3: {
    id: 3,
    roman: 'III',
    name: 'Legendary Forest Path',
    subtitle: 'Five Pillars of the Studio',
    description:
      'Follow the illuminated waystones along the forest trail to discover Nylarion’s identity, vision, technology, and games.',
    horsePos: [-0.4, -22],
    horseYaw: Math.PI,
    defaultGait: 'Trot',
    camOffset: [5.0, 2.8, 6.2],
    lookOffset: [0, 1.0, -2.5],
    fogColor: '#07122b',
    fogNear: 12,
    fogFar: 64,
    skyTop: '#060f26',
    ambientIntensity: 0.62,
  },
  4: {
    id: 4,
    roman: 'IV',
    name: 'Ancient Fantasy City',
    subtitle: 'Architecture of Craft & Scale',
    description:
      'Sapphire spires and gilded bridgework rise from the valley mist, reflecting our dedication to craft and player-first engineering.',
    horsePos: [0, -50],
    horseYaw: Math.PI,
    defaultGait: 'Gallop',
    camOffset: [5.6, 3.3, 7.6],
    lookOffset: [0, 1.6, -7.0],
    fogColor: '#081330',
    fogNear: 16,
    fogFar: 78,
    skyTop: '#081538',
    ambientIntensity: 0.7,
  },
  5: {
    id: 5,
    roman: 'V',
    name: 'Kingdom Reveal',
    subtitle: 'The Living Studio Citadel',
    description:
      'At the heart of Nylarion stands the central citadel. Inspect any glowing beacon to jump directly into our games, dev journal, or AI Forge.',
    horsePos: [0, -76],
    horseYaw: Math.PI * 0.85,
    defaultGait: 'Idle',
    camOffset: [0.6, 4.4, 11.2],
    lookOffset: [0, 2.2, -6.5],
    fogColor: '#06112b',
    fogNear: 18,
    fogFar: 92,
    skyTop: '#050d24',
    ambientIntensity: 0.78,
  },
};

export const REALM_MARKERS: RealmMarker[] = [
  // Chapter 3 Interactive Waystones (Studio Identity, Vision, Game Dev, Creative Tech, Current Projects)
  {
    id: 'waystone-identity',
    chapter: 3,
    label: 'Studio Identity',
    category: 'Waystone I',
    summary:
      'Founded in 2026 under the banner "Play Beyond Reality." — an independent studio uniting imagination and discipline.',
    position: [-3.6, sampleTerrainY(-3.6, -15) + 1.4, -15],
    targetRoute: '/about',
    ctaLabel: 'Read Studio Story',
  },
  {
    id: 'waystone-vision',
    chapter: 3,
    label: 'Our Vision',
    category: 'Waystone II',
    summary:
      'Quality over quantity: growing into a globally respected independent studio built on Creativity, Innovation, Quality, and Community.',
    position: [3.8, sampleTerrainY(3.8, -19) + 1.4, -19],
    targetRoute: '/process',
    ctaLabel: 'View Creative Process',
  },
  {
    id: 'waystone-gamedev',
    chapter: 3,
    label: 'Game Development',
    category: 'Waystone III',
    summary:
      'Authoritative multiplayer in Godot 4.7 (HIDZY) and open-world C++ systems in Unreal Engine 5.8 (Equinox).',
    position: [-4.0, sampleTerrainY(-4.0, -24) + 1.4, -24],
    targetRoute: '/journal',
    ctaLabel: 'Open Dev Journal',
  },
  {
    id: 'waystone-tech',
    chapter: 3,
    label: 'Creative Technology',
    category: 'Waystone IV',
    summary:
      'Combining real-time 3D web experiences, Kotlin Android plugins, Node.js microservices, and grounded AI systems.',
    position: [3.9, sampleTerrainY(3.9, -28) + 1.4, -28],
    targetRoute: '/technology',
    ctaLabel: 'Explore Technology',
  },
  {
    id: 'waystone-projects',
    chapter: 3,
    label: 'Current Projects',
    category: 'Waystone V',
    summary:
      'Explore HIDZY (Testing Ready v1.0.0), Equinox (Active UE5 Development), and NEMESIS (Concept Stage).',
    position: [0.2, sampleTerrainY(0.2, -33) + 1.6, -33],
    targetRoute: '/games',
    ctaLabel: 'Enter Game Portfolio',
  },

  // Chapter 5 Kingdom Citadel Beacons
  {
    id: 'beacon-games',
    chapter: 5,
    label: 'Hall of Worlds (Games)',
    category: 'Citadel Portal',
    summary: 'Inspect dedicated pages for HIDZY, Equinox, and NEMESIS with verified dev status.',
    position: [-6.5, sampleTerrainY(-6.5, -83) + 2.8, -83],
    targetRoute: '/games',
    ctaLabel: 'Browse Games',
  },
  {
    id: 'beacon-forge',
    chapter: 5,
    label: 'Arcane Idea Forge (AI)',
    category: 'Citadel Portal',
    summary: 'Collaborate with our AI concept forge to spark worlds, quests, and mechanics.',
    position: [6.5, sampleTerrainY(6.5, -83) + 2.8, -83],
    targetRoute: '/idea-forge',
    ctaLabel: 'Launch Idea Forge',
  },
  {
    id: 'beacon-launch',
    chapter: 5,
    label: 'Launch Center',
    category: 'Citadel Portal',
    summary: 'Track verified upcoming milestones, testing phases, and release readiness.',
    position: [-4.2, sampleTerrainY(-4.2, -90) + 3.4, -90],
    targetRoute: '/launch-center',
    ctaLabel: 'Visit Launch Center',
  },
  {
    id: 'beacon-community',
    chapter: 5,
    label: 'Guild & Contact',
    category: 'Citadel Portal',
    summary: 'Subscribe for studio dispatches, register as a playtester, or reach nylarionstudios@gmail.com.',
    position: [4.2, sampleTerrainY(4.2, -90) + 3.4, -90],
    targetRoute: '/community',
    ctaLabel: 'Join Community',
  },
];

