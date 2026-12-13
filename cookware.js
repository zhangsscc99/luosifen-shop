// 2D 平涂手绘厨具绘制：陶土砂锅、灶火、汤桶、米粉篓、出餐碗、垃圾桶。
// 风格规范：平涂色块 + 2 阶手绘明暗 + 干净深暖棕描边（#3b201c），零 3D 渲染/金属反射。
import { local, line, oval, path, box, shadow, lettering, drawText } from './renderer.js';
import { food, noodles, porcelain } from './food.js';
import { POT_PRICES, TRASH_LOSS, INGREDIENT_MAP } from './kitchen.js';

const ink = '#3b201c';
const gold = '#ffd84d';

// 2D 平涂手绘火焰（红橙外焰 + 明黄内焰，干净描边）
function flame(c, x, y, size) {
  local(c, x, y, size);
  path(c, '#f35321', '#822215', 2.4, [-4, 22], [-25, 16, -20, 0, -13, -10],
    [-14, -3, -7, 0], [-10, -18, 3, -17, 2, -30], [22, -13, 11, -7, 14, -4],
    [18, -9, 17, -13], [28, 8, 14, 26, -4, 22]);
  path(c, '#ffe159', null, 0, [-3, 20], [-14, 13, -3, 1, 0, -8],
    [3, 4, 15, 7, 6, 19]);
  c.restore();
}

// 2D 平涂铸铁灶圈（哑光深灰蓝平涂，禁止金属拉丝渐变）
function hob(c, burning, t) {
  shadow(c, 0, 44, 114, 54);
  oval(c, 0, 42, 108, 52, '#3a343e', ink, 3.8);
  oval(c, 0, 36, 108, 52, '#5a5360', ink, 3.2);
  oval(c, -6, 33, 98, 46, '#706878');
  oval(c, 0, 36, 95, 45, burning ? '#f05722' : '#2d242a', '#4a3d49', 3.4);
  for (let i = -3; i <= 3; i++) {
    const y = 76 - i * i * 2.3;
    if (burning) flame(c, i * 27, y, 0.56 + 0.18 * Math.sin(t * 16 + i * 4));
    else box(c, i * 27 - 7, y, 14, 7, 3, '#7d7380', ink, 2);
  }
}

// 2D 平涂手绘蒸汽曲线
function steam(c, t, boiling, burnt) {
  const count = boiling ? 6 : 3;
  for (let i = 0; i < count; i++) {
    const phase = (t * (boiling ? 1.25 : 0.76) + i * 0.36) % 1;
    const x = (i - (count - 1) / 2) * 24;
    const sway = Math.sin(phase * 6 + i) * 18;
    const y = -26 - phase * 86;
    c.save();
    c.globalAlpha = Math.sin(phase * Math.PI) * 0.78;
    const curve = [[x, y], [x + sway, y - 14, x - sway, y - 32, x + 4, y - 54]];
    line(c, burnt ? '#433b4699' : '#fff8e380', 17, ...curve);
    line(c, burnt ? '#5c5261' : '#fffef5', 6, ...curve);
    c.restore();
  }
}

