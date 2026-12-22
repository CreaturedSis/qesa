/* Отбирает номера раскладов, которые решатель довёл до победы, и пишет их в js/deals.js.
   Запуск: node solitaire/tools/verify-deals.js */
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

// [игра, вариант, ширина луча, сколько раскладов нужно].
// «Паук» в четыре масти сюда не входит: на ширине до 1500 поиск почти не находит решений.
const JOBS = [
  ['klondike', 1, 150, 300], ['klondike', 3, 150, 300], ['freecell', 0, 100, 300],
  ['spider', 1, 200, 200], ['spider', 2, 200, 120],
];

if (isMainThread) {
  const out = {}, width = {};
  (async () => {
    for (const [g, m, w, need] of JOBS) {
      const ok = [], t = Date.now();
      let seed = 0;
      await Promise.all(Array.from({ length: os.cpus().length }, () => new Promise((res, rej) => {
        const wk = new Worker(__filename, { workerData: { g, m, w } });
        const give = () => (ok.length < need ? wk.postMessage(++seed) : wk.terminate().then(res));
        wk.on('message', r => { if (r.ok) ok.push(r.seed); give(); });
        wk.on('error', rej);
        give();
      })));
      out[g + m] = ok.sort((a, b) => a - b).slice(0, need);
      width[g + m] = w;
      console.log(g, m, `${ok.length} из ${seed}`, `${Math.round((Date.now() - t) / 1000)} с`);
    }
    fs.writeFileSync(path.join(__dirname, '../js/deals.js'),
      '/* Номера раскладов с найденным решением. Файл создаёт tools/verify-deals.js. */\n' +
      '(function (root) {\n  const DEALS = {\n' +
      Object.entries(out).map(([k, v]) => `    ${k}: [${v}],\n`).join('') +
      `    width: ${JSON.stringify(width)},\n  };\n` +
      "  if (typeof module !== 'undefined' && module.exports) module.exports = DEALS;\n  else root.DEALS = DEALS;\n" +
      "})(typeof self !== 'undefined' ? self : this);\n");
  })();
} else {
  const R = require('../js/rules.js'), { Search } = require('../js/solver.js');
  const { g, m, w } = workerData;
  parentPort.on('message', seed => {
    const line = new Search(R.deal(g, m, seed), w).run();
    let ok = false;
    if (line) {
      const s = R.deal(g, m, seed);
      ok = line.every(mv => R.legal(s, mv) && R.apply(s, mv)) && R.won(s);
    }
    parentPort.postMessage({ seed, ok });
  });
}
