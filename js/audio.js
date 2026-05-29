/**
 * 팡파레 — Web Audio (파일 없이 동작)
 */

export function playFanfare() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;

  const ctx = new AC();
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.value = 0.22;
  master.connect(ctx.destination);

  const freqs = [523.25, 659.25, 783.99, 1046.5];
  freqs.forEach((f, i) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    g.gain.setValueAtTime(0, now + i * 0.09);
    g.gain.linearRampToValueAtTime(0.35, now + i * 0.09 + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.55);
    o.connect(g);
    g.connect(master);
    o.start(now + i * 0.09);
    o.stop(now + i * 0.09 + 0.6);
  });

  const noise = ctx.createBufferSource();
  const nBuf = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
  const d = nBuf.getChannelData(0);
  for (let i = 0; i < d.length; i += 1) d[i] = (Math.random() * 2 - 1) * 0.15;
  noise.buffer = nBuf;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.08, now + 0.35);
  ng.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
  noise.connect(ng);
  ng.connect(master);
  noise.start(now + 0.35);
  noise.stop(now + 0.7);

  setTimeout(() => {
    try {
      ctx.close();
    } catch (_) {
      /* ignore */
    }
  }, 2500);
}
