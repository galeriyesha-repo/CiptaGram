import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import type { ApiKeyEntryPublic, ApiRequestLog } from '../src/types';
import {
  readDb,
  readStoredApiKeys,
  writeDb,
  writeStoredApiKeys,
  type StoredApiKey,
} from './localDb';

const ENV_KEY_ID = 'env-default-gemini';

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

interface PoolCandidate {
  id: string;
  customName: string;
  apiKey: string;
  isEnvKey: boolean;
  active: boolean;
  order: number;
  lastStatus: 'untested' | 'healthy' | 'cooldown' | 'error';
  lastLatencyMs?: number;
  lastError?: string;
  lastTestedAt?: string;
  lastUsedAt?: string;
  requestCount: number;
  failoverCount: number;
}

// Track runtime stats for the server env key without ever writing its value to disk
const envKeyStats: Omit<PoolCandidate, 'id' | 'customName' | 'apiKey' | 'isEnvKey' | 'active' | 'order'> = {
  lastStatus: 'untested',
  requestCount: 0,
  failoverCount: 0,
};

function getCombinedPool(): PoolCandidate[] {
  const stored = readStoredApiKeys()
    .slice()
    .sort((a, b) => a.order - b.order);

  const list: PoolCandidate[] = stored.map((item) => ({
    id: item.id,
    customName: item.customName,
    apiKey: item.apiKey,
    isEnvKey: false,
    active: item.active,
    order: item.order,
    lastStatus: item.lastStatus,
    lastLatencyMs: item.lastLatencyMs,
    lastError: item.lastError,
    lastTestedAt: item.lastTestedAt,
    lastUsedAt: item.lastUsedAt,
    requestCount: item.requestCount,
    failoverCount: item.failoverCount,
  }));

  const envKey = process.env.GEMINI_API_KEY?.trim();
  if (envKey && envKey !== 'MY_GEMINI_API_KEY') {
    list.push({
      id: ENV_KEY_ID,
      customName: 'Server Environment Key',
      apiKey: envKey,
      isEnvKey: true,
      active: true,
      order: list.length + 1,
      ...envKeyStats,
    });
  }

  return list;
}

