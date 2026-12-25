import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ExternalLink,
  Globe,
  Loader2,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  BrandProfile,
  ContentIdea,
  PublishedContentRecord,
  ResearchSession,
  StoryboardProject,
} from '../types';
import { api } from '../lib/api';

interface Stage2ResearchProps {
  activeBrand: BrandProfile | null;
  sessions: ResearchSession[];
  storyboards: StoryboardProject[];
  publishedRecords: PublishedContentRecord[];
  prefillTopic?: string | null;
  onPrefillConsumed?: () => void;
  onSessionCreated: (session: ResearchSession) => void;
  onSessionDeleted: (id: string) => void;
  onSelectIdeaForStoryboard: (idea: ContentIdea) => void;
  onOpenExistingStoryboard: (storyboardId: string) => void;
  onRefreshApiSummary: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const Stage2Research: React.FC<Stage2ResearchProps> = ({
  activeBrand,
  sessions,
  storyboards,
  publishedRecords,
  prefillTopic,
  onPrefillConsumed,
  onSessionCreated,
  onSessionDeleted,
  onSelectIdeaForStoryboard,
  onOpenExistingStoryboard,
  onRefreshApiSummary,
  onNotify,
}) => {
  const [mode, setMode] = useState<'auto' | 'custom'>('auto');
  const [topicPrompt, setTopicPrompt] = useState('');
  const [ideaCount, setIdeaCount] = useState<2 | 5 | 10 | 15>(5);
  const [loading, setLoading] = useState(false);
  const [confirmRegenIdeaId, setConfirmRegenIdeaId] = useState<string | null>(null);

  useEffect(() => {
    if (prefillTopic) {
      setMode('custom');
      setTopicPrompt(prefillTopic);
      onPrefillConsumed?.();
    }
  }, [prefillTopic, onPrefillConsumed]);

  const brandSessions = sessions.filter((s) => !activeBrand || s.brandId === activeBrand.id);
  const brandIdeasCount = brandSessions.reduce((acc, s) => acc + s.ideas.length, 0);
  const brandStoryboardsCount = storyboards.filter((s) => !activeBrand || s.brandId === activeBrand.id).length;
  const brandPublishedCount = publishedRecords.filter((p) => !activeBrand || p.brandId === activeBrand.id).length;
  const [selectedSessionId, setSelectedSessionId] = useState<string>(brandSessions[0]?.id ?? '');

  const currentSession =
    brandSessions.find((s) => s.id === selectedSessionId) ?? brandSessions[0] ?? null;

  const handleRunResearch = async () => {
    if (!activeBrand) {
      onNotify('Pilih atau buat brand terlebih dahulu di Tahap 1.', 'error');
      return;
    }
    if (mode === 'custom' && !topicPrompt.trim()) {
      onNotify('Masukkan topik atau pertanyaan riset terlebih dahulu.', 'error');
      return;
    }

    setLoading(true);
    try {
      const session = await api.runResearch({
        brandId: activeBrand.id,
        mode,
        topicPrompt: mode === 'custom' ? topicPrompt.trim() : undefined,
        ideaCount,
      });
      onSessionCreated(session);
      setSelectedSessionId(session.id);
      onRefreshApiSummary();
      onNotify(
        `Riset selesai! ${session.ideas.length} ide berhasil dibuat (${session.usedApiKeyName || 'rolling API'}).`
      );
    } catch (err) {
      onRefreshApiSummary();
      onNotify(err instanceof Error ? err.message : 'Gagal menjalankan riset pasar.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSession = async (id: string) => {
    try {
      await api.deleteResearch(id);
      onSessionDeleted(id);
      if (selectedSessionId === id) {
        const next = brandSessions.find((s) => s.id !== id);
        setSelectedSessionId(next?.id ?? '');
      }
      onNotify('Riwayat riset dihapus.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menghapus riwayat riset.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Heading */}
      <div>
        <p className="text-[12px] text-[#6B7280] font-medium">
          Tahap 2 · Penelusuran Google & Strategi AI
        </p>
        <h1 className="font-display text-[28px] font-bold tracking-tight text-[#111827] mt-1">
          Riset Pasar & Ide Konten
        </h1>
        <p className="text-[13px] text-[#4B5563] mt-0.5 max-w-2xl">
          Memisahkan secara tegas fakta web terverifikasi dari interpretasi strategis AI, lalu menyusun pilihan ide konten sesuai DNA{' '}
          <span className="font-medium text-[#111827]">{activeBrand?.brandName ?? 'brand Anda'}</span>.
        </p>
      </div>

      {/* Research Composer */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Mode selector */}
          <div className="flex items-center gap-1 p-1 bg-[#F3F4F6] rounded-lg w-fit">
            <button
              type="button"
              onClick={() => setMode('auto')}
              className={`px-3.5 py-1.5 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                mode === 'auto'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Otomatis dari DNA Brand
            </button>
            <button
              type="button"
              onClick={() => setMode('custom')}
              className={`px-3.5 py-1.5 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                mode === 'custom'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Input Topik Manual
            </button>
          </div>

          {/* Count Selector */}
          <div className="flex items-center gap-2">
            <span className="text-[12px] text-[#6B7280] font-medium whitespace-nowrap">Jumlah ide:</span>
            <div className="flex items-center gap-1 p-1 bg-[#F3F4F6] rounded-lg">
              {([2, 5, 10, 15] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => setIdeaCount(cnt)}
                  className={`px-3 py-1 rounded-md text-[13px] font-mono tabular-nums font-medium transition-colors ${
                    ideaCount === cnt
                      ? 'bg-white text-[#111827] shadow-xs'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {cnt}
                </button>
              ))}
            </div>
          </div>
        </div>

        {mode === 'custom' ? (
          <div>
            <label className="block text-[12px] font-medium text-[#374151] mb-1.5">
              Topik, Kampanye, atau Pertanyaan Riset
            </label>
            <input
              type="text"
              value={topicPrompt}
              onChange={(e) => setTopicPrompt(e.target.value)}
              placeholder="Contoh: Tren kopi susu gula aren sehat untuk pekerja kantoran Jakarta di 2026"
              className="w-full rounded-lg border border-[#E5E7EB] px-3.5 py-2.5 text-[14px] text-[#111827] placeholder:text-[#9CA3AF]"
            />
          </div>
        ) : (
          <p className="text-[13px] text-[#4B5563] bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-4 py-3">
            Sistem akan menelusuri tren web terbaru seputar industri{' '}
            <span className="font-medium text-[#111827]">{activeBrand?.industry || 'bisnis Anda'}</span>, niche{' '}
            <span className="font-medium text-[#111827]">{activeBrand?.niche || 'Anda'}</span>, dan pain points audiens di{' '}
            <span className="font-medium text-[#111827]">{activeBrand?.geographicLocation || 'Indonesia'}</span>.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="space-y-0.5 text-[12px] text-[#6B7280]">
            <p>
              Cek database anti-duplikat aktif:{' '}
              <span className="font-mono tabular-nums font-medium text-[#111827]">{brandIdeasCount}</span> ide riset ·{' '}
              <span className="font-mono tabular-nums font-medium text-[#111827]">{brandStoryboardsCount}</span> storyboard ·{' '}
              <span className="font-mono tabular-nums font-medium text-[#111827]">{brandPublishedCount}</span> sudah publish akan dihindari.
            </p>
            <p>
              Menggunakan 2 request berurutan pada pool API rolling (1x penelusuran web + 1x sintesis ide).
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunResearch}
            disabled={loading || !activeBrand}
            className="inline-flex items-center gap-2 rounded-lg bg-[#D94826] px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-[#B9381B] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            {loading ? 'Menelusuri & menyusun ide...' : `Riset & Generasi ${ideaCount} Ide`}
          </button>
        </div>
      </div>

      {/* History Selector */}
      {brandSessions.length > 0 ? (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-[12px] text-[#6B7280] shrink-0">Sesi riset:</span>
          {brandSessions.map((sess) => {
            const active = currentSession?.id === sess.id;
            return (
              <button
                key={sess.id}
                type="button"
                onClick={() => setSelectedSessionId(sess.id)}
                className={`px-3 py-1.5 rounded-lg border text-[12px] transition-colors whitespace-nowrap shrink-0 max-w-[260px] truncate ${
                  active
                    ? 'bg-white border-[#D94826] text-[#111827] font-semibold'
                    : 'bg-white border-[#E5E7EB] text-[#4B5563] hover:border-[#D1D5DB]'
                }`}
              >
                {sess.ideas.length} Ide · {sess.topicPrompt.slice(0, 32)}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Active Session Results */}
      {currentSession ? (
        <div className="space-y-6">
          {/* Separated Verified Web Facts vs AI Strategic Interpretation */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
            {/* Left: Verified Web Facts */}
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E5E7EB]">
                <h2 className="font-display text-[17px] font-semibold text-[#111827] flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#0F766E]" />
                  Fakta Web Terverifikasi
                </h2>
                <span className="text-[12px] font-mono tabular-nums text-[#6B7280]">
                  {currentSession.verifiedFacts.length} sumber
                </span>
              </div>
              <ul className="divide-y divide-[#F3F4F6] mt-2 flex-1">
                {currentSession.verifiedFacts.map((fact, idx) => (
                  <li key={idx} className="py-3 space-y-1">
                    <p className="text-[13px] text-[#111827] leading-relaxed">{fact.fact}</p>
                    <a
                      href={fact.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[12px] text-[#0F766E] hover:underline"
                    >
                      <span className="truncate max-w-[360px]">{fact.sourceTitle}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* Right: AI Strategic Interpretation */}
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E5E7EB]">
                  <h2 className="font-display text-[17px] font-semibold text-[#111827]">
                    Interpretasi Strategis AI
                  </h2>
                  <button
                    type="button"
                    onClick={() => handleDeleteSession(currentSession.id)}
                    className="p-1 text-[#6B7280] hover:text-[#B91C1C]"
                    aria-label="Hapus sesi riset"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-[13.5px] text-[#374151] leading-relaxed mt-3 whitespace-pre-line">
                  {currentSession.aiInterpretation}
                </p>
              </div>
              <div className="pt-4 mt-4 border-t border-[#F3F4F6] text-[12px] text-[#6B7280] flex flex-wrap items-center justify-between gap-2">
                <span>
                  {new Date(currentSession.createdAt).toLocaleString('id-ID', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </span>
                {currentSession.usedApiKeyName ? (
                  <span className="font-mono text-[11px]">{currentSession.usedApiKeyName}</span>
                ) : null}
              </div>
            </div>
          </div>

          {/* Ideas Table / List */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
              <div>
                <h2 className="font-display text-[18px] font-semibold text-[#111827]">
                  Daftar Ide Konten ({currentSession.ideas.length})
                </h2>
                <p className="text-[12px] text-[#6B7280] mt-0.5">
                  Pilih salah satu ide untuk langsung menghasilkan storyboard minimal 10 scene di Tahap 3.
                  {currentSession.antiDuplicateChecked && currentSession.antiDuplicateChecked.avoidedCount > 0 ? (
                    <span className="ml-1.5 font-mono tabular-nums text-[#0F766E]">
                      · Anti-duplikat mengecek {currentSession.antiDuplicateChecked.avoidedCount} konten sebelumnya.
                    </span>
                  ) : null}
                </p>
              </div>
            </div>

            <div className="divide-y divide-[#E5E7EB]">
              {currentSession.ideas.map((idea, index) => {
                const existingSb = storyboards.find((s) => s.ideaId === idea.id);
                const publishedRec = publishedRecords.find((p) => p.ideaId === idea.id);
                const confirmingRegen = confirmRegenIdeaId === idea.id;

                return (
                  <div
                    key={idea.id}
                    className="p-5 hover:bg-[#FAFAFB] transition-colors flex flex-col gap-3"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#6B7280]">
                          <span className="font-mono tabular-nums font-medium text-[#111827]">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[#D94826]">{idea.format}</span>
                          <span aria-hidden="true">·</span>
                          <span>{idea.pillar}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{idea.estimatedScenes} scene</span>
                          {publishedRec ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-[#0F766E]">
                                Sudah Publish (data tersimpan)
                              </span>
                            </>
                          ) : existingSb ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-[#15803D]">
                                Storyboard tersedia ({existingSb.scenes.length} scene{existingSb.archived ? ', diarsipkan' : ''})
                              </span>
                            </>
                          ) : null}
                        </div>
                        <h3 className="font-display text-[17px] font-semibold text-[#111827]">
                          {idea.title}
                        </h3>
                        <p className="text-[13px] text-[#374151]">
                          <span className="font-medium text-[#111827]">Hook:</span> “{idea.hook}”
                        </p>
                        <p className="text-[12.5px] text-[#4B5563] leading-relaxed">
                          {idea.strategicAngle} — {idea.rationale}
                        </p>
                        <p className="text-[12px] text-[#6B7280]">
                          Emosi target: {idea.targetEmotion} · CTA: {idea.ctaDirection}
                        </p>
                      </div>

                      {existingSb ? (
                        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start lg:self-center">
                          <button
                            type="button"
                            onClick={() => onOpenExistingStoryboard(existingSb.id)}
                            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#111827] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#1F2937] transition-colors whitespace-nowrap shrink-0"
                          >
                            <span>Buka Storyboard</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRegenIdeaId(confirmingRegen ? null : idea.id)}
                            className="inline-flex items-center justify-center rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[12px] font-medium text-[#4B5563] hover:text-[#111827] hover:border-[#D1D5DB] transition-colors whitespace-nowrap shrink-0"
                          >
                            Buat Ulang
                          </button>
                        </div>
                      ) : publishedRec ? (
                        <button
                          type="button"
                          onClick={() => setConfirmRegenIdeaId(confirmingRegen ? null : idea.id)}
                          className="inline-flex items-center justify-center rounded-lg border border-[#99F6E4] bg-[#F0FDFA] px-3.5 py-2 text-[12px] font-medium text-[#0F766E] hover:bg-[#CCFBF1] transition-colors whitespace-nowrap shrink-0 self-start lg:self-center"
                        >
                          Sudah Publish · Buat Ulang
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectIdeaForStoryboard(idea)}
                          className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-[13px] font-semibold text-[#111827] hover:border-[#D94826] hover:text-[#B9381B] transition-colors whitespace-nowrap shrink-0 self-start lg:self-center"
                        >
                          <span>Buat Storyboard</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {confirmingRegen && (existingSb || publishedRec) ? (
                      <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <p className="text-[12.5px] text-[#92400E]">
                          {publishedRec
                            ? `Ide ini sudah pernah dipublish (“${publishedRec.title}”). Membuat ulang akan memakai 1 request API baru.`
                            : `Ide ini sudah memiliki storyboard “${existingSb?.title}”. Membuat ulang akan memakai 1 request API baru.`}
                        </p>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmRegenIdeaId(null)}
                            className="rounded-md border border-[#FCD34D] bg-white px-3 py-1.5 text-[12px] font-medium text-[#92400E]"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmRegenIdeaId(null);
                              onSelectIdeaForStoryboard(idea);
                            }}
                            className="rounded-md bg-[#B45309] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#92400E]"
                          >
                            Ya, Buat Ulang
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-10 text-center">
          <p className="text-[14px] font-medium text-[#111827]">
            Belum ada hasil riset untuk brand ini
          </p>
          <p className="text-[13px] text-[#6B7280] mt-1">
            Tekan tombol “Riset & Generasi Ide” di atas untuk mulai menarik fakta web terverifikasi dan menyusun ide konten.
          </p>
        </div>
      )}
    </div>
  );
};
