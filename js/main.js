/**
 * Matter.js 진입: 트랙 + 결승 + 장애물 + CSV + 카메라 + 피날레
 */
import {
  GRAVITY,
  PHYSICS,
  WORLD,
  BUILD,
  TRACK,
  THEME,
  FLASH,
  MARBLE_RADIUS,
  OBSTACLE,
  FINISH,
  START_MIX,
} from './config.js';
import { parseCSV } from './csv.js';
import {
  buildTrackBodies,
  buildArenaBounds,
  getTrackLayout,
  getTrackSpawnRect,
} from './track.js';
import { buildObstacles } from './obstacles.js';
import { buildFinishBodies } from './finish.js';
import { createMarbles, clearMarbles } from './marbles.js';
import { applyCameraFollowTop3 } from './camera.js';
import { spawnBurst, updateParticles, drawParticles } from './particles.js';
import { updateLeaderboardAnimated } from './leaderboard.js';
import { spawnConfetti, updateConfetti, drawConfetti } from './confetti.js';

const { Engine, Render, Runner, World, Composite, Events, Vector, Bounds, Body } = Matter;

const wrap = document.getElementById('canvas-wrap');
const csvBtn = document.getElementById('csvBtn');
const csvInput = document.getElementById('csvInput');
const top10El = document.getElementById('top10');
const startOverlay = document.getElementById('start-overlay');
const gameStartBtn = document.getElementById('gameStartBtn');
const freezeOverlay = document.getElementById('freeze-overlay');
const leaderboardBadge = document.querySelector('.leaderboard__badge');
const winnerOverlay = document.getElementById('winner-overlay');
const winnerNameEl = document.getElementById('winner-name');
const confettiCanvas = document.getElementById('confetti-canvas');
const confettiCtx = confettiCanvas ? confettiCanvas.getContext('2d') : null;
const confettiList = [];

csvBtn.addEventListener('click', () => csvInput.click());
if (winnerOverlay) {
  winnerOverlay.addEventListener('click', () => hideWinnerOverlay());
}

const engine = Engine.create({
  gravity: { x: GRAVITY.x, y: GRAVITY.y },
  positionIterations: PHYSICS.positionIterations,
  velocityIterations: PHYSICS.velocityIterations,
});

const render = Render.create({
  element: wrap,
  engine,
  options: {
    width: 800,
    height: 600,
    /** 실제 렌더 기준으로 굵은 지그재그 통로를 확인 */
    wireframes: false,
    background: '#06080f',
    pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
    hasBounds: true,
    showAngleIndicator: false,
    showVelocity: false,
    showDebug: false,
    showBounds: false,
    showSeparations: false,
    showAxes: false,
    showPositions: false,
  },
});

const runner = Runner.create();
Runner.run(runner, engine);
Render.run(render);

let worldW = 800;
let worldH = WORLD.height;
let marbleBodies = [];
const flashes = [];
const particles = [];
/** @type {Array<{ cross: Matter.Body, omega: number }>} */
let obstacleSpinners = [];

let finishLineYWorld = 0;
let preFinishYWorld = 0;

/** @type {'mixing' | 'running' | 'frozen' | 'postFreeze' | 'finished'} */
let racePhase = 'running';

/** 시작 연출: 이름 주머니(Fisher-Yates 후 표시용 난수 라벨) */
let mixDeadline = 0;
let mixStartTime = 0;
/** mixShuffleSchedule[mixShuffleIdx]까지 경과하면 라벨 갱신 — 간격은 후반으로 갈수록 길어짐 */
let mixShuffleSchedule = [];
let mixShuffleIdx = 0;
/** @type {string[]} */
let mixNamePool = [];
let winnerAnnounced = false;
let prevLeaderOrderKey = null;
let freezeMarble = null;
/** @type {Matter.Body[]} */
let finishOrder = [];

let rankRevealPlaying = false;
/** @type {ReturnType<typeof setTimeout> | null} */
let rankRevealTimerId = null;

/** 리스폰용 스폰 그리드 (CSV 로드·월드 빌드 시 갱신) */
let spawnConfig = { cx: 400, top: 120, cols: 10 };

/** CSV 파싱 후 [GAME START] 전까지 대기 */
let pendingParticipants = null;

const OOB_MARGIN = 140;
const RESPAWN_DELAY_MS = 1000;

