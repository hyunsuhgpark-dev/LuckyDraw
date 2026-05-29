/**
 * 충돌 시 짧은 먼지/빛가루 파티클
 */
import { PARTICLES } from './config.js';

/**
 * @param {Array<{ x: number, y: number, vx: number, vy: number, life: number, color: string, size: number }>} list
 * @param {number} x
 * @param {number} y
 * @param {string} color
 * @param {number} intensity 0~1 (충돌 세기)
 */
export function spawnBurst(list, x, y, color, intensity) {
  const t = Math.max(0, Math.min(1, intensity));
  const n = Math.round(PARTICLES.burstMin + t * (PARTICLES.burstMax - PARTICLES.burstMin));
  const cap = PARTICLES.maxCount;
  for (let k = 0; k < n; k += 1) {
    if (list.length >= cap) list.shift();
    const ang = Math.random() * Math.PI * 2;
    const sp = 1.2 + Math.random() * 4.2 * (0.5 + t);
    list.push({
      x,
      y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp - 1.2 * t,
      life: 0.85 + Math.random() * 0.35,
      color,
      size: 1.4 + Math.random() * 2.4,
    });
  }
}

export function updateParticles(list) {
  const g = PARTICLES.gravity;
  const dec = PARTICLES.lifeDecay;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const p = list[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += g;
    p.vx *= 0.985;
    p.life -= dec;
    if (p.life <= 0) list.splice(i, 1);
  }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {(x: number, y: number) => { x: number, y: number }} worldToScreen
 */
export function drawParticles(ctx, list, worldToScreen) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < list.length; i += 1) {
    const p = list[i];
    const sp = worldToScreen(p.x, p.y);
    const a = p.life;
    ctx.globalAlpha = 0.5 * a;
    if (p.color.startsWith('#')) {
      ctx.fillStyle = hexToRgbaParticle(p.color, 1);
    } else {
      ctx.fillStyle = p.color;
    }
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, p.size * (0.4 + 0.6 * a), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();
}

function hexToRgbaParticle(hex, a) {
  let h = hex.replace('#', '');
  if (h.length === 3) {
    h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  }
  const n = parseInt(h, 16);
  if (Number.isNaN(n)) return `rgba(255,255,255,${a})`;
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${a})`;
}
