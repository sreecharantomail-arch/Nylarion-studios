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
    fogColor: '#162834',
    fogNear: 18,
    fogFar: 86,
    skyTop: '#0f2338',
    ambientIntensity: 0.86,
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
    fogColor: '#13242b',
    fogNear: 16,
    fogFar: 78,
    skyTop: '#0c1d2e',
    ambientIntensity: 0.82,
  },
  3: {
    id: 3,
    roman: 'III',
    name: 'Waterfall Sanctuary',
    subtitle: 'Sacred Brook & Studio Waystones',
    description:
      'Crossing the crystal stone ford below a cliffside cascade surrounded by mossy granite boulders, ferns, and glowing waystones.',
    horsePos: [getTrailCenterX(-26) + 0.55, -26],
    horseYaw: getTrailTangentYaw(-26) - 0.14,
    defaultGait: 'Trot',
    camOffset: [5.4, 2.6, 5.8],
    lookOffset: [-4.2, 1.9, -1.6],
    fogColor: '#152a38',
    fogNear: 20,
    fogFar: 88,
    skyTop: '#102840',
    ambientIntensity: 0.9,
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
    fogColor: '#1b313e',
    fogNear: 22,
    fogFar: 94,
    skyTop: '#16314c',
    ambientIntensity: 0.95,
  },
  5: {
    id: 5,
    roman: 'V',
    name: 'Legendary Trail',
    subtitle: 'Ancient Sanctuary Reveal',
    description:
      'Follow the elevated mountain ridge past the mossy waystone ruins toward the chasm bridge guarding the Forgotten Citadel.',
    horsePos: [getTrailCenterX(-64), -64],
    horseYaw: Math.PI * 0.94,
    defaultGait: 'Idle',
    camOffset: [1.5, 2.75, 7.6],
    lookOffset: [-0.2, 2.1, -13.5],
    fogColor: '#132433',
    fogNear: 22,
    fogFar: 96,
    skyTop: '#0d2038',
    ambientIntensity: 0.9,
  },
  6: {
    id: 6,
    roman: 'VI',
    name: 'Royal Citadel',
    subtitle: 'Sunspire Palace & Fountain Court',
    description:
      'Ascend the sunlit eastern processional causeway into a marble courtyard crowned by slate spires, tiered fountains, gardens, and an enterable Throne Gallery.',
    horsePos: [22.5, -46],
    horseYaw: Math.PI * 0.5,
    defaultGait: 'Trot',
    camOffset: [-6.0, 3.6, 2.4],
    lookOffset: [16.5, 3.2, 0.0],
    fogColor: '#1a2f42',
    fogNear: 26,
    fogFar: 118,
    skyTop: '#163554',
    ambientIntensity: 1.0,
  },
  7: {
    id: 7,
    roman: 'VII',
    name: 'Forgotten Keep',
    subtitle: 'Ruined Chasm Bridge & Mist Sanctum',
    description:
      'Cross the mossy arched stone bridge over an emerald gorge into weathered broken towers, ivy-wrapped ramparts, and a rune-lit sanctuary crypt.',
    horsePos: [0, -86.5],
    horseYaw: Math.PI,
    defaultGait: 'Walk',
    camOffset: [4.2, 3.8, 9.2],
    lookOffset: [-0.2, 2.6, -22.0],
    fogColor: '#102029',
    fogNear: 20,
    fogFar: 102,
    skyTop: '#0a1926',
    ambientIntensity: 0.84,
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
    position: [getTrailCenterX(-31) + 4.4, sampleTerrainY(getTrailCenterX(-31) + 4.4, -31) + 1.35, -31],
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
    position: [getTrailCenterX(-24) - 4.0, sampleTerrainY(getTrailCenterX(-24) - 4.0, -24) + 1.4, -24],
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
    position: [getTrailCenterX(-29) + 1.8, sampleTerrainY(getTrailCenterX(-29) + 1.8, -29) + 1.35, -29],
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

  // Chapter 5 Sanctuary Ruin Waystones (cleanly separated in courtyard depth)
  {
    id: 'beacon-games',
    chapter: 5,
    label: 'Hall of Worlds (Games)',
    category: 'Sanctuary Portal',
    summary: 'Inspect dedicated pages for HIDZY, Equinox, and NEMESIS with verified dev status.',
    position: [-7.2, sampleTerrainY(-7.2, -70) + 2.4, -70],
    targetRoute: '/games',
    ctaLabel: 'Browse Games',
  },
  {
    id: 'beacon-forge',
    chapter: 5,
    label: 'Arcane Idea Forge (AI)',
    category: 'Sanctuary Portal',
    summary: 'Collaborate with our AI concept forge to spark worlds, quests, and mechanics.',
    position: [7.2, sampleTerrainY(7.2, -71) + 2.4, -71],
    targetRoute: '/idea-forge',
    ctaLabel: 'Launch Idea Forge',
  },
  {
    id: 'beacon-launch',
    chapter: 5,
    label: 'Launch Center',
    category: 'Sanctuary Portal',
    summary: 'Track verified upcoming milestones, testing phases, and release readiness.',
    position: [-5.4, sampleTerrainY(-5.4, -81) + 2.7, -81],
    targetRoute: '/launch-center',
    ctaLabel: 'Visit Launch Center',
  },
  {
    id: 'beacon-community',
    chapter: 5,
    label: 'Guild & Contact',
    category: 'Sanctuary Portal',
    summary: 'Subscribe for studio dispatches, register as a playtester, or reach nylarionstudios@gmail.com.',
    position: [5.4, sampleTerrainY(5.4, -82) + 2.7, -82],
    targetRoute: '/community',
    ctaLabel: 'Join Community',
  },
];
