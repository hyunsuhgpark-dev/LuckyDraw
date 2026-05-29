/**
 * Phase 1b: 통로 안에 고정 핀만 배치.
 * 다른 장애물(스피너, 벽 범퍼, 전체 격자)은 쓰지 않는다.
 */

import { THEME, OBSTACLE, MARBLE_RADIUS, COLLISION, FINISH } from './config.js';
import { getPathThickness, getZigzagVertices, getTrackSpawnRect } from './track.js';

function neonPeg(idx) {
  if (idx % 3 === 0) return { fill: 'rgba(47, 255, 210, 0.54)', stroke: THEME.neonCyan };
  if (idx % 3 === 1) return { fill: 'rgba(255, 60, 172, 0.46)', stroke: THEME.neonMagenta };
  return { fill: 'rgba(255, 201, 60, 0.42)', stroke: THEME.neonAmber };
}

function addPointAlongSegment(A, B, distFromA, lateralOffset = 0) {
  const dx = B.x - A.x;
  const dy = B.y - A.y;
  const len = Math.hypot(dx, dy);
  if (len < 8) return null;

  const t = distFromA / len;
  const nx = -dy / len;
  const ny = dx / len;
  return {
    x: A.x + dx * t + nx * lateralOffset,
    y: A.y + dy * t + ny * lateralOffset,
  };
}

function createPeg(Matter, x, y, pegR, idx) {
  const { Bodies } = Matter;
  const neo = neonPeg(idx);
  return Bodies.circle(x, y, pegR, {
    isStatic: true,
    label: 'peg',
    friction: OBSTACLE.pegFriction,
    restitution: OBSTACLE.pegRestitution,
    render: {
      visible: true,
      fillStyle: neo.fill,
      strokeStyle: neo.stroke,
      lineWidth: 2,
    },
  });
}

/**
 * 바닥(통로 한쪽 벽 쪽)에 붙은 삼각형 언덕 — 밑변은 경사와 평행, 꼭짓점은 통로 중앙 쪽.
 * @param {1|-1} wallSign 진행 방향 좌측 법선 방향(+1 / -1), 양쪽에 두면 통로가 잠깐 좁아지는 느낌.
 */
function createSpeedBumpTriangle(A, B, Matter, wallSign) {
  const { Bodies } = Matter;
  const dx = B.x - A.x;
  const dy = B.y - A.y;
  const L = Math.hypot(dx, dy);
  if (L < 16) return null;

  const tx = dx / L;
  const ty = dy / L;
  /** 진행 방향 기준 좌측 법선 (통로 폭 한쪽) */
  const nx = -ty;
  const ny = tx;

  const pathHalf = getPathThickness() * 0.5;
  /** 내경보다 바깥으로 살짝 — 벽 직사각체와 개울틈 없이 맞물리게 함 */
  const wallOverlap = OBSTACLE.speedBumpWallOverlap ?? MARBLE_RADIUS * 0.45;
  const floorDist = pathHalf + wallOverlap;
  let height = OBSTACLE.speedBumpHeight ?? MARBLE_RADIUS * 3.2;
  /** 양쪽 설치 시 정점이 맞부딪히지 않도록 살짝 낮춤 */
  height = Math.min(height * (OBSTACLE.speedBumpDualHeightScale ?? 0.9), floorDist - MARBLE_RADIUS * 2.5);

  const baseAlongMax = pathHalf * (OBSTACLE.speedBumpBaseAlongRatio ?? 0.38) + MARBLE_RADIUS * 0.35;
  const baseHalf = Math.min(baseAlongMax, L * 0.24, pathHalf * 0.46);

  const sign = wallSign >= 0 ? 1 : -1;

  const midX = A.x + dx * 0.5;
  const midY = A.y + dy * 0.5;

  const floorMidX = midX + nx * sign * floorDist;
  const floorMidY = midY + ny * sign * floorDist;

  const B1 = { x: floorMidX - tx * baseHalf, y: floorMidY - ty * baseHalf };
  const B2 = { x: floorMidX + tx * baseHalf, y: floorMidY + ty * baseHalf };

  const apexX = midX + nx * sign * (floorDist - height);
  const apexY = midY + ny * sign * (floorDist - height);

  const cx = (B1.x + B2.x + apexX) / 3;
  const cy = (B1.y + B2.y + apexY) / 3;

  const vertsRel = [
    { x: B1.x - cx, y: B1.y - cy },
    { x: B2.x - cx, y: B2.y - cy },
    { x: apexX - cx, y: apexY - cy },
  ];

  const body = Bodies.fromVertices(
    cx,
    cy,
    [vertsRel],
    {
      isStatic: true,
      label: 'speedbump',
      friction: OBSTACLE.speedBumpFriction ?? 0.16,
      restitution: OBSTACLE.speedBumpRestitution ?? 0.38,
      /** 모서리 라운딩이 벽과 갈라진 틈을 만들 수 있어 최소화 */
      chamfer: { radius: Math.max(0.5, MARBLE_RADIUS * 0.06) },
      render: {
        visible: true,
        fillStyle: 'rgba(255, 205, 78, 0.92)',
        strokeStyle: 'rgba(42, 32, 10, 0.92)',
        lineWidth: 2,
      },
    },
    true
  );

  return body;
}

