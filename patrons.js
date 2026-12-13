// 2D 平涂手绘 Q 版顾客立绘（8 套差异化外观轮换，占屏高 ≥16.5%）与竖长点单卡。
import { local, line, oval, path, box, drawText } from './renderer.js';
import { INGREDIENT_MAP, matchesOrder, formatOrderSpec } from './kitchen.js';
import { food, noodles, porcelain } from './food.js';

const ink = '#3f2128';
const paper = '#fff7dc';
const looks = [
  // hair, sheen, jacket, trim, skin, skinShade
  ['#332538', '#78483c', '#268d82', '#a5e0be', '#ffd09c', '#eba975'],
  ['#5b2735', '#b96040', '#df4c47', '#ffba78', '#ffe0b6', '#ecc090'],
  ['#25233a', '#584c63', '#366ca1', '#94d6f0', '#e39a68', '#c87c4d'],
  ['#4b2634', '#9e593d', '#ee973c', '#ffe262', '#ffd3a0', '#ebae78'],
  ['#8c7f8c', '#f2e8e1', '#914a8a', '#f2aec4', '#ffd6b4', '#eab48e'],
  ['#553338', '#ac6339', '#5768b5', '#cfb0e8', '#ffd9a8', '#ecb57f'],
  ['#30243c', '#635369', '#2e9868', '#d3eb65', '#f5be8b', '#dd9d69'],
  ['#3a2636', '#7d4c3e', '#b03c36', '#ffae52', '#d2865a', '#b66941'],
];

function headgear(c, kind, hair, shine, trim) {
  if (kind === 0 || kind === 6 || kind === 7) {
    path(c, hair, ink, 3.2, [-57, 3], [-74, -46, -39, -71, -19, -62],
      [-2, -85, 36, -75, 40, -60], [71, -50, 56, 4, 56, 4],
      [43, 4], [39, -16, 26, -34], [6, -14, -19, -14],
      [-8, -21, -7, -29], [-22, -16, -47, -16], [-44, -3, -48, 8]);
    line(c, shine, 5.5, [-49, -31], [-25, -33, -9, -52]);
    line(c, shine, 4, [16, -46], [29, -56, 42, -39]);
  } else {
    path(c, hair, ink, 3.2, [-55, 16], [-74, -20, -47, -85, 0, -67],
      [43, -76, 72, -30, 52, 13], [40, 4, 45, -12],
      [33, -10, 8, -26, 2, -48], [-5, -21, -30, -12, -46, -14],
      [-42, -3, -55, 16]);
    line(c, shine, 5, [-47, -25], [-22, -31, -11, -49]);
    line(c, shine, 4, [14, -50], [22, -34, 40, -30]);
  }
  if (kind === 1 || kind === 6) {
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 0.4;
      oval(c, -44 + 10 * Math.cos(a), -39 + 10 * Math.sin(a), 9, 7, '#fffbe4', '#cb593d', 1.6, a);
    }
    oval(c, -44, -39, 6, 6, '#ffc133', ink, 2);
  }
  if (kind === 3 || kind === 5) {
    const hat = kind === 3 ? '#ffc229' : trim;
    for (const s of [-1, 1]) oval(c, 38 * s, -68, 17, 18, hat, ink, 3);
    path(c, hat, ink, 3.2, [-62, -36], [-58, -102, 48, -108, 60, -40], [8, -25, -62, -36]);
    for (const s of [-1, 1]) oval(c, 15 * s, -61, 3.2, 5, ink);
    oval(c, 0, -53, 9, 5, '#f77d25', ink, 2);
    box(c, -64, -46, 125, 17, 9, '#fff3b8', ink, 3);
  }
}

