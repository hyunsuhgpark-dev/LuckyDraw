/**
 * 결승 직전 센서 + 결승선 센서 (트랙 맨 아래)
 */
import { FINISH } from './config.js';

/**
 * @param {number} worldW
 * @param {number} worldH
 * @param {typeof Matter} Matter
 */
export function buildFinishBodies(worldW, worldH, Matter) {
  const { Bodies } = Matter;

  const finishLineY = worldH - FINISH.lineOffsetFromBottom;
  const preFinishY = finishLineY - FINISH.preLineGap;

  const w = worldW * 0.92 * (FINISH.widthMultiplier ?? 1);
  const thick = 80;

  const preFinishSensor = Bodies.rectangle(worldW * 0.5, preFinishY, w, thick, {
    isStatic: true,
    isSensor: true,
    label: 'preFinishSensor',
    render: { visible: false },
  });

  const finishLineSensor = Bodies.rectangle(worldW * 0.5, finishLineY, w * 0.96, thick, {
    isStatic: true,
    isSensor: true,
    label: 'finishLineSensor',
    render: { visible: false },
  });

  return {
    bodies: [preFinishSensor, finishLineSensor],
    finishLineY,
    preFinishY,
  };
}
