export const VERIFIED_PROJECTS = [
  {
    slug: 'hidzy',
    title: 'HIDZY',
    genre: 'Multiplayer Stealth & Hide-and-Seek',
    tagline: 'Red Seekers vs. Blue Hiders across atmospheric top-down arenas.',
    summary:
      'Built in Godot 4.7 with authoritative multiplayer, offline bot arenas, custom touch layout controls, and Android release architecture.',
    story:
      'In forgotten ruins, abandoned villages, and frozen outposts, Red Seekers sweep lantern beams across shadowed terrain while Blue Hiders vanish into cover and outmaneuver capture.',
    gameplay:
      'Supports Offline Bot matches (Easy, Normal, Hard AI with zero network dependency), Public Matchmaking (3 Red vs 5 Blue with fair team rotation), Private Rooms with 6-character codes, and Grand Battlefield (7 Red vs 12 Blue).',
    features: [
      'Authoritative headless Godot match server + Node.js/Fastify/SQLite control backend',
      'Four distinct playable maps: Forgotten Forest, Abandoned Village, Frozen Outpost, and Grand Battlefield',
      'Custom Mobile Control Layout Editor for joystick & fire button placement, scale, and opacity',
      'Hardware-backed Android Keystore (AES-256-GCM) credential vault & opt-in telemetry controls',
      'In-game Nylarion Coin Store with Server-Side Verified (SSV) rewarded ads unlocking Grand Battlefield',
    ],
    status: 'Testing Ready (v1.0.0)',
    platforms: ['Android (Google Play Target)', 'Windows (Dev / Server)'],
    release_date: 'Pending final studio release setup',
    is_confirmed_release: 0,
    hero_image: '/assets/games/hidzy/feature-banner.png',
    screenshots: [
      { url: '/assets/games/hidzy/feature-banner.png', caption: 'HIDZY Key Feature Artwork' },
      { url: '/assets/games/hidzy/map-forgotten-forest.png', caption: 'Map: Forgotten Forest' },
      { url: '/assets/games/hidzy/map-abandoned-village.png', caption: 'Map: Abandoned Village' },
      { url: '/assets/games/hidzy/map-frozen-outpost.png', caption: 'Map: Frozen Outpost' },
      { url: '/assets/games/hidzy/map-grand-battlefield.png', caption: 'Map: Grand Battlefield' },
      { url: '/assets/games/hidzy/nylarion-coin.png', caption: 'Nylarion Studios Virtual Coin' },
    ],
    trailer_url: '',
    tech_stack: [
      'Godot 4.7.2 (GL Compatibility & Jolt Physics)',
      'Node.js 24 + TypeScript + Fastify + SQLite WAL',
      'Kotlin Android v2 Plugins (Keystore, AdMob SSV, Clarity)',
    ],
    future_plans:
      'Complete production signing keystore, live HTTPS/WSS server deployment, physical Android device matrix sign-off, and closed Google Play testing.',
    featured: 1,
    sort_order: 1,
  },
  {
    slug: 'equinox',
    title: 'Equinox',
    genre: 'Open-World Equestrian Adventure',
    tagline: 'Photorealistic open-world horse taming, riding, bonding, and exploration.',
    summary:
      'Unreal Engine 5.8 C++ open-world horse adventure centered on wild herds, natural gait mechanics, trust-based taming, and dynamic biomes.',
    story:
      'Traverse untamed grasslands and mountain regions where wild herds roam autonomously, forming deep trust bonds with distinctive breeds and unlocking specialized equine abilities.',
    gameplay:
      'Six-gait locomotion architecture (Idle, Walk, Trot, Canter, Gallop, Sprint), trust-building and taming progression, herd simulation, dynamic time-of-day/environment systems, quests, and persistent saves.',
    features: [
      'Modular Unreal Engine 5.8 C++ gameplay subsystems (Horse, AI, World, Wildlife, Quest, Save)',
      'Multi-state horse AI behavior (Roam, Graze, Drink, Flee, Stay, Approaching Player)',
      'Breed data-asset pipeline beginning with Meadow Runner (DA_MeadowRunner)',
      'Enhanced Input on-foot and mounted control contexts with mount/dismount & whistle mechanics',
      'World Partition / streaming manager, Niagara VFX, PCG, Water, and Landmass plugins enabled',
    ],
    status: 'In Active Development (Prototype)',
    platforms: ['PC (Windows)'],
    release_date: 'Unconfirmed — In Development',
    is_confirmed_release: 0,
    hero_image: '/assets/concept/legendary-white-horse.png',
    screenshots: [
      {
        url: '/assets/concept/legendary-white-horse.png',
        caption: 'Nylarion Royal Steed Concept Artwork (Pre-engine visual reference)',
      },
    ],
    trailer_url: '',
    tech_stack: [
      'Unreal Engine 5.8 (C++ Gameplay Modules)',
      'GameplayAbilities, EnhancedInput, AIModule, NavigationSystem',
      'Niagara, PCG, Water, Landmass & Python Editor Automation',
    ],
    future_plans:
      'Complete rigged equine skeletal animation pipelines, world biome dressing, quest arcs, and playable vertical-slice milestones.',
    featured: 1,
    sort_order: 2,
  },
  {
    slug: 'nemesis',
    title: 'NEMESIS',
    genre: 'AI Fighting Game (Concept)',
    tagline: 'Early-concept competitive and boss-encounter AI fighting experience.',
    summary:
      'Early pre-production concept exploring character selection, private multiplayer rooms, and escalating final-boss encounters powered by adaptive AI.',
    story:
      'Design exploration centered on pitting players against intelligent combat rivals across solo boss gauntlets and private head-to-head rooms.',
    gameplay:
      'Planned core modes sketched in early wireframes include Character Roster selection, Solo Start, Multiplayer, Private Rooms, and Final Boss battles.',
    features: [
      'Early UX flow architecture covering Character Roster, Start, Multiplayer, Private Room, and Final Boss',
      'Exploring adaptive AI opponent behaviors and fighting game pacing',
    ],
    status: 'Concept / Early Pre-Production',
    platforms: ['To Be Announced'],
    release_date: 'Unconfirmed — Concept Stage',
    is_confirmed_release: 0,
    hero_image: '/assets/games/nemesis/concept-wireframe.png',
    screenshots: [
      {
        url: '/assets/games/nemesis/concept-wireframe.png',
        caption: 'Early Menu & Mode Architecture Wireframe',
      },
    ],
    trailer_url: '',
    tech_stack: ['Concept & AI Combat Prototyping'],
    future_plans:
      'Move from UI/mode architecture wireframe into combat mechanics prototyping and visual character concepts.',
    featured: 0,
    sort_order: 3,
  },
];

