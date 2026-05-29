/**
 * 심플 지그재그 통로: 그림판 스케치처럼 꼭짓점이 좌·우 끝을 오가는 폴리라인을
 * 중심선으로 삼고, 양쪽 벽만 만들어 구슬이 빈 통 안쪽으로 흐르게 함.
 */
import { TRACK, THEME, MARBLE_RADIUS } from './config.js';

/**
 * @param {number} worldW
 * @param {number} worldH
 * @returns {{
 *   top: number,
 *   bottom: number,
 *   usable: number,
 *   step: number,
 *   segCount: number,
 *   rampSegCount: number,
 *   corridorZigzagHalfWidth: number,
 *   xLeft: number,
 *   xRight: number,
 * }}
 */
export function getTrackLayout(worldW, worldH) {
  const top = TRACK.marginTop + 120;
  const bottom = worldH - TRACK.marginBottom - 40;
  const usable = Math.max(400, bottom - top);
  const marginX = worldW * (1 - TRACK.rampWidthRatio) * 0.5;
  const xLeft = marginX;
  const xRight = worldW - marginX;
  const nSeg = Math.max(3, TRACK.zigzagSegmentCount ?? 7);
  const stepY = usable / nSeg;
  const corridorZigzagHalfWidth = (xRight - xLeft) * 0.5;
  return {
    top,
    bottom,
    usable,
    step: stepY,
    segCount: nSeg,
    rampSegCount: nSeg,
    corridorZigzagHalfWidth,
    xLeft,
    xRight,
  };
}

/**
 * 꼭짓점 좌표 (위→아래). i=0은 우측 상단에서 시작해 ↙↘ 반복.
 * @param {number} worldW
 * @param {number} worldH
 * @returns {Array<{ x: number, y: number }>}
 */
export function getZigzagVertices(worldW, worldH) {
  const { top, usable, rampSegCount: nSeg, xLeft, xRight } = getTrackLayout(worldW, worldH);
  const verts = [];
  for (let i = 0; i <= nSeg; i += 1) {
    const y = top + (usable * i) / nSeg;
    const x = i % 2 === 0 ? xRight : xLeft;
    verts.push({ x, y });
  }
  return verts;
}

/**
 * 대칭 지그재그에서 구간 중점 x(스피너 등). 필요 시 비대칭으로 바꿀 여지.
 * @param {number} worldW
 * @param {number} segmentIndex
 */
export function getCorridorCenterX(worldW, segmentIndex) {
  void segmentIndex;
  return worldW * 0.5;
}

/**
 * @param {number} Ax
 * @param {number} Ay
 * @param {number} Bx
 * @param {number} By
 * @param {number} t0
 * @param {number} t1
 * @param {number} thickness
 * @param {object} renderOpts
 * @param {typeof Matter} Matter
 */
function rampSlice(Ax, Ay, Bx, By, t0, t1, thickness, renderOpts, Matter) {
  const { Bodies } = Matter;
  const dx = Bx - Ax;
  const dy = By - Ay;
  const L = Math.hypot(dx, dy);
  if (L < 8) return null;
  const len = Math.max(4, (t1 - t0) * L);
  const dirX = dx / L;
  const dirY = dy / L;
  const mx = Ax + dirX * ((t0 + t1) * 0.5 * L);
  const my = Ay + dirY * ((t0 + t1) * 0.5 * L);
  const angle = Math.atan2(dy, dx);
  const rect = Bodies.rectangle(mx, my, len, thickness, {
    isStatic: true,
    label: 'track',
    friction: TRACK.friction,
    restitution: TRACK.trackRestitution,
    render: { ...renderOpts, visible: true },
  });
  Matter.Body.setAngle(rect, angle);
  return rect;
}

export function offsetPoint(A, B, offset, side) {
  const dx = B.x - A.x;
  const dy = B.y - A.y;
  const len = Math.hypot(dx, dy);
  if (len < 8) return { x: A.x, y: A.y };
  const nx = (-dy / len) * side;
  const ny = (dx / len) * side;
  return {
    x: A.x + nx * offset,
    y: A.y + ny * offset,
  };
}

export function getPathThickness() {
  return Math.max(MARBLE_RADIUS * 6, TRACK.pathThickness ?? 120);
}

/** chord A→B 상 비율 t (0=A쪽, 1=B쪽 꺾임) 위치 */
function chordInterp(A, B, t) {
  return {
    x: A.x + (B.x - A.x) * t,
    y: A.y + (B.y - A.y) * t,
  };
}

