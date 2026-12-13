import { local, line, oval, path, box, gradient, shadow, lettering, drawText } from './renderer.js';
import { food, porcelain } from './food.js';
import { INGREDIENTS, INGREDIENT_MAP } from './kitchen.js';

const ink = '#492432';
const butter = '#fff0b5';

function blossom(c, x, y, size) {
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * .4 * i;
    oval(c, x + Math.cos(a) * size, y + Math.sin(a) * size, size, size * .75, i % 2 ? '#ffcee1' : '#fff0e9', null, 0, a);
  }
  oval(c, x, y, size * .5, size * .5, '#ffb447');
}

// A street seen through a red shop awning. Only scenery bleeds past the safe box.
export function storefront(c, top, counter) {
  box(c, -800, -800, 2320, 3200, 0, '#4c2128');
  box(c, -500, 0, 1720, counter, 0, gradient(c, 0, 0, 0, counter, '#79cddb', '#ffedbe'));
  for (let i = -2; i <= 6; i++) {
    const x = 148 * i;
    const y = counter - 188 + 68 * Math.sin(i * 4);
    box(c, x, y, 150, 320, 0, i % 2 ? '#ffe2ab' : '#ffcb9b', '#aa7460');
    for (let j = 0; j < 3; j++) {
      box(c, x + 12 + 44 * j, y + 42, 36, 124, 2, '#778599', '#ac6953', 5);
      line(c, '#dcad78', 4, [x + 12 + 44 * j, y + 81], [x + 48 + 44 * j, y + 81]);
    }
    path(c, '#4c617b', '#4f3c4a', 3, [x - 12, y + 21], [x + 18, y - 20], [x + 134, y - 20], [x + 161, y + 21]);
    for (let j = 0; j <= 10; j++) line(c, '#8096a8', 5, [x + 16 + j * 12, y - 14], [x - 5 + j * 16, y + 18]);
    box(c, x - 8, y + 20, 170, 12, 2, '#ab4c34');
  }
  for (const s of [1, -1]) {
    local(c, s === 1 ? 0 : 720, top + 65, s, 1);
    line(c, '#6d3935', 24, [-24, 221], [3, 37, 189, 17]);
    for (let i = 0; i < 56; i++) {
      const dx = i * 4.2;
      const dy = 50 * Math.cos(i * 2.4) + 71 - dx * .34;
      oval(c, dx, dy, 32, 24, ['#f691a3', '#f9b3b8', '#e36f81'][i % 3]);
      if (i % 2 === 0) blossom(c, dx, dy, 9 + 4 * Math.cos(i));
    }
    c.restore();
  }
  const eave = top + 9;
  box(c, -500, -500, 1720, eave + 480, 0, '#812f29');
  for (let i = -6; i <= 14; i++) {
    const x = i * 90;
    const color = i % 2 ? '#d64329' : '#ffdfa0';
    box(c, x, -432, 90, eave + 432, 32,
      gradient(c, x, 0, 90, 0, color, i % 2 ? '#ff7146' : '#fff4cb', color), '#843425', 3);
    line(c, i % 2 ? '#ffb054' : '#f29551', 4, [x + 7, eave - 35], [x + 11, eave + 4, x + 79, eave + 4, x + 83, eave - 35]);
  }
  // Indigo valance above the cloth scallops, dark enough for the native status bar.
  const hem = eave - 67;
  box(c, -500, -510, 1720, hem + 510, 0, gradient(c, 0, 0, 0, Math.max(1, hem), '#173c49', '#216268'));
  line(c, '#f0af54', 5, [-500, hem], [1220, hem]);
  for (let i = -5; i <= 16; i++) {
    const x = 48 * i;
    for (let j = 0; j < 3; j++) {
      const r = 24 - j * 7;
      line(c, '#4d8583', 2, [x - r, hem - 6], [x, hem - 6 - r * 1.7, x + r, hem - 6]);
    }
  }
}