export function getCustomerDrawPose(customer, slotRect, designWidth = 720) {
  const targetX = slotRect.x + slotRect.w * 0.292;
  const targetBottom = slotRect.y + slotRect.h;
  const startX = Math.max(designWidth + 96, targetX + designWidth * 0.45);
  const displacement = Math.abs(startX - targetX);
  const ent = customer?.entrance;
  if (!ent || ent.stage === 'cookable') {
    return {
      stage: 'cookable',
      x: targetX,
      bottom: targetBottom,
      targetX,
      startX,
      displacement,
      walkProgress: 1,
      bobY: 0,
      tilt: 0,
      facingLeft: false,
      waving: false,
      visible: true,
    };
  }
  if (ent.stage === 'pending') {
    return {
      stage: 'pending',
      x: startX,
      bottom: targetBottom,
      targetX,
      startX,
      displacement,
      walkProgress: 0,
      bobY: 0,
      tilt: 0,
      facingLeft: true,
      waving: false,
      visible: false,
    };
  }
  if (ent.stage === 'customer_walk_in') {
    const p = Math.max(0, Math.min(1, ent.walkProgress || 0));
    const ease = 0.35 * p + 0.65 * (1 - Math.pow(1 - p, 2));
    const x = startX + (targetX - startX) * ease;
    const bobY = -Math.abs(Math.sin(p * Math.PI * 6)) * 18;
    const tilt = Math.sin(p * Math.PI * 6) * 0.085;
    return {
      stage: 'customer_walk_in',
      x,
      bottom: targetBottom,
      targetX,
      startX,
      displacement,
      walkProgress: p,
      bobY,
      tilt,
      facingLeft: true,
      waving: false,
      visible: true,
    };
  }
  return {
    stage: 'order_reveal',
    x: targetX,
    bottom: targetBottom,
    targetX,
    startX,
    displacement,
    walkProgress: 1,
    bobY: 0,
    tilt: 0,
    facingLeft: false,
    waving: true,
    visible: true,
  };
}

