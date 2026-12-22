/* Окно приложения для Windows. Сама игра лежит в app/, её собирает prepare.js. */
'use strict';
const { app, BrowserWindow, Menu, screen } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

app.setPath('userData', path.join(app.getPath('appData'), 'Pasyansy'));
const STATE = path.join(app.getPath('userData'), 'window.json');
let win = null;

function savedBounds() {
  try {
    const b = JSON.parse(fs.readFileSync(STATE, 'utf8'));
    // Монитор могли отключить: окно за пределами экранов не открываем.
    const seen = screen.getAllDisplays().some(({ workArea: a }) =>
      b.x < a.x + a.width - 80 && b.x + b.width > a.x + 80 && b.y >= a.y - 10 && b.y < a.y + a.height - 80);
    return seen ? b : {};
  } catch {
    return {};
  }
}

function open() {
  const { maximized, ...bounds } = savedBounds();
  win = new BrowserWindow({
    width: 1280, height: 840, ...bounds,
    minWidth: 380, minHeight: 420,
    backgroundColor: '#34080f',
    title: 'Пасьянсы на кошме',
    show: false,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  if (maximized) win.maximize();
  // При сбойном видеодрайвере первый кадр может не прийти: через две секунды показываем окно и без него.
  const reveal = () => { if (win && !win.isVisible()) win.show(); };
  win.once('ready-to-show', reveal);
  setTimeout(reveal, 2000);
  win.on('close', () => {
    try { fs.writeFileSync(STATE, JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() })); } catch { /* размер окна не сохранится */ }
  });
  win.on('closed', () => { win = null; });

  const page = win.webContents;
  page.setWindowOpenHandler(() => ({ action: 'deny' }));
  page.on('will-navigate', e => e.preventDefault());
  page.session.setPermissionRequestHandler((_, __, done) => done(false));
  page.on('before-input-event', (e, k) => {
    if (k.type === 'keyDown' && k.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
  win.loadFile(path.join(__dirname, 'app/index.html'));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  Menu.setApplicationMenu(null);
  app.whenReady().then(open);
  app.on('window-all-closed', () => app.quit());
}
