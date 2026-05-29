# 지그재그 마블 서바이벌 레이스 — 최종 설계

> 60~70명 CSV 업로드 → Matter.js 구슬 생성 → S자 지그재그 레이스 → 1등 추적 카메라·결승 정지·폭죽 피날레

---

## 1. 파일 구조

```
e:\LD\
  index.html            # Matter.js CDN, Canvas, DOM 오버레이, 파일 입력 UI
  css/
    style.css           # 캔버스 풀스크린, 오버레이(순위표·우승 배너) 스타일
  js/
    config.js           # 상수: 캔버스 크기, 중력, 트랙 치수, 색상 팔레트(70색), 사운드 URL
    main.js             # 진입점: CSV → 구슬 생성 → 게임 루프 시작/리셋
    csv.js              # FileReader + 파싱 → [{name, color?}] 배열 반환
    physics.js          # Engine·Runner 생성/해제, afterUpdate 이벤트 허브
    track.js            # S자 벽·경사로·병목·결승 센서 조립
    marbles.js          # 참가자 배열 → Body 스폰, 라벨 매핑, 초기 위치 분산
    obstacles.js        # 회전 막대(Constraint), 범퍼(restitution), 병목 벽
    camera.js           # 1등 추적 lerp + 결승 클로즈업 줌
    ranking.js          # 진행도 계산, TOP 3 DOM 업데이트
    finale.js           # 결승 센서 → 1초 정지, 골인 판정, 폭죽 파티클
    audio.js            # 팡파레·골인 사운드 (Web Audio / HTMLAudio)
  assets/
    fanfare.mp3         # 우승 효과음
  sample.csv            # 테스트용 명단 (이름 열만 있는 최소 CSV)
```

### 파일간 의존 흐름

```mermaid
flowchart TD
  CSV[csv.js] -->|participants| Main[main.js]
  Main --> Physics[physics.js]
  Main --> Track[track.js]
  Main --> Marbles[marbles.js]
  Main --> Obstacles[obstacles.js]
  Physics --> Camera[camera.js]
  Physics --> Ranking[ranking.js]
  Physics --> Finale[finale.js]
  Finale --> Audio[audio.js]
```

---

## 2. 단계별 개발 로드맵

### Phase 1 — 기반 세팅

- `index.html`에 Matter.js CDN(`matter-js@0.20`), Canvas, "CSV 업로드" 버튼 배치
- `config.js`에 월드 폭·높이(예: 1200 x 6000), 중력(y: 1), 구슬 반지름(10~12px) 등 상수 정의
- `main.js`에서 `Engine` + `Render` + `Runner` (필요 시 `physics.js`로 분리) 연결

#### Phase 1a — 지그재그로 구슬이 지날 **큰 길(통로)** 먼저

- `track.js`: S자 램프(드레인 간격 포함), 좌·우 끝 벽, 바닥. `getTrackLayout()`로 층 수·스텝 길이 확보
- 통로 형태만 볼 때는 `config.js`의 `BUILD.pathOnly: true`로 **장애물 없이** 램프·벽만 올릴 수 있음

#### Phase 1b — 그 **안을 장애물로** 채움

- `obstacles.js`: 층마다 스피너, Quincunx(삼각 격자) 핀, 벽면 반원 범퍼 등. 레이아웃은 `track.getTrackLayout`과 `TRACK.pegGridYOffset` 등에 맞춤

### Phase 2 — CSV 파싱 및 구슬 생성

- `csv.js` 구현 (아래 기술 설명 참조)
- `marbles.js`에서 파싱 결과를 받아 구슬 Body 70개 생성, 스폰 위치 분산(아래 참조)

### Phase 3 — 결승·S자/장애물 **튜닝** (1a/1b 이후)

- `finish.js`: 프리·결승 센서, `FINISH` 상수
- 경사·너비·핀 밀도는 `config.js`의 `TRACK` / `OBSTACLE`로 조절

### Phase 4 — 카메라 + 순위표

- `camera.js`: 1등 추적 lerp + Canvas translate/scale (아래 기술 설명 참조)
- `ranking.js`: 매 프레임 구슬 y값 정렬 → DOM 순위표 갱신

### Phase 5 — 피날레 연출

- `finale.js`: 결승 직전 센서 + `Runner.stop` 1초 + 카메라 줌인, 골인 → 폭죽 + 우승자 배너
- `audio.js`: 팡파레 재생

### Phase 6 — 최적화 및 폴리싱

- 저사양 대응: DPR 제한, 커스텀 렌더, 물리 반복 횟수 조절
- 구슬 라벨 가독성, 색상 대비, 리셋/재시작 기능

---

## 3. 기술 상세: CSV 파싱 및 구슬 생성

### CSV 형식 예시 (`sample.csv`)

```csv
이름
김민수
이서연
박지훈
...
```

또는 `이름,색상` 두 열도 지원 가능.

### csv.js 핵심 로직

```javascript
// <input type="file" id="csvInput" accept=".csv">
function parseCSV(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const lines = e.target.result
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(Boolean);

      const header = lines[0].split(',');
      const nameIdx = 0;
      const colorIdx = header.length > 1 ? 1 : -1;

      const participants = lines.slice(1).map((line, i) => {
        const cols = line.split(',');
        return {
          name: cols[nameIdx].trim(),
          color: colorIdx >= 0
            ? cols[colorIdx].trim()
            : PALETTE[i % PALETTE.length],   // config.js의 70색 팔레트
        };
      });
      resolve(participants);
    };
    reader.readAsText(file, 'UTF-8');
  });
}
```

