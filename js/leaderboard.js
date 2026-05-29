/**
 * TOP10 DOM 갱신 + 순위 변동 시 FLIP 스타일 이동
 */

export const LEADERBOARD_ROWS = 10;

/**
 * @param {HTMLElement} listEl
 * @param {(Matter.Body|null|undefined)[]} sortedTop10 길이 ≤10, 빈 슬롯은 null/undefined
 * @param {{ getColor: (m: Matter.Body) => string }} theme
 * @param {boolean} orderChanged
 * @param {{ revealSlow?: boolean }} [opts]
 */
export function updateLeaderboardAnimated(listEl, sortedTop10, theme, orderChanged, opts = {}) {
  const items = Array.from(listEl.querySelectorAll('.leaderboard__item'));
  if (items.length !== LEADERBOARD_ROWS) return;

  const revealSlow = opts.revealSlow === true;
  const firstRects = orderChanged ? items.map((el) => el.getBoundingClientRect()) : null;

  for (let i = 0; i < LEADERBOARD_ROWS; i += 1) {
    const row = items[i];
    const nameEl = row.querySelector('.leaderboard__name');
    const dot = row.querySelector('.leaderboard__dot');
    const m = sortedTop10[i];
    if (!m || !m.participant) {
      nameEl.textContent = '—';
      nameEl.classList.add('leaderboard__placeholder');
      nameEl.removeAttribute('data-slot-name');
      nameEl.classList.remove('leaderboard__name--slow');
      dot.style.background = 'currentColor';
      dot.style.color = '';
      continue;
    }
    const nextName = m.participant.name;
    if (nameEl.dataset.slotName !== nextName) {
      nameEl.dataset.slotName = nextName;
      nameEl.classList.remove('leaderboard__name--tick');
      nameEl.classList.remove('leaderboard__name--slow');
      void nameEl.offsetWidth;
      nameEl.classList.add('leaderboard__name--tick');
      if (revealSlow) nameEl.classList.add('leaderboard__name--slow');
    }
    nameEl.textContent = nextName;
    nameEl.classList.remove('leaderboard__placeholder');
    const col = theme.getColor(m);
    dot.style.background = col;
    dot.style.color = col;
  }

  if (!orderChanged || !firstRects) return;

  requestAnimationFrame(() => {
    const lastRects = items.map((el) => el.getBoundingClientRect());
    items.forEach((el, i) => {
      const dy = firstRects[i].top - lastRects[i].top;
      if (Math.abs(dy) < 0.5) return;
      el.style.transition = 'none';
      el.style.transform = `translateY(${dy}px)`;
      requestAnimationFrame(() => {
        el.style.transition = 'transform 0.38s cubic-bezier(0.22, 1, 0.36, 1)';
        el.style.transform = 'translateY(0)';
      });
    });
  });
}
