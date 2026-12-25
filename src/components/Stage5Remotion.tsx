import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Captions,
  Check,
  Code2,
  Copy,
  Download,
  GripVertical,
  ImagePlus,
  Layers,
  ListVideo,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AspectRatio,
  BrandProfile,
  LocalAsset,
  MotionEasingId,
  OverlayEffect,
  RenderQueueJob,
  SceneGraphicElement,
  SceneMotion,
  SceneTransition,
  SceneVisualMode,
  StoryboardProject,
  StoryboardScene,
  SubtitleStyle,
  VideoOutputStyle,
} from '../types';
import { api, fileToDataUrl, formatTimecode } from '../lib/api';
import {
  buildDefaultRemotionCode,
  downloadRemotionProjectZip,
  exportSubtitlesSrt,
  exportSubtitlesVtt,
  getResolutionDimensions,
  triggerBlobDownload,
} from '../lib/remotionGenerator';
import {
  preloadSceneImages,
  renderCompositionFrame,
  renderStoryboardToWebM,
} from '../lib/videoRenderer';
import { applyBrandFonts, CURATED_GOOGLE_FONTS } from '../lib/brandFonts';
import {
  BUNDLED_OFFLINE_PACKAGES,
  directScenesByIntent,
  MOTION_EASING_OPTIONS,
  MOTION_PRESET_PACKS,
  type MotionPresetPack,
} from '../lib/motionPlugins';
import {
  buildRemotionSkillMarkdown,
  DEFAULT_ENABLED_SKILL_IDS,
  getActiveSkillModules,
  REMOTION_SKILL_MODULES,
  REMOTION_SKILL_VERSION,
} from '../lib/remotionSkill';

interface Stage5RemotionProps {
  activeBrand: BrandProfile | null;
  storyboard: StoryboardProject | null;
  assets: LocalAsset[];
  renderQueue: RenderQueueJob[];
  onBrandUpdated?: (brand: BrandProfile) => void;
  onStoryboardUpdated: (sb: StoryboardProject) => void;
  onAssetUploaded: (asset: LocalAsset) => void;
  onQueueChanged: React.Dispatch<React.SetStateAction<RenderQueueJob[]>>;
  onRefreshApiSummary: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  pendingAutoGenStyle?: VideoOutputStyle | null;
  onAutoGenConsumed?: () => void;
}

const OUTPUT_STYLES: VideoOutputStyle[] = [
  'Promo Video',
  'Motion Graphic',
  'Animation',
  'Education Motion',
  'Image Motion',
];

const TRANSITIONS: Array<{ id: SceneTransition; label: string }> = [
  { id: 'fade', label: 'Fade Halus' },
  { id: 'slide-left', label: 'Slide Kiri' },
  { id: 'slide-up', label: 'Slide Atas' },
  { id: 'zoom-crossfade', label: 'Zoom Crossfade' },
  { id: 'wipe-diagonal', label: 'Wipe Diagonal' },
  { id: 'blur-morph', label: 'Blur Morph' },
  { id: 'film-burn', label: 'Film Burn' },
  { id: 'spin-reveal', label: 'Spin Reveal' },
  { id: 'iris-circle', label: 'Iris Circle' },
  { id: 'glitch-slice', label: 'Glitch Slice' },
];

const MOTIONS: Array<{ id: SceneMotion; label: string }> = [
  { id: 'ken-burns-in', label: 'Ken Burns In' },
  { id: 'ken-burns-out', label: 'Ken Burns Out' },
  { id: 'parallax-pan', label: 'Parallax Pan' },
  { id: 'kinetic-bounce', label: 'Kinetic Bounce' },
  { id: 'elastic-scale', label: 'Elastic Scale' },
  { id: 'floating-drift', label: 'Floating Drift' },
  { id: 'pulse-beat', label: 'Pulse Beat' },
  { id: 'handheld-noise', label: 'Handheld Noise' },
  { id: 'spring-pop', label: 'Spring Pop' },
  { id: 'tilt-3d-sweep', label: 'Tilt 3D Sweep' },
  { id: 'static', label: 'Statis' },
];

const OVERLAY_PLUGINS: Array<{ id: OverlayEffect; label: string; desc: string }> = [
  { id: 'scanlines', label: 'Cyber Scanlines', desc: 'Garis layar & sweep halus untuk teknologi/AI' },
  { id: 'data-rain', label: 'Micro Data Stream', desc: 'Aliran kode mikro minimalis untuk SaaS/dev' },
  { id: 'radar-sweep', label: 'Radar Corner Pulse', desc: 'Jarum radar sudut untuk fintech/hardware' },
  { id: 'aurora-flow', label: 'Aurora Noise Flow', desc: 'Aliran warna organik (simplex-noise)' },
  { id: 'kinetic-waves', label: 'Kinetic Wave Ribbon', desc: 'Gelombang dinamis di tepi bawah' },
  { id: 'corner-brackets', label: 'Studio Frame Brackets', desc: 'Sudut viewfinder arsitektural' },
  { id: 'confetti-drift', label: 'Micro Confetti Shapes', desc: 'Geometris ringan untuk promo' },
  { id: 'vignette', label: 'Vignette Sinematik', desc: 'Bingkai gelap halus di tepi layar' },
  { id: 'film-grain', label: 'Film Grain 35mm', desc: 'Tekstur analog bergerak ringan' },
  { id: 'light-leak', label: 'Light Leak Hangat', desc: 'Kilatan cahaya samping natural' },
  { id: 'gradient-mesh', label: 'Brand Gradient Mesh', desc: 'Pendar warna aksen brand' },
  { id: 'progress-bar', label: 'Top Progress Bar', desc: 'Indikator durasi di tepi atas' },
  { id: 'waveform', label: 'Audio Waveform', desc: 'Spektrum suara dinamis' },
  { id: 'lower-third', label: 'Lower Third Brand', desc: 'Identitas nama & handle brand' },
  { id: 'particles', label: 'Particle Dust', desc: 'Partikel cahaya melayang lembut' },
];

const SUBTITLE_STYLES: Array<{ id: SubtitleStyle; label: string }> = [
  { id: 'karaoke-highlight', label: 'Sorot Aksen' },
  { id: 'boxed-caption', label: 'Kotak Gelap' },
  { id: 'bold-reels', label: 'Bold Reels' },
  { id: 'editorial-clean', label: 'Editorial Bersih' },
];

type InspectorTab = 'layer' | 'effects' | 'voice' | 'subtitles' | 'code' | 'skill';