export const VERIFIED_JOURNAL_ENTRIES = [
  {
    slug: 'hidzy-v1-pre-release-qa-milestone',
    project_slug: 'hidzy',
    stage: 'Testing & Verification',
    title: 'HIDZY Reaches Testing Ready Status (v1.0.0)',
    summary:
      'Automated Godot headless suites, Node control service verification, and Android APK/AAB packaging pipelines are complete and passing.',
    content:
      'HIDZY completed its full pre-release QA audit across 63 GDScript files, Fastify/SQLite control services, and custom Kotlin Android v2 plugins (HidzyKeystore, HidzyAdMob, HidzyClarity). Automated checks verified 14 Godot suites, 28 Node control service tests, and clean Debug APK + Release AAB exports. Remaining steps focus purely on production signing, live HTTPS/WSS hosting, hosted privacy policy links, and physical device testing.',
    author_label: 'Nylarion Engineering',
    media_url: '/assets/games/hidzy/feature-banner.png',
    published_at: '2026-11-27',
  },
  {
    slug: 'equinox-horse-foundation-phase-12',
    project_slug: 'equinox',
    stage: 'Architecture & Systems',
    title: 'Equinox C++ Horse Foundation & World Subsystems',
    summary:
      'Established core Unreal Engine 5.8 C++ gameplay subsystems for horse gaits, herds, bonding, wildlife, quests, and streaming.',
    content:
      'Equinox development focused on clean C++ system boundaries: EQHorseTypes defines six locomotion gaits (Idle through Sprint) alongside independent taming/trust states, while DA_MeadowRunner establishes data-driven breed parameters. Editor Python scripts automate input action mapping and runtime verification on MainMenu.umap.',
    author_label: 'Nylarion Systems',
    media_url: '/assets/concept/legendary-white-horse.png',
    published_at: '2026-10-03',
  },
  {
    slug: 'nemesis-early-mode-architecture',
    project_slug: 'nemesis',
    stage: 'Concept Creation',
    title: 'NEMESIS Initial Mode & Boss Flow Concept',
    summary:
      'Defined core navigation flow connecting character selection, multiplayer, private rooms, and final boss encounters.',
    content:
      'Early pre-production wireframes map out the core player loop for NEMESIS, framing how players move from character selection into either private multiplayer lobbies or a final-boss AI challenge.',
    author_label: 'Nylarion Design',
    media_url: '/assets/games/nemesis/concept-wireframe.png',
    published_at: '2026-11-25',
  },
  {
    slug: 'nylarion-web-realm-transformation',
    project_slug: 'equinox',
    stage: 'Creative Technology',
    title: 'Crafting the Living Nylarion Web Universe',
    summary:
      'Upgrading Nylarion Studios from a single-page site into an interactive 3D fantasy showcase powered by Three.js, React, and grounded AI.',
    content:
      'Inspired by the studio’s white-armored steed concept and real development portfolio, our web platform now pairs a five-chapter 3D realm journey with transparent project journals, creative AI tooling, and hardened backend services on Node.js 24 and Express 5.',
    author_label: 'Nylarion Web Team',
    media_url: '/assets/brand/nylarion-logo-lockup.jpg',
    published_at: '2026-12-01',
  },
];