/**
 * 결승 직전 마지막 내리막 — 같은 높이에 회전판 여러 개.
 * 아래 수동 튜닝 블록으로 위치·길이를 바꿀 수 있다.
 */
function createFinaleSpinners(worldW, worldH, verts, Matter) {
  const { Bodies, Constraint } = Matter;
  if (verts.length < 2) {
    return { bodies: [], constraints: [], spinners: [] };
  }
  const A = verts[verts.length - 2];
  const B = verts[verts.length - 1];
  const dx = B.x - A.x;
  const dy = B.y - A.y;
  const L = Math.hypot(dx, dy);
  if (L < 28) {
    return { bodies: [], constraints: [], spinners: [] };
  }

  let tPivot = 0.62;
  let py = A.y + (dy / L) * L * tPivot;

  const marginAboveFinish = FINISH.lineOffsetFromBottom + FINISH.preLineGap + 130;
  const maxSpinnerY = worldH - marginAboveFinish;
  while (py > maxSpinnerY && tPivot > 0.24) {
    tPivot -= 0.055;
    py = A.y + (dy / L) * L * tPivot;
  }

  py += OBSTACLE.finaleSpinnerOffsetY ?? -100;

  // 스피너를 worldW 안에 균등 배치 (좌우 wallPad 여백 안쪽)
  const configCount = OBSTACLE.finaleSpinnerCount ?? 6;
  const thick = OBSTACLE.finaleSpinnerThickness ?? 22;
  const wallPad = OBSTACLE.finaleSpinnerWallPad ?? 28;
  const usableW = worldW - wallPad * 2;
  const rawArmHalf = OBSTACLE.finaleSpinnerArmHalf ?? 240;

  // 날개 팁 사이 최소 간격: 공 2개가 통과할 수 있는 크기(지름 × 2)
  const minTipGap = OBSTACLE.finaleSpinnerMinGapBetweenTips ?? MARBLE_RADIUS * 4;

  // 날개 크기는 이전 공식과 동일하게 configCount 균등 분할 기준으로 결정.
  // 크기를 줄여 간격을 맞추지 않고, 크기를 유지하되 실제 배치 개수를 줄인다.
  const targetArmHalf = (usableW / configCount) * 0.8;
  const armHalf = Math.min(rawArmHalf, Math.max(MARBLE_RADIUS * 3, targetArmHalf));

  // 날개 팁 간격이 minTipGap 이상이 되도록 중심간 거리 계산
  const gapBetween = armHalf * 2 + minTipGap;

  // 크기를 유지하면서 usableW 안에 들어가는 최대 개수 (configCount 초과 불가)
  const maxCount = Math.max(1, Math.floor(1 + (usableW - 2 * armHalf) / gapBetween));
  const innerCount = Math.min(configCount, maxCount);

  // 양쪽에 날개를 1개씩 추가 — 크기·간격은 그대로, startX를 왼쪽으로 한 칸 당김
  const extraPerSide = 1;
  const count = innerCount + extraPerSide * 2;
  const startX = wallPad + armHalf - gapBetween * extraPerSide;

  const fan = OBSTACLE.fanOscillationSpeed ?? 0.01;
  const omegaMag = fan * 2 * (OBSTACLE.finaleSpinnerOmegaFanMultiplier ?? 7) * 1.5;
  const ox = OBSTACLE.finaleSpinnerOffsetX ?? 0;

  const bodies = [];
  const constraintsList = [];
  const spinnersOut = [];

  for (let i = 0; i < count; i += 1) {
    const px = startX + gapBetween * i + ox;

    const anchor = Bodies.circle(px, py, 8, {
      isStatic: true,
      isSensor: true,
      label: 'finale-spinner-anchor',
      render: { visible: false },
    });

    const fill =
      i % 2 === 0 ? 'rgba(255, 82, 148, 0.94)' : 'rgba(200, 120, 255, 0.92)';

    const blade = Bodies.rectangle(px, py, armHalf * 2, thick, {
      frictionAir: 0.0008,
      density: 0.0045,
      friction: 0.07,
      restitution: 0.74,
      sleepThreshold: Infinity,
      label: 'spinner-arm',
      collisionFilter: {
        category: COLLISION.spinner,
        mask: COLLISION.marble | COLLISION.default,
      },
      chamfer: { radius: 5 },
      render: {
        visible: true,
        fillStyle: fill,
        strokeStyle: i % 2 === 0 ? THEME.neonMagenta : THEME.neonCyan,
        lineWidth: 3,
      },
    });

    Matter.Body.setAngle(blade, 0);

    const constraint = Constraint.create({
      bodyA: anchor,
      bodyB: blade,
      pointA: { x: 0, y: 0 },
      pointB: { x: 0, y: 0 },
      stiffness: 1,
      damping: 0.025,
      render: { visible: false },
    });

    const cwSign = OBSTACLE.finaleSpinnerClockwiseSign ?? -1;
    const omega = (i % 2 === 0 ? -cwSign : cwSign) * omegaMag;
    Matter.Body.setAngularVelocity(blade, omega);

    bodies.push(anchor, blade);
    constraintsList.push(constraint);
    spinnersOut.push({ cross: blade, omega, isFinaleBlade: true });
  }

  return { bodies, constraints: constraintsList, spinners: spinnersOut };
}