export const Stage5Remotion: React.FC<Stage5RemotionProps> = ({
  activeBrand,
  storyboard,
  assets,
  renderQueue,
  onBrandUpdated,
  onStoryboardUpdated,
  onAssetUploaded,
  onQueueChanged,
  onRefreshApiSummary,
  onNotify,
  pendingAutoGenStyle,
  onAutoGenConsumed,
}) => {
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('layer');
  const [selectedSceneIdx, setSelectedSceneIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [generatingScript, setGeneratingScript] = useState(false);
  const [generatingCode, setGeneratingCode] = useState(false);
  const [generatingSub, setGeneratingSub] = useState(false);
  const [generatingVoiceSceneId, setGeneratingVoiceSceneId] = useState<string | null>(null);
  const [batchVoiceRunning, setBatchVoiceRunning] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedSkill, setCopiedSkill] = useState(false);
  const [queueRunningIds, setQueueRunningIds] = useState<Record<string, boolean>>({});
  const [renderedDownloads, setRenderedDownloads] = useState<Record<string, { url: string; filename: string }>>({});
  const [uploadingBgImage, setUploadingBgImage] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImageInputRef = useRef<HTMLInputElement | null>(null);
  const imagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const logoRef = useRef<HTMLImageElement | null>(null);
  const playTimeRef = useRef(0);
  const lastFrameTsRef = useRef<number | null>(null);
  const audioVoRef = useRef<HTMLAudioElement | null>(null);
  const audioMusicRef = useRef<HTMLAudioElement | null>(null);
  const activeVoSceneRef = useRef<string | null>(null);
  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());

  const totalDurationSec = useMemo(() => {
    if (!storyboard) return 0;
    return Math.max(1, storyboard.scenes.reduce((s, sc) => s + (Number(sc.durationSec) || 0), 0));
  }, [storyboard]);

  const musicAssets = assets.filter((a) => (!activeBrand || a.brandId === activeBrand.id) && a.kind === 'music');
  const logoAsset = assets.find((a) => a.id === activeBrand?.logoAssetId);
  const selectedMusicAsset = assets.find((a) => a.id === storyboard?.remotionConfig.musicAssetId);

  const dims = storyboard
    ? getResolutionDimensions(storyboard.remotionConfig.aspectRatio, storyboard.remotionConfig.resolution)
    : { width: 1080, height: 1920 };

  // Preload images for canvas playback
  useEffect(() => {
    if (!storyboard) return;
    let cancelled = false;
    preloadSceneImages(storyboard, logoAsset?.url).then(({ images, logoImage }) => {
      if (cancelled) return;
      imagesRef.current = images;
      logoRef.current = logoImage;
      drawAtTime(playTimeRef.current);
    });
    return () => {
      cancelled = true;
    };
  }, [storyboard?.id, storyboard?.scenes, logoAsset?.url]);

  const drawAtTime = useCallback(
    (timeSec: number) => {
      if (!canvasRef.current || !storyboard || !activeBrand) return;
      const ctx = canvasRef.current.getContext('2d');
      if (!ctx) return;
      renderCompositionFrame({
        ctx,
        width: canvasRef.current.width,
        height: canvasRef.current.height,
        timeSec,
        totalDurationSec,
        storyboard,
        brand: activeBrand,
        images: imagesRef.current,
        logoImage: logoRef.current,
      });
    },
    [storyboard, activeBrand, totalDurationSec]
  );

  useEffect(() => {
    drawAtTime(currentTime);
  }, [currentTime, storyboard, activeBrand, drawAtTime]);

  // Redraw canvas automatically after active brand web fonts finish loading
  useEffect(() => {
    if (!activeBrand) return;
    let cancelled = false;
    applyBrandFonts(activeBrand).then(() => {
      if (!cancelled) {
        drawAtTime(playTimeRef.current);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeBrand?.primaryFont, activeBrand?.secondaryFont, activeBrand?.supportFont, drawAtTime]);

  // Playback loop synced with voiceovers (1s leading silence + VO + 1s trailing silence) & music
  useEffect(() => {
    if (!isPlaying || !storyboard) {
      lastFrameTsRef.current = null;
      audioVoRef.current?.pause();
      audioMusicRef.current?.pause();
      return;
    }

    if (audioMusicRef.current && selectedMusicAsset?.url) {
      audioMusicRef.current.volume = storyboard.remotionConfig.musicVolume ?? 0.22;
      audioMusicRef.current.play().catch(() => undefined);
    }

    let rafId = 0;
    const tick = (now: number) => {
      if (lastFrameTsRef.current === null) {
        lastFrameTsRef.current = now;
      }
      const delta = (now - lastFrameTsRef.current) / 1000;
      lastFrameTsRef.current = now;

      let next = playTimeRef.current + delta;
      if (next >= totalDurationSec) {
        next = 0;
        activeVoSceneRef.current = null;
      }
      playTimeRef.current = next;
      setCurrentTime(next);

      // Trigger matching scene voiceover audio clip with 1s leading silence & 1s trailing silence
      let cursor = 0;
      for (const sc of storyboard.scenes) {
        if (next >= cursor && next < cursor + sc.durationSec) {
          const localTime = next - cursor;
          const leadSilence = sc.voiceoverUrl ? (sc.voiceoverLeadSilenceSec ?? 1) : 0;
          const tailSilence = sc.voiceoverUrl ? (sc.voiceoverTailSilenceSec ?? 1) : 0;
          const voWindowEnd = sc.durationSec - tailSilence;
          const voOffset = localTime - leadSilence;
          const inVoiceWindow = Boolean(sc.voiceoverUrl) && voOffset >= 0 && localTime < voWindowEnd;

          if (!inVoiceWindow) {
            if (activeVoSceneRef.current === sc.id) {
              audioVoRef.current?.pause();
              activeVoSceneRef.current = null;
            }
          } else if (activeVoSceneRef.current !== sc.id) {
            activeVoSceneRef.current = sc.id;
            if (audioVoRef.current && sc.voiceoverUrl) {
              audioVoRef.current.pause();
              audioVoRef.current.src = sc.voiceoverUrl;
              audioVoRef.current.currentTime = Math.max(0, voOffset);
              audioVoRef.current.volume = storyboard.remotionConfig.voiceoverVolume ?? 1;
              audioVoRef.current.play().catch(() => undefined);
            }
          }
          break;
        }
        cursor += sc.durationSec;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, storyboard, totalDurationSec, selectedMusicAsset?.url]);

  // Auto-generate Remotion script when entering studio from Storyboard > Buat Video style picker
  useEffect(() => {
    if (!pendingAutoGenStyle || !storyboard || generatingCode) return;
    let cancelled = false;
    setInspectorTab('code');
    setGeneratingCode(true);
    onAutoGenConsumed?.();

    (async () => {
      try {
        const nextSb: StoryboardProject = {
          ...storyboard,
          remotionConfig: {
            ...storyboard.remotionConfig,
            outputStyle: pendingAutoGenStyle,
          },
        };
        await api.updateStoryboard(storyboard.id, nextSb);
        const res = await api.generateRemotionCode(storyboard.id, pendingAutoGenStyle, {
          enabledSkillModules: storyboard.remotionConfig.enabledSkillModules,
          customSkillRules: storyboard.remotionConfig.customSkillRules,
        });
        if (!cancelled) {
          onStoryboardUpdated({
            ...nextSb,
            remotionConfig: {
              ...nextSb.remotionConfig,
              generatedCode: res.code,
              generatedCodeAt: new Date().toISOString(),
            },
          });
          onRefreshApiSummary();
          onNotify(
            `Script Remotion "${pendingAutoGenStyle}" dibuat dengan skill (${res.appliedSkillModules?.length ?? REMOTION_SKILL_MODULES.length} modul · ${res.usedKeyName}).`
          );
        }
      } catch (err) {
        if (!cancelled) {
          onRefreshApiSummary();
          onNotify(
            err instanceof Error
              ? `Mode ${pendingAutoGenStyle} aktif, namun generasi script AI gagal: ${err.message}`
              : 'Gagal menggenerasi script Remotion otomatis.',
            'error'
          );
        }
      } finally {
        if (!cancelled) {
          setGeneratingCode(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pendingAutoGenStyle]);

  if (!storyboard || !activeBrand) {
    return (
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-10 text-center">
        <h2 className="font-display text-lg font-semibold text-[#111827]">
          Belum ada storyboard aktif
        </h2>
        <p className="text-[13px] text-[#6B7280] mt-1">
          Pilih atau buat storyboard di Tahap 3 terlebih dahulu untuk membuka Remotion Video Studio.
        </p>
      </div>
    );
  }

  const safeSceneIdx = Math.min(selectedSceneIdx, Math.max(0, storyboard.scenes.length - 1));
  const selectedScene = storyboard.scenes[safeSceneIdx];
  const cfg = storyboard.remotionConfig;
  const remotionCode = cfg.generatedCode || buildDefaultRemotionCode(storyboard, activeBrand);

  const previewW =
    cfg.aspectRatio === '9:16'
      ? 540
      : cfg.aspectRatio === '4:5'
      ? 600
      : cfg.aspectRatio === '1:1'
      ? 640
      : 800;
  const previewH =
    cfg.aspectRatio === '9:16'
      ? 960
      : cfg.aspectRatio === '4:5'
      ? 750
      : cfg.aspectRatio === '1:1'
      ? 640
      : 450;

  const updateConfig = (patch: Partial<StoryboardProject['remotionConfig']>) => {
    onStoryboardUpdated({
      ...storyboard,
      remotionConfig: { ...cfg, ...patch },
    });
  };

  const updateScene = (idx: number, patch: Partial<StoryboardScene>) => {
    const next = storyboard.scenes.map((sc, i) => (i === idx ? { ...sc, ...patch } : sc));
    onStoryboardUpdated({ ...storyboard, scenes: next });
  };

  const toggleOverlay = (id: OverlayEffect) => {
    const exists = cfg.activeOverlays.includes(id);
    updateConfig({
      activeOverlays: exists
        ? cfg.activeOverlays.filter((o) => o !== id)
        : [...cfg.activeOverlays, id],
    });
  };

  const applyMotionPresetPack = async (pack: MotionPresetPack) => {
    const updatedScenes = storyboard.scenes.map((sc, idx) => ({
      ...sc,
      transition: pack.defaultTransition,
      motion: pack.defaultMotion,
      easingCurve: pack.easing,
      graphicElement: pack.graphicsPalette[idx % pack.graphicsPalette.length],
      backdropBlurPx: sc.useImage !== false ? (sc.backdropBlurPx ?? 4) : sc.backdropBlurPx,
    }));
    onStoryboardUpdated({
      ...storyboard,
      scenes: updatedScenes,
      remotionConfig: {
        ...cfg,
        defaultEasing: pack.easing,
        activeOverlays: pack.overlays,
      },
    });
    if (onBrandUpdated && activeBrand) {
      const nextBrand: BrandProfile = {
        ...activeBrand,
        primaryFont: pack.recommendedDisplayFont,
        secondaryFont: pack.recommendedBodyFont,
        supportFont: pack.recommendedSupportFont,
      };
      onBrandUpdated(nextBrand);
      try {
        await api.updateBrand(activeBrand.id, nextBrand);
      } catch {
        // silent offline persistence fallback
      }
    }
    onNotify(`Paket sektor "${pack.name}" diterapkan ke ${updatedScenes.length} scene.`);
  };

  const handleBrandFontChange = async (
    key: 'primaryFont' | 'secondaryFont' | 'supportFont',
    value: string
  ) => {
    if (!activeBrand || !onBrandUpdated) return;
    const nextBrand: BrandProfile = { ...activeBrand, [key]: value };
    onBrandUpdated(nextBrand);
    try {
      await api.updateBrand(activeBrand.id, nextBrand);
    } catch {
      // keep live client change even when offline
    }
  };

  const setAllScenesUseImage = (enabled: boolean) => {
    const nextScenes = storyboard.scenes.map((sc) => ({
      ...sc,
      useImage: enabled && Boolean(sc.imageUrl),
      backdropBlurPx: enabled ? (sc.backdropBlurPx ?? 4) : sc.backdropBlurPx,
      overlayOpacity: enabled ? Math.max(0.58, sc.overlayOpacity ?? 0.62) : sc.overlayOpacity,
    }));
    onStoryboardUpdated({ ...storyboard, scenes: nextScenes });
    onNotify(
      enabled
        ? 'Gambar diaktifkan sebagai latar belakang di semua scene.'
        : 'Semua scene beralih ke latar grafis/motion murni.'
    );
  };

  const applyCurrentImageToAllScenes = () => {
    const current = storyboard.scenes[safeSceneIdx];
    if (!current?.imageUrl) return;
    const nextScenes = storyboard.scenes.map((sc) => ({
      ...sc,
      imageUrl: current.imageUrl,
      useImage: true,
      backdropBlurPx: sc.backdropBlurPx ?? current.backdropBlurPx ?? 4,
      overlayOpacity: sc.overlayOpacity ?? current.overlayOpacity ?? 0.62,
    }));
    onStoryboardUpdated({ ...storyboard, scenes: nextScenes });
    onNotify('Gambar latar ini diterapkan ke semua scene.');
  };

  const handleUploadSceneBgImage = async (file: File | null) => {
    if (!file || !activeBrand) return;
    if (!file.type.startsWith('image/')) {
      onNotify('File harus berupa gambar (JPG, PNG, WebP, dll).', 'error');
      return;
    }
    setUploadingBgImage(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const uploaded = await api.uploadAsset({
        brandId: activeBrand.id,
        name: file.name,
        kind: 'image',
        mimeType: file.type,
        dataBase64: dataUrl,
        tags: 'remotion-backdrop',
      });
      onAssetUploaded(uploaded);
      const current = storyboard.scenes[safeSceneIdx];
      updateScene(safeSceneIdx, {
        imageUrl: uploaded.url,
        useImage: true,
        backdropBlurPx: current?.backdropBlurPx ?? 4,
        overlayOpacity: current?.overlayOpacity ?? 0.62,
      });
      onNotify(`Gambar "${uploaded.name}" ditambahkan ke aset brand & scene ${safeSceneIdx + 1}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal mengunggah gambar latar.', 'error');
    } finally {
      setUploadingBgImage(false);
      if (bgImageInputRef.current) bgImageInputRef.current.value = '';
    }
  };

  const applyIntentDirection = (targetStyle: VideoOutputStyle, notifyMsg?: string) => {
    const directed = directScenesByIntent(
      storyboard.scenes,
      targetStyle,
      activeBrand.primaryColor || '#111827'
    );
    onStoryboardUpdated({
      ...storyboard,
      scenes: directed.scenes,
      remotionConfig: {
        ...cfg,
        outputStyle: targetStyle,
        videoScriptSummary: directed.summary,
        videoScriptStyle: targetStyle,
        videoScriptAt: new Date().toISOString(),
        activeOverlays: directed.recommendedOverlays,
      },
    });
    onNotify(
      notifyMsg ??
        `Grafis ${directed.scenes.length} scene otomatis disesuaikan untuk gaya "${targetStyle}".`
    );
  };

  const handleRunAiScriptDirector = async () => {
    setGeneratingScript(true);
    try {
      await api.updateStoryboard(storyboard.id, storyboard);
      const res = await api.generateRemotionScript(storyboard.id, cfg.outputStyle);
      onStoryboardUpdated(res.storyboard);
      onRefreshApiSummary();
      onNotify(
        `Skrip arahan & grafis AI "${cfg.outputStyle}" berhasil dibuat (${res.usedKeyName}).`
      );
    } catch (err) {
      onRefreshApiSummary();
      onNotify(
        err instanceof Error ? err.message : 'Gagal menyusun skrip arahan AI.',
        'error'
      );
    } finally {
      setGeneratingScript(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = await api.updateStoryboard(storyboard.id, storyboard);
      onStoryboardUpdated(saved);
      onNotify('Konfigurasi Remotion Studio disimpan lokal.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan proyek.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSeek = (val: number) => {
    const clamped = Math.max(0, Math.min(totalDurationSec, val));
    playTimeRef.current = clamped;
    activeVoSceneRef.current = null;
    setCurrentTime(clamped);
  };

  // Drag-and-drop timeline clip reorder
  const handleDropScene = (targetIdx: number) => {
    if (dragIdx === null || dragIdx === targetIdx) {
      setDragIdx(null);
      return;
    }
    const copy = [...storyboard.scenes];
    const [moved] = copy.splice(dragIdx, 1);
    copy.splice(targetIdx, 0, moved);
    const renumbered = copy.map((s, i) => ({ ...s, sceneNumber: i + 1 }));
    onStoryboardUpdated({ ...storyboard, scenes: renumbered });
    setSelectedSceneIdx(targetIdx);
    setDragIdx(null);
    onNotify('Urutan scene di timeline diperbarui.');
  };

  const handleGenerateCode = async () => {
    setGeneratingCode(true);
    try {
      await api.updateStoryboard(storyboard.id, storyboard);
      const res = await api.generateRemotionCode(storyboard.id, cfg.outputStyle, {
        enabledSkillModules: cfg.enabledSkillModules,
        customSkillRules: cfg.customSkillRules,
      });
      updateConfig({
        generatedCode: res.code,
        generatedCodeAt: new Date().toISOString(),
      });
      onRefreshApiSummary();
      onNotify(
        `Kode Remotion (${cfg.outputStyle}) siap dengan ${res.appliedSkillModules?.length ?? activeSkillModules.length} modul skill (${res.usedKeyName}).`
      );
    } catch (err) {
      onRefreshApiSummary();
      onNotify(err instanceof Error ? err.message : 'Gagal membuat kode Remotion.', 'error');
    } finally {
      setGeneratingCode(false);
    }
  };

  const activeSkillIds =
    cfg.enabledSkillModules && cfg.enabledSkillModules.length > 0
      ? cfg.enabledSkillModules
      : DEFAULT_ENABLED_SKILL_IDS;
  const activeSkillModules = getActiveSkillModules(activeSkillIds);

  const toggleSkillModule = (moduleId: string, required?: boolean) => {
    if (required) return;
    const exists = activeSkillIds.includes(moduleId);
    const next = exists
      ? activeSkillIds.filter((id) => id !== moduleId)
      : [...activeSkillIds, moduleId];
    updateConfig({ enabledSkillModules: next });
  };

  const handleGenerateSingleVoice = async (scene: StoryboardScene) => {
    setGeneratingVoiceSceneId(scene.id);
    try {
      const res = await api.generateVoiceover({
        storyboardId: storyboard.id,
        sceneId: scene.id,
        text: scene.narration || scene.headline,
        voice: activeBrand.geminiVoice,
        readingStyle: activeBrand.geminiReadingStyle,
      });
      onAssetUploaded(res.asset);
      if (res.storyboard) {
        onStoryboardUpdated(res.storyboard);
      } else {
        const nextScenes = storyboard.scenes.map((s) =>
          s.id === scene.id
            ? {
                ...s,
                voiceoverAssetId: res.asset.id,
                voiceoverUrl: res.asset.url,
                voiceoverDurationSec: res.durationSec,
                voiceoverLeadSilenceSec: 1,
                voiceoverTailSilenceSec: 1,
                durationSec: res.sceneDurationSec,
              }
            : s
        );
        onStoryboardUpdated({ ...storyboard, scenes: nextScenes });
      }
      onRefreshApiSummary();
      onNotify(
        `VO Scene ${scene.sceneNumber} siap · Durasi otomatis diset ${res.sceneDurationSec.toFixed(1)}s (1s hening + ${res.durationSec.toFixed(1)}s suara + 1s hening).`
      );
    } catch (err) {
      onRefreshApiSummary();
      onNotify(err instanceof Error ? err.message : 'Gagal membuat voiceover AI.', 'error');
    } finally {
      setGeneratingVoiceSceneId(null);
    }
  };

  const handleBatchVoiceovers = async () => {
    setBatchVoiceRunning(true);
    let latestStoryboard = storyboard;
    let okCount = 0;
    try {
      for (let i = 0; i < latestStoryboard.scenes.length; i++) {
        const sc = latestStoryboard.scenes[i];
        setGeneratingVoiceSceneId(sc.id);
        const res = await api.generateVoiceover({
          storyboardId: latestStoryboard.id,
          sceneId: sc.id,
          text: sc.narration || sc.headline,
          voice: activeBrand.geminiVoice,
          readingStyle: activeBrand.geminiReadingStyle,
        });
        onAssetUploaded(res.asset);
        if (res.storyboard) {
          latestStoryboard = res.storyboard;
          onStoryboardUpdated(res.storyboard);
        } else {
          const updatedScenes = latestStoryboard.scenes.map((s) =>
            s.id === sc.id
              ? {
                  ...s,
                  voiceoverAssetId: res.asset.id,
                  voiceoverUrl: res.asset.url,
                  voiceoverDurationSec: res.durationSec,
                  voiceoverLeadSilenceSec: 1,
                  voiceoverTailSilenceSec: 1,
                  durationSec: res.sceneDurationSec,
                }
              : s
          );
          latestStoryboard = { ...latestStoryboard, scenes: updatedScenes };
          onStoryboardUpdated(latestStoryboard);
        }
        okCount++;
      }
      onRefreshApiSummary();
      onNotify(`${okCount} voiceover AI siap · Semua durasi timeline tersinkron (1s hening awal & akhir).`);
    } catch (err) {
      onRefreshApiSummary();
      onNotify(
        `Berhenti setelah ${okCount} scene: ${err instanceof Error ? err.message : 'gagal'}`,
        'error'
      );
    } finally {
      setGeneratingVoiceSceneId(null);
      setBatchVoiceRunning(false);
    }
  };

  const handleGenerateSubtitles = async () => {
    setGeneratingSub(true);
    try {
      const res = await api.generateSubtitles(storyboard.id);
      onStoryboardUpdated({ ...storyboard, subtitles: res.subtitles });
      onRefreshApiSummary();
      onNotify(`${res.subtitles.length} cue subtitle otomatis siap (${res.usedKeyName}).`);
    } catch (err) {
      onRefreshApiSummary();
      onNotify(err instanceof Error ? err.message : 'Gagal membuat auto-subtitle.', 'error');
    } finally {
      setGeneratingSub(false);
    }
  };

  // Render Queue Handlers
  const handleEnqueueRender = async (outputFormat: 'webm' | 'remotion-zip') => {
    try {
      const job = await api.addRenderJob({
        storyboardId: storyboard.id,
        brandId: activeBrand.id,
        title: `${storyboard.title} (${cfg.outputStyle})`,
        outputStyle: cfg.outputStyle,
        resolution: cfg.resolution,
        aspectRatio: cfg.aspectRatio,
        durationSec: totalDurationSec,
        outputFormat,
      });
      onQueueChanged((prev) => [job, ...prev]);
      onNotify(`Ditambahkan ke antrian render (${outputFormat === 'remotion-zip' ? 'Paket Remotion 4K' : `Video ${cfg.resolution}`}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menambah antrian.', 'error');
    }
  };

  const runQueueJob = async (job: RenderQueueJob) => {
    if (queueRunningIds[job.id]) return;
    setQueueRunningIds((prev) => ({ ...prev, [job.id]: true }));
    const controller = new AbortController();
    abortControllersRef.current.set(job.id, controller);

    try {
      const renderingState = await api.updateRenderJob(job.id, { status: 'rendering', progress: 5 });
      onQueueChanged((prev) => prev.map((j) => (j.id === job.id ? renderingState : j)));

      if (job.outputFormat === 'remotion-zip') {
        await downloadRemotionProjectZip(storyboard, activeBrand);
        const done = await api.updateRenderJob(job.id, {
          status: 'completed',
          progress: 100,
          completedAt: new Date().toISOString(),
        });
        onQueueChanged((prev) => prev.map((j) => (j.id === job.id ? done : j)));
        onNotify(`Paket Remotion 4K "${job.title}" berhasil diunduh.`);
      } else {
        const targetDims = getResolutionDimensions(job.aspectRatio, job.resolution);
        const blob = await renderStoryboardToWebM({
          storyboard,
          brand: activeBrand,
          logoUrl: logoAsset?.url,
          resolutionWidth: targetDims.width,
          resolutionHeight: targetDims.height,
          fps: 30,
          signal: controller.signal,
          onProgress: (pct) => {
            onQueueChanged((prev) =>
              prev.map((j) => (j.id === job.id ? { ...j, status: 'rendering', progress: pct } : j))
            );
          },
        });
        const dlUrl = URL.createObjectURL(blob);
        const filename = `${storyboard.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${job.resolution}.webm`;
        setRenderedDownloads((prev) => ({ ...prev, [job.id]: { url: dlUrl, filename } }));
        const done = await api.updateRenderJob(job.id, {
          status: 'completed',
          progress: 100,
          completedAt: new Date().toISOString(),
        });
        onQueueChanged((prev) => prev.map((j) => (j.id === job.id ? done : j)));
        onNotify(`Render video "${job.title}" selesai dan siap diunduh.`);
      }
    } catch (err) {
      const failed = await api.updateRenderJob(job.id, {
        status: controller.signal.aborted ? 'cancelled' : 'failed',
        error: err instanceof Error ? err.message : 'Gagal render',
      });
      onQueueChanged((prev) => prev.map((j) => (j.id === job.id ? failed : j)));
      onNotify(err instanceof Error ? err.message : 'Render gagal.', 'error');
    } finally {
      abortControllersRef.current.delete(job.id);
      setQueueRunningIds((prev) => {
        const next = { ...prev };
        delete next[job.id];
        return next;
      });
    }
  };

  const runAllQueued = async () => {
    const queued = renderQueue.filter((j) => j.status === 'queued');
    if (queued.length === 0) {
      onNotify('Tidak ada job berstatus menunggu di antrian.', 'error');
      return;
    }
    await Promise.all(queued.map((j) => runQueueJob(j)));
  };

  const handleDeleteJob = async (id: string) => {
    abortControllersRef.current.get(id)?.abort();
    await api.deleteRenderJob(id);
    onQueueChanged((prev) => prev.filter((j) => j.id !== id));
  };

  const brandQueue = renderQueue.filter((j) => j.brandId === activeBrand.id);

  return (
    <div className="space-y-5">
      {/* Hidden audio elements for synced playback */}
      <audio ref={audioVoRef} className="hidden" />
      <audio
        ref={audioMusicRef}
        src={selectedMusicAsset?.url}
        loop
        className="hidden"
      />

      {/* Top Studio Header */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <p className="text-[12px] text-[#6B7280] font-medium">
            Tahap 5 · {storyboard.title} · {dims.width}×{dims.height} ({cfg.resolution}) · 30fps
          </p>
          <h1 className="font-display text-[28px] font-bold tracking-tight text-[#111827] mt-1">
            Remotion Video Studio
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={cfg.outputStyle}
            onChange={(e) => applyIntentDirection(e.target.value as VideoOutputStyle)}
            className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[13px] font-medium"
            aria-label="Gaya output video"
          >
            {OUTPUT_STYLES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleRunAiScriptDirector}
            disabled={generatingScript}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[13px] font-medium text-[#111827] hover:bg-[#FEF2EE] hover:border-[#D94826]/40 disabled:opacity-60 whitespace-nowrap shrink-0"
            title="Biarkan AI menyusun arahan grafis, visualMode, dan motionCue per scene"
          >
            {generatingScript ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#D94826]" />
            ) : (
              <Sparkles className="w-4 h-4 text-[#D94826]" />
            )}
            {generatingScript ? 'Menyusun...' : 'Skrip AI'}
          </button>

          <select
            value={cfg.aspectRatio}
            onChange={(e) => updateConfig({ aspectRatio: e.target.value as AspectRatio })}
            className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[13px] font-mono"
            aria-label="Rasio aspek video"
          >
            <option value="9:16">9:16</option>
            <option value="4:5">4:5</option>
            <option value="1:1">1:1</option>
            <option value="16:9">16:9</option>
          </select>

          <select
            value={cfg.resolution}
            onChange={(e) => updateConfig({ resolution: e.target.value as '1080p' | '4K' })}
            className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[13px] font-mono"
            aria-label="Resolusi export"
          >
            <option value="1080p">1080p</option>
            <option value="4K">4K UHD</option>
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
            onClick={() => handleEnqueueRender('webm')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D94826] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#B9381B] whitespace-nowrap shrink-0"
          >
            <ListVideo className="w-4 h-4" />
            Masuk Antrian Render
          </button>
        </div>
      </div>

      {/* Legacy project notice when storyboard lacks per-scene graphic/script direction */}
      {!cfg.videoScriptSummary ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] px-4 py-3 text-[12.5px] text-[#92400E]">
          <p>
            Proyek ini dibuat dengan alur lama (belum memiliki arahan grafis per scene). Sesuaikan grafis berdasarkan maksud tiap scene sekarang:
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => applyIntentDirection(cfg.outputStyle)}
              className="rounded-lg bg-[#92400E] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#78350F] whitespace-nowrap"
            >
              Sesuaikan Otomatis (Offline)
            </button>
            <button
              type="button"
              onClick={handleRunAiScriptDirector}
              disabled={generatingScript}
              className="rounded-lg border border-[#92400E]/30 bg-white px-3 py-1.5 text-[12px] font-semibold text-[#92400E] hover:bg-[#FEF3C7] disabled:opacity-60 whitespace-nowrap"
            >
              {generatingScript ? 'Menyusun...' : 'Skrip AI'}
            </button>
          </div>
        </div>
      ) : null}

      {/* Main Studio Area: Dark Matte Monitor + Right Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Live Canvas Player */}
        <div className="xl:col-span-7 bg-[#0E1116] border border-[#1F2937] rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[12px] text-[#9CA3AF] mb-3">
            <span>{cfg.outputStyle} · Preview Real-Time</span>
            <span className="font-mono tabular-nums">
              {formatTimecode(currentTime)} / {formatTimecode(totalDurationSec)}
            </span>
          </div>

          <div className="flex-1 flex items-center justify-center py-2 min-h-[420px]">
            <canvas
              ref={canvasRef}
              width={previewW}
              height={previewH}
              className="max-h-[460px] w-auto max-w-full rounded-lg shadow-2xl border border-white/10"
            />
          </div>

          {/* Transport Bar */}
          <div className="pt-4 mt-3 border-t border-white/10 space-y-3">
            <input
              type="range"
              min={0}
              max={totalDurationSec}
              step={0.05}
              value={currentTime}
              onChange={(e) => handleSeek(Number(e.target.value))}
              className="w-full accent-[#D94826]"
              aria-label="Timeline scrubber"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSeek(0)}
                  className="p-2 rounded-lg bg-white/10 text-white hover:bg-white/20"
                  aria-label="Ulang dari awal"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#D94826] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#B9381B]"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {isPlaying ? 'Jeda' : 'Putar'}
                </button>
              </div>
              <div className="flex items-center gap-3 text-[12px] text-[#D1D5DB]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfg.showWatermark}
                    onChange={(e) => updateConfig({ showWatermark: e.target.checked })}
                    className="accent-[#D94826]"
                  />
                  <span>Watermark Brand</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfg.subtitleEnabled}
                    onChange={(e) => updateConfig({ subtitleEnabled: e.target.checked })}
                    className="accent-[#D94826]"
                  />
                  <span>Subtitle</span>
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Right Inspector Panel */}
        <div className="xl:col-span-5 bg-white border border-[#E5E7EB] rounded-xl flex flex-col overflow-hidden">
          <div className="grid grid-cols-6 border-b border-[#E5E7EB] bg-[#F9FAFB]">
            {(
              [
                { id: 'layer', label: 'Layer', icon: SlidersHorizontal },
                { id: 'effects', label: 'Plugin', icon: Layers },
                { id: 'voice', label: 'VO', icon: Mic },
                { id: 'subtitles', label: 'Sub', icon: Captions },
                { id: 'code', label: 'Kode', icon: Code2 },
                { id: 'skill', label: 'Skill', icon: BookOpen },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = inspectorTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setInspectorTab(t.id)}
                  className={`flex items-center justify-center gap-1 py-3 text-[11.5px] font-medium border-b-2 transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#D94826] bg-white text-[#111827] font-semibold'
                      : 'border-transparent text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="p-5 overflow-y-auto max-h-[540px] flex-1 space-y-5">
            {inspectorTab === 'layer' && selectedScene ? (
              <div className="space-y-5">
                {/* Active scene summary */}
                <div className="pb-3 border-b border-[#E5E7EB] flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[13px] font-semibold text-[#111827]">
                      Scene {String(selectedScene.sceneNumber).padStart(2, '0')} · {selectedScene.title}
                    </p>
                    <p className="text-[11.5px] text-[#6B7280] mt-0.5">
                      Gambar di layer belakang, motion & grafis di layer depan.
                    </p>
                  </div>
                </div>

                {/* LAYER 0: BACKGROUND IMAGE */}
                <div className="space-y-3 pb-4 border-b border-[#E5E7EB]">
                  <input
                    ref={bgImageInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleUploadSceneBgImage(e.target.files?.[0] ?? null)}
                  />
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[12.5px] font-semibold text-[#111827]">
                      Latar Belakang Gambar
                    </h3>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAllScenesUseImage(true)}
                        className="rounded border border-[#E5E7EB] px-2 py-0.5 text-[10.5px] font-medium text-[#374151] hover:bg-[#F9FAFB]"
                      >
                        Foto Semua
                      </button>
                      <button
                        type="button"
                        onClick={() => setAllScenesUseImage(false)}
                        className="rounded border border-[#E5E7EB] px-2 py-0.5 text-[10.5px] font-medium text-[#374151] hover:bg-[#F9FAFB]"
                      >
                        Grafis Semua
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => bgImageInputRef.current?.click()}
                      disabled={uploadingBgImage}
                      title="Klik untuk unggah gambar latar"
                      className="w-14 h-14 shrink-0 rounded-lg border border-dashed border-[#D1D5DB] bg-[#F9FAFB] overflow-hidden flex items-center justify-center hover:border-[#D94826] transition-colors disabled:opacity-60"
                    >
                      {selectedScene.imageUrl ? (
                        <img
                          src={selectedScene.imageUrl}
                          alt={`Latar Scene ${selectedScene.sceneNumber}`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImagePlus className="w-5 h-5 text-[#9CA3AF]" />
                      )}
                    </button>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <button
                        type="button"
                        onClick={() => bgImageInputRef.current?.click()}
                        disabled={uploadingBgImage}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#111827] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#1F2937] disabled:opacity-60"
                      >
                        {uploadingBgImage ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        {uploadingBgImage ? 'Mengunggah...' : 'Upload Gambar Latar'}
                      </button>
                      {selectedScene.imageUrl ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={applyCurrentImageToAllScenes}
                            className="flex-1 inline-flex items-center justify-center gap-1 rounded border border-[#E5E7EB] px-2 py-0.5 text-[10.5px] font-medium text-[#374151] hover:bg-[#F9FAFB]"
                          >
                            <Copy className="w-3 h-3" />
                            Pakai di Semua
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateScene(safeSceneIdx, {
                                imageUrl: undefined,
                                useImage: false,
                              })
                            }
                            className="inline-flex items-center justify-center gap-1 rounded border border-[#E5E7EB] px-2 py-0.5 text-[10.5px] font-medium text-[#B91C1C] hover:bg-[#FEF2F2]"
                            title="Hapus gambar dari scene ini"
                          >
                            <X className="w-3 h-3" />
                            Lepas
                          </button>
                        </div>
                      ) : (
                        <p className="text-[10.5px] text-[#6B7280] leading-tight">
                          Otomatis tersimpan ke aset lokal brand (JPG/PNG/WebP).
                        </p>
                      )}
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 text-[12px] text-[#374151] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedScene.useImage !== false}
                      onChange={(e) =>
                        updateScene(safeSceneIdx, {
                          useImage: e.target.checked,
                          backdropBlurPx:
                            e.target.checked && selectedScene.backdropBlurPx === undefined
                              ? 4
                              : selectedScene.backdropBlurPx,
                        })
                      }
                      className="accent-[#D94826]"
                    />
                    <span>Tampilkan gambar sebagai background (semua gaya)</span>
                  </label>

                  <div>
                    <label className="block text-[11px] text-[#6B7280] mb-1">
                      Atau Pilih dari Aset Lokal Brand
                    </label>
                    <select
                      value={selectedScene.imageUrl ?? ''}
                      onChange={(e) =>
                        updateScene(safeSceneIdx, {
                          imageUrl: e.target.value || undefined,
                          useImage: Boolean(e.target.value),
                        })
                      }
                      className="w-full rounded-lg border border-[#E5E7EB] px-2.5 py-1.5 text-[12px] bg-white"
                    >
                      <option value="">Tanpa gambar latar</option>
                      {assets
                        .filter((a) => (!activeBrand || a.brandId === activeBrand.id) && a.kind === 'image')
                        .map((imgAsset) => (
                          <option key={imgAsset.id} value={imgAsset.url}>
                            {imgAsset.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  {(() => {
                    const brandImages = assets.filter(
                      (a) => (!activeBrand || a.brandId === activeBrand.id) && a.kind === 'image'
                    );
                    if (brandImages.length === 0) return null;
                    return (
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                        {brandImages.slice(0, 12).map((imgAsset) => {
                          const isSelected = selectedScene.imageUrl === imgAsset.url;
                          return (
                            <button
                              key={imgAsset.id}
                              type="button"
                              title={imgAsset.name}
                              onClick={() =>
                                updateScene(safeSceneIdx, {
                                  imageUrl: imgAsset.url,
                                  useImage: true,
                                  backdropBlurPx: selectedScene.backdropBlurPx ?? 4,
                                  overlayOpacity: selectedScene.overlayOpacity ?? 0.62,
                                })
                              }
                              className={`w-10 h-10 shrink-0 rounded-md overflow-hidden border transition-all ${
                                isSelected
                                  ? 'border-[#D94826] ring-2 ring-[#D94826]/30'
                                  : 'border-[#E5E7EB] hover:border-[#9CA3AF]'
                              }`}
                            >
                              <img
                                src={imgAsset.url}
                                alt={imgAsset.name}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}

                  <div className="grid grid-cols-3 gap-2.5 text-[11px] text-[#6B7280]">
                    <label>
                      Tint: <span className="font-mono tabular-nums">{Math.round((selectedScene.overlayOpacity ?? 0.62) * 100)}%</span>
                      <input
                        type="range"
                        min={0.15}
                        max={0.92}
                        step={0.05}
                        value={selectedScene.overlayOpacity ?? 0.62}
                        onChange={(e) =>
                          updateScene(safeSceneIdx, { overlayOpacity: Number(e.target.value) })
                        }
                        className="w-full accent-[#D94826] mt-1"
                      />
                    </label>
                    <label>
                      Blur: <span className="font-mono tabular-nums">{selectedScene.backdropBlurPx ?? 4}px</span>
                      <input
                        type="range"
                        min={0}
                        max={18}
                        step={1}
                        value={selectedScene.backdropBlurPx ?? 4}
                        onChange={(e) =>
                          updateScene(safeSceneIdx, { backdropBlurPx: Number(e.target.value) })
                        }
                        className="w-full accent-[#D94826] mt-1"
                      />
                    </label>
                    <label>
                      Zoom: <span className="font-mono tabular-nums">{Math.round((selectedScene.backdropScale ?? 1) * 100)}%</span>
                      <input
                        type="range"
                        min={1}
                        max={1.35}
                        step={0.05}
                        value={selectedScene.backdropScale ?? 1}
                        onChange={(e) =>
                          updateScene(safeSceneIdx, { backdropScale: Number(e.target.value) })
                        }
                        className="w-full accent-[#D94826] mt-1"
                      />
                    </label>
                  </div>
                </div>

                {/* LAYER 1: FOREGROUND MOTION & GRAPHICS */}
                <div className="space-y-3 pb-4 border-b border-[#E5E7EB]">
                  <h3 className="text-[12.5px] font-semibold text-[#111827]">
                    Animasi & Elemen Depan
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-[#6B7280] mb-1">Mode Visual Scene</label>
                      <select
                        value={selectedScene.visualMode || 'motion-kinetic'}
                        onChange={(e) =>
                          updateScene(safeSceneIdx, { visualMode: e.target.value as SceneVisualMode })
                        }
                        className="w-full rounded-lg border border-[#E5E7EB] px-2.5 py-1.5 text-[12px] bg-white"
                      >
                        <option value="motion-kinetic">Motion Kinetik</option>
                        <option value="animation-vector">Animasi Vektor</option>
                        <option value="education-card">Kartu Edukasi</option>
                        <option value="promo-highlight">Promo Highlight</option>
                        <option value="split-media">Split Foto + Panel</option>
                        <option value="image-backdrop">Foto Penuh</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#6B7280] mb-1">Elemen Grafis Depan</label>
                      <select
                        value={selectedScene.graphicElement || 'none'}
                        onChange={(e) =>
                          updateScene(safeSceneIdx, {
                            graphicElement: e.target.value as SceneGraphicElement,
                          })
                        }
                        className="w-full rounded-lg border border-[#E5E7EB] px-2.5 py-1.5 text-[12px] bg-white"
                      >
                        <option value="none">Tanpa Elemen</option>
                        <optgroup label="Teknologi & SaaS">
                          <option value="circuit-nodes">Circuit Nodes (PCB)</option>
                          <option value="hud-reticle">HUD Scanner Ring</option>
                          <option value="code-terminal">Code / Data Terminal</option>
                          <option value="grid-lines">Grid Blueprint</option>
                        </optgroup>
                        <optgroup label="Edukasi, Data & Kreatif">
                          <option value="stat-bars">Stat Bars + Angka</option>
                          <option value="step-badge">Badge Nomor Besar</option>
                          <option value="sketch-highlight">Sketsa Tangan (rough.js)</option>
                          <option value="wave-pulse">Wave Signal Pulse</option>
                          <option value="quote-frame">Frame Quote</option>
                        </optgroup>
                        <optgroup label="Umum & Promo">
                          <option value="callout-ring">Callout Ring</option>
                          <option value="diagonal-ribbon">Diagonal Ribbon</option>
                          <option value="floating-orbs">Orba Melayang</option>
                        </optgroup>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-[#6B7280] mb-1">Transisi Scene</label>
                      <select
                        value={selectedScene.transition}
                        onChange={(e) =>
                          updateScene(safeSceneIdx, {
                            transition: e.target.value as SceneTransition,
                          })
                        }
                        className="w-full rounded-lg border border-[#E5E7EB] px-2.5 py-1.5 text-[12px] bg-white"
                      >
                        {TRANSITIONS.map((tr) => (
                          <option key={tr.id} value={tr.id}>
                            {tr.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#6B7280] mb-1">Animasi / Kamera</label>
                      <select
                        value={selectedScene.motion}
                        onChange={(e) =>
                          updateScene(safeSceneIdx, { motion: e.target.value as SceneMotion })
                        }
                        className="w-full rounded-lg border border-[#E5E7EB] px-2.5 py-1.5 text-[12px] bg-white"
                      >
                        {MOTIONS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#6B7280] mb-1">
                      Kurva Easing (d3-ease · Offline)
                    </label>
                    <select
                      value={selectedScene.easingCurve || cfg.defaultEasing || 'cubic-out'}
                      onChange={(e) =>
                        updateScene(safeSceneIdx, {
                          easingCurve: e.target.value as MotionEasingId,
                        })
                      }
                      className="w-full rounded-lg border border-[#E5E7EB] px-2.5 py-1.5 text-[12px] bg-white"
                    >
                      {MOTION_EASING_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label} — {opt.desc}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#6B7280] mb-1">
                      Durasi Clip: <span className="font-mono tabular-nums">{selectedScene.durationSec.toFixed(1)}s</span>
                    </label>
                    <input
                      type="range"
                      min={1.5}
                      max={12}
                      step={0.5}
                      value={selectedScene.durationSec}
                      onChange={(e) =>
                        updateScene(safeSceneIdx, { durationSec: Number(e.target.value) })
                      }
                      className="w-full accent-[#D94826]"
                    />
                  </div>
                  {selectedScene.scriptNote || selectedScene.motionCue ? (
                    <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-[11.5px] text-[#4B5563] space-y-0.5">
                      {selectedScene.motionCue ? (
                        <p className="font-medium text-[#B9381B]">{selectedScene.motionCue}</p>
                      ) : null}
                      {selectedScene.scriptNote ? <p>{selectedScene.scriptNote}</p> : null}
                    </div>
                  ) : null}
                </div>

                {/* LAYER 2: FONT & TYPOGRAPHY */}
                <div className="space-y-3">
                  <h3 className="text-[12.5px] font-semibold text-[#111827]">
                    Font & Tipografi (Tersimpan Offline)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10.5px] text-[#6B7280] mb-1">Font Headline</label>
                      <select
                        value={activeBrand.primaryFont}
                        onChange={(e) => handleBrandFontChange('primaryFont', e.target.value)}
                        className="w-full rounded-lg border border-[#E5E7EB] px-2 py-1.5 text-[11.5px] bg-white"
                      >
                        {CURATED_GOOGLE_FONTS.map((f) => (
                          <option key={f.name} value={f.name}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10.5px] text-[#6B7280] mb-1">Font Body</label>
                      <select
                        value={activeBrand.secondaryFont}
                        onChange={(e) => handleBrandFontChange('secondaryFont', e.target.value)}
                        className="w-full rounded-lg border border-[#E5E7EB] px-2 py-1.5 text-[11.5px] bg-white"
                      >
                        {CURATED_GOOGLE_FONTS.map((f) => (
                          <option key={f.name} value={f.name}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10.5px] text-[#6B7280] mb-1">Font Mono</label>
                      <select
                        value={activeBrand.supportFont}
                        onChange={(e) => handleBrandFontChange('supportFont', e.target.value)}
                        className="w-full rounded-lg border border-[#E5E7EB] px-2 py-1.5 text-[11.5px] bg-white"
                      >
                        {CURATED_GOOGLE_FONTS.map((f) => (
                          <option key={f.name} value={f.name}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 items-center text-[11px] text-[#6B7280]">
                    <label>
                      Skala Headline: <span className="font-mono tabular-nums">{Math.round((selectedScene.fontScale ?? 1) * 100)}%</span>
                      <input
                        type="range"
                        min={0.8}
                        max={1.3}
                        step={0.05}
                        value={selectedScene.fontScale ?? 1}
                        onChange={(e) =>
                          updateScene(safeSceneIdx, { fontScale: Number(e.target.value) })
                        }
                        className="w-full accent-[#D94826] mt-1"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] px-2.5 py-1.5">
                      <span>Warna Teks</span>
                      <input
                        type="color"
                        value={selectedScene.textColor || '#FFFFFF'}
                        onChange={(e) => updateScene(safeSceneIdx, { textColor: e.target.value })}
                        className="w-7 h-5 rounded border-0 cursor-pointer"
                      />
                    </label>
                  </div>
                </div>
              </div>
            ) : null}

            {inspectorTab === 'effects' ? (
              <>
                {/* One-click Offline Sector Motion Preset Packs */}
                <div className="pb-4 border-b border-[#E5E7EB]">
                  <h3 className="text-[13px] font-semibold text-[#111827] mb-1">
                    Paket Preset Sektor (1-Klik · Offline)
                  </h3>
                  <p className="text-[11.5px] text-[#6B7280] mb-2.5">
                    Pilih karakter sektor brand — otomatis mengganti font, grafis depan, overlay, dan easing.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {MOTION_PRESET_PACKS.map((pack) => (
                      <button
                        key={pack.id}
                        type="button"
                        onClick={() => applyMotionPresetPack(pack)}
                        className="text-left rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 hover:border-[#D94826] hover:bg-[#FEF2EE] transition-colors"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <p className="text-[12px] font-semibold text-[#111827]">{pack.name}</p>
                        </div>
                        <p className="text-[10.5px] font-mono text-[#6B7280] mt-0.5">{pack.sector}</p>
                        <p className="text-[11px] text-[#4B5563] mt-0.5 leading-snug">{pack.tagline}</p>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Overlay FX Plugins */}
                <div>
                  <h3 className="text-[13px] font-semibold text-[#111827] mb-2.5">
                    Library Plugin Efek Visual ({cfg.activeOverlays.length} aktif)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {OVERLAY_PLUGINS.map((fx) => {
                      const active = cfg.activeOverlays.includes(fx.id);
                      return (
                        <button
                          key={fx.id}
                          type="button"
                          onClick={() => toggleOverlay(fx.id)}
                          className={`text-left rounded-lg border px-3 py-2.5 transition-colors ${
                            active
                              ? 'border-[#D94826] bg-[#FEF2EE]'
                              : 'border-[#E5E7EB] bg-white hover:border-[#D1D5DB]'
                          }`}
                        >
                          <p className="text-[12.5px] font-semibold text-[#111827]">{fx.label}</p>
                          <p className="text-[11px] text-[#6B7280] mt-0.5">{fx.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Bundled Offline Libraries */}
                <div className="pt-4 border-t border-[#E5E7EB]">
                  <p className="text-[12px] font-semibold text-[#111827] mb-2">
                    Plugin Motion Tersimpan di App (Offline Ready)
                  </p>
                  <div className="rounded-lg border border-[#E5E7EB] divide-y divide-[#F3F4F6] text-[11.5px]">
                    {BUNDLED_OFFLINE_PACKAGES.map((pkg) => (
                      <div key={pkg.name} className="px-3 py-1.5 flex items-center justify-between gap-2">
                        <span className="font-mono font-medium text-[#111827]">{pkg.name}</span>
                        <span className="text-[#6B7280] text-right truncate">{pkg.role}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Audio Mixing */}
                <div className="pt-4 border-t border-[#E5E7EB] space-y-3">
                  <h3 className="text-[13px] font-semibold text-[#111827] flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4" />
                    Musik Latar & Volume
                  </h3>
                  <select
                    value={cfg.musicAssetId ?? ''}
                    onChange={(e) => updateConfig({ musicAssetId: e.target.value || undefined })}
                    className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-[12.5px] bg-white"
                  >
                    <option value="">Tanpa musik latar</option>
                    {musicAssets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-3 text-[11px] text-[#6B7280]">
                    <label>
                      Musik: <span className="font-mono tabular-nums">{Math.round(cfg.musicVolume * 100)}%</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={cfg.musicVolume}
                        onChange={(e) => updateConfig({ musicVolume: Number(e.target.value) })}
                        className="w-full accent-[#D94826] mt-1"
                      />
                    </label>
                    <label>
                      Voiceover: <span className="font-mono tabular-nums">{Math.round(cfg.voiceoverVolume * 100)}%</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={cfg.voiceoverVolume}
                        onChange={(e) => updateConfig({ voiceoverVolume: Number(e.target.value) })}
                        className="w-full accent-[#D94826] mt-1"
                      />
                    </label>
                  </div>
                </div>
              </>
            ) : null}

            {inspectorTab === 'voice' ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E5E7EB]">
                  <div>
                    <p className="text-[13px] font-semibold text-[#111827]">
                      Suara Brand: {activeBrand.geminiVoice}
                    </p>
                    <p className="text-[11.5px] text-[#6B7280] mt-0.5">
                      {activeBrand.geminiReadingStyle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleBatchVoiceovers}
                    disabled={batchVoiceRunning || Boolean(generatingVoiceSceneId)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3 py-2 text-[12px] font-semibold text-white disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {batchVoiceRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mic className="w-3.5 h-3.5" />}
                    Generasi Semua
                  </button>
                </div>

                <div className="divide-y divide-[#F3F4F6]">
                  {storyboard.scenes.map((sc) => {
                    const busy = generatingVoiceSceneId === sc.id;
                    return (
                      <div key={sc.id} className="py-3 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[12px] font-semibold text-[#111827]">
                              {String(sc.sceneNumber).padStart(2, '0')} · {sc.title}
                            </p>
                            <p className="text-[11.5px] text-[#4B5563] line-clamp-2 mt-0.5">
                              {sc.narration || sc.headline}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleGenerateSingleVoice(sc)}
                            disabled={busy || batchVoiceRunning}
                            className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] px-2.5 py-1 text-[11px] font-medium text-[#111827] hover:bg-[#F9FAFB] disabled:opacity-50 whitespace-nowrap shrink-0"
                          >
                            {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Mic className="w-3 h-3" />}
                            {sc.voiceoverUrl ? 'Buat Ulang' : 'Buat VO'}
                          </button>
                        </div>
                        {sc.voiceoverUrl ? (
                          <audio controls src={sc.voiceoverUrl} className="w-full h-7" />
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {inspectorTab === 'subtitles' ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E5E7EB]">
                  <button
                    type="button"
                    onClick={handleGenerateSubtitles}
                    disabled={generatingSub}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3.5 py-2 text-[12px] font-semibold text-white disabled:opacity-60"
                  >
                    {generatingSub ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Captions className="w-3.5 h-3.5" />}
                    Auto-Subtitle AI
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        triggerBlobDownload(
                          new Blob([exportSubtitlesSrt(storyboard.subtitles)], { type: 'text/plain' }),
                          `${storyboard.id}.srt`
                        )
                      }
                      className="rounded-md border border-[#E5E7EB] px-2.5 py-1.5 text-[11.5px] font-mono"
                    >
                      .SRT
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        triggerBlobDownload(
                          new Blob([exportSubtitlesVtt(storyboard.subtitles)], { type: 'text/vtt' }),
                          `${storyboard.id}.vtt`
                        )
                      }
                      className="rounded-md border border-[#E5E7EB] px-2.5 py-1.5 text-[11.5px] font-mono"
                    >
                      .VTT
                    </button>
                  </div>
                </div>

                <div>
                  <p className="text-[11.5px] font-medium text-[#6B7280] mb-1.5">Gaya Tampilan Subtitle</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SUBTITLE_STYLES.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => updateConfig({ subtitleStyle: st.id })}
                        className={`rounded-md border px-2.5 py-1.5 text-[12px] font-medium ${
                          cfg.subtitleStyle === st.id
                            ? 'border-[#D94826] bg-[#FEF2EE] text-[#B9381B]'
                            : 'border-[#E5E7EB] text-[#374151]'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  {storyboard.subtitles.map((cue, idx) => (
                    <div key={cue.id} className="rounded-lg border border-[#E5E7EB] p-2.5 space-y-1.5">
                      <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-[#6B7280]">
                        <span>S{cue.sceneNumber}</span>
                        <span>·</span>
                        <span>
                          {formatTimecode(cue.startSec)} → {formatTimecode(cue.endSec)}
                        </span>
                      </div>
                      <input
                        type="text"
                        value={cue.text}
                        onChange={(e) => {
                          const next = storyboard.subtitles.map((c, i) =>
                            i === idx ? { ...c, text: e.target.value } : c
                          );
                          onStoryboardUpdated({ ...storyboard, subtitles: next });
                        }}
                        className="w-full text-[12.5px] text-[#111827] border border-[#E5E7EB] rounded px-2 py-1"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {inspectorTab === 'code' ? (
              <div className="space-y-3">
                {cfg.videoScriptSummary ? (
                  <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 space-y-1">
                    <p className="text-[11px] font-semibold text-[#6B7280]">
                      Skrip Sutradara · {cfg.videoScriptStyle || cfg.outputStyle}
                    </p>
                    <p className="text-[12px] text-[#374151] leading-relaxed">
                      {cfg.videoScriptSummary}
                    </p>
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleGenerateCode}
                    disabled={generatingCode}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3 py-2 text-[12px] font-semibold text-white disabled:opacity-60"
                  >
                    {generatingCode ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Code2 className="w-3.5 h-3.5" />}
                    Generasi Ulang Kode AI
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(remotionCode);
                        setCopiedCode(true);
                        setTimeout(() => setCopiedCode(false), 1500);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] px-2.5 py-1.5 text-[11.5px] font-medium"
                    >
                      {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedCode ? 'Disalin' : 'Salin'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEnqueueRender('remotion-zip')}
                      className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] px-2.5 py-1.5 text-[11.5px] font-medium text-[#D94826]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      ZIP 4K
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11.5px] text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2">
                  <span>
                    Skill aktif: <strong className="text-[#111827] tabular-nums">{activeSkillModules.length}/{REMOTION_SKILL_MODULES.length}</strong> modul · remotion-best-practices
                  </span>
                  <button
                    type="button"
                    onClick={() => setInspectorTab('skill')}
                    className="text-[#D94826] font-medium hover:underline whitespace-nowrap"
                  >
                    Atur Skill
                  </button>
                </div>
                <pre className="rounded-lg bg-[#0E1116] text-[#E5E7EB] p-3.5 text-[11px] font-mono overflow-x-auto max-h-[380px] leading-relaxed dark-scroll">
                  {remotionCode}
                </pre>
              </div>
            ) : null}

            {inspectorTab === 'skill' ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#E5E7EB]">
                  <div>
                    <p className="text-[13px] font-semibold text-[#111827]">
                      Embedded Remotion Skill
                    </p>
                    <p className="text-[11.5px] text-[#6B7280] mt-0.5 tabular-nums">
                      remotion-best-practices · v{REMOTION_SKILL_VERSION.split(' ')[0]} · {activeSkillModules.length}/{REMOTION_SKILL_MODULES.length} aktif
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const md = buildRemotionSkillMarkdown({
                          enabledSkillIds: activeSkillIds,
                          customRules: cfg.customSkillRules,
                          brandName: activeBrand.brandName,
                        });
                        await navigator.clipboard.writeText(md);
                        setCopiedSkill(true);
                        setTimeout(() => setCopiedSkill(false), 1500);
                        onNotify('SKILL.md disalin ke clipboard.');
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] px-2.5 py-1.5 text-[11.5px] font-medium hover:bg-[#F9FAFB]"
                    >
                      {copiedSkill ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedSkill ? 'Disalin' : 'Salin'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const md = buildRemotionSkillMarkdown({
                          enabledSkillIds: activeSkillIds,
                          customRules: cfg.customSkillRules,
                          brandName: activeBrand.brandName,
                        });
                        triggerBlobDownload(new Blob([md], { type: 'text/markdown' }), 'SKILL.md');
                        onNotify('File SKILL.md berhasil diunduh.');
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] px-2.5 py-1.5 text-[11.5px] font-medium text-[#D94826] hover:bg-[#FEF2EE]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      SKILL.md
                    </button>
                  </div>
                </div>

                <p className="text-[12px] text-[#4B5563] leading-relaxed">
                  Aturan di bawah ini otomatis disuntikkan ke generator kode AI dan ikut disertakan ke dalam paket ekspor <span className="font-mono text-[11px]">.ZIP</span> proyek Remotion (<span className="font-mono text-[11px]">.agent/skills/remotion-best-practices/SKILL.md</span>).
                </p>

                <div className="space-y-2">
                  {REMOTION_SKILL_MODULES.map((mod) => {
                    const checked = mod.required || activeSkillIds.includes(mod.id);
                    return (
                      <label
                        key={mod.id}
                        className={`flex items-start gap-2.5 rounded-lg border p-2.5 transition-colors ${
                          checked ? 'border-[#D94826]/40 bg-[#FEF2EE]/40' : 'border-[#E5E7EB] bg-white'
                        } ${mod.required ? 'cursor-default' : 'cursor-pointer hover:border-[#D1D5DB]'}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={mod.required}
                          onChange={() => toggleSkillModule(mod.id, mod.required)}
                          className="mt-0.5 accent-[#D94826]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[12.5px] font-semibold text-[#111827]">
                              {mod.title}
                            </span>
                            <span className="text-[10.5px] font-mono text-[#6B7280] shrink-0">
                              {mod.required ? 'Wajib' : mod.file.replace('rules/', '')}
                            </span>
                          </div>
                          <p className="text-[11.5px] text-[#4B5563] mt-0.5 leading-snug">
                            {mod.coreRule}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>

                <div className="space-y-1.5 pt-1">
                  <label className="block text-[12px] font-semibold text-[#111827]">
                    Aturan Tambahan Studio (Opsional)
                  </label>
                  <textarea
                    rows={3}
                    value={cfg.customSkillRules ?? ''}
                    onChange={(e) => updateConfig({ customSkillRules: e.target.value })}
                    placeholder="Contoh: Selalu tampilkan logo brand di pojok kanan atas, gunakan easing tajam untuk semua slide promo, hindari background putih polos."
                    className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-[12px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#D94826]"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setInspectorTab('code');
                    void handleGenerateCode();
                  }}
                  disabled={generatingCode}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#111827] px-3.5 py-2.5 text-[12.5px] font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60"
                >
                  {generatingCode ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Code2 className="w-3.5 h-3.5" />}
                  Terapkan Skill & Generasi Kode AI
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Drag-and-Drop Multi-Track Timeline */}
      <section className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-[17px] font-semibold text-[#111827]">
              Timeline Drag-and-Drop
            </h2>
            <p className="text-[12px] text-[#6B7280]">
              Seret klip scene untuk mengubah urutan. Klik klip untuk mengatur transisi, animasi, dan durasi.
            </p>
          </div>
          <span className="font-mono text-[12px] tabular-nums text-[#4B5563]">
            {storyboard.scenes.length} scene · {totalDurationSec.toFixed(1)}s · 30fps
          </span>
        </div>

        <div className="overflow-x-auto pb-2">
          <div className="flex items-stretch gap-2 min-w-max">
            {storyboard.scenes.map((sc, idx) => {
              const selected = idx === safeSceneIdx;
              const widthPx = Math.max(108, Math.round(sc.durationSec * 32));
              return (
                <div
                  key={sc.id}
                  draggable
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropScene(idx)}
                  onClick={() => {
                    setSelectedSceneIdx(idx);
                    let pos = 0;
                    for (let i = 0; i < idx; i++) pos += storyboard.scenes[i].durationSec;
                    handleSeek(pos);
                  }}
                  style={{ width: widthPx }}
                  className={`rounded-lg border overflow-hidden cursor-pointer select-none transition-colors shrink-0 ${
                    selected ? 'border-[#D94826] bg-[#FEF2EE]' : 'border-[#E5E7EB] bg-[#F9FAFB] hover:border-[#D1D5DB]'
                  }`}
                >
                  <div
                    className="h-14 relative overflow-hidden"
                    style={{
                      backgroundColor:
                        sc.useImage === false
                          ? sc.visualMode === 'education-card'
                            ? '#ECEAE4'
                            : sc.backgroundColor || activeBrand.primaryColor || '#111827'
                          : '#111827',
                    }}
                  >
                    {sc.useImage !== false && sc.imageUrl ? (
                      <img
                        src={sc.imageUrl}
                        alt={sc.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover opacity-85"
                      />
                    ) : (
                      <div className="w-full h-full flex items-end justify-end p-1.5">
                        <span
                          className={`text-[9.5px] font-mono font-semibold uppercase tracking-wide ${
                            sc.visualMode === 'education-card' ? 'text-[#111827]/75' : 'text-white/80'
                          }`}
                        >
                          {sc.visualMode === 'motion-kinetic'
                            ? 'Kinetik'
                            : sc.visualMode === 'animation-vector'
                            ? 'Vektor'
                            : sc.visualMode === 'education-card'
                            ? 'Kartu'
                            : sc.visualMode === 'promo-highlight'
                            ? 'Promo'
                            : 'Grafik'}
                        </span>
                      </div>
                    )}
                    <div
                      className={`absolute top-1 left-1.5 flex items-center gap-1 ${
                        sc.useImage === false && sc.visualMode === 'education-card'
                          ? 'text-[#111827]/90'
                          : 'text-white/90'
                      }`}
                    >
                      <GripVertical className="w-3 h-3" />
                      <span className="font-mono text-[10px] font-semibold">
                        {String(sc.sceneNumber).padStart(2, '0')}
                      </span>
                    </div>
                  </div>
                  <div className="p-2 space-y-1.5">
                    <p className="text-[11px] font-semibold text-[#111827] truncate">{sc.title}</p>
                    <p className="text-[10px] font-mono tabular-nums text-[#6B7280] flex items-center justify-between">
                      <span>{sc.durationSec.toFixed(1)}s</span>
                      <span>{sc.voiceoverUrl ? `VO ${(sc.voiceoverDurationSec ?? 0).toFixed(1)}s` : '—'}</span>
                    </p>
                    {sc.voiceoverUrl ? (
                      <div
                        className="h-1.5 w-full rounded-full bg-[#E5E7EB] overflow-hidden flex"
                        title="1s hening awal + Voiceover + 1s hening akhir"
                      >
                        <div
                          className="bg-transparent"
                          style={{ width: `${Math.min(40, ((sc.voiceoverLeadSilenceSec ?? 1) / Math.max(1, sc.durationSec)) * 100)}%` }}
                        />
                        <div
                          className="bg-[#D94826] rounded-full"
                          style={{
                            width: `${Math.max(
                              15,
                              ((sc.voiceoverDurationSec ?? Math.max(0.5, sc.durationSec - 2)) / Math.max(1, sc.durationSec)) * 100
                            )}%`,
                          }}
                        />
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Concurrent Render Queue */}
      <section className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[17px] font-semibold text-[#111827]">
              Antrian Render ({brandQueue.length})
            </h2>
            <p className="text-[12px] text-[#6B7280]">
              Masukkan beberapa versi rasio/resolusi ke antrian lalu render bersamaan atau unduh paket proyek Remotion 4K.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleEnqueueRender('remotion-zip')}
              className="rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-[12px] font-medium text-[#111827] hover:bg-[#F9FAFB]"
            >
              + Antrian Paket Remotion 4K (.ZIP)
            </button>
            <button
              type="button"
              onClick={runAllQueued}
              className="rounded-lg bg-[#111827] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1F2937]"
            >
              Render Semua Antrian
            </button>
          </div>
        </div>

        {brandQueue.length === 0 ? (
          <p className="text-[13px] text-[#6B7280] py-4 border-t border-[#F3F4F6]">
            Antrian render kosong. Klik “Masuk Antrian Render” untuk menambahkan pekerjaan render video atau paket proyek Remotion.
          </p>
        ) : (
          <div className="divide-y divide-[#E5E7EB] border-t border-[#E5E7EB]">
            {brandQueue.map((job) => {
              const dl = renderedDownloads[job.id];
              return (
                <div
                  key={job.id}
                  className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[13px]">
                      <span className="font-semibold text-[#111827] truncate">{job.title}</span>
                      <span className="text-[11.5px] font-mono text-[#6B7280]">
                        {job.aspectRatio} · {job.resolution} · {job.outputFormat === 'remotion-zip' ? 'ZIP' : 'WebM'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="h-1.5 flex-1 max-w-xs rounded-full bg-[#F3F4F6] overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            job.status === 'completed'
                              ? 'bg-[#15803D]'
                              : job.status === 'failed'
                              ? 'bg-[#DC2626]'
                              : 'bg-[#D94826]'
                          }`}
                          style={{ width: `${job.progress}%` }}
                        />
                      </div>
                      <span className="text-[11.5px] font-mono tabular-nums text-[#4B5563]">
                        {job.status === 'queued'
                          ? 'Menunggu'
                          : job.status === 'rendering'
                          ? `Render ${job.progress}%`
                          : job.status === 'completed'
                          ? 'Selesai'
                          : job.status === 'cancelled'
                          ? 'Dibatalkan'
                          : 'Gagal'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {job.status === 'queued' || job.status === 'failed' ? (
                      <button
                        type="button"
                        onClick={() => runQueueJob(job)}
                        disabled={Boolean(queueRunningIds[job.id])}
                        className="rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-[12px] font-medium text-[#111827] hover:bg-[#F9FAFB]"
                      >
                        Mulai
                      </button>
                    ) : null}
                    {dl ? (
                      <a
                        href={dl.url}
                        download={dl.filename}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#15803D] px-3 py-1.5 text-[12px] font-medium text-white"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Unduh
                      </a>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => handleDeleteJob(job.id)}
                      className="p-1.5 text-[#6B7280] hover:text-[#B91C1C]"
                      aria-label="Hapus dari antrian"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
