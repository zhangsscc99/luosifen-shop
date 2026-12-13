import { local, line, oval, path, box, gradient, shadow, lettering, drawText } from './renderer.js';
import { food, noodles, porcelain } from './food.js';
import { POT_PRICES, TRASH_LOSS, INGREDIENT_MAP } from './kitchen.js';

const ink = '#321e29';
const gold = '#ffde74';
const metal = c => gradient(c, -67, 0, 134, 0, '#62748a', '#fffcee', '#a3bbcb', '#d4e5e7', '#71819a', '#475770');
const glaze = c => gradient(c, -119, 0, 238, 14, '#281d2b', '#825044', '#482933', '#211b29', '#59373a');

function flame(c, x, y, size) {
  local(c, x, y, size);
  path(c, '#ff5720', '#8c2119', 2, [-4, 22], [-26, 17, -21, 0, -14, -11],
    [-15, -3, -7, 0], [-10, -18, 3, -17, 2, -31], [24, -14, 11, -8, 15, -5],
    [19, -10, 18, -14], [30, 9, 15, 27, -4, 22]);
  path(c, '#ffe354', null, 0, [-4, 21], [-15, 14, -3, 1, 0, -8],
    [3, 4, 17, 7, 7, 20]);
  c.restore();
}

function hob(c, burning, t) {
  shadow(c, 0, 44, 116, 56);
  oval(c, 0, 42, 109, 54, '#2c2630', ink, 4);
  oval(c, 0, 36, 110, 54, metal(c), ink, 3);
  oval(c, 0, 36, 99, 49, burning ? '#ff581f' : '#2c2129', '#665362', 4);
  for (let i = -3; i <= 3; i++) {
    const y = 78 - i * i * 2.4;
    if (burning) flame(c, i * 28, y, .58 + .19 * Math.sin(t * 16 + i * 4));
    else box(c, i * 28 - 7, y, 14, 7, 3, '#8f7780', ink);
  }
}

function steam(c, t, boiling, burnt) {
  const count = boiling ? 6 : 3;
  for (let i = 0; i < count; i++) {
    const phase = (t * (boiling ? 1.25 : .76) + i * .36) % 1;
    const x = (i - (count - 1) / 2) * 25;
    const sway = Math.sin(phase * 6 + i) * 19;
    const y = -24 - phase * 89;
    c.save();
    c.globalAlpha = Math.sin(phase * Math.PI) * .74;
    const curve = [[x, y], [x + sway, y - 14, x - sway, y - 32, x + 4, y - 55]];
    line(c, burnt ? '#25233177' : '#fff5d845', 19, ...curve);
    line(c, burnt ? '#332b37' : '#fffff7', 6, ...curve);
    c.restore();
  }
}