export function character(c, x, bottom, width, height, index, patience, pose = null, animTime = 0) {
  const kind = index % looks.length;
  const [hair, shine, coat, trim, skin, skinShade] = looks[kind];
  const angry = patience < 0.25;
  const worried = patience < 0.51;
  const granny = kind === 4;
  const walking = pose?.stage === 'customer_walk_in';
  const waving = Boolean(pose?.waving);
  const sy = height / 266;
  const sx = Math.min(width / 150, sy * 1.15);

  if (walking) {
    // 脚步尘土与移动光环，增强入店走路动态感
    c.save();
    oval(c, x + 28, bottom - 12, 54, 14, 'rgba(92, 42, 26, 0.26)');
    const p = pose.walkProgress || 0;
    const puffPhase = (p * 6) % 1;
    oval(c, x + 52 + puffPhase * 34, bottom - 18 - puffPhase * 10, 16 * (1 - puffPhase * 0.4), 10 * (1 - puffPhase * 0.3), 'rgba(255, 246, 224, 0.82)', '#b78b63', 1.6);
    oval(c, x + 76 + puffPhase * 26, bottom - 26 - puffPhase * 12, 11 * (1 - puffPhase * 0.4), 8 * (1 - puffPhase * 0.3), 'rgba(255, 246, 224, 0.72)');
    c.restore();
  }

  const drawY = bottom + (pose?.bobY || 0);
  const drawTilt = pose?.tilt || 0;
  local(c, x, drawY, sx, sy, drawTilt);

  // 2D 平涂上衣与肩领
  path(c, coat, ink, 3.8,
    [-64, 0], [-60, -57, -60, -75, -17, -90], [20, -90], [52, -78, 60, -65, 62, 0]);
  // 右侧衣服平涂暗部
  path(c, 'rgba(42, 18, 24, 0.16)', null, 0,
    [16, -88], [50, -76, 58, -62, 60, -2], [18, -2]);
  path(c, skin, ink, 3, [-18, -110], [19, -110], [18, -74], [0, -56], [-18, -74]);
  for (const s of [-1, 1]) {
    local(c, 0, 0, s, 1);
    path(c, kind % 2 ? '#fff6da' : trim, ink, 2.6, [0, -57], [20, -83], [36, -73], [26, -45]);
    line(c, '#56243977', 3, [43, -42], [37, -18, 39, -2]);
    if (kind === 1 || kind === 3) {
      oval(c, 53, -110, 18, 26, hair, ink, 3);
      oval(c, 55, -87, 13, 19, hair, ink, 3);
      oval(c, 54, -79, 11, 5, trim, ink, 2);
    }
    c.restore();
  }
  if (kind % 2) {
    for (const s of [-1, 1]) oval(c, s * 11, -54, 13, 10, coat, ink, 2.2, -0.35 * s);
    oval(c, 0, -54, 7, 7, '#ffe05d', ink, 2);
  } else {
    line(c, trim, 4, [0, -56], [0, -2]);
    for (const y of [-42, -20]) oval(c, 1, y, 4, 4, paper, ink, 2);
  }

  // 双手：走路时摆手、站定正常垂放（抬手示意在头部之后绘制，避免被大Q头遮挡）
  if (waving) {
    // 右手自然垂放，左手稍后绘制于前景抬手挥舞
    oval(c, 42, -7, 18, 13, skin, ink, 3);
    line(c, '#aa553e', 2, [42, -3], [42, 3]);
  } else if (walking) {
    const swing = Math.sin((pose.walkProgress || 0) * Math.PI * 6) * 16;
    oval(c, -42 - swing * 0.6, -10 - Math.abs(swing) * 0.3, 18, 13, skin, ink, 3);
    oval(c, 42 + swing * 0.6, -10 - Math.abs(swing) * 0.3, 18, 13, skin, ink, 3);
  } else {
    for (const s of [-1, 1]) {
      oval(c, s * 42, -7, 18, 13, skin, ink, 3);
      line(c, '#aa553e', 2, [s * 42, -3], [s * 42, 3]);
    }
  }

  // Q 版大头与五官（平涂肤色 + 颈部/下巴柔和赛璐璐暗面）
  local(c, 0, -151, 1, 1, angry ? -0.1 : [0.04, -0.07, 0.01, 0.08][kind % 4]);
  if (kind === 1 || granny) {
    oval(c, -9, -80, 36, 30, hair, ink, 3);
    line(c, shine, 5, [-35, -86], [-24, -107, -5, -103]);
    line(c, coat, 9, [-37, -64], [-11, -76, 21, -68]);
  }
  if (kind === 0 || kind === 2 || kind === 7) {
    path(c, hair, ink, 3, [-28, -65], [-20, -95, 6, -109, 22, -102],
      [4, -96, 10, -80], [32, -103, 53, -80], [35, -84, 34, -61]);
  }
  oval(c, 0, -14, 68, 76, hair, ink, 3.8);
  for (const s of [-1, 1]) {
    oval(c, 58 * s, 19, 13, 18, skin, ink, 3);
    oval(c, 61 * s, 22, 6, 9, '#e78264');
    if (kind === 1 || granny) oval(c, 61 * s, 35, 6, 7, paper, ink, 2);
  }
  path(c, skin, ink, 3.5,
    [-58, -7], [-57, -69, 55, -73, 58, -7], [60, 14], [69, 85, -63, 89, -59, 15]);
  // 脸颊边缘平涂暗面
  path(c, skinShade, null, 0,
    [46, 12], [58, 56, 20, 74, -18, 70], [22, 62, 46, 42, 46, 12]);
  headgear(c, kind, hair, shine, trim);

  for (const s of [-1, 1]) {
    local(c, 0, 0, s, 1);
    oval(c, 39, 33, 14, 7, angry ? '#f0553a' : '#f77c6e88');
    line(c, '#fff3cf', 2, [38, 31], [40, 29]);
    line(c, ink, 4, [12, angry ? 4 : worried ? -8 : -6], [23, -11, 37, worried ? 0 : -7]);
    if ((granny || kind === 3) && !worried) {
      line(c, ink, 4.8, [14, 19], [24, 1, 36, 18]);
    } else {
      oval(c, 25, 17, 13, 15, '#fff9e8');
      oval(c, 24, 16, 10, 15, ink);
      oval(c, 24, 24, 7, 5, '#ab5727');
      oval(c, 21, 10, 4, 5, '#ffffff');
      oval(c, 28, 19, 2, 2, '#fff1c7');
      line(c, ink, 3.6, [12, 12], [19, -1, 34, 4], [39, 1]);
    }
    if (kind === 2 || granny) oval(c, 26, 17, 22, 21, '#8ad5e322', '#4a2e36', 3);
    c.restore();
  }
  if (kind === 2 || granny) line(c, ink, 3, [-5, 14], [5, 14]);
  line(c, '#c97450', 2.5, [-1, 25], [-4, 29, 2, 29]);
  if (kind === 7) oval(c, 0, 38, 26, 8, hair);
  if (worried) {
    line(c, ink, 4, [-12, 46], [0, 34, 13, 46]);
    path(c, '#9ef2ff', '#227499', 2.2, [-47, -8], [-72, 27, -32, 24, -47, -8]);
  } else if (kind % 3 === 0) {
    line(c, ink, 3.5, [-13, 40], [0, 52, 13, 40]);
  } else {
    path(c, '#e75952', ink, 3, [-13, 39], [0, 42, 13, 39], [7, 61, -8, 58, -13, 39]);
    line(c, '#ffb08e', 3, [-4, 49], [4, 49]);
  }
  c.restore();
  // 站定报单时：在前景肩侧绘制清晰高举招手的手臂与卡通挥手弧线
  if (waving) {
    const waveAng = Math.sin(animTime * 14) * 0.22;
    local(c, -44, -46, 1, 1, -0.35 + waveAng);
    path(c, coat, ink, 3.2, [-12, 12], [-10, -34], [12, -34], [14, 12]);
    oval(c, 1, -46, 19, 16, skin, ink, 3);
    line(c, '#aa553e', 2, [-5, -52], [-5, -42]);
    line(c, '#aa553e', 2, [4, -53], [4, -42]);
    line(c, '#ffcf33', 4.2, [-24, -60], [-33, -47, -26, -33]);
    line(c, '#fff6cc', 3, [-33, -64], [-43, -48, -35, -31]);
    c.restore();
  }
  c.restore();
}

