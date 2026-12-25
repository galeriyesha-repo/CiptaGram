import React, { useEffect, useState } from 'react';
import { ArrowLeft, Film, Loader2, RefreshCw, X } from 'lucide-react';
import type { SceneVisualMode, StoryboardProject, VideoOutputStyle } from '../types';
import { api } from '../lib/api';

interface VideoStyleModalProps {
  open: boolean;
  storyboard: StoryboardProject | null;
  initialStyle?: VideoOutputStyle;
  onClose: () => void;
  onConfirm: (style: VideoOutputStyle, updatedStoryboard?: StoryboardProject) => void;
  onRefreshApiSummary?: () => void;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}

const STYLE_OPTIONS: Array<{
  id: VideoOutputStyle;
  title: string;
  description: string;
  pacing: string;
  visualRule: string;
}> = [
  {
    id: 'Motion Graphic',
    title: 'Motion Graphic',
    description: 'Tipografi kinetik dominan, layout geometris, grid bergerak, dan aksen blok warna brand.',
    pacing: 'Dinamis & Tajam',
    visualRule: 'Mayoritas tanpa gambar (grafik & teks kinetik)',
  },
  {
    id: 'Animation',
    title: 'Animation',
    description: 'Visual berlapis dengan orba vektor melayang, ring berputar, elastic scale, dan ritme bercerita.',
    pacing: 'Ekspresif & Halus',
    visualRule: 'Mayoritas tanpa gambar (animasi vektor & shape)',
  },
  {
    id: 'Education Motion',
    title: 'Education Motion',
    description: 'Kartu edukasi kontras tinggi, penomoran langkah besar, stat bars, dan pacing nyaman dibaca.',
    pacing: 'Terstruktur & Jelas',
    visualRule: 'Dominan kartu edukasi, sedikit foto contoh',
  },
  {
    id: 'Promo Video',
    title: 'Promo Video',
    description: 'Transisi cepat, diagonal ribbon, penekanan penawaran & CTA tegas di akhir.',
    pacing: 'Cepat & Enerjik',
    visualRule: 'Kombinasi foto produk & slide penawaran kinetik',
  },
  {
    id: 'Image Motion',
    title: 'Image Motion',
    description: 'Menonjolkan fotografi brand penuh layar dengan gerak Ken Burns lembut dan nuansa editorial.',
    pacing: 'Tenang & Sinematik',
    visualRule: 'Fokus foto brand dengan gerak kamera halus',
  },
];

const VISUAL_MODE_LABELS: Record<SceneVisualMode, string> = {
  'motion-kinetic': 'Motion Kinetik',
  'animation-vector': 'Animasi Vektor',
  'education-card': 'Kartu Edukasi',
  'promo-highlight': 'Promo Highlight',
  'split-media': 'Split Foto + Panel',
  'image-backdrop': 'Foto Penuh',
};

