// Запуск из корня репозитория: node --test solitaire/test/rules.test.js
const test = require('node:test');
const assert = require('node:assert');
const R = require('../js/rules.js');
const { Search } = require('../js/solver.js');
const DEALS = require('../js/deals.js');

const name = (s, id) => 'A23456789TJQK'[id % 13] + 'SHCD'[R.suit(s, id)];
const col = (s, i) => s.p[R.GAMES[s.g].cols[i]];
const modes = Object.entries(R.GAMES).flatMap(([g, G]) => G.modes.map(m => [g, m]));

test('расклад FreeCell № 1 совпадает с Windows', () => {
  const s = R.deal('freecell', 0, 1);
  const rows = Array.from({ length: 7 }, (_, r) => Array.from({ length: 8 }, (_, c) => col(s, c)[r]).filter(x => x !== undefined).map(id => name(s, id)).join(' '));
  assert.deepEqual(rows, [
    'JD 2D 9H JC 5D 7H 7C 5H', 'KD KC 9S 5S AD QC KH 3H', '2S KS 9D QD JS AS AH 3C', '4C 5C TS QH 4H AC 4D 7S',
    '3S TD 4S TH 8H 2C JH 7D', '6D 8S 8D QS 6C 3D 8C TC', '6S 9C 2H 6H',
  ]);
});

test('раздача: число карт, закрытые и открытые', () => {
  const k = R.deal('klondike', 1, 7), p = R.deal('spider', 4, 7);
  assert.deepEqual(R.GAMES.klondike.cols.map(c => k.p[c].length), [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(k.p[0].length, 24);
  assert.equal(k.up.filter(Boolean).length, 7);
  assert.deepEqual(R.GAMES.spider.cols.map(c => p.p[c].length), [6, 6, 6, 6, 5, 5, 5, 5, 5, 5]);
  assert.equal(p.p[0].length, 50);
  for (const [g, m] of modes) {
    const s = R.deal(g, m, 99);
    assert.deepEqual(s.p.flat().sort((a, b) => a - b), s.up.map((_, i) => i));
  }
});

test('случайная игра не теряет карты и повторяется по журналу', () => {
  for (const [g, m] of modes) {
    for (let seed = 1; seed <= 25; seed++) {
      const s = R.deal(g, m, seed), log = [];
      for (let i = 0; i < 150; i++) {
        const list = R.ideas(s);
        if (!list.length) break;
        const mv = list[(seed * 7 + i * 13) % list.length].m;
        assert.ok(R.legal(s, mv), `${g} ${m} ${seed}: ${mv}`);
        R.apply(s, mv);
        log.push(mv);
        assert.equal(new Set(s.p.flat()).size, s.up.length);
        for (const c of R.GAMES[g].cols) assert.ok(!s.p[c].length || s.up[R.last(s.p[c])]);
      }
      assert.deepEqual(R.replay(g, m, seed, log), s);
    }
  }
});

test('FreeCell: длина переноса зависит от свободных ячеек и столбцов', () => {
  const s = R.deal('freecell', 0, 1), G = R.GAMES.freecell;
  assert.equal(R.capacity(s, G.cols[0]), 5);
  s.p[G.cols[1]] = [];
  assert.equal(R.capacity(s, G.cols[0]), 10);
  assert.equal(R.capacity(s, G.cols[1]), 5);
  s.p[G.cells[0]] = [0]; s.p[G.cells[1]] = [1];
  assert.equal(R.capacity(s, G.cols[0]), 6);
});

test('Паук: собранная масть уходит, раздача при пустом столбце запрещена', () => {
  const s = R.deal('spider', 1, 3), G = R.GAMES.spider;
  s.p.forEach((_, i) => { s.p[i] = []; });
  const ids = Array.from({ length: 13 }, (_, i) => 12 - i);
  s.p[G.cols[0]] = [30, ...ids.slice(0, 12)];
  s.p[G.cols[1]] = [ids[12]];
  s.p[0] = Array.from({ length: 10 }, (_, i) => 40 + i);
  s.up.fill(1); s.up[30] = 0;
  assert.equal(R.canDraw(s), false);
  R.apply(s, [G.cols[1], 1, G.cols[0]]);
  assert.equal(s.p[G.homes[0]].length, 13);
  assert.deepEqual(s.p[G.cols[0]], [30]);
  assert.equal(s.up[30], 1);
});

test('Косынка: пересдача возвращает колоду в исходном порядке', () => {
  for (const m of [1, 3]) {
    const s = R.deal('klondike', m, 5), before = s.p[0].slice();
    while (s.p[0].length) R.apply(s, R.DRAW);
    R.apply(s, R.DRAW);
    assert.deepEqual(s.p[0], before);
    assert.equal(s.p[1].length, 0);
  }
});

test('сбор в дома: после него ни одна карта в дом не ложится', () => {
  for (const [g, m] of modes) {
    for (let seed = 1; seed <= 20; seed++) {
      const s = R.deal(g, m, seed);
      for (let i = 0; i < 60; i++) {
        const list = R.ideas(s);
        if (!list.length) break;
        R.apply(s, list[(seed + i * 5) % list.length].m);
      }
      if (g === 'spider') { assert.equal(R.toHome(s), null); continue; }
      const before = R.homeCount(s);
      let n = 0;
      for (let mv; (mv = R.toHome(s)); n++) { assert.ok(R.legal(s, mv)); R.apply(s, mv); }
      assert.equal(R.homeCount(s), before + n);
      const G = R.GAMES[g];
      for (const f of [...G.cols, ...G.cells]) for (const h of G.homes) assert.ok(!s.p[f].length || !R.canDrop(s, f, 1, h));
    }
  }
});

for (const [g, m] of modes.filter(([g, m]) => DEALS[g + m])) {
  test(`проверенные расклады решаются до конца: ${g} ${m}`, () => {
    const list = DEALS[g + m], width = DEALS.width[g + m];
    assert.ok(list.length >= 60, `${g} ${m}: ${list.length}`);
    for (const seed of list.filter((_, i) => i % 40 === 0)) {
      const line = new Search(R.deal(g, m, seed), width).run();
      assert.ok(line, `${g} ${m} № ${seed}`);
      const s = R.deal(g, m, seed);
      for (const mv of line) { assert.ok(R.legal(s, mv)); R.apply(s, mv); }
      assert.ok(R.won(s));
    }
  });
}