function createFanRailAtBend(verts, bendIndex, Matter) {
  if (verts.length < 3) return null;
  const { Bodies, Body } = Matter;
  if (bendIndex <= 0 || bendIndex >= verts.length - 1) return null;
  const bend = verts[bendIndex];
  const railLen = getPathThickness() * 0.25 + 100;
  const railThickness = Math.max(MARBLE_RADIUS * 2.5, 28);
  const railXOffset = bend.x < verts[0].x ? 350 : -350;
  const railSide = railXOffset >= 0 ? 1 : -1;
  const pivot = {
    x: bend.x + railXOffset,
    y: bend.y,
  };
  const cx = pivot.x + railSide * railLen * 0.5;
  const cy = pivot.y;

  const rail = Bodies.rectangle(cx, cy, railLen, railThickness, {
    isStatic: true,
    label: 'wall',
    friction: 0,
    restitution: OBSTACLE.pegRestitution,
    render: {
      visible: true,
      fillStyle: 'rgba(47, 255, 210, 0.32)',
      strokeStyle: THEME.neonCyan,
      lineWidth: 2,
    },
  });
  Body.setAngle(rail, 0);
  return {
    body: rail,
    fan: {
      fan: rail,
      pivot,
      length: railLen,
      baseAngle: railSide > 0 ? 0 : Math.PI,
      amplitude: Math.PI / 6,
      speed: OBSTACLE.fanOscillationSpeed ?? 0.01,
      phase: bendIndex * Math.PI * 0.37,
    },
  };
}

/**
 * @returns {{ addList: Matter.Body[], spinners: Array<*>, constraints: Matter.Constraint[] }}
 */
