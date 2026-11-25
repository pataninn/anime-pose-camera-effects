import type { ProjectedAura } from '@/shared/lib/aura-layout';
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
  ink.translate(512, 192); ink.scale(460, 460 * 0.26);
  ink.lineCap = 'round'; ink.lineJoin = 'round';
  ink.globalAlpha = 0.7; ink.strokeStyle = '#175e9f'; ink.lineWidth = 0.011; ink.shadowColor = BLUE; ink.shadowBlur = 14;
  glyph(ink);
  ink.globalAlpha = 0.9; ink.strokeStyle = ICE; ink.lineWidth = 0.004; ink.shadowBlur = 5;
  glyph(ink);
  // Force lazy rasterization during setup rather than stalling the first held frame.
  ink.getImageData(0, 0, 1, 1);
  glyphTextures.set(context, texture);
  for (const color of ['rgba(35,145,239,0.35)', 'rgba(39,126,232,0.28)', 'rgba(63,184,255,0.22)', 'rgba(157,233,255,0.2)', 'rgba(63,184,255,0.18)']) glowTexture(context, color);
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
  context.beginPath(); context.arc(0, 0, 0.99, 0, Math.PI * 2); context.stroke();
  for (const [radius, dash] of [[0.955, [0.005, 0.025]], [0.86, [0.07, 0.018, 0.007, 0.018]], [0.68, [0.005, 0.026]]] as const) {
    context.setLineDash([...dash]);
    context.beginPath(); context.arc(0, 0, radius, 0, Math.PI * 2); context.stroke();
  }
  context.setLineDash([]);
  for (const radius of [0.49, 0.33, 0.18]) {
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
    context.beginPath(); context.moveTo(0, -0.07); context.lineTo(0, -0.89);
    context.moveTo(0, -0.89); context.lineTo(0.02, -0.93); context.lineTo(0, -0.97); context.lineTo(-0.02, -0.93); context.closePath();
    for (const [root, spread] of [[0.23, 0.14], [0.41, 0.17], [0.59, 0.14], [0.75, 0.1]]) {
      for (const direction of [-1, 1]) {
        context.moveTo(0, -root); context.lineTo(spread * direction, -root - 0.08); context.lineTo(spread * direction, -root - 0.15);
      }
    }
    context.stroke();
    for (const [root, spread] of [[0.23, 0.14], [0.41, 0.17], [0.59, 0.14]]) {
      for (const direction of [-1, 1]) {
        context.beginPath(); context.arc(spread * direction, -root - 0.08, 0.012, 0, Math.PI * 2); context.stroke();
      }
    }
    context.restore();
  }
  for (const radius of [0.10, 0.05]) { context.beginPath(); context.arc(0, 0, radius, 0, Math.PI * 2); context.stroke(); }
}
/** Transparent foreground only; motifs adapt the supplied glyph/mist reference, not its opaque backdrop. */
export function drawAfterglow(context: CanvasRenderingContext2D, layout: ProjectedAura, frame: AfterglowFrame): void {
  const { ground, torso, auraWidth, auraHeight } = layout;
  const radius = layout.radius * frame.radiusFactor;
  context.save();
  context.globalCompositeOperation = 'source-over';
  softEllipse(context, ground.x, ground.y, radius * 1.08, radius * 0.32, 'rgba(35,145,239,0.35)', frame.opacity * 0.85);
  prepareAfterglow(context);
  const texture = glyphTextures.get(context);
  if (texture) {
    context.globalAlpha = frame.opacity;
    const scale = radius / 460;
    context.drawImage(texture, ground.x - 512 * scale, ground.y - 192 * scale, 1024 * scale, 384 * scale);
    context.globalAlpha = 1;
  }
  softEllipse(context, torso.x, torso.y, auraWidth, auraHeight, 'rgba(39,126,232,0.28)', frame.opacity);
  softEllipse(context, torso.x, torso.y + auraHeight * 0.12, auraWidth * 0.58, auraHeight * 0.86, 'rgba(63,184,255,0.22)', frame.opacity);
  softEllipse(context, torso.x, torso.y + auraHeight * 0.24, auraWidth * 0.25, auraHeight * 0.63, 'rgba(157,233,255,0.2)', frame.opacity);

  if (!frame.reducedMotion) {
    for (let index = 0; index < 8; index += 1) {
      const seed = SPARK_SEEDS[index * 7];
      const particle = risingParticle(seed, frame.elapsedMs * 0.78);
      const x = torso.x + particle.horizontal * auraWidth * 0.74;
      const y = ground.y - (ground.y - torso.y + auraHeight * 0.75) * particle.progress;
      softEllipse(context, x, y, auraWidth * (0.23 + particle.progress * 0.17), auraHeight * (0.25 + particle.progress * 0.35), 'rgba(63,184,255,0.18)', frame.opacity * particle.opacity);
    }
    context.strokeStyle = BLUE; context.lineWidth = 2;
    for (const side of [-1, 1]) {
      const wave = Math.sin(frame.elapsedMs / 850 + side) * auraWidth * 0.08;
      context.globalAlpha = frame.opacity * 0.42;
      context.beginPath(); context.moveTo(torso.x + side * auraWidth * 0.45, torso.y + auraHeight * 0.6);
      context.bezierCurveTo(torso.x + side * auraWidth * 0.8 + wave, torso.y + auraHeight * 0.15, torso.x + side * auraWidth * 0.15 - wave, torso.y - auraHeight * 0.4, torso.x + side * auraWidth * 0.4, torso.y - auraHeight * 0.88);
      context.stroke();
    }
    context.shadowBlur = 0;
    for (const seed of SPARK_SEEDS) {
      const particle = risingParticle(seed, frame.elapsedMs);
      const x = torso.x + particle.horizontal * auraWidth * 0.68;
      const y = torso.y + auraHeight * 0.85 - particle.progress * auraHeight * 1.95;
      context.globalAlpha = frame.opacity * particle.opacity * 0.85;
      context.fillStyle = seed.silver ? SILVER : ICE;
      context.beginPath(); context.arc(x, y, seed.silver ? 1.8 : 1.2, 0, Math.PI * 2); context.fill();
      if (seed.silver) { context.strokeStyle = ICE; context.lineWidth = 0.7; context.beginPath(); context.moveTo(x, y + 2); context.lineTo(x, y + 9); context.stroke(); }
    }
  }
  context.restore();
}
