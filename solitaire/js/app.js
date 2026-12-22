/* Игра: партии, ввод, подсказки, статистика, окна. */
(function () {
  'use strict';
  const { Rules: R, Solver, Cards, Table, Sound, DEALS } = window;
  const $ = id => document.getElementById(id);
  const KEY = 'koshma.v1';
  const HASH = { klondike: 'kosynka', freecell: 'soliter', spider: 'pauk' };
  const NAMES = { klondike: 'Косынка', freecell: 'Солитёр', spider: 'Паук' };
  const MODES = { klondike: { 1: 'По одной', 3: 'По три' }, freecell: { 0: '' }, spider: { 1: 'Одна масть', 2: 'Две масти', 4: 'Четыре масти' } };
  const RANKS = ['Туз', 'Двойка', 'Тройка', 'Четвёрка', 'Пятёрка', 'Шестёрка', 'Семёрка', 'Восьмёрка', 'Девятка', 'Десятка', 'Валет', 'Дама', 'Король'];
  const SUITS = ['пик', 'червей', 'треф', 'бубен'];

  const table = new Table($('table'));
  const db = load();
  let cur = db.cur, S = null, plan = null, hintRun = 0, toastTimer, winTimer;

  // ---------- хранение ----------
  function load() {
    const base = {
      cur: 'klondike', games: {}, stats: {}, modes: { klondike: 1, freecell: 0, spider: 1 },
      opt: { cloth: 'marena', back: 'kol', russian: false, four: false, auto: true, sound: true },
    };
    let d = window.claude?.hot?.data;
    try { d = d?.opt ? d : JSON.parse(localStorage.getItem(KEY)); } catch { d = d?.opt ? d : null; }
    if (!d || typeof d !== 'object') return base;
    const out = { ...base, ...d, modes: { ...base.modes, ...d.modes }, opt: { ...base.opt, ...d.opt } };
    if (!R.GAMES[out.cur]) out.cur = 'klondike';
    if (!Table.CLOTHS[out.opt.cloth]) out.opt.cloth = 'marena';
    if (!Cards.BACKS[out.opt.back]) out.opt.back = 'kol';
    return out;
  }

  function pack() {
    if (S) db.games[cur] = { mode: S.mode, seed: S.seed, log: S.log, redo: S.redo, time: S.time, counted: S.counted, won: S.won };
    db.cur = cur;
    return db;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(pack())); } catch { /* хранилище закрыто: играем без сохранения */ }
  }
  window.claude?.hot?.snapshot?.(() => JSON.parse(JSON.stringify(pack())));

  // ---------- партия ----------
  function pickSeed(g, mode) {
    const list = DEALS[g + mode];
    return list ? list[Math.floor(Math.random() * list.length)] : 1 + Math.floor(Math.random() * 999999);
  }

  function restore(g) {
    const d = db.games[g];
    if (!d || d.won || !Array.isArray(d.log) || !R.GAMES[g].modes.includes(d.mode)) return null;
    const st = R.deal(g, d.mode, d.seed);
    for (const m of d.log) { if (!R.legal(st, m)) return null; R.apply(st, m); }
    return { ...d, redo: d.redo || [], st };
  }

  function begin(g, mode, seed) {
    if (S && !S.won && S.counted) statOf(cur, S.mode).streak = 0;
    db.modes[g] = mode;
    S = { mode, seed, log: [], redo: [], time: 0, counted: false, won: false, st: R.deal(g, mode, seed) };
    show();
  }

  function open(g) {
    if (S) pack();
    cur = g;
    S = restore(g);
    if (!S) return begin(g, db.modes[g], pickSeed(g, db.modes[g]));
    show();
  }

  function show() {
    plan = null;
    hintRun++;
    clearTimeout(winTimer);
    $('win').hidden = true;
    hush();
    for (const a of document.querySelectorAll('nav a')) a.toggleAttribute('aria-current', a.dataset.game === cur);
    for (const a of document.querySelectorAll('nav a[aria-current]')) a.setAttribute('aria-current', 'page');
    table.deal(S.st);
    status();
    save();
  }

  function play(m) {
    if (table.busy || S.won || !R.legal(S.st, m)) return false;
    hintRun++;
    if (!S.counted) { S.counted = true; statOf(cur, S.mode).played++; }
    const id = R.isDraw(m) ? -1 : R.last(S.st.p[m[0]]);
    R.apply(S.st, m);
    S.log.push([...m, 0]);
    S.redo = [];
    if (plan) plan = same(plan[0], m) ? plan.slice(1) : null;
    const delays = new Map();
    if (db.opt.auto) {
      let t = 0.2;
      for (let a; (a = R.safeHome(S.st)); t += 0.09) {
        const k = R.last(S.st.p[a[0]]);
        delays.set(k, k === id ? 0 : t);
        R.apply(S.st, a);
        S.log.push([...a, 1]);
        if (plan) plan = plan.length && same(plan[0], a) ? plan.slice(1) : null;
      }
    }
    table.update(S.st, delays);
    after();
    return true;
  }
  const same = (a, b) => !!a && a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

  function after() {
    hush();
    status();
    if (R.won(S.st)) return win();
    save();
    if (!R.ideas(S.st).length) toast('Полезных ходов не осталось. Отмените несколько или начните заново.', 6000);
  }

  function rebuild() {
    S.st = R.replay(cur, S.mode, S.seed, S.log);
    plan = null;
    hintRun++;
    table.update(S.st);
    hush();
    status();
    save();
  }

  function undo() {
    if (!S.log.length || S.won || table.busy) return;
    const group = [];
    do group.unshift(S.log.pop()); while (group[0][3] && S.log.length);
    S.redo.push(group);
    Sound.lift();
    rebuild();
  }

  function redo() {
    if (!S.redo.length || S.won || table.busy) return;
    S.log.push(...S.redo.pop());
    Sound.lift();
    rebuild();
  }

  function finish() {
    const line = R.finish(S.st);
    if (!line || table.busy) return;
    const delays = new Map();
    let t = 0;
    for (const m of line) {
      if (!R.isDraw(m)) delays.set(R.last(S.st.p[m[0]]), (t += 0.075));
      R.apply(S.st, m);
      S.log.push([...m, 1]);
    }
    table.update(S.st, delays);
    after();
  }

  // Все карты, которые уже ложатся в дома, уходят туда одним ходом: отмена вернёт их разом.
  function collect() {
    if (table.busy || S.won) return;
    let m = R.toHome(S.st);
    if (!m) {
      Sound.no();
      if (cur === 'spider') toast('В «Пауке» готовый ряд уходит со стола сам.');
      return;
    }
    hintRun++;
    if (!S.counted) { S.counted = true; statOf(cur, S.mode).played++; }
    S.redo = [];
    plan = null;
    const delays = new Map();
    for (; m; m = R.toHome(S.st)) {
      delays.set(R.last(S.st.p[m[0]]), delays.size * 0.09);
      R.apply(S.st, m);
      S.log.push([...m, delays.size > 1 ? 1 : 0]);
    }
    table.update(S.st, delays);
    after();
  }

  function win() {
    S.won = true;
    const st = statOf(cur, S.mode), fast = !st.time || S.time < st.time, few = !st.moves || S.st.n < st.moves;
    st.won++;
    st.streak++;
    if (fast) st.time = S.time;
    if (few) st.moves = S.st.n;
    save();
    status();
    const cell = (k, v, best) => `<div><dt>${k}</dt><dd>${v}${best ? '<small>рекорд</small>' : ''}</dd></div>`;
    const again = st.won > 1;
    $('win-d').innerHTML = cell('Время', clock(S.time), fast && again) + cell('Ходы', S.st.n, few && again) + (cur === 'freecell' ? cell('Серия', st.streak) : cell('Счёт', S.st.score));
    const mine = S;
    table.whenIdle(() => {
      if (S !== mine) return;
      Sound.win();
      table.party();
      winTimer = setTimeout(() => { $('win').hidden = false; $('b-again').focus({ preventScroll: true }); }, table.calm.matches ? 200 : 2600);
    });
  }

  function statOf(g, mode) {
    return (db.stats[g + mode] ||= { played: 0, won: 0, streak: 0, time: 0, moves: 0 });
  }

  // ---------- подсказка ----------
  async function hint() {
    if (S.won || table.busy) return;
    if (plan?.length && R.legal(S.st, plan[0])) return point(plan[0]);
    const run = ++hintRun, start = performance.now();
    const search = new Solver.Search(S.st, { klondike: 90, freecell: 70, spider: 60 }[cur]);
    $('b-hint').classList.add('busy');
    while (search.result === undefined && performance.now() - start < 2500) {
      const t = performance.now();
      while (search.result === undefined && performance.now() - t < 12) search.step();
      await new Promise(requestAnimationFrame);
      if (run !== hintRun) return $('b-hint').classList.remove('busy');
    }
    $('b-hint').classList.remove('busy');
    if (search.result?.length) {
      plan = search.result;
      return point(plan[0]);
    }
    const best = R.ideas(S.st)[0];
    if (!best) return toast('Полезных ходов не осталось. Отмените несколько или начните заново.', 6000);
    toast('Выигрышный путь отсюда не нашёлся. Показываю обычный ход.', 4500);
    point(best.m);
  }

  function point(m) {
    if (R.isDraw(m)) {
      const p = S.st.p[0];
      table.ghost(cur === 'klondike' && p.length ? [R.last(p)] : [], cur === 'klondike' && p.length ? 1 : 0);
      return say('Подсказка: откройте колоду');
    }
    const ids = S.st.p[m[0]].slice(-m[1]);
    table.ghost(ids, m[2]);
    say(`Подсказка: ${cardName(ids[0])}, ${pileName(m[2])}`);
  }

  // ---------- строка состояния ----------
  const clock = t => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;

  function status() {
    $('s-time').textContent = clock(S.time);
    $('s-moves').textContent = S.st.n;
    $('s-name').textContent = cur === 'freecell' ? 'В доме' : 'Счёт';
    $('s-score').textContent = cur === 'freecell' ? `${R.homeCount(S.st)}/52` : S.st.score;
    $('b-undo').disabled = !S.log.length || S.won;
    $('b-redo').disabled = !S.redo.length || S.won;
    $('b-hint').disabled = S.won;
    $('b-finish').hidden = S.won || !R.finish(S.st);
  }

  setInterval(() => {
    if (!S || S.won || !S.log.length || document.hidden || document.querySelector('dialog[open]')) return;
    S.time++;
    $('s-time').textContent = clock(S.time);
    if (S.time % 5 === 0) save();
  }, 1000);
  addEventListener('pagehide', save);

  function toast(text, ms = 2600) {
    clearTimeout(toastTimer);
    $('toast').hidden = true;
    $('toast').textContent = text;
    requestAnimationFrame(() => { $('toast').hidden = false; });
    toastTimer = setTimeout(hush, ms);
  }
  function hush() { clearTimeout(toastTimer); $('toast').hidden = true; }
  function say(text) { $('say').textContent = text; }

  const cardName = id => (S.st.up[id] ? `${RANKS[id % 13]} ${SUITS[R.suit(S.st, id)]}` : 'Закрытая карта');
  function pileName(i) {
    const G = R.GAMES[cur], t = G.types[i];
    if (t === 'col') return `столбец ${i - G.cols[0] + 1}`;
    if (t === 'cell') return `ячейка ${i + 1}`;
    return { stock: 'колода', waste: 'открытые карты', home: 'дом' }[t];
  }

  // ---------- мышь и касание ----------
  const cv = $('table');
  let press = null, rightUp = -1e9;
  const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

  function draw() {
    if (R.canDraw(S.st)) return play(R.DRAW);
    Sound.no();
    if (cur === 'spider' && S.st.p[0].length) toast('Сначала займите пустые столбцы, потом раздавайте.');
    return false;
  }

  // Нажатие без перетаскивания: карта сама ищет место.
  function tap(pile, idx) {
    const t = R.GAMES[cur].types[pile];
    if (t === 'stock') return draw();
    if (idx < 0) return false;
    const ids = S.st.p[pile].slice(idx);
    if (R.canPick(S.st, pile, idx)) {
      const to = R.autoTarget(S.st, pile, ids.length);
      if (to >= 0) return play([pile, ids.length, to]);
    }
    if (!S.st.up[ids[0]]) return false;
    Sound.no();
    table.shake(ids);
    return false;
  }

  cv.addEventListener('pointerdown', e => {
    Sound.unlock();
    table.focus = null;
    // Правая кнопка двигает карты как левая, а на пустом месте собирает всё в дома.
    if ((e.button !== 0 && e.button !== 2) || press || table.busy || !S || S.won) return;
    const [x, y] = at(e), h = table.hit(x, y), right = e.button === 2;
    if (!h && !right) return table.wake();
    const blank = right && (!h || (h.idx < 0 && R.GAMES[cur].types[h.pile] !== 'stock'));
    press = { ...h, x, y, id: e.pointerId, right, blank, drag: false, can: !blank && R.canPick(S.st, h.pile, h.idx) };
    try { cv.setPointerCapture(e.pointerId); } catch { /* указатель уже отпущен */ }
    table.ghostFx = null;
    table.wake();
  });

  cv.addEventListener('pointermove', e => {
    const [x, y] = at(e);
    if (!press) {
      const h = !table.busy && S && !S.won && e.pointerType === 'mouse' ? table.hit(x, y) : null;
      const live = h && (R.GAMES[cur].types[h.pile] === 'stock' ? R.canDraw(S.st) : R.canPick(S.st, h.pile, h.idx));
      cv.style.cursor = live ? 'pointer' : 'default';
      const id = live ? h.id : -1;
      if (id !== table.hover) { table.hover = id; table.wake(); }
      return;
    }
    if (e.pointerId !== press.id) return;
    if (!press.drag) {
      if (!press.can || Math.hypot(x - press.x, y - press.y) < 6) return;
      press.drag = true;
      press.ids = S.st.p[press.pile].slice(press.idx);
      table.hover = -1;
      table.grab(press.ids, press.x, press.y);
      cv.style.cursor = 'grabbing';
      Sound.lift();
    }
    table.pull(x, y);
    table.mark = target();
  });

  function target() {
    const n = press.ids.length, G = R.GAMES[cur];
    for (let to of table.under()) {
      if (G.types[to] === 'home' && cur !== 'spider') to = G.homes[R.suit(S.st, press.ids[0])];
      if (R.canDrop(S.st, press.pile, n, to)) return to;
    }
    return -1;
  }

  function release(e, cancel) {
    if (!press || e.pointerId !== press.id) return;
    const p = press;
    if (p.right) rightUp = performance.now();
    if (p.drag) {
      const to = cancel ? -1 : target();
      press = null;
      cv.style.cursor = 'default';
      if (to < 0 || !play([p.pile, p.ids.length, to])) table.update(S.st);
      return;
    }
    press = null;
    if (!cancel) p.blank ? collect() : tap(p.pile, p.idx);
  }
  cv.addEventListener('pointerup', e => release(e, false));
  cv.addEventListener('pointercancel', e => release(e, true));
  cv.addEventListener('pointerleave', () => { if (!press && table.hover >= 0) { table.hover = -1; table.wake(); } });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  // Карту могли отпустить правой кнопкой над шапкой или панелью: меню браузера не нужно и там.
  addEventListener('contextmenu', e => { if (press?.right || performance.now() - rightUp < 300) e.preventDefault(); });

  table.on.land = (type, k) => {
    Sound.slap();
    if (type === 'home' && !table.fx && (cur !== 'spider' || k.id % 13 === 12)) {
      Sound.pluck(k.id % 13, 0.16);
      table.burst(k);
    }
  };

  // ---------- клавиатура ----------
  function move(dx, dy) {
    const G = R.GAMES[cur], f = table.focus;
    if (!f) {
      const c = G.cols.find(i => S.st.p[i].length) ?? G.cols[0];
      table.focus = { pile: c, idx: Math.max(0, S.st.p[c].length - 1) };
    } else if (dx) {
      const isCol = G.types[f.pile] === 'col', row = isCol ? G.cols : G.types.flatMap((t, i) => (t === 'col' ? [] : [i]));
      const pile = row[(row.indexOf(f.pile) + dx + row.length) % row.length];
      table.focus = { pile, idx: Math.max(0, S.st.p[pile].length - 1) };
    } else if (G.types[f.pile] === 'col') {
      const idx = Math.min(f.idx, S.st.p[f.pile].length - 1) + dy;
      if (idx >= 0 && (idx < S.st.p[f.pile].length) && S.st.up[S.st.p[f.pile][idx]]) f.idx = idx;
      else if (dy < 0) {
        const x = table.piles[f.pile].x, tops = table.piles.flatMap((p, i) => (p.t === 'col' ? [] : [i]));
        const pile = tops.sort((a, b) => Math.abs(table.piles[a].x - x) - Math.abs(table.piles[b].x - x))[0];
        table.focus = { pile, idx: Math.max(0, S.st.p[pile].length - 1) };
      }
    } else if (dy > 0) {
      const x = table.piles[f.pile].x;
      const pile = [...G.cols].sort((a, b) => Math.abs(table.piles[a].x - x) - Math.abs(table.piles[b].x - x))[0];
      table.focus = { pile, idx: Math.max(0, S.st.p[pile].length - 1) };
    }
    const { pile, idx } = table.focus, id = S.st.p[pile][idx];
    say(`${id === undefined ? 'Пусто' : cardName(id)}, ${pileName(pile)}`);
    table.wake();
  }

  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || !S || e.altKey) return;
    const mod = e.ctrlKey || e.metaKey, onTable = e.target === cv || e.target === document.body;
    const run = fn => { e.preventDefault(); Sound.unlock(); fn(); };
    // Удержание клавиши не должно раздавать колоду за колодой.
    if (e.key === 'F2') return run(() => e.repeat || begin(cur, S.mode, e.shiftKey ? S.seed : pickSeed(cur, S.mode)));
    if (e.code === 'KeyZ') return run(e.shiftKey ? redo : undo);
    if (e.code === 'KeyY') return run(redo);
    if (mod) return;
    if (e.code === 'KeyH') return run(hint);
    if (e.code === 'KeyN') return run(() => openDialog('d-new'));
    if (table.busy || S.won || !onTable) return;
    if (e.code === 'KeyD') return run(() => cur !== 'freecell' && draw());
    const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (arrow) return run(() => move(...arrow));
    if ((e.key === 'Enter' || e.key === ' ') && table.focus) run(() => {
      const f = table.focus;
      const i = Math.min(f.idx, S.st.p[f.pile].length - 1);
      if (tap(f.pile, i)) table.focus = { pile: f.pile, idx: Math.max(0, S.st.p[f.pile].length - 1) };
    });
  });

  // ---------- окна ----------
  const radio = (name, value, on, html) => `<label><input type="radio" name="${name}" value="${value}" ${on ? 'checked' : ''}><span>${html}</span></label>`;

  function openDialog(id) {
    if (id === 'd-new') fillNew();
    if (id === 'd-look') fillLook();
    if (id === 'd-stats') fillStats();
    if (id === 'd-rules') {
      $('rules-t').textContent = `Правила: ${NAMES[cur]}`;
      for (const d of document.querySelectorAll('[data-rules]')) d.hidden = d.dataset.rules !== cur;
    }
    if (!$(id).open) $(id).showModal();
  }

  const pickedMode = () => Number(document.querySelector('[name=mode]:checked')?.value ?? 0);
  function seedNote() {
    const n = Number($('seed').value), list = DEALS[cur + pickedMode()];
    $('seed-n').textContent = !$('seed').value
      ? list ? 'Случайный расклад из списка, где решение уже найдено.' : 'Для четырёх мастей раскладов с найденным решением нет: сойдётся ли пасьянс, неизвестно.'
      : list?.includes(n) ? 'Для этого расклада решение найдено.' : 'Для этого расклада решение не проверялось.';
  }
  function fillNew() {
    const modes = MODES[cur];
    $('modes').hidden = cur === 'freecell';
    $('modes').querySelector('legend').textContent = cur === 'spider' ? 'Сложность' : 'Карты из колоды';
    $('modes').querySelector('.pick').innerHTML = Object.entries(modes).map(([v, t]) => radio('mode', v, Number(v) === db.modes[cur], t)).join('');
    $('seed').value = '';
    $('b-restart').textContent = `Заново № ${S.seed}`;
    seedNote();
  }
  $('seed').addEventListener('input', () => { $('seed').value = $('seed').value.replace(/\D/g, ''); seedNote(); });
  $('modes').addEventListener('change', seedNote);
  $('f-new').addEventListener('submit', e => {
    if (e.submitter?.value === 'again') return begin(cur, S.mode, S.seed);
    const mode = pickedMode(), n = Number($('seed').value);
    begin(cur, mode, n > 0 ? n : pickSeed(cur, mode));
  });

  function fillLook() {
    const o = db.opt;
    $('cloths').innerHTML = Object.entries(Table.CLOTHS).map(([k, c]) => radio('cloth', k, k === o.cloth, `<i style="background:linear-gradient(135deg,${c.a},${c.b})"></i>${c.name}`)).join('');
    $('backs').innerHTML = Object.entries(Cards.BACKS).map(([k, b]) => radio('back', k, k === o.back, `<canvas width="186" height="261" data-back="${k}"></canvas>${b.name}`)).join('');
    for (const el of $('backs').querySelectorAll('canvas')) {
      const c = el.getContext('2d');
      c.scale(186 / Cards.W, 261 / Cards.H);
      Cards.paintBack(c, el.dataset.back);
    }
    $('letters').innerHTML = radio('letters', '', !o.russian, 'A K Q J') + radio('letters', '1', o.russian, 'Т К Д В');
    $('o-four').checked = o.four;
    $('o-auto').checked = o.auto;
    $('o-sound').checked = o.sound;
  }
  $('d-look').addEventListener('change', e => {
    const o = db.opt, t = e.target;
    if (t.name === 'cloth') o.cloth = t.value;
    if (t.name === 'back') o.back = t.value;
    if (t.name === 'letters') o.russian = !!t.value;
    if (t.id === 'o-four') o.four = t.checked;
    if (t.id === 'o-auto') o.auto = t.checked;
    if (t.id === 'o-sound') { o.sound = Sound.on = t.checked; Sound.unlock(); }
    look();
    save();
  });

  function look() {
    const { cloth, back, russian, four } = db.opt, c = Table.CLOTHS[cloth];
    document.documentElement.style.setProperty('--bar', c.bar);
    document.documentElement.style.setProperty('--key', c.key);
    document.querySelector('meta[name=theme-color]').content = c.bar;
    table.setOptions({ cloth, back, russian, four });
  }

  function fillStats() {
    $('stats').innerHTML = Object.entries(R.GAMES).flatMap(([g, G]) => G.modes.map(m => {
      const st = db.stats[g + m] || { played: 0, won: 0, streak: 0, time: 0 };
      const mode = MODES[g][m] ? `, ${MODES[g][m].toLowerCase()}` : '';
      return `<tr><td>${NAMES[g]}${mode}</td><td>${st.won}&nbsp;из&nbsp;${st.played}</td><td>${st.streak}</td><td>${st.time ? clock(st.time) : 'нет'}</td></tr>`;
    })).join('');
  }

  for (const [b, d] of [['b-new', 'd-new'], ['b-look', 'd-look'], ['b-rules', 'd-rules'], ['b-stats', 'd-stats']]) $(b).addEventListener('click', () => { Sound.unlock(); openDialog(d); });
  $('b-again').addEventListener('click', () => begin(cur, S.mode, pickSeed(cur, S.mode)));
  $('b-undo').addEventListener('click', undo);
  $('b-redo').addEventListener('click', redo);
  $('b-hint').addEventListener('click', hint);
  $('b-finish').addEventListener('click', finish);
  for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });

  // ---------- запуск ----------
  const fromHash = () => Object.keys(HASH).find(g => HASH[g] === location.hash.slice(1));
  addEventListener('hashchange', () => { const g = fromHash(); if (g && g !== cur) open(g); });

  let lag;
  new ResizeObserver(() => {
    if (!table.s) return;
    clearTimeout(lag);
    lag = setTimeout(() => table.resize(), 60);
  }).observe(cv);

  // Бесплатный Netlify ставит в правый нижний угол свой значок: панель уступает ему место.
  const badge = new ResizeObserver(([e]) => document.body.classList.toggle('badge', e.contentRect.width > 0));
  const seekBadge = () => { const f = $('nl-badge-frame'); if (f) badge.observe(f); };
  for (const el of [document.documentElement, document.body]) new MutationObserver(seekBadge).observe(el, { childList: true });
  seekBadge();

  Sound.on = db.opt.sound;
  look();
  table.resize();
  open(fromHash() || cur);
  // Индексы карт рисуются шрифтом, поэтому после его загрузки перерисовываем колоду.
  document.fonts?.load('40px "Yeseva One"', 'AKQJ10ТКДВ').then(() => table.setOptions({ font: 1 })).catch(() => {});
})();