export function buildObstacles(worldW, worldH, Matter) {
  const addList = [];
  const spinners = [];
  const constraints = [];
  const pegCandidates = [];
  const verts = getZigzagVertices(worldW, worldH);
  const pegR = Math.max(OBSTACLE.pegRadius, MARBLE_RADIUS * 0.55);
  const spacing = MARBLE_RADIUS * 2 * 10;
  const pathHalf = getPathThickness() * 0.5;
  const maxPegOffset = pathHalf - pegR - MARBLE_RADIUS * 1.2;
  const twoPegBaseOffset = Math.max(0, getPathThickness() / 6);
  let pegIndex = 0;
  let rowIndex = 0;

  // 장애물 배치 금지 Y 컷오프 계산.
  // spawnFloorY: 스폰 영역 하단 Y
  // bumpCutoffY: spawnFloorY와 첫 세그먼트 하단 Y(verts[1].y) 중 큰 값.
  //   → spawnFloorY 계산이 예상과 달라도 첫 번째 지그재그 세그먼트는 반드시 제외된다.
  const spawnRect = getTrackSpawnRect(worldW, worldH);
  const spawnFloorY = spawnRect.maxSpawnY ?? (spawnRect.top + MARBLE_RADIUS * 44);
  const bumpCutoffY = Math.max(spawnFloorY, verts.length > 1 ? verts[1].y : spawnFloorY);

  // 마지막 출구 구간은 결승으로 빠져나가는 공간이라 핀을 두지 않는다.
  for (let i = 0; i < verts.length - 2; i += 1) {
    const A = verts[i];
    const B = verts[i + 1];
    const segLen = Math.hypot(B.x - A.x, B.y - A.y);
    if (segLen < 8) continue;

    const edgeInset = Math.max(spacing * (0.42 + (i % 3) * 0.08), MARBLE_RADIUS * 6);
    const usable = Math.max(0, segLen - edgeInset * 2);
    const count = Math.max(1, Math.floor(usable / spacing) + 1);
    const actualSpacing = count > 1 ? usable / (count - 1) : 0;
    const phaseShift = ((i % 4) - 1.5) * spacing * 0.08;

    for (let j = 0; j < count; j += 1) {
      const local = Math.min(segLen - edgeInset, Math.max(edgeInset, edgeInset + actualSpacing * j + phaseShift));
      const sideBias = ((i + j) % 3 - 1) * pathHalf * 0.035;
      const twoPegOffset = twoPegBaseOffset * (0.88 + ((i + j) % 3) * 0.06);
      const offsets =
        rowIndex % 2 === 0
          ? [-twoPegOffset + sideBias, twoPegOffset + sideBias]
          : [sideBias];
      for (const offset of offsets) {
        if (Math.abs(offset) > maxPegOffset) continue;
        const p = addPointAlongSegment(A, B, local, offset);
        if (!p) continue;
        // 스폰 구역 안/위의 핀은 배치하지 않는다 (첫 세그먼트 하단 이상을 컷오프로 사용).
        if (p.y < bumpCutoffY) continue;
        pegCandidates.push({
          x: p.x,
          y: p.y,
          body: createPeg(Matter, p.x, p.y, pegR, pegIndex),
        });
        pegIndex += 1;
      }
      rowIndex += 1;
    }
  }

  pegCandidates.forEach((peg) => {
    addList.push(peg.body);
  });

  // ── 스폰 직후 중앙 핀 1개 ──────────────────────────────────────────────────
  // 스폰 영역 바로 아래 코리더 중심에 큰 핀 하나로 공을 좌우로 분산
  if (verts.length >= 2) {
    const mA = verts[0];
    const mB = verts[1];
    const dyTotal = mB.y - mA.y;
    const dxTotal = mB.x - mA.x;
    const tAtSpawn = dyTotal > 0
      ? Math.max(0, Math.min(1, (spawnFloorY - mA.y) / dyTotal))
      : 0.5;
    const pinX = mA.x + dxTotal * tAtSpawn + 420;
    const pinY = spawnFloorY + MARBLE_RADIUS * 2 -380;
    const body = createPeg(Matter, pinX, pinY, MARBLE_RADIUS * 3, pegIndex);
    pegIndex += 1;
    addList.push(body);
  }

  const bumpCap = OBSTACLE.speedBumpCount ?? 6;
  for (let seg = 0; seg < bumpCap && seg < verts.length - 1; seg += 1) {
    const segTopY = Math.min(verts[seg].y, verts[seg + 1].y);
    if (segTopY < bumpCutoffY) continue;
    const bumpL = createSpeedBumpTriangle(verts[seg], verts[seg + 1], Matter, 1);
    const bumpR = createSpeedBumpTriangle(verts[seg], verts[seg + 1], Matter, -1);
    if (bumpL) addList.push(bumpL);
    if (bumpR) addList.push(bumpR);
  }

  for (let i = 1; i < verts.length - 1; i += 1) {
    // 꺾임점 Y가 컷오프 이하이면 팬 레일을 배치하지 않는다.
    if (verts[i].y < bumpCutoffY) continue;
    const rail = createFanRailAtBend(verts, i, Matter);
    if (rail) {
      addList.push(rail.body);
      spinners.push(rail.fan);
    }
  }

  const finale = createFinaleSpinners(worldW, worldH, verts, Matter);
  if (finale.spinners.length) {
    for (let fi = 0; fi < finale.bodies.length; fi += 1) {
      addList.push(finale.bodies[fi]);
    }
    for (let ci = 0; ci < finale.constraints.length; ci += 1) {
      constraints.push(finale.constraints[ci]);
    }
    for (let si = 0; si < finale.spinners.length; si += 1) {
      spinners.push(finale.spinners[si]);
    }
  }

  return { addList, spinners, constraints };
}