- `FileReader`로 클라이언트 사이드 파싱 (서버 불필요)
- BOM 제거·빈 행 필터 포함
- 색상 미지정 시 70색 팔레트에서 순환 할당

### marbles.js — 구슬 스폰

```javascript
function spawnMarbles(participants, world) {
  const startX = TRACK_LEFT + 50;
  const startY = 50;
  const cols = 10;  // 한 줄에 10개씩

  return participants.map((p, i) => {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const body = Bodies.circle(
      startX + col * 28,            // 좌우 간격
      startY + row * 28,            // 상하 간격 (스타트 영역에 밀집)
      MARBLE_RADIUS,
      {
        restitution: 0.5,
        friction: 0.05,
        density: 0.001,
        label: p.name,
        render: { fillStyle: p.color },
      }
    );
    body._participant = p;          // 커스텀 필드
    return body;
  });
}
```

스타트 영역에 10열 x 7행으로 밀집 배치하고, 게이트가 열리면 "우르르 쏟아지는" 시각적 재미를 연출합니다. 게이트는 얇은 정적 Body로 만들고 `Composite.remove`로 제거합니다.

---

## 4. 기술 상세: 1등 추적 카메라

### 선두 판정

```javascript
function getLeader(marbleBodies) {
  let leader = marbleBodies[0];
  for (let i = 1; i < marbleBodies.length; i++) {
    if (marbleBodies[i].position.y > leader.position.y) {
      leader = marbleBodies[i];
    }
  }
  return leader;
}
```

Canvas 좌표계에서 아래쪽이 y 증가이므로 **y가 가장 큰 구슬 = 선두**.

### 카메라 상태 및 부드러운 추적

```javascript
const cam = { x: 0, y: 0, zoom: 1, targetZoom: 1 };
const SMOOTH = 0.08;        // 낮을수록 부드럽게

function updateCamera(leader) {
  cam.x += (leader.position.x - cam.x) * SMOOTH;
  cam.y += (leader.position.y - cam.y) * SMOOTH;
  cam.zoom += (cam.targetZoom - cam.zoom) * SMOOTH;
}
```

### Canvas 렌더링 적용

```javascript
function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();

  // 카메라 변환: 화면 중심 → 줌 → 월드 이동
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  drawTrack();          // 벽·경사로
  drawObstacles();      // 장애물
  drawMarbles();        // 구슬 + 이름 라벨

  ctx.restore();

  drawRankingUI();      // 변환 밖 → 화면 고정 위치
}
```

```mermaid
flowchart LR
  AfterUpdate[afterUpdate] --> GetLeader[getLeader]
  GetLeader --> UpdateCam[updateCamera_lerp]
  UpdateCam --> Render[ctx_translate_scale]
  Render --> Fixed[drawRankingUI_fixed]
```

### 결승 직전 클로즈업

`finale.js`에서 정지 트리거 시 `cam.targetZoom = 1.8`로 줌인하고, 정지 해제 후 `cam.targetZoom = 1.0`으로 복귀하면 자연스럽게 보간됩니다.

---

## 5. 기술 상세: 결승선 직전 1초 정지

```mermaid
sequenceDiagram
  participant Sensor as FinishSensor
  participant Engine as Matter_Runner
  participant Cam as Camera
  participant FX as Effects

  Sensor->>Engine: collisionStart (leader hits sensor)
  Engine->>Engine: Runner.stop(runner)
  Engine->>Cam: targetZoom = 1.8 (close-up)
  Note over Engine: 1초 대기
  Engine->>Engine: Runner.start(runner, engine)
  Engine->>Cam: targetZoom = 1.0
  Engine->>FX: 골인 판정 → 폭죽 + 팡파레
```

### 핵심 코드

```javascript
let finaleTriggered = false;

Events.on(engine, 'collisionStart', (e) => {
  if (finaleTriggered) return;

  for (const pair of e.pairs) {
    const isFinishSensor =
      pair.bodyA.label === 'finishSensor' ||
      pair.bodyB.label === 'finishSensor';

    if (!isFinishSensor) continue;

    const marble = pair.bodyA.label === 'finishSensor'
      ? pair.bodyB : pair.bodyA;
    const leader = getLeader(marbleBodies);

    if (marble.id !== leader.id) continue;

    finaleTriggered = true;
    Runner.stop(runner);
    cam.targetZoom = 1.8;           // 클로즈업

    setTimeout(() => {
      Runner.start(runner, engine);
      cam.targetZoom = 1.0;
    }, 1000);
  }
});
```

결승선 센서는 실제 결승선보다 약간 위(50~100px)에 `isSensor: true`인 정적 Body를 가로로 배치합니다. 센서를 통과해도 물리적 충돌은 없으므로 구슬 궤적에 영향을 주지 않습니다.

---

## 6. 70개 구슬 최적화 (i7-2600 대응)

- **캔버스 해상도:** `devicePixelRatio`를 **1**로 고정, 내부 해상도 1280x720
- **커스텀 렌더:** Matter.js 기본 `Render` 사용하지 않고 `ctx.arc` + `ctx.fillText`만으로 직접 그림
- **물리 파라미터:** `positionIterations: 4`, `velocityIterations: 3` (기본 6/4보다 낮춰 테스트)
- **장애물 형태:** 다각형 대신 원·직사각형만 사용
- **프레임 제어:** `Runner`의 `delta`를 16.67ms(60fps) 고정, 실제 프레임이 밀리면 프레임 스킵
- **구슬 크기:** 반지름 10~12px로 작게 유지하여 충돌 계산 최소화

이 설정이면 70개 구슬 + 20~30개 장애물을 i7-2600에서 충분히 60fps 유지 가능합니다.
