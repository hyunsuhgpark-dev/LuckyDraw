/**
 * 선두 그룹(1~3위) 프레이밍 + 줌 보간
 */
import { CAMERA } from './config.js';

export function getTop3(marbleBodies) {
  return [...marbleBodies].sort((a, b) => b.position.y - a.position.y).slice(0, 3);
}

/**
 * 1~3위가 함께 보이도록 lookAt 후 bounds를 부드럽게 보간합니다.
 * @param {Matter.Render} render
 * @param {Matter.Body[]} marbleBodies
 * @param {typeof Matter} Matter
 */
export function applyCameraFollowTop3(render, marbleBodies, Matter) {
  if (!marbleBodies.length) return;

  const top3 = getTop3(marbleBodies);
  const prev = {
    min: { x: render.bounds.min.x, y: render.bounds.min.y },
    max: { x: render.bounds.max.x, y: render.bounds.max.y },
  };

  Matter.Render.lookAt(render, top3, CAMERA.padding, true);

  const a = CAMERA.smooth;
  const tx = render.bounds.min.x;
  const ty = render.bounds.min.y;
  const tw = render.bounds.max.x;
  const th = render.bounds.max.y;

  render.bounds.min.x = prev.min.x + (tx - prev.min.x) * a;
  render.bounds.min.y = prev.min.y + (ty - prev.min.y) * a;
  render.bounds.max.x = prev.max.x + (tw - prev.max.x) * a;
  render.bounds.max.y = prev.max.y + (th - prev.max.y) * a;
}
