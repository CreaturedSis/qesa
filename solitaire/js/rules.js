/* Правила трёх пасьянсов. Чистая логика без DOM: файл работает и в браузере, и в Node.
   Ход хранится как [откуда, сколько карт, куда]; ход с нулём карт означает раздачу из колоды. */
(function (root) {
  'use strict';

  const rep = (n, v) => Array(n).fill(v);
  const GAMES = {
    klondike: { modes: [1, 3], types: ['stock', 'waste', ...rep(4, 'home'), ...rep(7, 'col')] },
    freecell: { modes: [0], types: [...rep(4, 'cell'), ...rep(4, 'home'), ...rep(8, 'col')] },
    spider: { modes: [1, 2, 4], types: ['stock', ...rep(8, 'home'), ...rep(10, 'col')] },
  };
  for (const g of Object.values(GAMES)) {
    const by = t => g.types.flatMap((x, i) => (x === t ? [i] : []));
    Object.assign(g, { stock: 0, waste: 1, cells: by('cell'), homes: by('home'), cols: by('col') });
  }
  const DRAW = [0, 0, 0];

  // Масти: 0 пики, 1 червы, 2 трефы, 3 бубны. Нечётные красные.
  const rank = id => (id % 13) + 1;
  const suitSet = s => (s.g === 'spider' ? [[0], [0, 1], 0, [0, 1, 2, 3]][s.mode - 1] : [0, 1, 2, 3]);
  const suit = (s, id) => {
    const deck = Math.floor(id / 13);
    if (s.g !== 'spider' || s.mode === 4) return deck % 4;
    return s.mode === 2 ? deck % 2 : 0;
  };
  const last = a => a[a.length - 1];

  function shuffled(n, seed) {
    let a = seed >>> 0;
    const rnd = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const d = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [d[i], d[j]] = [d[j], d[i]];
    }
    return d;
  }

  // Раскладчик Microsoft FreeCell: номера совпадают с нумерацией из Windows.
  function msDeal(seed) {
    let h = seed >>> 0;
    const rnd = () => ((h = (Math.imul(h, 214013) + 2531011) >>> 0) >>> 16) & 0x7fff;
    const toSuit = [2, 3, 1, 0];
    const d = Array.from({ length: 52 }, (_, i) => toSuit[i % 4] * 13 + (i >> 2));
    const out = [];
    for (let left = 52; left > 0; left--) {
      const j = rnd() % left;
      out.push(d[j]);
      d[j] = d[left - 1];
    }
    return out;
  }

  function deal(g, mode, seed) {
    const G = GAMES[g];
    const s = { g, mode, seed, p: G.types.map(() => []), up: rep(g === 'spider' ? 104 : 52, 0), score: 0, n: 0 };
    if (g === 'freecell') {
      msDeal(seed).forEach((id, i) => { s.p[G.cols[i % 8]].push(id); s.up[id] = 1; });
      return s;
    }
    const d = shuffled(s.up.length, seed);
    if (g === 'klondike') {
      for (let r = 0; r < 7; r++) for (let c = r; c < 7; c++) s.p[G.cols[c]].push(d.pop());
    } else {
      for (let i = 0; i < 54; i++) s.p[G.cols[i % 10]].push(d.pop());
      s.score = 500;
    }
    for (const c of G.cols) s.up[last(s.p[c])] = 1;
    s.p[G.stock] = d;
    return s;
  }

  const clone = s => ({ ...s, p: s.p.map(a => a.slice()), up: s.up.slice() });

  // Карта b ложится под карту a в подвижной стопке?
  function chained(s, a, b) {
    if (rank(a) !== rank(b) + 1) return false;
    return s.g === 'spider' ? suit(s, a) === suit(s, b) : (suit(s, a) ^ suit(s, b)) & 1;
  }

  function canPick(s, pi, idx) {
    const G = GAMES[s.g], pile = s.p[pi], t = G.types[pi];
    if (idx < 0 || idx >= pile.length || t === 'stock') return false;
    if (t === 'waste' || t === 'cell') return idx === pile.length - 1;
    if (t === 'home') return s.g === 'klondike' && idx === pile.length - 1;
    if (!s.up[pile[idx]]) return false;
    for (let i = idx; i < pile.length - 1; i++) if (!chained(s, pile[i], pile[i + 1])) return false;
    return true;
  }

  // Длина подвижного хвоста столбца.
  function tail(s, pi) {
    const a = s.p[pi];
    if (!a.length) return 0;
    let n = 1;
    while (n < a.length && s.up[a[a.length - n - 1]] && chained(s, a[a.length - n - 1], a[a.length - n])) n++;
    return n;
  }

  function capacity(s, to) {
    const G = GAMES[s.g];
    const cells = G.cells.reduce((k, c) => k + !s.p[c].length, 0);
    const empty = G.cols.reduce((k, c) => k + (c !== to && !s.p[c].length), 0);
    return (cells + 1) << empty;
  }

  function canDrop(s, from, n, to) {
    if (from === to || n < 1) return false;
    const G = GAMES[s.g], t = G.types[to], dst = s.p[to], src = s.p[from];
    const id = src[src.length - n];
    if (id === undefined) return false;
    if (t === 'home') {
      if (s.g === 'spider' || n !== 1) return false;
      return suit(s, id) === to - G.homes[0] && rank(id) === dst.length + 1;
    }
    if (t === 'cell') return n === 1 && !dst.length;
    if (t !== 'col') return false;
    if (s.g === 'freecell' && n > capacity(s, to)) return false;
    if (!dst.length) return s.g !== 'klondike' || rank(id) === 13;
    const top = last(dst);
    if (!s.up[top]) return false;
    return s.g === 'spider' ? rank(top) === rank(id) + 1 : !!chained(s, top, id);
  }

  function canDraw(s) {
    const G = GAMES[s.g];
    if (s.g === 'klondike') return s.p[0].length + s.p[1].length > 0;
    return s.g === 'spider' && s.p[0].length > 0 && G.cols.every(c => s.p[c].length);
  }

  const isDraw = m => m[1] === 0;
  const legal = (s, m) => (isDraw(m) ? canDraw(s) : canPick(s, m[0], s.p[m[0]].length - m[1]) && canDrop(s, ...m));

  function settle(s, pi) {
    const a = s.p[pi];
    if (GAMES[s.g].types[pi] !== 'col') return;
    if (s.g === 'spider' && a.length > 12 && tail(s, pi) >= 13 && rank(last(a)) === 1) {
      const home = GAMES.spider.homes.find(h => !s.p[h].length);
      s.p[home] = a.splice(a.length - 13);
      s.score += 100;
    }
    const top = last(a);
    if (top !== undefined && !s.up[top]) {
      s.up[top] = 1;
      if (s.g === 'klondike') s.score += 5;
    }
  }

  function apply(s, m) {
    const G = GAMES[s.g];
    s.n++;
    if (isDraw(m)) {
      if (s.g === 'spider') {
        for (const c of G.cols) { const id = s.p[0].pop(); s.up[id] = 1; s.p[c].push(id); }
        for (const c of G.cols) settle(s, c);
        s.score--;
      } else if (s.p[0].length) {
        for (let k = 0; k < s.mode && s.p[0].length; k++) { const id = s.p[0].pop(); s.up[id] = 1; s.p[1].push(id); }
      } else {
        s.p[0] = s.p[1].reverse();
        s.p[1] = [];
        for (const id of s.p[0]) s.up[id] = 0;
      }
      return s;
    }
    const [from, n, to] = m;
    s.p[to].push(...s.p[from].splice(s.p[from].length - n));
    if (s.g === 'klondike') {
      const a = G.types[from], b = G.types[to];
      if (b === 'home') s.score += 10;
      else if (a === 'home') s.score = Math.max(0, s.score - 15);
      else if (a === 'waste') s.score += 5;
    } else if (s.g === 'spider') s.score--;
    settle(s, to);
    settle(s, from);
    return s;
  }

  const homeCount = s => GAMES[s.g].homes.reduce((k, h) => k + s.p[h].length, 0);
  const won = s => homeCount(s) === s.up.length;

  function replay(g, mode, seed, log) {
    const s = deal(g, mode, seed);
    for (const m of log) apply(s, m);
    return s;
  }

  // Домой без вреда: обе карты другого цвета, которым нужна эта опора, уже дома.
  function safeHome(s) {
    if (s.g === 'spider') return null;
    const G = GAMES[s.g], lvl = u => s.p[G.homes[u]].length;
    const from = [...G.cols, ...G.cells, ...(s.g === 'klondike' && s.mode === 1 ? [1] : [])];
    for (const f of from) {
      const id = last(s.p[f]);
      if (id === undefined) continue;
      const u = suit(s, id), to = G.homes[u], r = rank(id);
      if (r !== lvl(u) + 1) continue;
      if (r <= 2 || (lvl((u + 1) % 4) >= r - 1 && lvl((u + 3) % 4) >= r - 1)) return [f, 1, to];
    }
    return null;
  }

  // Любой ход в дом, младшая карта первой. Осторожность, в отличие от safeHome, не нужна.
  function toHome(s) {
    if (s.g === 'spider') return null;
    const G = GAMES[s.g];
    let m = null;
    for (const f of [...G.cols, ...G.cells, ...(s.g === 'klondike' ? [1] : [])]) {
      const id = last(s.p[f]);
      if (id === undefined) continue;
      const to = G.homes[suit(s, id)];
      if (canDrop(s, f, 1, to) && (!m || rank(id) < rank(last(s.p[m[0]])))) m = [f, 1, to];
    }
    return m;
  }

  // Партия решается одними ходами в дом? Возвращает список ходов либо null.
  function finish(s0) {
    if (s0.g === 'spider' || won(s0)) return null;
    const G = GAMES[s0.g];
    if (s0.g === 'klondike' && G.cols.some(c => s0.p[c].some(id => !s0.up[id]))) return null;
    const s = clone(s0), out = [];
    let idle = 0;
    while (!won(s)) {
      let m = toHome(s);
      if (m) idle = 0;
      else if (s.g === 'klondike' && canDraw(s) && ++idle < 60) m = DRAW;
      else return null;
      apply(s, m);
      out.push(m);
    }
    return out;
  }

  // Все разумные ходы с оценкой: лучшие впереди. Бесполезные перекладывания отброшены.
  function ideas(s) {
    const G = GAMES[s.g], out = [];
    const add = (m, v) => out.push({ m, v });
    const srcs = [...G.cols, ...G.cells, ...(s.g === 'klondike' ? [1] : [])];
    const kingWaits = s.g === 'klondike' && (
      [...s.p[0], ...s.p[1]].some(id => rank(id) === 13) ||
      G.cols.some(c => s.p[c].some((id, i) => i > 0 && rank(id) === 13)));
    for (const f of srcs) {
      const a = s.p[f];
      if (!a.length) continue;
      const isCol = G.types[f] === 'col';
      if (s.g !== 'spider') {
        const to = G.homes[suit(s, last(a))];
        if (canDrop(s, f, 1, to)) add([f, 1, to], 100 - rank(last(a)));
      }
      const max = isCol ? tail(s, f) : 1;
      for (let n = max; n > 0; n--) {
        const whole = isCol && n === a.length;
        const under = a[a.length - n - 1];
        const opens = under !== undefined && !s.up[under];
        for (const to of G.cols) {
          if (!canDrop(s, f, n, to)) continue;
          const empty = !s.p[to].length;
          if (empty && whole) continue;
          if (empty && G.cols.find(c => !s.p[c].length) !== to) continue;
          let v;
          if (s.g === 'klondike') {
            if (!isCol) v = 70;
            else if (opens) v = 80 + a.length - n;
            else if (whole && kingWaits) v = 50;
            else if (under !== undefined && canDrop({ ...s, p: s.p.map((x, i) => (i === f ? a.slice(0, -n) : x)) }, f, 1, G.homes[suit(s, under)])) v = 45;
            else continue;
          } else if (s.g === 'freecell') {
            v = !isCol ? 75 : empty ? 22 : n === max ? 65 : 0;
            if (!v) continue;
            if (isCol && !empty && under !== undefined && chained(s, under, a[a.length - n])) continue;
          } else {
            const first = a[a.length - n];
            const same = !empty && suit(s, last(s.p[to])) === suit(s, first);
            const sits = under !== undefined && s.up[under] && rank(under) === rank(first) + 1;
            if (sits && (!same || suit(s, under) === suit(s, first))) continue;
            v = empty ? 20 : same ? 80 : opens || whole ? 60 : 40;
          }
          add([f, n, to], v);
        }
      }
      if (s.g === 'freecell' && isCol) {
        const cell = G.cells.find(c => !s.p[c].length);
        if (cell !== undefined) add([f, 1, cell], 10 - Math.min(9, a.length));
      }
    }
    if (s.g === 'klondike' ? stockUseful(s) : canDraw(s)) add(DRAW, 5);
    return out.sort((x, y) => y.v - x.v);
  }

  // Есть ли в колоде карта, до которой можно долистать и сыграть её.
  function stockUseful(s) {
    if (s.g !== 'klondike' || !canDraw(s)) return false;
    const G = GAMES.klondike, t = clone(s);
    for (let k = 0; k < 60; k++) {
      apply(t, DRAW);
      if (t.p[1].length && [...G.homes, ...G.cols].some(to => canDrop(t, 1, 1, to))) return true;
    }
    return false;
  }

  // Куда уйдёт карта по одиночному нажатию.
  function autoTarget(s, from, n) {
    const G = GAMES[s.g];
    const id = s.p[from][s.p[from].length - n];
    if (n === 1 && G.types[from] !== 'home' && s.g !== 'spider') {
      const h = G.homes[suit(s, id)];
      if (canDrop(s, from, 1, h)) return h;
    }
    const ok = G.cols.filter(c => canDrop(s, from, n, c));
    const full = ok.filter(c => s.p[c].length);
    if (s.g === 'spider') full.sort((a, b) => (suit(s, last(s.p[b])) === suit(s, id)) - (suit(s, last(s.p[a])) === suit(s, id)));
    if (full.length) return full[0];
    const whole = G.types[from] === 'col' && n === s.p[from].length;
    if (ok.length && !whole) return ok[0];
    if (n === 1 && G.types[from] === 'col') return G.cells.find(c => !s.p[c].length) ?? -1;
    return -1;
  }

  const api = {
    GAMES, DRAW, rank, suit, suitSet, last, deal, clone, apply, legal, canPick, canDrop, canDraw, isDraw, tail,
    homeCount, won, replay, safeHome, toHome, finish, ideas, stockUseful, autoTarget, chained, capacity,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Rules = api;
})(typeof self !== 'undefined' ? self : this);
