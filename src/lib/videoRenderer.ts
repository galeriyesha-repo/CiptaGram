import type {
  BrandProfile,
  OverlayEffect,
  StoryboardProject,
  StoryboardScene,
  SubtitleCue,
} from '../types';
import {
  drawAuroraFlowOverlay,
  drawCircuitNodesGraphic,
  drawCodeTerminalGraphic,
  drawConfettiDriftOverlay,
  drawCornerBracketsOverlay,
  drawDataRainOverlay,
  drawHudReticleGraphic,
  drawKineticWavesOverlay,
  drawRadarSweepOverlay,
  drawScanlinesOverlay,
  drawSketchHighlightGraphic,
  drawWavePulseGraphic,
  evaluateEasing,
  extractSceneMetricBadges,
  sampleNoise2D,
} from './motionPlugins';

export interface RenderFrameParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  timeSec: number;
  totalDurationSec: number;
  storyboard: StoryboardProject;
  brand: BrandProfile;
  images: Map<string, HTMLImageElement>;
  logoImage?: HTMLImageElement | null;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - clamp(t, 0, 1), 3);
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const x = clamp(t, 0, 1);
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  scale = 1,
  offsetX = 0,
  offsetY = 0
): void {
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const canvasRatio = w / Math.max(1, h);
  let drawW = w;
  let drawH = h;
  if (imgRatio > canvasRatio) {
    drawH = h;
    drawW = h * imgRatio;
  } else {
    drawW = w;
    drawH = w / imgRatio;
  }
  drawW *= scale;
  drawH *= scale;
  const x = (w - drawW) / 2 + offsetX;
  const y = (h - drawH) / 2 + offsetY;
  ctx.drawImage(img, x, y, drawW, drawH);
}

function findSceneAtTime(
  scenes: StoryboardScene[],
  timeSec: number
): { scene: StoryboardScene; localTime: number; index: number } | null {
  if (scenes.length === 0) return null;
  let cursor = 0;
  for (let i = 0; i < scenes.length; i++) {
    const dur = Math.max(0.5, scenes[i].durationSec);
    if (timeSec < cursor + dur || i === scenes.length - 1) {
      return { scene: scenes[i], localTime: clamp(timeSec - cursor, 0, dur), index: i };
    }
    cursor += dur;
  }
  return null;
}

function findSubtitleAtTime(cues: SubtitleCue[], timeSec: number): SubtitleCue | null {
  return cues.find((c) => timeSec >= c.startSec && timeSec <= c.endSec) ?? null;
}

