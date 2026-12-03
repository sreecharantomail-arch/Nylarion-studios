export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type ChapterId = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface ScreenshotItem {
  url: string;
  caption: string;
}

export interface GameProject {
  id: number;
  slug: string;
  title: string;
  genre: string;
  tagline: string;
  summary: string;
  story: string;
  gameplay: string;
  features: string[];
  status: string;
  platforms: string[];
  releaseDate: string;
  isConfirmedRelease: boolean;
  heroImage: string;
  screenshots: ScreenshotItem[];
  trailerUrl: string;
  techStack: string[];
  futurePlans: string;
  featured: boolean;
  sortOrder: number;
  updatedAt?: string;
}

export interface JournalEntry {
  id: number;
  slug: string;
  project_slug: string;
  stage: string;
  title: string;
  summary: string;
  content: string;
  author_label: string;
  media_url: string;
  published_at: string;
}

export interface AnnouncementItem {
  id: number;
  title: string;
  summary: string;
  body: string;
  tag: string;
  project_slug: string;
  is_featured: number;
  published_at: string;
}

export interface StudioSection {
  title: string;
  subtitle: string;
  body: string;
  extra?: Record<string, unknown>;
}

export interface HealthResponse {
  ok: boolean;
  backend: boolean;
  aiConfigured: boolean;
  provider: string;
  model: string;
  knowledgeBaseLoaded: boolean;
  projectCount: number;
  persistence: string;
}

export interface ForgeConcept {
  title: string;
  conceptType: string;
  premise: string;
  worldHook: string;
  coreMechanics: string[];
  visualDirection: string;
  nextPrototypeStep: string;
}

export interface ForgeResponse {
  aiGenerated: boolean;
  notice: string;
  providerConfigured: boolean;
  concept: ForgeConcept;
}

