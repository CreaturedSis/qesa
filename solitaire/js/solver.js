/* Лучевой поиск решения. Им отобраны проверенные расклады (tools/verify-deals.js),
   и он же в игре ищет подсказку, которая ведёт к победе. */
(function (root) {
  'use strict';
  const R = typeof module !== 'undefined' && module.exports ? require('./rules.js') : root.Rules;
  const { GAMES, DRAW, rank, suit, last, clone, apply, canDrop, canDraw, tail, won, homeCount } = R;

  // Ходы для поиска. Каждый элемент это цепочка: у косынки пролистывание колоды сжато в один шаг.
  function expand(s) {
    const G = GAMES[s.g], out = [];
    for (const { m } of R.ideas(s)) if (m !== DRAW || s.g === 'spider') out.push([m]);
    if (s.g === 'klondike' && canDraw(s)) {
      const t = clone(s), pre = [], seen = new Set([last(s.p[1])]);
      for (let k = 0; k < 60; k++) {
        apply(t, DRAW);
        pre.push(DRAW);
        const id = last(t.p[1]);
        if (id === undefined) continue;
        if (seen.has(id)) { if (t.p[1].length === s.p[1].length) break; continue; }
        seen.add(id);
        let used = false;
        for (const to of [G.homes[suit(s, id)], ...G.cols]) {
          if (!canDrop(t, 1, 1, to) || (!s.p[to].length && used)) continue;
          if (!s.p[to].length && G.types[to] === 'col') used = true;
          out.push([...pre, [1, 1, to]]);
        }
      }
    }
    return out;
  }

  function key(s) {
    const G = GAMES[s.g];
    const str = a => String.fromCharCode(...a.map(id => 48 + suit(s, id) * 13 + (id % 13) + (s.up[id] ? 0 : 200)));
    let k = G.cols.map(c => str(s.p[c])).sort().join('|');
    if (s.g === 'klondike') k += '#' + s.p[1].length;
    else if (s.g === 'freecell') k += '#' + G.cells.map(c => str(s.p[c])).sort().join('');
    else k += '#' + s.p[0].length;
    return k;
  }

  function worth(s) {
    const G = GAMES[s.g];
    let v = 0;
    if (s.g === 'klondike') {
      let shut = 0;
      for (const c of G.cols) {
        const a = s.p[c], d = a.reduce((k, id) => k + !s.up[id], 0);
        shut += d + d * d * 0.12;
        if (!a.length) v += 1;
        for (let i = d; i < a.length; i++) for (let j = 0; j < i; j++) if (suit(s, a[i]) === suit(s, a[j]) && rank(a[i]) > rank(a[j])) v -= 0.35;
      }
      const lv = G.homes.map(h => s.p[h].length);
      return v + homeCount(s) * 3.2 - shut * 4.5 - (Math.max(...lv) - Math.min(...lv)) * 0.7;
    }
    if (s.g === 'freecell') {
      const need = G.homes.map(h => s.p[h].length + 1);
      for (const c of G.cols) {
        const a = s.p[c];
        if (!a.length) { v += 3; continue; }
        let min = 99;
        for (let i = 0; i < a.length; i++) {
          const r = rank(a[i]);
          if (min < r) v -= 0.9;
          min = Math.min(min, r);
          if (r === need[suit(s, a[i])]) v -= (a.length - 1 - i) * 1.1;
          if (i && R.chained(s, a[i - 1], a[i])) v += 0.6;
        }
      }
      for (const c of G.cells) if (s.p[c].length) v -= 1.6;
      return v + homeCount(s) * 3;
    }
    for (const c of G.cols) {
      const a = s.p[c];
      if (!a.length) { v += 3; continue; }
      let run = 1;
      for (let i = 0; i < a.length; i++) {
        if (!s.up[a[i]]) { v -= 8; continue; }
        if (!i || !s.up[a[i - 1]]) continue;
        if (R.chained(s, a[i - 1], a[i])) { run++; v += 1 + run * 0.3; } else {
          run = 1;
          v -= rank(a[i - 1]) === rank(a[i]) + 1 ? -0.3 : 2;
        }
      }
    }
    return v + homeCount(s) * 6 - s.p[0].length * 0.1;
  }

  class Search {
    constructor(s, width = 400, depth = 400) {
      this.beam = [{ s: clone(s), up: null, m: [] }];
      this.width = width;
      this.left = depth;
      this.seen = new Set([key(s)]);
      this.result = undefined;
    }

    // Один шаг в глубину. После завершения result равен списку ходов либо null.
    step() {
      const next = [];
      for (const node of this.beam) {
        for (const line of expand(node.s)) {
          const t = clone(node.s);
          for (const m of line) apply(t, m);
          for (let m; (m = R.safeHome(t));) { apply(t, m); line.push(m); }
          const child = { s: t, up: node, m: line };
          if (won(t)) return (this.result = path(child));
          const k = key(t);
          if (this.seen.has(k)) continue;
          this.seen.add(k);
          child.v = worth(t);
          next.push(child);
        }
      }
      next.sort((a, b) => b.v - a.v);
      this.beam = next.slice(0, this.width);
      if (!this.beam.length || --this.left <= 0) this.result = null;
      return this.result;
    }

    run() {
      while (this.result === undefined) this.step();
      return this.result;
    }
  }

  function path(node) {
    const parts = [];
    for (let n = node; n; n = n.up) parts.push(n.m);
    return parts.reverse().flat();
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { Search, expand, worth };
  else root.Solver = { Search };
})(typeof self !== 'undefined' ? self : this);
