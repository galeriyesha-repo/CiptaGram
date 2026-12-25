import React, { useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Copy,
  ExternalLink,
  Film,
  Loader2,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AspectRatio,
  BrandProfile,
  ContentFormat,
  PublishedContentRecord,
  StoryboardProject,
} from '../types';
import { api, formatBytes } from '../lib/api';

interface Stage3StoryboardProps {
  activeBrand: BrandProfile | null;
  storyboards: StoryboardProject[];
  publishedRecords: PublishedContentRecord[];
  activeStoryboard: StoryboardProject | null;
  isGenerating: boolean;
  onSelectStoryboard: (id: string) => void;
  onStoryboardCreated: (sb: StoryboardProject) => void;
  onStoryboardUpdated: (sb: StoryboardProject) => void;
  onStoryboardDeleted: (id: string) => void;
  onStoryboardPublished: (result: {
    publishedRecord: PublishedContentRecord;
    removedStoryboardId: string;
    removedAssetIds: string[];
  }) => void;
  onPublishedDeleted: (id: string) => void;
  onGenerateCustom: (payload: {
    customTitle: string;
    format: ContentFormat;
    sceneCount: number;
    aspectRatio: AspectRatio;
  }) => Promise<void>;
  onGoToFlowEditor: () => void;
  onRequestCreateVideo: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const Stage3Storyboard: React.FC<Stage3StoryboardProps> = ({
  activeBrand,
  storyboards,
  publishedRecords,
  activeStoryboard,
  isGenerating,
  onSelectStoryboard,
  onStoryboardUpdated,
  onStoryboardDeleted,
  onStoryboardPublished,
  onPublishedDeleted,
  onGenerateCustom,
  onGoToFlowEditor,
  onRequestCreateVideo,
  onNotify,
}) => {
  const [customTitle, setCustomTitle] = useState('');
  const [format, setFormat] = useState<ContentFormat>('Reels');
  const [sceneCount, setSceneCount] = useState(10);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('9:16');
  const [showCreator, setShowCreator] = useState(false);
  const [saving, setSaving] = useState(false);
  const [listFilter, setListFilter] = useState<'active' | 'archived' | 'published'>('active');
  const [publishTarget, setPublishTarget] = useState<StoryboardProject | null>(null);
  const [igUrl, setIgUrl] = useState('');
  const [pubNotes, setPubNotes] = useState('');
  const [cleanFiles, setCleanFiles] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [expandedPubId, setExpandedPubId] = useState<string | null>(null);

  const brandStoryboards = storyboards.filter((s) => !activeBrand || s.brandId === activeBrand.id);
  const activeProjects = brandStoryboards.filter((s) => !s.archived);
  const archivedProjects = brandStoryboards.filter((s) => Boolean(s.archived));
  const brandPublished = publishedRecords.filter((p) => !activeBrand || p.brandId === activeBrand.id);
  const displayedProjects = listFilter === 'active' ? activeProjects : archivedProjects;

  const openPublishModal = (sb: StoryboardProject) => {
    setPublishTarget(sb);
    setIgUrl('');
    setPubNotes('');
    setCleanFiles(true);
  };

  const handleConfirmPublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!publishTarget) return;
    setPublishing(true);
    try {
      const res = await api.publishStoryboard(publishTarget.id, {
        instagramPostUrl: igUrl.trim() || undefined,
        notes: pubNotes.trim() || undefined,
        cleanExclusiveFiles: cleanFiles,
      });
      onStoryboardPublished(res);
      setPublishTarget(null);
      setListFilter('published');
      onNotify(
        res.cleanedFilesCount > 0
          ? `"${res.publishedRecord.title}" dipindah ke Sudah Publish (data saja). ${res.cleanedFilesCount} file (${formatBytes(res.cleanedBytes)}) dibersihkan.`
          : `"${res.publishedRecord.title}" dipindah ke Sudah Publish (data teks tersimpan rapi).`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menandai proyek sebagai publish.', 'error');
    } finally {
      setPublishing(false);
    }
  };

