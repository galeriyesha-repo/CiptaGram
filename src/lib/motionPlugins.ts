import {
  easeBackOut,
  easeBounceOut,
  easeCircleInOut,
  easeCubicOut,
  easeExpOut,
  easeElasticOut,
  easeQuadOut,
} from 'd3-ease';
import { createNoise2D } from 'simplex-noise';
import rough from 'roughjs';
import type {
  MotionEasingId,
  OverlayEffect,
  SceneGraphicElement,
  SceneMotion,
  SceneTransition,
  SceneVisualMode,
  StoryboardScene,
  VideoOutputStyle,
} from '../types';

function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t));
}

// Deterministic PRNG so canvas noise is identical across preview, scrub, and video export
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const seededNoise2D = createNoise2D(createSeededRandom(20261225));

export function sampleNoise2D(x: number, y: number): number {
  return seededNoise2D(x, y);
}

export interface MotionEasingOption {
  id: MotionEasingId;
  label: string;
  desc: string;
  remotionSnippet: string;
}

export const MOTION_EASING_OPTIONS: MotionEasingOption[] = [
  {
    id: 'cubic-out',
    label: 'Cubic Out',
    desc: 'Halus & natural untuk semua konten',
    remotionSnippet: 'Easing.out(Easing.cubic)',
  },
  {
    id: 'expo-out',
    label: 'Expo Snap',
    desc: 'Meluncur cepat lalu mendarat presisi',
    remotionSnippet: 'Easing.out(Easing.exp)',
  },
  {
    id: 'back-overshoot',
    label: 'Back Overshoot',
    desc: 'Sedikit membal melewati titik akhir',
    remotionSnippet: 'Easing.out(Easing.back(1.65))',
  },
  {
    id: 'elastic-spring',
    label: 'Elastic Spring',
    desc: 'Energi elastis seperti pegas modern',
    remotionSnippet: 'Easing.elastic(1.05)',
  },
  {
    id: 'bounce-soft',
    label: 'Bounce Soft',
    desc: 'Pantulan ringan untuk promo ceria',
    remotionSnippet: 'Easing.bounce',
  },
  {
    id: 'circ-in-out',
    label: 'Circ Flow',
    desc: 'Akselerasi & deselerasi melingkar lembut',
    remotionSnippet: 'Easing.inOut(Easing.circle)',
  },
  {
    id: 'quad-snappy',
    label: 'Quad Snappy',
    desc: 'Cepat & tegas untuk tipografi kinetik',
    remotionSnippet: 'Easing.out(Easing.quad)',
  },
];

export function evaluateEasing(id: MotionEasingId | undefined, t: number): number {
  const x = clamp01(t);
  switch (id) {
    case 'expo-out':
      return easeExpOut(x);
    case 'back-overshoot':
      return easeBackOut.overshoot(1.65)(x);
    case 'elastic-spring':
      return easeElasticOut.amplitude(1.05).period(0.45)(x);
    case 'bounce-soft':
      return easeBounceOut(x);
    case 'circ-in-out':
      return easeCircleInOut(x);
    case 'quad-snappy':
      return easeQuadOut(x);
    case 'cubic-out':
    default:
      return easeCubicOut(x);
  }
}

export function getRemotionEasingCode(id: MotionEasingId | undefined): string {
  return (
    MOTION_EASING_OPTIONS.find((opt) => opt.id === id)?.remotionSnippet ||
    'Easing.out(Easing.cubic)'
  );
}

export interface MotionPresetPack {
  id: string;
  name: string;
  sector: string;
  tagline: string;
  easing: MotionEasingId;
  overlays: OverlayEffect[];
  defaultTransition: SceneTransition;
  defaultMotion: SceneMotion;
  recommendedDisplayFont: string;
  recommendedBodyFont: string;
  recommendedSupportFont: string;
  graphicsPalette: SceneGraphicElement[];
}

