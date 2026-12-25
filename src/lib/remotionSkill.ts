import type { VideoOutputStyle } from '../types';

export interface RemotionSkillModule {
  id: string;
  file: string;
  title: string;
  summary: string;
  coreRule: string;
  required?: boolean;
  rules: string[];
}

export const REMOTION_SKILL_VERSION = '2026.1 (remotion-best-practices)';

export const REMOTION_SKILL_MODULES: RemotionSkillModule[] = [
  {
    id: 'core-determinism',
    file: 'rules/core-determinism.md',
    title: 'Core & Determinisme Frame',
    summary: 'Semua render harus deterministik, murni bergantung pada frame.',
    coreRule: 'WAJIB gunakan useCurrentFrame() & useVideoConfig(), dilarang memakai animasi CSS atau state acak.',
    required: true,
    rules: [
      'Gunakan `useCurrentFrame()` dan `useVideoConfig()` sebagai satu-satunya sumber waktu animasi.',
      'DILARANG memakai CSS `transition`, CSS `@keyframes`, `animate-*` Tailwind, `setTimeout`, `requestAnimationFrame`, `Date.now()`, atau `Math.random()`.',
      'Jika butuh angka acak visual (mis. partikel/grain), gunakan fungsi hash deterministik berbasis indeks + `seed` statis atau `random(seed)` dari `remotion`.',
      'Setiap komponen scene dibungkus `<AbsoluteFill>` dan diekspor dengan struktur `<Composition id="CiptaGramVideo" ... />` yang eksplisit (`width`, `height`, `fps`, `durationInFrames`).',
    ],
  },
  {
    id: 'animations-timing',
    file: 'rules/animations.md',
    title: 'Animasi, Spring & Interpolate',
    summary: 'Fisika spring, easing tajam, dan clamping wajib di semua interpolate.',
    coreRule: 'Selalu sertakan extrapolateLeft/Right: "clamp" pada interpolate().',
    required: true,
    rules: [
      'Semua `interpolate(frame, inputRange, outputRange, opts)` WAJIB menyertakan `{ extrapolateLeft: "clamp", extrapolateRight: "clamp" }` agar nilai tidak melebar di luar rentang.',
      'Gunakan `spring({ frame, fps, config: { damping, stiffness, mass } })` untuk gerak masuk organik (damping 15–20 untuk tegas, 10–14 untuk elastis).',
      'Untuk transisi keluar, kurangi frame terhadap `durationInFrames` (mis. `[durationInFrames - 12, durationInFrames]`).',
      'Gunakan `Easing.out(Easing.cubic)` atau `Easing.inOut(Easing.ease)` bila memakai gerak linear terkontrol seperti Ken Burns atau wipe.',
    ],
  },
  {
    id: 'composition-sequencing',
    file: 'rules/sequencing.md',
    title: 'Sequencing & Struktur Timeline',
    summary: 'Susun scene secara akurat dengan `<Sequence>` / `<Series>` tanpa celah.',
    coreRule: 'Akumulasikan `from` berbasis `durationInFrames` bulat (Math.round).',
    rules: [
      'Konversi durasi detik ke frame dengan `Math.round(durationSec * fps)` dan pastikan `TOTAL_DURATION_IN_FRAMES` sama persis dengan jumlah seluruh durasi scene.',
      'Bungkus tiap scene dalam `<Sequence from={cursor} durationInFrames={scene.durationInFrames} name={...}>` atau `<Series.Sequence>` dengan `name` deskriptif agar rapi di Remotion Studio.',
      'Gunakan `premountFor={fps}` bila dibutuhkan untuk mencegah kedipan decoding gambar/audio saat perpindahan scene.',
    ],
  },
  {
    id: 'audio-voiceover-sync',
    file: 'rules/audio.md',
    title: 'Audio, Voiceover & 1s Hening',
    summary: 'Sinkronisasi presisi 1 detik hening awal + VO + 1 detik hening akhir dan ducking musik.',
    coreRule: 'Bungkus <Audio> voiceover di dalam <Sequence from={leadSilenceFrames}> (30 frame @ 30fps).',
    required: true,
    rules: [
      'Untuk setiap scene yang memiliki `voiceoverUrl`, WAJIB bungkus `<Audio src={scene.voiceoverUrl} />` di dalam `<Sequence from={scene.leadSilenceFrames || 30}>` (1 detik hening awal pada 30fps).',
      'Durasi scene mengikuti rumus: `leadSilence (1s) + voiceoverDuration + tailSilence (1s)`.',
      'Terapkan fade-in / fade-out halus pada audio background (`musicUrl`) memakai callback `volume={(f) => interpolate(...)}` serta ducking volume musik saat voiceover aktif (turun ke ~20–30%).',
    ],
  },
  {
    id: 'typography-brand',
    file: 'rules/typography.md',
    title: 'Tipografi & Font Brand',
    summary: 'Integrasi aman Primary, Secondary, dan Support font serta safe zone vertikal.',
    coreRule: 'Gunakan BRAND_THEME.displayFont, bodyFont, supportFont dengan safe margin 8–10%.',
    rules: [
      'Gunakan token `BRAND_THEME.displayFont` untuk headline, `BRAND_THEME.bodyFont` untuk paragraf pendukung, dan `BRAND_THEME.supportFont` untuk label scene, timecode, atau tag.',
      'Muat font secara deterministik (Google Fonts / `@remotion/google-fonts`) agar hasil render Chromium sama dengan preview.',
      'Jaga safe zone Instagram Reels/Story: hindari menempatkan teks penting di 12% atas atau 16% bawah layar (`padding: 88–110px` pada kanvas 1080px).',
      'Pastikan kontras teks tinggi dengan overlay gradient gelap halus di belakang teks.',
    ],
  },
  {
    id: 'media-assets',
    file: 'rules/assets.md',
    title: 'Media, Gambar & staticFile()',
    summary: 'Gunakan komponen `<Img>` Remotion dan resolusi path aset yang aman.',
    coreRule: 'Gunakan <Img> dari remotion, jangan tag HTML <img> mentah.',
    rules: [
      'Selalu impor dan gunakan `<Img src={...} />` dari `remotion` (bukan `<img>` biasa) agar Remotion menunggu gambar selesai dimuat sebelum merender frame.',
      'Gunakan `objectFit: "cover"` dengan `width: "100%"` dan `height: "100%"` di dalam container berdimensi pasti.',
      'Untuk aset lokal di folder `public/`, dukung `staticFile()` (sedangkan URL absolut `http/https` atau `/api/assets/...` dipakai langsung dengan fallback guard jika kosong).',
    ],
  },
  {
    id: 'captions-subtitles',
    file: 'rules/captions.md',
    title: 'Subtitle & Auto-Captioning',
    summary: 'Render subtitle sinkron dengan jeda voiceover dan gaya Reels/Editorial.',
    coreRule: 'Tampilkan subtitle berdasarkan frame global (`frame / fps`) di dalam safe zone.',
    rules: [
      'Render layer subtitle sebagai overlay global di atas `<Series>` / `<Sequence>` menggunakan waktu global `currentSec = frame / fps`.',
      'Cocokkan `cue.startSec <= currentSec && currentSec <= cue.endSec` sehingga tetap sejajar dengan jendela voiceover (setelah 1 detik hening awal).',
      'Dukung variasi gaya (`karaoke-highlight`, `boxed-caption`, `bold-reels`, `editorial-clean`) dengan `maxWidth: "86%"` dan `textAlign: "center"`.',
    ],
  },
  {
    id: 'transitions-overlays',
    file: 'rules/transitions-overlays.md',
    title: 'Transisi & Plugin Overlay',
    summary: 'Efek sinematik deterministik (vignette, grain, light leak, progress bar, lower third).',
    coreRule: 'Implementasikan transisi & overlay memakai CSS transform/opacity berbasis frame.',
    rules: [
      'Dukung transisi masuk/keluar berbasis `scene.transition` (`fade`, `slide-left`, `slide-up`, `zoom-cross`, `wipe-right`, `blur-dissolve`, `scale-pop`, `cut`).',
      'Dukung motion berbasis `scene.motion` (`ken-burns-in`, `ken-burns-out`, `parallax-pan`, `kinetic-bounce`, `elastic-scale`, `floating-drift`, `pulse-beat`, `static`).',
      'Untuk overlay aktif (`progress-bar`, `vignette`, `light-leak`, `lower-third`, `gradient-mesh`, `film-grain`, `waveform`, `particles`), buat komponen ringan tanpa canvas eksternal berat.',
    ],
  },
  {
    id: 'export-4k-ready',
    file: 'rules/render-4k.md',
    title: 'Kesiapan Ekspor 1080p & 4K',
    summary: 'Skala responsif berbasis lebar/tinggi komposisi agar tajam di 4K.',
    coreRule: 'Hitung ukuran font & padding proporsional terhadap width komposisi.',
    rules: [
      'Gunakan `const { width, height } = useVideoConfig();` dan skala dasar `const u = width / 1080;` sehingga font, padding, border radius, dan shadow tampil identik di `1080p` maupun `4K (2160p)`.',
      'Hindari pixel absolut kaku yang mengecil saat dirender ke 4K.',
      'Pastikan komponen diekspor dengan nama `BrandComposition` dan kompatibel dengan `src/Root.tsx` untuk `npx remotion studio` dan `npx remotion render --codec=h264`.',
    ],
  },
];

