/* Копирует игру в app/ и заменяет шрифты Google локальными, чтобы всё работало без интернета. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const from = path.join(__dirname, '..'), to = path.join(__dirname, 'app');

fs.rmSync(to, { recursive: true, force: true });
fs.mkdirSync(to, { recursive: true });
for (const f of ['style.css', 'js']) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });

const RANGE = {
  cyrillic: 'U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116',
  latin: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122',
};
const fonts = [];
for (const [pkg, family, weights] of [['yeseva-one', 'Yeseva One', [400]], ['golos-text', 'Golos Text', [400, 500, 600]]]) {
  const dir = path.join(__dirname, 'node_modules/@fontsource', pkg);
  fs.copyFileSync(path.join(dir, 'LICENSE'), path.join(to, `${pkg}-LICENSE.txt`));
  for (const weight of weights) for (const [set, range] of Object.entries(RANGE)) {
    fonts.push([family, String(weight), range, fs.readFileSync(path.join(dir, 'files', `${pkg}-${set}-${weight}-normal.woff2`), 'base64')]);
  }
}
// Шрифты грузятся из памяти: загрузка через @font-face в Windows-сборке под Wine не срабатывала.
fs.writeFileSync(path.join(to, 'fonts.js'), `'use strict';
for (const [family, weight, unicodeRange, data] of ${JSON.stringify(fonts)}) {
  document.fonts.add(new FontFace(family, Uint8Array.from(atob(data), c => c.charCodeAt(0)), { weight, unicodeRange }));
}
`);

const html = fs.readFileSync(path.join(from, 'index.html'), 'utf8')
  .replace(/<link rel="preconnect"[^>]*>\n/g, '')
  .replace(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>/, '<script src="fonts.js"></script>');
if (/(?:src|href)="https?:/.test(html)) throw new Error('В index.html осталась ссылка на внешний ресурс');
fs.writeFileSync(path.join(to, 'index.html'), html);