export function worktop(c, y, edge, bottom) {
  box(c, -500, y, 1720, 2100, 0, gradient(c, 0, y, 70, edge - y, '#c27346', '#eba858', '#cf7847'));
  for (let i = -7; i <= 7; i++) {
    const x = 360 + i * 126;
    const dx = i * 35;
    line(c, '#9c4e2b', 4, [x, y], [x + dx, edge]);
    line(c, '#ffcd77', 3, [x + 4, y], [x + dx + 4, edge]);
    for (let j = 0; j < 16; j++) {
      const start = x + 12 + j * 7;
      const len = edge - y;
      const offset = Math.sin(i * 6 + j * 4) * 22;
      line(c, j % 3 ? '#8a351825' : '#ffea9e55', 1 + j % 3, [start, y],
        [start + dx * .27 + offset, y + len * .27, start + dx * .7 - offset, y + len * .6, start + dx + j * 2, edge]);
    }
    for (let j = 1; j < 4; j++) oval(c, x + 60 + .5 * dx, y + 240 + 40 * Math.cos(i), 4 * j, 18 * j, null, '#94341940', 2, -.06 * i);
  }
  box(c, -500, y - 3, 1720, 16, 0, '#783424', ink, 3);
  line(c, '#ffc971', 4, [-500, y + 3], [1220, y + 3]);
  box(c, -500, edge, 1720, 1600, 0, '#662b27', ink, 5);
  box(c, -500, edge + 5, 1720, 14, 0, '#d0713c');
  for (let i = -4; i <= 8; i++) {
    box(c, i * 145 + 4, bottom + 9, 134, 240, 5, '#8d372b', '#db7a42', 4);
    box(c, i * 145 + 40, bottom + 24, 60, 12, 6, '#f6b94c', ink);
  }
}

export function hud(c, font, b, state, paused) {
  const h = b.hud;
  local(c, h.x, h.y, h.w / 696, 1);
  box(c, 2, 13, 602, 67, 29, '#743322', ink, 4);
  box(c, 3, 9, 600, 65, 27, gradient(c, 0, 9, 0, 65, '#b75832', '#763029'), '#f5ba56', 4);
  box(c, 13, 18, 158, 48, 21, state.isTutorial ? '#1f8066' : '#af2821', '#ffdc7f', 2);
  drawText(c, font, '第' + state.level + '关·' + (state.isTutorial ? '教学' : '正式'), 92, 43, 24, '#fff9cf', 'center', 145);
  for (const x of [191, 333, 474]) box(c, x, 20, 119, 46, 22, '#50252a', '#d78543');
  oval(c, 207, 43, 22, 22, '#fff4d2', '#f09d26', 5);
  box(c, 200, 13, 14, 7, 3, '#ffd55e', ink);
  line(c, ink, 4, [207, 28], [207, 43], [217, 48]);
  drawText(c, font, Math.ceil(state.timeLeft) + 's', 269, 44, 29, state.timeLeft < 12 ? '#ff855c' : '#fff', 'center', 73);
  oval(c, 350, 41, 23, 23, '#ffbe1c', '#863810', 3);
  oval(c, 350, 40, 18, 18, null, '#fff492', 3);
  drawText(c, font, '¥', 350, 42, 27, '#ac5112');
  drawText(c, font, state.coins, 412, 43, 29, '#ffe471', 'center', 71);
  porcelain(c, 489, 42, 47);
  food(c, 'ludan', 488, 38, 32);
  drawText(c, font, state.servedCount + '/' + state.targetServed, 551, 43, 28, '#fff5dc', 'center', 73);
  if (state.phase !== 'settlement') {
    box(c, 615, 9, 72, 72, 23, '#902524', ink, 4);
    box(c, 615, 5, 72, 68, 22, gradient(c, 0, 5, 0, 68, '#ff8944', '#dc301f'), '#fff1a3', 4);
    if (paused) path(c, '#fff', null, 0, [640, 20], [668, 40], [640, 59]);
    else for (const x of [637, 655]) box(c, x, 20, 11, 38, 4, '#fff');
  }
  c.restore();
}