function chunkNames(names, perLine = 2) {
  const lines = [];
  for (let i = 0; i < names.length; i += perLine) {
    lines.push(names.slice(i, i + perLine).join('、'));
  }
  return lines;
}

// 宽幅正面订单卡（单客教学模式 queueCap === 1：清晰展示「三样都要」或「要：X、Y / 不要：Z」）
function wideTicket(c, font, r, boxRect, customer, selected, ready, timerVisible = true, chiliUnlocked = false) {
  const ratio = customer ? customer.patience / customer.maxPatience : 1;
  const edge = ready ? '#138c67' : selected ? '#c4371d' : '#854e32';
  const cardX = Math.round(r.x + r.w * 0.72);
  const cardY = Math.round(r.y + 8);
  const cardW = Math.max(260, Math.min(468, Math.round(boxRect.right - cardX - 8)));
  const cardH = Math.max(180, Math.round(r.h - 16));

  // 纸卡阴影 + 2D 平涂奶白底 + 左侧小尖角指向顾客 + 顶部夹子
  box(c, cardX + 4, cardY + 5, cardW, cardH, 16, 'rgba(84, 34, 26, 0.24)');
  box(c, cardX, cardY, cardW, cardH, 16, '#fff9e6', edge, 3.6);
  box(c, cardX + 4, cardY + cardH - 22, cardW - 8, 18, 8, '#f7e4b6');
  const tipY = cardY + cardH * 0.56;
  path(c, '#fff9e6', edge, 3, [cardX + 1, tipY - 12], [cardX - 15, tipY], [cardX + 1, tipY + 12]);
  line(c, '#fff9e6', 5, [cardX + 2, tipY - 10], [cardX + 2, tipY + 10]);
  box(c, cardX + cardW * 0.5 - 32, cardY - 6, 64, 13, 6, edge, '#522622', 2.2);

  // 右侧竖向耐心条
  const barX = cardX + cardW - 20;
  const barY = cardY + 14;
  const barH = cardH - 28;
  const ent = customer.entrance;
  const revealing = Boolean(ent && ent.stage === 'order_reveal');
  if (timerVisible && !revealing) {
    box(c, barX, barY, 10, barH, 5, '#8f4d28');
    const fh = Math.max(4, (barH - 4) * ratio);
    box(c, barX + 2, barY + barH - 2 - fh, 6, fh, 3, ratio < 0.25 ? '#f24324' : '#ffda24');
  } else {
    box(c, barX, barY, 10, barH, 5, '#8a918e');
    box(c, barX + 2, barY + 2, 6, barH - 4, 3, '#a7c2b6');
  }

  const { order } = customer;
  const spec = formatOrderSpec(order);
  const revealedSteps = revealing ? ent.revealSteps.slice(0, ent.revealStep) : null;
  const showPositive = !revealing || revealedSteps.some((s) => s.kind === 'main' || s.kind === 'required');
  const showAvoid = !revealing || revealedSteps.some((s) => s.kind === 'avoid');
  const showSpice = !revealing || revealedSteps.some((s) => s.kind === 'spice');
  const revealedAvoid = revealing
    ? revealedSteps.filter((s) => s.kind === 'avoid').map((s) => s.itemId)
    : spec.avoid;

  const innerX = cardX + 14;
  const innerW = cardW - 44;

  // 顶部栏：顾客名 + 醒目状态徽章（三样都要 / 全部都要 / 少一样 / 出餐）
  const headerH = 34;
  const headerY = cardY + 12;
  const nameW = 94;
  box(c, innerX, headerY, nameW, headerH, 10, ready ? '#138c67' : '#c93c23');
  drawText(c, font, ready ? '可出餐!' : customer.name, innerX + nameW / 2, headerY + headerH / 2, 22, '#ffffff', 'center', nameW - 10);

  const badgeX = innerX + nameW + 10;
  const badgeW = innerW - nameW - 10;
  const badgeText = !showPositive
    ? '正在点单…'
    : spec.isThreeAll
      ? '三样都要'
      : spec.isAll
        ? '全部都要'
        : ('少' + spec.avoid.length + '样 · 正反看清');
  const badgeBg = !showPositive ? '#efe0c0' : (spec.isAll ? '#1b8a61' : '#d96b1f');
  const badgeColor = !showPositive ? '#7c4c2a' : '#fffef2';
  box(c, badgeX, headerY, badgeW, headerH, 10, badgeBg, '#5a2d1c', 2);
  drawText(c, font, badgeText, badgeX + badgeW / 2, headerY + headerH / 2, 22, badgeColor, 'center', badgeW - 14);

  const bodyTop = headerY + headerH + 10;
  const bodyH = cardY + cardH - bodyTop - 12;

  if (!showPositive) {
    drawText(c, font, '客人正在开口报单…', innerX + innerW / 2, bodyTop + bodyH / 2, 24, '#8c5332', 'center', innerW - 12);
    return;
  }

  const hasAvoidRow = spec.avoid.length > 0 && showAvoid;
  const showSpicePill = (order.spice > 0 && showSpice) || (chiliUnlocked && order.spice === 0 && showSpice);
  const avoidH = hasAvoidRow ? Math.min(54, Math.max(44, bodyH * 0.34)) : 0;
  const spiceH = showSpicePill ? 30 : 0;
  const gap = (hasAvoidRow ? 8 : 0) + (showSpicePill ? 6 : 0);
  const wantH = Math.max(66, bodyH - avoidH - spiceH - gap);

  // 正面「要：」面板（严格根据 order.required 生成）
  box(c, innerX, bodyTop, innerW, wantH, 12, '#eaf7ef', '#1f8a60', 2.8);

  // 小食材图标排（展示 order.required 中的每一味配菜）
  const reqIds = spec.required;
  const iconCount = Math.min(reqIds.length, 6);
  const tallBox = wantH >= 128;
  const iconSize = tallBox ? 68 : (wantH >= 96 ? 52 : 38);
  const iconY = bodyTop + (tallBox ? wantH * 0.42 : (wantH >= 96 ? 34 : 24));
  if (iconCount > 0) {
    const step = Math.min(tallBox ? 116 : 92, (innerW - 24) / Math.max(1, iconCount));
    const startCx = innerX + innerW / 2 - ((iconCount - 1) * step) / 2;
    for (let i = 0; i < iconCount; i++) {
      const id = reqIds[i];
      const cx = startCx + i * step;
      porcelain(c, cx, iconY, iconSize, '#236996');
      food(c, id, cx, iconY - 2, iconSize * 0.80);
    }
  }

  // 正面文字明确列出全部 order.required 名称
  const textY = bodyTop + wantH - (tallBox ? 28 : (wantH >= 96 ? 22 : 18));
  drawText(
    c,
    font,
    spec.requiredText,
    innerX + innerW / 2,
    textY,
    reqIds.length <= 3 ? (tallBox ? 27 : 25) : 21,
    '#105239',
    'center',
    innerW - 18
  );

  let cursorY = bodyTop + wantH + 8;

  // 忌口「不要：」行（仅在有忌口时紧跟正面「要：」下方，红底红叉醒目对照）
  if (hasAvoidRow && revealedAvoid.length > 0) {
    box(c, innerX, cursorY, innerW, avoidH, 12, '#fff0ee', '#d62828', 2.8);
    const ix = innerX + 28;
    const iy = cursorY + avoidH / 2;
    oval(c, ix, iy, 14, 14, '#ffd6d2', '#d62828', 2.2);
    line(c, '#d62828', 4.2, [ix - 7, iy - 7], [ix + 7, iy + 7]);
    line(c, '#d62828', 4.2, [ix + 7, iy - 7], [ix - 7, iy + 7]);
    const avoidLabel = '不要：' + revealedAvoid.map((id) => INGREDIENT_MAP[id]?.name || id).join('、');
    drawText(c, font, avoidLabel, innerX + 52, iy + 1, 24, '#b91b19', 'left', innerW - 62);
    cursorY += avoidH + 6;
  }

  // 辣度行（仅当已解锁辣椒油或订单含辣时展示；第 1 关不加辣度、不显示辣度杂项）
  if (showSpicePill) {
    const isHot = order.spice > 0;
    box(c, innerX, cursorY, innerW, spiceH, 10, isHot ? '#fff1ed' : '#eef7f3', isHot ? '#d94816' : '#1c785c', 2);
    const spiceLabel = isHot ? (order.spice + '勺辣（' + spec.spiceText + '）') : '不加辣';
    drawText(c, font, spiceLabel, innerX + innerW / 2, cursorY + spiceH / 2 + 1, 20, isHot ? '#ab2113' : '#1c785c', 'center', innerW - 16);
  }
}

