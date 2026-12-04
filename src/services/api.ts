import type {
  AnnouncementItem,
  ForgeResponse,
  GameProject,
  HealthResponse,
  JournalEntry,
  StudioSection,
} from '../types/studio';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  let data: Record<string, unknown> = {};
  try {
    data = await res.json();
  } catch {
    // non-json body
  }
  if (!res.ok) {
    throw new Error(String(data.error || `Request failed (${res.status})`));
  }
  return data as T;
}

export const api = {
  getHealth: () => requestJson<HealthResponse>('/api/health'),

  getStudio: () =>
    requestJson<{
      sections: Record<string, StudioSection>;
      announcements: AnnouncementItem[];
    }>('/api/studio'),

  getProjects: () => requestJson<{ projects: GameProject[] }>('/api/projects'),

  getProjectDetail: (slug: string) =>
    requestJson<{ project: GameProject; updates: JournalEntry[] }>(
      `/api/projects/${encodeURIComponent(slug)}`
    ),

  getJournal: (projectSlug?: string) =>
    requestJson<{ entries: JournalEntry[] }>(
      projectSlug ? `/api/journal?project=${encodeURIComponent(projectSlug)}` : '/api/journal'
    ),

  subscribeNewsletter: (payload: { email: string; interest: string; website?: string }) =>
    requestJson<{ ok: boolean; message: string }>('/api/community/subscribe', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  registerPlaytester: (payload: {
    name: string;
    email: string;
    platform: string;
    preferredGame: string;
    notes?: string;
    website?: string;
  }) =>
    requestJson<{ ok: boolean; message: string }>('/api/community/playtest', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  submitContact: (payload: {
    name: string;
    email: string;
    category: string;
    subject: string;
    message: string;
    website?: string;
  }) =>
    requestJson<{ ok: boolean; message: string }>('/api/contact', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  trackEvent: (eventType: string, path: string, meta: Record<string, unknown> = {}) => {
    fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventType, path, meta }),
      keepalive: true,
    }).catch(() => {});
  },

  forgeConcept: (payload: { category: string; genre: string; tone: string; prompt: string }) =>
    requestJson<ForgeResponse>('/api/ai/forge', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getDiscoveries: (profileId: string) =>
    requestJson<{ profileId: string; discoveredIds: string[]; count: number }>(
      `/api/discoveries?profileId=${encodeURIComponent(profileId)}`
    ),

  recordDiscovery: (profileId: string, landmarkId: string, regionId: string) =>
    requestJson<{ ok: boolean; discoveredIds: string[]; count: number }>('/api/discoveries', {
      method: 'POST',
      body: JSON.stringify({ profileId, landmarkId, regionId }),
    }),

  async streamGuide(
    payload: { message: string; history: Array<{ role: 'user' | 'assistant'; content: string }> },
    handlers: {
      onMeta?: (meta: { providerConfigured: boolean }) => void;
      onDelta: (delta: string) => void;
      onDone: (done: { usedFallback: boolean; fullText: string }) => void;
      onError: (message: string) => void;
    },
    signal?: AbortSignal
  ) {
    const res = await fetch('/api/ai/guide/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });

    if (!res.ok) {
      let msg = `Request failed (${res.status})`;
      try {
        const err = await res.json();
        if (err?.error) msg = err.error;
      } catch {
        // ignore
      }
      handlers.onError(msg);
      return;
    }

    const reader = res.body?.getReader();
    if (!reader) {
      handlers.onError('Streaming is unsupported in this browser.');
      return;
    }

    const decoder = new TextDecoder();
    let buffer = '';
    let currentEvent = 'message';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        if (line.startsWith('event:')) {
          currentEvent = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          const raw = line.slice(5).trim();
          if (!raw) continue;
          try {
            const parsed = JSON.parse(raw);
            if (currentEvent === 'meta') handlers.onMeta?.(parsed);
            else if (currentEvent === 'delta') handlers.onDelta(parsed.delta || '');
            else if (currentEvent === 'done') handlers.onDone(parsed);
            else if (currentEvent === 'error') handlers.onError(parsed.error || 'AI error');
          } catch {
            // ignore malformed chunk
          }
        }
      }
    }
  },
};

export function adminRequest<T>(url: string, csrfToken: string, init?: RequestInit): Promise<T> {
  return requestJson<T>(url, {
    ...init,
    headers: {
      ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
      ...(init?.headers || {}),
    },
  });
}