function padlock(c, x, y, scale, canUnlock) {
  local(c, x, y, scale);
  box(c, -11, -24, 22, 22, 10, null, canUnlock ? '#fff1a6' : '#d5dce8', 4.5);
  box(c, -17, -7, 34, 25, 6, canUnlock ? '#f09414' : '#5e6678', canUnlock ? '#692a11' : '#2d2c38', 2.8);
  line(c, canUnlock ? '#ffdf78' : '#96a0b2', 2.5, [-11, -2], [11, -2]);
  oval(c, 0, 3, 4.2, 4.2, canUnlock ? '#59230e' : '#232430');
  line(c, canUnlock ? '#59230e' : '#232430', 3.5, [0, 5], [0, 12]);
  c.restore();
}

function dish(c, font, r, status) {
  const d = r.diameter;
  const cy = r.y + r.h * (r.h > 170 ? .56 : .43);
  local(c, r.x + r.w / 2, cy, 1, Math.min(1, r.h / (d * .98)));
  const name = INGREDIENT_MAP[r.id].name;
  const y = d * .39;
  if (status.locked) {
    porcelain(c, 0, 0, d, status.canUnlock ? '#d98c1f' : '#7b808c');
    if (status.canUnlock) {
      oval(c, 0, 0, d * .49, d * .36, null, '#ffd84d', 4.5);
    } else if (status.blockedFlash) {
      oval(c, 0, 0, d * .49, d * .36, null, '#ff4d4f', 5);
    }
    food(c, r.id, 0, -4, d * .82);
    oval(c, 0, -1, d * .44, d * .31,
      status.blockedFlash ? '#8c2224a8' : status.canUnlock ? '#4a351975' : '#353844b8',
      status.canUnlock ? '#ffd859' : '#a0a8b8', 2.5);
    line(c, status.canUnlock ? '#fff3ba88' : '#dce3ef66', 3, [-d * .26, -d * .16], [-d * .08, -d * .24]);
    padlock(c, 0, -4, d / 130, status.canUnlock);
    if (status.canUnlock) {
      lettering(c, font, '可解锁', 0, y - 22, 17, '#fff7a8', '#8c370c', d);
    }
    lettering(c, font, name, 0, y, 23, status.canUnlock ? '#fff9d6' : '#d5d2cc', status.canUnlock ? '#692b14' : '#35333d', d);
    const priceLabel = '¥' + status.unlockPrice;
    const pw = 58;
    box(c, d * .49 - pw, -d * .42, pw, 26, 11,
      status.canUnlock ? '#e58600' : '#4a4f5e',
      status.canUnlock ? '#fff2a6' : '#c0c7d6');
    drawText(c, font, priceLabel, d * .49 - pw / 2, -d * .42 + 14, 19,
      status.canUnlock ? '#fff' : '#e6eaf2', 'center', pw - 4);
    c.restore();
    return;
  }
  const rim = { base: '#236996', extra: '#c14a37', finish: '#138974' }[r.group];
  porcelain(c, 0, 0, d, rim);
  if (status.needed || status.avoidWarning || status.added) {
    oval(c, 0, 0, d * .48, d * .35, null, status.avoidWarning ? '#f53b23' : status.added ? '#28d593' : '#ffce24', 5);
  }
  food(c, r.id, 0, -4, d * .82);
  lettering(c, font, name, 0, y, 23, '#fffde4', '#652620', d);
  if (status.avoidWarning) {
    oval(c, 0, 0, d * .42, d * .30, status.blockedFlash ? '#ff1a184d' : '#4c35475e');
    for (const s of [-1, 1]) {
      line(c, '#fff3c8', 12, [-24, s * 22], [24, -s * 22]);
      line(c, '#e92520', 8, [-24, s * 22], [24, -s * 22]);
    }
    lettering(c, font, '不要加·禁', 0, y - 22, 17, '#fff', '#bc1719', d);
  }
  let tag = status.avoidWarning ? '禁加' : status.needed ? '待加' : status.added ? '×' + status.count : '';
  if (status.isChili) {
    tag = '已加' + status.chiliSpoons + '勺';
    if (status.showSpiceTarget) lettering(c, font, status.spiceHint, 0, y - 24, 19, '#fff7a8', '#972322', d);
  }
  if (tag) {
    const w = status.isChili ? 81 : 50;
    const color = status.avoidWarning || status.isChili ? '#cc211c' : status.needed ? '#ffce31' : '#14825a';
    box(c, d * .49 - w, -d * .42, w, 26, 11, color, '#ffedb4');
    drawText(c, font, tag, d * .49 - w / 2, -d * .42 + 14, 19,
      status.needed && !status.isChili ? ink : '#fff', 'center', w - 4);
  }
  c.restore();
}

