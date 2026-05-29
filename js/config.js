/**
 * 지그재그 마블 서바이벌 — 전역 상수
 */

/** 물리 월드 (뷰포트 너비에 맞추고 높이는 레이스 길이) */
export const WORLD = {
  width: 1200,
  height: 6200,
};

export const GRAVITY = {
  x: 0,
  y: 1,
};

export const MARBLE_RADIUS = 18;

/** Matter collision category */
export const COLLISION = {
  default: 0x0001,
  marble: 0x0002,
  spinner: 0x0004,
};

/** 뚫림 방지 보강 */
export const PHYSICS = {
  positionIterations: 5,
  velocityIterations: 4,
};

/**
 * Phase 1 — 둘로 쪼갤 때: 1a) 통로만, 1b) 장애물까지
 * `pathOnly: true`면 `track`·결승 등만 쌓고 `obstacles`는 붙이지 않음(통로 형태만 확인), 원복은 'false'
 */
export const BUILD = {
  pathOnly: false,
};

/** 심플 지그재그 트랙 — 굵은 한 줄 통로 */
export const TRACK = {
  /** 수평 대비 경사(라디안). 기존 ~0.118 의 약 2배 */
  rampAngle: 0.236,
  /** 램프 단면 두께(충돌·시각) */
  rampThickness: 44,
  /** 기존 60 → 3배(터널링 방지) */
  wallThickness: 180,
  /** 경사로 가로 스팬 — 낮출수록 대각선 길이(램프 한 조각)가 짧아짐 */
  rampWidthRatio: 0.76,
  marginTop: 48,
  marginBottom: 56,
  friction: 0.065,
  trackRestitution: 0.48,
  /** 드레인 구멍(경사 길이 방향) 기준 최소값 — 실제 길이는 drainGapScale 곱 */
  drainGapMin: 48,
  /** 경사 끝 비움(구멍) 크기 배율 — 램프 두 조각 사이 간격 */
  drainGapScale: 3,
  /** 경사 길이 대비 드레인 중심 위치 (1 = 아래 끝) */
  drainT: 0.94,
  /** 스폰 구역 아래부터 핀 격자 */
  pegGridYOffset: 200,
  /**
   * 심플 지그재그(그림판 스케치): 좌끝↔우끝을 오가는 대각 연결 개수
   */
  zigzagSegmentCount: 7,
  /** 구슬이 흐르는 굵은 통로 두께 */
  pathThickness: 396,
  /** 플레이 영역(0~worldW × 0~worldH) 바깥을 둘러싼 직사각 경계 벽 두께 */
  boundaryThickness: 76,
  /** 좌·우 벽 중심을 바깥으로 추가로 벌리는 양(px, 각각 한쪽당) */
  boundarySideExpand: 800,
  /** 과속방지턱 구간보다 더 위에서 첫 줄 스폰(px, y 아래 증가 기준으로 빼 줌) */
  spawnAboveBumpMeetPx: 52,
  /** 첫 세그먼트 통로 벽을 입구 방향으로 세그먼트 각도 그대로 연장(px). 깔대기 보조 벽 없이 길만 김 */
  entryWallExtendPx: 92,
  /**
   * 첫 세그먼트 벽을 연장 포함 chord 전체 기준으로 자를 때,
   * 아래 꺾임점(B)·첫 번째 코너 쪽 절반만 남기고 위쪽 절반을 없앰.
   * 벽 시작 = chord 길이 비율 (0~1). 0.5 = 입구→꺾임 중간부터 벽 존재.
   */
  entryFirstWallKeepFromT: 0.5,
};

/**
 * 구슬 물성 — 높은 탄성 + 낮은 공기저항으로 순위가 자주 뒤바뀌도록
 */
export const MARBLE = {
  /** 핀과 쫀득한 반발 */
  restitution: 0.88,
  friction: 0.056,
  frictionAir: 0.0065,
  density: 0.001,
};

export const FLASH = {
  /** 프레임 단위 수명 */
  lifetime: 20,
  maxRadius: 56,
};