function spawnConfigForTrack(worldW, worldH) {
  return getTrackSpawnRect(worldW, worldH);
}

function shuffleArray(items) {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = arr[i];
    arr[i] = arr[j];
    arr[j] = t;
  }
  return arr;
}

/** 초반 간격 짧고 점점 길어지며 끝에서는 gapMax에 가깝게 */
function buildMixShuffleSchedule(durationMs, gapMin, gapMax, easePower) {
  const thresholds = [];
  let acc = 0;
  while (acc < durationMs - 4) {
    const progress = durationMs > 0 ? acc / durationMs : 0;
    const gap = gapMin + (gapMax - gapMin) * Math.pow(progress, easePower);
    const next = acc + gap;
    if (next >= durationMs) break;
    acc = next;
    thresholds.push(acc);
    if (thresholds.length > 450) break;
  }
  return thresholds;
}

function spawnPointForMarble(body) {
  const r = MARBLE_RADIUS;
  const gap = r * 2.35;
  const cols = spawnConfig.cols;
  const idx = Math.max(0, marbleBodies.indexOf(body));
  const col = idx % cols;
  const row = Math.floor(idx / cols);
  const n = Math.max(1, marbleBodies.length);
  const startX = spawnConfig.cx - ((Math.min(cols, n) - 1) * gap) / 2;
  let y = spawnConfig.top + row * gap;
  if (typeof spawnConfig.maxSpawnY === 'number' && spawnConfig.maxSpawnY > spawnConfig.top + MARBLE_RADIUS * 2) {
    y = Math.min(y, spawnConfig.maxSpawnY);
  }
  return {
    x: startX + col * gap,
    y,
  };
}

function checkMarblesOutOfBounds() {
  for (let i = 0; i < marbleBodies.length; i += 1) {
    const b = marbleBodies[i];
    if (!b.participant || b._respawnPending) continue;
    const { x, y } = b.position;
    if (
      x < -OOB_MARGIN ||
      x > worldW + OOB_MARGIN ||
      y < -OOB_MARGIN ||
      y > worldH + OOB_MARGIN
    ) {
      b._respawnPending = true;
      setTimeout(() => {
        if (!marbleBodies.includes(b) || !b.participant) {
          b._respawnPending = false;
          return;
        }
        const pos = spawnPointForMarble(b);
        Body.setPosition(b, pos);
        Body.setVelocity(b, { x: 0, y: 0 });
        Body.setAngularVelocity(b, 0);
        b._respawnPending = false;
      }, RESPAWN_DELAY_MS);
    }
  }
}

function resizeCanvas() {
  const w = wrap.clientWidth || window.innerWidth;
  const h = wrap.clientHeight || window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  Render.setSize(render, w, h);
  Render.setPixelRatio(render, dpr);
  if (confettiCanvas) {
    confettiCanvas.width = w * dpr;
    confettiCanvas.height = h * dpr;
    confettiCanvas.style.width = `${w}px`;
    confettiCanvas.style.height = `${h}px`;
    if (confettiCtx) confettiCtx.scale(dpr, dpr);
  }
}

function showWinnerOverlay(marble) {
  if (!winnerOverlay || !winnerNameEl) return;
  winnerNameEl.textContent = marble.participant?.name ?? '???';
  winnerOverlay.classList.add('is-visible');
  winnerOverlay.setAttribute('aria-hidden', 'false');
}

function hideWinnerOverlay() {
  if (!winnerOverlay) return;
  winnerOverlay.classList.remove('is-visible');
  winnerOverlay.setAttribute('aria-hidden', 'true');
  if (winnerNameEl) winnerNameEl.textContent = '—';
}

function launchConfetti(winner) {
  if (!confettiCanvas) return;
  const palette = winner?.participant?.color
    ? [winner.participant.color, '#2fffd2', '#ff3cac', '#ffc93c', '#ffffff']
    : ['#2fffd2', '#ff3cac', '#ffc93c', '#7c5cff', '#ffffff'];
  const burst = spawnConfetti(confettiCanvas, palette);
  confettiList.push(...burst);
  // 두 번째 파동 (0.45초 후)
  setTimeout(() => {
    const burst2 = spawnConfetti(confettiCanvas, palette);
    confettiList.push(...burst2);
  }, 450);
  // 세 번째 파동 (1.1초 후)
  setTimeout(() => {
    const burst3 = spawnConfetti(confettiCanvas, palette);
    confettiList.push(...burst3);
  }, 1100);
}

