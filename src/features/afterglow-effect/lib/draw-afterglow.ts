import type { ProjectedAura } from '@/shared/lib/aura-layout';
import type { DisplayTransform } from '@/shared/lib/display-transform';
import { SPARK_SEEDS, risingParticle, type AfterglowFrame } from '../model/animation';

const ICE = '#a6efff';
const SILVER = '#eafcff';
const BLUE = '#3fb8ff';
const glyphTextures = new WeakMap<CanvasRenderingContext2D, HTMLCanvasElement>();
const glowTextures = new Map<string, HTMLCanvasElement>();
function glowTexture(context: CanvasRenderingContext2D, color: string): HTMLCanvasElement | null {
  const cached = glowTextures.get(color);
  if (cached) return cached;
  const texture = context.canvas.ownerDocument.createElement('canvas'); texture.width = 128; texture.height = 128;
  const ink = texture.getContext('2d'); if (!ink) return null;
  const gradient = ink.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, color); gradient.addColorStop(0.45, color); gradient.addColorStop(1, 'rgba(39,126,232,0)');
  ink.fillStyle = gradient; ink.fillRect(0, 0, 128, 128); ink.getImageData(0, 0, 1, 1);
  glowTextures.set(color, texture); return texture;
}

/** Cache the expensive ornate bloom once, before live activation/inference begins. */
export function prepareAfterglow(context: CanvasRenderingContext2D): void {
  if (glyphTextures.has(context)) return;
  const texture = context.canvas.ownerDocument.createElement('canvas');
  texture.width = 1024; texture.height = 384;
  const ink = texture.getContext('2d');
  if (!ink) return;
  // The sixfold tip x extent is .97*sin(60deg), not one unit.
  // Normalize that extent so the projected diameter is exactly the agreed floor width.
  ink.translate(512, 192); ink.scale(460 / (0.97 * Math.sin(Math.PI / 3)), 460 * 0.26 / 0.97);
  ink.lineCap = 'round'; ink.lineJoin = 'round';
  ink.globalAlpha = 0.7; ink.strokeStyle = '#175e9f'; ink.lineWidth = 0.018; ink.shadowColor = BLUE; ink.shadowBlur = 14;
  glyph(ink);
  ink.globalAlpha = 0.95; ink.strokeStyle = ICE; ink.lineWidth = 0.010; ink.shadowBlur = 5;
  glyph(ink);
  // Force lazy rasterization during setup rather than stalling the first held frame.
  ink.getImageData(0, 0, 1, 1);
  glyphTextures.set(context, texture);
  for (const color of ['rgba(35,145,239,0.35)', 'rgba(39,126,232,0.28)', 'rgba(63,184,255,0.22)', 'rgba(63,184,255,0.18)']) glowTexture(context, color);
}