/** 회전 바람개비·퀸컨스 핀 */
export const OBSTACLE = {
  spinnerArmLength: 200,
  spinnerArmThickness: 22,
  spinnerOmega: 0.06,
  /** Quincunx — 실제 dx는 면적·maxPegs로 산출 */
  pegSpacingMin: 22,
  pegRadius: 5,
  pegRestitution: 0.85,
  pegFriction: 0.1,
  maxPegs: 1100,
  /** 벽면 반원 범퍼 — 원 중심을 벽 안쪽에 두어 플레이 쪽만 튀어나옴 */
  wallBumpRadius: 36,
  wallBumpSpacing: 210,
  wallBumpRestitution: 0.68,
  bumperRadius: 20,
  bumperRestitution: 0.94,
  bumperStroke: '#ffc93c',
  impactSpeed: 2.0,
  cullMargin: 280,
  /** 과속방지턱 — 바닥에 붙은 삼각형 언덕 (내리막 세그먼트당 최대 개수) */
  speedBumpCount: 6,
  /** 바닥 면 너비 = 통로 반폭 × 비율 (경사 따라 진행 방향 길이의 절반) */
  speedBumpBaseAlongRatio: 0.76,
  /** 정점이 통로 안쪽으로 들어오는 높이(반폭 방향) */
  speedBumpHeight: 88,
  /**
   * 통로 내경(pathHalf) 바깥으로 밀어넣는 양 — 벽 충돌체와 살짝 겹쳐 틈·끼임 방지 (px 근사)
   */
  speedBumpWallOverlap: 4.5,
  /** 양쪽 삼각형일 때 높이 배율(너무 좁아져 구슬이 끼지 않도록) */
  speedBumpDualHeightScale: 0.9,
  speedBumpFriction: 0.16,
  speedBumpRestitution: 0.38,
  /** 꺾임 부채(osc) — main.js afterUpdate에서 sin(t*speed)에 곱함 */
  fanOscillationSpeed: 0.01,
  /** 회전 각속도 = fanOscillationSpeed × 2 × 이 배수 (기본 7 → 약 fan×14, 부채 계수 대비 2배를 적용한 뒤 물리 스케일 보정) */
  finaleSpinnerOmegaFanMultiplier: 7,
  /** 마지막 줄 회전판 개수 — 많을수록 날개가 짧아짐 */
  finaleSpinnerCount: 8,
  /**
   * 숫자면 벽–팁 간격(px)으로 직접 지정.
   * AlignBladeTipsToWalls일 때 회전축이 아니라 **날개 팁**이 벽에서 이 거리만큼 떨어지도록 배치한다.
   */
  finaleSpinnerInnerPadding: null,
  /**
   * 벽과 맨 바깥 날개 팁 사이 빈 간격(null이면 MARBLE_RADIUS×4.5 근처).
   * InnerPadding이 숫자면 그쪽이 우선.
   */
  finaleSpinnerWallTipGap: null,
  /** 레거시 여백 — TipGap 미설정·InnerPadding null일 때 보조로만 참조 */
  finaleSpinnerWallPad: 28,
  /** 가로 균등 배치 기준 폭 — 'world'(기본)=월드 전체, 'corridor'=지그재그 좌우 꼭지선만(더 좁음) */
  finaleSpinnerHorizontalSpan: 'world',
  /** false면 마지막 경사 각도에 날개 맞춤(수평 폭 좁아 보일 수 있음) */
  finaleSpinnerHorizontalBlades: true,
  /** false면 예전처럼 칸 분할·spacing 배율만 사용(통로 폭 한도 없음 모드 아님) */
  finaleSpinnerAlignBladeTipsToWalls: true,
  /** AlignBladeTipsToWalls가 false일 때만 구역 여백으로 사용 */
  finaleSpinnerEdgeMargin: 52,
  /**
   * 인접 회전축 배율 — AlignBladeTipsToWalls가 true면 간격은 벽·날개 길이로만 정해져 무시됨.
   */
  finaleSpinnerCenterSpacingMultiplier: 2,
  /** null이면 배율이 1 초과일 때만 좌우 여백을 1/배율로 줄여 간격 확보(개별 설정 가능) */
  finaleSpinnerSpacingEdgeShrink: null,
  /** 인접 회전판 팁 사이 최소 간격(null이면 MARBLE_RADIUS×3.25 자동) */
  finaleSpinnerMinGapBetweenTips: null,
  /** 날개 반길이 상한 — 최종 길이는 가용 폭·간격으로 계산 */
  finaleSpinnerArmHalf: 720,
  /** 상한 계산 후 추가 배율 */
  finaleSpinnerArmLengthScale: 1.35,
  /**
   * 짝수 인덱스(0,2,…) 회전 부호. 인접 판은 반대 부호.
   * 화면에서 방향이 반대로 보이면 ± 바꿔 보세요.
   */
  finaleSpinnerClockwiseSign: -1,
  finaleSpinnerThickness: 21,
  /** 줄 전체 가로 보정 — 균등 간격 유지 위해 보통 0 */
  finaleSpinnerOffsetX: 0,
  finaleSpinnerOffsetY: -100,
};