// 锅内平涂手绘汤面、米粉、堆叠配料、红油珠与沸腾气泡
function filling(c, p, t, boiling, hot) {
  const wave = hot ? Math.sin(t * (boiling ? 16 : 7)) * (boiling ? 3.8 : 1.6) : 0;
  const chili = p.chiliSpoons;
  // 平涂汤底 + 内圈浅亮区
  oval(c, 0, 3 + wave, 100, 52, chili ? '#d9411e' : '#e08b28', '#ffcf70', 2.8);
  oval(c, -8, -1 + wave, 82, 41, chili ? '#ec5d27' : '#f2ae3d');
  local(c, 0, wave);
  for (let i = 0; i < 36; i++) {
    const a = i * 2.4;
    const d = Math.sqrt(i / 36);
    oval(c, Math.sin(a) * d * 90, Math.cos(a) * d * 44 + 4, 2.5 + (i % 5), 2 + (i % 3),
      i % 3 ? '#ffe88e' : '#e66c22', '#f7b242', 1);
  }
  if (p.stage !== 'broth') noodles(c, 0, 6, 170);
  // 分区堆叠配料，保证每加一味锅内像素明显单调增加且各食材边缘可辨
  const spots = [[-64, 1], [-36, -20], [0, -25], [38, -20], [66, 2]];
  let base = 0;
  let extra = 0;
  for (const id of p.added) {
    const drop = id === p.lastAddedId && p.stage === 'seasoning' ? Math.min(1, p.flashTimer / 0.2) : 0;
    if (drop) local(c, 0, -40 * drop * (2 - drop));
    if (id === 'cong' || id === 'xiangcai') {
      food(c, id, id === 'cong' ? -27 : 28, 37, 42);
    } else if (INGREDIENT_MAP[id].group === 'extra') {
      food(c, id, extra++ ? 31 : -19, 9, 60);
    } else {
      const pos = spots[base++];
      if (pos) food(c, id, pos[0], pos[1], 46);
    }
    if (drop) c.restore();
  }
  if (p.lastAddedId === 'chili' && p.flashTimer > 0 && p.stage === 'seasoning') {
    const y = -p.flashTimer * 300;
    line(c, '#d7220d', 8, [17, y - 20], [15, y]);
    line(c, '#ffd15c', 2.5, [15, y - 18], [14, y - 5]);
  }
  for (let i = 0; i < chili * 12; i++) {
    const a = i * 2.4;
    const x = Math.sin(a) * (69 + 15 * Math.cos(i));
    const y = 7 + Math.cos(a) * (44 + 9 * Math.sin(i));
    oval(c, x, y, 7 + (i % 5), 4 + (i % 4), '#d92814', '#f99528', 1.6);
    oval(c, x - 2.5, y - 1.5, 2.8, 1.5, '#ffe078');
  }
  if (hot) {
    for (let i = 0; i < (boiling ? 36 : 12); i++) {
      const f = (t * (boiling ? 2.6 : 1.4) + i * 0.33) % 1;
      const a = i * 2.4 + t * 0.54;
      const r = 1.5 + f * (boiling ? 11 : 6);
      const x = Math.cos(a) * (44 + (i % 8) * 7);
      const y = 8 + Math.sin(a) * (22 + (i % 6) * 6) - f * 8;
      oval(c, x, y, r, r * 0.82, '#ffe89666', '#fff9d6', 2.2);
      oval(c, x - r * 0.3, y - r * 0.36, r * 0.3, r * 0.18, '#ffffff');
    }
  }
  if (p.stage === 'burnt') oval(c, 0, 0, 101, 54, '#2d1c24cc');
  c.restore();
}

// 2D 平涂手绘空灶位 / 购买位（未购砂锅状态：清晰呈现为空灶槽，绝不画成带盖的成品锅）
function emptySlot(c, font, p, canBuy, next) {
  // 外沿保持 rx=118, ry=68 以便 6 位横排视觉尺寸与验收精确采样
  oval(c, 0, 1, 118, 68, '#463736', canBuy ? gold : (next ? '#d89b52' : '#7a635a'), canBuy ? 4.8 : 3.8);
  oval(c, 0, 1, 102, 56, '#2d2324', next ? '#9c6c46' : '#584440', 2.6);
  oval(c, 0, 4, 84, 43, '#231a1c', '#4b3b39', 2);
  // 灶圈十字炉架示意（一眼认出是空灶位）
  for (const [x1, y1, x2, y2] of [[-70, 4, -36, 4], [36, 4, 70, 4], [0, -34, 0, -18], [0, 22, 0, 38]]) {
    line(c, '#5c4b4a', 5.5, [x1, y1], [x2, y2]);
  }
  if (next) {
    // 下一口可购锅位：居中绘制醒目「+」与价格徽章
    oval(c, 0, -16, 26, 20, canBuy ? '#f59f00' : '#6f422b', canBuy ? '#fff3a8' : '#d89b52', 3);
    line(c, canBuy ? '#fffef0' : '#ffe8b8', 5.5, [-10, -16], [10, -16]);
    line(c, canBuy ? '#fffef0' : '#ffe8b8', 5.5, [0, -25], [0, -7]);
    lettering(c, font, '+ ¥' + POT_PRICES[p.id], 0, 20, 28, canBuy ? gold : '#fff4d2', '#4a1f16', 148);
  } else {
    // 后续待解锁空灶位：小锁头 + 价格
    box(c, -10, -30, 20, 16, 7, null, '#c9b59a', 3);
    box(c, -14, -22, 28, 18, 5, '#8c694b', ink, 2.4);
    line(c, ink, 3.2, [0, -16], [0, -10]);
    lettering(c, font, '¥' + POT_PRICES[p.id], 0, 18, 25, '#e8d7bc', '#3a221c', 140);
  }
}