function filling(c, p, t, boiling, hot) {
  const wave = hot ? Math.sin(t * (boiling ? 16 : 7)) * (boiling ? 3.8 : 1.6) : 0;
  const chili = p.chiliSpoons;
  oval(c, 0, 3 + wave, 101, 53, gradient(c, 0, -50, 0, 116,
    chili ? '#9f2411' : '#aa4717', chili ? '#ff5620' : '#ffb52d', '#ffdb77'), '#ffcd72', 3);
  local(c, 0, wave);
  for (let i = 0; i < 44; i++) {
    const a = i * 2.4;
    const d = Math.sqrt(i / 44);
    oval(c, Math.sin(a) * d * 95, Math.cos(a) * d * 48 + 4, 2 + i % 6, 2 + i % 4,
      i % 3 ? '#ffec8e' : '#e86916', '#ffb435', 1);
  }
  if (p.stage !== 'broth') noodles(c, 0, 6, 172);
  // Separate islands leave a visible edge of each ingredient after later additions.
  const spots = [[-65, 1], [-38, -20], [0, -26], [39, -20], [68, 2]];
  let base = 0, extra = 0;
  for (const id of p.added) {
    const drop = id === p.lastAddedId && p.stage === 'seasoning' ? Math.min(1, p.flashTimer / .2) : 0;
    if (drop) local(c, 0, -42 * drop * (2 - drop));
    if (id === 'cong' || id === 'xiangcai') {
      food(c, id, id === 'cong' ? -28 : 29, 39, 42);
    } else if (INGREDIENT_MAP[id].group === 'extra') {
      food(c, id, extra++ ? 31 : -19, 9, 61);
    } else {
      const pos = spots[base++];
      if (pos) food(c, id, pos[0], pos[1], 46);
    }
    if (drop) c.restore();
  }
  if (p.lastAddedId === 'chili' && p.flashTimer > 0 && p.stage === 'seasoning') {
    const y = -p.flashTimer * 320;
    line(c, '#d7220d', 8, [17, y - 20], [15, y]);
    line(c, '#ffbd40', 2, [15, y - 18], [14, y - 5]);
  }
  for (let i = 0; i < chili * 12; i++) {
    const a = i * 2.4;
    const x = Math.sin(a) * (71 + 16 * Math.cos(i));
    const y = 7 + Math.cos(a) * (46 + 9 * Math.sin(i));
    oval(c, x, y, 7 + i % 6, 4 + i % 5, '#e22c08eb', '#ff8a10', 1.7);
    oval(c, x - 3, y - 2, 3, 1.6, '#ffcf57');
  }
  if (hot) {
    for (let i = 0; i < (boiling ? 38 : 12); i++) {
      const f = (t * (boiling ? 2.6 : 1.4) + i * .33) % 1;
      const a = i * 2.4 + t * .54;
      const r = 1 + f * (boiling ? 11 : 6);
      const x = Math.cos(a) * (45 + i % 8 * 7);
      const y = 9 + Math.sin(a) * (23 + i % 6 * 6) - f * 8;
      oval(c, x, y, r, r * .83, '#ffda7755', '#fff6bb', 2.2);
      oval(c, x - r * .32, y - r * .4, r * .33, r * .19, '#fff');
    }
  }
  if (p.stage === 'burnt') oval(c, 0, 0, 102, 56, '#311929cb');
  c.restore();
}

function lid(c, font, p, canBuy, next) {
  oval(c, 0, 0, 108, 62, '#38202c', '#c68058', 3);
  oval(c, 0, -6, 103, 60, gradient(c, -64, -51, 69, 98, '#eea565', '#af5739', '#6e3331', '#43212d'), ink, 4);
  oval(c, 0, -10, 93, 51, null, '#e98854', 3);
  oval(c, 0, -15, 83, 44, null, '#763433', 3);
  line(c, '#ffc982', 5, [-85, -28], [-80, -44, -53, -51]);
  oval(c, 0, -32, 33, 16, '#5c2e29');
  box(c, -20, -54, 40, 28, 10, glaze(c), ink);
  oval(c, 0, -52, 25, 13, '#553036', ink, 3);
  line(c, '#ffca91', 3, [-17, -54], [-9, -63, 10, -59]);
  if (!next) {
    box(c, -10, -61, 20, 19, 9, null, gold, 3);
    box(c, -15, -52, 30, 20, 5, '#dd9047', ink);
    line(c, ink, 4, [0, -46], [0, -40]);
  }
  if (canBuy) oval(c, 0, -7, 103, 59, null, gold, 5);
  lettering(c, font, (next ? '+ ¥' : '¥') + POT_PRICES[p.id], 0, -2, 29, canBuy ? gold : '#fff1cb', '#622c27', 145);
}