/** 선두 그룹(1~3위) 프레이밍 + 부드러운 줌 */
export const CAMERA = {
  padding: { x: 88, y: 145 },
  /** bounds 보간 계수 (높을수록 빠르게 반응) */
  smooth: 0.22,
};

/** 충돌 파티클 */
export const PARTICLES = {
  maxCount: 220,
  burstMin: 6,
  burstMax: 12,
  lifeDecay: 0.035,
  gravity: 0.06,
};

/** GAME START 직후 이름만 바꿔 보여 줌 + 물리 정지. 간격은 초반 짧고 서서히 길어져 후반은 gapMax에 가깝게 */
export const START_MIX = {
  durationMs: 4000,
  /** 첫 구간 이름 바뀜 간격 하한(ms) — 빠르게 섞임 */
  gapMinMs: 48,
  /** 후반 이름 바뀜 간격 상한(ms) — 마지막 부근은 이 값에 가깝게 (예: 1초) */
  gapMaxMs: 1000,
  /** 진행도 대비 간격 증가 곡률 (클수록 초반만 빠르게) */
  gapEasePower: 1.72,
};

/** 결승선·피날레 */
export const FINISH = {
  /** 결승선 y (월드, 아래로 증가) — 지면 직전 */
  lineOffsetFromBottom: 95,
  /** 결승선/프리결승선 가로 길이 배율 */
  widthMultiplier: 4,
  /** 결승선보다 위(선두가 먼저 통과) — 50~100px */
  preLineGap: 76,
  freezeMs: 1000,
  /** 1등 확정 후 TOP10 순차 공개 — 첫 줄 나오기 전 대기(ms) */
  rankRevealStartDelayMs: 450,
  /** 1위→2위→… 줄마다 간격(ms), 슬로우 느낌 */
  rankRevealRowDelayMs: 920,
  /** 클로즈업 시 lookAt 패딩 */
  freezeCameraPadding: { x: 32, y: 46 },
};

export const FINALE = {
  confettiCount: 520,
  confettiDuration: 4200,
};

export const THEME = {
  bgDeep: '#050508',
  bgMid: '#0a0c12',
  neonCyan: '#2fffd2',
  neonMagenta: '#ff3cac',
  neonAmber: '#ffc93c',
  neonTrack: '#00e5a8',
  glassHighlight: 'rgba(255, 255, 255, 0.14)',
  glassBorder: 'rgba(255, 255, 255, 0.12)',
};

export const PALETTE = [
  '#2fffd2', '#ff3cac', '#ffc93c', '#7c5cff', '#ff6b4a', '#00f5d4', '#f15bb5',
  '#fee440', '#00bbf9', '#f15bb5', '#9b5de5', '#00f593', '#ff006e', '#8ac926',
  '#ffbe0b', '#3a86ff', '#fb5607', '#ff006e', '#8338ec', '#3a86ff', '#06ffa5',
  '#ff477e', '#0affed', '#ffd23f', '#540d6e', '#ee4266', '#0d3b66', '#faf0ca',
  '#f4d35e', '#ee964b', '#f95738', '#c1fba4', '#47cf73', '#47b8e0', '#ff6f91',
  '#ffc75f', '#ff9671', '#f9f871', '#845ec2', '#d65db1', '#ff6f91', '#ff9671',
  '#ffc75f', '#f9f871', '#00c9a7', '#4d8076', '#00bbf9', '#9b5de5', '#f15bb5',
  '#fee440', '#00f5d4', '#9a031e', '#5f0f40', '#0f4c5c', '#bfb051', '#e36414',
  '#5c4d7d', '#8d99ae', '#2b2d42', '#ef233c', '#d90429', '#8ecae6', '#219ebc',
  '#023047', '#ffb703', '#fb8500', '#606c38', '#283618', '#dda15e', '#bc6c25',
  '#003049', '#d62828', '#f77f00', '#fcbf49', '#eae2b7', '#2d6a4f', '#40916c',
  '#52b788', '#74c69d', '#95d5b2', '#b7e4c7', '#d8f3dc',
];
