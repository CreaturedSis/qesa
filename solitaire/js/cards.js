/* Рисует лица и рубашки карт в растровые заготовки. Система координат карты: 250 × 350. */
(function () {
  'use strict';
  const W = 250, H = 350, TAU = Math.PI * 2;
  const FONT = '"Yeseva One", Georgia, serif';
  const INK = '#1d1b26', RED = '#c2203a', PAPER = '#fbf6ec', WHITE = '#fffdf7';
  const LATIN = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const RUS = ['Т', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'В', 'Д', 'К'];

  // Масти в квадрате от -50 до 50.
  const SUIT = [
    'M0-50C8-32 45-14 45 13C45 32 24 40 7 25C8 36 13 44 21 49L-21 49C-13 44-8 36-7 25C-24 40-45 32-45 13C-45-14-8-32 0-50Z',
    'M0 48C-9 32-47 6-47-19C-47-38-34-47-23-47C-12-47-4-40 0-29C4-40 12-47 23-47C34-47 47-38 47-19C47 6 9 32 0 48Z',
    'M0-49C14-49 24-39 24-26C24-19 21-13 16-8C32-13 47-2 47 14C47 29 35 37 24 37C15 37 9 32 6 26C7 36 12 44 20 49L-20 49C-12 44-7 36-6 26C-9 32-15 37-24 37C-35 37-47 29-47 14C-47-2-32-13-16-8C-21-13-24-19-24-26C-24-39-14-49 0-49Z',
    'M0-50C10-30 24-13 39 0C24 13 10 30 0 50C-10 30-24 13-39 0C-24-13-10-30 0-50Z',
  ].map(d => new Path2D(d));

  // Кочкор мүйүз: пара бараньих рогов, основа узоров на шырдаке.
  const HORN = new Path2D('M0 46C0 10-2-12-8-24C-15-39-30-46-42-38C-54-30-54-12-42-5C-32 1-21-5-21-15M0 46C0 10 2-12 8-24C15-39 30-46 42-38C54-30 54-12 42-5C32 1 21-5 21-15');

  function horn(c, x, y, size, rot, color, thick = 13) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.scale(size / 100, size / 100);
    c.strokeStyle = color;
    c.lineWidth = thick;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.stroke(HORN);
    c.restore();
  }

  function pip(c, s, x, y, size, color, flip) {
    c.save();
    c.translate(x, y);
    if (flip) c.rotate(Math.PI);
    c.scale(size / 100, size / 100);
    c.fillStyle = color;
    c.fill(SUIT[s]);
    c.restore();
  }

  const suitColor = (s, four) => (four ? [INK, RED, '#0f7a52', '#1f5fbf'] : [INK, RED, INK, RED])[s];

  function shape(c, d, fill, stroke, lw = 1.5) {
    const p = d instanceof Path2D ? d : new Path2D(d);
    if (fill) { c.fillStyle = fill; c.fill(p); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.lineCap = c.lineJoin = 'round'; c.stroke(p); }
  }
  function dot(c, x, y, r, fill, stroke, lw) {
    const p = new Path2D();
    p.arc(x, y, r, 0, TAU);
    shape(c, p, fill, stroke, lw);
  }

  // Наряды фигур по мастям: халат, тень халата, отделка, фон.
  const DRESS = [
    { robe: '#24406f', dark: '#182c50', trim: '#35b3a8', gem: '#d8344c', sky: '#dbe6ea' },
    { robe: '#b3253f', dark: '#87182d', trim: '#f0b13c', gem: '#1f6f86', sky: '#f7dfd2' },
    { robe: '#1d6a5f', dark: '#124a43', trim: '#e2574c', gem: '#f0b13c', sky: '#dcebe2' },
    { robe: '#d2552f', dark: '#a03c1f', trim: '#23407a', gem: '#35b3a8', sky: '#f8e6cb' },
  ];
  const SKIN = '#edbf96', SKIN2 = '#d79e74', HAIR = '#2a2026', LINE = '#33212a';

  // Тундук: круг юрты с перекрещенными жердями, стоит за головой как нимб.
  function tunduk(c, x, y, r, color, back) {
    dot(c, x, y, r, back, color, 3.4);
    c.save();
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.clip();
    for (const a of [0, Math.PI / 2]) {
      c.save();
      c.translate(x, y);
      c.rotate(a + Math.PI / 4);
      for (const k of [-1, 0, 1]) shape(c, `M${-r} ${k * 8}Q0 ${k * 16} ${r} ${k * 8}`, null, color, 2);
      c.restore();
    }
    c.restore();
  }

  function robe(c, d, wide) {
    shape(c, `M${-wide} 8C${-wide + 2}-26 -50-42 -17-47L17-47C50-42 ${wide - 2}-26 ${wide} 8Z`, d.robe);
    shape(c, `M17-47C50-42 ${wide - 2}-26 ${wide} 8L26 8C30-14 27-34 13-46Z`, d.dark);
    horn(c, -46, -12, 30, -0.35, d.trim, 12);
    horn(c, 46, -12, 30, 0.35, d.trim, 12);
  }

  function face(c, y, rx, ry) {
    shape(c, `M-9 ${y + ry - 8}L-10 ${y + ry + 14}L10 ${y + ry + 14}L9 ${y + ry - 8}Z`, SKIN2);
    const p = `M${-rx} ${y - ry * 0.4}C${-rx} ${y + ry * 0.45} ${-rx * 0.55} ${y + ry} 0 ${y + ry}C${rx * 0.55} ${y + ry} ${rx} ${y + ry * 0.45} ${rx} ${y - ry * 0.4}L${rx} ${y - ry}L${-rx} ${y - ry}Z`;
    shape(c, p, SKIN);
    c.save();
    c.clip(new Path2D(p));
    shape(c, `M${rx * 0.35} ${y - ry}C${rx * 0.75} ${y - 4} ${rx * 0.5} ${y + ry * 0.6} ${rx * 0.1} ${y + ry}L${rx * 2} ${y + ry}L${rx * 2} ${y - ry}Z`, SKIN2);
    c.restore();
  }

  function eyes(c, y, dx, brow, lash) {
    for (const k of [-1, 1]) {
      shape(c, `M${k * (dx - 5.5)} ${y + 0.8}Q${k * dx} ${y - 4.6} ${k * (dx + 6)} ${y - 1.4}Q${k * dx} ${y + 3.4} ${k * (dx - 5.5)} ${y + 0.8}Z`, WHITE);
      dot(c, k * dx + 0.4, y - 0.6, 2.3, LINE);
      shape(c, `M${k * (dx - 5.8)} ${y + 0.6}Q${k * dx} ${y - 5.4} ${k * (dx + (lash ? 8 : 6))} ${y - (lash ? 3 : 1.6)}`, null, LINE, lash ? 2 : 1.5);
      shape(c, `M${k * (dx - 6)} ${y - 7}Q${k * dx} ${y - 11.5} ${k * (dx + 7.5)} ${y - 7.6}`, null, HAIR, brow);
    }
    shape(c, `M-1.5 ${y}Q-3.8 ${y + 9} -2.8 ${y + 10.6}Q0 ${y + 12.4} 3 ${y + 10.4}`, null, '#a8674a', 1.5);
  }

  function king(c, d) {
    tunduk(c, 0, -72, 45, d.trim, 'rgba(255,255,255,.55)');
    // Сабля за плечом.
    shape(c, 'M66 4C80-26 80-62 62-98C88-66 92-26 74 7Z', '#dfe7ea', LINE, 1.3);
    shape(c, 'M54-3L84 10', null, d.gem, 6);
    robe(c, d, 82);
    shape(c, 'M-17-47L0-4L17-47L27-42L4 9L-4 9L-27-42Z', WHITE);
    shape(c, 'M-22-44L-1 7M22-44L1 7', null, d.trim, 3);
    face(c, -62, 20, 25);
    // Борода и усы.
    shape(c, 'M-20-68C-23-44-14-25 0-14C14-25 23-44 20-68C17-56 12-52 0-52C-12-52-17-56-20-68Z', '#4a3a3e');
    shape(c, 'M3-52C13-52 17-56 20-68C23-44 14-25 0-14C6-26 8-40 3-52Z', '#362a2e');
    shape(c, 'M0-54C-6-58-14-54-19-46C-11-47-5-47 0-50C5-47 11-47 19-46C14-54 6-58 0-54Z', '#2c2226');
    shape(c, 'M-4-45Q0-42.6 4-45', null, '#b5525a', 2.4);
    eyes(c, -68, 9.4, 3);
    // Ак калпак.
    shape(c, 'M-25-79C-19-97-13-113-3-118L3-118C13-113 19-97 25-79C10-86-10-86-25-79Z', WHITE, LINE, 1.3);
    shape(c, 'M3-118C13-113 19-97 25-79C19-81.6 14-83 9-84C12-98 10-110 3-118Z', '#e2dccf');
    shape(c, 'M0-117L0-85', null, LINE, 1.1);
    horn(c, -9.5, -92, 14, -0.2, LINE, 12);
    horn(c, 10, -92, 14, 0.2, LINE, 12);
    shape(c, 'M-30-74C-18-88 18-88 30-74L26-88C14-96-14-96-26-88Z', '#231c26', LINE, 1);
    shape(c, 'M1-118C9-119 12-114 12-107', null, LINE, 1.6);
    shape(c, 'M9.5-108L14.5-108L13.6-97L10.4-97Z', d.gem);
  }

  function queen(c, d) {
    tunduk(c, 0, -70, 45, d.trim, 'rgba(255,255,255,.55)');
    robe(c, d, 78);
    // Нагрудник с серебром.
    shape(c, 'M-25-44C-26-14-15 4 0 10C15 4 26-14 25-44Z', d.trim);
    shape(c, 'M-20-40C-20-16-12-2 0 3C12-2 20-16 20-40Z', WHITE);
    horn(c, 0, -10, 24, 0, d.gem, 12);
    // Элечек: намотанное белое полотно вокруг лица.
    shape(c, 'M-24-92C-31-60-25-34 0-27C25-34 31-60 24-92Z', WHITE, LINE, 1.2);
    shape(c, 'M8-28C24-36 31-60 24-92L17-92C24-62 20-40 8-28Z', '#e2dccf');
    face(c, -62, 17, 22);
    shape(c, 'M-5.5-47.6Q-2.6-50.2 0-48.8Q2.6-50.2 5.5-47.6Q0-42.8-5.5-47.6Z', '#c22f47');
    dot(c, -11.5, -53, 3.2, 'rgba(214,84,76,.35)');
    dot(c, 11.5, -53, 3.2, 'rgba(190,66,60,.35)');
    eyes(c, -64, 8, 2, true);
    shape(c, 'M-39-88C-41-108-22-119 0-119C22-119 41-108 39-88C38-78 24-75 0-75C-24-75-38-78-39-88Z', WHITE, LINE, 1.3);
    shape(c, 'M10-119C31-116 41-104 39-88C38-79 27-76 12-75.4C28-86 28-106 10-119Z', '#e2dccf');
    for (const y of [-110, -101, -92]) shape(c, `M${-37 + (y + 92) * -0.5} ${y + 5}Q0 ${y - 9} ${37 + (y + 92) * 0.5} ${y + 5}`, null, '#b9ae9d', 1.2);
    shape(c, 'M-38-83Q0-93 38-83L36-77Q0-87-36-77Z', d.robe);
    for (let x = -28; x <= 28; x += 8) dot(c, x, -82.6 - 2.4 * (1 - (x * x) / 900), 1.9, d.trim);
    for (const k of [-1, 1]) {
      shape(c, `M${k * 25}-76L${k * 25}-54`, null, '#8f9aa3', 1.6);
      for (const y of [-70, -62, -54]) dot(c, k * 25, y, 2.6, '#e6ecef', '#8f9aa3', 1);
    }
    // Тюльпан в руке.
    shape(c, 'M58 10C57-14 60-30 66-48M60-18C66-24 74-26 80-24C76-16 68-12 60-12', null, '#2f7a55', 3);
    shape(c, 'M66-46C54-50 53-66 57-76L64-68L68-80L73-68L80-75C82-62 78-49 66-46Z', d.gem, LINE, 1.2);
    shape(c, 'M66-46C78-49 82-62 80-75L73-68C74-60 72-52 66-46Z', 'rgba(0,0,0,.18)');
    shape(c, 'M48-2C50-12 60-16 67-10C70-6 68 2 62 6L50 8Z', SKIN, LINE, 1.1);
  }

  function jack(c, d) {
    tunduk(c, -4, -70, 45, d.trim, 'rgba(255,255,255,.55)');
    robe(c, d, 76);
    shape(c, 'M-17-47C-10-34 8-22 24 8L12 8C-2-14-18-28-27-42Z', d.trim);
    shape(c, 'M-17-47L0-32L17-47L10-52L-10-52Z', WHITE);
    dot(c, 1, -16, 2.6, WHITE);
    dot(c, 11, -1, 2.6, WHITE);
    c.save();
    c.translate(-4, 0);
    shape(c, 'M-20-80C-23-62-22-54-17-48L-14-60L-14-80ZM20-80C23-62 22-54 17-48L14-60L14-80Z', HAIR);
    face(c, -62, 17.5, 23);
    shape(c, 'M-5-48Q1-44.6 7-49', null, '#b5525a', 2.4);
    eyes(c, -65, 8.4, 2.6);
    // Тебетей: бархатный верх, меховая опушка, перо филина.
    shape(c, 'M12-98C22-112 30-118 38-119C36-108 28-98 18-92Z', WHITE, LINE, 1);
    shape(c, 'M14-95L34-116M22-104L30-104M26-109L33-109', null, '#8b6b4a', 1.5);
    shape(c, 'M-21-86C-21-106-10-114 0-115C10-114 21-106 21-86Z', d.robe, LINE, 1.2);
    shape(c, 'M4-114.6C12-113 21-104 21-86L8-86C12-98 10-108 4-114.6Z', d.dark);
    horn(c, -3, -98, 19, 0, d.trim, 13);
    const fur = new Path2D('M-27-80C-30-88-24-93-19-91C-16-95-10-95-8-92C-5-96 2-96 4-92C8-96 13-95 15-91C20-94 28-90 27-82C29-76 24-72 19-74C15-70 9-71 7-74C3-71-3-71-6-74C-9-71-15-71-17-74C-23-71-28-74-27-80Z');
    shape(c, fur, '#7a5236', LINE, 1.1);
    for (let x = -22; x <= 20; x += 7) shape(c, `M${x}-88Q${x + 1.5}-83 ${x - 1}-77`, null, '#a67a55', 1.5);
    c.restore();
    // Беркут на перчатке.
    shape(c, 'M36 8C40-8 50-16 62-18L70-8C64 0 60 4 58 10Z', '#8b5a35', LINE, 1.2);
    shape(c, 'M62-20C46-34 44-62 58-76C74-74 80-50 74-26L82-4L70-10L62-20Z', '#5b3a28', LINE, 1.2);
    shape(c, 'M66-66C78-54 80-38 74-24L80-6L69-14C62-30 62-50 66-66Z', '#40281d');
    shape(c, 'M54-46Q58-42 62-46M53-38Q57-34 61-38M56-30Q60-26 64-30', null, '#c0906a', 1.6);
    shape(c, 'M50-72C48-86 58-94 67-90C75-86 75-74 68-68C60-64 52-66 50-72Z', '#a8743f', LINE, 1.2);
    shape(c, 'M52-82C44-83 41-78 42-71C46-75 49-75 52-74Z', '#f0b13c', LINE, 1);
    dot(c, 57.5, -81, 2.3, WHITE);
    dot(c, 57, -81, 1.4, '#17110f');
    shape(c, 'M60-20L58-11M66-18L66-9', null, '#f0b13c', 2.6);
  }

  const FIGURE = { 11: jack, 12: queen, 13: king };

  function court(c, r, s, color) {
    const d = DRESS[s], x = 41, y = 57, w = 168, h = 236;
    c.save();
    const box = new Path2D();
    box.roundRect(x, y, w, h, 9);
    c.fillStyle = d.sky;
    c.fill(box);
    c.clip(box);
    for (const k of [0, 1]) {
      c.save();
      c.translate(125, 175);
      c.rotate(k * Math.PI);
      c.beginPath();
      c.rect(-90, -125, 180, 125);
      c.clip();
      FIGURE[r](c, d);
      pip(c, s, -64, -96, 28, color);
      c.restore();
    }
    // Тканый пояс закрывает стык половин.
    c.fillStyle = d.trim;
    c.fillRect(x, 167, w, 16);
    c.fillStyle = PAPER;
    c.fillRect(x, 169, w, 12);
    for (let i = 0; i < 14; i++) {
      const px = x + i * 12;
      shape(c, `M${px} 175L${px + 6} 169.6L${px + 12} 175L${px + 6} 180.4Z`, i % 2 ? d.robe : d.gem);
    }
    c.restore();
    shape(c, box, null, color, 2.2);
  }

  const L = 80, M = 125, Q = 170;
  const PIPS = {
    2: [[M, 92], [M, 258]], 3: [[M, 92], [M, 175], [M, 258]],
    4: [[L, 92], [Q, 92], [L, 258], [Q, 258]], 5: [[L, 92], [Q, 92], [M, 175], [L, 258], [Q, 258]],
    6: [[L, 92], [Q, 92], [L, 175], [Q, 175], [L, 258], [Q, 258]],
    7: [[L, 92], [Q, 92], [M, 133], [L, 175], [Q, 175], [L, 258], [Q, 258]],
    8: [[L, 92], [Q, 92], [M, 133], [L, 175], [Q, 175], [M, 217], [L, 258], [Q, 258]],
    9: [[L, 84], [Q, 84], [L, 144], [Q, 144], [M, 175], [L, 206], [Q, 206], [L, 266], [Q, 266]],
    10: [[L, 84], [Q, 84], [M, 114], [L, 144], [Q, 144], [L, 206], [Q, 206], [M, 236], [L, 266], [Q, 266]],
  };

  function text(c, str, x, y, size, max) {
    c.font = `${size}px ${FONT}`;
    c.textBaseline = 'alphabetic';
    const w = c.measureText(str).width, k = Math.min(1, max / w);
    c.save();
    c.translate(x, y);
    c.scale(k, 1);
    c.fillText(str, 0, 0);
    c.restore();
    return w * k;
  }

  function base(c, fill) {
    const p = new Path2D();
    p.roundRect(0.6, 0.6, W - 1.2, H - 1.2, 17);
    c.fillStyle = fill;
    c.fill(p);
    c.strokeStyle = 'rgba(60,30,30,.32)';
    c.lineWidth = 1.4;
    c.stroke(p);
    c.clip(p);
  }

  function paintFace(c, r, s, o) {
    const color = suitColor(s, o.four), label = (o.russian ? RUS : LATIN)[r - 1];
    const g = c.createLinearGradient(0, 0, W * 0.5, H);
    g.addColorStop(0, WHITE);
    g.addColorStop(1, '#f5eddf');
    base(c, g);
    c.fillStyle = color;
    if (o.compact) {
      // На низком экране столбцы сжаты, индекс должен уместиться в узкую полосу.
      text(c, label, 14, o.low ? 62 : 88, o.low ? 74 : 104, 128);
      pip(c, s, 200, o.low ? 37 : 54, o.low ? 56 : 78, color);
      if (r > 10) {
        c.save();
        c.translate(125, 352);
        c.scale(1.62, 1.62);
        FIGURE[r](c, DRESS[s]);
        c.restore();
      } else pip(c, s, 125, 232, r === 1 ? 180 : 142, color);
      return;
    }
    for (const k of [0, 1]) {
      c.save();
      if (k) { c.translate(W, H); c.rotate(Math.PI); }
      const w = text(c, label, 15, 46, 46, 50);
      pip(c, s, 15 + w + 22, 30, 29, color);
      c.restore();
    }
    if (r > 10) return court(c, r, s, color);
    if (r === 1) {
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        horn(c, 125 + Math.sin(a) * 76, 175 - Math.cos(a) * 76, 50, a, s === 0 || s === 2 ? '#d9cfc0' : '#f1cfc6', 9);
      }
      pip(c, s, 125, 175, 124, color);
      horn(c, 125, s === 1 ? 166 : s === 3 ? 175 : 184, 42, 0, PAPER, 10);
      return;
    }
    for (const [x, y] of PIPS[r]) pip(c, s, x, y, 41, color, y > 175);
  }

  const BACKS = {
    kol: { name: 'Иссык-Куль', a: '#17607a', b: '#0e4459', c: '#f4ead9', d: '#e2574c' },
    alma: { name: 'Барбарис', a: '#b3253f', b: '#87182d', c: '#f4ead9', d: '#23407a' },
    kara: { name: 'Кара-Суу', a: '#2b2936', b: '#1c1a25', c: '#e9ddc9', d: '#35b3a8' },
  };

  function paintBack(c, key) {
    const b = BACKS[key];
    base(c, PAPER);
    const p = new Path2D();
    p.roundRect(11, 11, W - 22, H - 22, 9);
    c.fillStyle = b.a;
    c.fill(p);
    c.save();
    c.clip(p);
    // Поле ромбов с рогами, по кромке зубцы.
    for (let j = -1; j <= 4; j++) for (let i = -1; i <= 3; i++) {
      const x = 125 + (i - 1) * 76, y = 175 + (j - 1.5) * 82 + 41;
      shape(c, `M${x} ${y - 41}L${x + 38} ${y}L${x} ${y + 41}L${x - 38} ${y}Z`, (i + j) & 1 ? b.b : b.d);
      for (const k of [0, 1]) horn(c, x, y + (k ? 14 : -14), 29, k * Math.PI, b.c, 13);
      shape(c, `M${x + 38} ${y + 27}L${x + 50} ${y + 41}L${x + 38} ${y + 55}L${x + 26} ${y + 41}Z`, b.c);
      dot(c, x + 38, y + 41, 5, b.d);
    }
    const n = 16, m = 23, tw = (W - 22) / n, th = (H - 22) / m;
    c.fillStyle = PAPER;
    for (let i = 0; i < n; i++) for (const y of [11, H - 11]) {
      const q = y === 11 ? 1 : -1;
      shape(c, `M${11 + i * tw} ${y}L${11 + (i + 1) * tw} ${y}L${11 + (i + 0.5) * tw} ${y + q * 9}Z`, PAPER);
    }
    for (let i = 0; i < m; i++) for (const x of [11, W - 11]) {
      const q = x === 11 ? 1 : -1;
      shape(c, `M${x} ${11 + i * th}L${x} ${11 + (i + 1) * th}L${x + q * 9} ${11 + (i + 0.5) * th}Z`, PAPER);
    }
    c.restore();
  }

  function canvas(w, h) {
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(w);
    cv.height = Math.ceil(h);
    return cv;
  }

  // Набор спрайтов под конкретный размер карты в пикселях устройства.
  function build(pw, ph, o) {
    const draw = fn => {
      const cv = canvas(pw, ph), c = cv.getContext('2d');
      c.scale(cv.width / W, cv.height / H);
      fn(c);
      return cv;
    };
    const faces = [0, 1, 2, 3].map(s => Array.from({ length: 13 }, (_, i) => draw(c => paintFace(c, i + 1, s, o))));
    const back = draw(c => paintBack(c, o.back));
    const pad = Math.round(pw * 0.3);
    const shadow = canvas(pw + pad * 2, ph + pad * 2), c = shadow.getContext('2d');
    c.shadowColor = 'rgba(28,3,9,.85)';
    c.shadowBlur = pad * 0.55;
    c.shadowOffsetX = pw * 4;
    c.fillStyle = '#000';
    c.beginPath();
    c.roundRect(pad - pw * 4, pad, pw, ph, pw * 0.07);
    c.fill();
    return { faces, back, shadow, pad, pw, ph };
  }

  window.Cards = { W, H, FONT, SUIT, BACKS, build, paintFace, paintBack, horn, pip, shape, canvas, suitColor, LATIN, RUS };
})();