function drawOverlayPlugins(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  totalDurationSec: number,
  overlays: OverlayEffect[],
  brand: BrandProfile
): void {
  if (overlays.includes('gradient-mesh')) {
    const gx = w * (0.25 + 0.15 * Math.sin(timeSec * 0.7));
    const gy = h * (0.2 + 0.1 * Math.cos(timeSec * 0.5));
    const grad = ctx.createRadialGradient(gx, gy, w * 0.05, gx, gy, w * 0.8);
    grad.addColorStop(0, `${brand.accentColor}44`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  if (overlays.includes('light-leak')) {
    const pulse = 0.12 + 0.08 * Math.sin(timeSec * 1.4);
    const leak = ctx.createLinearGradient(0, 0, w * 0.85, h * 0.5);
    leak.addColorStop(0, `rgba(255, 198, 128, ${pulse})`);
    leak.addColorStop(0.45, `rgba(217, 72, 38, ${pulse * 0.55})`);
    leak.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = leak;
    ctx.fillRect(0, 0, w, h);
  }

  if (overlays.includes('vignette')) {
    const vig = ctx.createRadialGradient(w / 2, h / 2, w * 0.28, w / 2, h / 2, Math.max(w, h) * 0.75);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.48)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  if (overlays.includes('particles')) {
    ctx.save();
    for (let i = 0; i < 18; i++) {
      const px = ((Math.sin(i * 19.7) * 0.5 + 0.5) * w + Math.sin(timeSec * 0.4 + i) * 28) % w;
      const py = ((i * 73.1 + timeSec * (18 + (i % 5) * 6)) % h);
      const r = 1.5 + (i % 3) * 1.1;
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.arc(px, h - py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (overlays.includes('film-grain')) {
    ctx.save();
    ctx.globalAlpha = 0.055;
    const step = Math.max(12, Math.round(w / 45));
    for (let x = 0; x < w; x += step) {
      for (let y = 0; y < h; y += step) {
        const hash = Math.sin(x * 12.9898 + y * 78.233 + Math.floor(timeSec * 24) * 3.17) * 43758.5453;
        const grain = hash - Math.floor(hash);
        ctx.fillStyle = grain > 0.5 ? '#FFFFFF' : '#000000';
        ctx.fillRect(x, y, 2, 2);
      }
    }
    ctx.restore();
  }

  if (overlays.includes('waveform')) {
    const barCount = 24;
    const barW = Math.max(3, w * 0.008);
    const gap = barW * 1.1;
    const totalW = barCount * barW + (barCount - 1) * gap;
    const startX = (w - totalW) / 2;
    const baseY = h * 0.095;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < barCount; i++) {
      const amp = 0.25 + 0.75 * Math.abs(Math.sin(timeSec * 7.5 + i * 0.55));
      const bh = amp * h * 0.028;
      ctx.beginPath();
      ctx.roundRect(startX + i * (barW + gap), baseY - bh / 2, barW, bh, barW);
      ctx.fill();
    }
    ctx.restore();
  }

  if (overlays.includes('aurora-flow')) {
    drawAuroraFlowOverlay(
      ctx,
      w,
      h,
      timeSec,
      brand.primaryColor || '#111827',
      brand.accentColor || '#D94826'
    );
  }

  if (overlays.includes('kinetic-waves')) {
    drawKineticWavesOverlay(ctx, w, h, timeSec, brand.accentColor || '#D94826');
  }

  if (overlays.includes('confetti-drift')) {
    drawConfettiDriftOverlay(
      ctx,
      w,
      h,
      timeSec,
      brand.accentColor || '#D94826',
      brand.secondaryColor || '#1F2937'
    );
  }

  if (overlays.includes('corner-brackets')) {
    drawCornerBracketsOverlay(ctx, w, h, timeSec, brand.accentColor || '#D94826');
  }

  if (overlays.includes('scanlines')) {
    drawScanlinesOverlay(ctx, w, h, timeSec, brand.accentColor || '#D94826');
  }

  if (overlays.includes('data-rain')) {
    drawDataRainOverlay(ctx, w, h, timeSec, brand.accentColor || '#D94826');
  }

  if (overlays.includes('radar-sweep')) {
    drawRadarSweepOverlay(ctx, w, h, timeSec, brand.accentColor || '#D94826');
  }

  if (overlays.includes('progress-bar')) {
    const pct = totalDurationSec > 0 ? clamp(timeSec / totalDurationSec, 0, 1) : 0;
    const barH = Math.max(4, h * 0.006);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(0, 0, w, barH);
    ctx.fillStyle = brand.accentColor || '#D94826';
    ctx.fillRect(0, 0, w * pct, barH);
  }
}

export function renderCompositionFrame(params: RenderFrameParams): void {
  const { ctx, width: w, height: h, timeSec, totalDurationSec, storyboard, brand, images, logoImage } = params;
  ctx.save();
  ctx.fillStyle = brand.primaryColor || '#111827';
  ctx.fillRect(0, 0, w, h);

  const active = findSceneAtTime(storyboard.scenes, timeSec);
  if (!active) {
    ctx.restore();
    return;
  }

  const { scene, localTime } = active;
  const dur = Math.max(0.5, scene.durationSec);
  const progress = clamp(localTime / dur, 0, 1);
  const activeEasing = scene.easingCurve || storyboard.remotionConfig.defaultEasing || 'cubic-out';
  const rawEnterT = evaluateEasing(activeEasing, localTime / 0.62);
  const enterT = clamp(rawEnterT, 0, 1);
  const exitT = localTime > dur - 0.35 ? clamp((dur - localTime) / 0.35, 0, 1) : 1;

  // Transition transforms
  let alpha = 1;
  let tx = 0;
  let ty = 0;
  let transScale = 1;
  let blurPx = 0;

  if (scene.transition === 'fade') {
    alpha = clamp(enterT * exitT, 0, 1);
  } else if (scene.transition === 'slide-left') {
    tx = (1 - rawEnterT) * w * 0.25;
    alpha = clamp(enterT * 1.15 * exitT, 0, 1);
  } else if (scene.transition === 'slide-up') {
    ty = (1 - rawEnterT) * h * 0.12;
    alpha = clamp(enterT * 1.15 * exitT, 0, 1);
  } else if (scene.transition === 'zoom-crossfade') {
    transScale = 1.12 - 0.12 * rawEnterT;
    alpha = clamp(enterT * exitT, 0, 1);
  } else if (scene.transition === 'blur-morph') {
    blurPx = (1 - enterT) * 14;
    alpha = clamp(enterT * exitT, 0, 1);
  } else if (scene.transition === 'film-burn') {
    alpha = clamp(exitT, 0, 1);
  } else if (scene.transition === 'spin-reveal') {
    transScale = 0.92 + 0.08 * easeOutBack(localTime / 0.6);
    alpha = clamp(enterT * exitT, 0, 1);
  } else if (scene.transition === 'wipe-diagonal') {
    ctx.beginPath();
    const edge = enterT * (w + h * 0.8);
    ctx.moveTo(0, 0);
    ctx.lineTo(edge, 0);
    ctx.lineTo(edge - h * 0.8, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.clip();
  } else if (scene.transition === 'iris-circle') {
    const maxR = Math.hypot(w, h) * 0.56;
    const rad = Math.max(12, enterT * maxR);
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, rad, 0, Math.PI * 2);
    ctx.clip();
  } else if (scene.transition === 'glitch-slice') {
    if (localTime < 0.32) {
      const jitter = (1 - localTime / 0.32) * w * 0.045;
      tx = sampleNoise2D(localTime * 42, scene.sceneNumber) * jitter;
    }
    alpha = clamp((0.4 + enterT * 0.6) * exitT, 0, 1);
  }

  // Camera motion plugin
  let motionScale = 1.04;
  let mx = 0;
  let my = 0;
  switch (scene.motion) {
    case 'ken-burns-in':
      motionScale = 1.0 + progress * 0.12;
      break;
    case 'ken-burns-out':
      motionScale = 1.14 - progress * 0.12;
      break;
    case 'parallax-pan':
      motionScale = 1.12;
      mx = (progress - 0.5) * -w * 0.06;
      my = Math.sin(progress * Math.PI) * -h * 0.02;
      break;
    case 'floating-drift':
      motionScale = 1.08;
      my = Math.sin(timeSec * 1.3) * h * 0.015;
      mx = Math.cos(timeSec * 0.9) * w * 0.015;
      break;
    case 'pulse-beat':
      motionScale = 1.04 + Math.abs(Math.sin(timeSec * 3.14)) * 0.035;
      break;
    case 'elastic-scale':
      motionScale = 1.0 + 0.06 * easeOutBack(clamp(localTime / 0.8, 0, 1));
      break;
    case 'kinetic-bounce':
      motionScale = 1.06;
      my = Math.abs(Math.sin(localTime * 3.2)) * -h * 0.01 * (1 - progress * 0.5);
      break;
    case 'handheld-noise':
      motionScale = 1.09;
      mx = sampleNoise2D(timeSec * 0.65, 2.1) * w * 0.022;
      my = sampleNoise2D(5.4, timeSec * 0.55) * h * 0.018;
      break;
    case 'spring-pop': {
      const springT = evaluateEasing('elastic-spring', clamp(localTime / 0.72, 0, 1));
      motionScale = 0.94 + 0.1 * springT;
      break;
    }
    case 'tilt-3d-sweep':
      motionScale = 1.12;
      mx = Math.sin((progress - 0.5) * Math.PI) * -w * 0.055;
      my = Math.cos(progress * Math.PI) * h * 0.016;
      break;
    default:
      motionScale = 1;
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  if (blurPx > 0.2) {
    ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
  }
  ctx.translate(tx, ty);

  // Resolve effective visual mode & whether background image should be rendered
  const visualMode =
    scene.visualMode ||
    (storyboard.remotionConfig.outputStyle === 'Motion Graphic'
      ? 'motion-kinetic'
      : storyboard.remotionConfig.outputStyle === 'Animation'
      ? 'animation-vector'
      : storyboard.remotionConfig.outputStyle === 'Education Motion'
      ? 'education-card'
      : storyboard.remotionConfig.outputStyle === 'Promo Video'
      ? 'promo-highlight'
      : 'image-backdrop');
  const shouldUseImage =
    scene.useImage !== undefined
      ? scene.useImage
      : visualMode === 'image-backdrop' || visualMode === 'split-media' || visualMode === 'promo-highlight';
  const graphicEl = scene.graphicElement || 'none';
  const accent = brand.accentColor || '#D94826';
  const baseBg = scene.backgroundColor || brand.primaryColor || '#1F1B18';
  const secBg = brand.secondaryColor || '#111827';

  // Background layer (Layer 0): photo is ALWAYS allowed as backdrop behind ANY motion/animation style
  const img = shouldUseImage && scene.imageUrl ? images.get(scene.imageUrl) : undefined;
  const hasLoadedImg = Boolean(img && img.complete && img.naturalWidth > 0);
  const isLightEduCard = visualMode === 'education-card';
  const bgScale = clamp(scene.backdropScale ?? 1, 1, 1.4);
  const bgBlur = clamp(scene.backdropBlurPx ?? (hasLoadedImg && (visualMode === 'motion-kinetic' || visualMode === 'animation-vector') ? 4 : 0), 0, 20);
  const scrimAlpha = clamp(scene.overlayOpacity ?? 0.62, 0.15, 0.92);

  if (visualMode === 'split-media') {
    // Crisp top photo + bottom solid brand panel
    ctx.fillStyle = baseBg;
    ctx.fillRect(0, 0, w, h);
    const splitH = h * 0.46;
    if (hasLoadedImg && img) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, splitH);
      ctx.clip();
      if (bgBlur > 0.2) ctx.filter = `blur(${bgBlur.toFixed(1)}px)`;
      drawCoverImage(ctx, img, w, splitH, motionScale * transScale * bgScale, mx, my);
      ctx.restore();
    } else {
      const topGrad = ctx.createLinearGradient(0, 0, w, splitH);
      topGrad.addColorStop(0, accent);
      topGrad.addColorStop(1, secBg);
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, w, splitH);
    }
    // Animated divider accent bar
    ctx.fillStyle = accent;
    ctx.fillRect(0, splitH - 3, w * enterT, 6);
  } else if (hasLoadedImg && img) {
    // Draw photo backdrop for ALL styles (image-backdrop, promo-highlight, motion-kinetic, animation-vector, education-card)
    ctx.save();
    if (bgBlur > 0.2) ctx.filter = `blur(${bgBlur.toFixed(1)}px)`;
    drawCoverImage(ctx, img, w, h, motionScale * transScale * bgScale, mx, my);
    ctx.restore();

    // Harmonized scrim tint so foreground motion & typography stay crystal sharp
    if (visualMode === 'education-card') {
      ctx.fillStyle = `rgba(248, 247, 244, ${clamp(0.45 + scrimAlpha * 0.42, 0.45, 0.9)})`;
      ctx.fillRect(0, 0, w, h);
    } else if (visualMode === 'motion-kinetic' || visualMode === 'animation-vector') {
      const tint = ctx.createLinearGradient(0, 0, 0, h);
      tint.addColorStop(0, `rgba(10, 14, 22, ${clamp(scrimAlpha * 0.85, 0.25, 0.85)})`);
      tint.addColorStop(0.55, `rgba(10, 14, 22, ${clamp(scrimAlpha * 0.96, 0.35, 0.92)})`);
      tint.addColorStop(1, `rgba(10, 14, 22, ${clamp(scrimAlpha + 0.14, 0.4, 0.95)})`);
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, w, h);
    }
  } else if (visualMode === 'education-card') {
    const eduGrad = ctx.createLinearGradient(0, 0, w, h);
    eduGrad.addColorStop(0, '#F8F7F4');
    eduGrad.addColorStop(1, '#ECEAE4');
    ctx.fillStyle = eduGrad;
    ctx.fillRect(0, 0, w, h);
  } else if (visualMode === 'animation-vector') {
    const vecGrad = ctx.createLinearGradient(0, 0, w, h);
    vecGrad.addColorStop(0, baseBg);
    vecGrad.addColorStop(0.55, secBg);
    vecGrad.addColorStop(1, '#0E1116');
    ctx.fillStyle = vecGrad;
    ctx.fillRect(0, 0, w, h);
  } else {
    const kinGrad = ctx.createLinearGradient(0, 0, w, h);
    kinGrad.addColorStop(0, '#0E1116');
    kinGrad.addColorStop(0.55, baseBg);
    kinGrad.addColorStop(1, '#111827');
    ctx.fillStyle = kinGrad;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.filter = 'none';

  // Animated graphic elements per scene (deterministic time-based!)
  if (visualMode === 'motion-kinetic' || graphicEl === 'grid-lines') {
    ctx.save();
    ctx.strokeStyle = isLightEduCard ? 'rgba(17,24,39,0.06)' : 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    const gridSize = Math.max(36, Math.round(w * 0.09));
    const offset = (localTime * 18) % gridSize;
    for (let x = -gridSize; x < w + gridSize; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x + offset, 0);
      ctx.lineTo(x + offset, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (visualMode === 'animation-vector' || graphicEl === 'floating-orbs') {
    ctx.save();
    const orbSeeds = [
      { cx: 0.2, cy: 0.24, r: 0.22, speed: 0.75, color: `${accent}36` },
      { cx: 0.82, cy: 0.34, r: 0.28, speed: 0.55, color: 'rgba(255,255,255,0.11)' },
      { cx: 0.72, cy: 0.78, r: 0.24, speed: 0.9, color: `${accent}26` },
      { cx: 0.16, cy: 0.82, r: 0.16, speed: 1.15, color: 'rgba(255,255,255,0.08)' },
    ];
    for (let i = 0; i < orbSeeds.length; i++) {
      const o = orbSeeds[i];
      const ox = w * o.cx + Math.sin(timeSec * o.speed + i * 2) * w * 0.045;
      const oy = h * o.cy + Math.cos(timeSec * o.speed * 0.85 + i) * h * 0.035;
      const rad = w * o.r * (0.94 + Math.sin(timeSec * 1.4 + i) * 0.06);
      const rg = ctx.createRadialGradient(ox, oy, rad * 0.08, ox, oy, rad);
      rg.addColorStop(0, o.color);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(ox, oy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    // Crisp rotating geometric ring
    ctx.translate(w * 0.76, h * 0.28);
    ctx.rotate(timeSec * 0.35);
    ctx.strokeStyle = `${accent}AA`;
    ctx.lineWidth = Math.max(2, w * 0.005);
    ctx.setLineDash([w * 0.04, w * 0.025]);
    ctx.beginPath();
    ctx.arc(0, 0, w * 0.14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (graphicEl === 'callout-ring') {
    ctx.save();
    const pulseR = w * (0.14 + (Math.sin(localTime * 2.5) * 0.5 + 0.5) * 0.05);
    ctx.strokeStyle = `${accent}99`;
    ctx.lineWidth = Math.max(2, w * 0.005);
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.34, pulseR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.34, pulseR * 1.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (visualMode === 'promo-highlight' || graphicEl === 'diagonal-ribbon') {
    ctx.save();
    ctx.translate(-w * 0.1, h * 0.12);
    ctx.rotate(-0.14);
    ctx.fillStyle = accent;
    const ribbonW = w * 1.25 * easeOutCubic(localTime / 0.45);
    ctx.fillRect(0, 0, ribbonW, h * 0.022);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(0, h * 0.032, ribbonW * 0.65, h * 0.008);
    ctx.restore();
  }

  if (graphicEl === 'stat-bars') {
    ctx.save();
    const metrics = extractSceneMetricBadges(scene);
    const barCount = Math.max(4, metrics.length + 2);
    const bxStart = w * 0.085;
    const byBottom = h * 0.285;
    const bw = w * 0.056;
    const gap = w * 0.026;
    for (let i = 0; i < barCount; i++) {
      const targetH = h * (0.048 + ((i * 29 + scene.sceneNumber * 7) % 10) * 0.01);
      const bh = targetH * easeOutBack((localTime - i * 0.08) / 0.52);
      ctx.fillStyle =
        i === barCount - 1
          ? accent
          : isLightEduCard
          ? 'rgba(17,24,39,0.16)'
          : 'rgba(255,255,255,0.24)';
      ctx.beginPath();
      ctx.roundRect(bxStart + i * (bw + gap), byBottom - bh, bw, bh, 4);
      ctx.fill();
    }
    if (metrics.length > 0) {
      const labelFont = `"${brand.supportFont || 'JetBrains Mono'}", monospace`;
      ctx.font = `700 ${Math.round(w * 0.036)}px ${labelFont}`;
      ctx.fillStyle = isLightEduCard ? '#111827' : '#FFFFFF';
      ctx.textBaseline = 'bottom';
      ctx.fillText(metrics[0], bxStart + barCount * (bw + gap) + w * 0.02, byBottom - h * 0.045);
      if (metrics[1]) {
        ctx.font = `500 ${Math.round(w * 0.024)}px ${labelFont}`;
        ctx.fillStyle = accent;
        ctx.fillText(
          metrics.slice(1).join('  ·  '),
          bxStart + barCount * (bw + gap) + w * 0.02,
          byBottom - h * 0.01
        );
      }
    }
    ctx.restore();
  }

  if (graphicEl === 'step-badge' && visualMode !== 'education-card') {
    ctx.save();
    const numFont = `"${brand.supportFont || 'JetBrains Mono'}", monospace`;
    ctx.font = `700 ${Math.round(w * 0.28)}px ${numFont}`;
    ctx.fillStyle = isLightEduCard ? 'rgba(17,24,39,0.06)' : `${accent}24`;
    ctx.textBaseline = 'top';
    const slideX = (1 - enterT) * w * 0.08;
    ctx.fillText(String(scene.sceneNumber).padStart(2, '0'), w * 0.56 + slideX, h * 0.14);
    ctx.restore();
  }

  // Tech & all-sector foreground motion graphics (Layer 1 — sits cleanly above backdrop photo!)
  if (graphicEl === 'circuit-nodes') {
    drawCircuitNodesGraphic(ctx, w, h, timeSec, accent, isLightEduCard);
  }
  if (graphicEl === 'hud-reticle') {
    drawHudReticleGraphic(ctx, w, h, timeSec, accent, isLightEduCard);
  }
  if (graphicEl === 'code-terminal') {
    drawCodeTerminalGraphic(ctx, w, h, localTime, accent);
  }
  if (graphicEl === 'sketch-highlight') {
    drawSketchHighlightGraphic(ctx, w, h, scene.sceneNumber, localTime, accent);
  }
  if (graphicEl === 'wave-pulse') {
    drawWavePulseGraphic(ctx, w, h, timeSec, accent, isLightEduCard);
  }

  // Film burn flash during transition entry
  if (scene.transition === 'film-burn' && localTime < 0.45) {
    const burnA = (1 - localTime / 0.45) * 0.65;
    ctx.fillStyle = `rgba(255, 190, 120, ${burnA})`;
    ctx.fillRect(0, 0, w, h);
  }

  // Measured contrast scrim ONLY when drawing over background photo
  if (hasLoadedImg && img && (visualMode === 'image-backdrop' || visualMode === 'promo-highlight')) {
    const scrim = ctx.createLinearGradient(0, 0, 0, h);
    if (scene.layoutVariant === 'split-top') {
      scrim.addColorStop(0, `rgba(12,14,18,${clamp(scrimAlpha + 0.16, 0.2, 0.92)})`);
      scrim.addColorStop(0.5, 'rgba(12,14,18,0.25)');
      scrim.addColorStop(1, 'rgba(12,14,18,0.45)');
    } else if (scene.layoutVariant === 'center-statement') {
      scrim.addColorStop(0, `rgba(12,14,18,${scrimAlpha * 0.72})`);
      scrim.addColorStop(0.5, `rgba(12,14,18,${clamp(scrimAlpha + 0.08, 0.2, 0.92)})`);
      scrim.addColorStop(1, `rgba(12,14,18,${clamp(scrimAlpha + 0.15, 0.25, 0.95)})`);
    } else {
      scrim.addColorStop(0, 'rgba(12,14,18,0.16)');
      scrim.addColorStop(0.45, `rgba(12,14,18,${scrimAlpha * 0.48})`);
      scrim.addColorStop(1, `rgba(12,14,18,${clamp(scrimAlpha + 0.26, 0.35, 0.95)})`);
    }
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w, h);
  }

  // Typography block (Layer 2)
  const padX = w * 0.085;
  const maxTextW = w - padX * 2;
  const fScale = clamp(scene.fontScale ?? 1, 0.75, 1.35);
  const headlineSize = Math.round(
    (visualMode === 'motion-kinetic' || visualMode === 'animation-vector' ? w * 0.092 : w * 0.082) *
      fScale
  );
  const supportSize = Math.round(w * 0.038 * Math.min(1.18, 0.8 + fScale * 0.2));
  const kickerSize = Math.round(w * 0.028);

  const rawTextEnter = evaluateEasing(
    visualMode === 'promo-highlight' && !scene.easingCurve ? 'back-overshoot' : activeEasing,
    (localTime - 0.06) / 0.54
  );
  const textEnter = clamp(rawTextEnter, 0, 1.15);
  const textLift = (1 - rawTextEnter) * h * 0.038;

  ctx.save();
  ctx.globalAlpha = alpha * clamp(textEnter, 0, 1);
  ctx.translate(0, textLift);

  const displayFont = `"${brand.primaryFont || 'Bricolage Grotesque'}", sans-serif`;
  const bodyFont = `"${brand.secondaryFont || 'Plus Jakarta Sans'}", sans-serif`;
  const supportFont = `"${brand.supportFont || 'JetBrains Mono'}", monospace`;

  ctx.font = `700 ${headlineSize}px ${displayFont}`;
  const headlineLines = wrapText(ctx, scene.headline, maxTextW).slice(0, 4);

  ctx.font = `400 ${supportSize}px ${bodyFont}`;
  const supportLines = wrapText(ctx, scene.supportingText, maxTextW).slice(0, 4);

  const blockH =
    kickerSize * 1.8 +
    headlineLines.length * headlineSize * 1.08 +
    supportLines.length * supportSize * 1.42 +
    h * 0.03;

  let startY = h - h * 0.16 - blockH;
  if (visualMode === 'split-media') {
    startY = h * 0.52;
  } else if (visualMode === 'education-card') {
    startY = (h - blockH) / 2;
    // Crisp high-contrast card container
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = 'rgba(17,24,39,0.12)';
    ctx.lineWidth = Math.max(2, w * 0.004);
    ctx.beginPath();
    ctx.roundRect(padX * 0.65, startY - h * 0.05, w - padX * 1.3, blockH + h * 0.095, w * 0.032);
    ctx.fill();
    ctx.stroke();

    // Oversized editorial step badge watermark
    if (graphicEl === 'step-badge' || true) {
      ctx.font = `700 ${Math.round(w * 0.18)}px ${supportFont}`;
      ctx.fillStyle = `${accent}18`;
      ctx.textBaseline = 'top';
      ctx.fillText(String(scene.sceneNumber).padStart(2, '0'), w - padX * 2.55, startY - h * 0.03);
    }
  } else if (scene.layoutVariant === 'center-statement' || visualMode === 'motion-kinetic' || visualMode === 'animation-vector') {
    startY = (h - blockH) / 2;
  } else if (scene.layoutVariant === 'split-top') {
    startY = h * 0.13;
  } else if (scene.layoutVariant === 'minimal-card') {
    startY = h - h * 0.17 - blockH;
    ctx.fillStyle = 'rgba(14, 17, 22, 0.72)';
    ctx.beginPath();
    ctx.roundRect(padX * 0.7, startY - h * 0.032, w - padX * 1.4, blockH + h * 0.055, w * 0.028);
    ctx.fill();
  }

  // Quote frame decoration
  if (graphicEl === 'quote-frame') {
    ctx.fillStyle = accent;
    ctx.fillRect(padX * 0.8, startY, Math.max(4, w * 0.01), blockH);
  }

  // Scene number kicker
  ctx.textBaseline = 'top';
  ctx.font = `600 ${kickerSize}px ${supportFont}`;
  ctx.fillStyle = accent;
  const modeTag =
    visualMode === 'motion-kinetic'
      ? 'MOTION'
      : visualMode === 'animation-vector'
      ? 'ANIMATION'
      : visualMode === 'education-card'
      ? 'EDUKASI'
      : visualMode === 'promo-highlight'
      ? 'PROMO'
      : scene.role.toUpperCase();
  const kickerText = `${String(scene.sceneNumber).padStart(2, '0')} · ${modeTag}`;
  ctx.fillText(kickerText, padX, startY);

  let yCursor = startY + kickerSize * 1.85;

  // Kinetic underline rule under kicker on motion/promo slides
  if (visualMode === 'motion-kinetic' || visualMode === 'promo-highlight') {
    ctx.fillStyle = accent;
    ctx.fillRect(padX, yCursor - kickerSize * 0.4, w * 0.14 * clamp(textEnter, 0, 1), Math.max(3, h * 0.004));
  }

  // Headline
  ctx.font = `700 ${headlineSize}px ${displayFont}`;
  ctx.fillStyle = isLightEduCard ? '#111827' : scene.textColor || '#FFFFFF';
  for (const line of headlineLines) {
    ctx.fillText(line, padX, yCursor);
    yCursor += headlineSize * 1.08;
  }

  yCursor += h * 0.018;

  // Supporting text
  ctx.font = `400 ${supportSize}px ${bodyFont}`;
  ctx.fillStyle = isLightEduCard ? '#374151' : 'rgba(255,255,255,0.88)';
  for (const line of supportLines) {
    ctx.fillText(line, padX, yCursor);
    yCursor += supportSize * 1.42;
  }

  ctx.restore();
  ctx.restore();

  // Brand watermark / lower third
  const overlays = storyboard.remotionConfig.activeOverlays;
  if (storyboard.remotionConfig.showWatermark || overlays.includes('lower-third')) {
    ctx.save();
    const wmY = h * 0.045;
    if (logoImage && logoImage.complete && logoImage.naturalWidth > 0) {
      const ls = w * 0.068;
      ctx.drawImage(logoImage, padX, wmY, ls, ls);
    }
    const textX = logoImage ? padX + w * 0.088 : padX;
    ctx.font = `600 ${Math.round(w * 0.028)}px "${brand.secondaryFont || 'Plus Jakarta Sans'}", sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.textBaseline = 'middle';
    ctx.fillText(brand.brandName, textX, wmY + w * 0.026);
    ctx.font = `400 ${Math.round(w * 0.022)}px "${brand.secondaryFont || 'Plus Jakarta Sans'}", sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.fillText(brand.instagramUsername || '', textX, wmY + w * 0.056);
    ctx.restore();
  }

  // Overlays plugin stack
  drawOverlayPlugins(ctx, w, h, timeSec, totalDurationSec, overlays, brand);

  // Auto-Subtitle overlay
  if (storyboard.remotionConfig.subtitleEnabled) {
    const cue = findSubtitleAtTime(storyboard.subtitles, timeSec);
    if (cue && cue.text.trim()) {
      ctx.save();
      const subStyle = storyboard.remotionConfig.subtitleStyle;
      const subSize = Math.round(w * 0.036);
      ctx.font = `700 ${subSize}px "${brand.secondaryFont || 'Plus Jakarta Sans'}", sans-serif`;
      const lines = wrapText(ctx, cue.text, w * 0.82).slice(0, 2);
      const lineH = subSize * 1.32;
      const boxH = lines.length * lineH + subSize * 0.7;
      const boxY = h - h * 0.115 - boxH / 2;

      if (subStyle === 'boxed-caption') {
        const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
        const bw = Math.min(w * 0.9, widest + subSize * 1.2);
        ctx.fillStyle = 'rgba(17, 24, 39, 0.88)';
        ctx.beginPath();
        ctx.roundRect((w - bw) / 2, boxY, bw, boxH, subSize * 0.35);
        ctx.fill();
      } else if (subStyle === 'karaoke-highlight') {
        const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
        const bw = Math.min(w * 0.9, widest + subSize * 1.1);
        ctx.fillStyle = brand.accentColor || '#D94826';
        ctx.beginPath();
        ctx.roundRect((w - bw) / 2, boxY, bw, boxH, subSize * 0.32);
        ctx.fill();
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';
      if (subStyle === 'bold-reels' || subStyle === 'editorial-clean') {
        ctx.shadowColor = 'rgba(0,0,0,0.85)';
        ctx.shadowBlur = subStyle === 'bold-reels' ? 14 : 8;
        ctx.shadowOffsetY = 2;
      }
      lines.forEach((line, i) => {
        ctx.fillText(line, w / 2, boxY + subSize * 0.35 + lineH * (i + 0.5));
      });
      ctx.restore();
    }
  }

  ctx.restore();
}

export async function preloadSceneImages(
  storyboard: StoryboardProject,
  logoUrl?: string
): Promise<{ images: Map<string, HTMLImageElement>; logoImage: HTMLImageElement | null }> {
  const images = new Map<string, HTMLImageElement>();
  const urls = Array.from(new Set(storyboard.scenes.map((s) => s.imageUrl).filter(Boolean) as string[]));

  await Promise.all(
    urls.map(
      (url) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            images.set(url, img);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = url;
        })
    )
  );

  let logoImage: HTMLImageElement | null = null;
  if (logoUrl) {
    logoImage = await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = logoUrl;
    });
  }

  return { images, logoImage };
}

/**
 * Exports the live composition into a real downloadable WebM video using Canvas captureStream.
 * Used by the Render Queue for concurrent/sequential local rendering without external FFmpeg.
 */
export async function renderStoryboardToWebM(options: {
  storyboard: StoryboardProject;
  brand: BrandProfile;
  logoUrl?: string;
  musicUrl?: string;
  resolutionWidth: number;
  resolutionHeight: number;
  fps?: number;
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}): Promise<Blob> {
  const fps = options.fps ?? 30;
  // Cap live browser canvas export dimension cleanly for smooth memory performance while retaining aspect
  const maxDim = 1440;
  const scaleDown = Math.min(1, maxDim / Math.max(options.resolutionWidth, options.resolutionHeight));
  const w = Math.max(360, Math.round((options.resolutionWidth * scaleDown) / 2) * 2);
  const h = Math.max(360, Math.round((options.resolutionHeight * scaleDown) / 2) * 2);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D tidak tersedia di browser.');

  const { images, logoImage } = await preloadSceneImages(options.storyboard, options.logoUrl);
  const totalDurationSec = Math.max(
    1,
    options.storyboard.scenes.reduce((sum, s) => sum + s.durationSec, 0)
  );

  const stream = canvas.captureStream(fps);
  const mimeCandidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  const chosenMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
  const recorder = new MediaRecorder(stream, {
    mimeType: chosenMime,
    videoBitsPerSecond: 4_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  return new Promise<Blob>((resolve, reject) => {
    recorder.onerror = () => reject(new Error('Gagal merekam frame video.'));
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: chosenMime }));
    };

    recorder.start();
    const startTime = performance.now();

    const step = () => {
      if (options.signal?.aborted) {
        recorder.stop();
        reject(new Error('Render dibatalkan.'));
        return;
      }
      const elapsed = (performance.now() - startTime) / 1000;
      const t = Math.min(elapsed, totalDurationSec);
      renderCompositionFrame({
        ctx,
        width: w,
        height: h,
        timeSec: t,
        totalDurationSec,
        storyboard: options.storyboard,
        brand: options.brand,
        images,
        logoImage,
      });

      options.onProgress?.(Math.min(99, Math.round((t / totalDurationSec) * 100)));

      if (t >= totalDurationSec) {
        options.onProgress?.(100);
        setTimeout(() => recorder.stop(), 120);
        return;
      }
      requestAnimationFrame(step);
    };

    requestAnimationFrame(step);
  });
}
