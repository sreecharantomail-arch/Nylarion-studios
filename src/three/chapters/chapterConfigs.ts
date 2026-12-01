import type { ChapterId } from '../../types/studio';
import { getTrailCenterX, getTrailTangentYaw, sampleTerrainY } from '../forest/forestTerrain';

export { sampleTerrainY };

export type HorseGait =
  | 'Idle'
  | 'Walk'
  | 'Trot'
  | 'Gallop'
  | 'TurnLeft'
  | 'TurnRight'
  | 'Stop'
  | 'Jump'
  | 'Land';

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

export const CHAPTERS: Record<ChapterId, ChapterConfig> = {
  1: {
    id: 1,
    roman: 'I',
    name: 'Forest Entrance',
    subtitle: 'Celestial Arrival — Nylarion Realm',
    description:
      'Golden sunlight pierces ancient Scots pines at the threshold of Nylarion Studios, awakening our armored white guardian.',
    horsePos: [getTrailCenterX(26), 26],
    horseYaw: getTrailTangentYaw(26) + 0.14,
    defaultGait: 'Idle',
    camOffset: [3.9, 2.15, 5.4],
    lookOffset: [-0.2, 1.85, -3.6],
    fogColor: '#13263a',
    fogNear: 24,
    fogFar: 98,
    skyTop: '#0d2240',
    ambientIntensity: 0.78,
  },
  2: {
    id: 2,
    roman: 'II',
    name: 'Ancient Forest',
    subtitle: 'Where Worlds Take Root',
    description:
      'Deep emerald fir groves, weathered stone ruins, fallen timber, and mossy roots veil the hidden sanctuary path.',
    horsePos: [getTrailCenterX(4), 4],
    horseYaw: getTrailTangentYaw(4),
    defaultGait: 'Walk',
    camOffset: [-4.2, 2.25, 5.8],
    lookOffset: [0.3, 1.95, -4.5],
    fogColor: '#10242c',
    fogNear: 20,
    fogFar: 86,
    skyTop: '#0a1c33',
    ambientIntensity: 0.72,
  },
  3: {
    id: 3,
    roman: 'III',
    name: 'Waterfall Sanctuary',
    subtitle: 'Sacred Brook & Studio Waystones',
    description:
      'Crossing the crystal stone ford below a cliffside cascade surrounded by mossy granite boulders, ferns, and glowing waystones.',
    horsePos: [getTrailCenterX(-26), -26],
    horseYaw: getTrailTangentYaw(-26) - 0.16,
    defaultGait: 'Trot',
    camOffset: [5.4, 2.6, 5.8],
    lookOffset: [-4.2, 1.9, -1.6],
    fogColor: '#132a3e',
    fogNear: 24,
    fogFar: 96,
    skyTop: '#10294a',
    ambientIntensity: 0.84,
  },
  4: {
    id: 4,
    roman: 'IV',
    name: 'Flower Valley',
    subtitle: 'Sunlit Clearing of Craft',
    description:
      'Wildflower meadows and flowering jacaranda boughs open around a sunlit alpine bowl brimming with color and movement.',
    horsePos: [getTrailCenterX(-51), -51],
    horseYaw: getTrailTangentYaw(-51),
    defaultGait: 'Gallop',
    camOffset: [4.2, 2.35, 6.2],
    lookOffset: [0, 1.75, -7.2],
    fogColor: '#1b314a',
    fogNear: 26,
    fogFar: 108,
    skyTop: '#183760',
    ambientIntensity: 0.9,
  },
  5: {
    id: 5,
    roman: 'V',
    name: 'Legendary Trail',
    subtitle: 'Citadel & Living Kingdom Reveal',
    description:
      'Follow the elevated mountain ridge through the Sanctuary Archway toward the glowing citadel portals of Nylarion Studios.',
    horsePos: [getTrailCenterX(-64), -64],
    horseYaw: Math.PI * 0.94,
    defaultGait: 'Idle',
    camOffset: [1.5, 2.85, 8.2],
    lookOffset: [0, 3.0, -18.5],
    fogColor: '#0e1d3b',
    fogNear: 28,
    fogFar: 122,
    skyTop: '#081734',
    ambientIntensity: 0.86,
  },
};

export const REALM_MARKERS: RealmMarker[] = [
  // Chapter 3 Interactive Waystones along the Sanctuary Brook & Trail
  {
    id: 'waystone-identity',
    chapter: 3,
    label: 'Studio Identity',
    category: 'Waystone I',
    summary:
      'Founded in 2026 under the banner "Play Beyond Reality." — an independent studio uniting imagination and discipline.',
    position: [getTrailCenterX(-15) - 3.6, sampleTerrainY(getTrailCenterX(-15) - 3.6, -15) + 1.4, -15],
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
    position: [getTrailCenterX(-19) + 3.6, sampleTerrainY(getTrailCenterX(-19) + 3.6, -19) + 1.4, -19],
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
    position: [getTrailCenterX(-24) - 3.8, sampleTerrainY(getTrailCenterX(-24) - 3.8, -24) + 1.5, -24],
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
    position: [getTrailCenterX(-29) + 3.8, sampleTerrainY(getTrailCenterX(-29) + 3.8, -29) + 1.5, -29],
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
    position: [getTrailCenterX(-34) - 3.0, sampleTerrainY(getTrailCenterX(-34) - 3.0, -34) + 1.5, -34],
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