// confetti 루프 (물리 엔진과 독립)
function confettiLoop() {
  if (!confettiCtx || !confettiCanvas) return;
  const w = confettiCanvas.width / Math.min(window.devicePixelRatio || 1, 2);
  const h = confettiCanvas.height / Math.min(window.devicePixelRatio || 1, 2);
  confettiCtx.clearRect(0, 0, w, h);
  updateConfetti(confettiList);
  drawConfetti(confettiCtx, confettiList, { width: w, height: h });
  requestAnimationFrame(confettiLoop);
}
confettiLoop();

function worldToScreen(x, y) {
  const b = render.bounds;
  const bw = b.max.x - b.min.x;
  const bh = b.max.y - b.min.y;
  const w = render.options.width;
  const h = render.options.height;
  return {
    x: ((x - b.min.x) / bw) * w,
    y: ((y - b.min.y) / bh) * h,
  };
}

function leaderboardTheme() {
  return { getColor: (m) => m.participant.color || THEME.neonCyan };
}

function clearRankReveal() {
  rankRevealPlaying = false;
  if (rankRevealTimerId !== null) {
    clearTimeout(rankRevealTimerId);
    rankRevealTimerId = null;
  }
}

function padTop10Slots(sorted) {
  const out = [];
  for (let i = 0; i < 10; i += 1) out[i] = sorted[i] ?? null;
  return out;
}

function startRankRevealSequence() {
  clearRankReveal();
  const winner = finishOrder[0] ?? null;
  // 우승자 1명만 표시 + 팡파레 강화
  rankRevealTimerId = setTimeout(() => {
    rankRevealPlaying = false;
    rankRevealTimerId = null;
    showWinnerOverlay(winner);
    launchConfetti(winner);
  }, FINISH.rankRevealStartDelayMs ?? 450);
}

function getLeader() {
  if (!marbleBodies.length) return null;
  let best = marbleBodies[0];
  for (let i = 1; i < marbleBodies.length; i += 1) {
    if (marbleBodies[i].position.y > best.position.y) best = marbleBodies[i];
  }
  return best;
}

function top10OrderKey(marbles) {
  if (!marbles.length) return '';
  return marbles.slice(0, 10).map((m) => (m ? m.id : null)).join('|');
}

function realtimeTop10() {
  const sorted = [...marbleBodies].sort((a, b) => b.position.y - a.position.y);
  return padTop10Slots(sorted);
}

function finalTop10AtFinish(winner) {
  const rest = marbleBodies
    .filter((m) => m.id !== winner.id)
    .sort((a, b) => b.position.y - a.position.y);
  return [winner, ...rest].slice(0, 10);
}

function hideStartOverlay() {
  if (!startOverlay) return;
  startOverlay.classList.remove('is-visible');
  startOverlay.setAttribute('aria-hidden', 'true');
}

function showStartOverlay() {
  if (!startOverlay) return;
  startOverlay.classList.add('is-visible');
  startOverlay.setAttribute('aria-hidden', 'false');
}

function clearParticipantMixLabels() {
  for (let i = 0; i < marbleBodies.length; i += 1) {
    const p = marbleBodies[i].participant;
    if (p && Object.prototype.hasOwnProperty.call(p, '_mixLabel')) {
      delete p._mixLabel;
    }
  }
}

function resetRaceUi() {
  racePhase = 'running';
  mixDeadline = 0;
  mixStartTime = 0;
  mixShuffleSchedule.length = 0;
  mixShuffleIdx = 0;
  mixNamePool.length = 0;
  clearParticipantMixLabels();
  engine.gravity.y = GRAVITY.y;
  runner.enabled = true;
  if (leaderboardBadge) leaderboardBadge.textContent = 'Live';
  winnerAnnounced = false;
  prevLeaderOrderKey = null;
  freezeMarble = null;
  finishOrder = [];
  clearRankReveal();
  freezeOverlay.classList.remove('is-visible');
  freezeOverlay.setAttribute('aria-hidden', 'true');
  hideWinnerOverlay();
  confettiList.length = 0;
}