function ticket(c, font, r, customer, selected, ready, timerVisible = true, chiliUnlocked = false) {
  const ratio = customer ? customer.patience / customer.maxPatience : 1;
  const edge = ready ? '#138c67' : selected ? '#c4371d' : '#854e32';
  const tsy = (r.h - 26) / 248;
  const tsx = Math.min(r.w / 178, tsy * 1.15);
  local(c, r.x + r.w * 0.774, r.y + r.h - 10, tsx, tsy);
  box(c, -37, -236, 80, 240, 12, 'rgba(84, 34, 26, 0.25)');
  // 2D 平涂米色竖长点单纸卡（平涂奶白 + 底部暖米阴影带）
  box(c, -40, -242, 80, 242, 10, '#fff9e6', edge, 3.2);
  box(c, -37, -42, 74, 39, 6, '#f7e4b6');
  path(c, '#fff9e6', edge, 2.4, [-39, -74], [-50, -66], [-39, -58]);
  line(c, '#fff9e6', 4, [-38, -72], [-38, -60]);
  box(c, -22, -247, 40, 11, 5, edge, '#522622', 2);

  if (!customer) {
    box(c, 29, -226, 5, 206, 2, '#f0be4a');
    line(c, '#d49658', 2, [-26, -210], [22, -210]);
    line(c, '#d49658', 2, [-26, -26], [26, -26]);
    porcelain(c, 0, -169, 64);
    noodles(c, 0, -172, 53);
    food(c, 'suansun', 10, -178, 26);
    food(c, ['fuzhu', 'huasheng', 'suansun', 'fuzhu'][r.index % 4], -12, -167, 26);
    for (const [j, v] of [...'点餐中'].entries()) drawText(c, font, v, 0, -116 + j * 31, 24, '#925431');
    c.restore();
    return;
  }

  const { order } = customer;
  const spec = formatOrderSpec(order);
  const ent = customer.entrance;
  const revealing = Boolean(ent && ent.stage === 'order_reveal');
  const revealedSteps = revealing ? ent.revealSteps.slice(0, ent.revealStep) : null;
  const showPositive = !revealing || revealedSteps.some((s) => s.kind === 'main' || s.kind === 'required');
  const showSpice = !revealing || revealedSteps.some((s) => s.kind === 'spice');
  const revealedAvoid = revealing
    ? revealedSteps.filter((s) => s.kind === 'avoid').map((s) => s.itemId)
    : spec.avoid;

  // 竖向耐心条（第 1、2 教学单未引入倒计时或演出中，显示柔和常绿静态条）
  if (timerVisible && !revealing) {
    box(c, 26, -225, 10, 211, 5, '#8f4d28');
    const h = Math.max(2, 207 * ratio);
    box(c, 28, -16 - h, 6, h, 3, ratio < 0.25 ? '#f24324' : '#ffda24');
  } else {
    box(c, 26, -225, 10, 211, 5, '#8a918e');
    box(c, 28, -223, 6, 207, 3, '#a7c2b6');
  }

  const x = -6;
  if (ready || selected) box(c, -35, -230, 58, 25, 7, ready ? '#138c67' : '#c93c23');
  drawText(c, font, ready ? '出餐' : customer.name, x, -217, 21, ready || selected ? '#ffffff' : ink, 'center', 55);

  // 正面列出 order.required（全关卡全配料均正面写清「要哪些」）
  if (showPositive) {
    const reqLines = chunkNames(spec.requiredNames, 2).slice(0, 4);
    const wantBoxH = Math.min(112, 26 + reqLines.length * 20);
    box(c, -36, -201, 59, wantBoxH, 7, '#eaf7ef', '#1f8a60', 1.8);
    const topTag = spec.isThreeAll ? '三样都要' : spec.isAll ? '全部都要' : '要：';
    drawText(c, font, topTag, x, -189, 15, '#105c40', 'center', 56);
    reqLines.forEach((lineTxt, idx) => {
      drawText(c, font, lineTxt, x, -170 + idx * 19, 15, ink, 'center', 56);
    });
  } else {
    drawText(c, font, '点单中…', x, -152, 18, '#8c5332', 'center', 57);
  }

  // 辣度（仅已解锁辣椒油或本单含辣时绘制）
  const sy = -78;
  if (showSpice && (order.spice > 0 || chiliUnlocked)) {
    if (order.spice > 0) {
      for (let i = 0; i < order.spice; i++) {
        const dx = x + (i - (order.spice - 1) / 2) * 16;
        line(c, '#8b4430', 4, [dx, sy], [dx + 6, sy - 11]);
        oval(c, dx, sy, 7.5, 8.5, '#e62d17', '#862717', 1.6);
        oval(c, dx - 1.5, sy - 2.5, 3, 1.5, '#ffdf78');
      }
      drawText(c, font, order.spice + '勺辣', x, sy + 18, 17, '#ab2113', 'center', 58);
    } else {
      drawText(c, font, '不加辣', x, sy + 10, 17, '#1c785c', 'center', 58);
    }
  }

  // 忌口补充项（正反写明：不要：XXX）
  revealedAvoid.forEach((id, i) => {
    const y = -39 + i * 22;
    drawText(c, font, '不要：' + INGREDIENT_MAP[id].name, x, y, 16, '#b91b19', 'center', 61);
  });
  c.restore();
}