export function getPublicApiPool(): {
  keys: ApiKeyEntryPublic[];
  currentIndex: number;
  nextKeyName: string | null;
  hasEnvKey: boolean;
  activeCount: number;
} {
  const db = readDb();
  const combined = getCombinedPool();
  const activePool = combined.filter((k) => k.active);
  const safeIndex = activePool.length > 0 ? db.apiRotationIndex % activePool.length : 0;
  const nextId = activePool.length > 0 ? activePool[safeIndex]?.id : null;

  const keys: ApiKeyEntryPublic[] = combined.map((k, idx) => ({
    id: k.id,
    customName: k.customName,
    maskedKey: maskApiKey(k.apiKey),
    isEnvKey: k.isEnvKey,
    active: k.active,
    order: idx + 1,
    lastStatus: k.lastStatus,
    lastLatencyMs: k.lastLatencyMs,
    lastError: k.lastError,
    lastTestedAt: k.lastTestedAt,
    lastUsedAt: k.lastUsedAt,
    requestCount: k.requestCount,
    failoverCount: k.failoverCount,
    isNext: k.id === nextId,
  }));

  return {
    keys,
    currentIndex: safeIndex,
    nextKeyName: activePool.length > 0 ? activePool[safeIndex].customName : null,
    hasEnvKey: Boolean(process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    activeCount: activePool.length,
  };
}

function updateKeyStats(
  keyId: string,
  updates: Partial<
    Pick<
      StoredApiKey,
      | 'lastStatus'
      | 'lastLatencyMs'
      | 'lastError'
      | 'lastTestedAt'
      | 'lastUsedAt'
      | 'requestCount'
      | 'failoverCount'
    >
  >,
  incrementRequest = false,
  incrementFailover = false
): void {
  if (keyId === ENV_KEY_ID) {
    if (updates.lastStatus) envKeyStats.lastStatus = updates.lastStatus;
    if (updates.lastLatencyMs !== undefined) envKeyStats.lastLatencyMs = updates.lastLatencyMs;
    if (updates.lastError !== undefined) envKeyStats.lastError = updates.lastError;
    if (updates.lastTestedAt) envKeyStats.lastTestedAt = updates.lastTestedAt;
    if (updates.lastUsedAt) envKeyStats.lastUsedAt = updates.lastUsedAt;
    if (incrementRequest) envKeyStats.requestCount += 1;
    if (incrementFailover) envKeyStats.failoverCount += 1;
    return;
  }

  const keys = readStoredApiKeys();
  const idx = keys.findIndex((k) => k.id === keyId);
  if (idx === -1) return;
  const current = keys[idx];
  keys[idx] = {
    ...current,
    ...updates,
    requestCount: incrementRequest ? current.requestCount + 1 : current.requestCount,
    failoverCount: incrementFailover ? current.failoverCount + 1 : current.failoverCount,
  };
  writeStoredApiKeys(keys);
}

function appendLog(entry: ApiRequestLog): void {
  const db = readDb();
  db.apiRequestLogs = [entry, ...db.apiRequestLogs].slice(0, 300);
  writeDb(db);
}

function advanceRotationIndex(activeLength: number, usedPosition: number): void {
  if (activeLength <= 0) return;
  const db = readDb();
  db.apiRotationIndex = (usedPosition + 1) % activeLength;
  writeDb(db);
}

export function createGeminiClient(apiKey: string, apiVersion?: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiError(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

function isFailoverEligible(message: string): boolean {
  const m = message.toLowerCase();
  return (
    m.includes('429') ||
    m.includes('resource_exhausted') ||
    m.includes('quota') ||
    m.includes('403') ||
    m.includes('permission_denied') ||
    m.includes('api_key_invalid') ||
    m.includes('401') ||
    m.includes('503') ||
    m.includes('500') ||
    m.includes('unavailable') ||
    m.includes('overloaded') ||
    m.includes('timeout') ||
    m.includes('invalid api key')
  );
}

/**
 * Strictly executes 1 Gemini request with 1 API key selected via round-robin cursor.
 * Immediately advances cursor so the next request ALWAYS uses the next key in the pool.
 * If the key fails with a quota/auth/transient error, logs failover and tries the next key.
 */
export async function executeWithRollingKey<T>(options: {
  feature: string;
  model: string;
  apiVersion?: string;
  run: (ai: GoogleGenAI, keyMeta: { id: string; customName: string }) => Promise<T>;
}): Promise<{ data: T; usedKeyName: string; usedKeyId: string; failoverChain: string[] }> {
  const activePool = getCombinedPool().filter((k) => k.active);
  if (activePool.length === 0) {
    throw new Error(
      'Tidak ada API Key aktif. Tambahkan API Key di halaman Pengaturan API atau atur GEMINI_API_KEY di Secrets.'
    );
  }

  const db = readDb();
  const startIndex = db.apiRotationIndex % activePool.length;
  const failoverChain: string[] = [];
  let lastErr: unknown = null;

  for (let attempt = 0; attempt < activePool.length; attempt++) {
    const poolPos = (startIndex + attempt) % activePool.length;
    const candidate = activePool[poolPos];
    const startedAt = Date.now();

    // Advance the rotation pointer immediately after claiming this key
    advanceRotationIndex(activePool.length, poolPos);

    try {
      const ai = createGeminiClient(candidate.apiKey, options.apiVersion);
      const data = await options.run(ai, {
        id: candidate.id,
        customName: candidate.customName,
      });
      const latencyMs = Date.now() - startedAt;

      updateKeyStats(
        candidate.id,
        {
          lastStatus: 'healthy',
          lastLatencyMs: latencyMs,
          lastError: '',
          lastUsedAt: new Date().toISOString(),
        },
        true,
        false
      );

      appendLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        timestamp: new Date().toISOString(),
        feature: options.feature,
        model: options.model,
        apiKeyId: candidate.id,
        apiKeyName: candidate.customName,
        status: attempt > 0 ? 'failover' : 'success',
        latencyMs,
        attemptNumber: attempt + 1,
        failoverFrom: attempt > 0 ? failoverChain.join(' -> ') : undefined,
      });

      return {
        data,
        usedKeyName: candidate.customName,
        usedKeyId: candidate.id,
        failoverChain,
      };
    } catch (err) {
      const latencyMs = Date.now() - startedAt;
      const errMsg = formatGeminiError(err);
      lastErr = err;

      const isQuota = errMsg.toLowerCase().includes('429') || errMsg.toLowerCase().includes('quota');
      updateKeyStats(
        candidate.id,
        {
          lastStatus: isQuota ? 'cooldown' : 'error',
          lastLatencyMs: latencyMs,
          lastError: errMsg.slice(0, 260),
          lastUsedAt: new Date().toISOString(),
        },
        true,
        true
      );

      failoverChain.push(candidate.customName);

      appendLog({
        id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        timestamp: new Date().toISOString(),
        feature: options.feature,
        model: options.model,
        apiKeyId: candidate.id,
        apiKeyName: candidate.customName,
        status: 'error',
        latencyMs,
        attemptNumber: attempt + 1,
        errorMessage: errMsg.slice(0, 260),
      });

      if (!isFailoverEligible(errMsg) || attempt === activePool.length - 1) {
        break;
      }
    }
  }

  throw new Error(
    `Semua API Key gagal memproses permintaan (${failoverChain.join(', ')}). Error terakhir: ${formatGeminiError(lastErr)}`
  );
}

/**
 * Tests one specific API key without affecting the active round-robin cursor.
 */
export async function testSpecificApiKey(keyId: string): Promise<{
  ok: boolean;
  latencyMs: number;
  message: string;
}> {
  const candidate = getCombinedPool().find((k) => k.id === keyId);
  if (!candidate) {
    throw new Error('API Key tidak ditemukan');
  }

  const startedAt = Date.now();
  try {
    const ai = createGeminiClient(candidate.apiKey);
    const res = await ai.interactions.create({
      model: 'gemini-helium',
      input: 'Balas singkat dengan satu kata: OK',
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });
    const latencyMs = Date.now() - startedAt;
    const reply = (res.output_text ?? 'OK').trim();

    updateKeyStats(candidate.id, {
      lastStatus: 'healthy',
      lastLatencyMs: latencyMs,
      lastError: '',
      lastTestedAt: new Date().toISOString(),
    });

    appendLog({
      id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      timestamp: new Date().toISOString(),
      feature: 'Test API Key',
      model: 'gemini-helium',
      apiKeyId: candidate.id,
      apiKeyName: candidate.customName,
      status: 'success',
      latencyMs,
      attemptNumber: 1,
    });

    return { ok: true, latencyMs, message: `Terhubung (${reply.slice(0, 24)})` };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const msg = formatGeminiError(err);
    updateKeyStats(candidate.id, {
      lastStatus: msg.toLowerCase().includes('429') ? 'cooldown' : 'error',
      lastLatencyMs: latencyMs,
      lastError: msg.slice(0, 260),
      lastTestedAt: new Date().toISOString(),
    });

    appendLog({
      id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      timestamp: new Date().toISOString(),
      feature: 'Test API Key',
      model: 'gemini-helium',
      apiKeyId: candidate.id,
      apiKeyName: candidate.customName,
      status: 'error',
      latencyMs,
      attemptNumber: 1,
      errorMessage: msg.slice(0, 260),
    });

    return { ok: false, latencyMs, message: msg.slice(0, 220) };
  }
}

export function extractJsonSafely<T>(rawText: string, fallback: T): T {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstObj = cleaned.indexOf('{');
    const lastObj = cleaned.lastIndexOf('}');
    if (firstObj !== -1 && lastObj > firstObj) {
      try {
        return JSON.parse(cleaned.slice(firstObj, lastObj + 1)) as T;
      } catch {
        // continue
      }
    }
    const firstArr = cleaned.indexOf('[');
    const lastArr = cleaned.lastIndexOf(']');
    if (firstArr !== -1 && lastArr > firstArr) {
      try {
        return JSON.parse(cleaned.slice(firstArr, lastArr + 1)) as T;
      } catch {
        // continue
      }
    }
    return fallback;
  }
}
