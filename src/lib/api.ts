import type {
  ApiKeyEntryPublic,
  ApiRequestLog,
  AspectRatio,
  AssetKind,
  BrandProfile,
  ContentFormat,
  ContentIdea,
  FlowPromptBundle,
  LocalAsset,
  RenderQueueJob,
  ResearchSession,
  StoryboardProject,
  SubtitleCue,
  VideoOutputStyle,
  WorkspaceSnapshot,
} from '../types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(text || `HTTP ${res.status}`);
  }
  if (!res.ok) {
    const errObj = parsed as { error?: string } | null;
    throw new Error(errObj?.error || `Permintaan gagal (HTTP ${res.status})`);
  }
  return parsed as T;
}

export interface ApiSettingsResponse {
  keys: ApiKeyEntryPublic[];
  currentIndex: number;
  nextKeyName: string | null;
  hasEnvKey: boolean;
  activeCount: number;
  logs: ApiRequestLog[];
}

const OFFLINE_WORKSPACE_KEY = 'ciptagram_offline_workspace_v1';

export const api = {
  getWorkspace: async (): Promise<WorkspaceSnapshot> => {
    try {
      const data = await requestJson<WorkspaceSnapshot>('/api/workspace');
      try {
        localStorage.setItem(OFFLINE_WORKSPACE_KEY, JSON.stringify(data));
      } catch {
        // ignore quota errors
      }
      return data;
    } catch (err) {
      try {
        const cached = localStorage.getItem(OFFLINE_WORKSPACE_KEY);
        if (cached) {
          return JSON.parse(cached) as WorkspaceSnapshot;
        }
      } catch {
        // ignore parse errors
      }
      throw err;
    }
  },

  // Brands
  createBrand: (data: Partial<BrandProfile>) =>
    requestJson<BrandProfile>('/api/brands', { method: 'POST', body: JSON.stringify(data) }),
  updateBrand: (id: string, data: Partial<BrandProfile>) =>
    requestJson<BrandProfile>(`/api/brands/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteBrand: (id: string) => requestJson<{ ok: boolean }>(`/api/brands/${id}`, { method: 'DELETE' }),

  // Assets
  uploadAsset: (payload: {
    brandId: string;
    name: string;
    kind: AssetKind;
    mimeType: string;
    dataBase64: string;
    tags?: string;
  }) => requestJson<LocalAsset>('/api/assets', { method: 'POST', body: JSON.stringify(payload) }),
  deleteAsset: (id: string) => requestJson<{ ok: boolean }>(`/api/assets/${id}`, { method: 'DELETE' }),

  // Rolling API Settings
  getApiSettings: () => requestJson<ApiSettingsResponse>('/api/settings/keys'),
  addApiKey: (customName: string, apiKey: string) =>
    requestJson<ApiSettingsResponse>('/api/settings/keys', {
      method: 'POST',
      body: JSON.stringify({ customName, apiKey }),
    }),
  updateApiKey: (id: string, payload: { customName?: string; active?: boolean; apiKey?: string }) =>
    requestJson<ApiSettingsResponse>(`/api/settings/keys/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteApiKey: (id: string) =>
    requestJson<ApiSettingsResponse>(`/api/settings/keys/${id}`, { method: 'DELETE' }),
  testApiKey: (id: string) =>
    requestJson<ApiSettingsResponse & { result: { ok: boolean; latencyMs: number; message: string } }>(
      `/api/settings/keys/${id}/test`,
      { method: 'POST' }
    ),
  reorderApiKeys: (orderedIds: string[]) =>
    requestJson<ApiSettingsResponse>('/api/settings/keys/reorder', {
      method: 'POST',
      body: JSON.stringify({ orderedIds }),
    }),
  resetRotationCursor: () =>
    requestJson<ApiSettingsResponse>('/api/settings/keys/reset-cursor', { method: 'POST' }),
  clearApiLogs: () => requestJson<ApiSettingsResponse>('/api/settings/logs', { method: 'DELETE' }),

  // Tahap 2: Research
  runResearch: (payload: {
    brandId: string;
    mode: 'auto' | 'custom';
    topicPrompt?: string;
    ideaCount: 2 | 5 | 10 | 15;
  }) =>
    requestJson<ResearchSession>('/api/ai/research', { method: 'POST', body: JSON.stringify(payload) }),
  deleteResearch: (id: string) => requestJson<{ ok: boolean }>(`/api/research/${id}`, { method: 'DELETE' }),

  // Tahap 3: Storyboards
  generateStoryboard: (payload: {
    brandId: string;
    idea?: ContentIdea;
    customTitle?: string;
    format?: ContentFormat;
    sceneCount?: number;
    aspectRatio?: AspectRatio;
  }) =>
    requestJson<{ storyboard: StoryboardProject; usedKeyName: string }>('/api/ai/storyboard', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createStoryboard: (data: StoryboardProject) =>
    requestJson<StoryboardProject>('/api/storyboards', { method: 'POST', body: JSON.stringify(data) }),
  updateStoryboard: (id: string, data: Partial<StoryboardProject>) =>
    requestJson<StoryboardProject>(`/api/storyboards/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteStoryboard: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/storyboards/${id}`, { method: 'DELETE' }),
  publishStoryboard: (
    id: string,
    payload: { instagramPostUrl?: string; notes?: string; cleanExclusiveFiles?: boolean }
  ) =>
    requestJson<{
      publishedRecord: import('../types').PublishedContentRecord;
      removedStoryboardId: string;
      removedAssetIds: string[];
      cleanedFilesCount: number;
      cleanedBytes: number;
    }>(`/api/storyboards/${id}/publish`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deletePublishedRecord: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/published/${id}`, { method: 'DELETE' }),

  // Tahap 4: Google Flow Agent Prompts
  generateFlowPrompts: (storyboardId: string, withText: boolean) =>
    requestJson<{ bundle: FlowPromptBundle; usedKeyName: string }>('/api/ai/flow-prompts', {
      method: 'POST',
      body: JSON.stringify({ storyboardId, withText }),
    }),

  // Tahap 5: Remotion Studio
  generateRemotionScript: (storyboardId: string, outputStyle: VideoOutputStyle) =>
    requestJson<{ storyboard: StoryboardProject; usedKeyName: string }>('/api/ai/remotion-script', {
      method: 'POST',
      body: JSON.stringify({ storyboardId, outputStyle }),
    }),
  generateRemotionCode: (
    storyboardId: string,
    outputStyle: VideoOutputStyle,
    skillOptions?: { enabledSkillModules?: string[]; customSkillRules?: string }
  ) =>
    requestJson<{
      code: string;
      usedKeyName: string;
      skillVersion?: string;
      appliedSkillModules?: string[];
    }>('/api/ai/remotion-code', {
      method: 'POST',
      body: JSON.stringify({
        storyboardId,
        outputStyle,
        enabledSkillModules: skillOptions?.enabledSkillModules,
        customSkillRules: skillOptions?.customSkillRules,
      }),
    }),
  generateVoiceover: (payload: {
    storyboardId: string;
    sceneId: string;
    text?: string;
    voice?: string;
    readingStyle?: string;
  }) =>
    requestJson<{
      asset: LocalAsset;
      durationSec: number;
      sceneDurationSec: number;
      storyboard: StoryboardProject | null;
      usedKeyName: string;
    }>('/api/ai/voiceover', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  generateSubtitles: (storyboardId: string) =>
    requestJson<{ subtitles: SubtitleCue[]; usedKeyName: string }>('/api/ai/subtitles', {
      method: 'POST',
      body: JSON.stringify({ storyboardId }),
    }),

  // Render Queue
  addRenderJob: (payload: Partial<RenderQueueJob>) =>
    requestJson<RenderQueueJob>('/api/queue', { method: 'POST', body: JSON.stringify(payload) }),
  updateRenderJob: (id: string, payload: Partial<RenderQueueJob>) =>
    requestJson<RenderQueueJob>(`/api/queue/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteRenderJob: (id: string) => requestJson<{ ok: boolean }>(`/api/queue/${id}`, { method: 'DELETE' }),
};

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file lokal'));
    reader.readAsDataURL(file);
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatTimecode(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = Math.floor(safe % 60);
  const tenths = Math.floor((safe % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}.${tenths}`;
}