function softEllipse(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, color: string, opacity: number): void {
  context.save();
  context.globalAlpha = opacity;
  const texture = glowTexture(context, color);
  if (texture) context.drawImage(texture, x - width, y - height, width * 2, height * 2);
  context.restore();
}
function glyph(context: CanvasRenderingContext2D): void {
  context.setLineDash([]);
  for (const radius of [0.68, 0.48, 0.28]) {
    context.beginPath();
    for (let side = 0; side < 6; side += 1) {
      const angle = side * Math.PI / 3 - Math.PI / 2;
      const x = Math.cos(angle) * radius; const y = Math.sin(angle) * radius;
      if (!side) context.moveTo(x, y); else context.lineTo(x, y);
    }
    context.closePath(); context.stroke();
  }
  for (let arm = 0; arm < 6; arm += 1) {
    context.save(); context.rotate(arm * Math.PI / 3);
    context.beginPath(); context.moveTo(0, -0.055); context.lineTo(0, -0.89);
    context.moveTo(0, -0.89); context.lineTo(0.035, -0.93); context.lineTo(0, -0.97); context.lineTo(-0.035, -0.93); context.closePath();
    for (const [root, spread] of [[0.23, 0.14], [0.41, 0.17], [0.59, 0.14], [0.75, 0.1]]) {
      for (const direction of [-1, 1]) {
        context.moveTo(0, -root); context.lineTo(spread * direction, -root - 0.08); context.lineTo(spread * direction, -root - 0.15);
        // Secondary angular twigs retain the approved detailed, connected silhouette.
        context.moveTo(spread * direction * 0.62, -root - 0.05);
        context.lineTo((spread + 0.06) * direction, -root + 0.015);
      }
    }
    context.stroke();
    for (const [root, spread] of [[0.23, 0.14], [0.41, 0.17], [0.59, 0.14], [0.75, 0.1]]) {
      for (const direction of [-1, 1]) {
        for (const [x, y] of [[spread * direction, -root - 0.15], [(spread + 0.06) * direction, -root + 0.015]]) {
          context.beginPath(); context.moveTo(x, y - 0.016); context.lineTo(x + 0.018, y);
          context.lineTo(x, y + 0.016); context.lineTo(x - 0.018, y); context.closePath(); context.stroke();
        }
      }
    }
    context.restore();
  }
  context.beginPath(); context.arc(0, 0, 0.055, 0, Math.PI * 2); context.stroke();
}
/** Shared animation sample for transparent overlay or paired rear/front artwork passes. */
export function drawAfterglow(context: CanvasRenderingContext2D, layout: ProjectedAura, frame: AfterglowFrame, viewport: Pick<DisplayTransform, 'displayWidthPx' | 'displayHeightPx'>, layer: 'all' | 'rear' | 'front' = 'all'): void {
  const { ground, auraWidth, auraHeight, headTop } = layout;
  const radius = layout.radius * frame.radiusFactor;
  context.save();
  context.globalCompositeOperation = 'source-over';
  // Projection and the current context transform use CSS pixels, not backing pixels.
  context.beginPath();
  context.rect(0, headTop, viewport.displayWidthPx, Math.max(0, viewport.displayHeightPx - headTop));
  context.clip();
  if (layer !== 'front') {
    softEllipse(context, ground.x, ground.y, radius * 1.08, Math.min(radius * 0.32, ground.y - headTop), 'rgba(35,145,239,0.35)', frame.opacity * 0.85);
    prepareAfterglow(context);
    const texture = glyphTextures.get(context);
    if (texture) {
      context.globalAlpha = frame.opacity;
      const scale = radius / 460;
      context.drawImage(texture, ground.x - 512 * scale, ground.y - 192 * scale, 1024 * scale, 384 * scale);
      context.globalAlpha = 1;
    }
    // Broad overlapping soft columns fill the entire floor footprint; every column
    // fades to zero at the estimated crown and reaches the near floor edge.
    const middleY = headTop + auraHeight * 0.5;
    for (const column of [-0.7, 0, 0.7]) {
      const width = Math.min(auraWidth * 0.55, auraWidth * (1 - Math.abs(column)));
      softEllipse(context, ground.x + column * auraWidth, middleY, width, auraHeight * 0.5, 'rgba(39,126,232,0.28)', frame.opacity * 0.65);
    }
    softEllipse(context, ground.x, middleY + auraHeight * 0.06, auraWidth * 0.68, auraHeight * 0.44, 'rgba(63,184,255,0.22)', frame.opacity * 0.6);

    if (!frame.reducedMotion) {
      for (let index = 0; index < 8; index += 1) {
        const seed = SPARK_SEEDS[index];
        const particle = risingParticle(seed, frame.elapsedMs * 0.78);
        const horizontal = Math.max(-0.9, Math.min(0.9, particle.horizontal));
        const x = ground.x + horizontal * auraWidth;
        const y = headTop + auraHeight * (0.94 - particle.progress * 0.88);
        const puffHeight = Math.min(auraHeight * 0.22, y - headTop);
        const puffWidth = Math.min(auraWidth * 0.26, auraWidth * (1 - Math.abs(horizontal)));
        softEllipse(context, x, y, puffWidth, puffHeight, 'rgba(63,184,255,0.18)', frame.opacity * particle.opacity * 0.8);
      }
    }
  }
  if (layer !== 'rear' && !frame.reducedMotion) {
    context.shadowBlur = 0;
    for (const seed of SPARK_SEEDS) {
      const particle = risingParticle(seed, frame.elapsedMs);
      const x = ground.x + particle.horizontal * auraWidth * 0.86;
      const y = headTop + auraHeight * (0.94 - particle.progress * 0.9);
      context.globalAlpha = frame.opacity * particle.opacity * 0.85 * Math.min(1, (y - headTop) / (auraHeight * 0.12));
      context.fillStyle = seed.silver ? SILVER : ICE;
      context.beginPath(); context.arc(x, y, seed.silver ? 1.8 : 1.2, 0, Math.PI * 2); context.fill();
      if (seed.silver) { context.strokeStyle = ICE; context.lineWidth = 0.7; context.beginPath(); context.moveTo(x, y + 2); context.lineTo(x, y + 9); context.stroke(); }
    }
  }
  context.restore();
}