export function queue(c, font, b, state, animTime = 0) {
  const serialOne = state.queueCap === 1;
  const chiliUnlocked = state.unlockedIngredients.includes('chili');
  const slots = serialOne ? b.customers.slice(0, 1) : b.customers;
  for (const r of slots) {
    const person = state.customers[r.index];
    if (serialOne && !person) continue;
    const index = person ? person.id - 1 : state.nextCustomerId - 1 + r.index - state.customers.length;
    const patience = person ? person.patience / person.maxPatience : 1;
    const ready = person && (!person.entrance || person.entrance.stage === 'cookable') &&
      state.pots.some((p) => p.stage === 'boiling' && matchesOrder(p, person.order));
    const pose = person ? getCustomerDrawPose(person, r, 720) : null;
    if (pose && !pose.visible) continue;
    const drawX = pose ? pose.x : (r.x + r.w * 0.292);
    const drawBottom = pose ? pose.bottom : (r.y + r.h);

    // 走路过场期间为客人加一道柔和跟随底光，既醒目又保证连续帧动态变化清晰
    if (pose && pose.stage === 'customer_walk_in') {
      oval(c, drawX, drawBottom - r.h * 0.44, r.w * 0.56, r.h * 0.44, 'rgba(255, 245, 200, 0.46)', '#ffd84d', 3);
    }

    character(c, drawX, drawBottom, r.w * 0.652, r.h - 2, index, patience, pose, animTime);

    // 走路途中不显示完整订单卡；进入 order_reveal / cookable 后才展示订单卡
    if (!pose || pose.stage !== 'customer_walk_in') {
      if (serialOne && person) {
        wideTicket(c, font, r, b.box, person, person.id === state.selectedCustomerId, ready, state.timerVisible !== false, chiliUnlocked);
      } else {
        ticket(c, font, r, person, person?.id === state.selectedCustomerId, ready, state.timerVisible !== false, chiliUnlocked);
      }
    }
  }
}