export function drawClaypot(c, font, r, p, { selected, animTime: t, canBuy, next, demo, guideHighlight }) {
  const d = r.diameter || r.w * 0.96;
  const boiling = p.stage === 'boiling';
  const hot = boiling || p.stage === 'cooking';
  const bad = p.stage === 'spoiled' || p.stage === 'burnt';
  local(c, r.x + r.w / 2, r.y + r.h * 0.45, d / 240, Math.min(d / 240, r.h / 192));
  hob(c, p.unlocked && hot, t);

  if (!p.unlocked) {
    emptySlot(c, font, p, canBuy, next);
    if (!demo) {
      const label = next ? ('买第' + (p.id + 1) + '口锅') : ((p.id + 1) + ' 号空位');
      const w = label.length > 5 ? 152 : 114;
      box(c, -w / 2, 56, w, 33, 14,
        canBuy ? '#e59216' : (next ? '#6e3b24' : '#4a3532'),
        canBuy ? '#fff4a6' : '#c99768', 2.6);
      drawText(c, font, label, 0, 73, 21, canBuy ? '#fffef2' : '#f5e2c2', 'center', w - 10);
    }
    c.restore();
    return;
  }

  // 2D 平涂手绘陶土砂锅：红陶底脚 + 暖深褐釉面锅身 + 赛璐璐暗面 + 双锅耳
  oval(c, 0, 24, 111, 57, '#bf6436', ink, 3.8);
  oval(c, 0, 13, 116, 64, '#563935', ink, 3.8);
  // 锅身右侧平涂暗部
  path(c, '#3c2526', null, 0,
    [114, 11], [108, 62, 16, 80, -45, 67], [30, 58, 92, 34, 114, 11]);
  // 保持外沿椭圆 rx=118, ry=68（方便视觉尺寸验收精确采样）
  oval(c, 0, 1, 118, 68, '#5f403a', selected ? '#ffdf55' : ink, 4);

  // 厚陶土双耳（平涂+手绘暗缝+高光线）
  for (const s of [-1, 1]) {
    local(c, 0, 0, s, 1);
    path(c, '#634139', ink, 3.4, [77, -36], [112, -70, 135, -48, 112, -14], [99, -3]);
    line(c, '#d79e74', 4, [90, -42], [115, -62, 116, -38]);
    line(c, '#341d1d', 6, [98, -36], [113, -47, 108, -29]);
    c.restore();
  }

  // 厚卷锅沿 + 锅内深陶底（平涂色块，无 3D 渲染渐变）
  oval(c, 0, -4, 114, 66, '#7a5244', '#2e1b1d', 3);
  oval(c, -6, -6, 109, 62, '#8b5f4d');
  oval(c, 0, -4, 104, 59, '#2b2026', '#d69d6d', 2.8);
  oval(c, 0, 16, 88, 37, '#3d2d34', '#5b4347', 2);
  line(c, '#9a7369', 3, [-88, 7], [-79, -13, -63, -23]);

  if (p.stage !== 'empty') filling(c, p, t, boiling, hot);

  // 前锅沿遮挡溢出食材（保持无 clip() 兼容）
  path(c, '#563935', null, 0, [-109, 0], [-109, 78, 109, 78, 109, 0],
    [113, 92, -113, 92, -109, 0]);
  oval(c, 0, -4, 105, 60, null, '#b8825a', 3.2);
  // 左上手绘暖光笔触
  line(c, '#ffe3b5', 4.5, [-104, -20], [-89, -52, -40, -60]);
  line(c, '#fff6d1', 4, [-26, -63], [-12, -64]);
  line(c, '#e6b180', 3, [64, 45], [93, 33, 102, 19]);

  if (selected || boiling || bad || guideHighlight) {
    const pulse = guideHighlight ? 5.2 : 4.2;
    const ringColor = bad ? '#ff482b' : boiling ? '#56f09f' : '#ffde4d';
    oval(c, 0, -3, 120, 72, null, ringColor, pulse);
    if (!demo && (selected || guideHighlight)) {
      path(c, gold, '#8f3f14', 2.4, [-14, -84], [14, -84], [0, -65]);
    }
  }

  if (!demo) {
    let label = (p.id + 1) + ' 号锅';
    if (p.stage === 'cooking') label = '开煮 ' + (p.cookDuration - p.cookTimer).toFixed(1) + 's';
    if (boiling) label = '出锅 ' + p.boilTimer.toFixed(1) + 's';
    if (bad) label = p.stage === 'burnt' ? '糊锅' : '做错了·丢垃圾桶';
    const w = label.length > 5 ? 162 : 98;
    box(c, -w / 2, 56, w, 33, 14,
      bad ? '#c22b2b' : boiling ? '#168c5e' : selected ? '#ffd242' : '#522c2a',
      selected || boiling ? '#fff8b5' : '#d29158', 2.6);
    drawText(c, font, label, 0, 73, 22, selected && !boiling && !bad ? ink : '#fff8d6', 'center', w - 10);
  }
  if (hot || p.stage === 'burnt') steam(c, t, boiling, !hot);
  c.restore();
}

