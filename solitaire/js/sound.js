/* Звуки синтезируются на лету: шорох картона и щипок струны. */
(function () {
  'use strict';
  let ctx, out, noise, last = 0;
  // Пентатоника: по ступени на каждое достоинство карты.
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28];

  const Sound = {
    on: true,
    // Браузер разрешает звук только после касания.
    unlock() {
      if (!this.on || ctx) { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return;
      ctx = new A();
      out = ctx.createGain();
      out.gain.value = 0.5;
      out.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    },
    paper(freq, gain, len, delay = 0) {
      if (!this.on || !ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noise;
      f.type = 'bandpass';
      f.frequency.setValueAtTime(freq * (0.9 + Math.random() * 0.2), t);
      f.frequency.exponentialRampToValueAtTime(freq * 0.45, t + len);
      f.Q.value = 0.8;
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + len);
      s.connect(f).connect(g).connect(out);
      s.start(t, Math.random() * 0.08, len + 0.02);
    },
    pluck(step, gain = 0.2, delay = 0) {
      if (!this.on || !ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime + delay, f = 293.66 * 2 ** (SCALE[step % 13] / 12);
      for (const [k, type, v] of [[1, 'triangle', 1], [2.005, 'sine', 0.35]]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type;
        o.frequency.value = f * k;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(gain * v, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5 / k);
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + 0.55);
      }
    },
    lift() { this.paper(2600, 0.16, 0.05); },
    // Во время раздачи карт много, поэтому щелчки прорежены.
    slap() {
      const now = performance.now();
      if (now - last < 26) return;
      last = now;
      this.paper(1500, 0.34, 0.07);
    },
    no() { this.paper(420, 0.4, 0.09); this.paper(380, 0.3, 0.09, 0.09); },
    win() { [0, 2, 4, 5, 7, 9, 10, 12].forEach((s, i) => this.pluck(s, 0.24, i * 0.11)); },
  };
  window.Sound = Sound;
})();
