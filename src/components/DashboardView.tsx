import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Compass,
  Film,
  HardDrive,
  KeyRound,
  Layers,
  Plus,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  ApiKeyEntryPublic,
  ApiRequestLog,
  AppView,
  BrandProfile,
  ContentFormat,
  LocalAsset,
  PublishedContentRecord,
  RenderQueueJob,
  ResearchSession,
  StoryboardProject,
} from '../types';
import { api, formatBytes } from '../lib/api';

interface DashboardViewProps {
  brands: BrandProfile[];
  activeBrand: BrandProfile | null;
  assets: LocalAsset[];
  researchSessions: ResearchSession[];
  storyboards: StoryboardProject[];
  publishedRecords: PublishedContentRecord[];
  renderQueue: RenderQueueJob[];
  onNavigate: (view: AppView) => void;
  onOpenStoryboard: (id: string) => void;
  onStartResearchForPillar: (pillarName: string) => void;
}

type ScopeMode = 'active-brand' | 'all-brands';
type ActivityFilter = 'all' | 'active' | 'published' | 'research';

const ALL_FORMATS: ContentFormat[] = [
  'Reels',
  'Carousel',
  'Single Post',
  'Story Series',
  'Motion Graphic',
];

function normalizeText(value: string): string {
  return value.trim().toLowerCase();
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  brands,
  activeBrand,
  assets,
  researchSessions,
  storyboards,
  publishedRecords,
  renderQueue,
  onNavigate,
  onOpenStoryboard,
  onStartResearchForPillar,
}) => {
  const [scope, setScope] = useState<ScopeMode>('active-brand');
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');
  const [apiKeys, setApiKeys] = useState<ApiKeyEntryPublic[]>([]);
  const [apiLogs, setApiLogs] = useState<ApiRequestLog[]>([]);
  const [apiLoaded, setApiLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .getApiSettings()
      .then((res) => {
        if (!cancelled) {
          setApiKeys(res.keys);
          setApiLogs(res.logs);
        }
      })
      .catch(() => {
        // Silent fallback if settings endpoint unavailable
      })
      .finally(() => {
        if (!cancelled) setApiLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const scopedBrands = useMemo(() => {
    if (scope === 'all-brands') return brands;
    return activeBrand ? [activeBrand] : [];
  }, [scope, brands, activeBrand]);

  const scopedBrandIds = useMemo(
    () => new Set(scopedBrands.map((b) => b.id)),
    [scopedBrands]
  );

  const scopedSessions = useMemo(
    () => researchSessions.filter((s) => scopedBrandIds.has(s.brandId)),
    [researchSessions, scopedBrandIds]
  );
  const scopedStoryboards = useMemo(
    () => storyboards.filter((s) => scopedBrandIds.has(s.brandId)),
    [storyboards, scopedBrandIds]
  );
  const scopedPublished = useMemo(
    () => publishedRecords.filter((p) => scopedBrandIds.has(p.brandId)),
    [publishedRecords, scopedBrandIds]
  );
  const scopedAssets = useMemo(
    () => assets.filter((a) => scopedBrandIds.has(a.brandId)),
    [assets, scopedBrandIds]
  );
  const scopedQueue = useMemo(
    () => renderQueue.filter((q) => scopedBrandIds.has(q.brandId)),
    [renderQueue, scopedBrandIds]
  );

  const activeStoryboards = scopedStoryboards.filter((s) => !s.archived);
  const archivedStoryboards = scopedStoryboards.filter((s) => Boolean(s.archived));

  const totalScenesActive = activeStoryboards.reduce((acc, s) => acc + s.scenes.length, 0);
  const totalDurationActive = activeStoryboards.reduce(
    (acc, s) => acc + s.scenes.reduce((sum, sc) => sum + (Number(sc.durationSec) || 0), 0),
    0
  );

  const usedIdeaIds = useMemo(() => {
    const ids = new Set<string>();
    for (const s of scopedStoryboards) {
      if (s.ideaId) ids.add(s.ideaId);
    }
    for (const p of scopedPublished) {
      if (p.ideaId) ids.add(p.ideaId);
    }
    return ids;
  }, [scopedStoryboards, scopedPublished]);

  const allIdeas = useMemo(() => scopedSessions.flatMap((s) => s.ideas), [scopedSessions]);
  const unusedIdeasCount = allIdeas.filter((i) => !usedIdeaIds.has(i.id)).length;

  const totalAssetBytes = scopedAssets.reduce((acc, a) => acc + (a.sizeBytes || 0), 0);
  const voiceoverAssetsCount = scopedAssets.filter((a) => a.kind === 'voiceover').length;
  const reusableAssetsCount = scopedAssets.filter((a) => a.kind !== 'voiceover').length;

  const cleanedFilesTotal = scopedPublished.reduce((acc, p) => acc + (p.cleanedFilesCount || 0), 0);
  const cleanedBytesTotal = scopedPublished.reduce((acc, p) => acc + (p.cleanedBytes || 0), 0);

  // Analisa 1: Keseimbangan Pilar Konten (Target % vs Aktual %)
  const pillarAnalysis = useMemo(() => {
    const targetMap = new Map<string, { name: string; targetPct: number; actualCount: number }>();
    const totalShare = scopedBrands.reduce(
      (sum, b) => sum + b.contentPillars.reduce((s, p) => s + (Number(p.sharePercent) || 0), 0),
      0
    );

    for (const brand of scopedBrands) {
      for (const pillar of brand.contentPillars) {
        const key = normalizeText(pillar.name);
        if (!key) continue;
        const normalizedTarget =
          totalShare > 0 ? ((Number(pillar.sharePercent) || 0) / totalShare) * 100 : 0;
        const existing = targetMap.get(key);
        if (existing) {
          existing.targetPct += normalizedTarget;
        } else {
          targetMap.set(key, { name: pillar.name, targetPct: normalizedTarget, actualCount: 0 });
        }
      }
    }

    const allContentItems = [
      ...scopedStoryboards.map((s) => s.pillar),
      ...scopedPublished.map((p) => p.pillar),
    ];

    for (const rawPillar of allContentItems) {
      if (!rawPillar?.trim()) continue;
      const key = normalizeText(rawPillar);
      const existing = targetMap.get(key);
      if (existing) {
        existing.actualCount += 1;
      } else {
        targetMap.set(key, { name: rawPillar.trim(), targetPct: 0, actualCount: 1 });
      }
    }

    const totalActual = allContentItems.length;
    return Array.from(targetMap.values())
      .map((item) => {
        const actualPct = totalActual > 0 ? (item.actualCount / totalActual) * 100 : 0;
        const gapPct = actualPct - item.targetPct;
        return {
          name: item.name,
          shortName: item.name.length > 16 ? `${item.name.slice(0, 15)}…` : item.name,
          targetPct: Number(item.targetPct.toFixed(1)),
          actualPct: Number(actualPct.toFixed(1)),
          actualCount: item.actualCount,
          gapPct: Number(gapPct.toFixed(1)),
        };
      })
      .sort((a, b) => b.targetPct - a.targetPct);
  }, [scopedBrands, scopedStoryboards, scopedPublished]);

  const underServedPillar = useMemo(() => {
    const candidates = pillarAnalysis.filter((p) => p.targetPct > 0 && p.gapPct < -3);
    if (candidates.length === 0) return null;
    return [...candidates].sort((a, b) => a.gapPct - b.gapPct)[0];
  }, [pillarAnalysis]);

  // Analisa 2: Funnel Pipeline Konten
  const funnelData = useMemo(
    () => [
      { stage: 'Ide Riset', count: allIdeas.length, color: '#64748B' },
      { stage: 'SB Aktif', count: activeStoryboards.length, color: '#D94826' },
      { stage: 'Arsip', count: archivedStoryboards.length, color: '#D97706' },
      { stage: 'Published', count: scopedPublished.length, color: '#0F766E' },
    ],
    [allIdeas.length, activeStoryboards.length, archivedStoryboards.length, scopedPublished.length]
  );

  // Analisa 3: Distribusi Format Konten
  const formatData = useMemo(() => {
    return ALL_FORMATS.map((fmt) => {
      const activeCnt = scopedStoryboards.filter((s) => s.format === fmt).length;
      const pubCnt = scopedPublished.filter((p) => p.format === fmt).length;
      return {
        format: fmt === 'Motion Graphic' ? 'Motion' : fmt === 'Story Series' ? 'Story' : fmt,
        fullName: fmt,
        produksi: activeCnt,
        publish: pubCnt,
        total: activeCnt + pubCnt,
      };
    }).filter((d) => d.total > 0 || scopedStoryboards.length + scopedPublished.length === 0);
  }, [scopedStoryboards, scopedPublished]);

  // Analisa 4: Brand Readiness Check (active brand)
  const brandChecklist = useMemo(() => {
    if (!activeBrand) return [];
    return [
      { label: 'Identitas & USP brand lengkap', ok: Boolean(activeBrand.brandName && activeBrand.usp) },
      { label: 'Pilar konten & porsi target diatur', ok: activeBrand.contentPillars.length >= 2 },
      {
        label: 'Warna & 3 font brand siap pakai',
        ok: Boolean(activeBrand.primaryColor && activeBrand.primaryFont && activeBrand.secondaryFont),
      },
      { label: 'Logo brand terunggah di aset lokal', ok: Boolean(activeBrand.logoAssetId) },
      { label: 'Batasan topik / guardrails diisi', ok: Boolean(activeBrand.restrictedTopics.trim()) },
    ];
  }, [activeBrand]);
  const brandReadinessDone = brandChecklist.filter((c) => c.ok).length;

  // Analisa 5: Efisiensi API Rolling Pool
  const apiStats = useMemo(() => {
    const activeKeys = apiKeys.filter((k) => k.active);
    const totalRequests = apiLogs.length;
    const successCount = apiLogs.filter((l) => l.status === 'success').length;
    const failoverCount = apiLogs.filter((l) => l.status === 'failover').length;
    const errorCount = apiLogs.filter((l) => l.status === 'error').length;
    const avgLatencyMs =
      totalRequests > 0
        ? Math.round(apiLogs.reduce((acc, l) => acc + (l.latencyMs || 0), 0) / totalRequests)
        : 0;
    const successRate =
      totalRequests > 0 ? Math.round(((successCount + failoverCount) / totalRequests) * 100) : 0;
    return {
      activeKeysCount: activeKeys.length,
      totalKeysCount: apiKeys.length,
      totalRequests,
      successCount,
      failoverCount,
      errorCount,
      avgLatencyMs,
      successRate,
    };
  }, [apiKeys, apiLogs]);

  // Archive storage hint: count voiceover files tied to archived storyboards
  const archivedVoCleanupCount = useMemo(() => {
    const urls = new Set<string>();
    for (const sb of archivedStoryboards) {
      for (const sc of sb.scenes) {
        if (sc.voiceoverUrl?.startsWith('/api/assets/file/')) urls.add(sc.voiceoverUrl);
      }
    }
    return urls.size;
  }, [archivedStoryboards]);

  // Unified recent activity feed
  const activityFeed = useMemo(() => {
    const items: Array<{
      id: string;
      kind: 'active' | 'archived' | 'published' | 'research';
      title: string;
      meta: string;
      timestamp: string;
      actionLabel: string;
      onAction: () => void;
    }> = [];

    for (const sb of scopedStoryboards) {
      items.push({
        id: `sb-${sb.id}`,
        kind: sb.archived ? 'archived' : 'active',
        title: sb.title,
        meta: `${sb.archived ? 'Arsip' : 'Aktif'} · ${sb.format} · ${sb.pillar} · ${sb.scenes.length} scene`,
        timestamp: sb.updatedAt,
        actionLabel: 'Buka',
        onAction: () => onOpenStoryboard(sb.id),
      });
    }
    for (const pub of scopedPublished) {
      items.push({
        id: `pub-${pub.id}`,
        kind: 'published',
        title: pub.title,
        meta: `Published (Data Saja) · ${pub.format} · ${pub.pillar}`,
        timestamp: pub.publishedAt,
        actionLabel: 'Lihat',
        onAction: () => onNavigate('storyboard'),
      });
    }
    for (const sess of scopedSessions) {
      items.push({
        id: `res-${sess.id}`,
        kind: 'research',
        title: sess.topicPrompt,
        meta: `Riset · ${sess.ideas.length} ide · ${sess.verifiedFacts.length} sumber web`,
        timestamp: sess.createdAt,
        actionLabel: 'Riset',
        onAction: () => onNavigate('research'),
      });
    }

    const sorted = items.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    const filtered = sorted.filter((it) => {
      if (activityFilter === 'all') return true;
      if (activityFilter === 'active') return it.kind === 'active' || it.kind === 'archived';
      if (activityFilter === 'published') return it.kind === 'published';
      return it.kind === 'research';
    });

    return filtered.slice(0, 7);
  }, [scopedStoryboards, scopedPublished, scopedSessions, activityFilter, onOpenStoryboard, onNavigate]);

  const conversionRate =
    allIdeas.length > 0
      ? Math.round(((scopedStoryboards.length + scopedPublished.length) / allIdeas.length) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Header & Scope Filter */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[12px] text-[#6B7280] font-medium">
            Ringkasan Strategis & Analisa Produksi
          </p>
          <h1 className="font-display text-[28px] font-bold tracking-tight text-[#111827] mt-1">
            Dashboard CiptaGram
          </h1>
          <p className="text-[13px] text-[#4B5563] mt-0.5">
            {scope === 'active-brand' && activeBrand
              ? `Menampilkan data langsung untuk ${activeBrand.brandName} (${activeBrand.instagramUsername || 'channel aktif'}).`
              : `Menampilkan agregat seluruh ${brands.length} channel brand lokal Anda.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-[#E5E7EB]/60 rounded-lg">
            <button
              type="button"
              onClick={() => setScope('active-brand')}
              className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                scope === 'active-brand'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Brand Aktif
            </button>
            <button
              type="button"
              onClick={() => setScope('all-brands')}
              className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                scope === 'all-brands'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Semua Brand ({brands.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('research')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D94826] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#B9381B] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Riset Baru
          </button>
        </div>
      </div>

      {/* KPI Strip — real local DB metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-[#6B7280] text-[12px] font-medium">
            <span>Proyek Aktif</span>
            <Layers className="w-4 h-4 text-[#D94826]" />
          </div>
          <div className="font-mono text-[28px] font-bold tabular-nums text-[#111827] leading-none">
            {activeStoryboards.length}
          </div>
          <p className="text-[12px] text-[#6B7280] font-mono tabular-nums">
            {totalScenesActive} scene · {totalDurationActive.toFixed(0)}d · {archivedStoryboards.length} arsip
          </p>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-[#6B7280] text-[12px] font-medium">
            <span>Sudah Publish (Data)</span>
            <CheckCircle2 className="w-4 h-4 text-[#0F766E]" />
          </div>
          <div className="font-mono text-[28px] font-bold tabular-nums text-[#111827] leading-none">
            {scopedPublished.length}
          </div>
          <p className="text-[12px] text-[#6B7280] font-mono tabular-nums">
            {cleanedFilesTotal > 0
              ? `${cleanedFilesTotal} file (${formatBytes(cleanedBytesTotal)}) dihemat`
              : 'Metadata anti-duplikat aktif'}
          </p>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-[#6B7280] text-[12px] font-medium">
            <span>Bank Ide Riset</span>
            <Compass className="w-4 h-4 text-[#374151]" />
          </div>
          <div className="font-mono text-[28px] font-bold tabular-nums text-[#111827] leading-none">
            {unusedIdeasCount}
          </div>
          <p className="text-[12px] text-[#6B7280] font-mono tabular-nums">
            siap pakai dari {allIdeas.length} ide · konversi {conversionRate}%
          </p>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-[#6B7280] text-[12px] font-medium">
            <span>Aset Lokal & Render</span>
            <HardDrive className="w-4 h-4 text-[#374151]" />
          </div>
          <div className="font-mono text-[28px] font-bold tabular-nums text-[#111827] leading-none">
            {formatBytes(totalAssetBytes)}
          </div>
          <p className="text-[12px] text-[#6B7280] font-mono tabular-nums">
            {reusableAssetsCount} aset · {voiceoverAssetsCount} VO · {scopedQueue.filter((q) => q.status === 'queued' || q.status === 'rendering').length} antrian
          </p>
        </div>
      </div>

      {/* Main Analytics Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Pillar Balance Chart: Target % vs Actual % */}
        <section className="xl:col-span-7 bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#E5E7EB]">
            <div>
              <h2 className="font-display text-[17px] font-semibold text-[#111827] flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#D94826]" />
                Keseimbangan Pilar Konten (Target vs Aktual)
              </h2>
              <p className="text-[12px] text-[#6B7280] mt-0.5">
                Membandingkan porsi target di Brand Profile terhadap seluruh storyboard & riwayat publish.
              </p>
            </div>
            {underServedPillar ? (
              <button
                type="button"
                onClick={() => onStartResearchForPillar(underServedPillar.name)}
                className="inline-flex items-center gap-1 rounded-md border border-[#FDBA74] bg-[#FFF7ED] px-2.5 py-1.5 text-[12px] font-medium text-[#C2410C] hover:bg-[#FFEDD5] whitespace-nowrap shrink-0"
              >
                Riset “{underServedPillar.name}”
                <ArrowRight className="w-3 h-3" />
              </button>
            ) : null}
          </div>

          {pillarAnalysis.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-12 text-center">
              <p className="text-[13px] text-[#6B7280]">
                Belum ada pilar konten yang dikonfigurasi. Tambahkan pilar di Profil Brand.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('brands')}
                className="mt-3 rounded-lg border border-[#E5E7EB] px-3.5 py-2 text-[12.5px] font-medium text-[#111827] hover:bg-[#F9FAFB]"
              >
                Buka 01. Brand Profiles
              </button>
            </div>
          ) : (
            <>
              <div className="h-[260px] w-full pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={pillarAnalysis} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
                    <XAxis
                      dataKey="shortName"
                      tick={{ fontSize: 11.5, fill: '#4B5563' }}
                      axisLine={{ stroke: '#E5E7EB' }}
                      tickLine={false}
                    />
                    <YAxis
                      unit="%"
                      tick={{ fontSize: 11, fill: '#6B7280' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(val, name) => [
                        `${Number(val).toFixed(1)}%`,
                        name === 'targetPct' ? 'Target Brand' : 'Aktual Konten',
                      ]}
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E5E7EB',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend
                      formatter={(val) => (val === 'targetPct' ? 'Target (%)' : 'Aktual (%)')}
                      wrapperStyle={{ fontSize: '12px' }}
                    />
                    <Bar dataKey="targetPct" fill="#CBD5E1" radius={[4, 4, 0, 0]} maxBarSize={36} />
                    <Bar dataKey="actualPct" fill="#D94826" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="pt-3 border-t border-[#F3F4F6] text-[12px] text-[#4B5563]">
                {underServedPillar ? (
                  <p>
                    Analisa: pilar <strong className="text-[#111827]">{underServedPillar.name}</strong> saat ini{' '}
                    <span className="font-mono tabular-nums font-medium text-[#C2410C]">
                      {underServedPillar.gapPct.toFixed(1)}%
                    </span>{' '}
                    di bawah target ({underServedPillar.actualPct}% dari target {underServedPillar.targetPct}%). Disarankan fokus riset berikutnya ke pilar ini.
                  </p>
                ) : scopedStoryboards.length + scopedPublished.length === 0 ? (
                  <p>Belum ada storyboard atau riwayat publish untuk dibandingkan dengan target pilar.</p>
                ) : (
                  <p className="text-[#0F766E]">
                    Distribusi pilar konten saat ini selaras dengan target strategi brand Anda.
                  </p>
                )}
              </div>
            </>
          )}
        </section>

        {/* Funnel & Format Distribution */}
        <section className="xl:col-span-5 bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col justify-between gap-5">
          <div>
            <div className="pb-3 border-b border-[#E5E7EB]">
              <h2 className="font-display text-[17px] font-semibold text-[#111827]">
                Pipeline Konten & Konversi
              </h2>
              <p className="text-[12px] text-[#6B7280] mt-0.5">
                Alur dari ide hasil riset hingga konten yang sudah tayang.
              </p>
            </div>
            <div className="h-[175px] w-full pt-3">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={funnelData} layout="vertical" margin={{ top: 4, right: 20, left: 6, bottom: 0 }}>
                  <XAxis type="number" allowDecimals={false} hide />
                  <YAxis
                    type="category"
                    dataKey="stage"
                    width={72}
                    tick={{ fontSize: 12, fill: '#374151' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val) => [`${val} item`, 'Jumlah']}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E5E7EB',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" radius={[0, 4, 4, 0]} barSize={20}>
                    {funnelData.map((entry) => (
                      <Cell key={entry.stage} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="pt-4 border-t border-[#E5E7EB]">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-[13px] font-semibold text-[#111827]">
                Distribusi Format Konten
              </h3>
              <span className="text-[11px] font-mono tabular-nums text-[#6B7280]">
                Produksi vs Publish
              </span>
            </div>
            {scopedStoryboards.length + scopedPublished.length === 0 ? (
              <p className="text-[12px] text-[#6B7280] py-3">
                Distribusi format akan tampil setelah ada storyboard atau riwayat publish.
              </p>
            ) : (
              <div className="h-[130px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={formatData} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
                    <XAxis
                      dataKey="format"
                      tick={{ fontSize: 11, fill: '#4B5563' }}
                      axisLine={{ stroke: '#E5E7EB' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#6B7280' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E5E7EB',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="produksi" stackId="a" fill="#111827" name="Produksi/Arsip" maxBarSize={28} />
                    <Bar dataKey="publish" stackId="a" fill="#0F766E" name="Sudah Publish" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Actionable Insights + Recent Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Strategic Insights & System Health */}
        <section className="xl:col-span-5 bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#E5E7EB]">
          <div className="px-5 py-4">
            <h2 className="font-display text-[17px] font-semibold text-[#111827]">
              Analisa & Rekomendasi Sistem
            </h2>
            <p className="text-[12px] text-[#6B7280] mt-0.5">
              Dihitung otomatis dari data lokal Anda tanpa memakai token AI.
            </p>
          </div>

          {/* Insight 1: Brand readiness */}
          <div className="p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-[13px] font-semibold text-[#111827]">
                Kelengkapan Profil Brand Aktif
              </p>
              <span className="font-mono text-[12px] tabular-nums text-[#374151]">
                {brandReadinessDone}/{brandChecklist.length}
              </span>
            </div>
            <ul className="space-y-1.5 text-[12px]">
              {brandChecklist.map((item) => (
                <li key={item.label} className="flex items-center gap-2 text-[#4B5563]">
                  {item.ok ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                  )}
                  <span className={item.ok ? 'text-[#374151]' : 'text-[#92400E] font-medium'}>
                    {item.label}
                  </span>
                </li>
              ))}
            </ul>
            {brandReadinessDone < brandChecklist.length ? (
              <button
                type="button"
                onClick={() => onNavigate('brands')}
                className="text-[12px] font-medium text-[#D94826] hover:underline"
              >
                Lengkapi di Brand Profiles →
              </button>
            ) : null}
          </div>

          {/* Insight 2: Storage cleanup opportunity */}
          <div className="p-5 space-y-1.5">
            <p className="text-[13px] font-semibold text-[#111827]">
              Efisiensi Penyimpanan Lokal
            </p>
            {archivedVoCleanupCount > 0 ? (
              <p className="text-[12.5px] text-[#4B5563] leading-relaxed">
                Terdapat <strong className="font-mono tabular-nums text-[#111827]">{archivedVoCleanupCount}</strong> file voiceover pada proyek di Arsip. Jika sudah tayang di Instagram, tandai sebagai <strong>Publish</strong> agar hanya data teksnya yang disimpan dan file beratnya dibersihkan.
              </p>
            ) : (
              <p className="text-[12.5px] text-[#4B5563] leading-relaxed">
                Penyimpanan bersih. Total aset aktif saat ini <span className="font-mono tabular-nums font-medium text-[#111827]">{formatBytes(totalAssetBytes)}</span>
                {cleanedFilesTotal > 0 ? ` dan ${formatBytes(cleanedBytesTotal)} sudah dihemat dari konten yang telah publish.` : '.'}
              </p>
            )}
          </div>

          {/* Insight 3: Rolling API Pool performance */}
          <div className="p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-[13px] font-semibold text-[#111827] flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#374151]" />
                Kinerja Pool API Rolling
              </p>
              <button
                type="button"
                onClick={() => onNavigate('api-settings')}
                className="text-[12px] font-medium text-[#D94826] hover:underline"
              >
                Kelola
              </button>
            </div>
            {apiLoaded ? (
              <div className="grid grid-cols-3 gap-3 text-[12px] pt-1">
                <div>
                  <p className="text-[#6B7280]">API Aktif</p>
                  <p className="font-mono font-semibold tabular-nums text-[#111827] mt-0.5">
                    {apiStats.activeKeysCount}/{apiStats.totalKeysCount}
                  </p>
                </div>
                <div>
                  <p className="text-[#6B7280]">Keberhasilan</p>
                  <p className="font-mono font-semibold tabular-nums text-[#111827] mt-0.5">
                    {apiStats.totalRequests > 0 ? `${apiStats.successRate}%` : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[#6B7280]">Failover</p>
                  <p className="font-mono font-semibold tabular-nums text-[#111827] mt-0.5">
                    {apiStats.failoverCount}x
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-[12px] text-[#6B7280]">Memuat statistik API...</p>
            )}
            {apiStats.totalRequests > 0 ? (
              <p className="text-[11.5px] text-[#6B7280] font-mono tabular-nums">
                {apiStats.totalRequests} request tercatat · rata-rata latensi {apiStats.avgLatencyMs}ms
              </p>
            ) : null}
          </div>
        </section>

        {/* Recent Activity & Quick Actions */}
        <section className="xl:col-span-7 bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[17px] font-semibold text-[#111827]">
                Aktivitas Konten Terbaru
              </h2>
              <p className="text-[12px] text-[#6B7280] mt-0.5">
                Lompat cepat ke storyboard, hasil riset, atau riwayat konten yang sudah publish.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F3F4F6] rounded-lg">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'active', label: 'Proyek' },
                  { id: 'published', label: 'Publish' },
                  { id: 'research', label: 'Riset' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActivityFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium transition-colors whitespace-nowrap ${
                    activityFilter === tab.id
                      ? 'bg-white text-[#111827] shadow-xs'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {activityFeed.length === 0 ? (
            <div className="px-5 py-10 text-center space-y-2">
              <p className="text-[13px] text-[#6B7280]">
                Belum ada aktivitas untuk filter ini.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('research')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] px-3.5 py-2 text-[12px] font-medium text-[#111827] hover:bg-[#F9FAFB]"
              >
                Mulai Riset Ide
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#E5E7EB]">
              {activityFeed.map((item) => (
                <li
                  key={item.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[#FAFAFB]"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-[13.5px] font-semibold text-[#111827] truncate">
                      {item.title}
                    </p>
                    <p className="text-[12px] text-[#6B7280] truncate">{item.meta}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[11.5px] font-mono tabular-nums text-[#6B7280] hidden sm:inline">
                      {new Date(item.timestamp).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={item.onAction}
                      className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[12px] font-medium text-[#111827] hover:border-[#D94826] hover:text-[#B9381B] whitespace-nowrap"
                    >
                      {item.actionLabel}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {/* Bottom Quick Navigation Bar */}
          <div className="px-5 py-3.5 border-t border-[#E5E7EB] bg-[#F9FAFB] flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <span className="text-[#6B7280] font-medium">Akses cepat:</span>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('storyboard')}
                className="inline-flex items-center gap-1 font-medium text-[#374151] hover:text-[#D94826]"
              >
                <Layers className="w-3.5 h-3.5" />
                Storyboard
              </button>
              <button
                type="button"
                onClick={() => onNavigate('remotion')}
                className="inline-flex items-center gap-1 font-medium text-[#374151] hover:text-[#D94826]"
              >
                <Film className="w-3.5 h-3.5" />
                Remotion Studio
              </button>
              <button
                type="button"
                onClick={() => onNavigate('assets')}
                className="inline-flex items-center gap-1 font-medium text-[#374151] hover:text-[#D94826]"
              >
                <HardDrive className="w-3.5 h-3.5" />
                Aset Lokal
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