export const MOTION_PRESET_PACKS: MotionPresetPack[] = [
  {
    id: 'tech-ai',
    name: 'Teknologi & AI',
    sector: 'Tech / AI / Hardware',
    tagline: 'Circuit nodes, HUD scanner, scanlines & tipografi Space Grotesk',
    easing: 'expo-out',
    overlays: ['scanlines', 'corner-brackets', 'progress-bar'],
    defaultTransition: 'glitch-slice',
    defaultMotion: 'tilt-3d-sweep',
    recommendedDisplayFont: 'Space Grotesk',
    recommendedBodyFont: 'Plus Jakarta Sans',
    recommendedSupportFont: 'JetBrains Mono',
    graphicsPalette: ['hud-reticle', 'circuit-nodes', 'code-terminal', 'stat-bars', 'grid-lines'],
  },
  {
    id: 'saas-fintech',
    name: 'Fintech & SaaS',
    sector: 'SaaS / B2B / Finance',
    tagline: 'Data stream mikro, terminal UI, grafik bar & font Sora',
    easing: 'quad-snappy',
    overlays: ['data-rain', 'radar-sweep', 'progress-bar'],
    defaultTransition: 'slide-left',
    defaultMotion: 'spring-pop',
    recommendedDisplayFont: 'Sora',
    recommendedBodyFont: 'Plus Jakarta Sans',
    recommendedSupportFont: 'JetBrains Mono',
    graphicsPalette: ['stat-bars', 'code-terminal', 'grid-lines', 'step-badge', 'callout-ring'],
  },
  {
    id: 'editorial-calm',
    name: 'Edukasi & Sketsa',
    sector: 'Education / Explainer',
    tagline: 'Coretan tangan rough.js, nomor langkah & gerak bersih',
    easing: 'expo-out',
    overlays: ['vignette', 'progress-bar'],
    defaultTransition: 'blur-morph',
    defaultMotion: 'ken-burns-in',
    recommendedDisplayFont: 'Bricolage Grotesque',
    recommendedBodyFont: 'Plus Jakarta Sans',
    recommendedSupportFont: 'JetBrains Mono',
    graphicsPalette: ['sketch-highlight', 'step-badge', 'stat-bars', 'quote-frame', 'grid-lines'],
  },
  {
    id: 'organic-aurora',
    name: 'Kreatif & Agensi',
    sector: 'Creative / Web3 / Audio',
    tagline: 'Aurora organik, gelombang sinyal & tipografi Syne ekspresif',
    easing: 'circ-in-out',
    overlays: ['aurora-flow', 'particles', 'film-grain'],
    defaultTransition: 'iris-circle',
    defaultMotion: 'handheld-noise',
    recommendedDisplayFont: 'Syne',
    recommendedBodyFont: 'Plus Jakarta Sans',
    recommendedSupportFont: 'JetBrains Mono',
    graphicsPalette: ['wave-pulse', 'floating-orbs', 'sketch-highlight', 'callout-ring', 'quote-frame'],
  },
  {
    id: 'lifestyle-fnb',
    name: 'F&B & Lifestyle',
    sector: 'Culinary / Beauty / Fashion',
    tagline: 'Light leak hangat, Playfair Display serif & bingkai editorial',
    easing: 'circ-in-out',
    overlays: ['light-leak', 'film-grain', 'vignette', 'progress-bar'],
    defaultTransition: 'fade',
    defaultMotion: 'floating-drift',
    recommendedDisplayFont: 'Playfair Display',
    recommendedBodyFont: 'Plus Jakarta Sans',
    recommendedSupportFont: 'JetBrains Mono',
    graphicsPalette: ['callout-ring', 'quote-frame', 'step-badge', 'stat-bars', 'sketch-highlight'],
  },
  {
    id: 'promo-punch',
    name: 'Promo & E-Commerce',
    sector: 'Retail / Launch / Ads',
    tagline: 'Pita diagonal, confetti geometris & elastic spring punch',
    easing: 'elastic-spring',
    overlays: ['confetti-drift', 'kinetic-waves', 'lower-third', 'progress-bar'],
    defaultTransition: 'wipe-diagonal',
    defaultMotion: 'spring-pop',
    recommendedDisplayFont: 'Space Grotesk',
    recommendedBodyFont: 'Plus Jakarta Sans',
    recommendedSupportFont: 'JetBrains Mono',
    graphicsPalette: ['diagonal-ribbon', 'stat-bars', 'callout-ring', 'step-badge', 'wave-pulse'],
  },
];

export const BUNDLED_OFFLINE_PACKAGES = [
  { name: 'd3-ease', role: 'Kurva easing deterministik (7 preset)' },
  { name: 'simplex-noise', role: 'Aurora, sinyal & handheld drift organik' },
  { name: 'roughjs', role: 'Anotasi sketsa tangan edukasi & kreatif' },
  { name: 'framer-motion', role: 'Transisi & animasi UI Studio' },
  { name: '@fontsource', role: '7 font lokal offline (Tech, Serif, Mono)' },
  { name: 'vite-plugin-pwa', role: 'Service worker & cache offline PWA' },
] as const;