/** 첫 세그먼트 벽 chord를 입구 쪽으로 확장한 시작점(A에서 B 방향 역주행 extendPx 만큼) */
function extendChordStartTowardEntry(A, B, extendPx) {
  const dx = B.x - A.x;
  const dy = B.y - A.y;
  const L = Math.hypot(dx, dy);
  if (L < 8) return { ...A };
  const ux = dx / L;
  const uy = dy / L;
  return {
    x: A.x - ux * extendPx,
    y: A.y - uy * extendPx,
  };
}

function computeFirstWallEndpoints(worldW, worldH) {
  const verts = getZigzagVertices(worldW, worldH);
  const v0 = verts[0];
  const innerWidth = getPathThickness();
  const wallThick = Math.max(MARBLE_RADIUS * 2.4, TRACK.rampThickness ?? 44);
  const wallOffset = innerWidth * 0.5 + wallThick * 0.5;
  const wpNeg = offsetPolylinePoints(verts, wallOffset, -1);
  const wpPos = offsetPolylinePoints(verts, wallOffset, 1);
  const midNeg = (wpNeg[0].x + wpNeg[1].x) * 0.5;
  const midPos = (wpPos[0].x + wpPos[1].x) * 0.5;
  const leftWp = midNeg < midPos ? wpNeg : wpPos;
  const rightWp = midNeg < midPos ? wpPos : wpNeg;
  return {
    leftA: leftWp[0],
    leftB: leftWp[1],
    rightA: rightWp[0],
    rightB: rightWp[1],
    v0,
  };
}

/** 첫 세그먼트 연장 입구선 근처 스폰 격자 — 벽은 꺾임점 기준 아래 절반만 두었으므로 입구 높이 정렬 */
export function getTrackSpawnRect(worldW, worldH) {
  const ext = TRACK.entryWallExtendPx ?? 92;
  const fromT = Math.min(0.98, Math.max(0.02, TRACK.entryFirstWallKeepFromT ?? 0.5));
  const { leftA, leftB, rightA, rightB, v0 } = computeFirstWallEndpoints(worldW, worldH);
  const cx = worldW * 0.5;
  const lTop = extendChordStartTowardEntry(leftA, leftB, ext);
  const rTop = extendChordStartTowardEntry(rightA, rightB, ext);
  const wl = chordInterp(lTop, leftB, fromT);
  const wr = chordInterp(rTop, rightB, fromT);
  const mouthY = Math.min(wl.y, wr.y);
  const lift = TRACK.spawnAboveBumpMeetPx ?? 52;
  let top = mouthY - lift;
  top = Math.max(TRACK.marginTop + MARBLE_RADIUS * 2, top);
  let maxSpawnY = Math.min(v0.y - MARBLE_RADIUS * 8, mouthY + MARBLE_RADIUS * 44);
  maxSpawnY = Math.max(maxSpawnY, top + MARBLE_RADIUS * 36);
  return {
    cx,
    top,
    cols: 10,
    maxSpawnY,
  };
}

function lineIntersection(p, r, q, s) {
  const cross = r.x * s.y - r.y * s.x;
  if (Math.abs(cross) < 0.0001) return null;
  const qmp = { x: q.x - p.x, y: q.y - p.y };
  const t = (qmp.x * s.y - qmp.y * s.x) / cross;
  return {
    x: p.x + r.x * t,
    y: p.y + r.y * t,
  };
}

function offsetPolylinePoints(verts, offset, side) {
  const points = [];
  for (let i = 0; i < verts.length; i += 1) {
    if (i === 0) {
      points.push(offsetPoint(verts[0], verts[1], offset, side));
      continue;
    }
    if (i === verts.length - 1) {
      points.push(offsetPoint(verts[i - 1], verts[i], offset, side));
      continue;
    }

    const prev = verts[i - 1];
    const cur = verts[i];
    const next = verts[i + 1];
    const p1 = offsetPoint(prev, cur, offset, side);
    const p2 = offsetPoint(cur, next, offset, side);
    const d1 = { x: cur.x - prev.x, y: cur.y - prev.y };
    const d2 = { x: next.x - cur.x, y: next.y - cur.y };
    points.push(lineIntersection(p1, d1, p2, d2) ?? p1);
  }
  return points;
}

/**
 * @param {number} worldW
 * @param {number} worldH
 * @param {typeof Matter} Matter
 * @returns {Matter.Body[]}
 */
