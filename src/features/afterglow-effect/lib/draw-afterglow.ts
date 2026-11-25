import type { DisplayPoint } from '@/shared/lib/display-transform';
import { SPARK_SEEDS, type AfterglowFrame } from '../model/animation';

const ICE = '#9DE9FF';
const SILVER = '#EAF8FF';
const BLUE = '#4CA8F4';

function strokeEllipse(context: CanvasRenderingContext2D, x: number, y: number, radius: number, opacity: number): void {
  context.beginPath();
  context.ellipse(x, y, radius, radius * 0.31, 0, 0, Math.PI * 2);
  const color = context.strokeStyle;
  const width = context.lineWidth;
  context.strokeStyle = '#246FA9';
  context.lineWidth = width + 2;
  context.globalAlpha = opacity * 0.65;
  context.stroke();
  context.strokeStyle = color;
  context.lineWidth = width;
  context.globalAlpha = opacity;
  context.stroke();
}

/** Draws only transparent foreground artwork; it never copies a camera frame. */
export function drawAfterglow(
  context: CanvasRenderingContext2D,
  anchor: DisplayPoint,
  radius: number,
  frame: AfterglowFrame,
): void {
  context.save();
  context.globalCompositeOperation = 'source-over';
  context.lineCap = 'round';
  context.strokeStyle = ICE;
  context.lineWidth = frame.reducedMotion ? 1.5 : 2;
  context.shadowColor = BLUE;
  context.shadowBlur = frame.reducedMotion ? 4 : 9;

  const circleRadius = radius * frame.radiusFactor;
  const floorY = anchor.y + radius * 0.22;
  strokeEllipse(context, anchor.x, floorY, circleRadius, frame.opacity * 0.65);
  context.strokeStyle = SILVER;
  context.lineWidth = 1;
  strokeEllipse(context, anchor.x, floorY, circleRadius * 0.82, frame.opacity * 0.42);

  // A restrained six-fold compass, with no full-screen flash or camera shake.
  context.shadowBlur = 0;
  context.strokeStyle = ICE;
  context.globalAlpha = frame.opacity * 0.48;
  context.beginPath();
  for (let index = 0; index < 12; index += 1) {
    const angle = (index / 12) * Math.PI * 2;
    const outer = index % 2 === 0 ? circleRadius : circleRadius * 0.84;
    const inner = circleRadius * 0.27;
    context.moveTo(anchor.x + Math.cos(angle) * inner, floorY + Math.sin(angle) * inner * 0.31);
    context.lineTo(anchor.x + Math.cos(angle) * outer, floorY + Math.sin(angle) * outer * 0.31);
    if (index % 2 === 0) {
      for (const direction of [-1, 1]) {
        const branchAngle = angle + direction * 0.35;
        const branchRoot = circleRadius * 0.64;
        context.moveTo(anchor.x + Math.cos(angle) * branchRoot, floorY + Math.sin(angle) * branchRoot * 0.31);
        context.lineTo(anchor.x + Math.cos(branchAngle) * circleRadius * 0.78, floorY + Math.sin(branchAngle) * circleRadius * 0.78 * 0.31);
      }
    }
  }
  context.stroke();

  if (!frame.reducedMotion) {
    for (const spark of SPARK_SEEDS) {
      const age = frame.elapsedMs - spark.delayMs;
      if (age < 0 || age >= spark.lifeMs) continue;
      const progress = age / spark.lifeMs;
      const distance = radius * (0.12 + spark.travel * (1 - Math.pow(1 - progress, 2)));
      const tail = radius * (0.015 + (1 - progress) * 0.07);
      const xDirection = Math.cos(spark.angle);
      const yDirection = Math.sin(spark.angle) * 0.72;
      context.globalAlpha = frame.opacity * (1 - progress) * 0.8;
      context.strokeStyle = spark.silver ? SILVER : ICE;
      context.lineWidth = spark.silver ? 1.6 : 1;
      context.beginPath();
      context.moveTo(anchor.x + xDirection * distance, anchor.y + yDirection * distance);
      context.lineTo(anchor.x + xDirection * (distance + tail), anchor.y + yDirection * (distance + tail));
      context.stroke();
    }
  }
  context.restore();
}