// 2D 平涂手绘搪瓷大汤桶（奶白+红陶腰线+木柄大汤勺，零金属反射）
function stockpot(c) {
  for (const s of [-1, 1]) box(c, s * 58 - 15, -22, 30, 19, 8, '#c76840', ink, 3);
  oval(c, 0, 19, 64, 32, '#d5c7ae', ink, 3.2);
  box(c, -64, -24, 128, 46, 5, '#efe4cd', ink, 3.2);
  // 右侧平涂暗面 + 红陶装饰条
  box(c, 18, -22, 44, 42, 3, '#d7c8ae');
  box(c, -62, -2, 124, 12, 2, '#c85838');
  oval(c, 0, -20, 65, 33, '#8f4733', ink, 3.5);
  oval(c, 0, -20, 62, 30, '#fff7e4', '#c85838', 2.4);
  oval(c, 0, -15, 58, 26, '#eb9f2e', '#9c5220', 2.6);
  for (let i = 0; i < 16; i++) {
    oval(c, 44 * Math.cos(i * 6.7), -15 + 17 * Math.sin(i * 3), 4, 2, i % 2 ? '#ffe078' : '#d96920');
  }
  // 手绘木勺
  oval(c, 13, -15, 24, 14, '#c78c49', ink, 2.4);
  oval(c, 13, -18, 21, 11, '#f4c579', '#8f5224', 2);
  oval(c, 13, -17, 17, 8, '#ffcf5e');
  line(c, ink, 11, [32, -22], [64, -64]);
  line(c, '#d78c47', 6.5, [32, -22], [64, -64]);
  line(c, '#f6d28e', 2.5, [34, -25], [60, -59]);
}

// 2D 平涂手绘竹编米粉篓
function basket(c) {
  oval(c, 0, 17, 67, 36, '#be7a34', ink, 3.2);
  box(c, -67, -14, 134, 33, 5, '#e2a34c', ink, 3);
  box(c, 14, -12, 51, 29, 3, '#c78334');
  for (let x = -56; x < 62; x += 12) line(c, '#8d4c1f', 2.2, [x, -12], [x, 19]);
  line(c, '#8d4c1f', 2.2, [-65, 2], [65, 2]);
  oval(c, 0, -12, 68, 36, '#96542d', ink, 3.4);
  oval(c, 0, -12, 63, 33, '#b87039', '#f7cf78', 4);
  for (const [x, y] of [[-21, -20], [20, -21], [0, -4]]) noodles(c, x, y, 82);
  line(c, '#7e411d', 6.5, [-61, 17], [0, 59, 61, 17]);
  line(c, '#f7d47c', 3, [-61, 16], [0, 58, 61, 16]);
}