export function buildTrackBodies(worldW, worldH, Matter) {
  const { Bodies } = Matter;
  const bodies = [];
  const wallT = TRACK.wallThickness;
  const innerWidth = getPathThickness();
  const wallThick = Math.max(MARBLE_RADIUS * 2.4, TRACK.rampThickness ?? 44);
  const wallOffset = innerWidth * 0.5 + wallThick * 0.5;
  const verts = getZigzagVertices(worldW, worldH);
  const entryExtend = TRACK.entryWallExtendPx ?? 92;
  const wallTrimFromT = Math.min(0.98, Math.max(0.02, TRACK.entryFirstWallKeepFromT ?? 0.5));

  const neonStroke = (i) =>
    i % 3 === 0 ? THEME.neonCyan : i % 3 === 1 ? THEME.neonMagenta : THEME.neonTrack;

  for (const side of [-1, 1]) {
    const wallPoints = offsetPolylinePoints(verts, wallOffset, side);
    for (let i = 0; i < wallPoints.length - 1; i += 1) {
      const A = wallPoints[i];
      let B = wallPoints[i + 1];
      const isLastWallSegment = i === wallPoints.length - 2;
      if (isLastWallSegment && side === 1) continue;

      const segLen = Math.hypot(B.x - A.x, B.y - A.y);
      if (isLastWallSegment && side === -1 && segLen > 8) {
        const extend = Math.min(innerWidth * 0.28, worldH * 0.04);
        B = {
          x: B.x + ((B.x - A.x) / segLen) * extend,
          y: B.y + ((B.y - A.y) / segLen) * extend,
        };
      }
      const finalLen = Math.hypot(B.x - A.x, B.y - A.y);
      const isTerminalStub = isLastWallSegment && finalLen < wallOffset * 0.55;
      if (isTerminalStub) continue;
      const wallRender = {
        visible: true,
        fillStyle: 'rgba(10, 16, 28, 0.94)',
        strokeStyle: neonStroke(i),
        lineWidth: 4,
      };
      let Ax = A.x;
      let Ay = A.y;
      let t0 = 0;
      if (i === 0 && entryExtend > 0) {
        const up = extendChordStartTowardEntry(A, B, entryExtend);
        Ax = up.x;
        Ay = up.y;
      }
      if (i === 0) {
        t0 = wallTrimFromT;
      }
      const wall = rampSlice(Ax, Ay, B.x, B.y, t0, 1, wallThick, wallRender, Matter);
      if (wall) {
        wall.label = 'wall';
        bodies.push(wall);
      }
    }
  }

  const groundY = worldH + wallT * 0.5 - 6;
  bodies.push(
    Bodies.rectangle(worldW * 0.5, groundY, worldW * 2.5, wallT, {
      isStatic: true,
      label: 'wall',
      friction: 0.62,
      restitution: 0.12,
      render: {
        visible: true,
        fillStyle: 'rgba(0, 229, 168, 0.35)',
        strokeStyle: THEME.neonTrack,
        lineWidth: 4,
      },
    })
  );

  return bodies;
}

/**
 * 월드 (0,0)~(worldW, worldH) 바깥을 네모로 막는 경계 벽 — 구슬이 화면 밖으로 이탈 방지.
 */
export function buildArenaBounds(worldW, worldH, Matter) {
  const { Bodies } = Matter;
  const t = TRACK.boundaryThickness ?? 76;
  const expand = TRACK.boundarySideExpand ?? 800;
  const spanW = worldW + expand * 2 + t * 2;
  const spanH = worldH + t * 2;
  const wallRender = {
    visible: true,
    fillStyle: 'rgba(8, 10, 18, 0.96)',
    strokeStyle: 'rgba(47, 255, 210, 0.35)',
    lineWidth: 3,
  };
  const opts = {
    isStatic: true,
    label: 'boundary',
    friction: 0.55,
    restitution: 0.08,
    render: wallRender,
  };
  return [
    Bodies.rectangle(worldW * 0.5, -t * 0.5, spanW, t, opts),
    Bodies.rectangle(worldW * 0.5, worldH + t * 0.5, spanW, t, opts),
    Bodies.rectangle(-expand - t * 0.5, worldH * 0.5, t, spanH, opts),
    Bodies.rectangle(worldW + expand + t * 0.5, worldH * 0.5, t, spanH, opts),
  ];
}
