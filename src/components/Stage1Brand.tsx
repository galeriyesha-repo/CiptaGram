import React, { useEffect, useState } from 'react';
import {
  Check,
  ImagePlus,
  Music2,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import type { BrandProfile, ContentPillar, GeminiVoice, LocalAsset } from '../types';
import { api, fileToDataUrl } from '../lib/api';
import { applyBrandFonts, CURATED_GOOGLE_FONTS } from '../lib/brandFonts';

interface Stage1BrandProps {
  brands: BrandProfile[];
  activeBrand: BrandProfile | null;
  assets: LocalAsset[];
  onBrandCreated: (brand: BrandProfile) => void;
  onBrandUpdated: (brand: BrandProfile) => void;
  onBrandDeleted: (id: string) => void;
  onAssetUploaded: (asset: LocalAsset) => void;
  onSelectBrand: (id: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

type BrandTab = 'identity' | 'strategy' | 'audience' | 'visual' | 'content';

const TABS: Array<{ id: BrandTab; label: string }> = [
  { id: 'identity', label: 'Identitas Bisnis' },
  { id: 'strategy', label: 'Strategi Brand' },
  { id: 'audience', label: 'Target Audiens' },
  { id: 'visual', label: 'Identitas Visual' },
  { id: 'content', label: 'Strategi Konten' },
];

const GEMINI_VOICES: GeminiVoice[] = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'];

function createEmptyBrand(): Partial<BrandProfile> {
  return {
    brandName: 'Brand Baru',
    legalName: '',
    industry: '',
    niche: '',
    website: '',
    instagramUsername: '@',
    businessLocation: '',
    businessDescription: '',
    productsAndServices: '',
    usp: '',
    preferredLanguage: 'Bahasa Indonesia',
    brandVoice: '',
    brandPersonality: '',
    communicationStyle: '',
    brandPositioning: '',
    coreMessaging: '',
    competitorReferences: '',
    demographics: '',
    geographicLocation: 'Indonesia',
    audienceInterests: '',
    audienceNeeds: '',
    audiencePainPoints: '',
    buyingBehavior: '',
    awarenessLevel: 'Problem-aware',
    primaryColor: '#111827',
    secondaryColor: '#F6F7F8',
    accentColor: '#D94826',
    primaryFont: 'Bricolage Grotesque',
    secondaryFont: 'Plus Jakarta Sans',
    supportFont: 'JetBrains Mono',
    geminiVoice: 'Kore',
    geminiReadingStyle: 'Hangat, natural, artikulatif',
    visualDirection: '',
    visualReferences: '',
    masterFlowPrompt: '',
    contentPillars: [
      {
        id: `pil-${Date.now()}-1`,
        name: 'Edukasi',
        sharePercent: 50,
        description: 'Konten panduan dan wawasan praktis untuk audiens.',
        exampleTopics: '',
      },
      {
        id: `pil-${Date.now()}-2`,
        name: 'Cerita & Produk',
        sharePercent: 50,
        description: 'Keunggulan produk, studi kasus, dan di balik layar.',
        exampleTopics: '',
      },
    ],
    contentCategories: '',
    preferredFormats: 'Carousel, Reels, Motion Graphic',
    ctaPreferences: '',
    hashtagPreferences: '',
    restrictedTopics: '',
  };
}

export const Stage1Brand: React.FC<Stage1BrandProps> = ({
  brands,
  activeBrand,
  assets,
  onBrandCreated,
  onBrandUpdated,
  onBrandDeleted,
  onAssetUploaded,
  onSelectBrand,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<BrandTab>('identity');
  const [draft, setDraft] = useState<BrandProfile | null>(activeBrand);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setDraft(activeBrand);
  }, [activeBrand]);

  const brandAssets = assets.filter((a) => a.brandId === activeBrand?.id);
  const logoAssets = brandAssets.filter((a) => a.kind === 'logo' || a.kind === 'image');
  const musicAssets = brandAssets.filter((a) => a.kind === 'music');

  const updateField = <K extends keyof BrandProfile>(key: K, value: BrandProfile[K]) => {
    if (!draft) return;
    const next = { ...draft, [key]: value };
    setDraft(next);
    if (key === 'primaryFont' || key === 'secondaryFont' || key === 'supportFont') {
      applyBrandFonts(next);
      onBrandUpdated(next);
    }
  };

  const handleSave = async () => {
    if (!draft) return;
    if (!draft.brandName.trim()) {
      onNotify('Nama brand wajib diisi.', 'error');
      return;
    }
    setSaving(true);
    try {
      const updated = await api.updateBrand(draft.id, draft);
      onBrandUpdated(updated);
      onNotify('Profil brand berhasil disimpan ke database lokal.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan profil brand.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateNew = async () => {
    setSaving(true);
    try {
      const created = await api.createBrand(createEmptyBrand());
      onBrandCreated(created);
      onSelectBrand(created.id);
      setActiveTab('identity');
      onNotify('Brand channel baru berhasil ditambahkan.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menambah brand baru.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!draft) return;
    if (brands.length <= 1) {
      onNotify('Minimal harus ada 1 brand aktif di workspace.', 'error');
      return;
    }
    try {
      await api.deleteBrand(draft.id);
      onBrandDeleted(draft.id);
      onNotify(`Brand "${draft.brandName}" dihapus.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menghapus brand.', 'error');
    }
  };

  const handleAddPillar = () => {
    if (!draft) return;
    const next: ContentPillar = {
      id: `pil-${Date.now()}`,
      name: 'Pilar Baru',
      sharePercent: 0,
      description: '',
      exampleTopics: '',
    };
    updateField('contentPillars', [...draft.contentPillars, next]);
  };

  const handleUpdatePillar = (id: string, patch: Partial<ContentPillar>) => {
    if (!draft) return;
    updateField(
      'contentPillars',
      draft.contentPillars.map((p) => (p.id === id ? { ...p, ...patch } : p))
    );
  };

  const handleDeletePillar = (id: string) => {
    if (!draft) return;
    updateField(
      'contentPillars',
      draft.contentPillars.filter((p) => p.id !== id)
    );
  };

  const handleQuickUpload = async (file: File | undefined, kind: 'logo' | 'music') => {
    if (!file || !draft) return;
    setUploading(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const uploaded = await api.uploadAsset({
        brandId: draft.id,
        name: file.name,
        kind,
        mimeType: file.type || (kind === 'music' ? 'audio/mpeg' : 'image/png'),
        dataBase64: dataUrl,
        tags: kind === 'logo' ? 'logo, brand' : 'music, audio',
      });
      onAssetUploaded(uploaded);
      if (kind === 'logo') {
        updateField('logoAssetId', uploaded.id);
      } else {
        updateField('defaultMusicAssetId', uploaded.id);
      }
      onNotify(`${kind === 'logo' ? 'Logo' : 'Musik'} tersimpan lokal dan terhubung ke brand.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal mengunggah aset.', 'error');
    } finally {
      setUploading(false);
    }
  };

  if (!draft) {
    return (
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-10 text-center">
        <h2 className="font-display text-xl font-semibold text-[#111827]">
          Belum ada profil brand
        </h2>
        <p className="mt-2 text-[14px] text-[#4B5563] max-w-md mx-auto">
          Mulai dengan membuat profil Brand Strategy & DNA pertama Anda agar riset pasar, storyboard, dan studio video menyesuaikan karakter brand.
        </p>
        <button
          type="button"
          onClick={handleCreateNew}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#D94826] px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-[#B9381B] transition-colors"
        >
          <Plus className="w-4 h-4" />
          Buat Brand Pertama
        </button>
      </div>
    );
  }

  const totalPillarShare = draft.contentPillars.reduce((sum, p) => sum + (Number(p.sharePercent) || 0), 0);

  return (
    <div className="space-y-6">
      {/* Brand selector row + actions */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[12px] text-[#6B7280] font-medium">
            Tahap 1 · {brands.length} channel tersimpan lokal
          </p>
          <h1 className="font-display text-[28px] font-bold tracking-tight text-[#111827] mt-1">
            {draft.brandName}
          </h1>
          <p className="text-[13px] text-[#4B5563] mt-0.5">
            {draft.instagramUsername || '@belum-diatur'} · {draft.industry || 'Industri belum diisi'} · {draft.businessLocation || 'Lokasi belum diisi'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleCreateNew}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-[13px] font-medium text-[#111827] hover:bg-[#F9FAFB] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Tambah Brand
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-[13px] font-medium text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-4 h-4" />
            Hapus
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D94826] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#B9381B] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Profil'}
          </button>
        </div>
      </div>

      {/* Multi-Brand Quick Switcher Cards */}
      {brands.length > 1 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {brands.map((b) => {
            const active = b.id === draft.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => onSelectBrand(b.id)}
                className={`text-left rounded-lg border px-4 py-3 transition-colors ${
                  active
                    ? 'bg-white border-[#D94826]'
                    : 'bg-white border-[#E5E7EB] hover:border-[#D1D5DB]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[13px] text-[#111827] truncate">
                    {b.brandName}
                  </span>
                  <span
                    className="w-3 h-3 rounded-full shrink-0 border border-black/10"
                    style={{ backgroundColor: b.accentColor || '#D94826' }}
                  />
                </div>
                <p className="text-[12px] text-[#6B7280] mt-0.5 truncate">
                  {b.instagramUsername || b.industry || 'Channel Instagram'}
                </p>
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Section Segmented Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-[#E5E7EB]">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 text-[13px] font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'border-[#D94826] text-[#111827] font-semibold'
                  : 'border-transparent text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Form Panel */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-6">
        {activeTab === 'identity' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Field
              label="Brand Name"
              value={draft.brandName}
              onChange={(v) => updateField('brandName', v)}
              placeholder="Contoh: Kopi Senja Nusantara"
            />
            <Field
              label="Legal Name"
              value={draft.legalName}
              onChange={(v) => updateField('legalName', v)}
              placeholder="Contoh: PT Senja Karya Sangrai"
            />
            <Field
              label="Industry"
              value={draft.industry}
              onChange={(v) => updateField('industry', v)}
              placeholder="Contoh: F&B & Specialty Coffee"
            />
            <Field
              label="Niche"
              value={draft.niche}
              onChange={(v) => updateField('niche', v)}
              placeholder="Contoh: Roastery single-origin lokal"
            />
            <Field
              label="Website"
              value={draft.website}
              onChange={(v) => updateField('website', v)}
              placeholder="https://..."
            />
            <Field
              label="Instagram Username"
              value={draft.instagramUsername}
              onChange={(v) => updateField('instagramUsername', v)}
              placeholder="@namabrand"
            />
            <Field
              label="Business Location"
              value={draft.businessLocation}
              onChange={(v) => updateField('businessLocation', v)}
              placeholder="Contoh: Bandung, Jawa Barat"
              className="md:col-span-2"
            />
            <TextArea
              label="Business Description"
              value={draft.businessDescription}
              onChange={(v) => updateField('businessDescription', v)}
              rows={3}
              className="md:col-span-2"
            />
            <TextArea
              label="Products & Services"
              value={draft.productsAndServices}
              onChange={(v) => updateField('productsAndServices', v)}
              rows={3}
            />
            <TextArea
              label="Unique Selling Proposition (USP)"
              value={draft.usp}
              onChange={(v) => updateField('usp', v)}
              rows={3}
            />
          </div>
        ) : null}

        {activeTab === 'strategy' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Field
              label="Preferred Content Language"
              value={draft.preferredLanguage}
              onChange={(v) => updateField('preferredLanguage', v)}
              placeholder="Contoh: Bahasa Indonesia (santai & hangat)"
            />
            <Field
              label="Brand Voice"
              value={draft.brandVoice}
              onChange={(v) => updateField('brandVoice', v)}
              placeholder="Contoh: Tenang, jujur, informatif"
            />
            <Field
              label="Brand Personality"
              value={draft.brandPersonality}
              onChange={(v) => updateField('brandPersonality', v)}
            />
            <Field
              label="Communication Style"
              value={draft.communicationStyle}
              onChange={(v) => updateField('communicationStyle', v)}
            />
            <TextArea
              label="Brand Positioning"
              value={draft.brandPositioning}
              onChange={(v) => updateField('brandPositioning', v)}
              rows={3}
              className="md:col-span-2"
            />
            <TextArea
              label="Core Brand Messaging"
              value={draft.coreMessaging}
              onChange={(v) => updateField('coreMessaging', v)}
              rows={3}
            />
            <TextArea
              label="Competitor References"
              value={draft.competitorReferences}
              onChange={(v) => updateField('competitorReferences', v)}
              rows={3}
              placeholder="@kompetitor1, @kompetitor2"
            />
          </div>
        ) : null}

        {activeTab === 'audience' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <TextArea
              label="Demographics"
              value={draft.demographics}
              onChange={(v) => updateField('demographics', v)}
              rows={2}
            />
            <TextArea
              label="Geographic Location"
              value={draft.geographicLocation}
              onChange={(v) => updateField('geographicLocation', v)}
              rows={2}
            />
            <TextArea
              label="Audience Interests"
              value={draft.audienceInterests}
              onChange={(v) => updateField('audienceInterests', v)}
              rows={3}
            />
            <TextArea
              label="Audience Needs"
              value={draft.audienceNeeds}
              onChange={(v) => updateField('audienceNeeds', v)}
              rows={3}
            />
            <TextArea
              label="Audience Pain Points"
              value={draft.audiencePainPoints}
              onChange={(v) => updateField('audiencePainPoints', v)}
              rows={3}
            />
            <TextArea
              label="Buying Behavior"
              value={draft.buyingBehavior}
              onChange={(v) => updateField('buyingBehavior', v)}
              rows={3}
            />
            <Field
              label="Customer Awareness Level"
              value={draft.awarenessLevel}
              onChange={(v) => updateField('awarenessLevel', v)}
              placeholder="Unaware / Problem-aware / Solution-aware / Product-aware"
              className="md:col-span-2"
            />
          </div>
        ) : null}

        {activeTab === 'visual' ? (
          <div className="space-y-6">
            {/* Colors */}
            <div>
              <h3 className="text-[14px] font-semibold text-[#111827] mb-3">Palet Warna Brand</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <ColorPicker
                  label="Primary Color"
                  value={draft.primaryColor}
                  onChange={(v) => updateField('primaryColor', v)}
                />
                <ColorPicker
                  label="Secondary Color"
                  value={draft.secondaryColor}
                  onChange={(v) => updateField('secondaryColor', v)}
                />
                <ColorPicker
                  label="Accent Color"
                  value={draft.accentColor}
                  onChange={(v) => updateField('accentColor', v)}
                />
              </div>
            </div>

            {/* Fonts & Voice */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-5 border-t border-[#E5E7EB]">
              <FontField
                label="Primary Font (Display & Judul)"
                value={draft.primaryFont}
                onChange={(v) => updateField('primaryFont', v)}
                listId="ciptagram-primary-fonts"
                sampleText="Judul Utama Brand"
              />
              <FontField
                label="Secondary Font (Body & Teks)"
                value={draft.secondaryFont}
                onChange={(v) => updateField('secondaryFont', v)}
                listId="ciptagram-secondary-fonts"
                sampleText="Paragraf dan caption mudah dibaca"
              />
              <FontField
                label="Support Font (Angka & Aksen)"
                value={draft.supportFont}
                onChange={(v) => updateField('supportFont', v)}
                listId="ciptagram-support-fonts"
                sampleText="01 · 00:12.5 · #Brand"
              />
              <div>
                <label className="block text-[12px] font-medium text-[#374151] mb-1.5">
                  Gemini Voice (TTS)
                </label>
                <select
                  value={draft.geminiVoice}
                  onChange={(e) => updateField('geminiVoice', e.target.value as GeminiVoice)}
                  className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[13px] text-[#111827]"
                >
                  {GEMINI_VOICES.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <Field
                label="Gemini Reading Style"
                value={draft.geminiReadingStyle}
                onChange={(v) => updateField('geminiReadingStyle', v)}
                className="md:col-span-2"
                placeholder="Contoh: Hangat, tenang, artikulatif seperti bercerita"
              />
            </div>

            {/* Reusable Logo & Music Links */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-5 border-t border-[#E5E7EB]">
              <div>
                <label className="block text-[12px] font-medium text-[#374151] mb-1.5">
                  Logo Brand (Aset Lokal)
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={draft.logoAssetId ?? ''}
                    onChange={(e) => updateField('logoAssetId', e.target.value || undefined)}
                    className="flex-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[13px] text-[#111827]"
                  >
                    <option value="">Tidak ada logo dipilih</option>
                    {logoAssets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-[12px] font-medium text-[#111827] hover:bg-[#F3F4F6] cursor-pointer whitespace-nowrap shrink-0">
                    <ImagePlus className="w-4 h-4" />
                    <span>{uploading ? 'Upload...' : 'Unggah'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleQuickUpload(e.target.files?.[0], 'logo')}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#374151] mb-1.5">
                  Musik Latar Default (Aset Lokal)
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={draft.defaultMusicAssetId ?? ''}
                    onChange={(e) => updateField('defaultMusicAssetId', e.target.value || undefined)}
                    className="flex-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[13px] text-[#111827]"
                  >
                    <option value="">Tanpa musik default</option>
                    {musicAssets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-[12px] font-medium text-[#111827] hover:bg-[#F3F4F6] cursor-pointer whitespace-nowrap shrink-0">
                    <Music2 className="w-4 h-4" />
                    <span>{uploading ? 'Upload...' : 'Unggah'}</span>
                    <input
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => handleQuickUpload(e.target.files?.[0], 'music')}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-5 border-t border-[#E5E7EB]">
              <TextArea
                label="Visual Direction"
                value={draft.visualDirection}
                onChange={(v) => updateField('visualDirection', v)}
                rows={3}
              />
              <TextArea
                label="Visual References"
                value={draft.visualReferences}
                onChange={(v) => updateField('visualReferences', v)}
                rows={3}
              />
              <TextArea
                label="Master Flow Prompt (Induk untuk Google Flow Agent)"
                value={draft.masterFlowPrompt}
                onChange={(v) => updateField('masterFlowPrompt', v)}
                rows={4}
                className="md:col-span-2 font-mono text-[12px]"
              />
            </div>
          </div>
        ) : null}

        {activeTab === 'content' ? (
          <div className="space-y-6">
            {/* Content Pillars */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div>
                  <h3 className="text-[14px] font-semibold text-[#111827]">
                    Content Pillars
                  </h3>
                  <p className="text-[12px] text-[#6B7280] mt-0.5 tabular-nums">
                    Total porsi saat ini:{' '}
                    <span
                      className={
                        totalPillarShare === 100
                          ? 'font-semibold text-[#15803D]'
                          : 'font-semibold text-[#B45309]'
                      }
                    >
                      {totalPillarShare}%
                    </span>{' '}
                    {totalPillarShare === 100 ? '(seimbang)' : '(disarankan total 100%)'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddPillar}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12px] font-medium text-[#111827] hover:bg-[#F9FAFB] whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Pilar
                </button>
              </div>

              {/* Distribution Bar */}
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#F3F4F6] mb-4">
                {draft.contentPillars.map((p, idx) => {
                  const colors = ['#1F1B18', '#D94826', '#4B5563', '#D97706', '#0F766E'];
                  return (
                    <div
                      key={p.id}
                      style={{
                        width: `${Math.max(0, p.sharePercent)}%`,
                        backgroundColor: colors[idx % colors.length],
                      }}
                      title={`${p.name}: ${p.sharePercent}%`}
                    />
                  );
                })}
              </div>

              <div className="divide-y divide-[#E5E7EB] border-y border-[#E5E7EB]">
                {draft.contentPillars.map((pillar) => (
                  <div key={pillar.id} className="py-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                    <div className="md:col-span-3">
                      <label className="block text-[11px] text-[#6B7280] mb-1">Nama Pilar</label>
                      <input
                        type="text"
                        value={pillar.name}
                        onChange={(e) => handleUpdatePillar(pillar.id, { name: e.target.value })}
                        className="w-full rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-[13px] font-medium text-[#111827]"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-[11px] text-[#6B7280] mb-1">Share (%)</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={pillar.sharePercent}
                        onChange={(e) =>
                          handleUpdatePillar(pillar.id, { sharePercent: Number(e.target.value) || 0 })
                        }
                        className="w-full rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-[13px] font-mono tabular-nums text-[#111827]"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[11px] text-[#6B7280] mb-1">Deskripsi</label>
                      <input
                        type="text"
                        value={pillar.description}
                        onChange={(e) => handleUpdatePillar(pillar.id, { description: e.target.value })}
                        className="w-full rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-[13px] text-[#111827]"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[11px] text-[#6B7280] mb-1">Contoh Topik</label>
                      <input
                        type="text"
                        value={pillar.exampleTopics}
                        onChange={(e) => handleUpdatePillar(pillar.id, { exampleTopics: e.target.value })}
                        className="w-full rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-[13px] text-[#111827]"
                      />
                    </div>
                    <div className="md:col-span-1 flex md:justify-end pt-5">
                      <button
                        type="button"
                        onClick={() => handleDeletePillar(pillar.id)}
                        className="p-1.5 text-[#6B7280] hover:text-[#B91C1C]"
                        aria-label={`Hapus pilar ${pillar.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
              <Field
                label="Content Categories"
                value={draft.contentCategories}
                onChange={(v) => updateField('contentCategories', v)}
              />
              <Field
                label="Preferred Formats"
                value={draft.preferredFormats}
                onChange={(v) => updateField('preferredFormats', v)}
              />
              <TextArea
                label="CTA Preferences"
                value={draft.ctaPreferences}
                onChange={(v) => updateField('ctaPreferences', v)}
                rows={2}
              />
              <TextArea
                label="Hashtag Preferences"
                value={draft.hashtagPreferences}
                onChange={(v) => updateField('hashtagPreferences', v)}
                rows={2}
              />
              <TextArea
                label="Restricted Topics & Guardrails"
                value={draft.restrictedTopics}
                onChange={(v) => updateField('restrictedTopics', v)}
                rows={3}
                className="md:col-span-2"
              />
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-[#E5E7EB] text-[12px] text-[#6B7280]">
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-[#15803D]" />
                Semua perubahan profil otomatis dikirim ke riset, storyboard, prompt Flow, dan Remotion Studio.
              </span>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};

const Field: React.FC<{
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
}> = ({ label, value, onChange, placeholder, className = '' }) => (
  <div className={className}>
    <label className="block text-[12px] font-medium text-[#374151] mb-1.5">{label}</label>
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[13px] text-[#111827] placeholder:text-[#9CA3AF] hover:border-[#D1D5DB]"
    />
  </div>
);

const TextArea: React.FC<{
  label: string;
  value: string;
  onChange: (val: string) => void;
  rows?: number;
  placeholder?: string;
  className?: string;
}> = ({ label, value, onChange, rows = 3, placeholder, className = '' }) => (
  <div className={className}>
    <label className="block text-[12px] font-medium text-[#374151] mb-1.5">{label}</label>
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      rows={rows}
      placeholder={placeholder}
      className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[13px] text-[#111827] leading-relaxed placeholder:text-[#9CA3AF] hover:border-[#D1D5DB] resize-y"
    />
  </div>
);

const FontField: React.FC<{
  label: string;
  value: string;
  onChange: (val: string) => void;
  listId: string;
  sampleText: string;
}> = ({ label, value, onChange, listId, sampleText }) => (
  <div>
    <label className="block text-[12px] font-medium text-[#374151] mb-1.5">{label}</label>
    <input
      type="text"
      list={listId}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Pilih atau ketik nama Google Font..."
      className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[13px] text-[#111827] hover:border-[#D1D5DB]"
    />
    <datalist id={listId}>
      {CURATED_GOOGLE_FONTS.map((f) => (
        <option key={f.name} value={f.name}>
          {f.category}
        </option>
      ))}
    </datalist>
    <p
      className="mt-1.5 text-[12px] text-[#4B5563] truncate"
      style={{ fontFamily: `"${value}", sans-serif` }}
    >
      {sampleText}
    </p>
  </div>
);

const ColorPicker: React.FC<{
  label: string;
  value: string;
  onChange: (val: string) => void;
}> = ({ label, value, onChange }) => (
  <div className="flex items-center gap-3 rounded-lg border border-[#E5E7EB] px-3 py-2">
    <input
      type="color"
      value={value || '#111827'}
      onChange={(e) => onChange(e.target.value)}
      className="w-8 h-8 rounded border border-[#E5E7EB] bg-transparent cursor-pointer shrink-0"
    />
    <div className="min-w-0 flex-1">
      <p className="text-[11px] text-[#6B7280]">{label}</p>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full font-mono text-[13px] text-[#111827] uppercase focus:outline-none"
      />
    </div>
  </div>
);
