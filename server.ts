import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';
import type {
  AspectRatio,
  AssetKind,
  BrandProfile,
  ContentFormat,
  ContentIdea,
  FlowPromptBundle,
  LocalAsset,
  PublishedContentRecord,
  RenderQueueJob,
  ResearchSession,
  SceneGraphicElement,
  SceneMotion,
  SceneTransition,
  SceneVisualMode,
  StoryboardProject,
  StoryboardScene,
  SubtitleCue,
  VerifiedWebFact,
  VideoOutputStyle,
} from './src/types';
import {
  deleteLocalAssetFileByUrl,
  getMimeFromFilename,
  readDb,
  readStoredApiKeys,
  resolveSafeAssetFile,
  saveLocalAssetBuffer,
  writeDb,
  writeStoredApiKeys,
} from './server/localDb';
import {
  executeWithRollingKey,
  extractJsonSafely,
  getPublicApiPool,
  testSpecificApiKey,
} from './server/rollingGemini';
import {
  compileRemotionSkillSystemPrompt,
  getActiveSkillModules,
  REMOTION_SKILL_VERSION,
  REMOTION_STYLE_PLAYBOOKS,
} from './src/lib/remotionSkill';

const PORT = Number(process.env.PORT) || 3000;

function formatBrandContext(brand: BrandProfile): string {
  const pillars = brand.contentPillars
    .map((p) => `- ${p.name} (${p.sharePercent}%): ${p.description} | Topik: ${p.exampleTopics}`)
    .join('\n');

  return [
    `NAMA BRAND: ${brand.brandName} (${brand.legalName || '-'})`,
    `INDUSTRI / NICHE: ${brand.industry} / ${brand.niche}`,
    `INSTAGRAM: ${brand.instagramUsername} | LOKASI: ${brand.businessLocation} | WEB: ${brand.website}`,
    `DESKRIPSI: ${brand.businessDescription}`,
    `PRODUK & LAYANAN: ${brand.productsAndServices}`,
    `USP: ${brand.usp}`,
    `BAHASA: ${brand.preferredLanguage}`,
    `BRAND VOICE: ${brand.brandVoice}`,
    `KEPRIBADIAN BRAND: ${brand.brandPersonality}`,
    `GAYA KOMUNIKASI: ${brand.communicationStyle}`,
    `POSITIONING: ${brand.brandPositioning}`,
    `PESAN INTI: ${brand.coreMessaging}`,
    `KOMPETITOR: ${brand.competitorReferences}`,
    `DEMOGRAFI AUDIENS: ${brand.demographics} | GEOGRAFI: ${brand.geographicLocation}`,
    `MINAT AUDIENS: ${brand.audienceInterests}`,
    `KEBUTUHAN AUDIENS: ${brand.audienceNeeds}`,
    `PAIN POINTS: ${brand.audiencePainPoints}`,
    `PERILAKU BELI: ${brand.buyingBehavior} | AWARENESS: ${brand.awarenessLevel}`,
    `WARNA BRAND: Primary ${brand.primaryColor}, Secondary ${brand.secondaryColor}, Accent ${brand.accentColor}`,
    `FONT: Primary ${brand.primaryFont}, Secondary ${brand.secondaryFont}, Support ${brand.supportFont}`,
    `ARAHAN VISUAL: ${brand.visualDirection}`,
    `MASTER FLOW PROMPT: ${brand.masterFlowPrompt}`,
    `PILAR KONTEN:\n${pillars}`,
    `KATEGORI KONTEN: ${brand.contentCategories}`,
    `FORMAT DISUKAI: ${brand.preferredFormats}`,
    `PREFERENSI CTA: ${brand.ctaPreferences}`,
    `HASHTAG: ${brand.hashtagPreferences}`,
    `GUARDRAILS / TOPIK DILARANG: ${brand.restrictedTopics}`,
  ].join('\n');
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // Basic security headers appropriate for iframe preview
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // -------------------------------------------------------
  // Workspace Snapshot
  // -------------------------------------------------------
  app.get('/api/workspace', (_req: Request, res: Response) => {
    const db = readDb();
    const pool = getPublicApiPool();
    res.json({
      brands: db.brands,
      assets: db.assets,
      researchSessions: db.researchSessions,
      storyboards: db.storyboards,
      publishedRecords: db.publishedRecords,
      renderQueue: db.renderQueue,
      apiPoolSummary: {
        totalKeys: pool.keys.length,
        activeKeys: pool.activeCount,
        currentIndex: pool.currentIndex,
        nextKeyName: pool.nextKeyName,
        hasEnvKey: pool.hasEnvKey,
      },
    });
  });

  // -------------------------------------------------------
  // Brand Profiles CRUD
  // -------------------------------------------------------
  app.post('/api/brands', (req: Request, res: Response) => {
    const body = req.body as Partial<BrandProfile>;
    if (!body.brandName?.trim()) {
      res.status(400).json({ error: 'Nama brand wajib diisi.' });
      return;
    }
    const db = readDb();
    const now = new Date().toISOString();
    const newBrand: BrandProfile = {
      id: `brand-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      createdAt: now,
      updatedAt: now,
      brandName: body.brandName.trim(),
      legalName: body.legalName ?? '',
      industry: body.industry ?? '',
      niche: body.niche ?? '',
      website: body.website ?? '',
      instagramUsername: body.instagramUsername ?? '',
      businessLocation: body.businessLocation ?? '',
      businessDescription: body.businessDescription ?? '',
      productsAndServices: body.productsAndServices ?? '',
      usp: body.usp ?? '',
      preferredLanguage: body.preferredLanguage ?? 'Bahasa Indonesia',
      brandVoice: body.brandVoice ?? '',
      brandPersonality: body.brandPersonality ?? '',
      communicationStyle: body.communicationStyle ?? '',
      brandPositioning: body.brandPositioning ?? '',
      coreMessaging: body.coreMessaging ?? '',
      competitorReferences: body.competitorReferences ?? '',
      demographics: body.demographics ?? '',
      geographicLocation: body.geographicLocation ?? '',
      audienceInterests: body.audienceInterests ?? '',
      audienceNeeds: body.audienceNeeds ?? '',
      audiencePainPoints: body.audiencePainPoints ?? '',
      buyingBehavior: body.buyingBehavior ?? '',
      awarenessLevel: body.awarenessLevel ?? '',
      primaryColor: body.primaryColor ?? '#111827',
      secondaryColor: body.secondaryColor ?? '#F6F7F8',
      accentColor: body.accentColor ?? '#D94826',
      primaryFont: body.primaryFont ?? 'Bricolage Grotesque',
      secondaryFont: body.secondaryFont ?? 'Plus Jakarta Sans',
      supportFont: body.supportFont ?? 'JetBrains Mono',
      geminiVoice: body.geminiVoice ?? 'Kore',
      geminiReadingStyle: body.geminiReadingStyle ?? 'Hangat, artikulatif, dan natural',
      visualDirection: body.visualDirection ?? '',
      visualReferences: body.visualReferences ?? '',
      masterFlowPrompt: body.masterFlowPrompt ?? '',
      logoAssetId: body.logoAssetId,
      defaultMusicAssetId: body.defaultMusicAssetId,
      contentPillars: Array.isArray(body.contentPillars) ? body.contentPillars : [],
      contentCategories: body.contentCategories ?? '',
      preferredFormats: body.preferredFormats ?? 'Carousel, Reels, Motion Graphic',
      ctaPreferences: body.ctaPreferences ?? '',
      hashtagPreferences: body.hashtagPreferences ?? '',
      restrictedTopics: body.restrictedTopics ?? '',
    };
    db.brands.unshift(newBrand);
    writeDb(db);
    res.status(201).json(newBrand);
  });

  app.put('/api/brands/:id', (req: Request, res: Response) => {
    const db = readDb();
    const idx = db.brands.findIndex((b) => b.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Brand tidak ditemukan.' });
      return;
    }
    const existing = db.brands[idx];
    const body = req.body as Partial<BrandProfile>;
    const updated: BrandProfile = {
      ...existing,
      ...body,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };
    db.brands[idx] = updated;
    writeDb(db);
    res.json(updated);
  });

  app.delete('/api/brands/:id', (req: Request, res: Response) => {
    const db = readDb();
    const exists = db.brands.some((b) => b.id === req.params.id);
    if (!exists) {
      res.status(404).json({ error: 'Brand tidak ditemukan.' });
      return;
    }
    db.brands = db.brands.filter((b) => b.id !== req.params.id);
    writeDb(db);
    res.json({ ok: true });
  });

  // -------------------------------------------------------
  // Local Brand Asset Library
  // -------------------------------------------------------
  app.post('/api/assets', (req: Request, res: Response) => {
    try {
      const { brandId, name, kind, mimeType, dataBase64, tags } = req.body as {
        brandId?: string;
        name?: string;
        kind?: AssetKind;
        mimeType?: string;
        dataBase64?: string;
        tags?: string;
      };
      if (!brandId || !name || !mimeType || !dataBase64) {
        res.status(400).json({ error: 'Data aset tidak lengkap.' });
        return;
      }
      const pureBase64 = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
      const buffer = Buffer.from(pureBase64, 'base64');
      if (buffer.length > 18 * 1024 * 1024) {
        res.status(400).json({ error: 'Ukuran file maksimal 18 MB.' });
        return;
      }
      const saved = saveLocalAssetBuffer(buffer, mimeType, kind ?? 'asset');
      const asset: LocalAsset = {
        id: `asset-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        brandId,
        name: name.slice(0, 120),
        kind: kind ?? 'image',
        mimeType: mimeType.toLowerCase().split(';')[0].trim(),
        sizeBytes: saved.sizeBytes,
        url: saved.url,
        tags: tags?.slice(0, 200) ?? '',
        createdAt: new Date().toISOString(),
      };
      const db = readDb();
      db.assets.unshift(asset);
      writeDb(db);
      res.status(201).json(asset);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menyimpan aset.' });
    }
  });

  app.get('/api/assets/file/:filename', (req: Request, res: Response) => {
    const filePath = resolveSafeAssetFile(req.params.filename);
    if (!filePath) {
      res.status(404).send('Not found');
      return;
    }
    res.setHeader('Content-Type', getMimeFromFilename(req.params.filename));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    fs.createReadStream(filePath).pipe(res);
  });

  app.delete('/api/assets/:id', (req: Request, res: Response) => {
    const db = readDb();
    const target = db.assets.find((a) => a.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Aset tidak ditemukan.' });
      return;
    }
    if (!target.isBundled) {
      deleteLocalAssetFileByUrl(target.url);
    }
    db.assets = db.assets.filter((a) => a.id !== req.params.id);
    writeDb(db);
    res.json({ ok: true });
  });

  // -------------------------------------------------------
  // Rolling Multi-API Key Settings
  // -------------------------------------------------------
  app.get('/api/settings/keys', (_req: Request, res: Response) => {
    const db = readDb();
    const pool = getPublicApiPool();
    res.json({
      ...pool,
      logs: db.apiRequestLogs,
    });
  });

  app.post('/api/settings/keys', (req: Request, res: Response) => {
    const { customName, apiKey } = req.body as { customName?: string; apiKey?: string };
    if (!customName?.trim() || !apiKey?.trim()) {
      res.status(400).json({ error: 'Nama kustom dan API Key wajib diisi.' });
      return;
    }
    const keys = readStoredApiKeys();
    const newEntry = {
      id: `key-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      customName: customName.trim().slice(0, 60),
      apiKey: apiKey.trim(),
      active: true,
      order: keys.length + 1,
      lastStatus: 'untested' as const,
      requestCount: 0,
      failoverCount: 0,
    };
    keys.push(newEntry);
    writeStoredApiKeys(keys);
    const db = readDb();
    res.status(201).json({ ...getPublicApiPool(), logs: db.apiRequestLogs });
  });

  app.put('/api/settings/keys/:id', (req: Request, res: Response) => {
    const { customName, active, apiKey } = req.body as {
      customName?: string;
      active?: boolean;
      apiKey?: string;
    };
    const keys = readStoredApiKeys();
    const idx = keys.findIndex((k) => k.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'API Key tidak ditemukan atau merupakan Environment Key.' });
      return;
    }
    keys[idx] = {
      ...keys[idx],
      ...(typeof customName === 'string' && customName.trim() ? { customName: customName.trim().slice(0, 60) } : {}),
      ...(typeof active === 'boolean' ? { active } : {}),
      ...(typeof apiKey === 'string' && apiKey.trim() ? { apiKey: apiKey.trim(), lastStatus: 'untested' } : {}),
    };
    writeStoredApiKeys(keys);
    const db = readDb();
    res.json({ ...getPublicApiPool(), logs: db.apiRequestLogs });
  });

  app.delete('/api/settings/keys/:id', (req: Request, res: Response) => {
    const keys = readStoredApiKeys();
    const filtered = keys
      .filter((k) => k.id !== req.params.id)
      .map((k, idx) => ({ ...k, order: idx + 1 }));
    writeStoredApiKeys(filtered);
    const db = readDb();
    res.json({ ...getPublicApiPool(), logs: db.apiRequestLogs });
  });

  app.post('/api/settings/keys/:id/test', async (req: Request, res: Response) => {
    try {
      const result = await testSpecificApiKey(req.params.id);
      const db = readDb();
      res.json({
        result,
        ...getPublicApiPool(),
        logs: db.apiRequestLogs,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mengetes API Key.' });
    }
  });

  app.post('/api/settings/keys/reorder', (req: Request, res: Response) => {
    const { orderedIds } = req.body as { orderedIds?: string[] };
    if (!Array.isArray(orderedIds)) {
      res.status(400).json({ error: 'Daftar urutan tidak valid.' });
      return;
    }
    const keys = readStoredApiKeys();
    const map = new Map(keys.map((k) => [k.id, k]));
    const reordered: typeof keys = [];
    for (const id of orderedIds) {
      const found = map.get(id);
      if (found) {
        reordered.push({ ...found, order: reordered.length + 1 });
        map.delete(id);
      }
    }
    for (const leftover of map.values()) {
      reordered.push({ ...leftover, order: reordered.length + 1 });
    }
    writeStoredApiKeys(reordered);
    const db = readDb();
    res.json({ ...getPublicApiPool(), logs: db.apiRequestLogs });
  });

  app.post('/api/settings/keys/reset-cursor', (_req: Request, res: Response) => {
    const db = readDb();
    db.apiRotationIndex = 0;
    writeDb(db);
    res.json({ ...getPublicApiPool(), logs: db.apiRequestLogs });
  });

  app.delete('/api/settings/logs', (_req: Request, res: Response) => {
    const db = readDb();
    db.apiRequestLogs = [];
    writeDb(db);
    res.json({ ...getPublicApiPool(), logs: [] });
  });

  // -------------------------------------------------------
  // Tahap 2: AI Brand & Market Research (Google Search Grounding)
  // -------------------------------------------------------
  app.post('/api/ai/research', async (req: Request, res: Response) => {
    try {
      const { brandId, mode, topicPrompt, ideaCount } = req.body as {
        brandId: string;
        mode: 'auto' | 'custom';
        topicPrompt?: string;
        ideaCount: 2 | 5 | 10 | 15;
      };
      const db = readDb();
      const brand = db.brands.find((b) => b.id === brandId);
      if (!brand) {
        res.status(404).json({ error: 'Brand tidak ditemukan.' });
        return;
      }

      const count: 2 | 5 | 10 | 15 =
        ideaCount === 2 || ideaCount === 10 || ideaCount === 15 ? ideaCount : 5;
      const focusTopic =
        mode === 'custom' && topicPrompt?.trim()
          ? topicPrompt.trim()
          : `Tren terbaru, kebutuhan audiens, dan peluang konten Instagram untuk industri ${brand.industry} niche ${brand.niche} di ${brand.geographicLocation || 'Indonesia'}`;

      // Check existing database entries for this brand to avoid duplicate ideas or intent
      const brandSessions = db.researchSessions.filter((r) => r.brandId === brand.id);
      const pastIdeas = brandSessions.flatMap((r) => r.ideas);
      const brandStoryboards = db.storyboards.filter((s) => s.brandId === brand.id);
      const brandPublished = db.publishedRecords.filter((p) => p.brandId === brand.id);

      const avoidedEntries: string[] = [];
      for (const pub of brandPublished.slice(0, 40)) {
        avoidedEntries.push(
          `[PUBLISH] "${pub.title}" (${pub.pillar} · ${pub.format}) — Hook/Maksud: ${pub.coverHook || pub.humanCaption.slice(0, 90)}`
        );
      }
      for (const sb of brandStoryboards.slice(0, 30)) {
        avoidedEntries.push(
          `[STORYBOARD${sb.archived ? '/ARSIP' : ''}] "${sb.title}" (${sb.pillar} · ${sb.format}) — Hook: ${sb.coverHook || sb.scenes[0]?.headline || ''}`
        );
      }
      for (const idea of pastIdeas.slice(0, 40)) {
        avoidedEntries.push(
          `[IDE RISET] "${idea.title}" (${idea.pillar} · ${idea.format}) — Angle/Maksud: ${idea.strategicAngle || idea.hook}`
        );
      }
      const antiDupCounts = {
        researchIdeas: pastIdeas.length,
        storyboards: brandStoryboards.length,
        publishedRecords: brandPublished.length,
        avoidedCount: avoidedEntries.length,
      };
      const antiDuplicateBlock =
        avoidedEntries.length > 0
          ? `\n\nDAFTAR KONTEN YANG SUDAH ADA DI DATABASE (WAJIB DIHINDARI — JANGAN mengulang judul, hook, maupun maksud/sudut pandang yang serupa):\n${avoidedEntries.map((line, i) => `${i + 1}. ${line}`).join('\n')}`
          : '';

      // Step 1: Google Search grounding request (uses 1 rolling API key)
      const searchRes = await executeWithRollingKey({
        feature: 'Riset Pasar (Google Search)',
        model: 'gemini-helium',
        run: async (ai) => {
          const interaction = await ai.interactions.create({
            model: 'gemini-helium',
            system_instruction:
              'Kamu adalah analis riset pasar untuk tim konten Instagram. Gunakan penelusuran Google untuk mengumpulkan fakta web nyata dan relevan. Pisahkan dengan tegas antara fakta yang benar-benar berasal dari web dan catatan konteks. Carilah sudut pandang atau celah tren yang BARU dan berbeda dari daftar konten yang sudah pernah dibuat brand.',
            input: `Lakukan riset web terbaru terkait brand berikut dan topik "${focusTopic}".\n\n${formatBrandContext(brand)}${antiDuplicateBlock}\n\nTuliskan 5-7 fakta web terverifikasi dalam bentuk poin singkat dengan menyebutkan sumbernya.`,
            tools: [{ type: 'google_search' }],
            store: false,
          });

          const citations: Array<{ url: string; title?: string }> = [];
          const seen = new Set<string>();
          for (const step of interaction.steps ?? []) {
            if (step.type === 'model_output') {
              for (const block of step.content ?? []) {
                if (block.type === 'text') {
                  for (const ann of block.annotations ?? []) {
                    if (ann.type === 'url_citation' && ann.url && isSafeHttpUrl(ann.url) && !seen.has(ann.url)) {
                      seen.add(ann.url);
                      citations.push({ url: ann.url, title: ann.title || ann.url });
                    }
                  }
                }
              }
            }
          }

          return {
            summaryText: interaction.output_text ?? '',
            citations,
          };
        },
      });

      // Step 2: Structured synthesis separating Verified Web Facts vs AI Strategic Interpretation + Ideas (uses NEXT rolling API key)
      const synthesisRes = await executeWithRollingKey({
        feature: `Sintesis ${count} Ide Konten`,
        model: 'gemini-helium',
        run: async (ai) => {
          const interaction = await ai.interactions.create({
            model: 'gemini-helium',
            system_instruction:
              'Kamu adalah Direktur Strategi Konten Instagram senior. Gunakan fakta hasil riset web yang disediakan. JANGAN mengarang fakta atau URL baru di bagian verifiedFacts — gunakan hanya URL yang ada pada daftar sumber. Pisahkan secara tegas antara verifiedFacts (fakta web terverifikasi) dan aiInterpretation (interpretasi strategis AI). Pilih format konten secara cerdas untuk setiap ide. ATURAN ANTI-DUPLIKAT KERAS: Setiap ide yang kamu buat HARUS memiliki topik, hook, serta maksud/sudut pandang yang benar-benar baru dan berbeda dari seluruh daftar konten yang sudah ada di database (termasuk konten yang sudah publish, storyboard, dan ide riset sebelumnya).',
            input: `DATA BRAND:\n${formatBrandContext(brand)}\n\nTOPIK FOKUS: ${focusTopic}${antiDuplicateBlock}\n\nHASIL PENELUSURAN WEB:\n${searchRes.data.summaryText}\n\nDAFTAR SUMBER VALID:\n${searchRes.data.citations.map((c, i) => `${i + 1}. ${c.title} — ${c.url}`).join('\n')}\n\nBuatkan tepat ${count} ide konten Instagram BARU dalam Bahasa Indonesia yang selaras dengan pilar konten dan guardrails brand, serta tidak mengulang judul, hook, maupun maksud dari konten di database.`,
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  verifiedFacts: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        fact: { type: 'string' },
                        sourceTitle: { type: 'string' },
                        sourceUrl: { type: 'string' },
                      },
                      required: ['fact', 'sourceTitle', 'sourceUrl'],
                    },
                  },
                  aiInterpretation: { type: 'string' },
                  ideas: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        title: { type: 'string' },
                        format: {
                          type: 'string',
                          enum: ['Carousel', 'Reels', 'Single Post', 'Story Series', 'Motion Graphic'],
                        },
                        pillar: { type: 'string' },
                        hook: { type: 'string' },
                        strategicAngle: { type: 'string' },
                        rationale: { type: 'string' },
                        targetEmotion: { type: 'string' },
                        estimatedScenes: { type: 'integer' },
                        ctaDirection: { type: 'string' },
                      },
                      required: [
                        'title',
                        'format',
                        'pillar',
                        'hook',
                        'strategicAngle',
                        'rationale',
                        'targetEmotion',
                        'estimatedScenes',
                        'ctaDirection',
                      ],
                    },
                  },
                },
                required: ['verifiedFacts', 'aiInterpretation', 'ideas'],
              },
            },
          });
          return interaction.output_text ?? '{}';
        },
      });

      const parsed = extractJsonSafely<{
        verifiedFacts?: VerifiedWebFact[];
        aiInterpretation?: string;
        ideas?: Omit<ContentIdea, 'id'>[];
      }>(synthesisRes.data, { verifiedFacts: [], aiInterpretation: '', ideas: [] });

      // Strictly keep only verified facts with safe valid URLs
      const fallbackCitations: VerifiedWebFact[] = searchRes.data.citations.slice(0, 6).map((c) => ({
        fact: `Referensi web terverifikasi terkait ${focusTopic}`,
        sourceTitle: c.title ?? c.url,
        sourceUrl: c.url,
      }));

      const cleanFacts: VerifiedWebFact[] =
        (parsed.verifiedFacts ?? [])
          .filter((f) => f.fact && f.sourceUrl && isSafeHttpUrl(f.sourceUrl))
          .slice(0, 8);

      const finalIdeas: ContentIdea[] = (parsed.ideas ?? []).slice(0, count).map((idea, idx) => ({
        ...idea,
        id: `idea-${Date.now()}-${idx}-${crypto.randomBytes(2).toString('hex')}`,
        estimatedScenes: Math.max(10, Number(idea.estimatedScenes) || 10),
      }));

      const session: ResearchSession = {
        id: `res-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        brandId: brand.id,
        topicPrompt: focusTopic,
        mode: mode === 'custom' ? 'custom' : 'auto',
        ideaCount: count,
        createdAt: new Date().toISOString(),
        verifiedFacts: cleanFacts.length > 0 ? cleanFacts : fallbackCitations,
        aiInterpretation:
          parsed.aiInterpretation?.trim() ||
          searchRes.data.summaryText.slice(0, 700) ||
          'Analisis strategis selesai.',
        ideas: finalIdeas,
        usedApiKeyName: `${searchRes.usedKeyName} → ${synthesisRes.usedKeyName}`,
        antiDuplicateChecked: antiDupCounts,
      };

      const freshDb = readDb();
      freshDb.researchSessions.unshift(session);
      writeDb(freshDb);

      res.status(201).json(session);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal menjalankan riset pasar.' });
    }
  });

  app.delete('/api/research/:id', (req: Request, res: Response) => {
    const db = readDb();
    db.researchSessions = db.researchSessions.filter((r) => r.id !== req.params.id);
    writeDb(db);
    res.json({ ok: true });
  });

  // -------------------------------------------------------
  // Tahap 3: AI Storyboard Generator (min 10 linked scenes)
  // -------------------------------------------------------
  app.post('/api/ai/storyboard', async (req: Request, res: Response) => {
    try {
      const { brandId, idea, customTitle, format, sceneCount, aspectRatio } = req.body as {
        brandId: string;
        idea?: ContentIdea;
        customTitle?: string;
        format?: ContentFormat;
        sceneCount?: number;
        aspectRatio?: AspectRatio;
      };
      const db = readDb();
      const brand = db.brands.find((b) => b.id === brandId);
      if (!brand) {
        res.status(404).json({ error: 'Brand tidak ditemukan.' });
        return;
      }

      const targetCount = Math.min(18, Math.max(10, Number(sceneCount) || 10));
      const brandImageAssets = db.assets.filter(
        (a) => a.brandId === brand.id && (a.kind === 'image' || a.kind === 'logo')
      );

      const brief = idea
        ? `IDE TERPILIH:\nJudul: ${idea.title}\nFormat: ${idea.format}\nPilar: ${idea.pillar}\nHook: ${idea.hook}\nAngle: ${idea.strategicAngle}\nEmosi: ${idea.targetEmotion}\nCTA: ${idea.ctaDirection}`
        : `KONSEP KONTEN: ${customTitle || 'Konten edukasi brand'}\nFormat: ${format || 'Reels'}`;

      const result = await executeWithRollingKey({
        feature: `Storyboard ${targetCount} Scene`,
        model: 'gemini-helium',
        run: async (ai) => {
          const interaction = await ai.interactions.create({
            model: 'gemini-helium',
            system_instruction:
              'Kamu adalah Creative Director dan Scriptwriter Instagram. Buat storyboard yang sangat mengalir, kohesif, dan saling terkait dari Scene 1 (Hook) sampai Scene terakhir (CTA). Jumlah scene HARUS minimal 10 scene. Caption harus terasa manusiawi (tidak kaku seperti iklan robot), hindari klise, dan patuhi brand voice serta guardrails.',
            input: `DATA BRAND:\n${formatBrandContext(brand)}\n\n${brief}\n\nBuat tepat ${targetCount} scene yang berkaitan berurutan lengkap dengan atribut konten dan atribut posting (humanCaption, hashtags, postingRecommendation termasuk rekomendasi tayang).`,
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  pillar: { type: 'string' },
                  format: {
                    type: 'string',
                    enum: ['Carousel', 'Reels', 'Single Post', 'Story Series', 'Motion Graphic'],
                  },
                  targetEmotion: { type: 'string' },
                  visualStyle: { type: 'string' },
                  coverHook: { type: 'string' },
                  humanCaption: { type: 'string' },
                  hashtags: { type: 'array', items: { type: 'string' } },
                  postingRecommendation: {
                    type: 'object',
                    properties: {
                      bestDay: { type: 'string' },
                      bestTime: { type: 'string' },
                      cadenceNote: { type: 'string' },
                      audioMood: { type: 'string' },
                      engagementTrigger: { type: 'string' },
                    },
                    required: ['bestDay', 'bestTime', 'cadenceNote', 'audioMood', 'engagementTrigger'],
                  },
                  scenes: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        sceneNumber: { type: 'integer' },
                        title: { type: 'string' },
                        role: { type: 'string' },
                        headline: { type: 'string' },
                        supportingText: { type: 'string' },
                        narration: { type: 'string' },
                        visualDirection: { type: 'string' },
                        cameraCue: { type: 'string' },
                        transition: {
                          type: 'string',
                          enum: [
                            'fade',
                            'slide-left',
                            'slide-up',
                            'zoom-crossfade',
                            'wipe-diagonal',
                            'blur-morph',
                            'film-burn',
                            'spin-reveal',
                          ],
                        },
                        motion: {
                          type: 'string',
                          enum: [
                            'ken-burns-in',
                            'ken-burns-out',
                            'parallax-pan',
                            'kinetic-bounce',
                            'elastic-scale',
                            'floating-drift',
                            'pulse-beat',
                            'static',
                          ],
                        },
                        durationSec: { type: 'number' },
                        layoutVariant: {
                          type: 'string',
                          enum: ['editorial-bottom', 'center-statement', 'split-top', 'minimal-card'],
                        },
                      },
                      required: [
                        'sceneNumber',
                        'title',
                        'role',
                        'headline',
                        'supportingText',
                        'narration',
                        'visualDirection',
                        'cameraCue',
                        'transition',
                        'motion',
                        'durationSec',
                        'layoutVariant',
                      ],
                    },
                  },
                },
                required: [
                  'title',
                  'pillar',
                  'format',
                  'targetEmotion',
                  'visualStyle',
                  'coverHook',
                  'humanCaption',
                  'hashtags',
                  'postingRecommendation',
                  'scenes',
                ],
              },
            },
          });
          return interaction.output_text ?? '{}';
        },
      });

      const parsed = extractJsonSafely<Partial<StoryboardProject>>(result.data, {});
      const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];
      const fallbackAssetList = brandImageAssets.filter((a) => a.kind === 'image');

      const scenes: StoryboardScene[] = rawScenes.map((s, idx) => {
        const pickedAsset = fallbackAssetList.length > 0 ? fallbackAssetList[idx % fallbackAssetList.length] : undefined;
        return {
          id: `sc-${Date.now()}-${idx + 1}`,
          sceneNumber: idx + 1,
          title: s.title || `Scene ${idx + 1}`,
          role: s.role || (idx === 0 ? 'Hook' : idx === rawScenes.length - 1 ? 'CTA' : 'Isi'),
          headline: s.headline || '',
          supportingText: s.supportingText || '',
          narration: s.narration || '',
          visualDirection: s.visualDirection || '',
          cameraCue: s.cameraCue || 'Slow push-in',
          transition: s.transition || 'fade',
          motion: s.motion || 'ken-burns-in',
          durationSec: Math.min(12, Math.max(2, Number(s.durationSec) || 4)),
          layoutVariant: s.layoutVariant || 'editorial-bottom',
          overlayOpacity: 0.6,
          assetId: pickedAsset?.id,
          imageUrl: pickedAsset?.url,
        };
      });

      // Build automatic subtitle cues synced with scene durations
      let cursor = 0;
      const subtitles: SubtitleCue[] = scenes.map((sc) => {
        const cue: SubtitleCue = {
          id: `sub-${sc.id}`,
          sceneNumber: sc.sceneNumber,
          startSec: Number(cursor.toFixed(2)),
          endSec: Number((cursor + sc.durationSec).toFixed(2)),
          text: sc.narration || sc.headline,
        };
        cursor += sc.durationSec;
        return cue;
      });

      const now = new Date().toISOString();
      const chosenFormat = parsed.format || idea?.format || format || 'Reels';
      const chosenAspect: AspectRatio =
        aspectRatio || (chosenFormat === 'Carousel' || chosenFormat === 'Single Post' ? '4:5' : '9:16');

      const project: StoryboardProject = {
        id: `sb-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        brandId: brand.id,
        ideaId: idea?.id,
        title: parsed.title || idea?.title || customTitle || 'Storyboard Baru',
        createdAt: now,
        updatedAt: now,
        pillar: parsed.pillar || idea?.pillar || brand.contentPillars[0]?.name || 'Edukasi',
        format: chosenFormat,
        targetEmotion: parsed.targetEmotion || idea?.targetEmotion || 'Penasaran',
        visualStyle: parsed.visualStyle || brand.visualDirection,
        aspectRatio: chosenAspect,
        coverHook: parsed.coverHook || scenes[0]?.headline || '',
        humanCaption: parsed.humanCaption || '',
        hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags : [],
        postingRecommendation: parsed.postingRecommendation || {
          bestDay: 'Selasa / Kamis',
          bestTime: '19.00 WIB',
          cadenceNote: 'Sesuaikan dengan puncak aktivitas audiens.',
          audioMood: 'Lo-fi hangat',
          engagementTrigger: 'Ajukan pertanyaan terbuka di akhir caption.',
        },
        scenes,
        subtitles,
        remotionConfig: {
          outputStyle: chosenFormat === 'Motion Graphic' ? 'Motion Graphic' : 'Education Motion',
          fps: 30,
          aspectRatio: chosenAspect,
          resolution: '4K',
          musicVolume: 0.22,
          voiceoverVolume: 1,
          musicAssetId: brand.defaultMusicAssetId,
          activeOverlays: ['vignette', 'progress-bar'],
          subtitleEnabled: true,
          subtitleStyle: 'karaoke-highlight',
          showWatermark: true,
        },
      };

      const freshDb = readDb();
      freshDb.storyboards.unshift(project);
      writeDb(freshDb);

      res.status(201).json({ storyboard: project, usedKeyName: result.usedKeyName });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal membuat storyboard.' });
    }
  });

  app.post('/api/storyboards', (req: Request, res: Response) => {
    const body = req.body as StoryboardProject;
    const db = readDb();
    const now = new Date().toISOString();
    const saved: StoryboardProject = {
      ...body,
      id: body.id || `sb-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      createdAt: body.createdAt || now,
      updatedAt: now,
    };
    db.storyboards.unshift(saved);
    writeDb(db);
    res.status(201).json(saved);
  });

  app.put('/api/storyboards/:id', (req: Request, res: Response) => {
    const db = readDb();
    const idx = db.storyboards.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Storyboard tidak ditemukan.' });
      return;
    }
    const existing = db.storyboards[idx];
    const updated: StoryboardProject = {
      ...existing,
      ...(req.body as Partial<StoryboardProject>),
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };
    db.storyboards[idx] = updated;
    writeDb(db);
    res.json(updated);
  });

  app.delete('/api/storyboards/:id', (req: Request, res: Response) => {
    const db = readDb();
    db.storyboards = db.storyboards.filter((s) => s.id !== req.params.id);
    writeDb(db);
    res.json({ ok: true });
  });

  // Mark storyboard as Published: keep lightweight text metadata only, safely clean exclusive project files
  app.post('/api/storyboards/:id/publish', (req: Request, res: Response) => {
    const { instagramPostUrl, notes, cleanExclusiveFiles = true } = req.body as {
      instagramPostUrl?: string;
      notes?: string;
      cleanExclusiveFiles?: boolean;
    };
    const db = readDb();
    const sb = db.storyboards.find((s) => s.id === req.params.id);
    if (!sb) {
      res.status(404).json({ error: 'Storyboard tidak ditemukan.' });
      return;
    }

    const cleanUrl = instagramPostUrl?.trim() || '';
    if (cleanUrl && !isSafeHttpUrl(cleanUrl)) {
      res.status(400).json({ error: 'Link postingan harus berupa URL http/https yang valid.' });
      return;
    }

    // Determine exclusive project assets eligible for cleanup (never delete brand logos, music, or assets shared by other storyboards)
    let cleanedFilesCount = 0;
    let cleanedBytes = 0;
    const removedAssetIds: string[] = [];

    if (cleanExclusiveFiles) {
      const otherStoryboards = db.storyboards.filter((s) => s.id !== sb.id);
      const protectedAssetIds = new Set<string>();
      const protectedUrls = new Set<string>();

      for (const b of db.brands) {
        if (b.logoAssetId) protectedAssetIds.add(b.logoAssetId);
        if (b.defaultMusicAssetId) protectedAssetIds.add(b.defaultMusicAssetId);
      }
      for (const other of otherStoryboards) {
        if (other.remotionConfig?.musicAssetId) {
          protectedAssetIds.add(other.remotionConfig.musicAssetId);
        }
        for (const sc of other.scenes) {
          if (sc.assetId) protectedAssetIds.add(sc.assetId);
          if (sc.voiceoverAssetId) protectedAssetIds.add(sc.voiceoverAssetId);
          if (sc.imageUrl) protectedUrls.add(sc.imageUrl);
          if (sc.voiceoverUrl) protectedUrls.add(sc.voiceoverUrl);
        }
      }

      const candidateAssetIds = new Set<string>();
      const candidateUrls = new Set<string>();
      for (const sc of sb.scenes) {
        if (sc.assetId) candidateAssetIds.add(sc.assetId);
        if (sc.voiceoverAssetId) candidateAssetIds.add(sc.voiceoverAssetId);
        if (sc.imageUrl?.startsWith('/api/assets/file/')) candidateUrls.add(sc.imageUrl);
        if (sc.voiceoverUrl?.startsWith('/api/assets/file/')) candidateUrls.add(sc.voiceoverUrl);
      }

      const remainingAssets: LocalAsset[] = [];
      for (const asset of db.assets) {
        const isProtectedKind = asset.kind === 'logo' || asset.kind === 'music';
        const isReferencedElsewhere =
          protectedAssetIds.has(asset.id) || protectedUrls.has(asset.url);
        const belongsToStoryboard =
          candidateAssetIds.has(asset.id) || candidateUrls.has(asset.url);

        if (
          belongsToStoryboard &&
          !isProtectedKind &&
          !isReferencedElsewhere &&
          asset.url.startsWith('/api/assets/file/')
        ) {
          deleteLocalAssetFileByUrl(asset.url);
          cleanedFilesCount += 1;
          cleanedBytes += asset.sizeBytes || 0;
          removedAssetIds.push(asset.id);
        } else {
          remainingAssets.push(asset);
        }
      }
      db.assets = remainingAssets;
    }

    const totalDurationSec = Number(
      sb.scenes.reduce((acc, s) => acc + (Number(s.durationSec) || 0), 0).toFixed(1)
    );

    const publishedRecord: PublishedContentRecord = {
      id: `pub-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      brandId: sb.brandId,
      sourceStoryboardId: sb.id,
      ideaId: sb.ideaId,
      title: sb.title,
      pillar: sb.pillar,
      format: sb.format,
      aspectRatio: sb.aspectRatio,
      targetEmotion: sb.targetEmotion,
      coverHook: sb.coverHook,
      humanCaption: sb.humanCaption,
      hashtags: sb.hashtags,
      postingRecommendation: sb.postingRecommendation,
      sceneSummary: sb.scenes.map((sc) => ({
        sceneNumber: sc.sceneNumber,
        role: sc.role,
        title: sc.title,
        headline: sc.headline,
        narration: sc.narration,
      })),
      sceneCount: sb.scenes.length,
      totalDurationSec,
      publishedAt: new Date().toISOString(),
      instagramPostUrl: cleanUrl || undefined,
      notes: notes?.trim() || undefined,
      cleanedFilesCount,
      cleanedBytes,
    };

    db.publishedRecords.unshift(publishedRecord);
    db.storyboards = db.storyboards.filter((s) => s.id !== sb.id);
    db.renderQueue = db.renderQueue.filter((j) => j.storyboardId !== sb.id);
    writeDb(db);

    res.status(201).json({
      publishedRecord,
      removedStoryboardId: sb.id,
      removedAssetIds,
      cleanedFilesCount,
      cleanedBytes,
    });
  });

  app.delete('/api/published/:id', (req: Request, res: Response) => {
    const db = readDb();
    db.publishedRecords = db.publishedRecords.filter((p) => p.id !== req.params.id);
    writeDb(db);
    res.json({ ok: true });
  });

  // -------------------------------------------------------
  // Tahap 4: Google Flow Agent Prompt Generator (Master + Per Slide)
  // -------------------------------------------------------
  app.post('/api/ai/flow-prompts', async (req: Request, res: Response) => {
    try {
      const { storyboardId, withText } = req.body as {
        storyboardId: string;
        withText: boolean;
      };
      const db = readDb();
      const storyboard = db.storyboards.find((s) => s.id === storyboardId);
      if (!storyboard) {
        res.status(404).json({ error: 'Storyboard tidak ditemukan.' });
        return;
      }
      const brand = db.brands.find((b) => b.id === storyboard.brandId);
      if (!brand) {
        res.status(404).json({ error: 'Brand tidak ditemukan.' });
        return;
      }

      const modeRule = withText
        ? 'MODE DENGAN TEKS (HEADLINE + SUPPORTING): Setiap prompt slide WAJIB menyertakan instruksi tipografi on-screen yang presisi (mengutip persis teks Headline dan Supporting Text dalam tanda kutip), font style, hierarki, penempatan ruang negatif yang kontras, dan keterbacaan tinggi untuk Instagram.'
        : 'MODE TANPA TEKS (CLEAN VISUAL ONLY): Setiap prompt slide WAJIB menghasilkan gambar visual murni TANPA teks, TANPA huruf, TANPA watermark, dengan menyisakan ruang negatif bersih agar mudah ditumpuki teks di editor / Remotion.';

      const scenesBrief = storyboard.scenes
        .map(
          (s) =>
            `Slide ${s.sceneNumber} (${s.role} - ${s.title}):\nHeadline: "${s.headline}"\nSupporting: "${s.supportingText}"\nVisual: ${s.visualDirection}\nCamera: ${s.cameraCue}`
        )
        .join('\n\n');

      const result = await executeWithRollingKey({
        feature: withText ? 'Flow Prompt (Dengan Teks)' : 'Flow Prompt (Tanpa Teks)',
        model: 'gemini-helium',
        run: async (ai) => {
          const interaction = await ai.interactions.create({
            model: 'gemini-helium',
            system_instruction:
              'Kamu adalah Prompt Engineer ahli untuk Agen Google Flow (pembuatan aset visual kampanye brand konsisten). Hasilkan prompt dalam Bahasa Inggris sinematik/editorial yang langsung diterima oleh Agen Google Flow, tetapi pertahankan teks on-screen dalam bahasa asli storyboard bila mode dengan teks aktif. Pastikan konsistensi palet warna hex, pencahayaan, lensa kamera, dan estetika di seluruh slide.',
            input: `BRAND DNA:\n${formatBrandContext(brand)}\n\nASPECT RATIO: ${storyboard.aspectRatio}\nJUDUL KONTEN: ${storyboard.title}\n${modeRule}\n\nDAFTAR SCENE:\n${scenesBrief}\n\nPertama buat masterPrompt (arahan visual induk & consistency lock untuk seluruh rangkaian), lalu buat prompt detail untuk setiap slide 1 sampai ${storyboard.scenes.length}.`,
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  masterPrompt: { type: 'string' },
                  slides: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        sceneNumber: { type: 'integer' },
                        title: { type: 'string' },
                        prompt: { type: 'string' },
                        negativePrompt: { type: 'string' },
                      },
                      required: ['sceneNumber', 'title', 'prompt', 'negativePrompt'],
                    },
                  },
                },
                required: ['masterPrompt', 'slides'],
              },
            },
          });
          return interaction.output_text ?? '{}';
        },
      });

      const parsed = extractJsonSafely<{
        masterPrompt?: string;
        slides?: Array<{ sceneNumber: number; title: string; prompt: string; negativePrompt: string }>;
      }>(result.data, {});

      const bundle: FlowPromptBundle = {
        withText: Boolean(withText),
        generatedAt: new Date().toISOString(),
        masterPrompt: parsed.masterPrompt || brand.masterFlowPrompt,
        slides: (parsed.slides ?? []).map((sl) => ({
          ...sl,
          withText: Boolean(withText),
          aspectRatio: storyboard.aspectRatio,
        })),
      };

      const freshDb = readDb();
      const idx = freshDb.storyboards.findIndex((s) => s.id === storyboardId);
      if (idx !== -1) {
        freshDb.storyboards[idx] = {
          ...freshDb.storyboards[idx],
          updatedAt: new Date().toISOString(),
          flowPrompts: {
            ...freshDb.storyboards[idx].flowPrompts,
            ...(withText ? { withText: bundle } : { withoutText: bundle }),
          },
        };
        writeDb(freshDb);
      }

      res.json({ bundle, usedKeyName: result.usedKeyName });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal membuat prompt Google Flow.' });
    }
  });

  // -------------------------------------------------------
  // Tahap 5: Remotion Studio — Style-Aware Script & Visual Blueprint
  // -------------------------------------------------------
  app.post('/api/ai/remotion-script', async (req: Request, res: Response) => {
    try {
      const { storyboardId, outputStyle } = req.body as {
        storyboardId: string;
        outputStyle: VideoOutputStyle;
      };
      const db = readDb();
      const storyboard = db.storyboards.find((s) => s.id === storyboardId);
      if (!storyboard) {
        res.status(404).json({ error: 'Storyboard tidak ditemukan.' });
        return;
      }
      const brand = db.brands.find((b) => b.id === storyboard.brandId);
      if (!brand) {
        res.status(404).json({ error: 'Brand tidak ditemukan.' });
        return;
      }

      const modePolicy: Record<VideoOutputStyle, string> = {
        'Motion Graphic':
          'MAJORITAS atau SEMUA scene WAJIB pakai useImage=false dengan visualMode="motion-kinetic" (tipografi kinetik, blok geometris, grid, diagonal ribbon, stat-bars). Hanya gunakan split-media bila benar-benar butuh foto produk.',
        Animation:
          'MAJORITAS atau SEMUA scene WAJIB pakai useImage=false dengan visualMode="animation-vector" (ilustrasi vektor abstrak, floating-orbs, callout-ring, motion floating-drift / elastic-scale / kinetic-bounce). Jangan jadi slideshow gambar.',
        'Education Motion':
          'Gunakan sebagian besar visualMode="education-card" (useImage=false, step-badge/stat-bars/quote-frame, mudah dibaca). Maksimal 20-30% scene boleh split-media (useImage=true) untuk contoh visual nyata.',
        'Promo Video':
          'Kombinasikan visualMode="promo-highlight" (boleh useImage=true untuk hero produk) dengan visualMode="motion-kinetic" (useImage=false untuk angka penawaran, benefit, & CTA tegas). Transisi enerjik.',
        'Image Motion':
          'Mayoritas scene gunakan visualMode="image-backdrop" dengan useImage=true dan gerak kamera ken-burns-in / ken-burns-out / parallax-pan sinematik. 1-2 scene jeda boleh memakai motion-kinetic.',
      };

      const scenesInput = storyboard.scenes
        .map(
          (s) =>
            `Scene ${s.sceneNumber} (${s.role}, ${s.durationSec}s): headline="${s.headline}" | supporting="${s.supportingText}" | narration="${s.narration}" | hasImage=${Boolean(s.imageUrl)}`
        )
        .join('\n');

      const result = await executeWithRollingKey({
        feature: `Remotion Script (${outputStyle})`,
        model: 'gemini-helium',
        run: async (ai) => {
          const interaction = await ai.interactions.create({
            model: 'gemini-helium',
            system_instruction: `Kamu adalah Creative Director & Remotion Motion Designer senior. Sebelum video masuk ke Remotion Studio, susun **skrip & arahan visual per-scene** dalam Bahasa Indonesia sesuai gaya "${outputStyle}". Patuhi aturan visual mode dengan ketat agar hasilnya benar-benar terasa seperti ${outputStyle} dan BUKAN sekadar gambar statis dengan teks di semua scene.`,
            input: `Brand: ${brand.brandName}\nWarna brand: primary=${brand.primaryColor}, secondary=${brand.secondaryColor}, accent=${brand.accentColor}\nFont brand: display="${brand.primaryFont}", body="${brand.secondaryFont}", support="${brand.supportFont}"\nGaya Video Terpilih: ${outputStyle}\nPlaybook: ${REMOTION_STYLE_PLAYBOOKS[outputStyle]}\nAturan Visual Mode WAJIB: ${modePolicy[outputStyle]}\n\nDaftar Scene:\n${scenesInput}\n\nBuat ringkasan skrip video dan arahan teknis per scene.`,
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  videoScriptSummary: { type: 'string' },
                  scenes: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        sceneNumber: { type: 'integer' },
                        visualMode: {
                          type: 'string',
                          enum: [
                            'image-backdrop',
                            'motion-kinetic',
                            'animation-vector',
                            'education-card',
                            'promo-highlight',
                            'split-media',
                          ],
                        },
                        useImage: { type: 'boolean' },
                        graphicElement: {
                          type: 'string',
                          enum: [
                            'none',
                            'step-badge',
                            'stat-bars',
                            'floating-orbs',
                            'diagonal-ribbon',
                            'quote-frame',
                            'callout-ring',
                            'grid-lines',
                          ],
                        },
                        motion: {
                          type: 'string',
                          enum: [
                            'ken-burns-in',
                            'ken-burns-out',
                            'parallax-pan',
                            'kinetic-bounce',
                            'elastic-scale',
                            'floating-drift',
                            'pulse-beat',
                            'static',
                          ],
                        },
                        transition: {
                          type: 'string',
                          enum: [
                            'fade',
                            'slide-left',
                            'slide-up',
                            'zoom-crossfade',
                            'wipe-diagonal',
                            'blur-morph',
                            'film-burn',
                            'spin-reveal',
                          ],
                        },
                        layoutVariant: {
                          type: 'string',
                          enum: ['editorial-bottom', 'center-statement', 'split-top', 'minimal-card'],
                        },
                        backgroundColor: { type: 'string' },
                        motionCue: { type: 'string' },
                        scriptNote: { type: 'string' },
                      },
                      required: [
                        'sceneNumber',
                        'visualMode',
                        'useImage',
                        'graphicElement',
                        'motion',
                        'transition',
                        'layoutVariant',
                        'motionCue',
                        'scriptNote',
                      ],
                    },
                  },
                },
                required: ['videoScriptSummary', 'scenes'],
              },
            },
          });
          return interaction.output_text ?? '{}';
        },
      });

      const parsed = extractJsonSafely<{
        videoScriptSummary?: string;
        scenes?: Array<{
          sceneNumber: number;
          visualMode: SceneVisualMode;
          useImage: boolean;
          graphicElement: SceneGraphicElement;
          motion: SceneMotion;
          transition: SceneTransition;
          layoutVariant: StoryboardScene['layoutVariant'];
          backgroundColor?: string;
          motionCue: string;
          scriptNote: string;
        }>;
      }>(result.data, { videoScriptSummary: '', scenes: [] });

      const freshDb = readDb();
      const idx = freshDb.storyboards.findIndex((s) => s.id === storyboardId);
      if (idx === -1) {
        res.status(404).json({ error: 'Storyboard tidak ditemukan.' });
        return;
      }

      const sb = freshDb.storyboards[idx];
      const byNum = new Map((parsed.scenes ?? []).map((p) => [p.sceneNumber, p]));
      const fallbackMode: SceneVisualMode =
        outputStyle === 'Motion Graphic'
          ? 'motion-kinetic'
          : outputStyle === 'Animation'
          ? 'animation-vector'
          : outputStyle === 'Education Motion'
          ? 'education-card'
          : outputStyle === 'Promo Video'
          ? 'promo-highlight'
          : 'image-backdrop';

      const updatedScenes: StoryboardScene[] = sb.scenes.map((sc) => {
        const plan = byNum.get(sc.sceneNumber);
        const chosenMode: SceneVisualMode = plan?.visualMode ?? fallbackMode;
        // Enforce non-image pure motion/animation styles cleanly
        const defaultUseImage =
          chosenMode === 'image-backdrop' || chosenMode === 'split-media' || chosenMode === 'promo-highlight';
        const resolvedUseImage =
          outputStyle === 'Motion Graphic' || outputStyle === 'Animation'
            ? Boolean(plan?.useImage && (chosenMode === 'split-media' || chosenMode === 'image-backdrop'))
            : typeof plan?.useImage === 'boolean'
            ? plan.useImage
            : defaultUseImage;

        return {
          ...sc,
          visualMode: chosenMode,
          useImage: resolvedUseImage,
          graphicElement: plan?.graphicElement ?? (chosenMode === 'animation-vector' ? 'floating-orbs' : chosenMode === 'education-card' ? 'step-badge' : 'grid-lines'),
          motion: plan?.motion ?? sc.motion,
          transition: plan?.transition ?? sc.transition,
          layoutVariant: plan?.layoutVariant ?? (chosenMode === 'motion-kinetic' || chosenMode === 'animation-vector' ? 'center-statement' : sc.layoutVariant),
          backgroundColor:
            plan?.backgroundColor && /^#[0-9a-fA-F]{3,8}$/.test(plan.backgroundColor)
              ? plan.backgroundColor
              : sc.backgroundColor || brand.primaryColor,
          motionCue: plan?.motionCue || '',
          scriptNote: plan?.scriptNote || '',
        };
      });

      const updatedSb: StoryboardProject = {
        ...sb,
        scenes: updatedScenes,
        remotionConfig: {
          ...sb.remotionConfig,
          outputStyle,
          videoScriptSummary:
            parsed.videoScriptSummary?.trim() ||
            `Skrip ${outputStyle} disusun otomatis untuk ${updatedScenes.length} scene sesuai identitas visual ${brand.brandName}.`,
          videoScriptStyle: outputStyle,
          videoScriptAt: new Date().toISOString(),
        },
        updatedAt: new Date().toISOString(),
      };

      freshDb.storyboards[idx] = updatedSb;
      writeDb(freshDb);

      res.json({
        storyboard: updatedSb,
        usedKeyName: result.usedKeyName,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal membuat skrip video Remotion.' });
    }
  });

  // -------------------------------------------------------
  // Tahap 5: Remotion Studio — Code Generation
  // -------------------------------------------------------
  app.post('/api/ai/remotion-code', async (req: Request, res: Response) => {
    try {
      const { storyboardId, outputStyle, enabledSkillModules, customSkillRules } = req.body as {
        storyboardId: string;
        outputStyle: VideoOutputStyle;
        enabledSkillModules?: string[];
        customSkillRules?: string;
      };
      const db = readDb();
      const storyboard = db.storyboards.find((s) => s.id === storyboardId);
      if (!storyboard) {
        res.status(404).json({ error: 'Storyboard tidak ditemukan.' });
        return;
      }
      const brand = db.brands.find((b) => b.id === storyboard.brandId);
      if (!brand) {
        res.status(404).json({ error: 'Brand tidak ditemukan.' });
        return;
      }

      const fps = 30;
      const totalDurationSec = storyboard.scenes.reduce((sum, s) => sum + s.durationSec, 0);
      const totalFrames = Math.ceil(totalDurationSec * fps);

      const resolvedSkillModules =
        Array.isArray(enabledSkillModules) && enabledSkillModules.length > 0
          ? enabledSkillModules
          : storyboard.remotionConfig.enabledSkillModules;
      const resolvedCustomRules =
        typeof customSkillRules === 'string'
          ? customSkillRules
          : storyboard.remotionConfig.customSkillRules;

      const activeModules = getActiveSkillModules(resolvedSkillModules);
      const skillSystemPrompt = compileRemotionSkillSystemPrompt({
        outputStyle,
        enabledSkillIds: resolvedSkillModules,
        customRules: resolvedCustomRules,
      });

      const sceneSummary = storyboard.scenes
        .map(
          (s) =>
            `Scene ${s.sceneNumber} (total=${s.durationSec}s, frames=${Math.round(s.durationSec * fps)}, leadSilence=${s.voiceoverLeadSilenceSec ?? (s.voiceoverUrl ? 1 : 0)}s, voDuration=${s.voiceoverDurationSec ?? 0}s, tailSilence=${s.voiceoverTailSilenceSec ?? (s.voiceoverUrl ? 1 : 0)}s, visualMode=${s.visualMode || 'image-backdrop'}, useImage=${s.useImage !== false}, graphicElement=${s.graphicElement || 'none'}, motion=${s.motion}, transition=${s.transition}, layout=${s.layoutVariant}): headline="${s.headline}", supporting="${s.supportingText}", motionCue="${s.motionCue || ''}", scriptNote="${s.scriptNote || ''}", bg="${s.backgroundColor || brand.primaryColor}", image="${s.useImage === false ? '' : s.imageUrl || ''}", voiceover="${s.voiceoverUrl || ''}"`
        )
        .join('\n');

      const subtitleSummary =
        storyboard.subtitles.length > 0
          ? `\nSubtitles (${storyboard.remotionConfig.subtitleStyle}):\n` +
            storyboard.subtitles
              .slice(0, 24)
              .map((c) => `- [${c.startSec}s–${c.endSec}s] S${c.sceneNumber}: "${c.text}"`)
              .join('\n')
          : '\nSubtitles: belum tersedia';

      const selectedMusic = storyboard.remotionConfig.musicAssetId
        ? db.assets.find((a) => a.id === storyboard.remotionConfig.musicAssetId)
        : undefined;

      const scriptContext = storyboard.remotionConfig.videoScriptSummary
        ? `\nRingkasan Skrip Sutradara: ${storyboard.remotionConfig.videoScriptSummary}\n`
        : '';

      const result = await executeWithRollingKey({
        feature: `Remotion Code (${outputStyle})`,
        model: 'gemini-helium',
        run: async (ai) => {
          const interaction = await ai.interactions.create({
            model: 'gemini-helium',
            system_instruction: `${skillSystemPrompt}\n\nPENTING — MODE VISUAL PER-SCENE: Hormati properti \`visualMode\`, \`useImage\`, \`graphicElement\`, dan \`scriptNote\` pada setiap scene. Jika \`useImage=false\` (misal \`motion-kinetic\`, \`animation-vector\`, \`education-card\`), JANGAN merender \`<Img>\` sebagai background — bangun visual murni memakai tipografi kinetik, blok warna brand, shape vektor SVG/CSS, progress/stat bars, floating orbs deterministik, atau kartu edukasi sesuai \`graphicElement\`!`,
            input: `Brand: ${brand.brandName} (${brand.instagramUsername})\nWarna: primary=${brand.primaryColor}, secondary=${brand.secondaryColor}, accent=${brand.accentColor}\nFont: display="${brand.primaryFont}", body="${brand.secondaryFont}", support="${brand.supportFont}"\nOutput Style: ${outputStyle}\nArahan gaya: ${REMOTION_STYLE_PLAYBOOKS[outputStyle]}${scriptContext}\nAspect Ratio: ${storyboard.aspectRatio} | Resolution: ${storyboard.remotionConfig.resolution} | FPS: ${fps} | Total Frames: ${totalFrames}\nOverlay plugins: ${storyboard.remotionConfig.activeOverlays.join(', ') || 'none'}\nSubtitle enabled: ${storyboard.remotionConfig.subtitleEnabled} | Style: ${storyboard.remotionConfig.subtitleStyle}\nBackground music URL: ${selectedMusic?.url || 'none'} (volume: ${storyboard.remotionConfig.musicVolume})\nWatermark brand: ${storyboard.remotionConfig.showWatermark}\n\nScenes:\n${sceneSummary}${subtitleSummary}`,
            store: false,
          });
          return (interaction.output_text ?? '').replace(/^```(?:tsx|typescript|ts)?\s*/i, '').replace(/```\s*$/i, '').trim();
        },
      });

      const freshDb = readDb();
      const idx = freshDb.storyboards.findIndex((s) => s.id === storyboardId);
      if (idx !== -1) {
        freshDb.storyboards[idx].remotionConfig = {
          ...freshDb.storyboards[idx].remotionConfig,
          outputStyle,
          generatedCode: result.data,
          generatedCodeAt: new Date().toISOString(),
          ...(resolvedSkillModules ? { enabledSkillModules: resolvedSkillModules } : {}),
          ...(typeof resolvedCustomRules === 'string' ? { customSkillRules: resolvedCustomRules } : {}),
        };
        freshDb.storyboards[idx].updatedAt = new Date().toISOString();
        writeDb(freshDb);
      }

      res.json({
        code: result.data,
        usedKeyName: result.usedKeyName,
        skillVersion: REMOTION_SKILL_VERSION,
        appliedSkillModules: activeModules.map((m) => m.id),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal membuat kode Remotion.' });
    }
  });

  // -------------------------------------------------------
  // Tahap 5: AI Voiceover Generation (Gemini TTS v1beta)
  // -------------------------------------------------------
  app.post('/api/ai/voiceover', async (req: Request, res: Response) => {
    try {
      const { storyboardId, sceneId, text, voice, readingStyle } = req.body as {
        storyboardId: string;
        sceneId: string;
        text?: string;
        voice?: string;
        readingStyle?: string;
      };
      const db = readDb();
      const storyboard = db.storyboards.find((s) => s.id === storyboardId);
      if (!storyboard) {
        res.status(404).json({ error: 'Storyboard tidak ditemukan.' });
        return;
      }
      const brand = db.brands.find((b) => b.id === storyboard.brandId);
      const scene = storyboard.scenes.find((s) => s.id === sceneId);
      if (!scene) {
        res.status(404).json({ error: 'Scene tidak ditemukan.' });
        return;
      }

      const spokenText = (text ?? scene.narration ?? scene.headline).trim();
      if (!spokenText) {
        res.status(400).json({ error: 'Teks narasi kosong.' });
        return;
      }

      const chosenVoice = voice || brand?.geminiVoice || 'Kore';
      const chosenStyle = readingStyle || brand?.geminiReadingStyle || 'Hangat, natural, artikulatif';

      const result = await executeWithRollingKey({
        feature: `AI Voiceover Scene ${scene.sceneNumber}`,
        model: 'gemini-3.8-flash-lite-tts',
        apiVersion: 'v1beta',
        run: async (ai) => {
          const interaction = await ai.interactions.create({
            model: 'gemini-3.8-flash-lite-tts',
            input: [
              {
                type: 'text',
                text: spokenText,
                annotations: [
                  {
                    type: 'speech_metadata',
                    style: chosenStyle,
                  },
                ],
              },
            ],
            response_format: { type: 'audio' },
            generation_config: {
              speech_config: [
                {
                  language: 'id-ID',
                  voice: chosenVoice,
                },
              ],
            },
            store: false,
          });
          const audio = interaction.output_audio;
          if (!audio?.data) {
            throw new Error('Model TTS tidak mengembalikan data audio.');
          }
          return audio.data;
        },
      });

      const wavBuffer = Buffer.from(result.data, 'base64');
      const saved = saveLocalAssetBuffer(wavBuffer, 'audio/wav', `vo_sc${scene.sceneNumber}`);

      // Parse exact WAV duration from RIFF header when present (byteRate @ offset 28, data chunk size)
      let exactDuration = Math.max(0.8, (Math.max(0, wavBuffer.length - 44)) / 48000);
      if (wavBuffer.length >= 44 && wavBuffer.toString('ascii', 0, 4) === 'RIFF') {
        const byteRate = wavBuffer.readUInt32LE(28);
        let offset = 12;
        let dataSize = 0;
        while (offset + 8 <= wavBuffer.length) {
          const chunkId = wavBuffer.toString('ascii', offset, offset + 4);
          const chunkSize = wavBuffer.readUInt32LE(offset + 4);
          if (chunkId === 'data') {
            dataSize = Math.min(chunkSize, wavBuffer.length - (offset + 8));
            break;
          }
          offset += 8 + chunkSize + (chunkSize % 2);
        }
        if (byteRate > 0 && dataSize > 0) {
          exactDuration = dataSize / byteRate;
        }
      }

      const voDurationSec = Math.max(0.8, Number(exactDuration.toFixed(2)));
      const LEAD_SILENCE_SEC = 1;
      const TAIL_SILENCE_SEC = 1;
      const sceneDurationSec = Number((LEAD_SILENCE_SEC + voDurationSec + TAIL_SILENCE_SEC).toFixed(2));

      const asset: LocalAsset = {
        id: `asset-vo-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        brandId: storyboard.brandId,
        name: `VO Scene ${scene.sceneNumber} — ${storyboard.title.slice(0, 24)}.wav`,
        kind: 'voiceover',
        mimeType: 'audio/wav',
        sizeBytes: saved.sizeBytes,
        url: saved.url,
        tags: `voiceover, ${chosenVoice}`,
        createdAt: new Date().toISOString(),
      };

      const freshDb = readDb();
      freshDb.assets.unshift(asset);
      const sbIdx = freshDb.storyboards.findIndex((s) => s.id === storyboardId);
      let updatedStoryboard: StoryboardProject | null = null;
      if (sbIdx !== -1) {
        const sb = freshDb.storyboards[sbIdx];
        const scIdx = sb.scenes.findIndex((s) => s.id === sceneId);
        if (scIdx !== -1) {
          sb.scenes[scIdx].voiceoverAssetId = asset.id;
          sb.scenes[scIdx].voiceoverUrl = asset.url;
          sb.scenes[scIdx].voiceoverDurationSec = voDurationSec;
          sb.scenes[scIdx].voiceoverLeadSilenceSec = LEAD_SILENCE_SEC;
          sb.scenes[scIdx].voiceoverTailSilenceSec = TAIL_SILENCE_SEC;
          sb.scenes[scIdx].durationSec = sceneDurationSec;
        }

        // Recalculate subtitle timings to stay aligned with 1s lead silence + VO duration + 1s tail silence
        let cursor = 0;
        const recalculatedSubtitles: SubtitleCue[] = [];
        for (const sc of sb.scenes) {
          const lead = sc.voiceoverUrl ? (sc.voiceoverLeadSilenceSec ?? LEAD_SILENCE_SEC) : 0;
          const tail = sc.voiceoverUrl ? (sc.voiceoverTailSilenceSec ?? TAIL_SILENCE_SEC) : 0;
          const cueStart = Number((cursor + lead).toFixed(2));
          const cueEnd = Number(Math.max(cueStart + 0.5, cursor + sc.durationSec - tail).toFixed(2));
          const existingForScene = sb.subtitles.filter((c) => c.sceneNumber === sc.sceneNumber);

          if (existingForScene.length <= 1) {
            recalculatedSubtitles.push({
              id: existingForScene[0]?.id ?? `sub-${sc.id}`,
              sceneNumber: sc.sceneNumber,
              startSec: cueStart,
              endSec: cueEnd,
              text: existingForScene[0]?.text ?? (sc.narration || sc.headline),
            });
          } else {
            const span = Math.max(0.5, cueEnd - cueStart);
            const slice = span / existingForScene.length;
            existingForScene.forEach((c, i) => {
              recalculatedSubtitles.push({
                ...c,
                startSec: Number((cueStart + i * slice).toFixed(2)),
                endSec: Number((cueStart + (i + 1) * slice).toFixed(2)),
              });
            });
          }
          cursor += sc.durationSec;
        }
        sb.subtitles = recalculatedSubtitles;
        sb.updatedAt = new Date().toISOString();
        updatedStoryboard = sb;
      }
      writeDb(freshDb);

      res.json({
        asset,
        durationSec: voDurationSec,
        sceneDurationSec,
        storyboard: updatedStoryboard,
        usedKeyName: result.usedKeyName,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal membuat AI voiceover.' });
    }
  });

  // -------------------------------------------------------
  // Tahap 5: AI Subtitle & Auto-Captioning
  // -------------------------------------------------------
  app.post('/api/ai/subtitles', async (req: Request, res: Response) => {
    try {
      const { storyboardId } = req.body as { storyboardId: string };
      const db = readDb();
      const storyboard = db.storyboards.find((s) => s.id === storyboardId);
      if (!storyboard) {
        res.status(404).json({ error: 'Storyboard tidak ditemukan.' });
        return;
      }

      let cursor = 0;
      const timelineSpec = storyboard.scenes.map((s) => {
        const start = Number(cursor.toFixed(2));
        const end = Number((cursor + s.durationSec).toFixed(2));
        cursor += s.durationSec;
        return {
          sceneNumber: s.sceneNumber,
          startSec: start,
          endSec: end,
          narration: s.narration || s.headline,
        };
      });

      const result = await executeWithRollingKey({
        feature: 'AI Auto-Subtitle',
        model: 'gemini-helium',
        run: async (ai) => {
          const interaction = await ai.interactions.create({
            model: 'gemini-helium',
            system_instruction:
              'Kamu adalah editor subtitle video pendek Instagram. Pecah setiap narasi scene menjadi 1-3 cue subtitle ringkas (maksimal 6-8 kata per cue) agar nyaman dibaca cepat di layar HP. Pastikan waktu startSec dan endSec berada tepat dalam rentang scene masing-masing dan tidak tumpang tindih.',
            input: `Timeline scene (JSON):\n${JSON.stringify(timelineSpec)}`,
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    sceneNumber: { type: 'integer' },
                    startSec: { type: 'number' },
                    endSec: { type: 'number' },
                    text: { type: 'string' },
                  },
                  required: ['sceneNumber', 'startSec', 'endSec', 'text'],
                },
              },
            },
          });
          return interaction.output_text ?? '[]';
        },
      });

      const parsed = extractJsonSafely<Array<{ sceneNumber: number; startSec: number; endSec: number; text: string }>>(
        result.data,
        []
      );

      const cues: SubtitleCue[] = parsed.map((c, idx) => ({
        id: `sub-${Date.now()}-${idx}`,
        sceneNumber: c.sceneNumber,
        startSec: Number(c.startSec) || 0,
        endSec: Math.max((Number(c.startSec) || 0) + 0.6, Number(c.endSec) || 1),
        text: c.text.trim(),
      }));

      const freshDb = readDb();
      const sbIdx = freshDb.storyboards.findIndex((s) => s.id === storyboardId);
      if (sbIdx !== -1) {
        freshDb.storyboards[sbIdx].subtitles = cues;
        freshDb.storyboards[sbIdx].updatedAt = new Date().toISOString();
        writeDb(freshDb);
      }

      res.json({ subtitles: cues, usedKeyName: result.usedKeyName });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal membuat auto-subtitle.' });
    }
  });

  // -------------------------------------------------------
  // Render Queue Persistence
  // -------------------------------------------------------
  app.post('/api/queue', (req: Request, res: Response) => {
    const body = req.body as Partial<RenderQueueJob>;
    if (!body.storyboardId || !body.brandId || !body.title) {
      res.status(400).json({ error: 'Data antrian render tidak lengkap.' });
      return;
    }
    const db = readDb();
    const job: RenderQueueJob = {
      id: `job-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      storyboardId: body.storyboardId,
      brandId: body.brandId,
      title: body.title,
      outputStyle: body.outputStyle || 'Education Motion',
      resolution: body.resolution === '1080p' ? '1080p' : '4K',
      aspectRatio: body.aspectRatio || '9:16',
      status: 'queued',
      progress: 0,
      createdAt: new Date().toISOString(),
      durationSec: Number(body.durationSec) || 30,
      outputFormat: body.outputFormat === 'remotion-zip' ? 'remotion-zip' : 'webm',
    };
    db.renderQueue.unshift(job);
    writeDb(db);
    res.status(201).json(job);
  });

  app.put('/api/queue/:id', (req: Request, res: Response) => {
    const db = readDb();
    const idx = db.renderQueue.findIndex((j) => j.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Antrian tidak ditemukan.' });
      return;
    }
    db.renderQueue[idx] = {
      ...db.renderQueue[idx],
      ...(req.body as Partial<RenderQueueJob>),
      id: db.renderQueue[idx].id,
    };
    writeDb(db);
    res.json(db.renderQueue[idx]);
  });

  app.delete('/api/queue/:id', (req: Request, res: Response) => {
    const db = readDb();
    db.renderQueue = db.renderQueue.filter((j) => j.id !== req.params.id);
    writeDb(db);
    res.json({ ok: true });
  });

  // -------------------------------------------------------
  // Vite Middleware (Dev) or Static Dist (Production)
  // -------------------------------------------------------
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // In Cloud Run proxy / middlewareMode with HMR disabled, Vite 8's built-in /@vite/client
    // still attempts to open a WebSocket to port 24678. Serve an identical style-injection shim
    // without any WebSocket connection.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
  }
  sheetsMap.delete(id);
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const parsed = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (parsed.search ? '&' + parsed.search.slice(1) : '') + (parsed.hash || '');
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptDeps() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CiptaGram server berjalan di http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
