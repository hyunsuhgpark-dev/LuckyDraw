/**
 * 화면 좌표 기준 폭죽 (오버레이 캔버스용)
 */
import { FINALE } from './config.js';

/**
 * @param {HTMLCanvasElement} canvas
 * @param {string[]} palette
 */
export function spawnConfetti(canvas, palette) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.width / dpr;
  const h = canvas.height / dpr;
  const list = [];
  const n = FINALE.confettiCount;

  // 발사 지점: 좌·중앙·우 세 곳에서 동시에 폭죽
  const origins = [
    { x: w * 0.18, y: h * 0.55 },
    { x: w * 0.5,  y: h * 0.42 },
    { x: w * 0.82, y: h * 0.55 },
  ];

  for (let i = 0; i < n; i += 1) {
    const origin = origins[i % origins.length];
    // 위로 퍼지는 넓은 부채꼴
    const ang = -Math.PI * 0.85 + Math.random() * Math.PI * 1.7;
    const sp = 14 + Math.random() * 26;
    list.push({
      x: origin.x + (Math.random() - 0.5) * 60,
      y: origin.y + (Math.random() - 0.5) * 30,
      vx: Math.cos(ang) * sp + (Math.random() - 0.5) * 6,
      vy: Math.sin(ang) * sp - 14,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.55,
      life: 1,
      color: palette[i % palette.length],
      w: 8 + Math.random() * 12,
      h: 4 + Math.random() * 8,
      sparkle: Math.random() < 0.42,
    });
  }
  return list;
}

export function updateConfetti(list) {
  const g = 0.14;   // 중력 줄여 더 오래 체공
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const p = list[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += g;
    p.vx *= 0.992;
    p.rot += p.vr;
    p.life -= 0.0018;  // 수명 길게 (느린 페이드)
    if (p.life <= 0) list.splice(i, 1);
  }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ width: number, height: number }} size
 */
export function drawConfetti(ctx, list, size) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < list.length; i += 1) {
    const p = list[i];
    const a = p.life;
    ctx.globalAlpha = Math.min(1, 0.35 + a * 1.1);
    ctx.shadowColor = p.color;
    ctx.shadowBlur = p.sparkle ? 16 : 8;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
    if (p.sparkle) {
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, p.w * 0.35), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
  ctx.restore();
}