export const DEFAULT_ENABLED_SKILL_IDS = REMOTION_SKILL_MODULES.map((m) => m.id);

export const REMOTION_STYLE_PLAYBOOKS: Record<VideoOutputStyle, string> = {
  'Promo Video':
    'Gaya Promo Video: pacing cepat & tegas, transisi spring responsif (`damping: 16, stiffness: 180`), highlight penawaran dengan badge kontras aksen brand, scale-pop pada angka/diskon, CTA tegas di scene akhir.',
  'Motion Graphic':
    'Gaya Motion Graphic: fokus tipografi kinetik bertahap per baris, blok/panel geometris berwarna aksen brand yang masuk dengan stagger frame (`+6`, `+12`), easing tajam `Easing.out(Easing.cubic)`.',
  Animation:
    'Gaya Animation: gerak berlapis ekspresif (background parallax + foreground floating drift sinus deterministik `Math.sin(frame / 18)`), skala elastis (`damping: 10, stiffness: 140`), ritme visual bercerita.',
  'Education Motion':
    'Gaya Education Motion: pacing tenang mudah dibaca, struktur nomor langkah jelas (`01`, `02`, ...), card kontras tinggi, teks muncul bertahap mengikuti narasi, ruang aman besar untuk subtitle.',
  'Image Motion':
    'Gaya Image Motion: menonjolkan fotografi brand penuh layar dengan gerak Ken Burns lembut (1.0 -> 1.09), transisi cross-fade panjang (14 frame), tipografi editorial minimalis di safe area bawah.',
};

