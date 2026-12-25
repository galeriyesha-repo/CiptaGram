import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  ApiRequestLog,
  BrandProfile,
  LocalAsset,
  PublishedContentRecord,
  RenderQueueJob,
  ResearchSession,
  StoryboardProject,
} from '../src/types';
import {
  seedAssets,
  seedBrands,
  seedResearchSessions,
  seedStoryboards,
} from './seedData';

export interface StoredApiKey {
  id: string;
  customName: string;
  apiKey: string;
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

export interface LocalDatabase {
  brands: BrandProfile[];
  assets: LocalAsset[];
  researchSessions: ResearchSession[];
  storyboards: StoryboardProject[];
  publishedRecords: PublishedContentRecord[];
  renderQueue: RenderQueueJob[];
  apiRotationIndex: number;
  apiRequestLogs: ApiRequestLog[];
}

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const ASSETS_DIR = path.resolve(DATA_DIR, 'assets');
const DB_FILE = path.resolve(DATA_DIR, 'ciptagram-db.json');
const KEYS_FILE = path.resolve(DATA_DIR, 'api-keys.json');

function ensureDirs(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(ASSETS_DIR)) {
    fs.mkdirSync(ASSETS_DIR, { recursive: true });
  }
}

function atomicWriteJson(filePath: string, data: unknown): void {
  ensureDirs();
  const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

export function readDb(): LocalDatabase {
  ensureDirs();
  if (!fs.existsSync(DB_FILE)) {
    const initial: LocalDatabase = {
      brands: seedBrands,
      assets: seedAssets,
      researchSessions: seedResearchSessions,
      storyboards: seedStoryboards,
      publishedRecords: [],
      renderQueue: [],
      apiRotationIndex: 0,
      apiRequestLogs: [],
    };
    atomicWriteJson(DB_FILE, initial);
    return initial;
  }

  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<LocalDatabase>;
    return {
      brands: Array.isArray(parsed.brands) ? parsed.brands : seedBrands,
      assets: Array.isArray(parsed.assets) ? parsed.assets : seedAssets,
      researchSessions: Array.isArray(parsed.researchSessions) ? parsed.researchSessions : [],
      storyboards: Array.isArray(parsed.storyboards) ? parsed.storyboards : [],
      publishedRecords: Array.isArray(parsed.publishedRecords) ? parsed.publishedRecords : [],
      renderQueue: Array.isArray(parsed.renderQueue) ? parsed.renderQueue : [],
      apiRotationIndex: typeof parsed.apiRotationIndex === 'number' ? parsed.apiRotationIndex : 0,
      apiRequestLogs: Array.isArray(parsed.apiRequestLogs) ? parsed.apiRequestLogs : [],
    };
  } catch {
    const initial: LocalDatabase = {
      brands: seedBrands,
      assets: seedAssets,
      researchSessions: seedResearchSessions,
      storyboards: seedStoryboards,
      publishedRecords: [],
      renderQueue: [],
      apiRotationIndex: 0,
      apiRequestLogs: [],
    };
    atomicWriteJson(DB_FILE, initial);
    return initial;
  }
}

export function writeDb(db: LocalDatabase): void {
  // Keep request log bounded locally so the database stays crisp and fast
  if (db.apiRequestLogs.length > 300) {
    db.apiRequestLogs = db.apiRequestLogs.slice(0, 300);
  }
  atomicWriteJson(DB_FILE, db);
}

export function readStoredApiKeys(): StoredApiKey[] {
  ensureDirs();
  if (!fs.existsSync(KEYS_FILE)) {
    atomicWriteJson(KEYS_FILE, []);
    return [];
  }
  try {
    const raw = fs.readFileSync(KEYS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredApiKey[]) : [];
  } catch {
    return [];
  }
}

export function writeStoredApiKeys(keys: StoredApiKey[]): void {
  atomicWriteJson(KEYS_FILE, keys);
}

const ALLOWED_EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/ogg': '.ogg',
  'audio/webm': '.webm',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
};

export function saveLocalAssetBuffer(
  buffer: Buffer,
  mimeType: string,
  prefix = 'asset'
): { filename: string; url: string; sizeBytes: number } {
  ensureDirs();
  const normalizedMime = mimeType.toLowerCase().split(';')[0].trim();
  const ext = ALLOWED_EXT_BY_MIME[normalizedMime];
  if (!ext) {
    throw new Error(`Format file tidak didukung: ${normalizedMime}`);
  }
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'asset';
  const filename = `${safePrefix}_${Date.now()}_${crypto.randomBytes(5).toString('hex')}${ext}`;
  const targetPath = path.resolve(ASSETS_DIR, filename);
  if (!targetPath.startsWith(ASSETS_DIR + path.sep)) {
    throw new Error('Lokasi penyimpanan file tidak valid');
  }
  fs.writeFileSync(targetPath, buffer);
  return {
    filename,
    url: `/api/assets/file/${filename}`,
    sizeBytes: buffer.length,
  };
}

export function resolveSafeAssetFile(filename: string): string | null {
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    return null;
  }
  const resolved = path.resolve(ASSETS_DIR, filename);
  if (!resolved.startsWith(ASSETS_DIR + path.sep)) {
    return null;
  }
  if (!fs.existsSync(resolved)) {
    return null;
  }
  return resolved;
}

export function deleteLocalAssetFileByUrl(url: string): void {
  if (!url.startsWith('/api/assets/file/')) return;
  const filename = url.slice('/api/assets/file/'.length);
  const resolved = resolveSafeAssetFile(filename);
  if (resolved) {
    try {
      fs.unlinkSync(resolved);
    } catch {
      // Ignore missing files on delete
    }
  }
}

export function getMimeFromFilename(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  const entry = Object.entries(ALLOWED_EXT_BY_MIME).find(([, value]) => value === ext);
  return entry ? entry[0] : 'application/octet-stream';
}