export function drawAuroraFlowOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  primaryColor: string,
  accentColor: string
): void {
  ctx.save();
  const blobs = [
    { baseX: 0.25, baseY: 0.28, r: 0.48, color: `${accentColor}40`, speed: 0.22, seed: 1.3 },
    { baseX: 0.78, baseY: 0.42, r: 0.52, color: `${primaryColor}38`, speed: 0.18, seed: 4.7 },
    { baseX: 0.48, baseY: 0.78, r: 0.46, color: `${accentColor}2C`, speed: 0.26, seed: 8.1 },
  ];
  for (const b of blobs) {
    const nx = sampleNoise2D(timeSec * b.speed, b.seed);
    const ny = sampleNoise2D(b.seed, timeSec * b.speed);
    const cx = (b.baseX + nx * 0.16) * w;
    const cy = (b.baseY + ny * 0.14) * h;
    const radius = w * (b.r + nx * 0.06);
    const grad = ctx.createRadialGradient(cx, cy, radius * 0.05, cx, cy, radius);
    grad.addColorStop(0, b.color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

export function drawKineticWavesOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  accentColor: string
): void {
  ctx.save();
  const layers = [
    { yRatio: 0.88, amp: h * 0.022, alpha: 0.22, speed: 1.5, freq: 2.2 },
    { yRatio: 0.915, amp: h * 0.018, alpha: 0.34, speed: 2.1, freq: 3.1 },
  ];
  for (let li = 0; li < layers.length; li++) {
    const layer = layers[li];
    ctx.beginPath();
    ctx.moveTo(0, h);
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const px = (i / steps) * w;
      const n = sampleNoise2D(i * 0.14 + timeSec * 0.35, li * 2.5);
      const py =
        h * layer.yRatio +
        Math.sin((i / steps) * Math.PI * layer.freq + timeSec * layer.speed) * layer.amp +
        n * layer.amp * 0.5;
      ctx.lineTo(px, py);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = accentColor;
    ctx.globalAlpha = layer.alpha;
    ctx.fill();
  }
  ctx.restore();
}

export function drawCornerBracketsOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  accentColor: string
): void {
  ctx.save();
  const pad = Math.round(w * 0.045);
  const len = Math.round(w * 0.055 + Math.sin(timeSec * 2.2) * w * 0.004);
  const lw = Math.max(2, Math.round(w * 0.004));
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = lw;
  ctx.lineCap = 'square';

  const drawCorner = (x: number, y: number, dx: number, dy: number) => {
    ctx.beginPath();
    ctx.moveTo(x + dx * len, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + dy * len);
    ctx.stroke();
  };

  drawCorner(pad, pad, 1, 1);
  drawCorner(w - pad, pad, -1, 1);
  drawCorner(pad, h - pad, 1, -1);
  drawCorner(w - pad, h - pad, -1, -1);

  // Subtle REC indicator dot in top-right bracket corner
  ctx.fillStyle = accentColor;
  ctx.globalAlpha = 0.55 + 0.4 * (Math.sin(timeSec * 3.5) * 0.5 + 0.5);
  ctx.beginPath();
  ctx.arc(w - pad - lw * 4, pad + lw * 4, Math.max(4, w * 0.007), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawConfettiDriftOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  accentColor: string,
  secondaryColor: string
): void {
  ctx.save();
  const palette = [accentColor, '#FFFFFF', secondaryColor || '#F59E0B', 'rgba(255,255,255,0.7)'];
  for (let i = 0; i < 16; i++) {
    const baseX = (i * 0.61803398875) % 1;
    const fallSpeed = 0.08 + (i % 4) * 0.025;
    const ny = (i * 0.13 + timeSec * fallSpeed) % 1.1;
    const sway = sampleNoise2D(timeSec * 0.45, i * 1.9) * w * 0.04;
    const x = baseX * w + sway;
    const y = (ny - 0.05) * h;
    const size = Math.max(4, w * (0.009 + (i % 3) * 0.004));
    const angle = timeSec * (0.8 + (i % 5) * 0.3) + i;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha = 0.52;
    ctx.fillStyle = palette[i % palette.length];
    if (i % 3 === 0) {
      ctx.fillRect(-size / 2, -size * 0.3, size, size * 0.6);
    } else if (i % 3 === 1) {
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.42, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.55);
      ctx.lineTo(size * 0.5, size * 0.45);
      ctx.lineTo(-size * 0.5, size * 0.45);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function extractSceneMetricBadges(scene: StoryboardScene): string[] {
  const source = `${scene.headline} ${scene.supportingText} ${scene.narration}`;
  const regex = /(\d+(?:[.,–-]\d+)?\s*(?:°C|%|menit|detik|hari|g|gr|ml|x|jam|rb|k)?|\d+:\d+)/gi;
  const matches = source.match(regex) ?? [];
  const cleaned = matches
    .map((m) => m.trim())
    .filter((m) => m.length >= 2 && !/^0\d$/.test(m));
  return Array.from(new Set(cleaned)).slice(0, 3);
}

interface IntentRule {
  id: string;
  graphic: SceneGraphicElement;
  transition: SceneTransition;
  motion: SceneMotion;
  easing: MotionEasingId;
  cue: string;
  notePrefix: string;
}

function classifySceneIntent(scene: StoryboardScene, idx: number, total: number): IntentRule {
  const hay = `${scene.role} ${scene.title} ${scene.headline} ${scene.supportingText}`.toLowerCase();
  const isFirst = idx === 0;
  const isLast = idx === total - 1;

  if (isFirst || /\b(hook|pembuka|intro|opening)\b/.test(hay) || scene.headline.includes('?')) {
    return {
      id: 'hook',
      graphic: 'callout-ring',
      transition: 'iris-circle',
      motion: 'spring-pop',
      easing: 'back-overshoot',
      cue: 'Hook · Lingkaran fokus berdenyut + spring-pop',
      notePrefix: 'Tarik perhatian 1,5 detik pertama dengan Callout Ring & tipografi tegas',
    };
  }
  if (isLast || /\b(cta|simpan|save|komen|komentar|follow|bagikan|order|pesan|beli|daftar)\b/.test(hay)) {
    return {
      id: 'cta',
      graphic: 'diagonal-ribbon',
      transition: 'wipe-diagonal',
      motion: 'elastic-scale',
      easing: 'back-overshoot',
      cue: 'CTA · Pita diagonal aksen + scale elastis',
      notePrefix: 'Sorot ajakan aksi terakhir menggunakan pita diagonal agar menonjol',
    };
  }
  if (/\b(vs|banding|perbandingan|resep|rasio|suhu|waktu|durasi|menit|detik|gram|ml|hari)\b/.test(hay) || /\d+\s*(°c|%|menit|detik|hari|g|ml)/.test(hay)) {
    return {
      id: 'data',
      graphic: 'stat-bars',
      transition: 'slide-left',
      motion: 'kinetic-bounce',
      easing: 'expo-out',
      cue: 'Data/Metrik · Grafik batang & angka kunci',
      notePrefix: 'Visualisasikan angka dan perbandingan secara langsung dengan bar statistik',
    };
  }
  if (/\b(problem|masalah|salah|kesalahan|mitos|pahit|gagal|kendala|validasi)\b/.test(hay)) {
    return {
      id: 'problem',
      graphic: 'grid-lines',
      transition: 'glitch-slice',
      motion: 'handheld-noise',
      easing: 'quad-snappy',
      cue: 'Masalah · Grid blueprint + glitch singkat',
      notePrefix: 'Bangun rasa urgensi & kontras masalah lewat garis blueprint dinamis',
    };
  }
  if (/\b(aturan|emas|kunci|mindset|proof|kesimpulan|ringkas|quote|prinsip|rahasi)\b/.test(hay)) {
    return {
      id: 'quote',
      graphic: 'quote-frame',
      transition: 'blur-morph',
      motion: 'floating-drift',
      easing: 'circ-in-out',
      cue: 'Aturan Inti · Garis quote editorial + drift halus',
      notePrefix: 'Tonjolkan pesan prinsip/kesimpulan dengan frame kutipan bersih',
    };
  }
  if (/\b(insight|tanda|langkah|cara|tip|tips|poin|tahap|step)\b/.test(hay) || /^\d+[.)]/.test(scene.headline.trim())) {
    return {
      id: 'step',
      graphic: 'step-badge',
      transition: 'slide-up',
      motion: 'tilt-3d-sweep',
      easing: 'expo-out',
      cue: 'Poin/Langkah · Nomor urut besar + slide-up',
      notePrefix: 'Permudah pembaca mengikuti poin berurutan dengan badge angka besar',
    };
  }
  return {
    id: 'general',
    graphic: idx % 2 === 0 ? 'floating-orbs' : 'grid-lines',
    transition: 'fade',
    motion: 'floating-drift',
    easing: 'cubic-out',
    cue: 'Transisi narasi · Orba halus & komposisi seimbang',
    notePrefix: 'Jaga ritme visual tetap hidup di antara transisi ide',
  };
}

export function directScenesByIntent(
  scenes: StoryboardScene[],
  style: VideoOutputStyle,
  brandPrimary = '#111827'
): { scenes: StoryboardScene[]; summary: string; recommendedOverlays: OverlayEffect[] } {
  const directed = scenes.map((scene, idx) => {
    const intent = classifySceneIntent(scene, idx, scenes.length);
    let visualMode: SceneVisualMode = 'motion-kinetic';
    let useImage = false;
    let backgroundColor = brandPrimary;

    if (style === 'Motion Graphic') {
      visualMode =
        intent.id === 'data' || intent.id === 'step'
          ? 'motion-kinetic'
          : intent.id === 'cta'
          ? 'promo-highlight'
          : 'motion-kinetic';
      useImage = false;
      backgroundColor = idx % 2 === 0 ? '#0E1116' : brandPrimary;
    } else if (style === 'Animation') {
      visualMode = intent.id === 'quote' ? 'education-card' : 'animation-vector';
      useImage = false;
      backgroundColor = idx % 2 === 0 ? brandPrimary : '#141821';
    } else if (style === 'Education Motion') {
      visualMode =
        intent.id === 'hook' || intent.id === 'cta' ? 'motion-kinetic' : 'education-card';
      useImage = false;
    } else if (style === 'Promo Video') {
      visualMode =
        intent.id === 'hook' || intent.id === 'cta'
          ? 'promo-highlight'
          : intent.id === 'data'
          ? 'split-media'
          : 'motion-kinetic';
      useImage = Boolean(scene.imageUrl) && (intent.id === 'hook' || intent.id === 'data');
    } else {
      // Image Motion
      visualMode = intent.id === 'quote' ? 'split-media' : 'image-backdrop';
      useImage = Boolean(scene.imageUrl);
    }

    const metrics = extractSceneMetricBadges(scene);
    const metricHint = metrics.length > 0 ? ` (${metrics.join(' · ')})` : '';

    return {
      ...scene,
      visualMode,
      useImage,
      graphicElement: intent.graphic,
      transition: intent.transition,
      motion: intent.motion,
      easingCurve: intent.easing,
      backgroundColor,
      motionCue: intent.cue,
      scriptNote: `${intent.notePrefix}${metricHint}.`,
    };
  });

  const recommendedOverlays: OverlayEffect[] =
    style === 'Motion Graphic'
      ? ['corner-brackets', 'kinetic-waves', 'progress-bar']
      : style === 'Animation'
      ? ['aurora-flow', 'particles', 'progress-bar']
      : style === 'Education Motion'
      ? ['progress-bar']
      : style === 'Promo Video'
      ? ['confetti-drift', 'light-leak', 'progress-bar']
      : ['vignette', 'film-grain', 'progress-bar'];

  const nonImgCount = directed.filter((s) => !s.useImage).length;
  const summary = `Arahan otomatis "${style}": ${nonImgCount} scene grafis/motion murni dan ${
    directed.length - nonImgCount
  } scene foto, disesuaikan dengan maksud tiap scene (hook, masalah, data/angka, langkah, aturan, hingga CTA).`;

  return { scenes: directed, summary, recommendedOverlays };
}

export function drawCircuitNodesGraphic(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  accentColor: string,
  isLight: boolean
): void {
  ctx.save();
  const nodes = [
    { x: 0.14, y: 0.16 },
    { x: 0.36, y: 0.16 },
    { x: 0.44, y: 0.24 },
    { x: 0.78, y: 0.24 },
    { x: 0.86, y: 0.16 },
    { x: 0.18, y: 0.82 },
    { x: 0.42, y: 0.82 },
    { x: 0.56, y: 0.76 },
    { x: 0.84, y: 0.76 },
  ];
  const edges: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [5, 6],
    [6, 7],
    [7, 8],
  ];

  ctx.strokeStyle = isLight ? 'rgba(17,24,39,0.14)' : 'rgba(255,255,255,0.18)';
  ctx.lineWidth = Math.max(1.5, w * 0.003);
  for (const [a, b] of edges) {
    ctx.beginPath();
    ctx.moveTo(nodes[a].x * w, nodes[a].y * h);
    ctx.lineTo(nodes[b].x * w, nodes[b].y * h);
    ctx.stroke();
  }

  // Traveling glowing data pulses along circuit traces
  for (let i = 0; i < edges.length; i++) {
    const [a, b] = edges[i];
    const t = (timeSec * 0.55 + i * 0.27) % 1;
    const px = (nodes[a].x + (nodes[b].x - nodes[a].x) * t) * w;
    const py = (nodes[a].y + (nodes[b].y - nodes[a].y) * t) * h;
    ctx.fillStyle = accentColor;
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(3, w * 0.0065), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = 0.9;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const pulse = 1 + Math.sin(timeSec * 3.2 + i) * 0.25;
    ctx.fillStyle = i % 2 === 0 ? accentColor : isLight ? '#111827' : '#FFFFFF';
    ctx.beginPath();
    ctx.arc(n.x * w, n.y * h, Math.max(3.5, w * 0.0068) * pulse, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawHudReticleGraphic(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  accentColor: string,
  isLight: boolean
): void {
  ctx.save();
  const cx = w * 0.78;
  const cy = h * 0.22;
  const r = w * 0.145;

  ctx.translate(cx, cy);
  ctx.strokeStyle = isLight ? 'rgba(17,24,39,0.22)' : 'rgba(255,255,255,0.26)';
  ctx.lineWidth = Math.max(1.5, w * 0.003);

  // Outer rotating segmented arc
  ctx.save();
  ctx.rotate(timeSec * 0.55);
  ctx.setLineDash([r * 0.42, r * 0.22]);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Inner counter-rotating accent arc
  ctx.save();
  ctx.rotate(-timeSec * 0.85);
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = Math.max(2, w * 0.0048);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.68, 0, Math.PI * 1.15);
  ctx.stroke();
  ctx.restore();

  // Center crosshair
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = Math.max(1.5, w * 0.003);
  const cross = r * 0.18;
  ctx.beginPath();
  ctx.moveTo(-cross, 0);
  ctx.lineTo(cross, 0);
  ctx.moveTo(0, -cross);
  ctx.lineTo(0, cross);
  ctx.stroke();

  ctx.restore();
}

export function drawCodeTerminalGraphic(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  localTime: number,
  accentColor: string
): void {
  ctx.save();
  const cw = w * 0.68;
  const ch = h * 0.14;
  const x = w * 0.085;
  const y = h * 0.125;
  const reveal = clamp01(localTime / 0.55);

  ctx.fillStyle = 'rgba(10, 14, 22, 0.72)';
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = Math.max(1.5, w * 0.0025);
  ctx.beginPath();
  ctx.roundRect(x, y, cw, ch, Math.max(8, w * 0.018));
  ctx.fill();
  ctx.stroke();

  // Window control dots
  const dotY = y + ch * 0.2;
  const dotR = Math.max(3, w * 0.0065);
  ['#EF4444', '#F59E0B', '#22C55E'].forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x + w * 0.032 + i * w * 0.024, dotY, dotR, 0, Math.PI * 2);
    ctx.fill();
  });

  // Animated code/metric lines
  const lines = [0.62, 0.44, 0.72];
  lines.forEach((pct, i) => {
    const ly = y + ch * (0.44 + i * 0.2);
    const lw = cw * 0.8 * pct * clamp01(reveal * 1.4 - i * 0.2);
    ctx.fillStyle = i === 1 ? accentColor : 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.roundRect(x + w * 0.032, ly, Math.max(4, lw), Math.max(4, ch * 0.075), 3);
    ctx.fill();
  });

  // Blinking cursor
  if (Math.floor(localTime * 2.5) % 2 === 0) {
    ctx.fillStyle = accentColor;
    ctx.fillRect(x + w * 0.032 + cw * 0.8 * 0.72 * reveal + 6, y + ch * 0.82, Math.max(5, w * 0.01), Math.max(8, ch * 0.095));
  }
  ctx.restore();
}

export function drawSketchHighlightGraphic(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  sceneNumber: number,
  localTime: number,
  accentColor: string
): void {
  const rc = rough.canvas(ctx.canvas);
  const progress = clamp01(localTime / 0.55);
  ctx.save();
  ctx.globalAlpha = 0.88 * progress;
  // Hand-drawn loose circle accent in upper-right focal zone (seeded deterministically!)
  rc.circle(w * 0.79, h * 0.22, w * 0.2, {
    seed: 100 + sceneNumber * 17,
    stroke: accentColor,
    strokeWidth: Math.max(2, w * 0.0055),
    roughness: 1.8,
    bowing: 1.6,
  });
  // Double hand-drawn accent line near bottom edge of card/headline block
  rc.line(w * 0.085, h * 0.25, w * (0.085 + 0.34 * progress), h * 0.252, {
    seed: 300 + sceneNumber * 13,
    stroke: accentColor,
    strokeWidth: Math.max(2.5, w * 0.006),
    roughness: 1.6,
  });
  ctx.restore();
}

export function drawWavePulseGraphic(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  accentColor: string,
  isLight: boolean
): void {
  ctx.save();
  const waves = [
    { y: 0.22, amp: h * 0.022, color: accentColor, alpha: 0.85, freq: 3.0, speed: 2.1 },
    { y: 0.24, amp: h * 0.015, color: isLight ? '#111827' : '#FFFFFF', alpha: 0.32, freq: 4.5, speed: 1.6 },
  ];
  for (const wv of waves) {
    ctx.beginPath();
    ctx.strokeStyle = wv.color;
    ctx.globalAlpha = wv.alpha;
    ctx.lineWidth = Math.max(2, w * 0.0045);
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const px = w * 0.085 + (i / steps) * (w * 0.83);
      const env = Math.sin((i / steps) * Math.PI);
      const py =
        h * wv.y +
        Math.sin((i / steps) * Math.PI * wv.freq + timeSec * wv.speed) * wv.amp * env +
        sampleNoise2D(i * 0.12 + timeSec * 0.4, wv.freq) * wv.amp * 0.35 * env;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function drawScanlinesOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  accentColor: string
): void {
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  const gap = Math.max(6, Math.round(h / 120));
  for (let y = 0; y < h; y += gap) {
    ctx.fillRect(0, y, w, 1);
  }
  const sweepY = ((timeSec * 0.22) % 1.1 - 0.05) * h;
  const sg = ctx.createLinearGradient(0, sweepY - h * 0.06, 0, sweepY + h * 0.02);
  sg.addColorStop(0, 'rgba(0,0,0,0)');
  sg.addColorStop(0.7, `${accentColor}30`);
  sg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sg;
  ctx.fillRect(0, sweepY - h * 0.06, w, h * 0.08);
  ctx.restore();
}

export function drawDataRainOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  accentColor: string
): void {
  ctx.save();
  ctx.font = `500 ${Math.max(10, Math.round(w * 0.019))}px "JetBrains Mono", monospace`;
  const cols = 9;
  const glyphs = ['01', '10', '::', '>>', '4K', 'AI', '++'];
  for (let c = 0; c < cols; c++) {
    const x = w * (0.06 + (c / (cols - 1)) * 0.88);
    const speed = 0.11 + (c % 4) * 0.04;
    const baseY = ((c * 0.19 + timeSec * speed) % 1.15 - 0.08) * h;
    ctx.fillStyle = c % 3 === 0 ? accentColor : 'rgba(255,255,255,0.22)';
    ctx.globalAlpha = c % 3 === 0 ? 0.42 : 0.22;
    ctx.fillText(glyphs[(c + Math.floor(timeSec * 2)) % glyphs.length], x, baseY);
    ctx.fillText(glyphs[(c + 2 + Math.floor(timeSec * 2)) % glyphs.length], x, baseY - h * 0.04);
  }
  ctx.restore();
}

export function drawRadarSweepOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  accentColor: string
): void {
  ctx.save();
  const cx = w * 0.88;
  const cy = h * 0.9;
  const rad = w * 0.085;
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = Math.max(1, w * 0.0025);
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, rad * 0.55, 0, Math.PI * 2);
  ctx.stroke();
  const ang = timeSec * 1.6;
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = Math.max(2, w * 0.004);
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad);
  ctx.stroke();
  ctx.restore();
}