export function rail(c, font, b, kitchen, paused) {
  const st = kitchen.state;
  const t = b.tipBar, r = b.rack;
  const one = b.offset !== null;
  const colors = { info: '#713124', warn: '#ac431b', good: '#196e52', bad: '#b02323' };
  box(c, -500, t.y, 1720, t.h, 0, colors[st.noticeTone], ink, 4);
  for (const dy of [4, t.h - 5]) line(c, '#ffbb66', 2, [-500, t.y + dy], [1220, t.y + dy]);
  const message = paused ? '已暂停 · 点右上角继续营业' : st.notice;
  drawText(c, font, message, t.x + t.w / 2, t.y + t.h / 2, 24, '#fff8d1', 'center', t.w - 12);
  const rows = one ? 1 : Math.round(b.trayRect.h / (r.h + 3));
  const step = b.ingredients[0].h + 3;
  for (let i = 0; i < rows; i++) {
    const y = b.trayRect.y + i * step;
    box(c, -500, y, 1720, step - 6, 0, gradient(c, 0, y, 0, step, '#7d3925', '#cb7039', '#e39856', '#813524'), ink, 3);
    line(c, '#ffb557', 5, [-500, y + step - 9], [1220, y + step - 9]);
  }
  // The tiny index tracks the whole rail while the five full-size dishes slide.
  if (one && step > 170) {
    const unit = t.w / INGREDIENTS.length;
    const y = b.trayRect.y + 32;
    box(c, t.x, y - 26, t.w, 52, 22, '#5b2823');
    box(c, t.x + b.offset * unit, y - 25, b.ingredients.length * unit, 50, 21, '#d98b40', '#ffea6d', 3);
    INGREDIENTS.forEach(({ id }, i) => {
      const x = t.x + (i + .5) * unit;
      porcelain(c, x, y, unit * .84);
      food(c, id, x, y - 1, unit * .71);
      if (!kitchen.isIngredientUnlocked(id)) {
        oval(c, x, y, unit * .36, unit * .25, '#353844a8');
      }
    });
  }
  for (const item of b.ingredients) dish(c, font, item, kitchen.getIngredientStatus(item.id));
  local(c, r.x + r.w / 2, r.y + r.h / 2, r.w / 132, r.h / 132);
  shadow(c, 0, 23, 57, 31);
  for (let i = 0; i < 3; i++) {
    oval(c, 0, 14 - i * 15, 54, 31, '#bd5a26', ink, 2);
    oval(c, 0, 8 - i * 15, 54, 31, '#ffe295', '#984c1b', 3);
  }
  oval(c, 0, -21, 47, 24, '#b86c31', '#814023');
  for (let i = 0; i < 3; i++) food(c, ['zhujiao','ludan','yazhang'][i], (i - 1) * 27, -20 + (i % 2) * 4, 39);
  lettering(c, font, b.compact ? '换一排' : one ? '展开' : '单排', 0, 41, 23, butter, ink, 109);
  c.restore();
  if (one && !b.inline) {
    const x = t.x + t.w / 2;
    drawText(c, font, '‹  左右滑动选料  ›', x, r.y + r.h * .35, 26, butter);
    for (let i = 0; i <= b.maxOffset; i++) oval(c, x + 23 * (i - b.maxOffset / 2), r.y + r.h * .66, 6, 6, i === b.offset ? '#ffdb31' : '#ac6640');
  }
}