export function drawClaypot(c, font, r, p, { selected, animTime: t, canBuy, next, demo }) {
  const d = r.diameter || r.w * .96;
  const boiling = p.stage === 'boiling';
  const hot = boiling || p.stage === 'cooking';
  const bad = p.stage === 'spoiled' || p.stage === 'burnt';
  local(c, r.x + r.w / 2, r.y + r.h * .445, d / 240, Math.min(d / 240, r.h / 185));
  hob(c, hot, t);
  // Dark clay over a turned terracotta foot, with a double rolled glaze lip.
  oval(c, 0, 24, 112, 58, '#ac5330', ink, 4);
  oval(c, 0, 13, 117, 65, glaze(c), ink, 4);
  oval(c, 0, 1, 118, 68, glaze(c), selected ? '#ffdf55' : ink, 4);
  for (const s of [-1, 1]) {
    local(c, 0, 0, s, 1);
    path(c, glaze(c), ink, 3, [77, -36], [112, -71, 136, -49, 113, -14], [99, -3]);
    line(c, '#c88c69', 4, [90, -43], [117, -64, 117, -38]);
    line(c, '#341a20', 7, [98, -37], [114, -49, 109, -30]);
    c.restore();
  }
  oval(c, 0, -4, 115, 67, gradient(c, -102, -49, 163, 103, '#a97258', '#613c43', '#342635', '#976048'), '#271929', 3);
  oval(c, 0, -4, 104, 59, gradient(c, 0, -60, 0, 116, '#140f1c', '#292131', '#59404b'), '#d09365', 2.5);
  oval(c, 0, 17, 89, 38, gradient(c, 0, -20, 0, 80, '#412f3a', '#241b27'), '#5c4147', 2);
  line(c, '#856365', 3, [-91, 7], [-82, -14, -65, -24]);
  if (p.stage !== 'empty') filling(c, p, t, boiling, hot);
  // Paint the inside of the front wall over the food. The bridge lacks clip().
  path(c, glaze(c), null, 0, [-109, 0], [-109, 79, 109, 79, 109, 0],
    [113, 94, -113, 94, -109, 0]);
  oval(c, 0, -4, 105, 60, null, '#a47454', 3);
  line(c, '#ffdfae', 4, [-106, -20], [-91, -53, -41, -62]);
  line(c, '#fff6c9', 4, [-28, -65], [-14, -66]);
  line(c, '#e6ab7b', 3, [65, 46], [94, 34, 103, 20]);
  if (!p.unlocked) lid(c, font, p, canBuy, next);
  if (selected || boiling || bad) {
    oval(c, 0, -3, 118, 70, null, bad ? '#ff482b' : boiling ? '#80ffb2' : '#ffdf53', 4);
    if (!demo) path(c, gold, '#9e4c16', 2, [-14, -81], [14, -81], [0, -63]);
  }
  if (!demo) {
    let label = (p.id + 1) + ' 号锅';
    if (!p.unlocked) label = next ? '买新砂锅' : (p.id + 1) + ' 号锅';
    if (p.stage === 'cooking') label = '开煮 ' + (p.cookDuration - p.cookTimer).toFixed(1) + 's';
    if (boiling) label = '出锅 ' + p.boilTimer.toFixed(1) + 's';
    if (bad) label = p.stage === 'burnt' ? '糊锅' : '做错了·丢垃圾桶';
    const w = label.length > 5 ? 156 : 90;
    box(c, -w / 2, 55, w, 31, 14, bad ? '#bb262b' : boiling ? '#10835a' : selected ? '#ffcd42' : '#462530',
      selected || boiling ? '#fff6a4' : '#c68551', 2);
    drawText(c, font, label, 0, 71, 21, selected && !boiling && !bad ? ink : '#fff6ce', 'center', w - 9);
  }
  if (hot || p.stage === 'burnt') steam(c, t, boiling, !hot);
  c.restore();
}

function stockpot(c) {
  for (const s of [-1, 1]) box(c, s * 59 - 16, -22, 32, 20, 9, metal(c), ink, 3);
  oval(c, 0, 19, 65, 33, metal(c), ink, 3);
  box(c, -65, -24, 130, 47, 5, metal(c));
  for (const x of [-65, 65]) line(c, ink, 3, [x, -21], [x, 20]);
  oval(c, 0, -20, 66, 34, '#51566c', '#352635', 6);
  oval(c, 0, -20, 66, 34, null, '#f0ffff', 3);
  oval(c, 0, -15, 60, 27, '#ffac2f', '#b15e27', 3);
  for (let i = 0; i < 19; i++) {
    oval(c, 48 * Math.cos(i * 6.7), -15 + 19 * Math.sin(i * 3), 4, 2, i % 2 ? '#ffdb67' : '#e27323');
  }
  oval(c, 14, -15, 25, 15, '#7a8298', ink);
  oval(c, 14, -19, 26, 14, '#fff6da', '#394057');
  oval(c, 14, -18, 23, 11, '#ffcd60', '#8691a2');
  line(c, ink, 11, [33, -23], [66, -67]);
  line(c, '#eaf5fa', 6, [33, -23], [66, -67]);
  line(c, '#9a4329', 9, [53, -49], [66, -67]);
}

