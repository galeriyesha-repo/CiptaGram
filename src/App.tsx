import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Loader2, X } from 'lucide-react';
import type {
  AppView,
  AspectRatio,
  BrandProfile,
  ContentFormat,
  ContentIdea,
  LocalAsset,
  PublishedContentRecord,
  RenderQueueJob,
  ResearchSession,
  StoryboardProject,
  VideoOutputStyle,
} from './types';
import { api } from './lib/api';
import { applyBrandFonts } from './lib/brandFonts';
import { MobileMenuButton, Sidebar } from './components/Sidebar';
import { Stage1Brand } from './components/Stage1Brand';
import { Stage2Research } from './components/Stage2Research';
import { Stage3Storyboard } from './components/Stage3Storyboard';
import { Stage4FlowEditor } from './components/Stage4FlowEditor';
import { Stage5Remotion } from './components/Stage5Remotion';
import { LocalAssetsView } from './components/LocalAssetsView';
import { ApiSettingsView } from './components/ApiSettingsView';
import { DashboardView } from './components/DashboardView';
import { VideoStyleModal } from './components/VideoStyleModal';
import { OfflineIndicator } from './components/PWAControls';

const VIEW_LABELS: Record<AppView, string> = {
  dashboard: 'Dashboard & Analisa',
  brands: '01. Brand Profiles',
  research: '02. Riset & Ide',
  storyboard: '03. Storyboard',
  flow: '04. Flow & Editor',
  remotion: '05. Remotion Studio',
  assets: 'Aset Lokal',
  'api-settings': 'Pengaturan API',
};

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const [brands, setBrands] = useState<BrandProfile[]>([]);
  const [activeBrandId, setActiveBrandId] = useState<string>('');
  const [assets, setAssets] = useState<LocalAsset[]>([]);
  const [researchSessions, setResearchSessions] = useState<ResearchSession[]>([]);
  const [storyboards, setStoryboards] = useState<StoryboardProject[]>([]);
  const [publishedRecords, setPublishedRecords] = useState<PublishedContentRecord[]>([]);
  const [activeStoryboardId, setActiveStoryboardId] = useState<string>('');
  const [renderQueue, setRenderQueue] = useState<RenderQueueJob[]>([]);
  const [apiSummary, setApiSummary] = useState({
    totalKeys: 0,
    activeKeys: 0,
    currentIndex: 0,
    nextKeyName: null as string | null,
    hasEnvKey: false,
  });

  const [generatingStoryboard, setGeneratingStoryboard] = useState(false);
  const [videoStyleModalOpen, setVideoStyleModalOpen] = useState(false);
  const [pendingAutoGenStyle, setPendingAutoGenStyle] = useState<VideoOutputStyle | null>(null);
  const [prefillResearchTopic, setPrefillResearchTopic] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const notify = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  }, []);

  const loadWorkspace = useCallback(async () => {
    try {
      const data = await api.getWorkspace();
      setBrands(data.brands);
      setAssets(data.assets);
      setResearchSessions(data.researchSessions);
      setStoryboards(data.storyboards);
      setPublishedRecords(data.publishedRecords ?? []);
      setRenderQueue(data.renderQueue);
      setApiSummary(data.apiPoolSummary);
      setActiveBrandId((prev) => {
        if (prev && data.brands.some((b) => b.id === prev)) return prev;
        return data.brands[0]?.id ?? '';
      });
      setActiveStoryboardId((prev) => {
        if (prev && data.storyboards.some((s) => s.id === prev)) return prev;
        return data.storyboards[0]?.id ?? '';
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memuat data lokal.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  const refreshApiSummary = useCallback(async () => {
    try {
      const res = await api.getApiSettings();
      setApiSummary({
        totalKeys: res.keys.length,
        activeKeys: res.activeCount,
        currentIndex: res.currentIndex,
        nextKeyName: res.nextKeyName,
        hasEnvKey: res.hasEnvKey,
      });
    } catch {
      // silent refresh
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const activeBrand = brands.find((b) => b.id === activeBrandId) ?? brands[0] ?? null;
  const brandStoryboards = storyboards.filter((s) => !activeBrand || s.brandId === activeBrand.id);
  const activeStoryboard =
    brandStoryboards.find((s) => s.id === activeStoryboardId) ??
    brandStoryboards.find((s) => !s.archived) ??
    brandStoryboards[0] ??
    null;

  // Apply active brand fonts dynamically across the entire app, live preview & Remotion Studio
  useEffect(() => {
    applyBrandFonts(activeBrand);
  }, [activeBrand?.id, activeBrand?.primaryFont, activeBrand?.secondaryFont, activeBrand?.supportFont]);

  const handleConfirmVideoStyle = (
    style: VideoOutputStyle,
    updatedStoryboard?: StoryboardProject
  ) => {
    setVideoStyleModalOpen(false);
    if (updatedStoryboard) {
      setStoryboards((prev) =>
        prev.map((item) => (item.id === updatedStoryboard.id ? updatedStoryboard : item))
      );
    } else if (activeStoryboard) {
      setStoryboards((prev) =>
        prev.map((item) =>
          item.id === activeStoryboard.id
            ? {
                ...item,
                remotionConfig: {
                  ...item.remotionConfig,
                  outputStyle: style,
                },
              }
            : item
        )
      );
    }
    setPendingAutoGenStyle(style);
    setActiveView('remotion');
  };

  const handleSelectIdeaForStoryboard = async (idea: ContentIdea) => {
    if (!activeBrand) return;
    setActiveView('storyboard');
    setGeneratingStoryboard(true);
    try {
      const res = await api.generateStoryboard({
        brandId: activeBrand.id,
        idea,
        sceneCount: Math.max(10, idea.estimatedScenes || 10),
        format: idea.format,
      });
      setStoryboards((prev) => [res.storyboard, ...prev]);
      setActiveStoryboardId(res.storyboard.id);
      refreshApiSummary();
      notify(`Storyboard "${res.storyboard.title}" (${res.storyboard.scenes.length} scene) selesai (${res.usedKeyName}).`);
    } catch (err) {
      refreshApiSummary();
      notify(err instanceof Error ? err.message : 'Gagal membuat storyboard.', 'error');
    } finally {
      setGeneratingStoryboard(false);
    }
  };

  const handleGenerateCustomStoryboard = async (payload: {
    customTitle: string;
    format: ContentFormat;
    sceneCount: number;
    aspectRatio: AspectRatio;
  }) => {
    if (!activeBrand) return;
    setGeneratingStoryboard(true);
    try {
      const res = await api.generateStoryboard({
        brandId: activeBrand.id,
        ...payload,
      });
      setStoryboards((prev) => [res.storyboard, ...prev]);
      setActiveStoryboardId(res.storyboard.id);
      refreshApiSummary();
      notify(`Storyboard ${res.storyboard.scenes.length} scene selesai (${res.usedKeyName}).`);
    } catch (err) {
      refreshApiSummary();
      notify(err instanceof Error ? err.message : 'Gagal membuat storyboard.', 'error');
    } finally {
      setGeneratingStoryboard(false);
    }
  };

  const activeQueueCount = renderQueue.filter((j) => j.status === 'queued' || j.status === 'rendering').length;

  return (
    <div className="min-h-screen flex bg-[#F6F7F8] text-[#111827]">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        brands={brands}
        activeBrandId={activeBrand?.id ?? ''}
        onSelectBrand={(id) => {
          setActiveBrandId(id);
          const firstSb = storyboards.find((s) => s.brandId === id);
          if (firstSb) setActiveStoryboardId(firstSb.id);
        }}
        apiNextKeyName={apiSummary.nextKeyName}
        activeApiCount={apiSummary.activeKeys}
        renderQueueCount={activeQueueCount}
        mobileOpen={mobileMenuOpen}
        onToggleMobile={setMobileMenuOpen}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Contextual Top Bar */}
        <header className="h-[60px] bg-white border-b border-[#E5E7EB] px-5 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <MobileMenuButton onClick={() => setMobileMenuOpen(true)} />
            <div className="flex items-center gap-2 text-[13px] min-w-0">
              <span className="text-[#6B7280] truncate hidden sm:inline">
                {activeBrand?.brandName ?? 'CiptaGram'}
              </span>
              <span className="text-[#D1D5DB] hidden sm:inline">/</span>
              <span className="font-semibold text-[#111827] whitespace-nowrap shrink-0">
                {VIEW_LABELS[activeView]}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveView('api-settings')}
            className="text-[12px] font-medium text-[#4B5563] hover:text-[#111827] whitespace-nowrap shrink-0"
          >
            API Aktif: <span className="font-mono tabular-nums font-semibold text-[#111827]">{apiSummary.activeKeys}</span>
          </button>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-5 lg:p-8 max-w-[1400px] w-full mx-auto">
          {loading ? (
            <div className="flex items-center justify-center py-24 text-[#6B7280] gap-2.5 text-[14px]">
              <Loader2 className="w-5 h-5 animate-spin text-[#D94826]" />
              Memuat workspace lokal CiptaGram...
            </div>
          ) : (
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              {activeView === 'dashboard' ? (
                <DashboardView
                  brands={brands}
                  activeBrand={activeBrand}
                  assets={assets}
                  researchSessions={researchSessions}
                  storyboards={storyboards}
                  publishedRecords={publishedRecords}
                  renderQueue={renderQueue}
                  onNavigate={setActiveView}
                  onOpenStoryboard={(id) => {
                    setActiveStoryboardId(id);
                    setActiveView('storyboard');
                  }}
                  onStartResearchForPillar={(pillarName) => {
                    setPrefillResearchTopic(
                      `Ide konten segar untuk pilar "${pillarName}" bagi ${activeBrand?.brandName ?? 'brand ini'}`
                    );
                    setActiveView('research');
                  }}
                />
              ) : null}

              {activeView === 'brands' ? (
                <Stage1Brand
                  brands={brands}
                  activeBrand={activeBrand}
                  assets={assets}
                  onBrandCreated={(b) => setBrands((prev) => [b, ...prev])}
                  onBrandUpdated={(b) =>
                    setBrands((prev) => prev.map((item) => (item.id === b.id ? b : item)))
                  }
                  onBrandDeleted={(id) => {
                    const next = brands.filter((b) => b.id !== id);
                    setBrands(next);
                    if (activeBrandId === id) setActiveBrandId(next[0]?.id ?? '');
                  }}
                  onAssetUploaded={(a) => setAssets((prev) => [a, ...prev])}
                  onSelectBrand={setActiveBrandId}
                  onNotify={notify}
                />
              ) : null}

              {activeView === 'research' ? (
                <Stage2Research
                  activeBrand={activeBrand}
                  sessions={researchSessions}
                  storyboards={storyboards}
                  publishedRecords={publishedRecords}
                  prefillTopic={prefillResearchTopic}
                  onPrefillConsumed={() => setPrefillResearchTopic(null)}
                  onSessionCreated={(sess) => setResearchSessions((prev) => [sess, ...prev])}
                  onSessionDeleted={(id) =>
                    setResearchSessions((prev) => prev.filter((s) => s.id !== id))
                  }
                  onSelectIdeaForStoryboard={handleSelectIdeaForStoryboard}
                  onOpenExistingStoryboard={(sbId) => {
                    setActiveStoryboardId(sbId);
                    setActiveView('storyboard');
                  }}
                  onRefreshApiSummary={refreshApiSummary}
                  onNotify={notify}
                />
              ) : null}

              {activeView === 'storyboard' ? (
                <Stage3Storyboard
                  activeBrand={activeBrand}
                  storyboards={storyboards}
                  publishedRecords={publishedRecords}
                  activeStoryboard={activeStoryboard}
                  isGenerating={generatingStoryboard}
                  onSelectStoryboard={setActiveStoryboardId}
                  onStoryboardCreated={(sb) => setStoryboards((prev) => [sb, ...prev])}
                  onStoryboardUpdated={(sb) =>
                    setStoryboards((prev) => prev.map((item) => (item.id === sb.id ? sb : item)))
                  }
                  onStoryboardDeleted={(id) => {
                    const next = storyboards.filter((s) => s.id !== id);
                    setStoryboards(next);
                    if (activeStoryboardId === id) setActiveStoryboardId(next[0]?.id ?? '');
                  }}
                  onStoryboardPublished={({ publishedRecord, removedStoryboardId, removedAssetIds }) => {
                    setPublishedRecords((prev) => [publishedRecord, ...prev]);
                    const nextStoryboards = storyboards.filter((s) => s.id !== removedStoryboardId);
                    setStoryboards(nextStoryboards);
                    if (removedAssetIds.length > 0) {
                      const removedSet = new Set(removedAssetIds);
                      setAssets((prev) => prev.filter((a) => !removedSet.has(a.id)));
                    }
                    setRenderQueue((prev) => prev.filter((j) => j.storyboardId !== removedStoryboardId));
                    if (activeStoryboardId === removedStoryboardId) {
                      const nextForBrand = nextStoryboards.find(
                        (s) => s.brandId === activeBrand?.id && !s.archived
                      );
                      setActiveStoryboardId(nextForBrand?.id ?? nextStoryboards[0]?.id ?? '');
                    }
                  }}
                  onPublishedDeleted={(id) =>
                    setPublishedRecords((prev) => prev.filter((p) => p.id !== id))
                  }
                  onGenerateCustom={handleGenerateCustomStoryboard}
                  onGoToFlowEditor={() => setActiveView('flow')}
                  onRequestCreateVideo={() => setVideoStyleModalOpen(true)}
                  onNotify={notify}
                />
              ) : null}

              {activeView === 'flow' ? (
                <Stage4FlowEditor
                  activeBrand={activeBrand}
                  storyboard={activeStoryboard}
                  assets={assets}
                  onStoryboardUpdated={(sb) =>
                    setStoryboards((prev) => prev.map((item) => (item.id === sb.id ? sb : item)))
                  }
                  onAssetUploaded={(a) => setAssets((prev) => [a, ...prev])}
                  onRefreshApiSummary={refreshApiSummary}
                  onRequestCreateVideo={() => setVideoStyleModalOpen(true)}
                  onNotify={notify}
                />
              ) : null}

              {activeView === 'remotion' ? (
                <Stage5Remotion
                  activeBrand={activeBrand}
                  storyboard={activeStoryboard}
                  assets={assets}
                  renderQueue={renderQueue}
                  onBrandUpdated={(b) =>
                    setBrands((prev) => prev.map((item) => (item.id === b.id ? b : item)))
                  }
                  onStoryboardUpdated={(sb) =>
                    setStoryboards((prev) => prev.map((item) => (item.id === sb.id ? sb : item)))
                  }
                  onAssetUploaded={(a) => setAssets((prev) => [a, ...prev])}
                  onQueueChanged={setRenderQueue}
                  onRefreshApiSummary={refreshApiSummary}
                  onNotify={notify}
                  pendingAutoGenStyle={pendingAutoGenStyle}
                  onAutoGenConsumed={() => setPendingAutoGenStyle(null)}
                />
              ) : null}

              {activeView === 'assets' ? (
                <LocalAssetsView
                  activeBrand={activeBrand}
                  assets={assets}
                  onAssetUploaded={(a) => setAssets((prev) => [a, ...prev])}
                  onAssetDeleted={(id) => setAssets((prev) => prev.filter((a) => a.id !== id))}
                  onNotify={notify}
                />
              ) : null}

              {activeView === 'api-settings' ? (
                <ApiSettingsView onPoolSummaryUpdated={setApiSummary} onNotify={notify} />
              ) : null}
            </motion.div>
          )}
        </main>
      </div>

      <VideoStyleModal
        open={videoStyleModalOpen && Boolean(activeStoryboard)}
        storyboard={activeStoryboard}
        initialStyle={activeStoryboard?.remotionConfig.outputStyle ?? 'Motion Graphic'}
        onClose={() => setVideoStyleModalOpen(false)}
        onConfirm={handleConfirmVideoStyle}
        onRefreshApiSummary={refreshApiSummary}
        onNotify={notify}
      />

      <OfflineIndicator />

      {/* Subtle Notification Toast */}
      {toast ? (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-md flex items-center gap-3 rounded-lg border px-4 py-3 text-[13px] font-medium shadow-lg ${
            toast.type === 'error'
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
              : 'bg-[#111827] border-[#1F2937] text-white'
          }`}
        >
          <span className="leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="opacity-70 hover:opacity-100 shrink-0"
            aria-label="Tutup notifikasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
