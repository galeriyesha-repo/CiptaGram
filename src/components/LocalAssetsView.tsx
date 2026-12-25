import React, { useState } from 'react';
import {
  FileAudio,
  Image as ImageIcon,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import type { AssetKind, BrandProfile, LocalAsset } from '../types';
import { api, fileToDataUrl, formatBytes } from '../lib/api';

interface LocalAssetsViewProps {
  activeBrand: BrandProfile | null;
  assets: LocalAsset[];
  onAssetUploaded: (asset: LocalAsset) => void;
  onAssetDeleted: (id: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const FILTERS: Array<{ id: 'all' | AssetKind; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'logo', label: 'Logo' },
  { id: 'image', label: 'Gambar' },
  { id: 'music', label: 'Musik' },
  { id: 'voiceover', label: 'Voiceover' },
  { id: 'video', label: 'Video' },
];

export const LocalAssetsView: React.FC<LocalAssetsViewProps> = ({
  activeBrand,
  assets,
  onAssetUploaded,
  onAssetDeleted,
  onNotify,
}) => {
  const [filter, setFilter] = useState<'all' | AssetKind>('all');
  const [uploadKind, setUploadKind] = useState<AssetKind>('image');
  const [tags, setTags] = useState('');
  const [uploading, setUploading] = useState(false);

  const brandAssets = assets.filter((a) => !activeBrand || a.brandId === activeBrand.id);
  const filtered = filter === 'all' ? brandAssets : brandAssets.filter((a) => a.kind === filter);

  const handleUpload = async (file: File | undefined) => {
    if (!file || !activeBrand) return;
    setUploading(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const uploaded = await api.uploadAsset({
        brandId: activeBrand.id,
        name: file.name,
        kind: uploadKind,
        mimeType: file.type || 'application/octet-stream',
        dataBase64: dataUrl,
        tags,
      });
      onAssetUploaded(uploaded);
      setTags('');
      onNotify(`"${file.name}" berhasil disimpan di penyimpanan lokal.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal mengunggah aset lokal.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (asset: LocalAsset) => {
    try {
      await api.deleteAsset(asset.id);
      onAssetDeleted(asset.id);
      onNotify(`"${asset.name}" dihapus dari pustaka lokal.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menghapus aset.', 'error');
    }
  };

  const totalBytes = brandAssets.reduce((sum, a) => sum + (a.sizeBytes || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[12px] text-[#6B7280] font-medium">
            Penyimpanan Lokal · {brandAssets.length} file · <span className="font-mono tabular-nums">{formatBytes(totalBytes)}</span>
          </p>
          <h1 className="font-display text-[28px] font-bold tracking-tight text-[#111827] mt-1">
            Aset Brand Lokal
          </h1>
          <p className="text-[13px] text-[#4B5563] mt-0.5">
            Logo, foto editorial, musik latar, dan voiceover yang bisa dipakai berulang di Storyboard, Editor, dan Remotion Studio.
          </p>
        </div>
      </div>

      {/* Upload Bar */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col md:flex-row md:items-end gap-4">
        <div className="w-full md:w-44">
          <label className="block text-[12px] font-medium text-[#374151] mb-1.5">Jenis Aset</label>
          <select
            value={uploadKind}
            onChange={(e) => setUploadKind(e.target.value as AssetKind)}
            className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[13px] text-[#111827]"
          >
            <option value="image">Gambar / Foto</option>
            <option value="logo">Logo Brand</option>
            <option value="music">Musik Latar</option>
            <option value="voiceover">Voiceover Audio</option>
            <option value="video">Klip Video</option>
          </select>
        </div>
        <div className="flex-1">
          <label className="block text-[12px] font-medium text-[#374151] mb-1.5">Tag / Catatan (Opsional)</label>
          <input
            type="text"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="Contoh: produk, hero, intro, ambient"
            className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[13px] text-[#111827]"
          />
        </div>
        <label className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#D94826] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#B9381B] cursor-pointer whitespace-nowrap shrink-0">
          <Upload className="w-4 h-4" />
          <span>{uploading ? 'Mengunggah...' : 'Pilih File Lokal'}</span>
          <input
            type="file"
            className="hidden"
            accept={
              uploadKind === 'music' || uploadKind === 'voiceover'
                ? 'audio/*'
                : uploadKind === 'video'
                ? 'video/*'
                : 'image/*'
            }
            onChange={(e) => handleUpload(e.target.files?.[0])}
          />
        </label>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center gap-1 p-1 bg-[#EAECEF] rounded-lg w-fit overflow-x-auto max-w-full">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              filter === f.id
                ? 'bg-white text-[#111827] shadow-xs'
                : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Asset Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-10 text-center text-[13px] text-[#6B7280]">
          Belum ada aset pada kategori ini. Unggah logo, gambar, atau musik di atas untuk langsung digunakan di semua tahap produksi.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((asset) => {
            const isImg = asset.kind === 'image' || asset.kind === 'logo';
            const isAudio = asset.kind === 'music' || asset.kind === 'voiceover';
            return (
              <div
                key={asset.id}
                className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden flex flex-col"
              >
                <div className="h-44 bg-[#F3F4F6] flex items-center justify-center overflow-hidden relative">
                  {isImg ? (
                    <img
                      src={asset.url}
                      alt={asset.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : isAudio ? (
                    <div className="w-full px-4 flex flex-col items-center gap-3">
                      <FileAudio className="w-9 h-9 text-[#4B5563]" />
                      <audio controls src={asset.url} className="w-full h-8" />
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-[#4B5563]">
                      <Video className="w-9 h-9" />
                      <span className="text-[12px]">Klip Video</span>
                    </div>
                  )}
                </div>
                <div className="p-3.5 flex items-start justify-between gap-2 flex-1">
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[#111827] truncate" title={asset.name}>
                      {asset.name}
                    </p>
                    <p className="text-[11px] text-[#6B7280] mt-0.5 font-mono tabular-nums">
                      {asset.kind} · {formatBytes(asset.sizeBytes)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(asset)}
                    className="p-1.5 text-[#6B7280] hover:text-[#B91C1C] shrink-0"
                    aria-label={`Hapus ${asset.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                {asset.tags ? (
                  <div className="px-3.5 pb-3 text-[11px] text-[#6B7280] truncate">
                    {asset.tags}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {!activeBrand ? (
        <div className="flex items-center gap-2 text-[12px] text-[#B45309]">
          <ImageIcon className="w-4 h-4" />
          Pilih atau buat brand terlebih dahulu agar aset terkelompok dengan rapi.
        </div>
      ) : null}
    </div>
  );
};