function basket(c) {
  oval(c, 0, 17, 68, 38, '#c17630', ink, 3);
  box(c, -68, -14, 136, 34, 4, gradient(c, -65, 0, 130, 0, '#bf6b27', '#ffce70', '#bc672a'));
  for (let x = -65; x < 66; x += 10) line(c, '#86401c', 2, [x, -12], [x, 21]);
  oval(c, 0, -12, 69, 38, '#8f4930', '#613021', 4);
  oval(c, 0, -12, 66, 35, null, '#ffce71', 5);
  for (const [x, y] of [[-22, -21], [20, -23], [0, -4]]) noodles(c, x, y, 83);
  line(c, '#7f391b', 7, [-63, 17], [0, 62, 63, 17]);
  line(c, '#ffdc83', 3, [-63, 16], [0, 61, 63, 16]);
}

function bin(c) {
  path(c, metal(c), ink, 3, [-48, -28], [-39, 35], [0, 59, 39, 35], [48, -28]);
  for (let i = -3; i <= 3; i++) {
    line(c, '#5f6c81', 5, [i * 12, -13], [i * 10, 27]);
    line(c, '#cfe5eb', 2, [i * 12 + 2, -12], [i * 10 + 2, 26]);
  }
  oval(c, 0, -24, 51, 21, '#303042', ink, 5);
  oval(c, 0, -25, 51, 21, null, '#d2e4e9', 3);
  local(c, -7, -43, 1, 1, -.22);
  oval(c, 0, 0, 53, 16, metal(c), ink, 3);
  box(c, -13, -15, 26, 12, 5, '#8392a0', ink, 3);
  c.restore();
}

export function vessel(c, font, r, p, tutorial) {
  const trash = r.id === 'trash';
  const scale = Math.min(r.w / (trash ? 120 : 160), r.h / 146);
  local(c, r.x + r.w / 2, r.y + r.h * .49, scale, Math.min(scale * 1.2, r.h / 145));
  shadow(c, 0, 28, trash ? 50 : 74, 28);
  const boiling = p.stage === 'boiling';
  let label;
  switch (r.id) {
    case 'water':
      stockpot(c);
      label = '加汤水';
      break;
    case 'noodles':
      basket(c);
      label = '加米粉';
      break;
    case 'cook':
      local(c, 0, -21, .66, .73);
      hob(c, false, 0);
      oval(c, 0, 34, 66, 39, '#181c2e', '#9aa8bc', 5);
      oval(c, 0, 34, 48, 29, '#442837', '#ff9c31', 7);
      flame(c, 0, 15, 2.12);
      c.restore();
      label = boiling ? '趁热交付' : '开火煮';
      break;
    case 'bowl':
      for (let i = 0; i < 3; i++) porcelain(c, 0, 8 - 17 * i, 132, '#297a99');
      label = '出餐碗';
      break;
    case 'trash':
      bin(c);
      label = '垃圾桶';
      lettering(c, font, p.stage === 'burnt' ? '清理' : '-¥' + TRASH_LOSS, 0, 9, 21, ink, '#ebf6fa', 80);
      break;
  }
  const ready = (boiling && r.id === 'bowl') || (trash && p.stage === 'spoiled') ||
    (tutorial && ((p.stage === 'empty' && r.id === 'water') || (p.stage === 'broth' && r.id === 'noodles')));
  lettering(c, font, label, 0, 52, Math.max(25, 20 / scale), ready ? '#ffef70' : '#fff5d3', ready ? '#a32a18' : '#572921', 141);
  c.restore();
}