export const VERIFIED_ANNOUNCEMENTS = [
  {
    title: 'HIDZY v1.0.0 Pre-Release Testing Milestone',
    summary:
      'HIDZY has reached Testing Ready status with Offline Bot mode, Public Matchmaking, Private Rooms, and Grand Battlefield verified in automated suites.',
    body: 'Closed testing preparations and production infrastructure setup are our next active steps before public Google Play rollout.',
    tag: 'Milestone',
    project_slug: 'hidzy',
    is_featured: 1,
    published_at: '2026-11-27',
  },
  {
    title: 'Nylarion Studios Universe Portal Launches',
    summary:
      'Explore our 5-chapter interactive realm, inspect live project journals for HIDZY, Equinox, and NEMESIS, or experiment in Idea Forge.',
    body: 'Playtesters and collaborators can now register interest or contact the studio directly through our upgraded portal.',
    tag: 'Studio',
    project_slug: '',
    is_featured: 1,
    published_at: '2026-12-01',
  },
];

export const VERIFIED_STUDIO_SECTIONS = {
  identity: {
    title: 'Nylarion Studios',
    subtitle: 'Play Beyond Reality.',
    body: 'Nylarion Studios is an independent game development studio established in 2026, dedicated to building immersive games and creative digital experiences.',
    extra: {
      founded: 2026,
      type: 'Independent Game Development Studio',
      status: 'Growing',
      primaryFocus: 'Games',
      email: 'nylarionstudios@gmail.com',
      platforms: ['Mobile', 'PC', 'Interactive Web'],
    },
  },
  vision: {
    title: 'Vision & Mission',
    subtitle: 'Quality Over Quantity',
    body: 'Our mission is to create engaging and memorable games that combine creativity, technology, and meaningful player experiences. Our vision is to grow into a globally recognized independent game development studio known for quality, innovation, and unforgettable experiences.',
    extra: {
      philosophy:
        'Every game we craft is built with clean design, technical precision, and authentic player feedback. We embrace new technologies while keeping player experience at the heart of everything we create.',
      values: [
        {
          name: 'Creativity',
          description:
            'Pushing artistic boundaries to design unique worlds, compelling mechanics, and stories that resonate with players.',
        },
        {
          name: 'Innovation',
          description:
            'Exploring new game engines, interactive technologies, and concepts to deliver fresh experiences.',
        },
        {
          name: 'Quality',
          description:
            'Prioritizing clean code, polished presentation, and thoughtful game design over rushed production cycles.',
        },
        {
          name: 'Community',
          description:
            'Building transparent relationships with players and using feedback to evolve and improve games.',
        },
      ],
    },
  },
  footer: {
    title: 'Nylarion Studios',
    subtitle: 'Play Beyond Reality.',
    body: 'Nylarion Studios is driven by a passion for creating interactive experiences that entertain, inspire, and leave a lasting impression. From concept to completion, the studio focuses on thoughtful design, technical excellence, and continuous innovation.',
    extra: {},
  },
};

export const VERIFIED_KNOWLEDGE_ITEMS = [
  {
    key: 'studio-overview',
    category: 'Identity',
    title: 'About Nylarion Studios',
    content:
      'Nylarion Studios is an independent game development studio founded in 2026 with the tagline "Play Beyond Reality." Official contact email: nylarionstudios@gmail.com. Focuses on immersive games across mobile, PC, and interactive platforms.',
  },
  {
    key: 'values-and-philosophy',
    category: 'Philosophy',
    title: 'Values & Development Philosophy',
    content:
      'Core values are Creativity, Innovation, Quality, and Community. Philosophy: Quality over quantity — clean architecture, technical precision, and authentic player feedback.',
  },
  {
    key: 'game-hidzy',
    category: 'Games',
    title: 'HIDZY (Godot 4.7)',
    content:
      'HIDZY is a Red vs Blue Hide-and-Seek game for Android built in Godot 4.7.2 with Kotlin Android plugins and a Node.js/TypeScript/Fastify/SQLite control server. Features Offline Bot mode, Public Matchmaking (3R vs 5B), Private Rooms, Grand Battlefield (7R vs 12B), 4 maps, and a Custom Control Layout Editor. Status: v1.0.0 Testing Ready; release date unconfirmed pending production setup and physical testing.',
  },
  {
    key: 'game-equinox',
    category: 'Games',
    title: 'Equinox (Unreal Engine 5.8)',
    content:
      'Equinox is an open-world horse adventure game in Unreal Engine 5.8 C++ featuring horse taming, riding, bonding, 6 locomotion gaits, autonomous horse herds, wildlife, quests, and dynamic time/environment systems. Status: Active Development / Prototype; release date unconfirmed.',
  },
  {
    key: 'game-nemesis',
    category: 'Games',
    title: 'NEMESIS (Concept)',
    content:
      'NEMESIS is an early-stage AI fighting game concept exploring character rosters, multiplayer, private rooms, and final boss encounters. Status: Concept / Early Pre-Production; engine and release details have not been published.',
  },
  {
    key: 'unpublished-policy',
    category: 'Rules',
    title: 'Unpublished Facts Policy',
    content:
      'Nylarion Studios has not published individual team member rosters, third-party publisher partnerships, awards, pricing, social media handles, or confirmed public launch dates. Never fabricate these.',
  },
];

