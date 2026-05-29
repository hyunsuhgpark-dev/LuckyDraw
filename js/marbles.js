/**
 * 참가자 → 구슬 Body 배열 (최대 70)
 */
import { MARBLE_RADIUS, MARBLE, PALETTE, COLLISION } from './config.js';

function parseColor(hexOrCss, fallback) {
  if (!hexOrCss) return fallback;
  const s = String(hexOrCss).trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)) return s;
  if (/^rgb/i.test(s)) return s;
  return fallback;
}

/**
 * @param {Array<{ name: string, color?: string | null }>} participants
 * @param {Matter.Composite} world
 * @param {{ cx: number, top: number, cols: number, maxSpawnY?: number }} spawn
 * @param {typeof Matter} Matter
 * @returns {Matter.Body[]}
 */
export function createMarbles(participants, world, spawn, Matter) {
  const { Bodies, Composite } = Matter;
  const max = Math.min(Math.max(participants.length, 1), 70);
  const list = participants.slice(0, max);
  const cols = spawn.cols;
  const r = MARBLE_RADIUS;
  const gap = r * 2.35;
  const startX = spawn.cx - ((Math.min(cols, list.length) - 1) * gap) / 2;

  const bodies = list.map((p, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = startX + col * gap + (Math.random() - 0.5) * 2.5;
    let y = spawn.top + row * gap + (Math.random() - 0.5) * 2;
    if (typeof spawn.maxSpawnY === 'number' && spawn.maxSpawnY > spawn.top + r * 2) {
      y = Math.min(y, spawn.maxSpawnY);
    }

    const fill = parseColor(p.color, PALETTE[i % PALETTE.length]);

    const body = Bodies.circle(x, y, r, {
      restitution: MARBLE.restitution,
      friction: MARBLE.friction,
      frictionStatic: MARBLE.friction * 1.25,
      frictionAir: MARBLE.frictionAir,
      density: MARBLE.density,
      label: `marble-${i}`,
      collisionFilter: {
        category: COLLISION.marble,
        mask: 0xffffffff,
      },
      render: {
        fillStyle: fill,
        strokeStyle: 'rgba(255,255,255,0.92)',
        lineWidth: 2,
      },
    });

    body.participant = { name: p.name || '참가자', color: fill };
    return body;
  });

  Composite.add(world, bodies);
  return bodies;
}

/**
 * @param {Matter.Composite} world
 */
export function clearMarbles(world, Matter) {
  const { Composite } = Matter;
  const toRemove = Matter.Composite.allBodies(world).filter((b) => b.participant);
  for (let i = 0; i < toRemove.length; i += 1) {
    Composite.remove(world, toRemove[i]);
  }
}
