import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Download,
  Film,
  ImagePlus,
  Loader2,
  Plus,
  Save,
  Trash2,
  Wand2,
} from 'lucide-react';
import type {
  AspectRatio,
  BrandProfile,
  LocalAsset,
  StoryboardProject,
  StoryboardScene,
} from '../types';
import { api, fileToDataUrl } from '../lib/api';
import { triggerBlobDownload } from '../lib/remotionGenerator';

interface Stage4FlowEditorProps {
  activeBrand: BrandProfile | null;
  storyboard: StoryboardProject | null;
  assets: LocalAsset[];
  onStoryboardUpdated: (sb: StoryboardProject) => void;
  onAssetUploaded: (asset: LocalAsset) => void;
  onRefreshApiSummary: () => void;
  onRequestCreateVideo: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const Stage4FlowEditor: React.FC<Stage4FlowEditorProps> = ({
  activeBrand,
  storyboard,
  assets,
  onStoryboardUpdated,
  onAssetUploaded,
  onRefreshApiSummary,
  onRequestCreateVideo,
  onNotify,
}) => {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [withTextMode, setWithTextMode] = useState(true);
  const [generatingFlow, setGeneratingFlow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!storyboard || !activeBrand) {
    return (
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-10 text-center">
        <h2 className="font-display text-lg font-semibold text-[#111827]">
          Belum ada storyboard aktif
        </h2>
        <p className="text-[13px] text-[#6B7280] mt-1">
          Buat atau pilih storyboard di Tahap 3 terlebih dahulu untuk mengedit visual dan menghasilkan prompt Google Flow Agent.
        </p>
      </div>
    );
  }

  const scenes = storyboard.scenes;
  const safeIdx = Math.min(selectedIdx, Math.max(0, scenes.length - 1));
  const currentScene = scenes[safeIdx];
  const imageAssets = assets.filter((a) => a.brandId === activeBrand.id && (a.kind === 'image' || a.kind === 'logo'));
  const logoAsset = assets.find((a) => a.id === activeBrand.logoAssetId);

  const activeFlowBundle = withTextMode
    ? storyboard.flowPrompts?.withText
    : storyboard.flowPrompts?.withoutText;

  const updateScene = (idx: number, patch: Partial<StoryboardScene>) => {
    const next = scenes.map((sc, i) => (i === idx ? { ...sc, ...patch } : sc));
    onStoryboardUpdated({ ...storyboard, scenes: next });
  };

  const moveScene = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= scenes.length) return;
    const copy = [...scenes];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    const renumbered = copy.map((s, i) => ({ ...s, sceneNumber: i + 1 }));
    onStoryboardUpdated({ ...storyboard, scenes: renumbered });
    setSelectedIdx(target);
  };

  const addScene = () => {
    const nextNum = scenes.length + 1;
    const newSc: StoryboardScene = {
      id: `sc-${Date.now()}`,
      sceneNumber: nextNum,
      title: `Slide ${nextNum}`,
      role: 'Isi Tambahan',
      headline: 'Judul slide baru',
      supportingText: 'Tambahkan poin singkat yang jelas dan mudah dipahami.',
      narration: 'Teks narasi untuk voiceover scene ini.',
      visualDirection: 'Foto editorial sesuai warna dan mood brand.',
      cameraCue: 'Slow push-in',
      transition: 'fade',
      motion: 'ken-burns-in',
      durationSec: 4,
      layoutVariant: 'editorial-bottom',
      overlayOpacity: 0.6,
    };
    onStoryboardUpdated({ ...storyboard, scenes: [...scenes, newSc] });
    setSelectedIdx(scenes.length);
  };

  const removeScene = (idx: number) => {
    if (scenes.length <= 1) {
      onNotify('Minimal harus ada 1 scene.', 'error');
      return;
    }
    const filtered = scenes
      .filter((_, i) => i !== idx)
      .map((s, i) => ({ ...s, sceneNumber: i + 1 }));
    onStoryboardUpdated({ ...storyboard, scenes: filtered });
    setSelectedIdx(Math.max(0, idx - 1));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await api.updateStoryboard(storyboard.id, storyboard);
      onStoryboardUpdated(updated);
      onNotify('Perubahan editor disimpan ke database lokal.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan perubahan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadSceneImage = async (file: File | undefined) => {
    if (!file || !currentScene) return;
    setUploading(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const uploaded = await api.uploadAsset({
        brandId: activeBrand.id,
        name: file.name,
        kind: 'image',
        mimeType: file.type || 'image/jpeg',
        dataBase64: dataUrl,
        tags: `slide-${currentScene.sceneNumber}`,
      });
      onAssetUploaded(uploaded);
      updateScene(safeIdx, { assetId: uploaded.id, imageUrl: uploaded.url });
      onNotify(`Gambar diunggah lokal & dipasang di Scene ${currentScene.sceneNumber}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal mengunggah gambar.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleGenerateFlowPrompts = async () => {
    setGeneratingFlow(true);
    try {
      // Save latest scene edits first so Flow prompt uses the exact latest copy
      await api.updateStoryboard(storyboard.id, storyboard);
      const res = await api.generateFlowPrompts(storyboard.id, withTextMode);
      onStoryboardUpdated({
        ...storyboard,
        flowPrompts: {
          ...storyboard.flowPrompts,
          ...(withTextMode ? { withText: res.bundle } : { withoutText: res.bundle }),
        },
      });
      onRefreshApiSummary();
      onNotify(
        `Master Prompt + ${res.bundle.slides.length} prompt slide Google Flow selesai (${res.usedKeyName}).`
      );
    } catch (err) {
      onRefreshApiSummary();
      onNotify(err instanceof Error ? err.message : 'Gagal generasi prompt Google Flow.', 'error');
    } finally {
      setGeneratingFlow(false);
    }
  };

  const copyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleExportFlowTxt = () => {
    if (!activeFlowBundle) return;
    const modeLabel = activeFlowBundle.withText ? 'DENGAN TEKS (Headline + Supporting)' : 'TANPA TEKS (Clean Visual)';
    const text = [
      `CIPTAGRAM — GOOGLE FLOW AGENT PROMPTS`,
      `Brand: ${activeBrand.brandName} (${activeBrand.instagramUsername})`,
      `Konten: ${storyboard.title}`,
      `Mode: ${modeLabel}`,
      `Rasio: ${storyboard.aspectRatio}`,
      ``,
      `=== MASTER PROMPT (ARAHAN INDUK) ===`,
      activeFlowBundle.masterPrompt,
      ``,
      ...activeFlowBundle.slides.flatMap((sl) => [
        `--- SLIDE ${String(sl.sceneNumber).padStart(2, '0')}: ${sl.title} ---`,
        `Prompt: ${sl.prompt}`,
        `Negative Prompt: ${sl.negativePrompt}`,
        ``,
      ]),
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    triggerBlobDownload(
      blob,
      `flow-prompts-${storyboard.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${activeFlowBundle.withText ? 'text' : 'clean'}.txt`
    );
  };

  const aspectClass =
    storyboard.aspectRatio === '9:16'
      ? 'aspect-[9/16] max-w-[300px]'
      : storyboard.aspectRatio === '1:1'
      ? 'aspect-square max-w-[340px]'
      : storyboard.aspectRatio === '16:9'
      ? 'aspect-video w-full max-w-[440px]'
      : 'aspect-[4/5] max-w-[320px]';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[12px] text-[#6B7280] font-medium">
            Tahap 4 · {storyboard.title} · {scenes.length} slide
          </p>
          <h1 className="font-display text-[28px] font-bold tracking-tight text-[#111827] mt-1">
            Content Editor & Google Flow Prompts
          </h1>
          <p className="text-[13px] text-[#4B5563] mt-0.5">
            Sunting tiap slide dengan live preview Instagram, lalu generasi prompt Agen Google Flow atau lanjut ke studio video.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={storyboard.aspectRatio}
            onChange={(e) => {
              const r = e.target.value as AspectRatio;
              onStoryboardUpdated({
                ...storyboard,
                aspectRatio: r,
                remotionConfig: { ...storyboard.remotionConfig, aspectRatio: r },
              });
            }}
            className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[13px] font-mono"
            aria-label="Rasio aspek"
          >
            <option value="4:5">4:5 Feed</option>
            <option value="9:16">9:16 Reels</option>
            <option value="1:1">1:1 Square</option>
            <option value="16:9">16:9 Wide</option>
          </select>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-[13px] font-medium text-[#111827] hover:bg-[#F9FAFB] whitespace-nowrap shrink-0"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan'}
          </button>
          <button
            type="button"
            onClick={onRequestCreateVideo}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D94826] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#B9381B] whitespace-nowrap shrink-0"
          >
            <Film className="w-4 h-4" />
            <span>Generate Video</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Split Workspace: Scene List + Live Preview + Scene Editor */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Scene Selector List */}
        <div className="xl:col-span-3 bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between">
            <span className="text-[13px] font-semibold text-[#111827]">Daftar Slide</span>
            <button
              type="button"
              onClick={addScene}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-[#D94826] hover:underline"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah
            </button>
          </div>
          <div className="max-h-[540px] overflow-y-auto divide-y divide-[#F3F4F6]">
            {scenes.map((sc, idx) => {
              const active = idx === safeIdx;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  className={`w-full text-left px-3.5 py-2.5 flex items-center gap-3 transition-colors ${
                    active ? 'bg-[#FEF2EE]' : 'hover:bg-[#F9FAFB]'
                  }`}
                >
                  <div className="w-10 h-12 rounded bg-[#1F2937] overflow-hidden shrink-0">
                    {sc.imageUrl ? (
                      <img
                        src={sc.imageUrl}
                        alt={sc.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center font-mono text-[10px] text-white/60">
                        {String(sc.sceneNumber).padStart(2, '0')}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-mono tabular-nums text-[#6B7280]">
                      {String(sc.sceneNumber).padStart(2, '0')} · {sc.role}
                    </p>
                    <p className="text-[12.5px] font-semibold text-[#111827] truncate">
                      {sc.headline || sc.title}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Center: Live Instagram Preview */}
        <div className="xl:col-span-4 bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col items-center">
          <div className="w-full flex items-center justify-between mb-3 text-[12px] text-[#6B7280]">
            <span>Live Preview · {storyboard.aspectRatio}</span>
            <span className="font-mono tabular-nums">
              Slide {currentScene?.sceneNumber}/{scenes.length}
            </span>
          </div>

          {currentScene ? (
            <div
              className={`relative w-full ${aspectClass} rounded-xl overflow-hidden shadow-md`}
              style={{ backgroundColor: activeBrand.primaryColor || '#111827' }}
            >
              {currentScene.imageUrl ? (
                <img
                  src={currentScene.imageUrl}
                  alt={currentScene.title}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : null}

              {/* Contrast Scrim */}
              <div
                className="absolute inset-0"
                style={{
                  background: `linear-gradient(180deg, rgba(12,14,18,0.18) 0%, rgba(12,14,18,${
                    currentScene.overlayOpacity * 0.55
                  }) 50%, rgba(12,14,18,${Math.min(0.92, currentScene.overlayOpacity + 0.25)}) 100%)`,
                }}
              />

              {/* Brand Header Overlay */}
              <div className="absolute top-3.5 left-4 right-4 flex items-center gap-2 text-white">
                {logoAsset ? (
                  <img
                    src={logoAsset.url}
                    alt={activeBrand.brandName}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-full object-cover bg-white/10"
                  />
                ) : null}
                <div className="min-w-0 leading-tight">
                  <p className="text-[11px] font-semibold truncate">{activeBrand.brandName}</p>
                  <p className="text-[9.5px] text-white/70 truncate">{activeBrand.instagramUsername}</p>
                </div>
              </div>

              {/* Text Layout Variant */}
              <div
                className={`absolute inset-x-4 flex flex-col ${
                  currentScene.layoutVariant === 'center-statement'
                    ? 'inset-y-0 justify-center'
                    : currentScene.layoutVariant === 'split-top'
                    ? 'top-14'
                    : 'bottom-5'
                } ${
                  currentScene.layoutVariant === 'minimal-card'
                    ? 'bg-[#0E1116]/75 backdrop-blur-sm p-4 rounded-xl'
                    : ''
                }`}
              >
                <span
                  className="text-[10px] font-semibold tracking-wider mb-1.5"
                  style={{ color: activeBrand.accentColor || '#D94826' }}
                >
                  {String(currentScene.sceneNumber).padStart(2, '0')} · {currentScene.role}
                </span>
                <h3
                  className="text-white text-[22px] font-bold leading-[1.12] text-balance"
                  style={{ fontFamily: `"${activeBrand.primaryFont}", sans-serif` }}
                >
                  {currentScene.headline}
                </h3>
                <p
                  className="text-white/85 text-[12px] leading-relaxed mt-2"
                  style={{ fontFamily: `"${activeBrand.secondaryFont}", sans-serif` }}
                >
                  {currentScene.supportingText}
                </p>
              </div>
            </div>
          ) : null}

          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIdx(Math.max(0, safeIdx - 1))}
              disabled={safeIdx === 0}
              className="rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-[12px] font-medium disabled:opacity-40"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              onClick={() => setSelectedIdx(Math.min(scenes.length - 1, safeIdx + 1))}
              disabled={safeIdx >= scenes.length - 1}
              className="rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-[12px] font-medium disabled:opacity-40"
            >
              Berikutnya
            </button>
          </div>
        </div>

        {/* Right: Scene Controls */}
        {currentScene ? (
          <div className="xl:col-span-5 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E5E7EB]">
              <h3 className="font-display text-[17px] font-semibold text-[#111827]">
                Edit Slide {String(currentScene.sceneNumber).padStart(2, '0')}
              </h3>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => moveScene(safeIdx, -1)}
                  disabled={safeIdx === 0}
                  className="p-1.5 rounded border border-[#E5E7EB] text-[#374151] disabled:opacity-40"
                  aria-label="Geser ke atas"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveScene(safeIdx, 1)}
                  disabled={safeIdx >= scenes.length - 1}
                  className="p-1.5 rounded border border-[#E5E7EB] text-[#374151] disabled:opacity-40"
                  aria-label="Geser ke bawah"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removeScene(safeIdx)}
                  className="p-1.5 rounded border border-[#E5E7EB] text-[#B91C1C]"
                  aria-label="Hapus slide"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#6B7280] mb-1">Peran Scene</label>
                <input
                  type="text"
                  value={currentScene.role}
                  onChange={(e) => updateScene(safeIdx, { role: e.target.value })}
                  className="w-full rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#6B7280] mb-1">Tata Letak</label>
                <select
                  value={currentScene.layoutVariant}
                  onChange={(e) =>
                    updateScene(safeIdx, {
                      layoutVariant: e.target.value as StoryboardScene['layoutVariant'],
                    })
                  }
                  className="w-full rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-[13px] bg-white"
                >
                  <option value="editorial-bottom">Bawah Editorial</option>
                  <option value="center-statement">Tengah Statement</option>
                  <option value="split-top">Atas Minimalis</option>
                  <option value="minimal-card">Kartu Kontras</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6B7280] mb-1">Headline On-Screen</label>
              <input
                type="text"
                value={currentScene.headline}
                onChange={(e) => updateScene(safeIdx, { headline: e.target.value })}
                className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-[13.5px] font-semibold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6B7280] mb-1">Supporting Text</label>
              <textarea
                value={currentScene.supportingText}
                onChange={(e) => updateScene(safeIdx, { supportingText: e.target.value })}
                rows={2}
                className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-[13px]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6B7280] mb-1">Narasi Voiceover</label>
              <textarea
                value={currentScene.narration}
                onChange={(e) => updateScene(safeIdx, { narration: e.target.value })}
                rows={2}
                className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-[13px]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6B7280] mb-1">Arahan Visual</label>
              <textarea
                value={currentScene.visualDirection}
                onChange={(e) => updateScene(safeIdx, { visualDirection: e.target.value })}
                rows={2}
                className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-[12.5px]"
              />
            </div>

            {/* Image Asset Picker */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end pt-2 border-t border-[#F3F4F6]">
              <div className="sm:col-span-8">
                <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                  Gambar Latar (Pustaka Lokal)
                </label>
                <select
                  value={currentScene.imageUrl ?? ''}
                  onChange={(e) => {
                    const url = e.target.value || undefined;
                    const found = imageAssets.find((a) => a.url === url);
                    updateScene(safeIdx, { imageUrl: url, assetId: found?.id });
                  }}
                  className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-[12.5px] bg-white"
                >
                  <option value="">Warna latar brand</option>
                  {imageAssets.map((a) => (
                    <option key={a.id} value={a.url}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <label className="sm:col-span-4 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-[12px] font-medium text-[#111827] hover:bg-[#F3F4F6] cursor-pointer whitespace-nowrap">
                <ImagePlus className="w-4 h-4" />
                <span>{uploading ? 'Upload...' : 'Unggah'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUploadSceneImage(e.target.files?.[0])}
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                  Kegelapan Overlay ({Math.round(currentScene.overlayOpacity * 100)}%)
                </label>
                <input
                  type="range"
                  min={0.25}
                  max={0.85}
                  step={0.05}
                  value={currentScene.overlayOpacity}
                  onChange={(e) => updateScene(safeIdx, { overlayOpacity: Number(e.target.value) })}
                  className="w-full accent-[#D94826]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                  Durasi Scene (detik)
                </label>
                <input
                  type="number"
                  min={1.5}
                  max={15}
                  step={0.5}
                  value={currentScene.durationSec}
                  onChange={(e) =>
                    updateScene(safeIdx, { durationSec: Math.max(1.5, Number(e.target.value) || 4) })
                  }
                  className="w-full rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-[13px] font-mono tabular-nums"
                />
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Google Flow Agent Prompt Generator Section */}
      <section className="bg-white border border-[#E5E7EB] rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-[20px] font-bold text-[#111827]">
              Generator Prompt Agen Google Flow
            </h2>
            <p className="text-[13px] text-[#4B5563] mt-0.5">
              Generasi Master Prompt (arahan visual & konsistensi brand) terlebih dahulu, lalu prompt spesifik untuk setiap slide.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="flex items-center gap-1 p-1 bg-[#F3F4F6] rounded-lg">
              <button
                type="button"
                onClick={() => setWithTextMode(true)}
                className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  withTextMode ? 'bg-white text-[#111827] shadow-xs' : 'text-[#4B5563]'
                }`}
              >
                Dengan Teks
              </button>
              <button
                type="button"
                onClick={() => setWithTextMode(false)}
                className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  !withTextMode ? 'bg-white text-[#111827] shadow-xs' : 'text-[#4B5563]'
                }`}
              >
                Tanpa Teks
              </button>
            </div>

            <button
              type="button"
              onClick={handleGenerateFlowPrompts}
              disabled={generatingFlow}
              className="inline-flex items-center gap-2 rounded-lg bg-[#111827] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {generatingFlow ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
              {generatingFlow ? 'Menyusun prompt...' : 'Generasi Prompt Flow'}
            </button>

            {activeFlowBundle ? (
              <button
                type="button"
                onClick={handleExportFlowTxt}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] px-3.5 py-2 text-[13px] font-medium text-[#111827] hover:bg-[#F9FAFB] whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                Unduh .TXT
              </button>
            ) : null}
          </div>
        </div>

        {activeFlowBundle ? (
          <div className="space-y-4">
            {/* Master Prompt */}
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="text-[13px] font-semibold text-[#111827]">
                  00. Master Prompt (Brand Consistency Lock · {activeFlowBundle.withText ? 'Dengan Teks' : 'Tanpa Teks'})
                </h3>
                <button
                  type="button"
                  onClick={() => copyText('master', activeFlowBundle.masterPrompt)}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[#D94826] hover:underline"
                >
                  {copiedId === 'master' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedId === 'master' ? 'Disalin' : 'Salin'}
                </button>
              </div>
              <p className="font-mono text-[12px] leading-relaxed text-[#1F2937] whitespace-pre-wrap">
                {activeFlowBundle.masterPrompt}
              </p>
            </div>

            {/* Per-Slide Prompts */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeFlowBundle.slides.map((sl) => (
                <div key={sl.sceneNumber} className="rounded-lg border border-[#E5E7EB] p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-[#111827]">
                      Slide {String(sl.sceneNumber).padStart(2, '0')} · {sl.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(`sl-${sl.sceneNumber}`, sl.prompt)}
                      className="inline-flex items-center gap-1 text-[12px] text-[#D94826] font-medium hover:underline"
                    >
                      {copiedId === `sl-${sl.sceneNumber}` ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedId === `sl-${sl.sceneNumber}` ? 'Disalin' : 'Salin'}
                    </button>
                  </div>
                  <p className="font-mono text-[11.5px] leading-relaxed text-[#374151] whitespace-pre-wrap">
                    {sl.prompt}
                  </p>
                  <p className="text-[11px] text-[#6B7280] pt-1 border-t border-[#F3F4F6]">
                    Negative: {sl.negativePrompt}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-[#D1D5DB] p-8 text-center text-[13px] text-[#6B7280]">
            Belum ada prompt Google Flow untuk mode{' '}
            <span className="font-medium text-[#111827]">
              {withTextMode ? 'Dengan Teks (Headline + Supporting)' : 'Tanpa Teks (Clean Visual)'}
            </span>
            . Klik tombol “Generasi Prompt Flow” di atas untuk membuat Master Prompt dan prompt tiap slide.
          </div>
        )}
      </section>
    </div>
  );
};