// 2D 平涂手绘哑光垃圾桶（莫兰迪灰蓝平涂+深色阴影条，无铬金属反光）
function bin(c) {
  path(c, '#738796', ink, 3.2, [-46, -26], [-38, 34], [0, 56, 38, 34], [46, -26]);
  path(c, '#566877', null, 0, [10, -24], [8, 42], [35, 33], [44, -24]);
  for (let i = -2; i <= 2; i++) {
    line(c, '#475766', 4, [i * 15, -12], [i * 12, 26]);
    line(c, '#a5bac6', 2, [i * 15 + 3, -11], [i * 12 + 3, 25]);
  }
  oval(c, 0, -24, 49, 19, '#39424e', ink, 3.4);
  oval(c, 0, -25, 45, 16, null, '#a9bdc8', 2.4);
  local(c, -7, -42, 1, 1, -0.2);
  oval(c, 0, 0, 51, 15, '#8ca0ae', ink, 3);
  oval(c, -8, -2, 34, 8, '#b2c6d1');
  box(c, -12, -14, 24, 11, 5, '#607382', ink, 2.8);
  c.restore();
}

export function vessel(c, font, r, p, tutorial, guideHighlight = false, animTime = 0) {
  const trash = r.id === 'trash';
  const scale = Math.min(r.w / 158, r.h / 152);
  local(c, r.x + r.w / 2, r.y + r.h * 0.48, scale, Math.min(scale * 1.12, r.h / 148));
  // 2D 平涂木托垫板（5 个前沿厨具尺寸统一齐整，稳稳落在主厨木台上）
  box(c, -74, -64, 148, 130, 18,
    guideHighlight ? '#fff0a8' : '#b76c3a',
    guideHighlight ? '#f59f00' : '#6c3420',
    guideHighlight ? 4.5 : 2.8);
  box(c, -68, -58, 136, 118, 14, guideHighlight ? '#ffe17d' : '#cc8148');

  shadow(c, 0, 28, trash ? 52 : 66, 25);
  const boiling = p && p.stage === 'boiling';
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
      local(c, 0, -20, 0.64, 0.7);
      hob(c, false, 0);
      oval(c, 0, 34, 62, 36, '#362d38', '#897f90', 4);
      oval(c, 0, 34, 46, 26, '#57322e', '#f59532', 5.5);
      flame(c, 0, 15, 2.05);
      c.restore();
      label = boiling ? '趁热交付' : '开火煮';
      break;
    case 'bowl':
      for (let i = 0; i < 3; i++) porcelain(c, 0, 9 - 16 * i, 128, '#2b7796');
      label = '出餐碗';
      break;
    case 'trash':
      local(c, 0, 0, 1.14, 1.14);
      bin(c);
      c.restore();
      label = '垃圾桶';
      lettering(c, font, p && p.stage === 'burnt' ? '清理' : '-¥' + TRASH_LOSS, 0, 9, 22, ink, '#f4f8fa', 84);
      break;
  }
  const ready = guideHighlight || (boiling && (r.id === 'bowl' || r.id === 'cook')) ||
    (trash && p && p.stage === 'spoiled') ||
    (tutorial && p && ((p.stage === 'empty' && r.id === 'water') || (p.stage === 'broth' && r.id === 'noodles')));
  lettering(c, font, label, 0, 50, Math.max(24, 20 / scale),
    ready ? '#fff380' : '#fff8df', ready ? '#9e2616' : '#53251d', 142);

  if (guideHighlight) {
    box(c, -44, -86, 88, 28, 12, '#ffcf33', '#8a2b10', 3);
    drawText(c, font, '点这里', 0, -72, 19, '#5e1d0b', 'center', 80);
  }
  c.restore();
}
