/* Стол на canvas: раскладка по экрану, пружинная физика карт, эффекты.
   Правил не знает: получает готовую позицию и ведёт каждую карту к её месту. */
(function () {
  'use strict';
  const R = window.Rules, C = window.Cards;
  const CLOTHS = {
    marena: { name: 'Марена', a: '#a8324a', b: '#6a1528', band: '#4d0d1c', motif: '#a8324a', bar: '#34080f', key: '#5d1424' },
    indigo: { name: 'Индиго', a: '#33568f', b: '#182c55', band: '#101f40', motif: '#33568f', bar: '#0b1530', key: '#1d3361' },
    camel: { name: 'Верблюжья', a: '#c0925f', b: '#875a33', band: '#5a371c', motif: '#b98552', bar: '#3a2111', key: '#6b4526' },
    polyn: { name: 'Полынь', a: '#6c8d79', b: '#33513f', band: '#22392b', motif: '#5c7f69', bar: '#15261c', key: '#2f4a3a' },
  };
  const GLOW = '#4fe0d2', TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

  class Table {
    constructor(canvas) {
      this.cv = canvas;
      this.c = canvas.getContext('2d');
      this.opt = { cloth: 'marena', back: 'kol', russian: false, four: false };
      this.cards = [];
      this.parts = [];
      this.fx = null;
      this.ghostFx = null;
      this.held = null;
      this.focus = null;
      this.hover = -1;
      this.mark = -1;
      this.seq = 0;
      Object.assign(this, { W: 800, H: 600, dpr: 1 });
      this.idle = [];
      this.on = { land() {}, launch() {} };
      this.calm = matchMedia('(prefers-reduced-motion: reduce)');
      this.frame = this.frame.bind(this);
    }

    // ---------- размеры и фон ----------
    resize() {
      const r = this.cv.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      if (r.width !== this.W || r.height !== this.H || dpr !== this.dpr) {
        Object.assign(this, { W: r.width, H: r.height, dpr });
        this.cv.width = Math.round(r.width * dpr);
        this.cv.height = Math.round(r.height * dpr);
        this.stopParty();
      }
      if (this.s) this.refresh();
    }

    setOptions(o) {
      Object.assign(this.opt, o);
      this.skin = null;
      if (!this.s) return;
      // Места карт не меняются, поэтому летящие карты не трогаем.
      this.measure();
      this.paintBackground();
      this.wake();
    }

    refresh() {
      this.measure();
      this.paintBackground();
      this.assign(this.s);
      for (const k of this.cards) if (!k.drag && !(k.wait > 0)) this.snap(k);
      this.wake();
    }

    measure() {
      const { W, H, s } = this, G = R.GAMES[s.g];
      const n = { klondike: 7, freecell: 8, spider: 10 }[s.g];
      const small = W < 640;
      this.band = H < 440 ? 0 : W >= 900 ? 44 : 26;
      const side = W >= 900 ? this.band + 20 : small ? 6 : 20;
      const minGap = small ? (n === 10 ? 2 : 4) : 10;
      const byW = (W - side * 2 - (n - 1) * minGap) / n;
      const cw = Math.floor(Math.max(24, Math.min(byW, (H - this.band) * 0.262 / 1.4, 136)));
      const ch = Math.round(cw * 1.4);
      const gap = Math.min((W - side * 2 - n * cw) / (n - 1), cw * 0.42);
      const left = (W - n * cw - (n - 1) * gap) / 2;
      const top = small ? 10 : Math.min(26, H * 0.035);
      const x = i => Math.round(left + i * (cw + gap));
      const yCol = Math.round(top + ch + (small ? 14 : Math.min(28, H * 0.04)));
      this.compact = cw < 66;
      const tall = this.compact && H > W * 1.2;
      this.fan = { down: ch * (tall ? 0.15 : this.compact ? 0.1 : 0.085), up: ch * (tall ? 0.36 : this.compact ? 0.3 : 0.215) };
      Object.assign(this, { cw, ch, gap, yCol, bottom: H - this.band - (small ? 6 : 14) });
      this.piles = G.types.map((t, i) => {
        const at = (col, y) => ({ t, x: x(col), y: Math.round(y) });
        if (t === 'col') return at(i - G.cols[0], yCol);
        if (t === 'home') return at(n - G.homes.length + i - G.homes[0], top);
        return at(i, top);
      });
      const key = [cw, this.dpr, H < W, JSON.stringify(this.opt)].join();
      if (this.skin !== key) {
        this.skin = key;
        this.art = C.build(Math.round(cw * this.dpr), Math.round(ch * this.dpr), { ...this.opt, compact: this.compact, low: H < W });
      }
    }

    paintBackground() {
      const { W, H, dpr, band } = this, k = CLOTHS[this.opt.cloth];
      const bg = C.canvas(this.cv.width, this.cv.height), c = bg.getContext('2d');
      c.scale(dpr, dpr);
      const g = c.createRadialGradient(W * 0.38, H * 0.2, 0, W * 0.5, H * 0.5, Math.hypot(W, H) * 0.62);
      g.addColorStop(0, k.a);
      g.addColorStop(1, k.b);
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);

      // Медальон в центре стола, тон в тон.
      const cx = W / 2, cy = this.yCol + (H - band - this.yCol) * 0.52, m = Math.min(W * 0.42, (H - this.yCol) * 0.5);
      c.save();
      c.globalAlpha = 0.17;
      c.translate(cx, cy);
      C.shape(c, `M0 ${-m}L${m} 0L0 ${m}L${-m} 0Z`, k.band);
      C.shape(c, `M0 ${-m * 0.8}L${m * 0.8} 0L0 ${m * 0.8}L${-m * 0.8} 0Z`, k.a);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        C.horn(c, Math.sin(a) * m * 0.36, -Math.cos(a) * m * 0.36, m * 0.52, a, k.band, 14);
        C.horn(c, Math.sin(a + TAU / 8) * m * 1.02, -Math.cos(a + TAU / 8) * m * 1.02, m * 0.42, a + TAU / 8, k.band, 14);
      }
      c.restore();

      if (band) this.paintBand(c, k);
      c.fillStyle = c.createPattern(felt(), 'repeat');
      c.fillRect(0, 0, W, H);
      this.paintSlots(c);
      this.bg = bg;
    }

    paintBand(c, k) {
      const { W, H, band } = this, full = W >= 900;
      const edge = (len, put) => {
        const n = Math.max(1, Math.round(len / (band * 1.02))), u = len / n;
        for (let i = 0; i < n; i++) {
          c.save();
          put((i + 0.5) * u);
          C.horn(c, 0, 0, band * 0.78, i & 1 ? Math.PI : 0, k.motif, 15);
          C.shape(c, `M${u / 2} ${-band * 0.2}L${u / 2 + band * 0.12} 0L${u / 2} ${band * 0.2}L${u / 2 - band * 0.12} 0Z`, '#f1e4cf');
          c.restore();
        }
      };
      c.fillStyle = k.band;
      c.fillRect(0, H - band, W, band);
      if (full) { c.fillRect(0, 0, band, H); c.fillRect(W - band, 0, band, H); }
      const inset = full ? band : 0;
      edge(W - inset * 2, t => c.translate(inset + t, H - band / 2));
      if (full) {
        edge(H - band, t => { c.translate(band / 2, H - band - t); c.rotate(Math.PI / 2); });
        edge(H - band, t => { c.translate(W - band / 2, H - band - t); c.rotate(-Math.PI / 2); });
        for (const x of [band / 2, W - band / 2]) for (const a of [0, 1, 2, 3]) {
          const r = (a * Math.PI) / 2 + Math.PI / 4;
          C.horn(c, x + Math.sin(r) * band * 0.2, H - band / 2 - Math.cos(r) * band * 0.2, band * 0.4, r, '#f1e4cf', 15);
        }
      }
      // Шов по краю каймы.
      c.save();
      c.strokeStyle = 'rgba(246,232,208,.55)';
      c.lineWidth = 1.6;
      c.setLineDash([7, 5]);
      c.beginPath();
      if (full) { c.moveTo(band + 5, 0); c.lineTo(band + 5, H - band - 5); c.lineTo(W - band - 5, H - band - 5); c.lineTo(W - band - 5, 0); }
      else { c.moveTo(0, H - band - 5); c.lineTo(W, H - band - 5); }
      c.stroke();
      c.restore();
    }

    paintSlots(c) {
      const { cw, ch, s } = this;
      for (const [i, p] of this.piles.entries()) {
        if (p.t === 'waste') continue;
        c.save();
        c.translate(p.x, p.y);
        c.beginPath();
        c.roundRect(1, 1, cw - 2, ch - 2, cw * 0.07);
        c.fillStyle = 'rgba(20,0,6,.17)';
        c.fill();
        c.strokeStyle = 'rgba(246,232,208,.42)';
        c.lineWidth = 1.4;
        c.setLineDash([5, 4]);
        c.stroke();
        c.setLineDash([]);
        const ink = 'rgba(246,232,208,.3)';
        if (p.t === 'home' && s.g !== 'spider') C.pip(c, i - R.GAMES[s.g].homes[0], cw / 2, ch / 2, cw * 0.5, ink);
        else if (p.t === 'home') C.horn(c, cw / 2, ch / 2, cw * 0.5, 0, ink, 11);
        else if (p.t === 'stock' && s.g === 'klondike') {
          c.strokeStyle = ink;
          c.lineWidth = cw * 0.07;
          c.lineCap = 'round';
          c.beginPath();
          c.arc(cw / 2, ch / 2, cw * 0.2, -0.9, TAU - 1.7);
          c.stroke();
          C.shape(c, `M${cw * 0.49} ${ch / 2 - cw * 0.33}L${cw * 0.49} ${ch / 2 - cw * 0.07}L${cw * 0.68} ${ch / 2 - cw * 0.2}Z`, ink);
        }
        c.restore();
      }
    }

    // ---------- места карт ----------
    steps(pile) {
      const a = this.s.p[pile], { ch, fan: { down, up } } = this;
      const shut = a.reduce((k, id) => k + !this.s.up[id], 0);
      const need = down * shut + up * Math.max(0, a.length - shut - 1);
      const k = Math.min(1, (this.bottom - this.yCol - ch) / Math.max(1, need));
      return { down: down * k, up: up * k };
    }

    assign(s) {
      this.s = s;
      const { cw } = this;
      s.p.forEach((a, pi) => {
        const p = this.piles[pi], st = p.t === 'col' ? this.steps(pi) : null;
        let y = p.y;
        a.forEach((id, i) => {
          const k = this.cards[id];
          let x = p.x;
          if (p.t === 'waste') x += Math.max(0, i - Math.max(0, a.length - (s.mode === 3 ? 3 : 1))) * cw * (this.compact ? 0.36 : 0.27);
          else if (p.t === 'stock' && s.g === 'spider') x += Math.floor(i / 10) * cw * 0.09;
          else if (p.t === 'stock') x -= Math.floor(i / 5) * 0.8;
          k.nx = x;
          k.ny = p.t === 'stock' && s.g !== 'spider' ? p.y - Math.floor(i / 5) * 0.8 : y;
          k.nf = s.up[id] ? 1 : 0;
          k.pile = pi;
          k.idx = i;
          k.nord = pi * 200 + (p.t === 'home' && s.g === 'spider' ? 100 - i : i);
          if (st) y += s.up[id] ? st.up : st.down;
        });
      });
    }

    slot(pile) {
      const a = this.s.p[pile], p = this.piles[pile];
      if (p.t !== 'col' || !a.length) return { x: p.x, y: p.y };
      const top = this.cards[R.last(a)];
      return { x: p.x, y: Math.min(top.ny + this.steps(pile).up, this.bottom - this.ch) };
    }

    snap(k) {
      Object.assign(k, { x: k.nx, y: k.ny, tx: k.nx, ty: k.ny, a: k.nf, tf: k.nf, ord: k.nord, vx: 0, vy: 0, r: 0, vr: 0, va: 0, lift: 0, vl: 0, wait: 0, fly: false });
    }

    launch(k) {
      Object.assign(k, { wait: 0, tx: k.nx, ty: k.ny, tf: k.nf, ord: k.nord });
      if (k.go) { k.go = false; k.fly = true; k.seq = ++this.seq; this.on.launch(this.piles[k.pile].t, k); }
    }

    // Новая позиция. delays: Map(id карты → задержка старта в секундах).
    update(s, delays = new Map()) {
      this.ghostFx = null;
      const old = this.cards.map(k => k.pile);
      this.assign(s);
      const moved = this.cards.filter(k => k.pile !== old[k.id]);
      const spider = s.g === 'spider';
      const wait = k => {
        if (delays.has(k.id)) return delays.get(k.id);
        const from = this.piles[old[k.id]].t, to = this.piles[k.pile].t;
        if (from === 'stock' && to === 'col') return (k.pile - R.GAMES.spider.cols[0]) * 0.05;
        if (from === 'stock' && to === 'waste') return Math.max(0, k.idx - s.p[1].length + s.mode) * 0.08;
        if (from === 'waste' && to === 'stock') return k.idx * 0.008;
        if (spider && to === 'home') return 0.32 + (12 - k.idx) * 0.045;
        return moved.filter(m => m.pile === k.pile && m.idx < k.idx).length * 0.018;
      };
      const longest = Math.max(0, ...[...delays.values()]);
      for (const k of this.cards) {
        const go = k.pile !== old[k.id], drag = k.drag;
        k.drag = false;
        if (!go && !drag && k.nx === k.tx && k.ny === k.ty && k.nf === k.tf && !(k.wait > 0)) { k.ord = k.nord; continue; }
        k.go = go || drag;
        k.wait = go ? wait(k) : k.nf !== k.tf ? 0.13 + longest : 0;
        if (this.calm.matches) { k.go = false; this.snap(k); } else if (k.wait <= 0) this.launch(k);
      }
      this.held = null;
      this.mark = -1;
      this.wake();
    }

    // Раздача: собрать старые карты в колоду, затем разложить новые.
    deal(s, done = () => {}) {
      clearTimeout(this.timer);
      this.stopParty();
      this.busy = true;
      this.held = this.ghostFx = this.focus = null;
      this.parts = [];
      const had = this.cards.length > 0 && this.piles && !this.calm.matches;
      const lay = () => {
        this.s = s;
        this.measure();
        this.paintBackground();
        const pack = this.pack();
        this.cards = s.up.map((_, id) => ({ id, x: pack.x, y: pack.y, tx: pack.x, ty: pack.y, a: 0, tf: 0, ord: id, vx: 0, vy: 0, r: 0, vr: 0, va: 0, lift: 0, vl: 0, wait: 0, fly: false, seq: 0 }));
        this.assign(s);
        const line = this.cards.filter(k => this.piles[k.pile].t === 'col').sort((a, b) => a.idx - b.idx || a.pile - b.pile);
        const gap = Math.min(0.032, 1.1 / line.length);
        for (const k of this.cards) {
          const i = line.indexOf(k);
          k.go = true;
          k.wait = 0.05 + (i < 0 ? 0 : i * gap);
          if (i < 0) { k.ord = k.nord - 1e4; k.go = k.pile !== 0; }
          else k.ord = 5000 - i;
          if (this.calm.matches) { k.go = false; this.snap(k); }
        }
        this.busy = false;
        this.wake();
        done();
      };
      if (!had) return lay();
      const pack = this.pack();
      for (const k of this.cards) {
        Object.assign(k, { nx: pack.x, ny: pack.y, nf: 0, nord: k.id, drag: false, go: true, wait: Math.random() * 0.14 });
      }
      this.wake();
      this.timer = setTimeout(lay, 430);
    }

    pack() {
      const st = this.piles.find(p => p.t === 'stock');
      return st ? { x: st.x, y: st.y } : { x: (this.W - this.cw) / 2, y: this.H + 20 };
    }

    // ---------- касания ----------
    hit(x, y) {
      const { cw, ch } = this;
      for (let pi = this.piles.length - 1; pi >= 0; pi--) {
        const p = this.piles[pi], a = this.s.p[pi];
        for (let i = a.length - 1; i >= Math.max(0, p.t === 'col' ? 0 : a.length - 1); i--) {
          const k = this.cards[a[i]];
          if (x >= k.nx - 2 && x < k.nx + cw + 2 && y >= k.ny && y < k.ny + ch) return { pile: pi, idx: i, id: a[i] };
        }
        if (!a.length && x >= p.x && x < p.x + cw && y >= p.y && y < p.y + ch) return { pile: pi, idx: -1, id: -1 };
      }
      return null;
    }

    grab(ids, x, y) {
      const top = this.cards[ids[0]];
      // Смещение от места карты, а не от точки полёта: схватить можно и летящую.
      this.held = { ids, dx: x - top.nx, dy: y - top.ny, x, y };
      ids.forEach((id, i) => Object.assign(this.cards[id], { drag: true, seq: 1e6 + i, wait: 0 }));
      this.wake();
    }

    pull(x, y) {
      Object.assign(this.held, { x, y });
      this.wake();
    }

    // Стопки под несомой картой, самая перекрытая первой.
    under() {
      const h = this.held, { cw, ch } = this, x = h.x - h.dx, y = h.y - h.dy, out = [];
      this.piles.forEach((p, i) => {
        const a = this.s.p[i], low = a.length && p.t === 'col' ? this.cards[R.last(a)].ny : p.y;
        const w = Math.min(x + cw, p.x + cw) - Math.max(x, p.x);
        const v = Math.min(y + ch, (p.t === 'col' ? Math.max(low + ch * 1.4, this.bottom) : low + ch)) - Math.max(y, p.y);
        if (w > 0 && v > 0) out.push({ i, area: w * Math.min(v, ch) });
      });
      return out.sort((a, b) => b.area - a.area).map(o => o.i);
    }

    shake(ids) {
      for (const id of ids) this.cards[id].vx += this.calm.matches ? 0 : 620;
      this.wake();
    }

    ghost(ids, to) {
      const end = this.slot(to), up = this.steps(to).up;
      this.ghostFx = { ids, to, t: 0, end, up: this.piles[to].t === 'col' ? up : 0 };
      this.wake();
    }

    burst(k) {
      if (this.calm.matches) return;
      const u = R.suit(this.s, k.id), col = u & 1 ? ['#ff8b8f', '#ffe3cf'] : ['#f6e8d0', GLOW];
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI / 2 + (i - 4) * 0.5 + Math.random() * 0.3, v = 120 + Math.random() * 150;
        this.parts.push({ x: k.x + this.cw / 2, y: k.y + this.ch * 0.4, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6, w: (Math.random() - 0.5) * 9, u, t: 0, life: 0.6 + Math.random() * 0.35, size: this.cw * (0.1 + Math.random() * 0.09), col: col[i & 1] });
      }
    }

    whenIdle(fn) { this.idle.push(fn); this.wake(); }

    // ---------- победа ----------
    party() {
      if (this.calm.matches) return;
      const homes = R.GAMES[this.s.g].homes, line = [];
      const depth = Math.max(...homes.map(h => this.s.p[h].length));
      const spider = this.s.g === 'spider';
      for (let i = 0; i < depth; i++) for (const h of homes) {
        const a = this.s.p[h];
        line.push(this.cards[spider ? a[i] : a[a.length - 1 - i]]);
      }
      this.trail = C.canvas(this.cv.width, this.cv.height);
      this.fx = { line, bodies: [], t: 0, next: 0, gap: spider ? 0.07 : 0.13 };
      this.wake();
    }

    stopParty() {
      this.fx = this.trail = null;
      for (const k of this.cards) k.gone = false;
    }

    stepParty(dt) {
      const f = this.fx, { cw, ch, W } = this, floor = this.H - ch, n = this.s.g === 'spider' ? 1 : 2;
      f.t += dt;
      while (f.line.length && f.t >= f.next) {
        const k = f.line.shift(), dir = Math.random() < k.x / W ? -1 : 1;
        f.next += f.gap;
        k.gone = true;
        f.bodies.push({ k, x: k.x, y: k.y, vx: dir * (110 + Math.random() * 330), vy: -Math.random() * 380 });
      }
      const c = this.trail.getContext('2d');
      for (const b of f.bodies) for (let i = 0; i < n; i++) {
        const h = dt / n;
        b.vy += 1500 * h;
        b.x += b.vx * h;
        b.y += b.vy * h;
        if (b.y > floor) { b.y = floor; b.vy *= -0.8; if (Math.abs(b.vy) < 60) b.vy = -520; }
        c.drawImage(this.faceOf(b.k.id), Math.round(b.x * this.dpr), Math.round(b.y * this.dpr));
      }
      f.bodies = f.bodies.filter(b => b.x > -cw && b.x < W);
      if (!f.line.length && !f.bodies.length) this.fx = null;
    }

    // ---------- кадр ----------
    wake() {
      if (this.raf) return;
      this.then = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    }

    frame(now) {
      const dt = clamp((now - this.then) / 1000, 0.001, 0.034);
      this.then = now;
      this.raf = 0;
      if (!this.s || !this.bg) return;
      let live = false;
      for (let i = 0; i < 4; i++) live = this.step(dt / 4) || live;
      if (this.fx) this.stepParty(dt);
      this.parts = this.parts.filter(p => (p.t += dt) < p.life);
      for (const p of this.parts) { p.vy += 420 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.w * dt; }
      if (this.ghostFx && (this.ghostFx.t += dt / 1.15) > 2) this.ghostFx = null;
      this.paint();
      if (!live && !this.held && this.idle.length) for (const fn of this.idle.splice(0)) fn();
      if (live || this.held || this.fx || this.parts.length || this.ghostFx) this.wake();
    }

    step(h) {
      let live = false;
      const held = this.held;
      for (const k of this.cards) {
        if (k.wait > 0) {
          live = true;
          if ((k.wait -= h) > 0) continue;
          this.launch(k);
        }
        let tx = k.tx, ty = k.ty, stiff = 210, damp = 24, up = 0;
        if (k.drag && held) {
          const i = held.ids.indexOf(k.id), lead = i && this.cards[held.ids[i - 1]];
          tx = lead ? lead.x : held.x - held.dx;
          ty = lead ? lead.y + this.fan.up : held.y - held.dy;
          stiff = lead ? 1100 : 1500;
          damp = lead ? 58 : 70;
          up = 1;
        } else if (k.fly) {
          const d = Math.hypot(tx - k.x, ty - k.y);
          up = clamp(d / (this.cw * 1.6), 0, 1);
          if (d < 5 && !k.landed) { k.landed = true; this.on.land(this.piles[k.pile].t, k); }
          if (d < 0.6 && Math.hypot(k.vx, k.vy) < 14) k.fly = false;
        } else k.landed = false;
        if (k.id === this.hover && !k.fly && !k.drag) up = 0.16;
        k.vx += ((tx - k.x) * stiff - k.vx * damp) * h;
        k.vy += ((ty - k.y) * stiff - k.vy * damp) * h;
        k.x += k.vx * h;
        k.y += k.vy * h;
        const tr = k.fly || k.drag ? clamp(k.vx / 5200, -0.17, 0.17) : 0;
        k.vr += ((tr - k.r) * 260 - k.vr * 24) * h;
        k.r += k.vr * h;
        k.va += ((k.tf - k.a) * 230 - k.va * 27) * h;
        k.a += k.va * h;
        k.vl += ((up - k.lift) * 320 - k.vl * 32) * h;
        k.lift += k.vl * h;
        const still = Math.abs(tx - k.x) + Math.abs(ty - k.y) < 0.12 && Math.abs(k.vx) + Math.abs(k.vy) < 3 &&
          Math.abs(k.r) < 0.001 && Math.abs(k.tf - k.a) < 0.004 && Math.abs(up - k.lift) < 0.01 && Math.abs(k.vl) < 0.05;
        if (still && !k.drag) Object.assign(k, { x: tx, y: ty, vx: 0, vy: 0, r: 0, vr: 0, a: k.tf, va: 0, lift: up, vl: 0, fly: false });
        else live = true;
      }
      return live;
    }

    faceOf(id) { return this.art.faces[R.suit(this.s, id)][id % 13]; }

    // Карты, которые видны: в плотных стопках рисуем только верх.
    visible() {
      const out = [];
      const spider = this.s.g === 'spider';
      this.s.p.forEach((a, pi) => {
        const t = this.piles[pi].t, dense = t !== 'col';
        let left = t === 'waste' ? 4 : 1;
        for (let n = 0; n < a.length; n++) {
          const i = t === 'home' && spider ? n : a.length - 1 - n;
          const k = this.cards[a[i]];
          if (!k || k.gone) continue;
          const busy = k.fly || k.drag || k.wait > 0;
          if (!dense || busy || left > 0 || (t === 'stock' && (i % (spider ? 10 : 5)) === (spider ? 9 : 4))) out.push(k);
          if (!busy) left--;
        }
      });
      const z = k => (k.drag ? 2e6 : k.wait > 0 ? 0 : k.fly ? 1e6 : 0) + (k.drag || (k.fly && !(k.wait > 0)) ? k.seq : k.ord);
      return out.sort((a, b) => z(a) - z(b));
    }

    paint() {
      const { c, dpr } = this;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(this.bg, 0, 0);
      const list = this.visible(), firstHeld = list.findIndex(k => k.drag);
      const cut = firstHeld < 0 ? list.length : firstHeld;
      for (let i = 0; i < cut; i++) {
        // Карты лежат ровно друг на друге: тень даёт только нижняя.
        const k = list[i], q = list[i - 1];
        this.paintCard(k, !(q && Math.abs(q.x - k.x) < 2 && Math.abs(q.y - k.y) < 2));
      }
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (this.mark >= 0) this.ring(this.mark);
      if (this.focus) this.ringAt(...this.focusRect(), '#fff', 3);
      if (this.trail) { c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this.trail, 0, 0); }
      for (let i = cut; i < list.length; i++) this.paintCard(list[i]);
      if (this.ghostFx) this.paintGhost();
      for (const p of this.parts) {
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.translate(p.x, p.y);
        c.rotate(p.r);
        c.globalAlpha = 1 - (p.t / p.life) ** 2;
        C.pip(c, p.u, 0, 0, p.size, p.col);
      }
      c.globalAlpha = 1;
    }

    paintCard(k, cast = true) {
      const { c, dpr, art } = this, w = art.pw, h = art.ph;
      const th = (1 - k.a) * Math.PI, cos = Math.cos(th), sin = Math.abs(Math.sin(th));
      const flat = sin < 0.02, lift = k.lift + (flat ? 0 : sin * 0.55);
      const img = cos >= 0 ? this.faceOf(k.id) : art.back;
      const grow = 1 + lift * 0.055, wide = Math.max(0.02, Math.abs(cos));
      const calm = flat && lift < 0.01 && Math.abs(k.r) < 0.001;
      const x = calm ? Math.round(k.x * dpr) : k.x * dpr, y = calm ? Math.round(k.y * dpr) : k.y * dpr;

      // Тень: чем выше карта, тем дальше и мягче.
      if (cast) {
        c.setTransform(1, 0, 0, 1, x + w / 2 + (1 + lift * 9) * dpr, y + h / 2 + (2 + lift * 17) * dpr);
        if (k.r) c.rotate(k.r);
        const sg = 1 + lift * 0.09;
        c.scale(sg * wide, sg);
        c.globalAlpha = 0.5 - lift * 0.16;
        c.drawImage(art.shadow, -w / 2 - art.pad, -h / 2 - art.pad);
        c.globalAlpha = 1;
      }

      if (calm) {
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.drawImage(img, x, y);
        return;
      }
      c.setTransform(1, 0, 0, 1, x + w / 2, y + h / 2 - lift * 5 * dpr);
      if (k.r) c.rotate(k.r);
      c.scale(grow, grow);
      if (flat) { c.drawImage(img, -w / 2, -h / 2); return; }
      this.fold(img, w, h, wide, sin * (cos >= 0 ? 1 : -1), sin * 0.3);
    }

    // Поворот вокруг вертикальной оси с перспективой: карта нарезана на полосы,
    // ровный край даёт обрезка по трапеции.
    fold(img, w, h, cos, sin, dim) {
      const c = this.c, n = 20, far = w * 3.4;
      const at = u => { const p = far / (far - u * w * sin); return [u * w * cos * p, p]; };
      let [x0, p0] = at(-0.5);
      const [xe, pe] = at(0.5), hl = (h * p0) / 2, hr = (h * pe) / 2, rad = Math.min(w * 0.068, (xe - x0) / 2);
      c.save();
      c.beginPath();
      c.moveTo((x0 + xe) / 2, -(hl + hr) / 2);
      c.arcTo(xe, -hr, xe, hr, rad);
      c.arcTo(xe, hr, x0, hl, rad);
      c.arcTo(x0, hl, x0, -hl, rad);
      c.arcTo(x0, -hl, xe, -hr, rad);
      c.closePath();
      c.clip();
      for (let i = 0; i < n; i++) {
        const [x1, p1] = at((i + 1) / n - 0.5), hh = h * Math.max(p0, p1);
        c.drawImage(img, (i * w) / n, 0, w / n, h, x0, -hh / 2, x1 - x0 + 1, hh);
        x0 = x1; p0 = p1;
      }
      c.globalAlpha = dim;
      c.fillStyle = '#1c0508';
      c.fillRect(-w, -h, w * 2, h * 2);
      c.restore();
    }

    ringAt(x, y, w, h, color, lw) {
      const c = this.c;
      c.save();
      c.strokeStyle = color;
      c.globalAlpha *= 0.3;
      c.lineWidth = lw * 3;
      c.beginPath();
      c.roundRect(x - 2, y - 2, w + 4, h + 4, this.cw * 0.09);
      c.stroke();
      c.globalAlpha = Math.min(1, c.globalAlpha / 0.3);
      c.lineWidth = lw;
      c.stroke();
      c.restore();
    }

    ring(pile) {
      const a = this.s.p[pile], p = this.piles[pile], k = a.length ? this.cards[R.last(a)] : null;
      this.ringAt(k && !k.drag ? k.nx : p.x, k && !k.drag ? k.ny : p.y, this.cw, this.ch, GLOW, 3);
    }

    focusRect() {
      const { pile, idx } = this.focus, a = this.s.p[pile], k = this.cards[a[Math.min(idx, a.length - 1)]];
      const p = this.piles[pile];
      return k ? [k.nx, k.ny, this.cw, this.ch] : [p.x, p.y, this.cw, this.ch];
    }

    paintGhost() {
      const { c, dpr, art } = this, g = this.ghostFx, t = g.t % 1;
      const go = ease(clamp((t - 0.12) / 0.62, 0, 1)), fade = Math.min(1, t * 9, (1 - t) * 6);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.globalAlpha = fade;
      if (!g.ids.length) { this.ring(g.to); c.globalAlpha = 1; return; }
      const first = this.cards[g.ids[0]], x = first.nx + (g.end.x - first.nx) * go;
      const y = first.ny + (g.end.y - first.ny) * go - Math.sin(go * Math.PI) * 14;
      const lastK = this.cards[R.last(g.ids)], hSrc = lastK.ny - first.ny + this.ch;
      this.ringAt(first.nx, first.ny, this.cw, hSrc, GLOW, 2.5);
      this.ring(g.to);
      g.ids.forEach((id, i) => {
        const k = this.cards[id], yy = y + (k.ny - first.ny) * (1 - go) + i * g.up * go;
        c.setTransform(1, 0, 0, 1, x * dpr, yy * dpr);
        c.globalAlpha = fade * 0.5;
        c.drawImage(art.shadow, -art.pad + 5 * dpr, -art.pad + 9 * dpr);
        c.globalAlpha = fade;
        c.drawImage(k.nf ? this.faceOf(id) : art.back, 0, 0);
      });
      c.globalAlpha = 1;
    }
  }

  // Плитка войлока: зерно и спутанные волокна.
  let tile;
  function felt() {
    if (tile) return tile;
    const n = 256;
    tile = C.canvas(n, n);
    const c = tile.getContext('2d'), img = c.createImageData(n, n);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random();
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v > 0.5 ? 255 : 0;
      img.data[i + 3] = Math.abs(v - 0.5) * 34;
    }
    c.putImageData(img, 0, 0);
    c.lineWidth = 0.7;
    for (let i = 0; i < 620; i++) {
      const x = Math.random() * n, y = Math.random() * n, a = Math.random() * TAU, l = 5 + Math.random() * 13;
      c.strokeStyle = i % 3 ? 'rgba(255,240,220,.05)' : 'rgba(20,0,8,.09)';
      for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) {
        if (Math.abs(x + dx - n / 2) > n || Math.abs(y + dy - n / 2) > n) continue;
        c.beginPath();
        c.moveTo(x + dx, y + dy);
        c.quadraticCurveTo(x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l, x + dx + Math.cos(a + 0.9) * l * 1.5, y + dy + Math.sin(a + 0.9) * l * 1.5);
        c.stroke();
      }
    }
    return tile;
  }

  window.Table = Table;
  window.Table.CLOTHS = CLOTHS;
})();