  const handleDeletePublished = async (rec: PublishedContentRecord) => {
    try {
      await api.deletePublishedRecord(rec.id);
      onPublishedDeleted(rec.id);
      onNotify(`Riwayat publish "${rec.title}" dihapus.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menghapus riwayat publish.', 'error');
    }
  };

  const handleToggleArchive = async (sb: StoryboardProject) => {
    const nextArchived = !sb.archived;
    try {
      const updated = await api.updateStoryboard(sb.id, {
        archived: nextArchived,
        archivedAt: nextArchived ? new Date().toISOString() : undefined,
      });
      onStoryboardUpdated(updated);
      onNotify(
        nextArchived
          ? `Proyek "${sb.title}" dipindahkan ke Arsip.`
          : `Proyek "${sb.title}" dipulihkan ke Proyek Aktif.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memperbarui status arsip.', 'error');
    }
  };

  const totalDuration = activeStoryboard
    ? activeStoryboard.scenes.reduce((acc, s) => acc + (Number(s.durationSec) || 0), 0)
    : 0;

  const handleSave = async () => {
    if (!activeStoryboard) return;
    setSaving(true);
    try {
      const updated = await api.updateStoryboard(activeStoryboard.id, activeStoryboard);
      onStoryboardUpdated(updated);
      onNotify('Perubahan storyboard tersimpan lokal.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan storyboard.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!activeStoryboard) return;
    try {
      await api.deleteStoryboard(activeStoryboard.id);
      onStoryboardDeleted(activeStoryboard.id);
      onNotify('Storyboard dihapus.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menghapus storyboard.', 'error');
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTitle.trim()) {
      onNotify('Tuliskan konsep atau judul konten.', 'error');
      return;
    }
    await onGenerateCustom({ customTitle: customTitle.trim(), format, sceneCount, aspectRatio });
    setCustomTitle('');
    setShowCreator(false);
  };

  const updatePostingField = (patch: Partial<StoryboardProject>) => {
    if (!activeStoryboard) return;
    onStoryboardUpdated({ ...activeStoryboard, ...patch });
  };

  const copyCaption = async () => {
    if (!activeStoryboard) return;
    const text = `${activeStoryboard.humanCaption}\n\n${activeStoryboard.hashtags.join(' ')}`.trim();
    await navigator.clipboard.writeText(text);
    onNotify('Caption & hashtag disalin ke clipboard.');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[12px] text-[#6B7280] font-medium">
            Tahap 3 · Konsep Minimal 10 Scene Terhubung
          </p>
          <h1 className="font-display text-[28px] font-bold tracking-tight text-[#111827] mt-1">
            Storyboard Studio
          </h1>
          <p className="text-[13px] text-[#4B5563] mt-0.5">
            Rangkaian narasi, headline, arahan visual, caption manusiawi, hashtag, dan rekomendasi tayang.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowCreator((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-[13px] font-medium text-[#111827] hover:bg-[#F9FAFB] whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Storyboard Baru
          </button>
          {activeStoryboard ? (
            <>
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
                onClick={onGoToFlowEditor}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#D94826] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#B9381B] whitespace-nowrap shrink-0"
              >
                <span>Buka Flow & Editor</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </>
          ) : null}
        </div>
      </div>

      {/* Custom Storyboard Creator Drawer */}
      {showCreator || isGenerating ? (
        <form
          onSubmit={handleCreateSubmit}
          className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[16px] font-semibold text-[#111827]">
              Buat Storyboard Baru dengan AI
            </h2>
            {isGenerating ? (
              <span className="inline-flex items-center gap-2 text-[12px] text-[#D94826] font-medium">
                <Loader2 className="w-4 h-4 animate-spin" />
                Sedang menyusun storyboard 10+ scene...
              </span>
            ) : null}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5">
              <label className="block text-[11px] text-[#6B7280] mb-1">Judul / Konsep Konten</label>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Contoh: 5 Cara Menikmati Kopi Tanpa Gula untuk Pemula"
                className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-[13px]"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-[11px] text-[#6B7280] mb-1">Format</label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as ContentFormat)}
                className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-[13px] bg-white"
              >
                <option value="Reels">Reels</option>
                <option value="Carousel">Carousel</option>
                <option value="Motion Graphic">Motion Graphic</option>
                <option value="Story Series">Story Series</option>
                <option value="Single Post">Single Post</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] text-[#6B7280] mb-1">Jumlah Scene</label>
              <select
                value={sceneCount}
                onChange={(e) => setSceneCount(Number(e.target.value))}
                className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-[13px] font-mono tabular-nums bg-white"
              >
                <option value={10}>10 scene</option>
                <option value={12}>12 scene</option>
                <option value={15}>15 scene</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] text-[#6B7280] mb-1">Rasio</label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-[13px] font-mono bg-white"
              >
                <option value="9:16">9:16</option>
                <option value="4:5">4:5</option>
                <option value="1:1">1:1</option>
                <option value="16:9">16:9</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreator(false)}
              className="rounded-lg border border-[#E5E7EB] px-3.5 py-2 text-[12px] font-medium text-[#374151]"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={isGenerating}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-4 py-2 text-[12px] font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60"
            >
              {isGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              Generasi Storyboard
            </button>
          </div>
        </form>
      ) : null}

      {/* Saved Projects List & Archive */}
      <section className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[17px] font-semibold text-[#111827]">
              Daftar Proyek Tersimpan
            </h2>
            <p className="text-[12px] text-[#6B7280] mt-0.5">
              Pindahkan proyek yang sudah selesai ke arsip agar daftar kerja tetap rapi.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#F3F4F6] rounded-lg overflow-x-auto">
            <button
              type="button"
              onClick={() => setListFilter('active')}
              className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                listFilter === 'active'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Proyek Aktif (<span className="font-mono tabular-nums">{activeProjects.length}</span>)
            </button>
            <button
              type="button"
              onClick={() => setListFilter('archived')}
              className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                listFilter === 'archived'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Arsip (<span className="font-mono tabular-nums">{archivedProjects.length}</span>)
            </button>
            <button
              type="button"
              onClick={() => setListFilter('published')}
              className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                listFilter === 'published'
                  ? 'bg-white text-[#0F766E] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Sudah Publish (<span className="font-mono tabular-nums">{brandPublished.length}</span>)
            </button>
          </div>
        </div>

        {listFilter === 'published' ? (
          brandPublished.length === 0 ? (
            <p className="px-5 py-6 text-[13px] text-[#6B7280]">
              Belum ada konten yang ditandai selesai publish. Saat ditandai publish, hanya data teks yang disimpan (file media proyek dibersihkan) dan dipakai sebagai filter anti-duplikat saat riset baru.
            </p>
          ) : (
            <div className="divide-y divide-[#E5E7EB]">
              {brandPublished.map((rec) => {
                const expanded = expandedPubId === rec.id;
                return (
                  <div key={rec.id} className="p-4 sm:px-5 space-y-2.5 hover:bg-[#FAFAFB]">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#6B7280]">
                          <span className="font-medium text-[#0F766E]">Published · Data Saja</span>
                          <span aria-hidden="true">·</span>
                          <span>{rec.format} · {rec.pillar}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{rec.sceneCount}s / {rec.totalDurationSec.toFixed(1)}d</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {new Date(rec.publishedAt).toLocaleDateString('id-ID', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </div>
                        <p className="text-[14px] font-semibold text-[#111827]">{rec.title}</p>
                        {rec.cleanedFilesCount > 0 ? (
                          <p className="text-[11.5px] text-[#6B7280] font-mono tabular-nums">
                            {rec.cleanedFilesCount} file media proyek dibersihkan ({formatBytes(rec.cleanedBytes)})
                          </p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {rec.instagramPostUrl ? (
                          <a
                            href={rec.instagramPostUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[12px] font-medium text-[#0F766E] hover:bg-[#F0FDFA] whitespace-nowrap"
                          >
                            Link IG
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : null}
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(
                              `${rec.humanCaption}\n\n${rec.hashtags.join(' ')}`
                            );
                            onNotify('Caption & hashtag disalin.');
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[12px] font-medium text-[#374151] hover:bg-[#F9FAFB] whitespace-nowrap"
                        >
                          <Copy className="w-3 h-3" />
                          Salin
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpandedPubId(expanded ? null : rec.id)}
                          className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[12px] font-medium text-[#111827] hover:bg-[#F9FAFB] whitespace-nowrap"
                        >
                          {expanded ? 'Tutup' : 'Detail Data'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePublished(rec)}
                          className="p-1.5 text-[#6B7280] hover:text-[#B91C1C]"
                          aria-label="Hapus riwayat publish"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {expanded ? (
                      <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 space-y-2.5 text-[12.5px]">
                        {rec.coverHook ? (
                          <p className="text-[#111827]">
                            <span className="font-semibold">Hook:</span> “{rec.coverHook}”
                          </p>
                        ) : null}
                        {rec.humanCaption ? (
                          <p className="text-[#374151] whitespace-pre-wrap leading-relaxed">
                            {rec.humanCaption}
                          </p>
                        ) : null}
                        {rec.notes ? (
                          <p className="text-[#0F766E]">
                            <span className="font-semibold">Catatan:</span> {rec.notes}
                          </p>
                        ) : null}
                        <div className="pt-2 border-t border-[#E5E7EB] space-y-1">
                          <p className="text-[11px] font-semibold text-[#6B7280]">Ringkasan Scene (teks saja)</p>
                          <ul className="space-y-1 text-[12px] text-[#374151]">
                            {rec.sceneSummary.map((sc) => (
                              <li key={sc.sceneNumber}>
                                <span className="font-mono text-[#6B7280]">S{String(sc.sceneNumber).padStart(2, '0')}</span>{' '}
                                <span className="font-medium text-[#111827]">{sc.headline || sc.title}</span>
                                {sc.narration ? ` — ${sc.narration}` : ''}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )
        ) : displayedProjects.length === 0 ? (
          <p className="px-5 py-6 text-[13px] text-[#6B7280]">
            {listFilter === 'active'
              ? 'Belum ada proyek aktif. Buat storyboard baru atau pulihkan dari Arsip.'
              : 'Belum ada proyek di Arsip. Klik ikon arsip pada proyek yang sudah selesai.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[12px] font-medium text-[#6B7280]">
                  <th className="py-2.5 px-4 min-w-[220px]">Judul Proyek</th>
                  <th className="py-2.5 px-4">Format & Pilar</th>
                  <th className="py-2.5 px-4 text-right">Scene / Durasi</th>
                  <th className="py-2.5 px-4">Diperbarui</th>
                  <th className="py-2.5 px-4 text-right min-w-[270px]">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] text-[13px]">
                {displayedProjects.map((sb) => {
                  const isSelected = activeStoryboard?.id === sb.id;
                  const sbDur = sb.scenes.reduce((acc, s) => acc + (Number(s.durationSec) || 0), 0);
                  return (
                    <tr
                      key={sb.id}
                      className={isSelected ? 'bg-[#FEF2EE]/45' : 'hover:bg-[#FAFAFB]'}
                    >
                      <td className="py-3 px-4 font-semibold text-[#111827]">
                        <button
                          type="button"
                          onClick={() => onSelectStoryboard(sb.id)}
                          className="text-left hover:text-[#D94826] transition-colors"
                        >
                          {sb.title}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-[#4B5563]">
                        {sb.format} · {sb.pillar}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#374151]">
                        {sb.scenes.length}s / {sbDur.toFixed(1)}d
                      </td>
                      <td className="py-3 px-4 text-[12px] text-[#6B7280] whitespace-nowrap">
                        {new Date(sb.updatedAt).toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectStoryboard(sb.id)}
                            className={`rounded-md border px-2.5 py-1 text-[12px] font-medium whitespace-nowrap ${
                              isSelected
                                ? 'border-[#D94826] bg-[#FEF2EE] text-[#B9381B]'
                                : 'border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#F9FAFB]'
                            }`}
                          >
                            {isSelected ? 'Terbuka' : 'Buka'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openPublishModal(sb)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#99F6E4] bg-[#F0FDFA] px-2.5 py-1 text-[12px] font-medium text-[#0F766E] hover:bg-[#CCFBF1] whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Publish
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleArchive(sb)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[12px] font-medium text-[#374151] hover:bg-[#F9FAFB] whitespace-nowrap"
                          >
                            {sb.archived ? (
                              <>
                                <ArchiveRestore className="w-3.5 h-3.5" />
                                Pulihkan
                              </>
                            ) : (
                              <>
                                <Archive className="w-3.5 h-3.5" />
                                Arsipkan
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Mark as Published Modal (Metadata Only + Safe File Cleanup) */}
      {publishTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="publish-modal-title"
        >
          <form
            onSubmit={handleConfirmPublish}
            className="w-full max-w-md bg-white border border-[#E5E7EB] rounded-xl shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-start justify-between gap-3">
              <div>
                <h2 id="publish-modal-title" className="font-display text-[17px] font-bold text-[#111827]">
                  Tandai Selesai Publish
                </h2>
                <p className="text-[12px] text-[#6B7280] mt-0.5 line-clamp-1">
                  {publishTarget.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPublishTarget(null)}
                className="p-1 text-[#6B7280] hover:text-[#111827]"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-[12.5px] text-[#374151] leading-relaxed">
                Sistem hanya menyimpan <strong>data teks & metadata</strong> (judul, hook, pilar, caption, hashtag, dan ringkasan scene) agar riwayat tetap ringan dan menjadi acuan anti-duplikat saat riset ide baru.
              </p>
              <div>
                <label className="block text-[12px] font-medium text-[#374151] mb-1">
                  Link Postingan Instagram (Opsional)
                </label>
                <input
                  type="url"
                  value={igUrl}
                  onChange={(e) => setIgUrl(e.target.value)}
                  placeholder="https://www.instagram.com/reel/..."
                  className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-[13px] text-[#111827]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#374151] mb-1">
                  Catatan Singkat / Performa (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={pubNotes}
                  onChange={(e) => setPubNotes(e.target.value)}
                  placeholder="Contoh: Views bagus, banyak yang simpan untuk resep."
                  className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-[13px] text-[#111827]"
                />
              </div>
              <label className="flex items-start gap-2.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cleanFiles}
                  onChange={(e) => setCleanFiles(e.target.checked)}
                  className="mt-0.5 accent-[#0F766E]"
                />
                <span className="text-[12px] text-[#374151] leading-snug">
                  Bersihkan file voiceover & media eksklusif proyek ini dari penyimpanan lokal (logo, musik, dan aset brand yang dipakai proyek lain tetap aman).
                </span>
              </label>
            </div>
            <div className="px-5 py-3.5 border-t border-[#E5E7EB] bg-[#F9FAFB] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPublishTarget(null)}
                className="rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-[12.5px] font-medium text-[#374151]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={publishing}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-[#115E59] disabled:opacity-60"
              >
                {publishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                Simpan Data Saja
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {activeStoryboard ? (
        <div className="space-y-6">
          {/* Content Attributes & Posting Attributes */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[12px] text-[#6B7280]">
                    Atribut Konten · {activeStoryboard.pillar} · {activeStoryboard.format} · {activeStoryboard.aspectRatio}
                    {activeStoryboard.archived ? ' · Diarsipkan' : ''}
                  </p>
                  <h2 className="font-display text-[20px] font-bold text-[#111827] mt-0.5">
                    {activeStoryboard.title}
                  </h2>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openPublishModal(activeStoryboard)}
                    className="p-1.5 text-[#0F766E] hover:text-[#115E59]"
                    title="Tandai selesai publish (simpan data saja)"
                    aria-label="Tandai selesai publish"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleArchive(activeStoryboard)}
                    className="p-1.5 text-[#6B7280] hover:text-[#111827]"
                    title={activeStoryboard.archived ? 'Pulihkan dari arsip' : 'Pindahkan ke arsip'}
                    aria-label={activeStoryboard.archived ? 'Pulihkan dari arsip' : 'Pindahkan ke arsip'}
                  >
                    {activeStoryboard.archived ? (
                      <ArchiveRestore className="w-4 h-4" />
                    ) : (
                      <Archive className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="p-1.5 text-[#6B7280] hover:text-[#B91C1C]"
                    aria-label="Hapus storyboard"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3 border-y border-[#F3F4F6] text-[13px]">
                <div>
                  <p className="text-[11px] text-[#6B7280]">Total Scene</p>
                  <p className="font-mono font-semibold tabular-nums text-[#111827] mt-0.5">
                    {activeStoryboard.scenes.length} scene
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#6B7280]">Total Durasi</p>
                  <p className="font-mono font-semibold tabular-nums text-[#111827] mt-0.5">
                    {totalDuration.toFixed(1)} detik
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#6B7280]">Emosi Target</p>
                  <p className="font-medium text-[#111827] mt-0.5 truncate">
                    {activeStoryboard.targetEmotion}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#6B7280]">Cover Hook</p>
                  <p className="font-medium text-[#111827] mt-0.5 truncate">
                    {activeStoryboard.coverHook}
                  </p>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[12px] font-semibold text-[#374151]">
                    Caption Manusiawi (Siap Posting)
                  </label>
                  <button
                    type="button"
                    onClick={copyCaption}
                    className="inline-flex items-center gap-1 text-[12px] text-[#D94826] hover:underline font-medium"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Salin Caption & Hashtag
                  </button>
                </div>
                <textarea
                  value={activeStoryboard.humanCaption}
                  onChange={(e) => updatePostingField({ humanCaption: e.target.value })}
                  rows={5}
                  className="w-full rounded-lg border border-[#E5E7EB] px-3.5 py-2.5 text-[13px] text-[#111827] leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[#374151] mb-1.5">
                  Hashtag (pisahkan dengan spasi)
                </label>
                <input
                  type="text"
                  value={activeStoryboard.hashtags.join(' ')}
                  onChange={(e) =>
                    updatePostingField({
                      hashtags: e.target.value
                        .split(/\s+/)
                        .map((h) => h.trim())
                        .filter(Boolean),
                    })
                  }
                  className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-[12.5px] font-mono text-[#374151]"
                />
              </div>
            </div>

            {/* Posting Recommendation Card */}
            <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-[#E5E7EB]">
                  <CalendarClock className="w-4 h-4 text-[#D94826]" />
                  <h3 className="font-display text-[17px] font-semibold text-[#111827]">
                    Rekomendasi Tayang
                  </h3>
                </div>
                <div className="grid grid-cols-2 gap-3 text-[13px]">
                  <div>
                    <p className="text-[11px] text-[#6B7280]">Hari Terbaik</p>
                    <p className="font-semibold text-[#111827] mt-0.5">
                      {activeStoryboard.postingRecommendation.bestDay}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#6B7280]">Jam Tayang</p>
                    <p className="font-mono font-semibold tabular-nums text-[#111827] mt-0.5">
                      {activeStoryboard.postingRecommendation.bestTime}
                    </p>
                  </div>
                </div>
                <div className="space-y-2.5 text-[13px]">
                  <div>
                    <p className="text-[11px] text-[#6B7280]">Alasan & Ritme</p>
                    <p className="text-[#374151] leading-relaxed mt-0.5">
                      {activeStoryboard.postingRecommendation.cadenceNote}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#6B7280]">Mood Audio / Musik</p>
                    <p className="text-[#374151] mt-0.5">
                      {activeStoryboard.postingRecommendation.audioMood}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#6B7280]">Pemicu Interaksi</p>
                    <p className="text-[#374151] mt-0.5">
                      {activeStoryboard.postingRecommendation.engagementTrigger}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#6B7280]">Arahan Gaya Visual</p>
                    <p className="text-[#374151] mt-0.5">
                      {activeStoryboard.visualStyle}
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-[#E5E7EB] flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onGoToFlowEditor}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] px-3 py-2 text-[12.5px] font-semibold text-[#111827] hover:bg-[#F9FAFB] whitespace-nowrap"
                >
                  Prompt Google Flow
                </button>
                <button
                  type="button"
                  onClick={onRequestCreateVideo}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#111827] px-3 py-2 text-[12.5px] font-semibold text-white hover:bg-[#1F2937] whitespace-nowrap"
                >
                  <Film className="w-3.5 h-3.5" />
                  Buat Video
                </button>
              </div>
            </div>
          </div>

          {/* 10+ Linked Scenes Table */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
              <h3 className="font-display text-[17px] font-semibold text-[#111827]">
                Urutan Scene ({activeStoryboard.scenes.length} scene saling berkaitan)
              </h3>
              <span className="text-[12px] font-mono tabular-nums text-[#6B7280]">
                Total {totalDuration.toFixed(1)}s
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[12px] font-medium text-[#6B7280]">
                    <th className="py-2.5 px-4 w-16">#</th>
                    <th className="py-2.5 px-4 min-w-[200px]">Scene & Headline</th>
                    <th className="py-2.5 px-4 min-w-[240px]">Narasi Voiceover</th>
                    <th className="py-2.5 px-4 min-w-[200px]">Arahan Visual & Kamera</th>
                    <th className="py-2.5 px-4 w-24 text-right">Durasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] text-[13px]">
                  {activeStoryboard.scenes.map((scene) => (
                    <tr key={scene.id} className="hover:bg-[#FAFAFB] align-top">
                      <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-[#111827]">
                        {String(scene.sceneNumber).padStart(2, '0')}
                        <span className="block text-[11px] font-sans font-normal text-[#6B7280] mt-0.5">
                          {scene.role}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#111827]">{scene.headline}</p>
                        <p className="text-[12px] text-[#4B5563] mt-0.5">{scene.supportingText}</p>
                      </td>
                      <td className="py-3.5 px-4 text-[#374151] leading-relaxed">
                        {scene.narration}
                      </td>
                      <td className="py-3.5 px-4 text-[12.5px] text-[#4B5563]">
                        <p>{scene.visualDirection}</p>
                        <p className="text-[11px] text-[#6B7280] mt-1 font-mono">
                          {scene.cameraCue} · {scene.transition}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#111827]">
                        {scene.durationSec.toFixed(1)}s
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-10 text-center">
          <p className="text-[14px] font-medium text-[#111827]">Belum ada storyboard dipilih</p>
          <p className="text-[13px] text-[#6B7280] mt-1">
            Pilih ide konten di Tahap 2 atau tekan “Storyboard Baru” di atas untuk memulai konsep 10+ scene.
          </p>
        </div>
      )}
    </div>
  );
};