export const VideoStyleModal: React.FC<VideoStyleModalProps> = ({
  open,
  storyboard,
  initialStyle = 'Motion Graphic',
  onClose,
  onConfirm,
  onRefreshApiSummary,
  onNotify,
}) => {
  const [step, setStep] = useState<'pick' | 'review'>('pick');
  const [selected, setSelected] = useState<VideoOutputStyle>(initialStyle);
  const [generatingScript, setGeneratingScript] = useState(false);
  const [draftSb, setDraftSb] = useState<StoryboardProject | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);

  useEffect(() => {
    if (open) {
      setStep('pick');
      setSelected(initialStyle);
      setDraftSb(null);
      setGeneratingScript(false);
    }
  }, [open, initialStyle]);

  if (!open || !storyboard) return null;

  const handleGenerateScript = async (styleToGen: VideoOutputStyle = selected) => {
    setGeneratingScript(true);
    try {
      const res = await api.generateRemotionScript(storyboard.id, styleToGen);
      setDraftSb(res.storyboard);
      setStep('review');
      onRefreshApiSummary?.();
      onNotify?.(`Skrip & arahan scene "${styleToGen}" siap ditinjau (${res.usedKeyName}).`);
    } catch (err) {
      onRefreshApiSummary?.();
      onNotify?.(
        err instanceof Error ? err.message : 'Gagal menyusun skrip arahan video.',
        'error'
      );
    } finally {
      setGeneratingScript(false);
    }
  };

  const handlePatchScene = (
    idx: number,
    patch: { visualMode?: SceneVisualMode; useImage?: boolean }
  ) => {
    setDraftSb((prev) => {
      if (!prev) return prev;
      const nextScenes = prev.scenes.map((sc, i) => (i === idx ? { ...sc, ...patch } : sc));
      return { ...prev, scenes: nextScenes };
    });
  };

  const handleOpenStudio = async () => {
    if (!draftSb) {
      onConfirm(selected);
      return;
    }
    setSavingDraft(true);
    try {
      const saved = await api.updateStoryboard(draftSb.id, draftSb);
      onConfirm(selected, saved);
    } catch {
      onConfirm(selected, draftSb);
    } finally {
      setSavingDraft(false);
    }
  };

  const graphicCount = draftSb
    ? draftSb.scenes.filter((s) => s.useImage === false).length
    : 0;
  const imageCount = draftSb ? draftSb.scenes.length - graphicCount : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#111827]/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="video-style-modal-title"
      onClick={onClose}
    >
      <div
        className={`w-full ${step === 'review' ? 'max-w-3xl' : 'max-w-xl'} bg-white border border-[#E5E7EB] rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[88vh]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-start justify-between gap-4 shrink-0">
          <div>
            <p className="text-[12px] text-[#6B7280] font-medium">
              {step === 'pick' ? 'Langkah 1 dari 2' : 'Langkah 2 dari 2'} · {storyboard.title}
            </p>
            <h2
              id="video-style-modal-title"
              className="font-display text-[20px] font-bold text-[#111827] mt-0.5"
            >
              {step === 'pick'
                ? 'Pilih Jenis Video yang Ingin Dibuat'
                : `Skrip & Arahan Scene · ${selected}`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#6B7280] hover:text-[#111827] rounded-lg"
            aria-label="Tutup dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {step === 'pick' ? (
          <>
            <div className="p-5 space-y-2.5 overflow-y-auto flex-1">
              {STYLE_OPTIONS.map((opt) => {
                const active = selected === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelected(opt.id)}
                    className={`w-full text-left rounded-lg border px-4 py-3.5 transition-colors ${
                      active
                        ? 'border-[#D94826] bg-[#FEF2EE]'
                        : 'border-[#E5E7EB] bg-white hover:border-[#D1D5DB]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-semibold text-[#111827]">{opt.title}</span>
                      <span className="text-[11.5px] font-medium text-[#6B7280]">{opt.pacing}</span>
                    </div>
                    <p className="text-[12.5px] text-[#4B5563] mt-1 leading-relaxed">
                      {opt.description}
                    </p>
                    <p className="text-[11.5px] font-medium text-[#B9381B] mt-1.5">
                      Komposisi: {opt.visualRule}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="px-6 py-4 border-t border-[#E5E7EB] bg-[#F9FAFB] flex items-center justify-between gap-2.5 shrink-0">
              <p className="text-[11.5px] text-[#6B7280] hidden sm:block">
                AI menyusun skrip arah animasi & mode visual tiap scene dulu sebelum masuk Remotion.
              </p>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-[13px] font-medium text-[#374151] hover:bg-[#F3F4F6]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={generatingScript}
                  onClick={() => void handleGenerateScript(selected)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#D94826] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#B9381B] disabled:opacity-60"
                >
                  {generatingScript ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Film className="w-4 h-4" />
                  )}
                  {generatingScript ? 'Menyusun Skrip AI...' : 'Buat Skrip Arahan AI'}
                </button>
              </div>
            </div>
          </>
        ) : draftSb ? (
          <>
            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-4 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[12px] font-semibold text-[#111827]">
                    Arahan Sutradara ({selected})
                  </p>
                  <p className="text-[11.5px] font-mono tabular-nums text-[#4B5563]">
                    {graphicCount} scene grafik/motion · {imageCount} scene foto
                  </p>
                </div>
                <p className="text-[12.5px] text-[#374151] leading-relaxed">
                  {draftSb.remotionConfig.videoScriptSummary}
                </p>
              </div>

              <div className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] rounded-lg overflow-hidden">
                {draftSb.scenes.map((sc, idx) => (
                  <div key={sc.id} className="p-3.5 bg-white space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-[#111827] truncate">
                          <span className="font-mono text-[#6B7280] mr-1.5">
                            {String(sc.sceneNumber).padStart(2, '0')}
                          </span>
                          {sc.headline || sc.title}
                        </p>
                        {sc.motionCue ? (
                          <p className="text-[11.5px] text-[#D94826] mt-0.5">{sc.motionCue}</p>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          value={sc.visualMode || 'image-backdrop'}
                          onChange={(e) => {
                            const nextMode = e.target.value as SceneVisualMode;
                            const autoImg =
                              nextMode === 'image-backdrop' ||
                              nextMode === 'split-media' ||
                              nextMode === 'promo-highlight';
                            handlePatchScene(idx, { visualMode: nextMode, useImage: autoImg });
                          }}
                          className="rounded-md border border-[#E5E7EB] bg-white px-2 py-1 text-[12px] text-[#111827]"
                        >
                          {Object.entries(VISUAL_MODE_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                        <label className="inline-flex items-center gap-1.5 text-[11.5px] text-[#374151] cursor-pointer whitespace-nowrap">
                          <input
                            type="checkbox"
                            checked={sc.useImage !== false}
                            onChange={(e) => handlePatchScene(idx, { useImage: e.target.checked })}
                            className="accent-[#D94826]"
                          />
                          <span>Pakai Foto</span>
                        </label>
                      </div>
                    </div>
                    {sc.scriptNote ? (
                      <p className="text-[12px] text-[#4B5563] leading-snug">{sc.scriptNote}</p>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[#E5E7EB] bg-[#F9FAFB] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStep('pick')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[12.5px] font-medium text-[#374151] hover:bg-[#F3F4F6]"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Ganti Jenis
                </button>
                <button
                  type="button"
                  disabled={generatingScript}
                  onClick={() => void handleGenerateScript(selected)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[12.5px] font-medium text-[#374151] hover:bg-[#F3F4F6] disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${generatingScript ? 'animate-spin' : ''}`} />
                  Susun Ulang
                </button>
              </div>
              <button
                type="button"
                disabled={savingDraft || generatingScript}
                onClick={() => void handleOpenStudio()}
                className="inline-flex items-center gap-2 rounded-lg bg-[#D94826] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#B9381B] disabled:opacity-60"
              >
                {savingDraft ? <Loader2 className="w-4 h-4 animate-spin" /> : <Film className="w-4 h-4" />}
                Buka Remotion Studio & Kode TSX
              </button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
};