function drawTrackAndPegShadows(ctx) {
  const bodies = Composite.allBodies(engine.world);
  const bnds = render.bounds;
  const scale =
    bnds.max.x > bnds.min.x ? (render.options.width || 800) / (bnds.max.x - bnds.min.x) : 1;
  let pegSkip = 0;
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < bodies.length; i += 1) {
    const b = bodies[i];
    if (!b.isStatic) continue;
    if (b.label === 'peg') {
      pegSkip += 1;
      if (pegSkip % 4 !== 0) continue;
    } else if (b.label !== 'track') {
      continue;
    }
    const sp = worldToScreen(b.position.x + 2, b.position.y + 5);
    const rx = (b.label === 'track' ? 38 : 8) * scale;
    const ry = (b.label === 'track' ? 11 : 5) * scale;
    ctx.globalAlpha = b.label === 'track' ? 0.28 : 0.14;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFinishWorld(ctx) {
  if (!finishLineYWorld) return;
  const lineW = worldW * (FINISH.widthMultiplier ?? 1);
  const x0 = worldW * 0.5 - lineW * 0.5;
  const x1 = worldW * 0.5 + lineW * 0.5;
  const glow = (y, alpha, colorA, colorB) => {
    const a = worldToScreen(x0, y);
    const b = worldToScreen(x1, y);
    ctx.save();
    ctx.strokeStyle = colorA;
    ctx.shadowColor = colorB;
    ctx.shadowBlur = 22;
    ctx.lineWidth = 4;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.restore();
  };
  glow(preFinishYWorld, 0.5, 'rgba(47,255,210,0.85)', THEME.neonCyan);
  glow(finishLineYWorld, 0.92, 'rgba(255,201,60,0.98)', THEME.neonAmber);
}

Events.on(engine, 'afterUpdate', () => {
  if (obstacleSpinners.length) {
    const cam = render.bounds;
    const m = OBSTACLE.cullMargin;
    const viewBox = {
      min: { x: cam.min.x - m, y: cam.min.y - m },
      max: { x: cam.max.x + m, y: cam.max.y + m },
    };
    for (let i = 0; i < obstacleSpinners.length; i += 1) {
      const s = obstacleSpinners[i];
      if (s.fan) {
        const inView = Bounds.overlaps(s.fan.bounds, viewBox);
        if (!inView) continue;
        const t = engine.timing.timestamp || 0;
        const angle = s.baseAngle + Math.sin(t * s.speed + s.phase) * s.amplitude;
        const cx = s.pivot.x - Math.cos(angle) * s.length * 0.5;
        const cy = s.pivot.y - Math.sin(angle) * s.length * 0.5;
        Body.setPosition(s.fan, { x: cx, y: cy });
        Body.setAngle(s.fan, angle);
        continue;
      }
      const inView = Bounds.overlaps(s.cross.bounds, viewBox);
      /** 마지막 줄 회전판은 화면 밖 가속 제외 안 함 — 각속도 부호가 매 프레임 확실히 유지되도록 */
      const spin =
        s.isFinaleBlade === true ? true : inView;
      Matter.Body.setAngularVelocity(s.cross, spin ? (s.omega ?? 0) : 0);
    }
  }
  checkMarblesOutOfBounds();
});

Events.on(render, 'beforeRender', () => {
  updateParticles(particles);

  if (racePhase === 'mixing' && mixDeadline > 0) {
    const now = performance.now();
    if (now >= mixDeadline) {
      racePhase = 'running';
      mixDeadline = 0;
      mixStartTime = 0;
      mixShuffleSchedule.length = 0;
      mixShuffleIdx = 0;
      mixNamePool.length = 0;
      clearParticipantMixLabels();
      engine.gravity.y = GRAVITY.y;
      runner.enabled = true;
      if (leaderboardBadge) leaderboardBadge.textContent = 'Live';
    } else {
      const elapsed = now - mixStartTime;
      while (
        mixShuffleIdx < mixShuffleSchedule.length &&
        elapsed >= mixShuffleSchedule[mixShuffleIdx]
      ) {
        const pool = mixNamePool;
        for (let mi = 0; mi < marbleBodies.length; mi += 1) {
          const b = marbleBodies[mi];
          if (!b.participant || !pool.length) continue;
          b.participant._mixLabel = pool[(Math.random() * pool.length) | 0];
        }
        mixShuffleIdx += 1;
      }
    }
  }

  if (racePhase === 'finished') {
    // 1등 확정 순간의 카메라 bounds를 유지해서 화면을 그대로 멈춘다.
  } else if (racePhase === 'frozen') {
    const focus = freezeMarble || getLeader();
    if (focus) {
      Matter.Render.lookAt(render, focus, FINISH.freezeCameraPadding, true);
    }
  } else if (marbleBodies.length > 0) {
    applyCameraFollowTop3(render, marbleBodies, Matter);
  } else {
    Render.lookAt(render, [{ min: { x: 0, y: 0 }, max: { x: worldW, y: worldH } }], { x: 48, y: 48 }, true);
  }

  for (let i = flashes.length - 1; i >= 0; i -= 1) {
    flashes[i].life -= 1;
    if (flashes[i].life <= 0) flashes.splice(i, 1);
  }

  if (racePhase === 'mixing') {
    prevLeaderOrderKey = null;
    updateLeaderboardAnimated(top10El, [], leaderboardTheme(), false);
    if (leaderboardBadge) leaderboardBadge.textContent = '준비';
  } else if (marbleBodies.length) {
    if (winnerAnnounced && rankRevealPlaying) {
      /* 순차 공개 타이머가 리더보드를 갱신함 */
    } else {
      const top10 = winnerAnnounced ? padTop10Slots(finishOrder) : realtimeTop10();
      const key = top10OrderKey(top10);
      const orderChanged = prevLeaderOrderKey !== null && key !== prevLeaderOrderKey;
      prevLeaderOrderKey = key;
      updateLeaderboardAnimated(top10El, top10, leaderboardTheme(), orderChanged);
    }
    if (leaderboardBadge) leaderboardBadge.textContent = 'Live';
  } else {
    prevLeaderOrderKey = null;
    if (leaderboardBadge) leaderboardBadge.textContent = 'Live';
    updateLeaderboardAnimated(top10El, [], leaderboardTheme(), false);
  }
});

function isWallBody(body) {
  return body.isStatic && (body.label === 'track' || body.label === 'wall' || body.label === 'boundary');
}

function isObstacleBody(body) {
  return (
    body.label === 'bumper' ||
    body.label === 'spinner-arm' ||
    body.label === 'peg' ||
    body.label === 'wall-bump' ||
    body.label === 'speedbump'
  );
}

function impactSpeed(pair, marble, other) {
  const rel = Vector.sub(marble.velocity, other.velocity || { x: 0, y: 0 });
  return Vector.magnitude(rel);
}

Events.on(engine, 'collisionStart', (e) => {
  // ── Pass 1: 결승선 판정 ──────────────────────────────────────────────────────
  // preFinishSensor보다 반드시 먼저 처리한다.
  // 빠른 구슬이 같은 물리 틱 안에 두 센서를 동시에 통과할 때,
  // preFinishSensor가 먼저 처리되어 racePhase='frozen'으로 바뀌면
  // finishLineSensor 판정이 묻혀 우승자가 등록되지 않는 버그를 방지한다.
  if (!winnerAnnounced) {
    for (let p = 0; p < e.pairs.length; p += 1) {
      const pair = e.pairs[p];
      const a = pair.bodyA;
      const b = pair.bodyB;
      let marble = null;
      let other = null;
      if (a.participant && !b.participant) { marble = a; other = b; }
      else if (b.participant && !a.participant) { marble = b; other = a; }
      else continue;

      if (other.label !== 'finishLineSensor') continue;
      if (racePhase === 'frozen' || winnerAnnounced) continue;
      finishOrder = finalTop10AtFinish(marble);
      winnerAnnounced = true;
      racePhase = 'finished';
      runner.enabled = false;
      startRankRevealSequence();
    }
  }

  // ── Pass 2: preFinishSensor · 벽 플래시 · 장애물 파티클 ──────────────────────
  for (let p = 0; p < e.pairs.length; p += 1) {
    const pair = e.pairs[p];
    const a = pair.bodyA;
    const b = pair.bodyB;
    let marble = null;
    let other = null;
    if (a.participant && !b.participant) {
      marble = a;
      other = b;
    } else if (b.participant && !a.participant) {
      marble = b;
      other = a;
    } else {
      continue;
    }

    if (other.label === 'finishLineSensor') continue; // Pass 1에서 처리 완료

    if (other.label === 'preFinishSensor') {
      if (racePhase !== 'running' || winnerAnnounced) continue;
      // 선두 구슬만 프리즈를 발동한다. 비선두가 먼저 센서에 닿아도 무시.
      const leader = getLeader();
      if (leader && marble.id !== leader.id) continue;
      freezeMarble = marble;
      racePhase = 'frozen';
      runner.enabled = false;
      freezeOverlay.classList.add('is-visible');
      freezeOverlay.setAttribute('aria-hidden', 'false');
      setTimeout(() => {
        racePhase = 'postFreeze';
        runner.enabled = true;
        freezeOverlay.classList.remove('is-visible');
        freezeOverlay.setAttribute('aria-hidden', 'true');
      }, FINISH.freezeMs);
      continue;
    }

    const col = pair.collision;
    let px = marble.position.x;
    let py = marble.position.y;
    if (col.supports && col.supports.length > 0) {
      const sup = col.supports[0];
      if (typeof sup.x === 'number') {
        px = sup.x;
        py = sup.y;
      }
    }

    const speed = impactSpeed(pair, marble, other);
    const color = marble.participant.color || THEME.neonCyan;

    if (isWallBody(other)) {
      const wallColor = other.label === 'track' ? THEME.neonCyan : color;
      flashes.push({
        x: px,
        y: py,
        color: wallColor,
        life: FLASH.lifetime,
        lifeMax: FLASH.lifetime,
      });
      continue;
    }

    if (isObstacleBody(other) && speed >= OBSTACLE.impactSpeed) {
      const intensity = Math.min(1, speed / 9);
      spawnBurst(particles, px, py, color, intensity);
      const lm = Math.round(FLASH.lifetime * 0.65);
      flashes.push({
        x: px,
        y: py,
        color,
        life: lm,
        lifeMax: lm,
      });
    }
  }
});

Events.on(render, 'afterRender', () => {
  const ctx = render.context;

  ctx.save();

  drawFinishWorld(ctx);
  drawTrackAndPegShadows(ctx);

  for (let i = 0; i < flashes.length; i += 1) {
    const f = flashes[i];
    const t = f.life / (f.lifeMax || FLASH.lifetime);
    const sp = worldToScreen(f.x, f.y);
    const r = FLASH.maxRadius * (0.35 + 0.65 * t);
    const g = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, r);
    g.addColorStop(0, hexToRgba(f.color, 0.55 * t));
    g.addColorStop(0.45, hexToRgba(f.color, 0.12 * t));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalCompositeOperation = 'source-over';

  drawParticles(ctx, particles, worldToScreen);

  const bnds = render.bounds;
  const scale =
    bnds.max.x > bnds.min.x ? (render.options.width || 800) / (bnds.max.x - bnds.min.x) : 1;

  for (let i = 0; i < marbleBodies.length; i += 1) {
    const body = marbleBodies[i];
    if (!body.participant) continue;
    const sx = body.position.x + MARBLE_RADIUS * 0.4;
    const sy = body.position.y + MARBLE_RADIUS + 4;
    const spSh = worldToScreen(sx, sy);
    ctx.save();
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.beginPath();
    ctx.ellipse(
      spSh.x,
      spSh.y,
      MARBLE_RADIUS * scale * 1.05,
      MARBLE_RADIUS * scale * 0.42,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();
  }

  for (let i = 0; i < marbleBodies.length; i += 1) {
    const body = marbleBodies[i];
    if (!body.participant) continue;
    const off = MARBLE_RADIUS + 8;
    const sp = worldToScreen(body.position.x, body.position.y - off);
    const name =
      racePhase === 'mixing' && typeof body.participant._mixLabel === 'string'
        ? body.participant._mixLabel
        : body.participant.name;
    ctx.font = '600 11px "IBM Plex Sans", "Sora", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 3;
    ctx.strokeText(name, sp.x, sp.y);
    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    ctx.fillText(name, sp.x, sp.y);
  }

  ctx.restore();
});

function hexToRgba(hex, a) {
  if (!hex || hex.startsWith('rgb')) return `rgba(47,255,210,${a})`;
  let h = hex.replace('#', '');
  if (h.length === 3) {
    h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  }
  const n = parseInt(h, 16);
  if (Number.isNaN(n)) return `rgba(47,255,210,${a})`;
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${a})`;
}

function buildStaticWorld() {
  World.clear(engine.world, false);
  engine.gravity.y = GRAVITY.y;
  marbleBodies = [];
  obstacleSpinners = [];
  particles.length = 0;
  pendingParticipants = null;
  resetRaceUi();
  hideStartOverlay();
  finishLineYWorld = 0;
  preFinishYWorld = 0;

  worldW = wrap.clientWidth || window.innerWidth;
  worldH = WORLD.height * (worldW / WORLD.width);

  const layout = getTrackLayout(worldW, worldH);
  spawnConfig = spawnConfigForTrack(worldW, worldH);

  // Phase 1a: 지그재그로 구슬이 지날 큰 통로(램프·벽·바닥)
  const trackParts = buildTrackBodies(worldW, worldH, Matter);
  for (let ti = 0; ti < trackParts.length; ti += 1) {
    Composite.add(engine.world, trackParts[ti]);
  }

  const bounds = buildArenaBounds(worldW, worldH, Matter);
  for (let bi = 0; bi < bounds.length; bi += 1) {
    Composite.add(engine.world, bounds[bi]);
  }

  // Phase 1b: 통로 내부에 스피너·핀·벽 범퍼 (BUILD.pathOnly true면 생략)
  if (!BUILD.pathOnly) {
    const obs = buildObstacles(worldW, worldH, Matter);
    for (let oi = 0; oi < obs.addList.length; oi += 1) {
      Composite.add(engine.world, obs.addList[oi]);
    }
    if (obs.constraints && obs.constraints.length) {
      for (let ci = 0; ci < obs.constraints.length; ci += 1) {
        Composite.add(engine.world, obs.constraints[ci]);
      }
    }
    obstacleSpinners = obs.spinners;
  } else {
    obstacleSpinners = [];
  }

  const fin = buildFinishBodies(worldW, worldH, Matter);
  for (let fi = 0; fi < fin.bodies.length; fi += 1) {
    Composite.add(engine.world, fin.bodies[fi]);
  }
  finishLineYWorld = fin.finishLineY;
  preFinishYWorld = fin.preFinishY;

  Render.lookAt(render, [{ min: { x: 0, y: 0 }, max: { x: worldW, y: worldH } }], { x: 48, y: 48 }, true);
}

csvInput.addEventListener('change', async () => {
  const file = csvInput.files && csvInput.files[0];
  csvInput.value = '';
  if (!file) return;

  try {
    let participants = await parseCSV(file);
    if (!participants.length) return;

    clearMarbles(engine.world, Matter);
    marbleBodies = [];
    resetRaceUi();

    const layout = getTrackLayout(worldW, worldH);
    spawnConfig = spawnConfigForTrack(worldW, worldH);

    pendingParticipants = participants;
    showStartOverlay();
  } catch (err) {
    console.error(err);
  }
});

if (gameStartBtn) {
  gameStartBtn.addEventListener('click', () => {
    if (!pendingParticipants || !pendingParticipants.length) return;
    const list = pendingParticipants;
    pendingParticipants = null;
    hideStartOverlay();
    const order = shuffleArray(list);
    marbleBodies = createMarbles(order, engine.world, spawnConfig, Matter);
    racePhase = 'mixing';
    mixNamePool = order.map((p) => p.name || '참가자');
    mixStartTime = performance.now();
    mixDeadline = mixStartTime + START_MIX.durationMs;
    mixShuffleSchedule = buildMixShuffleSchedule(
      START_MIX.durationMs,
      START_MIX.gapMinMs ?? 48,
      START_MIX.gapMaxMs ?? 1000,
      START_MIX.gapEasePower ?? 1.72
    );
    mixShuffleIdx = 0;
    for (let mi = 0; mi < marbleBodies.length; mi += 1) {
      const b = marbleBodies[mi];
      if (!b.participant || !mixNamePool.length) continue;
      b.participant._mixLabel = mixNamePool[(Math.random() * mixNamePool.length) | 0];
    }
    engine.gravity.y = 0;
    runner.enabled = false;
  });
}

function bootstrap() {
  resizeCanvas();
  const w = wrap.clientWidth || window.innerWidth;
  const h = wrap.clientHeight || window.innerHeight;
  if (w < 32 || h < 32) {
    requestAnimationFrame(bootstrap);
    return;
  }
  buildStaticWorld();
}

window.addEventListener('resize', resizeCanvas);
requestAnimationFrame(bootstrap);