export function getActiveSkillModules(enabledIds?: string[]): RemotionSkillModule[] {
  if (!enabledIds || enabledIds.length === 0) {
    return REMOTION_SKILL_MODULES;
  }
  const allowed = new Set(enabledIds);
  return REMOTION_SKILL_MODULES.filter((m) => m.required || allowed.has(m.id));
}

export function compileRemotionSkillSystemPrompt(options: {
  outputStyle: VideoOutputStyle;
  enabledSkillIds?: string[];
  customRules?: string;
}): string {
  const activeModules = getActiveSkillModules(options.enabledSkillIds);
  const rulesText = activeModules
    .map(
      (mod, idx) =>
        `### ${idx + 1}. ${mod.title} (${mod.file})\n${mod.rules.map((r) => `- ${r}`).join('\n')}`
    )
    .join('\n\n');

  const customBlock = options.customRules?.trim()
    ? `\n\n### Aturan Tambahan Studio (Custom)\n${options.customRules.trim()}`
    : '';

  return [
    `Kamu adalah Senior Remotion & React Video Engineer yang WAJIB mematuhi embedded skill **remotion-best-practices (${REMOTION_SKILL_VERSION})** berikut ini.`,
    '',
    '## Playbook Gaya Terpilih',
    REMOTION_STYLE_PLAYBOOKS[options.outputStyle],
    '',
    '## Modul Skill Remotion Aktif',
    rulesText + customBlock,
    '',
    '## Kontrak Output',
    '- Kembalikan HANYA kode TypeScript TSX yang valid dan siap langsung ditempel ke `src/BrandComposition.tsx` tanpa penjelasan tambahan atau markdown fence.',
    '- Wajib ekspor `BRAND_THEME`, `SCENES`, `TOTAL_DURATION_IN_FRAMES`, dan komponen bernama `BrandComposition`.',
    '- Seluruh animasi wajib memakai API resmi `remotion` (`useCurrentFrame`, `useVideoConfig`, `interpolate`, `spring`, `Easing`, `AbsoluteFill`, `Sequence`, `Img`, `Audio`).',
  ].join('\n');
}

export function buildRemotionSkillMarkdown(options?: {
  enabledSkillIds?: string[];
  customRules?: string;
  brandName?: string;
}): string {
  const activeModules = getActiveSkillModules(options?.enabledSkillIds);
  const sections = activeModules
    .map(
      (mod) =>
        `## ${mod.title}\n> Sumber modul: \`${mod.file}\`\n\n${mod.rules.map((r) => `- ${r}`).join('\n')}`
    )
    .join('\n\n');

  const customSection = options?.customRules?.trim()
    ? `\n\n## Custom Studio Rules\n\n${options.customRules.trim()}`
    : '';

  return `---
name: remotion-best-practices
description: Embedded Remotion best practices skill for CiptaGram${options?.brandName ? ` (${options.brandName})` : ''}. Enforces deterministic frame-based rendering, audio lead/tail silence sync, typography safety, captions, and 4K scaling.
version: "${REMOTION_SKILL_VERSION}"
---

# Remotion Best Practices Skill — CiptaGram

${sections}${customSection}
`;
}
